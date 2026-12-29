// Opens the library and does the searching and filtering.

import { B64, LAYOUT, PLATFORM, SHELF, unpack, linkFor, grow, idOf } from './tapes.js';
export { linkFor, idOf };

export const PLATFORM_NAME = { mixcloud: 'Mixcloud', youtube: 'YouTube', soundcloud: 'SoundCloud', archive: 'Internet Archive', hearthis: 'HearThis', odysee: 'Odysee', podcast: 'Podcasts', web: 'Other sites' };
export const siteName = (set) => (set.platform === 'web' ? set.key.split('/')[0].replace('soundcloud.com', 'SoundCloud') : set.platform === 'podcast' ? 'a podcast' : PLATFORM_NAME[set.platform]);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ready turns true once the first part of the list is open, and full once all of it is. Before that only the front page's
// numbers are known. stuck means the second part couldn't be fetched.
export const lib = { ready: false, full: false, stuck: false, front: null, from: null, songs: null, wanted: [], crates: [], shop: null, sets: [], byId: { get() {}, has: () => false }, events: [], eventById: new Map(), groups: [], generated: null };

// Sets by DJ, by MC and by night, each worked out the first time it is needed.
let made = {};
const group = (name, keysOf) => Object.defineProperty(lib, name, { get() {
  if (!made[name]) {
    const map = made[name] = new Map();
    for (const s of lib.sets) for (const k of keysOf(s)) { const l = map.get(k); if (l) l.push(s); else map.set(k, [s]); }
  }
  return made[name];
} });
group('djs', (s) => s.djs);
group('mcs', (s) => s.mcs);
group('nights', (s) => (s.when % 100 ? s.events.map((id) => `${id}/${s.date}`) : []));

const isFilm = (s) => s.platform === 'archive' && /\.(?:mp4|m4v)$/i.test(s.embed || s.key);
// Recordings the app plays itself, straight from their own address, rather than through another site's player.
export const playsHere = (s) => s.platform === 'podcast' || (s.platform === 'archive' && !isFilm(s) && !!(s.embed || s.key.includes('/')));

