#!/usr/bin/env node
// Finds uploads of live sets and saves their public details (title, uploader, length, link) to data/raw/.
// It only reads public listings through each site's own API. It never downloads audio.
//
//   node scripts/harvest.mjs --lane mixcloud    one source, with everything that belongs to it
//   node scripts/harvest.mjs --only ytchannels  one job
// It exits with 10 when it was stopped by the clock and has more to do.
//   node scripts/harvest.mjs --budget 400       cap the number of requests
//   node scripts/harvest.mjs --full             ignore "already seen" markers and crawl uploaders from the start

import crypto from 'node:crypto';
import { readJson, writeJson, writeRaw, readRaw, sleep, log } from './lib/io.mjs';
import { makeParser, parseDate } from './lib/parse.mjs';
import { recordings } from './lib/archive.mjs';
import { readMixesdb, layOut } from './lib/mixesdb.mjs';
import { readSites, readPointers } from './lib/sites.mjs';
import { linkInfo } from './lib/links.mjs';
import { readTracks } from './lib/tracks.mjs';
import { readTalk, tunesWeKnow } from './lib/talk.mjs';
import { unpack } from '../js/tapes.js';
import { keyOf } from './lib/songs.mjs';
import { notShow, wasOut, rater, likelyFeeds, fetchFeed, readFeed, plays, siteOf, spelt } from './lib/podcasts.mjs';

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf('--' + name); return i === -1 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
// Each source has a lane of its own, with its own notes and its own files, so they can all be searched at once.
const LANES = { mixcloud: ['mixcloud'], archive: ['archivetracks', 'flyers', 'archive'], youtube: ['yttracks', 'yttalk', 'ytfresh', 'ytlinks', 'ytplaylists', 'ytchannels', 'youtube'], hearthis: ['hearthis'], odysee: ['odysee'], podcasts: ['podcasts'], mixesdb: ['mixesdb'], manual: ['board', 'manual', 'sites', 'pointers'] };
const only = LANES[flag('lane')] || (flag('only') ? String(flag('only')).split(',') : Object.values(LANES).flat());
let unfinished = false;
let budget = +(flag('budget') || 2500);
const full = !!flag('full');
const deadline = Date.now() + +(flag('minutes') || 300) * 60000; // stop in good time, so what was found is always saved

const eventsDoc = readJson('data/events.json');
const artists = readJson('data/artists.json');
const sources = readJson('data/sources.json');
const older = readJson('data/state.json', {}); // where the notes for every source used to be
const mine = Object.keys(LANES).filter((l) => LANES[l].some((n) => only.includes(n)));
const state = Object.fromEntries(Object.keys(LANES).map((l) => [l, readJson(`data/state/${l}.json`, older[l] || {})]));
const saveState = () => { for (const l of mine) writeJson(`data/state/${l}.json`, state[l]); };
state.youtube.cursor ??= 0;

const parser = makeParser(eventsDoc, artists, sources.mixcloud.uploaders);
// Raising "rules" in sources.json makes every uploader, channel and collection be read again from the start,
// which is needed whenever the finder learns to recognise more nights.
const RULES = sources.rules || 1;
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const UA = 'rave-library/1.0 (personal set index; ravelibrary.github.io)';
const today = new Date().toISOString().slice(0, 10);
const summary = { started: new Date().toISOString(), requests: 0, added: {}, notes: [] };

class Stop extends Error {}

const quietUntil = {}; // sites that asked us to slow down, and until when. Everything waits, not just the one that was told.

