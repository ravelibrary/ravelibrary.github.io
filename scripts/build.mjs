#!/usr/bin/env node
// Turns the raw listings in data/raw/ into data/sets.json, the file the app reads.

import crypto from 'node:crypto';
import { readJson, writeJson, readRaw, log } from './lib/io.mjs';
import { makeParser } from './lib/parse.mjs';
import { linkInfo } from './lib/links.mjs';
import { layOut } from './lib/mixesdb.mjs';

const eventsDoc = readJson('data/events.json');
const artists = readJson('data/artists.json');
const sources = readJson('data/sources.json');
const overrides = readJson('data/overrides.json', {});
const manualList = [...readJson('data/manual.json', []), ...readJson('data/suggested.json', []).map((s) => ({ ...s, sentIn: true }))];
// Only the hand-picked archive accounts count as trusted; uploaders the finder discovers itself do not.
const trustedUploaders = sources.mixcloud.uploaders;
const parser = makeParser(eventsDoc, artists, trustedUploaders);

const shortId = (platform, key) => platform[0] + crypto.createHash('sha1').update(platform + ':' + key).digest('base64url').slice(0, 7);
const keepAll = new Set((sources.mixcloud.keepAll || []).map((u) => u.toLowerCase()));
const archivePacks = new Set(sources.archive?.items || []); // rave collections, trusted as a whole
const sets = [];
const stats = { raw: 0, dead: 0, noMatch: 0, hidden: 0, merged: 0 };

// The Internet Archive is full of podcasts, albums and talks that share an event's name, and its
// listings carry no length to tell them apart. An item from there is kept only when its title also
// names a DJ or MC we know, or carries the kind of date and wording a rave recording has.
const knownNames = new Set([...artists.djs, ...artists.mcs].map((n) => n.toLowerCase()));
const ambiguousIds = new Set(parser.events.filter((e) => e.ambiguous).map((e) => e.id));
const ARCHIVE_JUNK = /\b(?:podcast|episode|ep\.?\s?\d+|s\d+e\d+|digest|season|chapter|sermon|review|interview|album|lp|take \d+|uncut|edition|news|records\]|fm|radio|show|speedrun|vol(?:ume)?\.? ?\d+)\b/i;
// John Kelly is a DJ and also a US general, and Bad Company is a video game too.
const NOT_MUSIC = /\b(?:c-?span\d?|testif\w+|hearings?|senate|senator|congress(?:man|ional)?|city council|nominee|battlefield|gameplay|walkthrough|xbox|playstation|ps[2-5]|minecraft|warcraft|sermon|church service|holy mass|lecture|keynote|seminar|webinar|newscast|tv news|mental health|bible|baseball|basketball|football|wrestling|ww[ef]|cartoon|trailer)\b/i;
// The Internet Archive's biggest live music collection is American jam bands, taped and dated just as carefully as raves were.
const OTHER_SCENES = /\b(?:jerry garcia|grateful dead|ratdog|furthur|phish|trey anastasio|mike gordon|medeski|widespread panic|string cheese|the disco biscuits|umphrey'?s|dave matthews|gov'?t mule|strawberry jam|leftover salmon|yonder mountain|keller williams|sound tribe|blues traveler|warren haynes|allman|bela fleck|big head todd|derek trucks|tedeschi|railroad earth|greensky)\b/i;
function archiveOk(r, title) {
  if (!r || NOT_MUSIC.test(title) || OTHER_SCENES.test(title)) return false;
  if ([...r.djs, ...r.mcs].some((n) => knownNames.has(n.toLowerCase()))) return true;
  if (ARCHIVE_JUNK.test(title)) return false;
  if (/(?:,|\s)\s?(?:NY|NYC|NJ|CA|PA|OH|TX|FL|MA|IL|MI|WA|CT|MD|VA|NC|GA|CO|MN|WI|AZ)\b/.test(title)) return false; // American bands, not British raves
  const fullDate = Boolean(r.date && r.date.length === 10);
  const firm = r.events.some((id) => !ambiguousIds.has(id));
  if (firm) return fullDate || Boolean(r.year && r.djs.length && /@|\blive\b/i.test(title));
  // "Live" and a date are enough at a night we list; anywhere else the title has to say what kind of music it is.
  const listed = r.events.some((id) => id !== 'other' && !id.startsWith('a-'));
  return fullDate && r.year >= 1988 && r.year <= 2012 && (/\b(?:djs?|mcs?|raves?|hardcore|jungle|techno|house|trance|gabber|makina|acid|garage|drum|dnb|d&b|hardstyle)\b/i.test(title) || (listed && /\b(?:live|set|side ?[ab12]?|tape|part|mix)\b/i.test(title)));
}