export function fmtDate(set) {
  const d = set.date;
  if (d && d.length === 10) return `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  if (d && d.length === 7) return `${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  return set.year ? String(set.year) : '';
}
export function fmtNight(date) { return fmtDate({ date }); }

export function fmtLength(sec) {
  if (!sec) return '';
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const fold = (s) => plain(String(s)).replace(/[^a-z0-9]+/g, ' ').trim();

export function eventLine(set) {
  // "Dizstruxshon Dekadance": a series is shown with the event it belongs to.
  const evs = set.events.map((id) => lib.eventById.get(id)).filter(Boolean);
  const parents = new Set(evs.map((e) => e.partOf).filter((p) => set.events.includes(p)));
  const names = evs.filter((e) => !parents.has(e.id)).map((e) => (e.partOf && parents.has(e.partOf) ? `${lib.eventById.get(e.partOf).name} ${e.name}` : e.name)).join(' vs ');
  return set.edition ? `${names || set.events.join(' vs ')} ${/^[\dIVX]+(?::|$)/.test(set.edition) ? '' : ': '}${set.edition}`.replace(' : ', ': ').replace(/\s+/g, ' ') : names;
}

export function headline(set) {
  const { djs } = set;
  return djs.length ? djs.join(djs.length === 2 ? ' & ' : ', ') : set.title;
}

// ---------- Opening the library ----------
// The front page's numbers come first, in a tiny file. The list follows in two parts: "Your scene" and the biggest names, then
// all the rest. A copy of it stays on the phone, so next time the library opens at once, signal or no signal. If there is a
// newer list it is fetched quietly and swapped in.

const get = (url) => fetch(url, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
// The front page's numbers. They also say where the track lists are and which list of sets they go with (js/songs.js).
const getFront = () => get('data/home.json').then((f) => { if (f.layout === LAYOUT) lib.songs = f.songs || null; return f; });
// Nights the site keeps back: their recordings are sold by the people who ran them, so they are not played here. That is
// Dizstruxshon, its sister nights and anything recorded at the Doncaster Warehouse. Everybody gets a library without them and a
// page saying where to buy them (data/shop.json). Only a phone or computer unlocked with the owner's link still shows them.
// The first one named leads: its spine comes first on the front page.
const KEPT_BACK = new Set(['dizstruxshon', 'dekadance', 'retrospekt', 'doncaster-warehouse']), KEPT_TITLE = /d[iy]z+[- ]?s?tru|\bdekadance\b|\bfrixs?hon\b|\bfull ?eff?ex\b/i, KEY = '40b82bb8ddb69540a02d1304d6c73101c272846269c6e8b5499c5d32d7fc0e1c';
export const unlocked = (() => { try { return localStorage.getItem('rl-mine') === KEY; } catch { return false; } })();
export async function unlock(key) {
  try {
    const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key.trim()));
    if ([...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('') !== KEY) return false;
    localStorage.setItem('rl-mine', KEY); return true;
  } catch { return false; }
}
export const lockAgain = () => localStorage.removeItem('rl-mine');
const kept = (s) => !unlocked && !!s && (s.events.some((id) => KEPT_BACK.has(id)) || KEPT_TITLE.test(s.title) || (s.city === 'Doncaster' && /warehouse/i.test(s.venue)));
function openTo(front) {
  if (unlocked || !front || front.trimmed) return front;
  // Some sets belong to two of these events, so until the whole list is in only the biggest is taken off the count. setTapes()
  // puts the exact number in.
  const total = { ...front.total }, lead = [...KEPT_BACK][0], big = front.events.filter((e) => KEPT_BACK.has(e.id)).sort((a, b) => b.all - a.all)[0];
  if (big) for (const k in total) total[k] -= (k.startsWith('all') ? big.all : big.sure) || 0;
  return { ...front, trimmed: true, total, events: front.events.map((e) => (KEPT_BACK.has(e.id) ? { ...e, shop: true, lead: e.id === lead, all: 0, sure: 0, years: [0, 0] } : e)), groups: front.groups.map((g) => ({ ...g, name: g.name.replace('Dizstruxshon, ', '') })) };
}
// True for the id of a set that is kept back, so an old link to one can be sent to the shop page.
export const keptBack = (id) => kept(lib.from?.byId.get(id));
// Who played on the nights a shop item was recorded at, going by the library's own list. Names only: nothing here can be played.
export function onTheNight(item) {
  const from = lib.from, shop = lib.shop;
  if (!from || !shop || !item.n?.length || !item.e?.length) return null;
  if (shop.nights?.from !== from) {
    const want = new Set(shop.items.flatMap((x) => x.n || [])), map = new Map();
    for (const s of from.sets) if (s.conf > 0 && want.has(s.date)) { const l = map.get(s.date); if (l) l.push(s); else map.set(s.date, [s]); }
    shop.nights = { from, map };
  }
  const sets = item.n.flatMap((d) => shop.nights.map.get(d) || []).filter((s) => item.e.some((id) => s.events.includes(id)));
  return { sets: sets.length, djs: countBy(sets, (s) => s.djs).map((x) => x[0]), mcs: countBy(sets, (s) => s.mcs).map((x) => x[0]) };
}
// The nights of the events that are kept back, for the page that says where to buy them: dates, places and names, nothing to play.
export function keptNights() {
  const from = lib.from; if (!from) return [];
  if (from.keptNights) return from.keptNights;
  const nights = new Map(), top = (sets, pick) => countBy(sets, pick).map((x) => x[0]);
  for (const s of from.sets) if (s.conf > 0 && s.date.length === 10 && s.events.some((id) => KEPT_BACK.has(id))) { const l = nights.get(s.date); if (l) l.push(s); else nights.set(s.date, [s]); }
  const place = (s) => (s.venue && s.city && !s.venue.includes(s.city) ? `${s.venue}, ${s.city}` : s.venue || s.city);
  return (from.keptNights = [...nights.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, sets]) => ({ date, sets: sets.length, edition: top(sets, (s) => s.edition)[0] || '', place: top(sets.filter((s) => s.venue), place)[0] || top(sets, (s) => s.city)[0] || '', djs: top(sets, (s) => s.djs).filter((d) => d !== 'DJ Unknown'), mcs: top(sets, (s) => s.mcs) })));
}
// A set by its place in the list, which is how the track lists know it.
export const setAtPlace = (n) => { const s = lib.from?.sets[n]; return kept(s) ? undefined : s; };