async function get(url, { tries = 4, timeout = 30000, text = false, post = null } = {}) {
  const host = new URL(url).host;
  for (let attempt = 1; attempt <= tries; attempt++) {
    while (quietUntil[host] > Date.now()) await sleep(quietUntil[host] - Date.now() + 100);
    if (budget <= 0 || Date.now() > deadline) { unfinished = true; throw new Stop('request budget or time used up'); }
    budget--; summary.requests++;
    let res;
    try {
      res = await fetch(url, { headers: { 'User-Agent': UA, Accept: text ? 'text/html' : 'application/json', ...(post && { 'Content-Type': 'application/json' }) }, ...(post && { method: 'POST', body: JSON.stringify(post) }), signal: AbortSignal.timeout(timeout) });
    } catch (err) {
      if (attempt === tries) throw err;
      await sleep(2000 * attempt); continue;
    }
    if (res.status === 404 || res.status === 410) return null; // not there, or gone for good
    if (res.status === 403 && host === 'www.googleapis.com' && /"commentsDisabled"|"videoNotFound"/.test(await res.clone().text().catch(() => ''))) return null; // that video only, not a refusal
    if (res.status === 429 || res.status === 403 || res.status >= 500) {
      const wait = Math.min(+(res.headers.get('retry-after') || 0) * 1000 || 15000 * attempt, 120000);
      log(`  ${res.status} from ${host}, waiting ${Math.round(wait / 1000)}s`);
      if (attempt === tries) throw new Stop(`${host} keeps answering ${res.status}`);
      quietUntil[host] = Math.max(quietUntil[host] || 0, Date.now() + wait);
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} for ${url}`);
    // A site can break off half way through an answer, or send an empty one. That is one page missed, not the end of the round.
    try { const body = await res.text(); return text ? body : JSON.parse(body); }
    catch (err) {
      if (attempt < tries) { await sleep(3000 * attempt); continue; }
      const say = `${host} sent something that could not be read`;
      if (!summary.notes.includes(say)) summary.notes.push(say);
      return null;
    }
  }
}

// Whatever goes wrong part way through a search, what it has found so far is still saved.
function halted(who, err) {
  const say = `${who} ${err instanceof Stop ? 'stopped early' : 'hit a snag'}: ${err.message}`;
  summary.notes.push(say); log(err instanceof Stop ? say : `${say}\n${err.stack}`);
}

// Works through a list a few at a time. One slip (a dropped connection, say) is skipped; if a site has to be
// left alone or time is up, the others finish what they are on and stop too.
async function together(list, job, hands = 3) {
  let i = 0, stopped = null, slips = 0;
  await Promise.all(Array.from({ length: hands }, async () => {
    while (i < list.length && !stopped) {
      const x = list[i++];
      try { await job(x); slips = 0; } catch (err) {
        if (err instanceof Stop) stopped ??= err;
        else if (++slips >= 6) stopped ??= new Stop(err.message);
        else log('  skipped one: ' + err.message);
      }
    }
  }));
  if (stopped) throw stopped;
}

// ---------- Mixcloud ----------

const mcItem = (x) => ({
  n: x.name, u: x.user?.username || '', l: x.audio_length || 0, c: (x.created_time || '').slice(0, 10),
  p: (x.pictures?.large || '').replace(/^https:\/\/thumbnailer\.mixcloud\.com\/unsafe\/\d+x\d+\//, ''),
  t: (x.tags || []).map((t) => t.name).slice(0, 6), pc: x.play_count || 0,
});

async function mixcloud() {
  const raw = readRaw('mixcloud');
  const C = sources.mixcloud, S = state.mixcloud;
  S.seen ??= {}; S.discovered ??= []; S.keptAll ??= []; S.rules ??= {}; S.readAt ??= {}; // accounts read, and when
  S.tapes ??= {}; S.maybe ??= {}; S.probed ??= {}; S.followed ??= {};                    // tape collections, accounts to look at, looked at, trails followed
  S.searched = Array.isArray(S.searched) || !S.searched ? {} : S.searched;
  const keepAll = new Set((C.keepAll || []).map((u) => u.toLowerCase()));
  let added = 0, written = Date.now(), refused = 0;

  // "loose" is for accounts that are plainly collections of old tapes, where "Excel side A 1994" is enough.
  const keep = (x, force = false, loose = false) => {
    if (!x?.key || !x.name || ((x.audio_length || 0) && x.audio_length < 600)) return false;
    const sure = force || parser.mightMatch(x.name, x.user?.username);
    if (!sure && !(loose && parser.tape(x.name))) return false;
    const old = raw[x.key];
    if (!old) added++;
    raw[x.key] = { ...mcItem(x), f: old?.f || today, ...(sure ? {} : { k: 1 }), ...(old?.dead ? { dead: old.dead } : {}) };
    return true;
  };
  const save = (now) => { if (!now && Date.now() - written < 120000) return; writeRaw('mixcloud', raw); saveState(); written = Date.now(); };
  const suggest = (user, votes) => { if (user) S.maybe[user] = (S.maybe[user] || 0) + votes; };

  // Reads one account, newest upload first. A probe gives up after the first page if nothing there is ours.
  const readAll = async (user, probe) => {
    const force = keepAll.has(user.toLowerCase());
    const again = full || (force ? !S.keptAll.includes(user) : (S.rules[user] || 1) < RULES);
    const from = again ? null : S.seen[user];
    let url = `https://api.mixcloud.com/${encodeURIComponent(user)}/cloudcasts/?limit=100`;
    let newest = S.seen[user] || '', pages = 0, total = 0, got = 0;
    const left = [];
    while (url) {
      const page = await get(url, { tries: 3 });
      if (!page?.data?.length) break;
      pages++;
      let older = 0;
      for (const x of page.data) {
        if (from && x.created_time <= from) { older++; continue; }
        if (x.created_time > newest) newest = x.created_time;
        total++;
        if (keep(x, force)) got++; else left.push(x);
      }
      if (older === page.data.length || (probe && !got)) break;
      url = page.paging?.next || null;
      await sleep(250);
    }
    if (!from && got >= 8 && got >= total * 0.4) S.tapes[user] = [got, total];
    if (S.tapes[user]) for (const x of left) if (keep(x, false, true)) got++;
    if (probe && !got) return false;
    if (newest) S.seen[user] = newest;
    S.rules[user] = RULES; S.readAt[user] = today;
    if (force && !S.keptAll.includes(user)) S.keptAll.push(user);
    log(`  ${user}: ${got} of ${total}, ${pages} page(s)`);
    return got > 0;
  };
  // One private or closed account must not end the run, but three refusals in a row mean we should stop asking.
  const crawl = async (user, probe = false) => {
    try { const ok = await readAll(user, probe); refused = 0; return ok; } catch (err) {
      if (/budget or time/.test(err.message) || ++refused >= 3) throw err instanceof Stop ? err : new Stop(err.message);
      S.readAt[user] = today; S.rules[user] = RULES;
      return false;
    }
  };

  // One search, up to a number of pages. Remembered, so the same words are not searched again too soon.
  const search = async (term, pages, days) => {
    const k = 'q:' + term.toLowerCase();
    if (S.searched[k] > daysAgo(days)) return 0;
    let n = 0;
    for (let page = 0; page < pages; page++) {
      const res = await get(`https://api.mixcloud.com/search/?q=${encodeURIComponent(term)}&type=cloudcast&limit=100&offset=${page * 100}`);
      if (!res?.data?.length) break;
      res.data.forEach((x) => keep(x)); n += res.data.length;
      if (res.data.length < 100) break;
      await sleep(250);
    }
    S.searched[k] = today;
    await sleep(250); save();
    return n;
  };
  const dj = (n) => (/^dj /i.test(n) || n.includes(' ') ? n : 'DJ ' + n);

  // Four ways of meeting accounts we have not come across: who the tape collectors follow, accounts with
  // rave words or a DJ's name in their own name, everything filed under rave tags, and what MixesDB links to.
  const trail = async () => {
    const counts = {};
    for (const it of Object.values(raw)) counts[it.u] = (counts[it.u] || 0) + 1;
    const guides = Object.entries(counts).filter(([u, n]) => u && n >= 20).sort((a, b) => b[1] - a[1]).map(([u]) => u).filter((u) => !(S.followed[u] > daysAgo(60)));
    log(`Mixcloud: following the trail from ${guides.length} collector(s)`);
    await together(guides, async (user) => {
      let url = `https://api.mixcloud.com/${encodeURIComponent(user)}/following/?limit=100`;
      for (let page = 0; url && page < 20; page++) {
        const res = await get(url, { tries: 2 });
        if (!res?.data?.length) break;
        res.data.forEach((x) => suggest(x.username, 1));
        url = res.paging?.next || null;
        await sleep(200);
      }
      S.followed[user] = today; save();
    });
  };
  // Ravers keep lists of their own: the sets they have saved and the playlists they have made. Whoever saved a set from "Your
  // scene", or runs a tape collection, is asked, as their lists lead to uploads and uploaders that no search turns up.
  const RAVE_LIST = /\b(?:rave|ravers?|ravin|hard ?core|old ?sk(?:oo|u)l|old school|jungle|makina|bounce|donk|tape ?packs?|gabber|warehouse|techno|90'?s)\b/i;
  const fans = async (most) => {
    S.fans ??= {}; S.asked ??= {}; S.fanRead ??= {};
    const mark = (key) => crypto.createHash('sha1').update(key).digest('base64url').slice(0, 7);
    const scene = new Map(eventsDoc.events.filter((e) => e.core).map((e) => [e.id, ['yorkshire', 'northeast'].indexOf(e.group) + 1 || 3])); // closest to home first
    const ours = Object.entries(raw).filter(([key, it]) => !it.dead && !S.asked[mark(key)])
      .map(([key, it]) => [key, Math.min(...(parser.parse({ title: it.n, uploader: it.u, tags: it.t })?.events || []).map((id) => scene.get(id) || 9), 9)])
      .filter((x) => x[1] < 9).sort((a, b) => a[1] - b[1]).map(([key]) => key);
    log(`Mixcloud: asking who saved ${Math.min(most, ours.length)} of ${ours.length} sets from our own scene`);
    await together(ours.slice(0, most), async (key) => {
      const res = await get(`https://api.mixcloud.com${key}favorites/?limit=100`, { tries: 2 });
      for (const x of res?.data || []) if (x.username) S.fans[x.username] = (S.fans[x.username] || 0) + 1;
      S.asked[mark(key)] = 1; save(); await sleep(150);
    });
    const counts = {};
    for (const it of Object.values(raw)) counts[it.u] = (counts[it.u] || 0) + 1;
    for (const [u, n] of Object.entries(counts)) if (u && n >= 30) S.fans[u] = Math.max(S.fans[u] || 0, 5);
    const list = Object.entries(S.fans).filter(([u, n]) => n >= 2 && !(S.fanRead[u] > daysAgo(60))).sort((a, b) => b[1] - a[1]).map(([u]) => u);
    const before = added;
    log(`Mixcloud: reading the saved sets and playlists of ${Math.min(most, list.length)} of ${list.length} raver(s)`);
    await together(list.slice(0, most), async (user) => {
      const lists = [[`/${encodeURIComponent(user)}/favorites/`, false]];
      const made = await get(`https://api.mixcloud.com/${encodeURIComponent(user)}/playlists/?limit=100`, { tries: 2 });
      for (const p of made?.data || []) if (p.key && lists.length < 15 && (parser.names(p.name || '') || RAVE_LIST.test(p.name || ''))) lists.push([p.key + 'cloudcasts/', true]);
      for (const [path, loose] of lists) {
        let url = `https://api.mixcloud.com${path}?limit=100`;
        for (let page = 0; url && page < 5; page++) {
          const res = await get(url, { tries: 2 });
          if (!res?.data?.length) break;
          for (const x of res.data) suggest(x.user?.username, keep(x, false, loose) ? 3 : 0.2);
          url = res.paging?.next || null;
          await sleep(150);
        }
      }
      suggest(user, 1);
      S.fanRead[user] = today; save(); await sleep(150);
    });
    log(`  ${added - before} more set(s) from their lists`);
  };
  const people = async () => {
    const words = [...(C.peopleTerms || []).map((t) => [t, 3, 100]), ...eventsDoc.events.filter((e) => !e.ambiguous).map((e) => [e.name, 1, 30]), ...[...artists.djs.map(dj), ...artists.mcs.map((n) => (/^mc /i.test(n) ? n : 'MC ' + n)), ...(artists.alsoSearch || [])].map((n) => [n, 1, 6])];
    log(`Mixcloud: looking for accounts by ${words.length} names`);
    await together(words, async ([t, pages, each]) => {
      const k = 'u:' + t.toLowerCase();
      if (S.searched[k] > daysAgo(45)) return;
      for (let page = 0; page < pages; page++) {
        const res = await get(`https://api.mixcloud.com/search/?q=${encodeURIComponent(t)}&type=user&limit=${each}&offset=${page * each}`);
        if (!res?.data?.length) break;
        res.data.forEach((x) => suggest(x.username, page ? 1 : 1.5));
        if (res.data.length < each) break;
        await sleep(200);
      }
      S.searched[k] = today; save(); await sleep(200);
    });
  };
  const tags = async () => {
    log(`Mixcloud: reading ${(C.tags || []).length} tags`);
    await together((C.tags || []).flatMap((t) => [[`tag/${t}/new`, 25, 5], [`discover/${t}/popular`, 10, 30]]), async ([path, most, days]) => {
      const k = 't:' + path;
      if (S.searched[k] > daysAgo(days)) return;
      let url = `https://api.mixcloud.com/${path}/?limit=100`;
      for (let page = 0; url && page < most; page++) {
        const res = await get(url, { tries: 2 });
        if (!res?.data?.length) break;
        for (const x of res.data) { const ours = keep(x); suggest(x.user?.username, ours ? 2 : 0.4); }
        url = res.paging?.next || null;
        await sleep(200);
      }
      S.searched[k] = today; save(); await sleep(200);
    });
  };
  const probeAll = async (most) => {
    for (const k of Object.keys(readRaw('mixesdb'))) if (k.startsWith('mixcloud:/')) suggest(k.split('/')[1], 3);
    // Most people go by one name everywhere, so whoever we know on SoundCloud is looked for here as well.
    const met = new Set([...Object.keys(S.seen), ...Object.keys(S.probed), ...S.discovered].map(spelt));
    for (const u of onSoundCloud()) if (!/^user-?\d/.test(u) && !met.has(spelt(u))) S.maybe[u] = Math.max(S.maybe[u] || 0, 50);
    const skip = new Set([...C.uploaders, ...S.discovered].map((u) => u.toLowerCase()));
    const list = Object.entries(S.maybe).filter(([u]) => !S.probed[u] && !skip.has(u.toLowerCase())).sort((a, b) => b[1] - a[1]).map(([u]) => u);
    log(`Mixcloud: ${list.length} account(s) to look at, ${Math.min(most, list.length)} now`);
    let good = 0;
    await together(list.slice(0, most), async (user) => {
      if (await crawl(user, true)) { S.discovered.push(user); good++; } else S.probed[user] = today;
      delete S.maybe[user]; save(); await sleep(200);
    });
    log(`  ${good} of them have sets for us`);
  };
  // Anyone who has uploaded a set we want probably has more, so their whole list is read.
  const newUploaders = async () => {
    const counts = {};
    for (const it of Object.values(raw)) {
      const r = parser.parse({ title: it.n, uploader: it.u, tags: it.t });
      if (r && r.confidence >= 1) counts[it.u] = (counts[it.u] || 0) + 1;
    }
    const known = new Set([...C.uploaders, ...S.discovered].map((u) => u.toLowerCase()));
    const fresh = Object.entries(counts).filter(([u, n]) => u && n >= sources.mixcloud.autoTrustAt && !known.has(u.toLowerCase())).sort((a, b) => b[1] - a[1]).map(([u]) => u);
    log(`Mixcloud: ${fresh.length} more uploader(s) to read`);
    await together(fresh.slice(0, 2500), async (user) => { await crawl(user); S.discovered.push(user); save(); });
  };

  try {
    log('Mixcloud: the wanted list');
    for (const t of wantedTerms()) await search(t, 2, 1);
    log('Mixcloud: archive uploaders');
    await together(sources.mixcloud.uploaders, async (user) => { await crawl(user); save(); });
    await newUploaders();
    await fans(2500);
    // Then the ones due another look, those with the most for us first.
    const size = {};
    for (const it of Object.values(raw)) size[it.u] = (size[it.u] || 0) + 1;
    const due = [...S.discovered].filter((u) => !(S.readAt[u] > daysAgo(7)) || (S.rules[u] || 1) < RULES).sort((a, b) => (size[b] || 0) - (size[a] || 0));
    log(`Mixcloud: ${due.length} account(s) due another look`);
    await together(due, async (user) => { await crawl(user); save(); });
    await trail(); await people(); await tags();
    await probeAll(3000);

    log('Mixcloud: searching by event');
    const order = [...eventsDoc.events].sort((a, b) => (b.core ? 1 : 0) - (a.core ? 1 : 0));
    await together(order.flatMap((e) => (e.search || [e.name]).map((term) => [e, term])), ([e, term]) => search(term, e.core ? sources.mixcloud.searchPages : Math.max(1, Math.floor(sources.mixcloud.searchPages / 2)), 6));

    // Every DJ and MC we know, and for the busy ones each of the rave years.
    log('Mixcloud: searching by DJ and MC');
    await together(artists.djs, async (n) => { if (await search(dj(n), 6, 30) >= 200) S.busy = [...new Set([...(S.busy || []), n])]; });
    await together(artists.mcs, (n) => search(/^mc /i.test(n) ? n : 'MC ' + n, 6, 30));
    await together(artists.alsoSearch || [], (n) => search(n, 6, 30));
    const years = Array.from({ length: 18 }, (_, i) => 1990 + i);
    await together((S.busy || []).flatMap((n) => years.map((y) => `${n} ${y}`)), (term) => search(term, 2, 60));

    // Deeper searches: each event with each year it ran and with the DJs and MCs heard there.
    // A search already made in the last 30 days is skipped, so this spreads over several runs.
    log('Mixcloud: searching by event and year, event and DJ');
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
    await together(order, async (e) => {
      const f = facts[e.id];
      if (!f) return;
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
          res.data.forEach((x) => keep(x));
          if (res.data.length < 100) break;
          await sleep(300);
        }
        state.mixcloud.searched[k] = today;
        await sleep(300);
      }
      save();
    });

    await newUploaders();
    await probeAll(Infinity);
  } catch (err) {
    halted('Mixcloud', err);
  }
  save(true);
  summary.added.mixcloud = added;
}

