// Loads the library and builds the lookups the pages use.

const PLATFORM = { m: 'mixcloud', y: 'youtube', s: 'soundcloud', a: 'archive', h: 'hearthis', w: 'web' };
export const PLATFORM_NAME = { mixcloud: 'Mixcloud', youtube: 'YouTube', soundcloud: 'SoundCloud', archive: 'Internet Archive', hearthis: 'HearThis', web: 'Other sites' };
export const siteName = (set) => (set.platform === 'web' ? set.key.split('/')[0] : PLATFORM_NAME[set.platform]);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const lib = { flyers: [], wanted: [], sets: [], byId: new Map(), events: [], eventById: new Map(), groups: [], generated: null, djs: new Map(), mcs: new Map(), years: new Map(), nights: new Map() };

export function linkFor(platform, key) {
  if (platform === 'mixcloud') return 'https://www.mixcloud.com' + key;
  if (platform === 'youtube') return 'https://www.youtube.com/watch?v=' + key;
  if (platform === 'soundcloud') return 'https://soundcloud.com/' + key;
  if (platform === 'hearthis') return 'https://hearthis.at/' + key + '/';
  if (platform === 'web') return 'https://' + key;
  return 'https://archive.org/details/' + key.split('/').map(encodeURIComponent).join('/');
}

export function pictureFor(set, size = 160) {
  if (set.platform === 'mixcloud' && set.picture) return `https://thumbnailer.mixcloud.com/unsafe/${size}x${size}/${set.picture}`;
  if (set.platform === 'youtube') return `https://i.ytimg.com/vi/${set.key}/${size > 200 ? 'hqdefault' : 'mqdefault'}.jpg`;
  if (set.platform === 'archive') return `https://archive.org/services/img/${encodeURIComponent(set.key.split('/')[0])}`;
  if (set.platform === 'hearthis') return set.picture;
  return '';
}

// Sets that carry on when a phone's screen locks. YouTube and films are stopped by the phone; other sites open a page of their own.
export const isFilm = (s) => s.platform === 'archive' && /\.(?:mp4|m4v)$/i.test(s.embed || s.key);
export const staysOn = (s) => s.platform !== 'youtube' && s.platform !== 'web' && !isFilm(s);
// Recordings the app plays itself, straight from their own address, rather than through another site's player.
export const playsHere = (s) => s.platform === 'archive' && !isFilm(s) && !!(s.embed || s.key.includes('/'));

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

export const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function eventLine(set) {
  // "Dizstruxshon Dekadance": a series is shown with the event it belongs to.
  const evs = set.events.map((id) => lib.eventById.get(id)).filter(Boolean);
  const parents = new Set(evs.map((e) => e.partOf).filter((p) => set.events.includes(p)));
  const names = evs.filter((e) => !parents.has(e.id)).map((e) => (e.partOf && parents.has(e.partOf) ? `${lib.eventById.get(e.partOf).name} ${e.name}` : e.name)).join(' vs ');
  return set.edition ? `${names || set.events.join(' vs ')} ${/^[\dIVX]+(?::|$)/.test(set.edition) ? '' : ': '}${set.edition}`.replace(' : ', ': ').replace(/\s+/g, ' ') : names;
}

export function headline(set) {
  if (set.djs.length) return set.djs.join(set.djs.length === 2 ? ' & ' : ', ');
  return set.title;
}