const box = async () => { try { return await caches.open('rl-data'); } catch { return null; } }; // some private windows don't allow it
const LIST = 'data/lib.json', REST = 'data/rest.json';
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

function setFront(front) {
  lib.front = front = openTo(front);
  lib.groups = front.groups;
  lib.generated = front.generated;
  lib.events = front.events.map((e) => ({ ...e, sets: [] }));
  lib.eventById = new Map(lib.events.map((e) => [e.id, e]));
}

function setTapes(from) {
  setFront(lib.front?.v === from.v ? lib.front : from.front);
  made = {};
  lib.from = from; lib.sets = unlocked ? from.sets : from.sets.filter((s) => !kept(s));
  lib.byId = { get: (id) => { const s = from.byId.get(id); return kept(s) ? undefined : s; }, has: (id) => !!lib.byId.get(id) };
  const evs = from.eventIds.map((id) => lib.eventById.get(id));
  for (let n = 0; n < from.n; n++) {
    const v = from.e[n], s = from.sets[n];
    if (kept(s)) continue;
    for (const i of typeof v === 'number' ? (v ? [v] : []) : v) evs[i - 1]?.sets.push(s);
  }
  // Some nights were shared with one that is kept back, so those events have fewer sets to show than the front page's numbers say.
  if (from.full && !unlocked) {
    for (const e of lib.events) if (!e.shop && e.all !== e.sets.length) { e.all = e.sets.length; e.sure = e.sets.reduce((n, s) => n + (s.conf > 0 ? 1 : 0), 0); }
    lib.front.total = { ...lib.front.total, all: lib.sets.length, sure: lib.sets.reduce((n, s) => n + (s.conf > 0 ? 1 : 0), 0) };
  }
  lib.ready = true; lib.full = from.full;
  if (from.full) warmUp(from);
}

const parse = (bytes) => JSON.parse(new TextDecoder().decode(bytes));

// The newest list this phone has kept in full, if there is one.
async function fromPhone() {
  try {
    const b = await box(), urls = (await b.keys()).map((r) => r.url);
    const read = async (url) => parse(await (await b.match(url)).arrayBuffer());
    for (const url of urls.filter((u) => u.includes(LIST)).reverse()) {
      const first = await read(url), other = urls.find((u) => u.endsWith(`${REST}?v=${first.v}`));
      if (first.layout === LAYOUT && (!first.more || other)) return { first, rest: () => read(other) };
    }
  } catch { /* nothing kept, or it can't be read */ }
  return null;
}
async function keep(v, first, rest) {
  try {
    const b = await box(), had = await b.keys(), now = [];
    // The first part goes in last, so finding it there means the second is there too.
    for (const [at, bytes] of [[REST, rest], [LIST, first]]) if (bytes) { now.push(`${at}?v=${v}`); await b.put(now[now.length - 1], new Response(bytes, { headers: { 'content-type': 'application/json' } })); }
    for (const old of had) if (!now.some((at) => old.url.endsWith(at))) await b.delete(old);
  } catch { /* no room: it is fetched again next time */ }
}

async function fetchPart(url, tell, priority = 'high') {
  const res = await fetch(url, { priority });
  if (!res.ok) throw new Error(url + ' ' + res.status);
  if (!tell || !res.body?.getReader) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader(), got = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; got.push(value); n += value.length; tell(n); }
  const bytes = new Uint8Array(n); let at = 0;
  for (const x of got) { bytes.set(x, at); at += x.length; }
  return bytes;
}
// soon() is given the first part as soon as it is in, while the second is still on its way.
async function fromSite(front, { progress, soon, tries = 3 } = {}) {
  const tell = progress && ((before) => (n) => progress(Math.min(1, (before + n) / (front.size + front.rest || 1))));
  const a = await fetchPart(`${LIST}?v=${front.v}`, tell?.(0)), first = parse(a);
  if (!first.more) { const from = unpack(first); setTimeout(() => keep(first.v, a), 2500); return from; }
  soon?.(unpack(first));
  let b, rest;
  // Whatever is on the screen is fetched before the rest of the list.
  for (let wait = 1500; !b; wait *= 2) try { b = await fetchPart(`${REST}?v=${first.v}`, tell?.(front.size), 'low'); } catch (err) { if (wait > 30000) throw err; await pause(wait); }
  rest = parse(b);
  // A new list was published in between, so the two parts don't belong together. Start again with the new one.
  if (rest?.v !== first.v && tries) { await pause(1500); return fromSite(await getFront(), { progress, soon, tries: tries - 1 }); }
  const from = unpack(first, rest);
  setTimeout(() => keep(first.v, a, b), 2500); // once the page has settled
  return from;
}

