#!/usr/bin/env node
// Finds uploads of live sets and saves their public details (title, uploader, length, link) to data/raw/.
// It only reads public listings through each site's own API. It never downloads audio.
//
//   node scripts/harvest.mjs                    everything
//   node scripts/harvest.mjs --only mixcloud    one source (mixcloud, archive, youtube, manual)
//   node scripts/harvest.mjs --budget 400       cap the number of requests
//   node scripts/harvest.mjs --full             ignore "already seen" markers and crawl uploaders from the start

import { readJson, writeJson, writeRaw, readRaw, sleep, log } from './lib/io.mjs';
import { makeParser } from './lib/parse.mjs';
import { linkInfo } from './lib/links.mjs';

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf('--' + name); return i === -1 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const only = flag('only') ? String(flag('only')).split(',') : ['mixcloud', 'hearthis', 'archive', 'youtube', 'ytchannels', 'manual'];
let budget = +(flag('budget') || 2500);
const full = !!flag('full');

const eventsDoc = readJson('data/events.json');
const artists = readJson('data/artists.json');
const sources = readJson('data/sources.json');
const state = readJson('data/state.json', { mixcloud: { seen: {}, discovered: [], searched: {} }, youtube: { cursor: 0 }, runs: [] });
state.mixcloud ??= { seen: {}, discovered: [], searched: {} };
state.mixcloud.discovered ??= []; state.mixcloud.seen ??= {}; state.youtube ??= { cursor: 0 };

const parser = makeParser(eventsDoc, artists, sources.mixcloud.uploaders);
const UA = 'rave-library/1.0 (personal set index; ravelibrary.github.io)';
const today = new Date().toISOString().slice(0, 10);
const summary = { started: new Date().toISOString(), requests: 0, added: {}, notes: [] };

class Stop extends Error {}

async function get(url, { tries = 4 } = {}) {
  for (let attempt = 1; attempt <= tries; attempt++) {
    if (budget <= 0) throw new Stop('request budget used up');
    budget--; summary.requests++;
    let res;
    try {
      res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
    } catch (err) {
      if (attempt === tries) throw err;
      await sleep(2000 * attempt); continue;
    }
    if (res.status === 404) return null;
    if (res.status === 429 || res.status === 403 || res.status >= 500) {
      const wait = Math.min(+(res.headers.get('retry-after') || 0) * 1000 || 15000 * attempt, 120000);
      log(`  ${res.status} from ${new URL(url).host}, waiting ${Math.round(wait / 1000)}s`);
      if (attempt === tries) throw new Stop(`${new URL(url).host} keeps answering ${res.status}`);
      await sleep(wait); continue;
    }
    if (!res.ok) throw new Error(`${res.status} for ${url}`);
    return res.json();
  }
}

// ---------- Mixcloud ----------