export async function loadLibrary() {
  const get = (url) => fetch(url, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
  // The big list of sets is fetched once per library update, then served from the phone's own copy.
  let version = '';
  try { version = (await get('data/version.json')).v || ''; } catch { /* first deploy: no version file yet */ }
  const flyers = get('data/flyers.json').catch(() => []); // extras: the library still opens without them
  const wanted = get('data/wanted.json').catch(() => []);
  const [ev, raw] = await Promise.all([get('data/events.json'), version ? fetch(`data/sets.json?v=${encodeURIComponent(version)}`).then((r) => { if (!r.ok) throw new Error('sets ' + r.status); return r.json(); }) : get('data/sets.json')]);
  const auto = (raw.autoEvents || []).map((e) => ({ ...e, group: 'archive', auto: true, genres: [], match: [] }));
  lib.groups = auto.length ? [...ev.groups, { id: 'archive', name: 'More from the archives' }] : ev.groups;
  lib.events = [...ev.events, ...auto].map((e) => ({ ...e, sets: [], years: [null, null] }));
  lib.eventById = new Map(lib.events.map((e) => [e.id, e]));
  lib.generated = raw.generated;
  lib.flyers = (await flyers).filter((f) => f.f && lib.eventById.has(f.e));
  lib.wanted = (await wanted).map((x) => ({ djs: [], mcs: [], clips: [], event: '', night: '', date: '', note: '', ...x }));

  lib.sets = raw.sets.map((r) => {
    const s = {
      id: r.i, platform: PLATFORM[r.p], key: r.k, title: r.t, events: r.e || [], edition: r.n || '',
      date: r.d || '', year: r.d ? +r.d.slice(0, 4) : r.y || null,
      djs: (r.j || []).map((i) => raw.people[i]), mcs: (r.c || []).map((i) => raw.people[i]),
      genres: (r.g || []).map((i) => raw.genres[i]), venue: r.v || '', city: r.w || '', arena: r.r || '', part: r.s || '',
      duration: r.l || 0, uploader: r.u != null ? raw.uploaders[r.u] : '', picture: r.x || '', added: r.a || '', plays: r.h || 0,
      alt: (r.o || []).map(([p, k]) => ({ platform: PLATFORM[p], key: k })), conf: r.q ?? 1, embed: r.z || '', page: r.m || '',
    };
    s.url = s.platform === 'web' && s.embed ? s.embed : linkFor(s.platform, s.key);
    s.sortDate = s.date ? s.date.padEnd(10, '-00') : s.year ? `${s.year}-00-00` : '';
    s.hay = fold([s.title, ...s.djs, ...s.mcs, ...s.events.map((id) => lib.eventById.get(id)?.name || ''), s.edition, s.venue, s.city, s.year || '', ...s.genres].join(' '));
    return s;
  });

  lib.byId = new Map(lib.sets.map((s) => [s.id, s]));
  const push = (map, key, s) => { if (!map.has(key)) map.set(key, []); map.get(key).push(s); };
  lib.djs = new Map(); lib.mcs = new Map(); lib.years = new Map(); lib.nights = new Map();
  for (const s of lib.sets) {
    for (const id of s.events) {
      const e = lib.eventById.get(id); if (!e) continue;
      e.sets.push(s);
      if (s.year) { e.years[0] = Math.min(e.years[0] ?? s.year, s.year); e.years[1] = Math.max(e.years[1] ?? s.year, s.year); }
      if (s.date.length === 10) push(lib.nights, `${id}/${s.date}`, s);
    }
    for (const n of s.djs) push(lib.djs, n, s);
    for (const n of s.mcs) push(lib.mcs, n, s);
    if (s.year) push(lib.years, s.year, s);
  }
  return lib;
}

// ---------- Searching and filtering ----------

export const LENGTHS = { short: ['Under 45 min', (l) => l && l < 2700], mid: ['45 to 90 min', (l) => l >= 2700 && l <= 5400], long: ['Over 90 min', (l) => l > 5400] };
export const SORTS = { date: 'Oldest first', 'date-desc': 'Newest nights first', added: 'Just added', plays: 'Most played', az: 'DJ, A to Z' };

export function applyFilters(f, pool = lib.sets) {
  const words = f.q ? fold(f.q).split(' ').filter(Boolean) : [];
  const has = (list, values) => values.some((v) => list.includes(v));
  let out = pool.filter((s) => {
    if (!f.unsure && s.conf === 0) return false;
    if (f.conf === 'top' && s.conf < 2) return false;
    if (f.e?.length && !has(s.events, f.e)) return false;
    if (f.dj?.length && !has(s.djs, f.dj)) return false;
    if (f.mc?.length && !has(s.mcs, f.mc)) return false;
    if (f.g?.length && !has(s.genres, f.g)) return false;
    if (f.c?.length && !f.c.includes(s.city)) return false;
    if (f.v?.length && !f.v.includes(s.venue)) return false;
    if (f.p?.length && !f.p.includes(s.platform)) return false;
    if (f.len?.length && !f.len.some((k) => LENGTHS[k][1](s.duration))) return false;
    if (f.y0 && (!s.year || s.year < f.y0)) return false;
    if (f.y1 && (!s.year || s.year > f.y1)) return false;
    if ((f.lock || f.hold) && !staysOn(s)) return false;
    if (f.pic && !s.picture && s.platform !== 'youtube' && s.platform !== 'archive') return false;
    if (f.night && s.date !== f.night) return false;
    for (const w of words) if (!s.hay.includes(w)) return false;
    return true;
  });
  const sort = f.sort || (words.length ? 'date' : 'date');
  const byDate = (a, b) => (a.sortDate || '9999').localeCompare(b.sortDate || '9999') || headline(a).localeCompare(headline(b));
  if (sort === 'date') out.sort(byDate);
  else if (sort === 'date-desc') out.sort((a, b) => (b.sortDate || '0000').localeCompare(a.sortDate || '0000') || headline(a).localeCompare(headline(b)));
  else if (sort === 'added') out.sort((a, b) => b.added.localeCompare(a.added) || byDate(a, b));
  else if (sort === 'plays') out.sort((a, b) => b.plays - a.plays);
  else if (sort === 'az') out.sort((a, b) => headline(a).localeCompare(headline(b)) || byDate(a, b));
  return out;
}

export function countBy(sets, pick) {
  const m = new Map();
  for (const s of sets) for (const v of [].concat(pick(s) || [])) if (v) m.set(v, (m.get(v) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
}

export function yearHistogram(sets) {
  const m = new Map();
  for (const s of sets) if (s.year) m.set(s.year, (m.get(s.year) || 0) + 1);
  if (!m.size) return [];
  const ys = [...m.keys()]; const lo = Math.min(...ys), hi = Math.max(...ys);
  const out = [];
  for (let y = lo; y <= hi; y++) out.push([y, m.get(y) || 0]);
  return out;
}