// Original flyers, the wanted list and links to the big collections on SoundCloud. The library opens without waiting for them.
let flyers = [];
Object.defineProperty(lib, 'flyers', { get: () => flyers.filter((f) => f.f && lib.eventById.has(f.e) && !lib.eventById.get(f.e).shop) });
async function extras() {
  const [a, b, c, d] = await Promise.all(['flyers', 'wanted', 'crates', 'shop'].map((f) => get(`data/${f}.json`).catch(() => null)));
  lib.shop = d?.items ? d : false; // false: looked for and not there
  if (a) flyers = a;
  if (c) lib.crates = c.filter((x) => unlocked || !(KEPT_TITLE.test(x.t) || (x.e || []).some((id) => KEPT_BACK.has(id))));
  if (b) lib.wanted = b.map((x) => ({ djs: [], mcs: [], clips: [], event: '', night: '', date: '', note: '', ...x }));
}

// show() is called when there is something new to put on screen: 'front' for the front page's numbers, 'list' for the first
// part of the list, 'rest' for all of it, 'newer' when a later list has replaced the one the phone had kept, 'stuck' if the
// second part never came, and 'extras' for the flyers and the wanted list. progress() says how much of the list has arrived.
export async function openLibrary({ show, progress }) {
  extras().then(() => show('extras'));
  const site = getFront().then((f) => (f.layout === LAYOUT ? f : null)).catch(() => null);
  site.then((f) => { if (f && !lib.ready) { setFront(f); show('front'); } });
  const saved = await fromPhone();
  if (saved) try {
    setTapes(unpack(saved.first)); show('list');
    if (!lib.full) { await pause(0); setTapes(unpack(saved.first, await saved.rest())); show('rest'); }
  } catch { /* the kept copy is damaged: fetch it all again */ }
  const front = await site, had = lib.full;
  if (!front && !lib.ready) throw new Error('no signal');
  if (had && (!front || front.v === lib.from.v)) return;
  try {
    if (!front) throw new Error('no signal');
    const from = await fromSite(front, had ? {} : { progress, soon: (first) => { setTapes(first); show('list'); } });
    if (front.v === from.v) lib.front = openTo(front);
    setTapes(from);
  } catch (err) {
    if (had) return; // the kept list does until next time
    if (!lib.ready) throw err;
    lib.stuck = true; return show('stuck');
  }
  show(had ? 'newer' : 'rest');
}

// Looks for a newer list there and then. True if there was one.
export async function checkForUpdates() {
  const front = await getFront();
  if (front.v === lib.from?.v) { lib.generated = front.generated; return false; }
  const from = await fromSite(front);
  if (front.v === from.v) lib.front = openTo(front);
  setTapes(from); await extras();
  return true;
}

// ---------- Covers, spare copies and tracklist links ----------
// These come in small files of 512 sets each, fetched when one of those sets is on screen.

const shelfOf = (set) => (set.from.shelves ??= [])[Math.floor(set.n / SHELF)];
export function extrasOf(set) {
  const s = shelfOf(set); if (!s || s.then) return null;
  const at = set.n % SHELF;
  return { cover: grow(s.x[at]), alt: (s.o[at] || []).map(([p, key]) => ({ platform: PLATFORM[p], key })), page: s.m[at] || '' };
}
export function loadExtras(set) {
  const no = Math.floor(set.n / SHELF), { from } = set;
  const have = shelfOf(set);
  if (have) return have.then ? have : Promise.resolve();
  const none = { x: [], o: {}, m: {} };
  // A file made for a different list would put the wrong covers on, so it is only used if the two match.
  return (from.shelves[no] = fetch(`data/x/${no}.json?v=${from.v}`).then((r) => r.json()).then((d) => { from.shelves[no] = d.v === from.v ? { ...d, x: d.x.split('\n') } : none; }).catch(() => { from.shelves[no] = undefined; }));
}