const mcItem = (x) => ({
  n: x.name, u: x.user?.username || '', l: x.audio_length || 0, c: (x.created_time || '').slice(0, 10),
  p: (x.pictures?.large || '').replace(/^https:\/\/thumbnailer\.mixcloud\.com\/unsafe\/\d+x\d+\//, ''),
  t: (x.tags || []).map((t) => t.name).slice(0, 6), pc: x.play_count || 0,
});

async function mixcloud() {
  const raw = readRaw('mixcloud');
  let added = 0;
  const keepAll = new Set((sources.mixcloud.keepAll || []).map((u) => u.toLowerCase()));
  state.mixcloud.keptAll ??= [];
  const keep = (x, force = false) => {
    if (!x?.key || !x.name) return;
    if ((x.audio_length || 0) && x.audio_length < 600) return;
    if (!force && !parser.mightMatch(x.name, x.user?.username)) return;
    if (!raw[x.key]) added++;
    raw[x.key] = { ...mcItem(x), f: raw[x.key]?.f || today, ...(raw[x.key]?.dead ? { dead: raw[x.key].dead } : {}) };
  };
  const save = () => { writeRaw('mixcloud', raw); writeJson('data/state.json', state); };

  const crawl = async (user) => {
    const force = keepAll.has(user.toLowerCase());
    // An account newly marked "keep everything" is read again from the start, once.
    const since = full || (force && !state.mixcloud.keptAll.includes(user)) ? null : state.mixcloud.seen[user];
    let url = `https://api.mixcloud.com/${encodeURIComponent(user)}/cloudcasts/?limit=100`;
    let newest = since || '';
    let pages = 0;
    while (url) {
      const page = await get(url);
      if (!page?.data?.length) break;
      pages++;
      let older = 0;
      for (const x of page.data) {
        if (since && x.created_time <= since) { older++; continue; }
        if (x.created_time > newest) newest = x.created_time;
        keep(x, force);
      }
      if (older === page.data.length) break;
      url = page.paging?.next || null;
      await sleep(350);
    }
    if (newest) state.mixcloud.seen[user] = newest;
    if (force && !state.mixcloud.keptAll.includes(user)) state.mixcloud.keptAll.push(user);
    log(`  ${user}: ${pages} page(s)`);
  };

  try {
    log('Mixcloud: archive uploaders');
    for (const user of sources.mixcloud.uploaders) { await crawl(user); save(); }

    log('Mixcloud: searching by event');
    const order = [...eventsDoc.events].sort((a, b) => (b.core ? 1 : 0) - (a.core ? 1 : 0));
    for (const e of order) {
      for (const term of e.search || [e.name]) {
        const maxPages = e.core ? sources.mixcloud.searchPages : Math.max(1, Math.floor(sources.mixcloud.searchPages / 2));
        for (let page = 0; page < maxPages; page++) {
          const res = await get(`https://api.mixcloud.com/search/?q=${encodeURIComponent(term)}&type=cloudcast&limit=100&offset=${page * 100}`);
          if (!res?.data?.length) break;
          res.data.forEach(keep);
          if (res.data.length < 100) break;
          await sleep(350);
        }
      }
      save();
    }

    // Deeper searches: each event with each year it ran and with the DJs and MCs heard there.
    // A search already made in the last 30 days is skipped, so this spreads over several runs.
    log('Mixcloud: searching by event and year, event and DJ');
    state.mixcloud.searched = Array.isArray(state.mixcloud.searched) || !state.mixcloud.searched ? {} : state.mixcloud.searched;
    const facts = {};
    for (const it of Object.values(raw)) {
      const r = parser.parse({ title: it.n, uploader: it.u, tags: it.t });
      if (!r || r.confidence < 1) continue;
      for (const id of r.events) {
        const f = facts[id] ??= { years: new Map(), names: new Map() };
        if (r.year) f.years.set(r.year, (f.years.get(r.year) || 0) + 1);
        for (const n of [...r.djs, ...r.mcs]) f.names.set(n, (f.names.get(n) || 0) + 1);
      }
    }
    const cutoff = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const top = (map, min, max) => [...map.entries()].filter(([, n]) => n >= min).sort((x, y) => y[1] - x[1]).slice(0, max).map(([k]) => k);
    for (const e of order) {
      const f = facts[e.id];
      if (!f) continue;
      const base = (e.search && e.search[0]) || e.name;
      const terms = [
        ...top(f.years, e.core ? 1 : 3, e.core ? 40 : 8).map((y) => `${e.name} ${y}`),
        ...top(f.names, 3, e.core ? 40 : 10).map((n) => `${e.name} ${n}`),
        ...(e.core ? top(f.names, 5, 15).map((n) => `${base} ${n} live`) : []),
      ];
      for (const term of terms) {
        const k = term.toLowerCase();
        if (state.mixcloud.searched[k] && state.mixcloud.searched[k] > cutoff) continue;
        for (let page = 0; page < (e.core ? 2 : 1); page++) {
          const res = await get(`https://api.mixcloud.com/search/?q=${encodeURIComponent(term)}&type=cloudcast&limit=100&offset=${page * 100}`);
          if (!res?.data?.length) break;
          res.data.forEach(keep);
          if (res.data.length < 100) break;
          await sleep(300);
        }
        state.mixcloud.searched[k] = today;
        await sleep(300);
      }
      save();
    }

    // Uploaders who keep turning up with clear matches are worth crawling in full.
    const counts = {};
    for (const it of Object.values(raw)) {
      const r = parser.parse({ title: it.n, uploader: it.u, tags: it.t });
      if (r && r.confidence >= 1) counts[it.u] = (counts[it.u] || 0) + 1;
    }
    const known = new Set([...sources.mixcloud.uploaders, ...state.mixcloud.discovered].map((u) => u.toLowerCase()));
    const fresh = Object.entries(counts).filter(([u, n]) => n >= sources.mixcloud.autoTrustAt && !known.has(u.toLowerCase())).sort((a, b) => b[1] - a[1]).map(([u]) => u);
    if (fresh.length) log(`Mixcloud: ${fresh.length} more uploader(s) found: ${fresh.slice(0, 20).join(', ')}`);
    for (const user of state.mixcloud.discovered) { await crawl(user); save(); }
    for (const user of fresh.slice(0, 150)) { await crawl(user); state.mixcloud.discovered.push(user); save(); }
  } catch (err) {
    if (!(err instanceof Stop)) throw err;
    summary.notes.push('Mixcloud stopped early: ' + err.message);
    log('Mixcloud stopped early: ' + err.message);
  }
  save();
  summary.added.mixcloud = added;
}

// ---------- HearThis ----------

async function hearthis() {
  const raw = readRaw('hearthis');
  let added = 0;
  try {
    log('HearThis: searching by event');
    const order = [...eventsDoc.events].sort((a, b) => (b.core ? 1 : 0) - (a.core ? 1 : 0));
    for (const e of order) {
      for (const term of (e.search || [e.name]).slice(0, e.core ? 6 : 2)) {
        for (let page = 1; page <= (e.core ? 10 : 4); page++) {
          const res = await get(`https://api-v2.hearthis.at/search?t=${encodeURIComponent(term)}&page=${page}&count=20`, { tries: 2 });
          if (!Array.isArray(res) || !res.length) break;
          for (const x of res) {
            const key = (x.permalink_url || '').replace(/^https?:\/\/hearthis\.at\//, '').replace(/\/$/, '');
            if (!key || !x.id || !x.title || (+x.duration && +x.duration < 600)) continue;
            if (!parser.mightMatch(x.title, x.user?.username)) continue;
            if (!raw[key]) added++;
            raw[key] = { n: x.title, u: x.user?.username || '', l: +x.duration || 0, c: (x.created_at || '').slice(0, 10), p: x.thumb || '', pc: +x.playback_count || 0, id: String(x.id), f: raw[key]?.f || today, ...(raw[key]?.dead ? { dead: raw[key].dead } : {}) };
          }
          if (res.length < 20) break;
          await sleep(400);
        }
      }
    }
  } catch (err) {
    if (!(err instanceof Stop)) throw err;
    summary.notes.push('HearThis stopped early: ' + err.message);
  }
  writeRaw('hearthis', raw);
  summary.added.hearthis = added;
}

// ---------- Internet Archive ----------

async function archive() {
  const raw = readRaw('archive');
  let added = 0;
  try {
    log('Internet Archive: searching by event');
    for (const e of eventsDoc.events) {
      if (e.ambiguous && !e.core) continue;
      const q = `title:("${e.name.replace(/^The /, '')}") AND mediatype:(audio)`;
      const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=downloads&rows=${sources.archive.rows}&output=json`;
      const res = await get(url);
      for (const d of res?.response?.docs || []) {
        const title = Array.isArray(d.title) ? d.title[0] : d.title;
        const creator = Array.isArray(d.creator) ? d.creator[0] : d.creator;
        if (!title || !parser.mightMatch(title, creator)) continue;
        if (!raw[d.identifier]) added++;
        raw[d.identifier] = { n: title, u: creator || '', pc: d.downloads || 0, f: raw[d.identifier]?.f || today, ...(raw[d.identifier]?.dead ? { dead: raw[d.identifier].dead } : {}) };
      }
      await sleep(500);
    }
  } catch (err) {
    if (!(err instanceof Stop)) throw err;
    summary.notes.push('Internet Archive stopped early: ' + err.message);
  }
  writeRaw('archive', raw);
  summary.added.archive = added;
}

// ---------- YouTube (needs a free API key in the YT_API_KEY secret) ----------

const isoSeconds = (d) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };

const ytItem = (x, old) => ({ n: x.snippet.title, u: x.snippet.channelTitle, ch: x.snippet.channelId || old?.ch || '', l: isoSeconds(x.contentDetails?.duration), c: (x.snippet.publishedAt || '').slice(0, 10), pc: +(x.statistics?.viewCount || 0), f: old?.f || today, ...(old?.dead ? { dead: old.dead } : {}) });

// Channels that have already given us several sets are read in full. Listing a channel's uploads
// costs 1 unit of the daily YouTube allowance for 50 videos, where a search costs 100.
async function ytchannels() {
  const key = process.env.YT_API_KEY;
  if (!key) { log('YouTube channels: skipped (no YT_API_KEY set)'); return; }
  const raw = readRaw('youtube');
  let added = 0, units = 0;
  const cap = sources.youtube.channelUnitsPerRun || 3000;
  state.youtube.channels ??= {};
  const api = 'https://www.googleapis.com/youtube/v3/';
  try {
    const missing = Object.keys(raw).filter((id) => !raw[id].ch && !raw[id].dead);
    for (let i = 0; i < missing.length && units < cap; i += 50) {
      const v = await get(`${api}videos?part=snippet&id=${missing.slice(i, i + 50).join(',')}&key=${key}`, { tries: 1 }); units++;
      for (const x of v?.items || []) if (raw[x.id]) raw[x.id].ch = x.snippet.channelId || '';
    }
    const counts = {};
    for (const it of Object.values(raw)) {
      if (!it.ch || it.dead) continue;
      const r = parser.parse({ title: it.n, uploader: it.u, tags: [] });
      if (r && r.confidence >= 1) counts[it.ch] = (counts[it.ch] || 0) + 1;
    }
    const cutoff = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const todo = Object.entries(counts).filter(([ch, n]) => n >= (sources.youtube.channelAt || 3) && !(state.youtube.channels[ch] > cutoff)).sort((a, b) => b[1] - a[1]).map(([ch]) => ch);
    log(`YouTube channels: ${todo.length} to read, up to ${cap} units`);
    let read = 0;
    for (const ch of todo) {
      if (units >= cap) break;
      let token = '', pages = 0, finished = false;
      while (units < cap && pages < 60) {
        const p = await get(`${api}playlistItems?part=snippet&maxResults=50&playlistId=UU${ch.slice(2)}${token ? '&pageToken=' + token : ''}&key=${key}`, { tries: 1 }); units++; pages++;
        if (!p) { finished = true; break; }
        const ids = (p.items || []).filter((x) => x.snippet?.resourceId?.videoId && !raw[x.snippet.resourceId.videoId] && parser.mightMatch(x.snippet.title, x.snippet.channelTitle)).map((x) => x.snippet.resourceId.videoId);
        if (ids.length) {
          const v = await get(`${api}videos?part=snippet,contentDetails,statistics,status&id=${ids.join(',')}&key=${key}`, { tries: 1 }); units++;
          for (const x of v?.items || []) {
            if (x.status && x.status.embeddable === false) continue;
            const l = isoSeconds(x.contentDetails?.duration);
            if (l && l < 900) continue;
            if (!raw[x.id]) added++;
            raw[x.id] = ytItem(x, raw[x.id]);
          }
        }
        token = p.nextPageToken || '';
        if (!token) { finished = true; break; }
        await sleep(120);
      }
      if (finished || pages >= 60) state.youtube.channels[ch] = today;
      read++;
      if (read % 10 === 0) { writeRaw('youtube', raw); writeJson('data/state.json', state); }
    }
    log(`YouTube channels: read ${read}, ${units} units, ${added} new`);
  } catch (err) {
    summary.notes.push('YouTube channels stopped early: ' + err.message.replace(key, 'KEY'));
    log('YouTube channels stopped early');
  }
  writeRaw('youtube', raw);
  summary.added.ytchannels = added;
}

async function youtube() {
  const key = process.env.YT_API_KEY;
  if (!key) { log('YouTube: skipped (no YT_API_KEY set)'); summary.notes.push('YouTube skipped: no API key yet'); return; }
  const raw = readRaw('youtube');
  let added = 0;
  const terms = [];
  for (const e of eventsDoc.events) for (const t of (e.search || [e.name]).slice(0, e.core ? 3 : 1)) terms.push(`${t} dj set`);
  const n = Math.min(sources.youtube.queriesPerRun, terms.length);
  try {
    log(`YouTube: ${n} searches this run`);
    for (let i = 0; i < n; i++) {
      const term = terms[(state.youtube.cursor + i) % terms.length];
      const s = await get(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoDuration=long&maxResults=50&q=${encodeURIComponent(term)}&key=${key}`, { tries: 1 });
      const ids = (s?.items || []).filter((x) => parser.mightMatch(x.snippet.title, x.snippet.channelTitle)).map((x) => x.id.videoId);
      if (!ids.length) continue;
      const v = await get(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics,status&id=${ids.join(',')}&key=${key}`, { tries: 1 });
      for (const x of v?.items || []) {
        if (x.status && x.status.embeddable === false) continue;
        const l = isoSeconds(x.contentDetails?.duration);
        if (l && l < 600) continue;
        if (!raw[x.id]) added++;
        raw[x.id] = ytItem(x, raw[x.id]);
      }
      await sleep(200);
    }
    state.youtube.cursor = (state.youtube.cursor + n) % terms.length;
  } catch (err) {
    summary.notes.push('YouTube stopped early: ' + err.message.replace(key, 'KEY'));
    log('YouTube stopped early');
  }
  writeRaw('youtube', raw);
  summary.added.youtube = added;
}

// ---------- Links added by hand (data/manual.json) ----------

async function manual() {
  const list = readJson('data/manual.json', []);
  const raw = readRaw('manual');
  let added = 0;
  for (const entry of list) {
    const info = linkInfo(entry.url || '');
    if (!info) { summary.notes.push('Link not recognised: ' + entry.url); continue; }
    const id = info.platform + ':' + info.key;
    if (raw[id]?.n) continue;
    const oembed = {
      mixcloud: `https://app.mixcloud.com/oembed/?format=json&url=${encodeURIComponent(entry.url)}`,
      youtube: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(entry.url)}`,
      soundcloud: `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(entry.url)}`,
    }[info.platform];
    let title = entry.title || '', author = '';
    try {
      if (oembed) { const o = await get(oembed, { tries: 2 }); if (o) { title = title || o.title || ''; author = o.author_name || ''; } }
      else { const o = await get(`https://archive.org/metadata/${info.key}/metadata`, { tries: 2 }); title = title || o?.result?.title || ''; author = o?.result?.creator || ''; }
    } catch (err) { if (err instanceof Stop) break; }
    if (!title) { summary.notes.push('Could not read: ' + entry.url); continue; }
    raw[id] = { n: title, u: author, f: today };
    added++;
    await sleep(300);
  }
  writeRaw('manual', raw);
  summary.added.manual = added;
}

const jobs = { mixcloud, hearthis, archive, youtube, ytchannels, manual };
for (const name of only) {
  if (!jobs[name]) { log('Unknown source: ' + name); continue; }
  try { await jobs[name](); } catch (err) { summary.notes.push(`${name} failed: ${err.message}`); log(`${name} failed: ${err.stack}`); }
}
summary.finished = new Date().toISOString();
state.runs = [summary, ...(state.runs || [])].slice(0, 12);
writeJson('data/state.json', state);
log(`Done. ${summary.requests} requests. New: ${JSON.stringify(summary.added)}`);
if (summary.notes.length) log('Notes:\n  ' + summary.notes.join('\n  '));