// Mixes made at home, competition entries, albums and radio shows often carry an event's name.
// They are left out unless a DJ or MC we know is named, and the plainest cases are left out either way.
const NOT_A_NIGHT = /\b(?:comp(?:etition)?(?: entry)?|contest|entry|warm ?up mix|(?:gold|colou?r|special|anthem|promo|tribute|classics?|festival|summer|winter|easter|halloween|birthday|year|studio|home|vinyl|dj|mini|guest|exclusive) ?mix|mix 20\d\d|megamix|mix ?tape|podcast|homage|memories|in memory|respect to|inspired|history of|best of|experience mix|take ?over|weekend warmup|harder faster|show \d+|(?:stream|streaming) show|park sess?ions?|promo|playlist|music video|throwback|days\.{2,}|soundtrack|preview|teaser|radio|\w+radio|\w*fm)\b|\bmix\)?$|^mix\b/i;
const NEVER = /\b(?:full album|un-?mixed|official (?:music )?(?:video|audio)|after ?movie|trailer|mixed by|audiobook|sound ?track|ost|karaoke|dj comp(?:etition)?|contest entry|mix (?:comp|contest)|essential selection|at home 202\d|virtual festival)\b/i;
function addFrom(platform, key, it, extra = {}) {
  stats.raw++;
  if (it.dead) { stats.dead++; return; }
  const r = parser.parse({ title: it.n, uploader: it.u, tags: it.t || [], collector: Boolean(it.k), keepAll: (platform === 'archive' && Boolean(it.ka)) || (platform === 'mixcloud' && keepAll.has((it.u || '').toLowerCase())) });
  if (!r && !extra.events) { stats.noMatch++; return; }
  if (!extra.confidence && r && !r.trusted) {
    const named = [...r.djs, ...r.mcs].some((n) => knownNames.has(n.toLowerCase()));
    const era = r.year && r.year <= 2012;
    if (NEVER.test(it.n) || (!named && !era && NOT_A_NIGHT.test(it.n))) { stats.notLive = (stats.notLive || 0) + 1; return; }
  }
  if (platform === 'archive' && !archivePacks.has(key.split('/')[0]) && !extra.events && (!archiveOk(r, it.n) || r.confidence === 0)) { stats.noMatch++; return; }
  const base = r || { events: [], edition: null, date: null, year: null, part: null, arena: null, venue: null, city: null, djs: [], mcs: [], genres: [], confidence: 1, trusted: false };
  const s = {
    id: shortId(platform, key), platform, key, title: it.n.trim(), uploader: it.u || '', duration: it.l || 0,
    picture: it.p || '', plays: it.pc || 0, added: it.f || '', embed: it.id || it.fn || it.z || '', ...base, ...extra,
  };
  if (s.date && !s.year) s.year = +s.date.slice(0, 4);
  const o = overrides[s.id];
  if (o) { if (o.hide) { stats.hidden++; return; } Object.assign(s, o); }
  sets.push(s);
}