// ---------- Track lists ----------
// Where somebody has typed out what was played, the names of the tunes are kept, so a set can be found by song. Each source has a
// list of its own (data/raw/tracks-...), in which 0 means it has been looked at and there was nothing.

const folk = new Set([...artists.djs, ...artists.mcs, ...Object.keys(artists.aliases)].map((n) => n.toLowerCase()));
const nights = parser.events.filter((e) => !e.ambiguous && !e.common && !e.strict).flatMap((e) => e.res);
const lookingOut = { isDj: (t) => folk.has(t.toLowerCase()), isNight: (t) => nights.some((r) => { r.lastIndex = 0; return r.test(t); }) };
const lists = {};
const listsOf = (lane) => (lists[lane] ??= readRaw('tracks-' + lane));
const noteTracks = (lane, key, text) => { const found = readTracks(text, lookingOut); listsOf(lane)[key] = found.length ? found : 0; if (found.length) summary.added.tracks = (summary.added.tracks || 0) + 1; };
const saveTracks = () => { for (const [lane, all] of Object.entries(lists)) writeRaw('tracks-' + lane, all); };

// Most of what turns up is never shown, so only what the library holds at the moment is asked about. The site itself says what that is.
let held = null;
const heldSets = new Map(); // the videos among them, and which events they are from
async function inLibrary(platform) {
  if (!held) {
    const at = 'https://ravelibrary.github.io/data/', first = await get(at + 'lib.json', { timeout: 180000 }), rest = first?.more ? await get(at + 'rest.json', { timeout: 180000 }) : null;
    held = new Map();
    for (const s of unpack(first, rest?.v === first.v ? rest : undefined).sets) { if (!held.has(s.platform)) held.set(s.platform, new Set()); held.get(s.platform).add(s.key); if (s.platform === 'youtube') heldSets.set(s.key, s.events); }
  }
  return held.get(platform) || new Set();
}

// The Internet Archive gives what was written about several recordings at a time, as long as the question isn't too long. Only items
// that hold a single recording are asked about, because then the words are about that one.
async function archivetracks() {
  const had = listsOf('archive');
  try {
    const todo = [...await inLibrary('archive')].filter((k) => !k.includes('/') && !(k in had));
    log(`Internet Archive: looking for track lists with ${todo.length} recordings`);
    while (todo.length) {
      const some = []; let size = 0;
      while (todo.length && some.length < 40 && size + todo[0].length < 1300) { size += todo[0].length + 14; some.push(todo.shift()); }
      if (!some.length) { todo.shift(); continue; }
      let res = null;
      try { res = await get(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(`identifier:(${some.map((id) => `"${id}"`).join(' OR ')})`)}&fl[]=identifier&fl[]=description&rows=60&output=json`); } catch (err) { if (!/^400 /.test(err.message)) throw err; }
      const said = new Map((res?.response?.docs || []).map((d) => [d.identifier, [d.description || ''].flat().join('\n')]));
      for (const id of some) noteTracks('archive', id, said.get(id));
      await sleep(400);
    }
  } catch (err) { halted('Internet Archive track lists', err); }
}

// Fifty videos for one unit, so every video we hold has been looked at within a day.
async function yttracks() {
  const key = process.env.YT_API_KEY, had = listsOf('youtube');
  if (!key) return;
  const S = state.youtube;
  if (!(S.tunes > daysAgo(28))) { for (const id of Object.keys(had)) delete had[id]; S.tunes = today; } // YouTube wants what it says asked for afresh every month
  try {
    const todo = [...await inLibrary('youtube')].filter((id) => !(id in had));
    log(`YouTube: looking for track lists with ${todo.length} videos`);
    for (let i = 0; i < todo.length; i += 50) {
      const some = todo.slice(i, i + 50);
      const v = await get(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${some.join(',')}&key=${key}`, { tries: 1 });
      if (!v?.items) break;
      for (const id of some) had[id] = 0;
      for (const x of v.items) noteTracks('youtube', x.id, x.snippet?.description);
      await sleep(80);
    }
  } catch (err) { halted('YouTube track lists', err); }
}

// What people have said under the videos in the library: sometimes the whole list, more often one tune at a time. Each video costs a
// unit, so only so many are read in a day, our own scene first and then the ones that have been played the most.
const everyList = () => ['archive', 'youtube', 'podcasts', 'hearthis', 'odysee'].flatMap((l) => Object.values(lists[l] || readRaw('tracks-' + l)));
async function yttalk() {
  const key = process.env.YT_API_KEY, had = listsOf('yttalk'), S = state.youtube, api = 'https://www.googleapis.com/youtube/v3/';
  if (!key) return;
  const day = Math.floor(Date.now() / 864e5), reset = new Date(Date.now() - 8 * 36e5).toISOString().slice(0, 10); // the allowance starts again at midnight in California
  if (S.talk?.day !== reset) S.talk = { day: reset, used: 0 };
  const cap = sources.youtube.talkPerDay || 2500;
  let found = 0, looked = 0;
  try {
    await inLibrary('youtube');
    const raw = readRaw('youtube'), ours = new Set(eventsDoc.events.filter((e) => e.core).map((e) => e.id)), core = (id) => heldSets.get(id)?.some((e) => ours.has(e)) || false;
    // Second copies of a set count as well, because the talk under one of them does for them all.
    for (const [id, it] of Object.entries(raw)) if (!it.dead && !heldSets.has(id)) { const r = parser.parse({ title: it.n, uploader: it.u, tags: [] }); if (r?.events.some((e) => ours.has(e))) heldSets.set(id, r.events); }
    // YouTube wants what it says asked for afresh every month. A video where nobody had named anything can wait longer.
    for (const [id, x] of Object.entries(had)) if (x?.d && (day - x.d >= 29 || !heldSets.has(id))) had[id] = 0;
    const due = [...heldSets.keys()].filter((id) => { const x = had[id]; return !x || (x.d ? day - x.d >= 26 : day - x >= 120); });
    const rank = (id) => (had[id]?.d || had[id] === 0 ? 0 : core(id) ? 1 : 2);
    due.sort((a, b) => rank(a) - rank(b) || (raw[b]?.pc || 0) - (raw[a]?.pc || 0));
    log(`YouTube: ${due.length} videos whose comments haven't been read lately, ${Math.max(0, cap - S.talk.used)} units to spend on them`);
    const known = due.length && S.talk.used < cap ? tunesWeKnow(everyList()) : null;
    for (let i = 0; i < due.length && S.talk.used < cap; i += 50) {
      const some = due.slice(i, i + 50), v = await get(`${api}videos?part=statistics&id=${some.join(',')}&key=${key}`, { tries: 1 }); S.talk.used++;
      if (!v?.items) break;
      const said = new Map(v.items.map((x) => [x.id, +(x.statistics?.commentCount || 0)]));
      for (const id of some) {
        if ((said.get(id) || 0) < (core(id) ? 1 : 3)) { had[id] = day; continue; }
        if (S.talk.used >= cap) break;
        const c = await get(`${api}commentThreads?part=snippet,replies&videoId=${id}&maxResults=100&order=relevance&textFormat=plainText&key=${key}`, { tries: 1 }); S.talk.used++; looked++;
        const words = (x) => x?.snippet?.textDisplay || '';
        const got = readTalk((c?.items || []).map((t) => ({ text: words(t.snippet?.topLevelComment), replies: (t.replies?.comments || []).map(words) })), { ...lookingOut, known, length: raw[id]?.l || 0 });
        had[id] = got ? { ...got, d: day } : day; if (got) found++;
        await sleep(60);
      }
    }
    log(`YouTube: read the comments on ${looked} videos, and ${found} of them name tunes`);
  } catch (err) { halted('YouTube comments', new Stop(err.message.replace(key, 'KEY'))); }
  summary.added.talk = found;
}