// The spare copy to fall back on when a set's own site isn't answering: the same set in every way, but played from elsewhere.
export async function spareOf(set) {
  await loadExtras(set);
  const other = extrasOf(set)?.alt.find((a) => ['podcast', 'mixcloud', 'youtube', 'soundcloud', 'odysee'].includes(a.platform));
  return other ? Object.create(set, { id: { value: set.id }, platform: { value: other.platform }, key: { value: other.key }, embed: { value: '' } }) : null;
}

// When a better copy of a set turns up it takes over, and the old one becomes a spare. Links and favourites made with the old
// copy follow it: this gives the set it belongs to now.
export async function movedTo(id) {
  const { from } = lib, no = B64.indexOf(String(id)[1] || '?');
  if (!from || no < 0 || id.length !== 8) return null;
  const list = (from.moved ??= []);
  const d = await (list[no] ??= fetch(`data/x/moved-${no}.json?v=${from.v}`).then((r) => r.json()).catch(() => { list[no] = undefined; }));
  if (d?.v !== from.v) return null;
  for (let i = 0; i < d.m.length; i += 16) if (d.m.startsWith(id, i)) return lib.byId.get(d.m.slice(i + 8, i + 16)) || null;
  return null;
}

export const hasPicture = (s) => s.hasCover || s.platform === 'youtube' || s.platform === 'archive';
export function pictureFor(set, size = 160) {
  if (set.platform === 'youtube') return `https://i.ytimg.com/vi/${set.key}/${size > 200 ? 'hqdefault' : 'mqdefault'}.jpg`;
  if (set.platform === 'archive' && !set.hasCover) return `https://archive.org/services/img/${encodeURIComponent(set.key.split('/')[0])}`;
  const cover = set.hasCover ? extrasOf(set)?.cover : '';
  return !cover ? '' : /^https?:/.test(cover) ? cover : `https://thumbnailer.mixcloud.com/unsafe/${size}x${size}/${cover}`;
}

// ---------- Searching and filtering ----------

export const LENGTHS = { short: ['Under 45 min', (l) => l && l < 2700], mid: ['45 to 90 min', (l) => l >= 2700 && l <= 5400], long: ['Over 90 min', (l) => l > 5400] };
export const SORTS = { date: 'Oldest first', 'date-desc': 'Newest nights first', added: 'Just added', plays: 'Most played', az: 'DJ, A to Z' };

// Searching looks at titles in plain letters. They are made ready a few thousand at a time while the phone is idle, and a
// search that comes sooner finishes the job there and then. Names of people, events and places are checked once each, not once per set.
const tidyLines = (list) => plain(list.join('\n')).replace(/[^a-z0-9\n ][^a-z0-9\n]*| [^a-z0-9\n]+/g, ' ').split('\n');
function tidyTitles(from, until = from.n) {
  const done = (from.titles ??= []);
  while (done.length < Math.min(until, from.n)) for (const x of tidyLines(from.t.slice(done.length, done.length + 4000))) done.push(x);
  return done;
}
function warmUp(from) {
  const idle = globalThis.requestIdleCallback || ((fn) => setTimeout(fn, 60));
  const some = () => { if (lib.from !== from) return; tidyTitles(from, (from.titles?.length || 0) + 4000); if (from.titles.length < from.n) idle(some); };
  setTimeout(() => idle(some), 1200);
}
const words = (from) => (from.tidy ??= { titles: tidyTitles(from), editions: tidyLines(from.s), people: tidyLines(from.people), genres: tidyLines(from.genres), places: tidyLines(from.words), events: tidyLines(from.eventIds.map((id) => lib.eventById.get(id)?.name || '')) });
function has(from, word) {
  const w = words(from);
  const mark = (names) => names.map((x) => x.includes(word));
  const people = mark(w.people), genres = mark(w.genres), places = mark(w.places), events = mark(w.events);
  const any = (on, v) => (typeof v === 'number' ? v > 0 && on[v - 1] : v.some((i) => on[i - 1]));
  const year = /^\d{1,4}$/.test(word);
  const { j, c, e, g } = from, [venue, city] = from.w;
  return (n) => w.titles[n].includes(word) || any(people, j[n]) || any(people, c[n]) || any(events, e[n]) || places[venue[n]] || places[city[n]] || any(genres, g[n]) || w.editions[n].includes(word)
    || (year && from.when[n] > 0 && String(Math.floor(from.when[n] / 10000)).includes(word));
}