for (const [key, it] of Object.entries(readRaw('mixcloud'))) addFrom('mixcloud', key, it);
for (const [key, it] of Object.entries(readRaw('hearthis'))) addFrom('hearthis', key, it);
// An Internet Archive item that holds many sets is listed set by set, so the item itself is left out.
// One we have not opened yet waits too: without a recording to play directly it would only open a web page.
// Collections that were misread stay out until they have been read again.
const archiveNotes = readJson('data/state/archive.json', {});
const misread = new Set(Object.entries(sources.archive?.again || {}).filter(([id, v]) => archiveNotes.again?.[id] !== v).map(([id]) => id));
for (const [key, it] of Object.entries(readRaw('archive'))) if (!it.multi && (it.fn || key.includes('/')) && !misread.has(key.split('/')[0])) {
  // Some collectors number their files and sign them: "602-Jumping Jack Frost w/ MC-Helter Skelter (...)-KMA".
  addFrom('archive', key, { ...it, n: it.n.replace(/^\d{2,4}-(?=[A-Z])/, '').replace(/-(?:\d+kbps-)?KMA(?=\s|$)/i, '') }, it.v ? { venue: it.v } : {});
}
// A video from a playlist picked by hand always goes in, even when its title doesn't say which night it was.
for (const [key, it] of Object.entries(readRaw('youtube'))) addFrom('youtube', key, it, it.pin ? { confidence: 1, ...(parser.parse({ title: it.n, uploader: it.u, tags: [] }) ? {} : { events: ['other'] }) } : {});

// Recordings found through MixesDB. Most are on SoundCloud and YouTube, which we can't search in full ourselves.
// Where we had the set all along, it gains a link to its MixesDB page, which often has the tracklist.
const pagesFor = [];
{
  const have = new Map(sets.map((s) => [s.platform + ':' + s.key, s]));
  for (const [id, it] of Object.entries(readRaw('mixesdb'))) {
    const cut = id.indexOf(':'), platform = id.slice(0, cut), key = id.slice(cut + 1);
    const nice = layOut(it.n);
    if (platform === 'page') { pagesFor.push([key, nice.title]); continue; }
    if (have.has(id)) { have.get(id).page = it.pg; continue; }
    if (platform === 'archive') continue; // the Internet Archive is read directly
    const user = platform === 'mixcloud' ? key.split('/')[1] : platform === 'soundcloud' ? key.split('/')[0] : '';
    addFrom(platform, key, { n: nice.title, u: user, f: it.f, dead: it.dead }, { page: it.pg, ...(nice.venue ? { venue: nice.venue } : {}), ...(nice.city ? { city: nice.city } : {}) });
  }
}

// Hobby sites play from their own pages. Where we hold that DJ at that night already, the site is a spare link;
// only what we lack is listed as a set.
{
  const byNight = new Map();
  for (const s of sets) if (!s.autoName && s.events[0] !== 'other') for (const d of s.djs) { const k = s.events[0] + '|' + d.toLowerCase(); if (!byNight.has(k)) byNight.set(k, []); byNight.get(k).push(s); }
  const number = (e) => /^(\d{1,3})(?=:|$)/.exec(e || '')?.[1] || '';
  for (const [key, it] of Object.entries(readRaw('sites'))) {
    const r = parser.parse({ title: it.n, uploader: '', tags: [] });
    if (!r) continue;
    const held = r.djs.flatMap((d) => byNight.get(r.events[0] + '|' + d.toLowerCase()) || []).find((s) => (!r.year || !s.year || s.year === r.year) && (!number(r.edition) || !number(s.edition) || number(r.edition) === number(s.edition)));
    if (held) { if (!(held.alt || []).some((a) => a[0] === 'w')) held.alt = [...(held.alt || []), ['w', key]]; stats.spare = (stats.spare || 0) + 1; } else addFrom('web', key, it);
  }
}

// Links added by hand: what Will typed wins over what the title says.
const manualRaw = readRaw('manual');
for (const entry of manualList) {
  const info = linkInfo(entry.url || '');
  if (!info) continue;
  const it = manualRaw[`${info.platform}:${info.key}`];
  if (!it) continue;
  const extra = {};
  if (entry.sentIn) {
    // A link sent in from the app goes in by itself only when its own title reads like a rave set.
    // What the sender typed fills the gaps and never replaces what the title says.
    const r = parser.parse({ title: it.n, uploader: it.u, tags: [] });
    if (!r || sets.some((s) => s.platform === info.platform && s.key === info.key)) continue;
    if (entry.event && (r.events[0] === 'other' || r.autoName)) { extra.events = [entry.event]; extra.autoName = null; }
    if (entry.djs && !r.djs.length) extra.djs = entry.djs;
    if (entry.mcs && !r.mcs.length) extra.mcs = entry.mcs;
    if (entry.date && !r.date) extra.date = entry.date;
  } else {
    extra.confidence = 2;
    if (entry.event) extra.events = [].concat(entry.event);
    for (const f of ['djs', 'mcs', 'date', 'edition', 'venue', 'city', 'genres']) if (entry[f]) extra[f] = entry[f];
  }
  if (extra.date) extra.year = +String(extra.date).slice(0, 4);
  const existing = sets.findIndex((s) => s.platform === info.platform && s.key === info.key);
  if (existing !== -1) sets.splice(existing, 1);
  addFrom(info.platform, info.key, it, extra);
}

