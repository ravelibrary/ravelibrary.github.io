// Lays the finished list out for phones (js/tapes.js reads it back). It comes in three parts:
//   data/home.json   the front page: events, counts and years. Tiny, so something useful appears at once
//   data/lib.json    everything needed to browse, search and play
//   data/x/N.json    covers, spare copies and tracklist links, 512 sets to a file, fetched only when those sets are on screen
// and data/x/moved-N.json, which says where a set went when a better copy of it took over, so old links and favourites still work.

import crypto from 'node:crypto';
import { B64, LAYOUT, PLATFORM, SHELF, idOf, shrink, slugOf, unpack } from '../../js/tapes.js';

const table = () => { const list = []; const ix = new Map(); return { list, id: (v) => { if (!ix.has(v)) { ix.set(v, list.length); list.push(v); } return ix.get(v); } }; };
const tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const staysOn = (s) => !['youtube', 'odysee', 'web'].includes(s.platform) && !(s.platform === 'archive' && /\.(?:mp4|m4v)$/i.test(s.embed || s.key));
export const playsHere = (s) => staysOn(s) && s.platform === 'archive' && !!(s.embed || s.key.includes('/'));

export function pack(all, more) {
  const { generated, events, groups } = more;
  const sets = all.filter((s) => !/[\r\n]/.test(s.key)); // every detail is one line of a column
  const people = table(), genres = table(), uploaders = table(), words = table();
  words.id(''); // number 0 means none
  const days = ['', ...new Set(sets.map((s) => s.added || '').filter(Boolean))].sort(); // in order, so a bigger number is a later day
  const eventNo = new Map(events.map((e, i) => [e.id, i]));
  const few = (list, id) => (!list.length ? 0 : list.length === 1 ? id(list[0]) + 1 : list.map((x) => id(x) + 1));
  const column = (pick) => sets.map((s) => tidy(pick(s))).join('\n');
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
  const front = {
    layout: LAYOUT, groups, total, years,
    events: events.map(({ id, name, group, city, colors, core, partOf, auto }) => { const c = count.get(id); return { id, name, group, ...(city && { city }), colors, ...(core && { core }), ...(partOf && { partOf }), ...(auto && { auto }), all: c.all, sure: c.sure, years: c.y0 ? [c.y0, c.y1] : [null, null] }; }),
  };

  const lib = {
    layout: LAYOUT, n: sets.length, front,
    p: sets.map((s) => s.platform[0]).join(''),
    q: sets.map((s) => s.confidence + (s.picture ? 3 : 0)).join(''),
    i: sets.map((s) => s.id.slice(1, 3)).join(''),
    t: column((s) => s.title), k: sets.map(address).join('\n'), d: column((s) => s.date || s.year), s: column((s) => s.edition),
    e: sets.map((s) => few(s.events.filter((id) => eventNo.has(id)), (id) => eventNo.get(id))),
    j: sets.map((s) => few(s.djs, people.id)), c: sets.map((s) => few(s.mcs, people.id)), g: sets.map((s) => few(s.genres, genres.id)),
    w: ['venue', 'city', 'arena', 'part'].map((f) => sets.map((s) => words.id(tidy(s[f])))),
    l: sets.map((s) => (s.duration ? Math.max(1, Math.round(s.duration / 60)) : 0)),
    u: sets.map((s) => (s.uploader ? uploaders.id(s.uploader) + 1 : 0)),
    a: sets.map((s) => days.indexOf(s.added || '')), h: sets.map((s) => rough(s.plays || 0)),
    z: [embeds.map((x) => x[0]), embeds.map((x) => x[1])],
    people: people.list, genres: genres.list, uploaders: uploaders.list, words: words.list, days,
  };

  const shelves = [];
  for (let at = 0; at < sets.length; at += SHELF) {
    const some = sets.slice(at, at + SHELF); const alt = {}, page = {};
    some.forEach((s, i) => { if (s.alt?.length) alt[i] = s.alt; if (s.page) page[i] = s.page; });
    shelves.push({ x: some.map((s) => shrink(s.picture || '')).join('\n'), o: alt, m: page });
  }

  // The version is made from the contents, so it only changes when something in the list does and phones don't fetch the same list twice.
  const v = crypto.createHash('sha1').update(JSON.stringify([lib, shelves])).digest('hex').slice(0, 12);
  // Where each spare copy's set is now. Its code comes first, then the set's, and the second letter says which file it is in.
  const moved = Array.from(B64, () => ({ m: '' }));
  for (const s of sets) for (const [p, key] of s.alt || []) if (p !== 'w') { const id = idOf(PLATFORM[p], key); moved[B64.indexOf(id[1])].m += id + s.id; }
  for (const x of [front, lib, ...shelves, ...moved]) x.v = v;
  front.generated = generated;
  // Written in plain characters only, which a phone reads several times faster.
  const text = JSON.stringify(lib).replace(/[\u0080-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

  // Read it all back the way a phone does. A set that comes out different is left out, and if there are many the build stops.
  const back = unpack(JSON.parse(text));
  const odd = new Set();
  sets.forEach((s, n) => {
    const b = back.sets[n];
    const want = { platform: s.platform, key: s.key, id: s.id, title: tidy(s.title), date: s.date || '', year: s.year || null, edition: tidy(s.edition), venue: tidy(s.venue), city: tidy(s.city), arena: tidy(s.arena), part: tidy(s.part), uploader: s.uploader || '', added: s.added || '', embed: s.embed || '', conf: s.confidence, hasCover: !!s.picture };
    const wrong = [...Object.keys(want).filter((k) => b[k] !== want[k]), ...['events', 'djs', 'mcs', 'genres'].filter((k) => b[k].join('|') !== s[k].join('|'))];
    if (wrong.length) { odd.add(s); if (odd.size < 10) console.warn(`${s.platform} ${s.key}: ${wrong[0]} reads back as "${b[wrong[0]]}"`); }
  });
  if (odd.size > 50) throw new Error(`${odd.size} sets read back wrongly`);
  if (odd.size) return pack(sets.filter((s) => !odd.has(s)), more);
  if (new Set(sets.map((s) => s.id)).size !== sets.length) console.warn('Two sets share a code');

  return { v, home: JSON.stringify({ ...front, size: Buffer.byteLength(text) }), lib: text, shelves: shelves.map((s) => JSON.stringify(s)), moved: moved.map((s) => JSON.stringify(s)) };
}
