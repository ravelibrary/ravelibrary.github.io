// Lays the finished list out for phones (js/tapes.js reads it back). It comes in these parts:
//   data/home.json   the front page: events, counts and years. Tiny, so something useful appears at once
//   data/lib.json    everything needed to browse and play "Your scene" and the biggest rave names, about 50,000 sets
//   data/rest.json   the same for all the other sets, which follows on behind
//   data/x/N.json    covers, spare copies and tracklist links, 512 sets to a file, fetched only when those sets are on screen
// and data/x/moved-N.json, which says where a set went when a better copy of it took over, so old links and favourites still work.

import crypto from 'node:crypto';
import { B64, LAYOUT, PLATFORM, SHELF, idOf, shrink, slugOf, unpack } from '../../js/tapes.js';

const FIRST = 50000; // about how many sets go in the first part, so it opens just as fast however big the library gets
const SOONEST = ['yorkshire', 'northeast', 'hardcore', 'early']; // the kinds of event that go in it first, after "Your scene"

const table = () => { const list = []; const ix = new Map(); return { list, id: (v) => { if (!ix.has(v)) { ix.set(v, list.length); list.push(v); } return ix.get(v); } }; };
const tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const staysOn = (s) => !['youtube', 'odysee', 'web'].includes(s.platform) && !(s.platform === 'archive' && /\.(?:mp4|m4v)$/i.test(s.embed || s.key));
export const playsHere = (s) => s.platform === 'podcast' || (staysOn(s) && s.platform === 'archive' && !!(s.embed || s.key.includes('/')));