const byDate = (a, b) => (a.when || 99999999) - (b.when || 99999999); // undated ones last
const inOrder = (pool) => (pool === lib.sets ? (lib.from.dated ??= [...pool].sort(byDate)) : [...pool].sort(byDate));

export function applyFilters(f, pool = lib.sets) {
  if (!pool.length) return [];
  const from = pool[0].from;
  const tests = (f.q ? fold(f.q).split(' ').filter(Boolean) : []).map((w) => has(from, w));
  const some = (list, values) => { for (const v of values) if (list.includes(v)) return true; return false; };
  const out = inOrder(pool).filter((s) => {
    if (!f.unsure && s.conf === 0) return false;
    if (f.conf === 'top' && s.conf < 2) return false;
    if (f.y0 && s.when < f.y0 * 10000) return false;
    if (f.y1 && (!s.when || s.when >= (f.y1 + 1) * 10000)) return false;
    if (f.e?.length && !some(s.events, f.e)) return false;
    if (f.dj?.length && !some(s.djs, f.dj)) return false;
    if (f.mc?.length && !some(s.mcs, f.mc)) return false;
    if (f.g?.length && !some(s.genres, f.g)) return false;
    if (f.c?.length && !f.c.includes(s.city)) return false;
    if (f.v?.length && !f.v.includes(s.venue)) return false;
    if (f.p?.length && !f.p.includes(s.platform)) return false;
    if (f.len?.length && !f.len.some((k) => LENGTHS[k][1](s.duration))) return false;
    if (f.pic && !hasPicture(s)) return false;
    if (f.night && s.date !== f.night) return false;
    for (const t of tests) if (!t(s.n)) return false;
    return true;
  });
  const sort = f.sort || 'date';
  if (sort === 'date-desc') out.sort((a, b) => b.when - a.when);
  else if (sort === 'added') out.sort((a, b) => from.a[b.n] - from.a[a.n]);
  else if (sort === 'plays') out.sort((a, b) => b.plays - a.plays);
  else if (sort === 'az') {
    const people = (from.tidyPeople ??= tidyLines(from.people));
    const name = (s) => { const v = from.j[s.n]; return v === 0 ? fold(s.title) : typeof v === 'number' ? people[v - 1] : v.map((i) => people[i - 1]).join(' '); };
    const named = out.map((s) => [name(s), s]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    return named.map((x) => x[1]);
  }
  return out;
}

// The latest arrivals, found in one pass. Nights from "Your scene" come first, then sets with full details, then the most played.
export function newest(count, ok) {
  const best = [], day = (s) => s.from.a[s.n];
  const rank = (s) => (s.events.some((id) => lib.eventById.get(id)?.core) ? 2 : 0) + (s.conf === 2 && s.djs.length ? 1 : 0);
  const later = (a, b) => day(a) - day(b) || rank(a) - rank(b) || a.plays - b.plays;
  for (const s of lib.sets) {
    if (!day(s) || (best.length === count && later(s, best[count - 1]) <= 0) || !ok(s)) continue;
    let at = best.length; while (at && later(s, best[at - 1]) > 0) at--;
    best.splice(at, 0, s); if (best.length > count) best.pop();
  }
  return best;
}

export function countBy(sets, pick) {
  const m = new Map();
  const add = (v) => { if (v) m.set(v, (m.get(v) || 0) + 1); };
  for (const s of sets) { const v = pick(s); if (Array.isArray(v)) for (const x of v) add(x); else add(v); }
  return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
}

export function yearHistogram(sets) {
  const m = new Map();
  for (const s of sets) if (s.year) m.set(s.year, (m.get(s.year) || 0) + 1);
  return yearRow(m);
}
export function yearRow(m) {
  if (!m.size) return [];
  const ys = [...m.keys()]; const lo = Math.min(...ys), hi = Math.max(...ys);
  const out = [];
  for (let y = lo; y <= hi; y++) out.push([y, m.get(y) || 0]);
  return out;
}