// Events read from titles: the ones with enough sets become events of their own, the rest are filed as "Other nights".
const PALETTE = [['#FF4D97', '#FFD84A'], ['#3FE0D0', '#7A5CFF'], ['#FF7A3D', '#FF4D97'], ['#FFD84A', '#FF7A3D'], ['#7A5CFF', '#FF4D97'], ['#3FE0D0', '#FFD84A'], ['#3F8CFF', '#3FE0D0'], ['#FF4D97', '#3F8CFF'], ['#FFD84A', '#3FE0D0'], ['#FF7A3D', '#7A5CFF']];
// Tidy the guessed names first. A name that is really a DJ, a station or the uploader goes to
// "Other nights", and a name that is a longer form of another one ("Warning 4th Birthday") joins
// the plain event ("Warning") with the rest kept as the night's name.
const autoKey = (n) => n.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const NOT_EVENTS = new Set(['hardcore', 'arena', 'bangkok', 'dizzyuk', 'uncle dugs', 'melvin', 'hcore', 'reload', 'north radical', 'jungle', 'old skool', 'oldskool', 'live', 'rave', 'techno', 'house', 'drum & bass']);
const isNotEvent = (n) => NOT_EVENTS.has(n.toLowerCase()) || knownNames.has(n.toLowerCase()) || /\b(?:fm|radio|b2b)\b/i.test(n) || /^(?:uk rave (?:mix)?tapes|rave library online|rave ?downloads|rave preservation|rave archive|175bpm|golden era|media timeline|t saturday night|warehouse|bagleys?|the leisurebowl|sanctuary|planet|retro|code|void)\b/i.test(n) || /^(?:dj|mc)\b/i.test(n) || /\s&\s(?:steal|def)\b/i.test(n);
for (const s of sets) if (s.autoName) {
  s.autoName = s.autoName.replace(/[~\s]+$/, '').trim();
  if (!s.autoName || isNotEvent(s.autoName)) { s.autoDrop = true; }
}
{
  const tally = new Map();
  for (const s of sets) if (s.autoName && !s.autoDrop) { const k = s.autoName.toLowerCase(); tally.set(k, (tally.get(k) || 0) + 1); }
  const curated = parser.events.filter((e) => !e.auto && e.id !== 'other').map((e) => ({ id: e.id, name: e.name.toLowerCase() }));
  const bases = [...tally.entries()].filter(([k, n]) => n >= 8 && k.length >= 4).map(([k]) => k).sort((x, y) => x.length - y.length);
  for (const s of sets) if (s.autoName && !s.autoDrop) {
    const low = s.autoName.toLowerCase();
    const cur = curated.find((c) => c.name.length >= 5 && low.startsWith(c.name + ' '));
    const base = cur ? null : bases.find((b) => b !== low && low.startsWith(b + ' '));
    if (!cur && !base) { s.events[0] = 'a-' + autoKey(s.autoName); continue; }
    const cut = (cur ? cur.name : base).length;
    const rest = s.autoName.slice(cut).replace(/^[\s:/&-]+/, '').trim();
    if (rest && !s.edition) s.edition = rest;
    if (cur) { s.events[0] = cur.id; s.autoName = null; }
    else { s.autoName = s.autoName.slice(0, cut); s.events[0] = 'a-' + autoKey(s.autoName); }
  }
}
const autoCount = new Map();
for (const s of sets) if (s.autoName && !s.autoDrop) {
  const id = s.events[0];
  if (!autoCount.has(id)) autoCount.set(id, new Map());
  const names = autoCount.get(id); names.set(s.autoName, (names.get(s.autoName) || 0) + 1);
}
const autoEvents = [];
const tidy = (n) => (n === n.toUpperCase() && n.length > 4 ? n.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : n);
for (const [id, names] of autoCount) {
  const total = [...names.values()].reduce((a, b) => a + b, 0);
  if (total < 8) continue;
  const name = tidy([...names.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  const h = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  autoEvents.push({ id, name, colors: PALETTE[h % PALETTE.length], n: total });
}
const kept = new Set(autoEvents.map((e) => e.id));
for (const s of sets) if (s.autoName && (s.autoDrop || !kept.has(s.events[0]))) {
  s.events = ['other'];
  s.edition = s.edition ? `${tidy(s.autoName)}: ${s.edition}` : tidy(s.autoName);
}
autoEvents.sort((a, b) => b.n - a.n);
autoEvents.push({ id: 'other', name: 'Other nights', colors: ['#7A5CFF', '#3F8CFF'] });

// A radio show or podcast that shares an event's name ("Helter Skelter - A Good Laugh", "After Dark
// with ...") arrives as dozens of uploads from one account. For events whose name is an everyday
// phrase, an account we don't already trust is dropped for that event when almost none of its
// uploads name a DJ or MC we know or carry a year from the rave years.
{
  const guarded = new Set(parser.events.filter((e) => (e.ambiguous || e.common) && !['house', 'festival'].includes(e.group)).map((e) => e.id));
  const groups = new Map();
  for (const s of sets) {
    if (s.platform !== 'mixcloud' || s.trusted || s.events.length !== 1 || !guarded.has(s.events[0]) || keepAll.has(s.uploader.toLowerCase())) continue;
    const k = s.uploader.toLowerCase() + '|' + s.events[0];
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  }
  const shows = new Set();
  for (const group of groups.values()) {
    if (group.length < 15) continue;
    const named = group.filter((s) => [...s.djs, ...s.mcs].some((n) => knownNames.has(n.toLowerCase()))).length / group.length;
    const era = group.filter((s) => s.year >= 1988 && s.year <= 2012).length / group.length;
    if (named < 0.1 && era < 0.1) { for (const s of group) shows.add(s); log(`  left out ${group.length} uploads by ${group[0].uploader} (reads as a show, not ${group[0].events[0]})`); }
  }
  if (shows.size) { for (let i = sets.length - 1; i >= 0; i--) if (shows.has(sets[i])) sets.splice(i, 1); stats.shows = shows.size; }
}

// The same tape uploaded twice: keep the best copy and list the others as spare links.
// Short clips of a set people are still hunting for stay apart, so they never hide the full one when it turns up.
const clips = new Set(readJson('data/wanted.json', []).flatMap((x) => x.clips || []));
const groups = new Map();
for (const s of sets) {
  if (!s.date || s.date.length < 10 || !s.djs.length || clips.has(s.key)) continue;
  const sig = [s.events[0], s.date, [...s.djs].sort().join('+'), s.part || ''].join('|').toLowerCase();
  if (!groups.has(sig)) groups.set(sig, []);
  groups.get(sig).push(s);
}
const drop = new Set();
for (const group of groups.values()) {
  if (group.length < 2) continue;
  // Between copies of the same tape, one that keeps playing with the phone locked comes before a YouTube video.
  const video = (x) => (x.platform === 'web' ? 3 : x.platform === 'youtube' ? 2 : x.platform === 'archive' ? 1 : 0);
  group.sort((a, b) => (video(a) - video(b)) || (b.trusted - a.trusted) || (b.confidence - a.confidence) || (b.duration - a.duration) || (b.plays - a.plays));
  const [best, ...rest] = group;
  // Only merge copies of about the same length, so side A and side B of a tape stay separate.
  const same = rest.filter((r) => !best.duration || !r.duration || Math.abs(r.duration - best.duration) < Math.max(240, best.duration * 0.08));
  if (!same.length) continue;
  best.alt = [...(best.alt || []), ...same.map((r) => [r.platform[0], r.key]), ...same.flatMap((r) => r.alt || [])];
  for (const r of same) { drop.add(r); if (!best.mcs.length && r.mcs.length) best.mcs = r.mcs; if (!best.page && r.page) best.page = r.page; }
  stats.merged += same.length;
}
const finalSets = sets.filter((s) => !drop.has(s));

if (pagesFor.length) {
  const byNight = new Map();
  for (const s of finalSets) if (s.date?.length === 10) for (const d of s.djs) { const k = s.date + '|' + d.toLowerCase(); if (!byNight.has(k)) byNight.set(k, []); byNight.get(k).push(s); }
  for (const [page, title] of pagesFor) {
    const r = parser.parse({ title, uploader: '', tags: [] });
    if (r?.date?.length !== 10) continue;
    for (const d of r.djs) for (const s of byNight.get(r.date + '|' + d.toLowerCase()) || []) if (!s.page && s.events.some((e) => r.events.includes(e))) s.page = page;
  }
}

// Compact file: names are stored once in tables and sets point at them by number.
const table = () => { const list = []; const ix = new Map(); return { list, id: (v) => { if (!ix.has(v)) { ix.set(v, list.length); list.push(v); } return ix.get(v); } }; };
const people = table(), genres = table(), uploaders = table();
finalSets.sort((a, b) => (a.events[0] || '').localeCompare(b.events[0] || '') || String(a.date || a.year || '').localeCompare(String(b.date || b.year || '')) || a.title.localeCompare(b.title));
const packed = finalSets.map((s) => {
  const o = { i: s.id, p: s.platform[0], k: s.key, t: s.title, e: s.events };
  if (s.edition) o.n = s.edition;
  if (s.date) o.d = s.date; else if (s.year) o.y = s.year;
  if (s.djs.length) o.j = s.djs.map(people.id);
  if (s.mcs.length) o.c = s.mcs.map(people.id);
  if (s.genres.length) o.g = s.genres.map(genres.id);
  if (s.venue) o.v = s.venue;
  if (s.city) o.w = s.city;
  if (s.arena) o.r = s.arena;
  if (s.part) o.s = s.part;
  if (s.duration) o.l = s.duration;
  if (s.uploader) o.u = uploaders.id(s.uploader);
  if (s.picture) o.x = s.picture;
  if (s.added) o.a = s.added;
  if (s.plays) o.h = s.plays;
  if (s.alt) o.o = s.alt;
  if (s.embed) o.z = s.embed;
  if (s.page) o.m = s.page;
  o.q = s.confidence;
  return o;
});

const out = { v: 1, generated: new Date().toISOString(), autoEvents: autoEvents.map(({ id, name, colors }) => ({ id, name, colors })), people: people.list, genres: genres.list, uploaders: uploaders.list, sets: packed };
const body = JSON.stringify(out).replace(/\},\{"i":/g, '},\n{"i":');
import('node:fs').then((fs) => fs.writeFileSync(new URL('../data/sets.json', import.meta.url), body + '\n'));

const byEvent = {}; const byConf = [0, 0, 0];
for (const s of finalSets) { byConf[s.confidence]++; for (const e of s.events) byEvent[e] = (byEvent[e] || 0) + 1; }
// The version only changes when the list does, so phones don't fetch the same list twice.
const v = crypto.createHash('sha1').update(JSON.stringify([packed, out.autoEvents, people.list])).digest('hex').slice(0, 12);
writeJson('data/version.json', { v, sets: finalSets.length });
writeJson('data/summary.json', { autoEvents: autoEvents.length - 1, generated: out.generated, sets: finalSets.length, confirmed: byConf[2], likely: byConf[1], unsure: byConf[0], byEvent, ...stats });
log(`Built ${finalSets.length} sets (${byConf[2]} confirmed, ${byConf[1]} likely, ${byConf[0]} unsure). Merged ${stats.merged} duplicates, skipped ${stats.dead} dead links.`);
log(Object.entries(byEvent).sort((a, b) => b[1] - a[1]).map(([e, n]) => `  ${e}: ${n}`).join('\n'));