export function pack(all, more) {
  const { generated, events, groups, sold } = more;
  let sets = all.filter((s) => !/[\r\n]/.test(s.key)); // every detail is one line of a column

  // Which events go in the first part of the list. All of an event's sets go together, so its pages are never half full.
  const early = new Set();
  {
    const size = new Map(); for (const s of sets) for (const id of s.events) size.set(id, (size.get(id) || 0) + 1);
    const rank = (e) => (e.core ? 0 : SOONEST.includes(e.group) ? 1 : 2);
    let n = 0;
    for (const e of events.filter((e) => !e.auto && size.has(e.id)).sort((a, b) => rank(a) - rank(b) || size.get(b.id) - size.get(a.id))) {
      n += size.get(e.id); if (n > FIRST && !e.core) break;
      early.add(e.id);
    }
  }
  const first = sets.filter((s) => s.events.some((id) => early.has(id))), cut = first.length;
  { const had = new Set(first); sets = first.concat(sets.filter((s) => !had.has(s))); }
  const people = table(), genres = table(), uploaders = table(), words = table();
  words.id(''); // number 0 means none
  const PLACES = ['venue', 'city', 'arena', 'part'];
  // Names used in the first part come first in every table, so it makes sense without the second.
  for (const s of first) {
    s.djs.forEach(people.id); s.mcs.forEach(people.id); s.genres.forEach(genres.id);
    if (s.uploader) uploaders.id(s.uploader);
    for (const f of PLACES) words.id(tidy(s[f]));
  }
  const tables = { people, genres, uploaders, words };
  const named = Object.fromEntries(Object.entries(tables).map(([k, t]) => [k, t.list.length]));
  const days = ['', ...new Set(sets.map((s) => s.added || '').filter(Boolean))].sort(); // in order, so a bigger number is a later day
  const eventNo = new Map(events.map((e, i) => [e.id, i]));
  const few = (list, id) => (!list.length ? 0 : list.length === 1 ? id(list[0]) + 1 : list.map((x) => id(x) + 1));
  const column = (pick) => sets.map((s) => tidy(pick(s)));
  const address = (s) => {
    if (s.platform !== 'mixcloud') return s.key;
    const [, user, slug] = s.key.split('/');
    return user !== s.uploader ? s.key : slug === slugOf(tidy(s.title)) ? '' : slug;
  };
  const rough = (n) => { const by = 10 ** Math.max(0, String(n).length - 2); return Math.round(n / by) * by; }; // only used to put sets in order
  const embeds = sets.map((s, n) => [n, s.embed]).filter((x) => x[1]);

  // The front page: how many sets each event has, with and without the unsure ones.
  const count = new Map(events.map((e) => [e.id, { all: 0, sure: 0, y0: 0, y1: 0 }]));
  // On is the sets that carry on when a phone locks, Here the ones the app plays itself.
  const years = {}; const total = { sure: 0, all: 0, sureOn: 0, allOn: 0, sureHere: 0, allHere: 0 };
  for (const s of sets) {
    const sure = s.confidence > 0, on = staysOn(s), here = playsHere(s);
    total.all++; if (on) total.allOn++; if (here) total.allHere++;
    if (sure) { total.sure++; if (on) total.sureOn++; if (here) total.sureHere++; }
    if (sure && s.year) years[s.year] = (years[s.year] || 0) + 1;
    for (const id of s.events) {
      const c = count.get(id); if (!c) continue;
      c.all++; if (sure) c.sure++;
      if (s.year) { c.y0 = Math.min(c.y0 || s.year, s.year); c.y1 = Math.max(c.y1, s.year); }
    }
  }
  // sold names the events that are not played here and whose sets were left out before this list was made.
  const front = {
    layout: LAYOUT, groups, total, years, ...(sold?.length && { sold }),
    events: events.map(({ id, name, group, city, colors, core, partOf, auto }) => { const c = count.get(id); return { id, name, group, ...(city && { city }), colors, ...(core && { core }), ...(partOf && { partOf }), ...(auto && { auto }), ...(early.has(id) && { first: 1 }), all: c.all, sure: c.sure, years: c.y0 ? [c.y0, c.y1] : [null, null] }; }),
  };

  const cols = {
    p: sets.map((s) => s.platform[0]),
    q: sets.map((s) => s.confidence + (s.picture ? 3 : 0)),
    i: sets.map((s) => s.id.slice(1, 3)),
    t: column((s) => s.title), k: sets.map(address), d: column((s) => s.date || s.year), s: column((s) => s.edition),
    e: sets.map((s) => few(s.events.filter((id) => eventNo.has(id)), (id) => eventNo.get(id))),
    j: sets.map((s) => few(s.djs, people.id)), c: sets.map((s) => few(s.mcs, people.id)), g: sets.map((s) => few(s.genres, genres.id)),
    w: PLACES.map((f) => sets.map((s) => words.id(tidy(s[f])))),
    l: sets.map((s) => (s.duration ? Math.max(1, Math.round(s.duration / 60)) : 0)),
    u: sets.map((s) => (s.uploader ? uploaders.id(s.uploader) + 1 : 0)),
    a: sets.map((s) => days.indexOf(s.added || '')), h: sets.map((s) => rough(s.plays || 0)),
  };
  const part = (from, to, rows) => {
    const out = { layout: LAYOUT, n: to - from, w: cols.w.map((c) => c.slice(from, to)) };
    for (const k of ['p', 'q', 'i']) out[k] = cols[k].slice(from, to).join('');
    for (const k of ['t', 'k', 'd', 's']) out[k] = cols[k].slice(from, to).join('\n');
    for (const k of ['e', 'j', 'c', 'g', 'l', 'u', 'a', 'h']) out[k] = cols[k].slice(from, to);
    const own = embeds.filter(([n]) => n >= from && n < to);
    out.z = [own.map((x) => x[0]), own.map((x) => x[1])];
    for (const [k, t] of Object.entries(tables)) out[k] = rows(t.list, named[k]);
    return out;
  };
  const lib = { ...part(0, cut, (list, n) => list.slice(0, n)), front, days, more: sets.length - cut };
  const rest = lib.more ? part(cut, sets.length, (list, n) => list.slice(n)) : null;

  const shelves = [];
  for (let at = 0; at < sets.length; at += SHELF) {
    const some = sets.slice(at, at + SHELF); const alt = {}, page = {};
    some.forEach((s, i) => { if (s.alt?.length) alt[i] = s.alt; if (s.page) page[i] = s.page; });
    shelves.push({ x: some.map((s) => shrink(s.picture || '')).join('\n'), o: alt, m: page });
  }

  // The version is made from the contents, so it only changes when something in the list does and phones don't fetch the same list twice.
  const v = crypto.createHash('sha1').update(JSON.stringify([lib, rest, shelves])).digest('hex').slice(0, 12);
  // Where each spare copy's set is now. Its code comes first, then the set's, and the second letter says which file it is in.
  const moved = Array.from(B64, () => ({ m: '' }));
  for (const s of sets) for (const [p, key] of [...(s.copies || s.alt || []), ...(s.was ? [s.was] : [])]) if (p !== 'w') { const id = idOf(PLATFORM[p], key); moved[B64.indexOf(id[1])].m += id + s.id; }
  for (const x of [front, lib, ...(rest ? [rest] : []), ...shelves, ...moved]) x.v = v;
  front.generated = generated;
  // Written in plain characters only, which a phone reads several times faster.
  const text = (x) => JSON.stringify(x).replace(/[\u0080-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  const libText = text(lib), restText = rest ? text(rest) : '';

  // Read it all back the way a phone does, first part and then both. A set that comes out different is left out, and if there
  // are many the build stops.
  const alone = unpack(JSON.parse(libText)), back = rest ? unpack(JSON.parse(libText), JSON.parse(restText)) : alone;
  if (alone.n !== cut || back.n !== sets.length || !back.full) throw new Error('the two parts do not add up');
  const odd = new Set();
  const check = (b, s) => {
    const want = { platform: s.platform, key: s.key, id: s.id, title: tidy(s.title), date: s.date || '', year: s.year || null, edition: tidy(s.edition), venue: tidy(s.venue), city: tidy(s.city), arena: tidy(s.arena), part: tidy(s.part), uploader: s.uploader || '', added: s.added || '', embed: s.embed || '', conf: s.confidence, hasCover: !!s.picture };
    const wrong = [...Object.keys(want).filter((k) => b[k] !== want[k]), ...['events', 'djs', 'mcs', 'genres'].filter((k) => b[k].join('|') !== s[k].join('|'))];
    if (wrong.length) { odd.add(s); if (odd.size < 10) console.warn(`${s.platform} ${s.key}: ${wrong[0]} reads back as "${b[wrong[0]]}"`); }
  };
  sets.forEach((s, n) => { check(back.sets[n], s); if (n < cut) check(alone.sets[n], s); });
  if (odd.size > 50) throw new Error(`${odd.size} sets read back wrongly`);
  if (odd.size) return pack(sets.filter((s) => !odd.has(s)), more);
  if (new Set(sets.map((s) => s.id)).size !== sets.length) console.warn('Two sets share a code');

  return { v, order: sets, home: JSON.stringify({ ...front, size: libText.length, rest: restText.length }), lib: libText, rest: restText, shelves: shelves.map((s) => JSON.stringify(s)), moved: moved.map((s) => JSON.stringify(s)) };
}