// ---------- HearThis ----------

async function hearthis() {
  const raw = readRaw('hearthis');
  let added = 0;
  state.hearthis ??= {};
  if (state.hearthis.v !== 2) Object.assign(state.hearthis, { v: 2, searched: {}, read: {} }); // one round's finds were lost, so ask it everything again
  const take = (res) => {
    for (const x of res) {
      const key = (x?.permalink_url || '').replace(/^https?:\/\/hearthis\.at\//, '').replace(/\/$/, '');
      if (!key || !x.id || !x.title || (+x.duration && +x.duration < 600)) continue;
      if (!parser.mightMatch(x.title, x.user?.username)) continue;
      if (!raw[key]) added++;
      if (typeof x.description === 'string') noteTracks('hearthis', key, x.description);
      raw[key] = { n: x.title, u: x.user?.username || '', l: +x.duration || 0, c: (x.created_at || '').slice(0, 10), p: x.thumb || '', pc: +x.playback_count || 0, id: String(x.id), f: raw[key]?.f || today, ...(raw[key]?.dead ? { dead: raw[key].dead } : {}) };
    }
  };
  // It asks anybody in a hurry to slow down, so this goes at a walk, and slower still after being asked.
  let pause = 6000, rests = 0;
  const ask = async (url) => {
    for (;;) try { return await get(url, { tries: 3 }); } catch (err) {
      if (!/keeps answering 429/.test(err.message) || ++rests > 4) throw err;
      log('  HearThis asked us to slow down, so having a rest');
      pause += 3000; await sleep(15 * 60000);
    }
  };
  const pages = async (url, most) => {
    for (let page = 1; page <= most; page++) {
      const res = await ask(`${url}&page=${page}&count=20`);
      if (!Array.isArray(res) || !res.length) break;
      take(res);
      if (res.length < 20) break;
      await sleep(pause);
    }
  };
  const search = async (term, most, days) => {
    const k = term.toLowerCase();
    if (state.hearthis.searched[k] > daysAgo(days)) return;
    await pages(`https://api-v2.hearthis.at/search?t=${encodeURIComponent(term)}`, most);
    state.hearthis.searched[k] = today;
    await sleep(pause);
  };
  try {
    const nights = async (core) => { for (const e of eventsDoc.events) if (Boolean(e.core) === core) for (const term of (e.search || [e.name]).slice(0, core ? 6 : 2)) await search(term, core ? 10 : 4, core ? 6 : 20); };
    log('HearThis: searching for our own scene');
    await nights(true);
    log('HearThis: reading accounts');
    for (const user of new Set([...(sources.hearthis?.accounts || []), ...Object.keys(raw).map((k) => k.split('/')[0]), ...(state.podcasts.hearthis || [])])) {
      if (state.hearthis.read[user] >= RULES) continue;
      await pages(`https://api-v2.hearthis.at/${encodeURIComponent(user)}/?type=tracks`, 50);
      state.hearthis.read[user] = RULES;
    }
    log('HearThis: searching by event');
    await nights(false);
    log('HearThis: searching by DJ');
    for (const n of artists.djs) await search(n.includes(' ') ? n : 'DJ ' + n, 3, 30);
    const todo = [...await inLibrary('hearthis')].filter((k) => !(k in listsOf('hearthis')));
    log(`HearThis: looking for track lists with ${Math.min(todo.length, 300)} of ${todo.length} recordings`);
    for (const key of todo.slice(0, 300)) { const x = await ask(`https://api-v2.hearthis.at/${key.split('/').map(encodeURIComponent).join('/')}/`); noteTracks('hearthis', key, [x].flat()[0]?.description); await sleep(pause); }
  } catch (err) {
    halted('HearThis', err);
  }
  writeRaw('hearthis', raw);
  summary.added.hearthis = added;
}

// ---------- Internet Archive ----------

async function archive() {
  const raw = readRaw('archive');
  const A = sources.archive;
  let added = 0;
  const S = state.archive; S.opened ??= {};
  const has = (t) => parser.names(t);
  has.date = (t) => { const d = parseDate(t); return d.date || (d.year ? String(d.year) : ''); };
  const one = (v) => (Array.isArray(v) ? v[0] : v) || '';
  const save = () => { writeRaw('archive', raw); saveState(); };
  const packs = new Set(A.items || []);
  const list = new Set(A.items || []); // items to open, collections first

  // Plenty of things share a name with a rave. Only open the ones that also name a DJ or MC we know,
  // carry a date from the rave years, or say in so many words that they are rave recordings.
  const known = new RegExp('\\b(?:' + [...artists.djs, ...artists.mcs, ...Object.keys(artists.aliases)].filter((n) => n.length > 4).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'i');
  has.dj = (t) => known.test(t.replace(/_/g, ' '));
  has.pack = (id) => packs.has(id);
  const worth = (t) => {
    if (/\b(?:podcast|episode|sermon|soundtrack|ost|gameplay|audiobook|discography|album|single|ep)\b/i.test(t)) return false;
    if (parser.liveSet(t, '')) return true;
    const y = parseDate(t).year;
    return known.test(t) || (y >= 1988 && y <= 2012 && /@|\blive\b|rave|hardcore|jungle|tape|\bdj\b/i.test(t)) || /tape ?pack|rave (?:tape|set|mix)/i.test(t);
  };
  S.people ??= {}; S.asked ??= {};
  const find = async (q, trusted = false) => {
    for (let page = 1; page <= 5; page++) {
      const res = await get(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=downloads&rows=${A.rows}&page=${page}&output=json`);
      const docs = res?.response?.docs || [];
      for (const d of docs) {
        const title = one(d.title), creator = one(d.creator);
        if (!title || packs.has(d.identifier) || !parser.mightMatch(title, creator)) continue;
        if (!raw[d.identifier]) added++;
        const old = raw[d.identifier] || {};
        raw[d.identifier] = { ...old, n: title, u: creator || '', pc: d.downloads || 0, f: old.f || today };
        if (trusted || worth(title.replace(/_/g, ' '))) list.add(d.identifier);
      }
      if (docs.length < A.rows) break;
      await sleep(400);
    }
    await sleep(400);
  };

  // Items listed under "again" were misread once: what they gave is dropped and they are read afresh.
  S.again ??= {};
  for (const [id, version] of Object.entries(A.again || {})) if (S.again[id] !== version) {
    for (const k of Object.keys(raw)) if (k.startsWith(id + '/')) delete raw[k];
    delete S.opened[id]; S.again[id] = version; list.add(id);
  }

  // An item can hold one set or hundreds. Each recording inside becomes a set of its own.
  const seenTitles = new Map();
  for (const [k, it] of Object.entries(raw)) if (k.includes('/')) seenTitles.set(it.n.toLowerCase(), it.l || 0);
  const open = async (id) => {
    if (S.opened[id] >= RULES) return;
    const meta = await get('https://archive.org/metadata/' + id, { tries: 2, timeout: 180000 });
    S.opened[id] = RULES;
    const own = raw[id];
    if (!meta?.files) return;
    const all = recordings(id, meta, has);
    const by = String(one(meta.metadata?.uploader) || '');
    const year = (t) => parseDate(t).year;
    // The biggest collections mix club nights with radio shows, so only events we list are taken from those.
    const wanted = all.filter((r) => (A.eventsOnly || []).includes(id) ? parser.names(r.title) : parser.mightMatch(r.title, '') || (packs.has(id) && !(A.strict || []).includes(id) && / @ /.test(r.title) && year(r.title) && year(r.title) <= 2012));
    if (own && all.length === 1) { Object.assign(own, { l: all[0].length, fn: all[0].key.slice(id.length + 1) }); if (all[0].venue) own.v = all[0].venue; return; }
    if (by && wanted.length) S.people[by] = (S.people[by] || 0) + wanted.length;
    if (own && (!all.length || wanted.length)) own.multi = 1; // nothing long enough to be a set, or listed one by one below
    const label = (all.mixed ? one(meta.metadata?.creator) || 'A tape collection' : String(one(meta.metadata?.title) || id)).slice(0, 60);
    for (const r of wanted) {
      const t = r.title.toLowerCase();
      if (!raw[r.key]) {
        // The big collections overlap, so the same recording under a second roof is left out.
        if (seenTitles.has(t) && Math.abs(seenTitles.get(t) - r.length) < 30) continue;
        added++;
      }
      seenTitles.set(t, r.length);
      raw[r.key] = { n: r.title, u: label, l: r.length, ...(r.venue ? { v: r.venue } : {}), ...(packs.has(id) ? { ka: 1 } : {}), f: raw[r.key]?.f || today };
    }
    log(`  ${id}: ${wanted.length} of ${all.length} recordings`);
  };

  try {
    log('Internet Archive: tape collections');
    for (const id of [...Object.keys(A.again || {}), ...(A.items || [])]) { await open(id); save(); await sleep(300); }
    if (flag('packs')) throw new Stop('collections only, as asked');
    log('Internet Archive: searching');
    for (const k of Object.keys(readRaw('mixesdb'))) if (k.startsWith('archive:')) list.add(k.slice(8).split('/')[0]);
    for (const u of A.uploaders || []) await find(`uploader:(${u}) AND mediatype:(audio OR movies)`, true);
    for (const q of A.queries || []) await find(`(${q}) AND mediatype:(audio OR movies)`);
    for (const c of A.collections || []) await find(`collection:(${c}) AND mediatype:(audio OR movies)`);
    for (const e of eventsDoc.events) await find(`title:("${e.name.replace(/^The /, '')}") AND mediatype:(audio OR movies)`);
    const names = [...artists.djs, ...artists.mcs.filter((n) => n.length > 5), ...(artists.alsoSearch || [])].map((n) => n.replace(/[^\w ]+/g, ' ').trim()).filter((n) => n.length > 3);
    for (let i = 0; i < names.length; i += 12) await find(`mediatype:(audio OR movies) AND title:(${names.slice(i, i + 12).map((n) => `"${/ |^dj/i.test(n) || n.length > 7 ? n : 'dj ' + n}"`).join(' OR ')})`);
    log(`Internet Archive: opening ${list.size} items`);
    let n = 0;
    const waiting = [...list].filter((id) => !(S.opened[id] >= RULES));
    const worker = async () => {
      while (waiting.length) {
        await open(waiting.shift()).catch((err) => { if (err instanceof Stop) { waiting.length = 0; throw err; } });
        if (++n % 200 === 0) save();
        await sleep(200);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    // Anyone who has shared a few rave tapes there has usually shared more.
    for (let round = 0; round < 3; round++) {
      const more = Object.entries(S.people).filter(([u, k]) => k >= 2 && !(S.asked[u] > daysAgo(30))).sort((a, b) => b[1] - a[1]).map(([u]) => u);
      if (!more.length) break;
      log(`Internet Archive: ${more.length} more people to look at`);
      for (const u of more) { await find(`uploader:("${u}") AND mediatype:(audio OR movies)`, true); S.asked[u] = today; }
      waiting.push(...[...list].filter((id) => !(S.opened[id] >= RULES)));
      await Promise.all([worker(), worker(), worker()]);
      save();
    }
  } catch (err) {
    halted('Internet Archive', err);
  }
  save();
  summary.added.archive = added;
}

// ---------- Original flyers scanned into the Internet Archive ----------
// Only the address of each scan is saved. The app shows it from there, next to the night it was for.

const FLYER_EVENTS = [[/amnesia/, 'amnesia-house'], [/raindance/, 'raindance'], [/fantazia/, 'fantazia'], [/pande|pademon|andromed/, 'pandemonium'], [/perception/, 'perception'], [/universe/, 'universe'], [/helter/, 'helter-skelter'], [/obsession/, 'obsession'], [/danceplan/, 'dance-planet'], [/supernova/, 'esp-supernova'], [/dreamscape/, 'dreamscape'], [/quest/, 'quest'], [/interdance/, 'interdance'], [/lab[er]+[iy]nth|labrynth/, 'labrynth'], [/worlddance/, 'world-dance'], [/kinetic/, 'club-kinetic'], [/desire/, 'desire'], [/fibre/, 'fibre-optic'], [/vision/, 'vision'], [/dancetrance/, 'dance-trance'], [/entropy/, 'entropy'], [/awol/, 'awol'], [/sunrise/, 'sunrise'], [/energy/, 'energy'], [/biology/, 'biology'], [/adrenalin/, 'adrenalin'], [/quadrant/, 'quadrant-park'], [/spiral/, 'spiral-tribe'], [/moondance/, 'moondance'], [/elevation/, 'elevation'], [/storm/, 'storm'], [/shelley/, 'shelleys'], [/hacienda/, 'hacienda'], [/eclipse|newage/, 'eclipse'], [/edge/, 'the-edge'], [/uprising/, 'uprising'], [/di[sz]+tru/, 'dizstruxshon'], [/vibealite/, 'vibealite'], [/tribal/, 'tribal-gathering']];

function readFlyer(name) {
  const dirs = name.toLowerCase().split('/');
  const base = dirs.pop().replace(/\.[a-z]+$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const dir = dirs.pop() || '';
  const flat = (s) => s.replace(/[^a-z0-9]+/g, '');
  const hit = FLYER_EVENTS.find(([r]) => r.test(flat(base))) || FLYER_EVENTS.find(([r]) => r.test(flat(dir)));
  if (!hit) return null;
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  let date = '', m;
  // The day written on the scan itself ("pande_and_04_29_01_93") counts for more than the folder it was put in.
  if ((m = /(?<!\d)([0-3]\d) ([01]\d) (9\d)(?!\d)/.exec(base)) && +m[2] > 0 && +m[2] < 13 && +m[1] > 0 && +m[1] < 32) date = '19' + m[3] + '-' + m[2] + '-' + m[1];
  else if ((m = /^(\d\d)_(\d\d)_(\d\d)/.exec(dir))) date = '19' + m[1] + '-' + m[2] + '-' + m[3];
  else if ((m = /nye ?(\d\d)/.exec(base))) date = '19' + m[1] + '-12-31';
  else if ((m = /(\d{1,2})? ?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* ?(?:19)?(8\d|9\d)/.exec(base))) date = '19' + m[3] + '-' + String(months.indexOf(m[2]) + 1).padStart(2, '0') + (+m[1] > 0 && +m[1] < 32 ? '-' + m[1].padStart(2, '0') : '');
  else if ((m = /(?:^|\/)(19\d\d)\//.exec(name))) date = m[1];
  const back = / b(?: \d)?$| back$|\db$/.test(base);
  return { e: hit[1], d: date, back, pair: dir + '|' + base.replace(/ ?(?:b|f|back|front)$/, '') };
}

async function flyers() {
  const found = new Map();
  for (const id of sources.archive.flyers || []) {
    const meta = await get('https://archive.org/metadata/' + id, { tries: 2, timeout: 180000 });
    for (const f of meta?.files || []) {
      if (!/\.jpe?g$/i.test(f.name) || f.source !== 'original' || /gallery|albumart|folder|cover/i.test(f.name) || +f.size > 4e6) continue;
      const r = readFlyer(f.name);
      if (!r) continue;
      const k = r.e + '|' + r.pair;
      const row = found.get(k) || { e: r.e, d: r.d };
      if (r.back) row.b ??= id + '/' + f.name; else row.f ??= id + '/' + f.name;
      found.set(k, row);
    }
    await sleep(500);
  }
  // Some scans are in two folders. The one that says more about the day is kept.
  const once = new Map();
  for (const r of [...found.values()].map((r) => (r.f ? r : { e: r.e, d: r.d, f: r.b }))) { const n = r.f.split('/').pop().toLowerCase(), o = once.get(n); if (!o || r.d.length > o.d.length) once.set(n, r); }
  const list = [...once.values()].sort((a, b) => a.d.localeCompare(b.d) || a.e.localeCompare(b.e));
  if (list.length) writeJson('data/flyers.json', list);
  summary.added.flyers = list.length;
}

// ---------- YouTube (needs a free API key in the YT_API_KEY secret) ----------

const isoSeconds = (d) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };

const ytItem = (x, old) => (typeof x.id === 'string' && x.snippet.description !== undefined && noteTracks('youtube', x.id, x.snippet.description), { n: x.snippet.title, u: x.snippet.channelTitle, ch: x.snippet.channelId || old?.ch || '', l: isoSeconds(x.contentDetails?.duration), c: (x.snippet.publishedAt || '').slice(0, 10), pc: +(x.statistics?.viewCount || 0), f: old?.f || today, ...(old?.dead ? { dead: old.dead } : {}) });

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
    state.youtube.rules ??= {};
    const fresh = (ch) => state.youtube.channels[ch] > daysAgo(30) && (state.youtube.rules[ch] || 1) >= RULES;
    // Channels never read come first, then the ones due another look.
    const todo = Object.entries(counts).filter(([ch, n]) => n >= (sources.youtube.channelAt || 3) && !fresh(ch)).sort((a, b) => (state.youtube.channels[a[0]] ? 1 : 0) - (state.youtube.channels[b[0]] ? 1 : 0) || b[1] - a[1]).map(([ch]) => ch);
    log(`YouTube channels: ${todo.length} to read, up to ${cap} units`);
    let read = 0;
    for (const ch of todo) {
      if (units >= cap) break;
      let token = '', pages = 0, finished = false, total = 0, got = 0;
      const plain = []; // titles that name no event, kept back until we know what sort of channel this is
      while (units < cap && pages < 60) {
        const p = await get(`${api}playlistItems?part=snippet&maxResults=50&playlistId=UU${ch.slice(2)}${token ? '&pageToken=' + token : ''}&key=${key}`, { tries: 1 }); units++; pages++;
        if (!p) { finished = true; break; }
        const ids = [];
        for (const x of p.items || []) {
          const id = x.snippet?.resourceId?.videoId;
          if (!id) continue;
          total++;
          if (raw[id]) got++;
          else if (parser.mightMatch(x.snippet.title, x.snippet.channelTitle)) { got++; ids.push(id); }
          else if (parser.tape(x.snippet.title)) plain.push(id);
        }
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
      // A channel that is mostly rave tapes gets the benefit of the doubt on the plainly labelled ones.
      if (finished && got >= 8 && got >= total * 0.4) for (let i = 0; i < plain.length && units < cap; i += 50) {
        const v = await get(`${api}videos?part=snippet,contentDetails,statistics,status&id=${plain.slice(i, i + 50).join(',')}&key=${key}`, { tries: 1 }); units++;
        for (const x of v?.items || []) {
          const l = isoSeconds(x.contentDetails?.duration);
          if (x.status?.embeddable === false || (l && l < 900)) continue;
          if (!raw[x.id]) added++;
          raw[x.id] = { ...ytItem(x, raw[x.id]), k: 1 };
        }
      }
      if (finished || pages >= 60) { state.youtube.channels[ch] = today; state.youtube.rules[ch] = RULES; }
      read++;
      if (read % 10 === 0) { writeRaw('youtube', raw); saveState(); }
    }
    log(`YouTube channels: read ${read}, ${units} units, ${added} new`);
  } catch (err) {
    summary.notes.push('YouTube channels stopped early: ' + err.message.replace(key, 'KEY'));
    log('YouTube channels stopped early');
  }
  writeRaw('youtube', raw);
  summary.added.ytchannels = added;
}

// Playlists that ravers have already put together. Finding them costs 100 units a search, but reading
// one costs a single unit for 50 videos, and they lead to channels we have not met.
// Works round everything we list from YouTube, so that titles are kept right and videos that have gone, or can't be played
// here any more, stop showing. Fifty can be looked up for the price of one, so all of them are seen about once a week.
async function ytfresh() {
  const key = process.env.YT_API_KEY;
  if (!key) return;
  const raw = readRaw('youtube'), ids = Object.keys(raw).sort(), many = Math.min(ids.length, sources.youtube.freshPerRun || 2500);
  let at = state.youtube.fresh || 0, gone = 0, back = 0, done = 0;
  try {
    for (; done < many; done += 50) {
      const some = Array.from({ length: Math.min(50, many - done) }, (_, i) => ids[(at + i) % ids.length]);
      const v = await get(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics,status&id=${some.join(',')}&key=${key}`, { tries: 1 });
      if (!Array.isArray(v?.items)) break;
      const found = new Map(v.items.map((x) => [x.id, x]));
      if (found.size < some.length * 0.6) { summary.notes.push(`YouTube knew only ${found.size} of ${some.length}, so nothing was marked as gone`); break; }
      for (const id of some) {
        const x = found.get(id), old = raw[id];
        if (!x || x.status?.embeddable === false) { if (!old.dead) { old.dead = today; gone++; } continue; }
        if (old.dead) back++;
        const { dead, ...kept } = old;
        raw[id] = { ...kept, ...ytItem(x, kept) };
      }
      at = (at + some.length) % ids.length;
      await sleep(120);
    }
  } catch (err) {
    summary.notes.push('YouTube check stopped early: ' + err.message.replace(key, 'KEY'));
  }
  state.youtube.fresh = at;
  log(`YouTube: looked again at ${done}, ${gone} gone, ${back} back`);
  writeRaw('youtube', raw);
}

// YouTube links that other rave sites point to (see "pointers"). Fifty can be looked up for the price of one.
async function ytlinks() {
  const key = process.env.YT_API_KEY;
  const P = state.manual?.pointers;
  if (!key || !P) return;
  const raw = readRaw('youtube'), seen = (state.youtube.pointed ??= {});
  let added = 0;
  try {
    // Somebody has already sorted the sets from the studio and radio mixes, so a set goes in whatever its title says.
    for (const [list, mark] of [[P.sets || [], { pin: 1 }], [P.mixes || [], { k: 1 }]]) {
      const ids = list.filter((id) => !raw[id] && !seen[id]);
      for (let i = 0; i < ids.length; i += 50) {
        const some = ids.slice(i, i + 50);
        const v = await get(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics,status&id=${some.join(',')}&key=${key}`, { tries: 1 });
        for (const x of v?.items || []) {
          const l = isoSeconds(x.contentDetails?.duration);
          if (x.status?.embeddable === false || (l && l < 900)) continue;
          raw[x.id] = { ...ytItem(x), ...mark }; added++;
        }
        for (const id of some) seen[id] = today;
        await sleep(120);
      }
    }
    log(`YouTube: ${added} sets that other sites point to`);
  } catch (err) {
    summary.notes.push('YouTube links stopped early: ' + err.message.replace(key, 'KEY'));
  }
  writeRaw('youtube', raw);
  summary.added.ytlinks = added;
}

async function ytplaylists() {
  const key = process.env.YT_API_KEY;
  if (!key) return;
  const raw = readRaw('youtube');
  const api = 'https://www.googleapis.com/youtube/v3/';
  let added = 0, units = 0;
  const cap = sources.youtube.playlistUnitsPerRun || 2000;
  state.youtube.playlists ??= {}; state.youtube.plTerms ??= {};
  const terms = ['old skool rave sets', 'rave tape pack', 'happy hardcore live sets 90s', 'jungle tape packs', 'bouncy techno sets', 'makina mc sets', 'hardcore rave tapes 1992', 'oldskool hardcore rave tapes', 'drum and bass tape packs', 'uk hardcore live sets', 'hard house live sets', 'trance classics live sets', 'hacienda live sets', 'old skool scottish rave', ...eventsDoc.events.map((e) => (e.search && e.search[0]) || e.name)];
  try {
    // Playlists picked by hand are read in full every day, and everything in them is kept.
    for (const id of sources.youtube.playlists || []) {
      let token = '';
      for (let page = 0; page < 40; page++) {
        const p = await get(`${api}playlistItems?part=snippet&maxResults=50&playlistId=${id}${token ? '&pageToken=' + token : ''}&key=${key}`, { tries: 1 }); units++;
        const ids = (p?.items || []).map((v) => v.snippet?.resourceId?.videoId).filter((v) => v && !raw[v]?.pin);
        if (ids.length) {
          const v = await get(`${api}videos?part=snippet,contentDetails,statistics,status&id=${ids.join(',')}&key=${key}`, { tries: 1 }); units++;
          for (const y of v?.items || []) if (y.status?.embeddable !== false && isoSeconds(y.contentDetails?.duration) >= 120) { if (!raw[y.id]) added++; raw[y.id] = { ...ytItem(y, raw[y.id]), pin: 1 }; }
        }
        token = p?.nextPageToken || '';
        if (!token) break;
      }
    }
    for (const term of terms) {
      if (units >= cap) break;
      if (state.youtube.plTerms[term]) continue;
      const s = await get(`${api}search?part=snippet&type=playlist&maxResults=50&q=${encodeURIComponent(term)}&key=${key}`, { tries: 1 }); units += 100;
      state.youtube.plTerms[term] = today;
      for (const x of s?.items || []) {
        const id = x.id?.playlistId;
        if (!id || state.youtube.playlists[id] || units >= cap) continue;
        if (!parser.mightMatch(x.snippet.title, x.snippet.channelTitle) && !/rave|old ?sk|hardcore|jungle|makina|tape|bounc|dnb|drum|techno|trance|hard house/i.test(x.snippet.title)) continue;
        state.youtube.playlists[id] = today;
        let token = '';
        for (let page = 0; page < 6; page++) {
          const p = await get(`${api}playlistItems?part=snippet&maxResults=50&playlistId=${id}${token ? '&pageToken=' + token : ''}&key=${key}`, { tries: 1 }); units++;
          const ids = (p?.items || []).filter((v) => v.snippet?.resourceId?.videoId && !raw[v.snippet.resourceId.videoId] && parser.mightMatch(v.snippet.title, v.snippet.videoOwnerChannelTitle)).map((v) => v.snippet.resourceId.videoId);
          if (ids.length) {
            const v = await get(`${api}videos?part=snippet,contentDetails,statistics,status&id=${ids.join(',')}&key=${key}`, { tries: 1 }); units++;
            for (const y of v?.items || []) {
              const l = isoSeconds(y.contentDetails?.duration);
              if (y.status?.embeddable === false || (l && l < 900) || raw[y.id]) continue;
              added++; raw[y.id] = ytItem(y);
            }
          }
          token = p?.nextPageToken || '';
          if (!token) break;
          await sleep(120);
        }
      }
    }
    log(`YouTube playlists: ${units} units, ${added} new`);
  } catch (err) {
    summary.notes.push('YouTube playlists stopped early: ' + err.message.replace(key, 'KEY'));
  }
  writeRaw('youtube', raw);
  summary.added.ytplaylists = added;
}

async function youtube() {
  const key = process.env.YT_API_KEY;
  if (!key) { log('YouTube: skipped (no YT_API_KEY set)'); summary.notes.push('YouTube skipped: no API key yet'); return; }
  const raw = readRaw('youtube');
  let added = 0;
  const terms = [];
  for (const e of eventsDoc.events) for (const t of (e.search || [e.name]).slice(0, e.core ? 3 : 1)) terms.push(`${t} dj set`);
  const n = Math.min(sources.youtube.queriesPerRun, terms.length);
  // A few searches each day go to the wanted list, in turn.
  const asked = wantedTerms();
  state.youtube.asked ??= 0;
  try {
    log(`YouTube: ${n} searches this run`);
    for (let i = 0; i < n; i++) {
      const term = i < 4 && asked.length ? asked[state.youtube.asked++ % asked.length] : terms[(state.youtube.cursor + i) % terms.length];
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

// ---------- MixesDB: where a set can be heard, for the ones we have not found ourselves ----------

async function mixesdb() {
  const raw = readRaw('mixesdb');
  const known = new Set([...artists.djs, ...artists.mcs].map((n) => n.toLowerCase()));
  const read = (title) => parser.parse({ title: layOut(title).title, uploader: '', tags: [] });
  const have = new Set();
  for (const name of ['mixcloud', 'hearthis', 'archive', 'youtube']) for (const it of Object.values(readRaw(name))) {
    if (it.dead || it.multi || !/\d/.test(it.n)) continue;
    const r = parser.parse({ title: it.n, uploader: it.u, tags: [], keepAll: true });
    if (r?.date?.length === 10) for (const d of r.djs) have.add(r.date + '|' + d.toLowerCase());
  }
  log(`MixesDB: ${have.size} dated sets already here to compare with`);
  summary.added.mixesdb = await readMixesdb({
    get, raw, today, daysAgo, sleep, log, notes: state.mixesdb,
    events: [...eventsDoc.events].sort((a, b) => (b.core ? 1 : 0) - (a.core ? 1 : 0)).map((e) => e.name),
    save: () => { writeRaw('mixesdb', raw); saveState(); },
    // One of our events, or a DJ or MC we know at any other night of the rave years.
    wanted: (t) => { const r = / @ | - /.test(t) ? read(t) : null; return Boolean(r && ((r.events[0] !== 'other' && !r.autoName) || (/ @ /.test(t) && r.year <= 2008 && [...r.djs, ...r.mcs].some((n) => known.has(n.toLowerCase()))))); },
    held: (t) => { const r = read(t); return Boolean(r?.date?.length === 10 && r.djs.some((d) => have.has(r.date + '|' + d.toLowerCase()))); },
  }).catch((err) => { halted('MixesDB', err); return 0; });
}

// ---------- Hobby sites with tapes of their own, looked at once a week ----------

async function sites() {
  if (state.manual.sites > daysAgo(7)) return;
  const raw = readRaw('sites');
  summary.added.sites = await readSites({ get, raw, today, sleep, log, wanted: (t) => parser.mightMatch(t, '') });
  writeRaw('sites', raw);
  state.manual.sites = today;
}

// Once a month, the YouTube links on sites that keep a diary of past nights. The YouTube search looks them up.
async function pointers() {
  const P = (state.manual.pointers ??= { sets: [], mixes: [] });
  if (P.v === 2 && P.at > daysAgo(30)) return;
  try { summary.added.pointers = await readPointers({ get, notes: P, sleep, log }); P.v = 2; P.at = today; } catch (err) { halted('Pointers', err); }
}

// ---------- Odysee ----------
// An open video site that some tape collectors moved to. Its catalogue is public, so a channel can be read from end to end.
// Uploads that cost money or are for members only are passed over.

async function odysee() {
  const raw = readRaw('odysee');
  const notes = (state.odysee ??= {}); notes.searched ??= {}; notes.read ??= {}; notes.found ??= {};
  let added = 0;
  const ask = async (params) => {
    const res = await get('https://api.lbry.tv/api/v1/proxy?m=claim_search', { post: { jsonrpc: '2.0', id: 1, method: 'claim_search', params: { claim_type: ['stream'], stream_types: ['video', 'audio'], has_source: true, duration: '>900', page_size: 50, ...params } } });
    await sleep(1300);
    if (res?.error) log('  Odysee: ' + String(res.error.message).slice(0, 120));
    return res?.result?.items || [];
  };
  const take = (items) => {
    for (const x of items) {
      const v = x.value || {}, title = String(v.title || '').replace(/\s+/g, ' ').trim();
      const key = String(x.canonical_url || '').replace('lbry://', '').replace(/#/g, ':');
      const user = (x.signing_channel?.value?.title || x.signing_channel?.name || '').trim();
      if (!title || !key.startsWith('@') || v.fee || (v.tags || []).some((t) => /^c:(?:members|purchase|rental|unlisted|private)/i.test(t))) continue;
      if (!parser.mightMatch(title, user)) continue;
      const at = key.split('/')[0];
      if (!raw[key]) { added++; notes.found[at] = (notes.found[at] || 0) + 1; }
      noteTracks('odysee', key, v.description);
      raw[key] = { n: title, u: user, l: v.video?.duration || v.audio?.duration || 0, c: v.release_time ? new Date(v.release_time * 1000).toISOString().slice(0, 10) : '', p: v.thumbnail?.url || '', id: x.claim_id, f: raw[key]?.f || today };
    }
  };
  const channel = async (at) => {
    if (notes.read[at] > daysAgo(20)) return;
    for (let page = 1; page <= 60; page++) { const items = await ask({ channel: at.replace(':', '#'), page, order_by: ['release_time'], no_totals: true }); take(items); if (items.length < 50) break; }
    notes.read[at] = today;
  };
  const search = async (text, days) => { const k = text.toLowerCase(); if (notes.searched[k] > daysAgo(days)) return; take(await ask({ text, no_totals: true })); notes.searched[k] = today; };
  try {
    const todo = Object.entries(raw).filter(([k, it]) => !(k in listsOf('odysee')) && it.id);
    log(`Odysee: looking for track lists with ${todo.length} recordings`);
    for (let i = 0; i < todo.length; i += 50) { const some = todo.slice(i, i + 50); for (const [k] of some) listsOf('odysee')[k] = 0; take(await ask({ claim_ids: some.map(([, it]) => it.id), no_totals: true })); }
    log('Odysee: reading channels');
    for (const at of sources.odysee?.channels || []) await channel(at);
    log(`Odysee: searching by event (${added} new so far)`);
    for (const e of [...eventsDoc.events].sort((a, b) => (b.core ? 1 : 0) - (a.core ? 1 : 0))) for (const term of (e.search || [e.name]).slice(0, e.core ? 4 : 2)) await search(term, 13);
    // A channel that keeps turning up is worth reading from end to end.
    for (const [at, n] of Object.entries(notes.found)) if (n >= 3) await channel(at);
    log(`Odysee: searching by DJ (${added} new so far)`);
    for (const n of artists.djs) await search(n.includes(' ') ? n : 'DJ ' + n, 40);
    for (const [at, n] of Object.entries(notes.found)) if (n >= 3) await channel(at);
  } catch (err) {
    halted('Odysee', err);
  }
  writeRaw('odysee', raw);
  summary.added.odysee = added;
}

// ---------- Podcasts ----------

// The people we know of on SoundCloud: whoever shared a set we link to, and the owners of the crates.
const onSoundCloud = () => [...new Set([...[...Object.keys(readRaw('manual')), ...Object.keys(readRaw('mixesdb'))].filter((k) => k.startsWith('soundcloud:')).map((k) => k.slice(11)), ...readJson('data/crates.json', []).map((c) => c.u)].map((k) => k.split('/')[0]))];

async function podcasts() {
  const raw = readRaw('podcasts');
  const notes = (state.podcasts ??= {}); notes.queue ??= []; notes.good ??= {}; notes.hearthis ??= [];
  const known = new Set([...artists.djs, ...artists.mcs].map((n) => n.toLowerCase()));
  const heard = new Set(Object.values(raw).map((x) => x.a.split('?')[0]));
  const left = new Map(), why = {}; // feeds still to read, and what was wrong with the recordings that can't be played
  let added = 0, read = 0, stopped = null;
  const miss = (reason) => { why[reason] = (why[reason] || 0) + 1; };
  // A set at one of our events, or by somebody we know, and not just a show with a familiar word in its name.
  const worth = (title, show) => { const uploader = notShow(show); if (!parser.mightMatch(title, uploader)) return false; const r = parser.parse({ title, uploader, tags: [] }); return Boolean(r?.confidence && wasOut(title, show, r, known)); };
  for (const [k, x] of Object.entries(raw)) if (!worth(x.n, x.u)) delete raw[k]; // the rules may have been tightened since

  const one = async ([id, url, title]) => {
    const { status, text } = await fetchFeed(url, UA);
    summary.requests++; budget--;
    if (!text) return status;
    const feed = readFeed(text), name = feed.name || title, fresh = [];
    let had = 0;
    for (const it of feed.items) {
      if (it.length && it.length < 900) continue;
      const n = [it.title, it.note.length <= 140 ? `${it.title} - ${it.note}` : ''].find((t) => t && worth(t, name));
      if (!n) continue;
      had++;
      const key = id + '/' + crypto.createHash('sha1').update(it.mark).digest('base64url').slice(0, 8), at = it.url.replace(/^https?:\/\//i, '');
      noteTracks('podcasts', key, it.about);
      if (raw[key] || heard.has(at.split('?')[0])) continue;
      heard.add(at.split('?')[0]);
      fresh.push([key, { n, u: name, a: at, l: it.length, c: it.day, z: it.page, f: today }]);
    }
    // Every new one is tried first, because plenty of old podcasts have outlived their recordings.
    for (const [key, x] of fresh) {
      let t;
      for (const wait of [15, 40, 0]) { t = await plays('https://' + x.a, UA); summary.requests++; if (!wait || !(t.status === 429 || t.status >= 500)) break; await sleep(wait * 1000); }
      if (t.ok) { raw[key] = x; added++; } else miss(`${siteOf('https://' + x.a)} ${t.status || t.why}`);
      await sleep(120);
    }
    if (had) notes.good[id] = [url, name, today, had]; else delete notes.good[id];
    read++;
    return status;
  };

  try {
    if (!(notes.scanned > daysAgo(28)) || notes.rules !== RULES || notes.v !== 3) {
      const again = notes.scanned && notes.rules === RULES && notes.v === 3 ? Date.parse(notes.scanned) / 1000 - 3 * 86400 : 0; // after the first time, only the ones with something new
      const owners = new Set([...onSoundCloud(), ...(state.mixcloud?.discovered || readJson('data/state/mixcloud.json', {}).discovered || [])].map(spelt));
      const rate = rater([...artists.djs, ...artists.mcs], parser.names, { owners, isSet: (words) => worth(words, '') });
      // When only the way of choosing has changed, the ones that were read the other day are left alone.
      const skip = notes.v === 2 && notes.rules === RULES && notes.scanned > daysAgo(14) ? (r) => rate.byName(r) > 0 : undefined;
      const list = await likelyFeeds({ rate, since: again, skip, ua: UA, log });
      // HearThis has a search of its own, which goes at the pace it asks for, so its podcasts are only a list of accounts to look at.
      notes.hearthis = [...new Set([...notes.hearthis, ...list.map((f) => /^https?:\/\/(?:www\.)?hearthis\.at\/(?!set\/)([^/]+)\//i.exec(f[1])?.[1]).filter(Boolean)])];
      notes.queue = list.filter((f) => siteOf(f[1]) !== 'hearthis.at').map((f) => f.join('\t')); Object.assign(notes, { scanned: today, rules: RULES, v: 3 });
    }
    for (const [id, url, title] of notes.queue.map((f) => f.split('\t'))) left.set(+id, [+id, url, title]);
    for (const [id, [url, name, day]] of Object.entries(notes.good)) if ((!(day > daysAgo(10)) || !notes.tunes) && !left.has(+id)) left.set(+id, [+id, url, name]);
    const sites = new Map();
    for (const f of left.values()) { const k = siteOf(f[1]); if (!sites.has(k)) sites.set(k, { name: k, list: [], busy: 0, refused: 0, until: 0 }); sites.get(k).list.push(f); }
    log(`Podcasts: ${left.size} to read, on ${sites.size} sites`);
    let ring = [...sites.values()], at = 0;
    const next = () => { for (let n = 0; n < ring.length; n++) { const s = ring[(at + n) % ring.length]; if (s.list.length && s.busy < 3 && s.until < Date.now()) { at = (at + n + 1) % ring.length; s.busy++; return s; } } return null; };
    const tell = setInterval(() => { ring = ring.filter((s) => s.list.length || s.busy); log(`  ${read} read, ${left.size} to go, ${added} new`); }, 300000);
    await Promise.all(Array.from({ length: 45 }, async () => {
      while (!stopped) {
        if (budget <= 0 || Date.now() > deadline - 60000) { unfinished = true; stopped = 'time is up'; break; }
        const s = next();
        if (!s) { if (![...sites.values()].some((x) => x.list.length)) break; await sleep(400); continue; }
        const f = s.list.shift(); let status = 0;
        try { status = await one(f); } catch { /* not answering, or nothing that can be read: tried again next month */ }
        s.busy--;
        if (status === 429 || status === 403 || status >= 500) {
          s.until = Date.now() + (status === 429 ? 60000 : 5000);
          if (status === 429 && !f[3]) { s.list.push([...f.slice(0, 3), 1]); continue; }
          if (++s.refused >= 25) { log(`  ${s.name} keeps answering ${status}, so leaving its other ${s.list.length}`); for (const x of s.list.splice(0)) left.delete(x[0]); }
        } else s.refused = 0;
        left.delete(f[0]);
        await sleep(200);
      }
    }));
    clearInterval(tell);
  } catch (err) { halted('Podcasts', err); }
  notes.queue = [...left.values()].map((f) => f.slice(0, 3).join('\t'));
  if (!notes.queue.length) notes.tunes = 1; // they have all been read for track lists
  const cant = Object.entries(why).sort((a, b) => b[1] - a[1]);
  log(`Podcasts: ${read} read, ${added} new sets, ${notes.queue.length} still to read${cant.length ? '. Could not play: ' + cant.slice(0, 25).map(([k, n]) => `${k} (${n})`).join(', ') : ''}`);
  writeRaw('podcasts', raw);
  summary.added.podcasts = added;
}

// ---------- Links added by hand (data/manual.json) ----------

// People send links, requests and corrections from the app without needing an account. They are pinned to a
// public noticeboard (ntfy.sh), which keeps them for twelve hours, so it is read every few hours.
const BOARD = 'https://ntfy.sh/ravelibrary-noticeboard-q8f3/json?poll=1&since=all';

async function board() {
  const notes = state.manual;
  notes.seen ??= [];
  const page = await get(BOARD, { text: true, tries: 2 });
  const sent = readJson('data/suggested.json', []), wanted = readJson('data/wanted.json', []), inbox = readJson('data/inbox.json', []);
  const people = (text, list) => { const r = parser.parse({ title: `${list === 'mc' ? 'MC' : 'DJ'} ${text.replace(/^\s*(?:dj|mc)\s+/i, '')} 1995-01-01`, uploader: '', tags: [], keepAll: true }); const all = new Map([...artists.djs, ...artists.mcs].map((n) => [n.toLowerCase(), n])); return [...new Set([...(r?.djs || []), ...(r?.mcs || [])].map((n) => all.get(n.toLowerCase())).filter(Boolean))]; };
  const eventOf = (text) => { const t = String(text || '').trim().toLowerCase(); return t ? (eventsDoc.events.find((e) => e.name.toLowerCase() === t) || eventsDoc.events.find((e) => e.match.some((m) => new RegExp(m, 'i').test(t))))?.id || '' : ''; };
  const byHand = readJson('data/tracks.json', {});
  let links = 0, asks = 0, fixes = 0, tunes = 0, known;
  for (const line of (page || '').split('\n')) {
    let m, b;
    try { m = JSON.parse(line); b = JSON.parse(m.message); } catch { continue; }
    if (m.event !== 'message' || b?.v !== 1 || notes.seen.includes(m.id)) continue;
    notes.seen = [m.id, ...notes.seen].slice(0, 600);
    const d = parseDate(String(b.date || ''));
    const about = { event: eventOf(b.event), djs: people(b.dj || '', 'dj'), mcs: people(b.mc || '', 'mc'), date: d.date || '', year: d.year || '' };
    if (b.kind === 'set') {
      const info = linkInfo(b.url || '');
      if (!info) { inbox.unshift({ at: today, kind: 'link', ...b }); continue; }
      if (!sent.some((s) => linkInfo(s.url)?.key === info.key)) { sent.push({ url: b.url, ...Object.fromEntries(Object.entries(about).filter(([, v]) => v && v.length !== 0)), at: today }); links++; }
    } else if (b.kind === 'want') {
      // Only names, events and dates we recognise go on the public list, so nobody can post anything else there.
      const same = (x) => x.event === about.event && (x.date || x.year || '') === (about.date || about.year || '') && [...x.djs, ...x.mcs].join() === [...about.djs, ...about.mcs].join();
      if ((about.djs.length || about.mcs.length) && (about.event || d.year) && !wanted.some(same) && wanted.length < 400) { wanted.push({ id: 'w' + m.id, ...about, at: today }); asks++; }
      else inbox.unshift({ at: today, kind: 'want', ...b });
    } else if (b.kind === 'tunes') {
      // Tunes that are in somebody else's track list already can go in by themselves. Anything new waits to be looked at first.
      if (!/^[myashop]:[^\s<>"]{3,400}$/.test(b.of || '')) continue;
      known ??= new Set(everyList().filter(Boolean).flat().filter((x) => x[1]).map((x) => keyOf(x[1], x[2])));
      const all = readTracks('Track list\n' + b.tunes, lookingOut), sure = all.filter((x) => known.has(keyOf(x[1], x[2])));
      if (sure.length >= 3 && sure.length >= (byHand[b.of]?.length || 0)) { byHand[b.of] = sure; tunes++; }
      if (sure.length < 3 || sure.length < all.length) inbox.unshift({ at: today, ...b });
    } else if (b.kind === 'report' || b.kind === 'lock') { inbox.unshift({ at: today, ...b }); fixes++; }
  }
  if (sent.length) writeJson('data/suggested.json', sent);
  if (wanted.length) writeJson('data/wanted.json', wanted);
  if (inbox.length) writeJson('data/inbox.json', inbox.slice(0, 500));
  if (tunes) writeJson('data/tracks.json', byHand);
  log(`Noticeboard: ${links} link(s), ${asks} request(s), ${tunes} track list(s), ${fixes} correction(s)`);
  summary.added.board = links;
}

// What to look for on behalf of people on the wanted list.
function wantedTerms() {
  const out = [];
  for (const x of readJson('data/wanted.json', [])) {
    const e = eventsDoc.events.find((v) => v.id === x.event)?.name || '', y = String(x.date || x.year || '').slice(0, 4);
    const who = [...(x.djs || []), ...(x.mcs || [])];
    const d = /^(\d{4})-(\d\d)-(\d\d)$/.exec(x.date || '');
    out.push([who.join(' '), e].filter(Boolean).join(' '), [who[0], e, y].filter(Boolean).join(' '));
    if (d) out.push([e, `${d[3]} ${d[2]} ${d[1].slice(2)}`].filter(Boolean).join(' '), [e, `${d[3]}${d[2]}${d[1].slice(2)}`].filter(Boolean).join(' '));
  }
  return [...new Set(out)];
}

async function manual() {
  const list = [...readJson('data/manual.json', []), ...readJson('data/suggested.json', [])];
  const raw = readRaw('manual');
  let added = 0, refused = false;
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
    let title = entry.title || '', author = info.platform === 'soundcloud' ? info.key.split('/')[0] : '';
    try {
      if (info.platform === 'soundcloud' && refused) { /* use the title given, or the words in the link */ }
      else if (oembed) { const o = await get(oembed, { tries: 2 }); if (o) { title = title || o.title || ''; author = o.author_name || ''; } }
      else { const o = await get(`https://archive.org/metadata/${info.key}/metadata`, { tries: 2 }); title = title || o?.result?.title || ''; author = o?.result?.creator || ''; }
    } catch (err) { if (/budget or time/.test(err.message)) break; if (info.platform === 'soundcloud') refused = true; }
    if (!title && info.platform === 'soundcloud') title = (info.key.split('/')[1] || '').replace(/-/g, ' ').replace(/\b(\d{1,2}) (\d{1,2}) ((?:19|20)\d\d)\b/, '$1-$2-$3').trim();
    if (!title) { summary.notes.push('Could not read: ' + entry.url); continue; }
    raw[id] = { n: title, u: author, f: today };
    added++;
    await sleep(300);
  }
  writeRaw('manual', raw);
  summary.added.manual = added;
}

const jobs = { board, sites, pointers, flyers, archivetracks, yttracks, yttalk, mixcloud, hearthis, odysee, podcasts, archive, youtube, ytfresh, ytlinks, ytplaylists, ytchannels, mixesdb, manual };
for (const name of only) {
  if (!jobs[name]) { log('Unknown source: ' + name); continue; }
  try { await jobs[name](); } catch (err) { summary.notes.push(`${name} failed: ${err.message}`); log(`${name} failed: ${err.stack}`); }
}
summary.finished = new Date().toISOString();
for (const l of mine) state[l].runs = [summary, ...(state[l].runs || [])].slice(0, 12);
if (unfinished) process.exitCode = 10;
saveTracks();
saveState();
log(`Done. ${summary.requests} requests. New: ${JSON.stringify(summary.added)}`);
if (summary.notes.length) log('Notes:\n  ' + summary.notes.join('\n  '));
