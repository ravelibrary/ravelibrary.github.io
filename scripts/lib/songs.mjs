// Turns the track lists into something a phone can search. Two kinds of file come out of it, both read by js/songs.js:
//   data/t/N.json     what was played in each set, 512 sets to a file, fetched when one of them is opened
//   data/t/w-ab.json  every tune with a word that starts "ab", and which sets it is in, fetched when somebody looks for one
// and data/t/top.json, the tunes that come up most.

import crypto from 'node:crypto';
import { SHELF } from '../../js/tapes.js';
import { drawer, foldTune, telling } from '../../js/words.js';

// "BABY D" and "baby d" are written Baby D, but SL2 and N-Joi are left as they are.
const cased = (s) => {
  const letters = s.replace(/[^\p{L}]/gu, '');
  if (letters.length < 4 || (letters !== letters.toUpperCase() && letters !== letters.toLowerCase())) return s;
  return s.toLowerCase().replace(/(^|[\s(["/&+-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(?:Dj|Mc|Ii|Iii|Iv|Ep|Vip|Uk|Usa|Nyc|Lsd|Xtc)\b/g, (w) => w.toUpperCase());
};
const usual = (name) => name.replace(/\s*[([](?:the )?(?:original|og)(?: (?:mix|version|vinyl))?[)\]]\s*$/i, '').trim() || name;
const guest = (s) => s.replace(/\s*[([]?\b(?:feat|ft|featuring)\b.*$/i, '').trim() || s;
const squeeze = (s) => foldTune(s).replace(/ /g, '');
const who = (by) => squeeze(guest(by).replace(/^(?:the|dj)\s+(?=\S)/i, ''));
export const keyOf = (by, name) => who(by) + '|' + squeeze(guest(usual(name))); // the same for every way a tune gets written

// sets are in the order the app has them, and those with a list carry it as tracks: [seconds or -1, who, what].
export function songs(sets, v) {
  const lists = sets.map((s, n) => [n, s.tracks]).filter((x) => x[1]?.length);

  // Some people write "Title - Artist". Whoever turns up on the left everywhere else is the artist, so those lists are turned round.
  const left = new Map(); for (const [, list] of lists) for (const by of new Set(list.map((x) => who(x[1])))) if (by) left.set(by, (left.get(by) || 0) + 1);
  let turned = 0;
  for (const x of lists) {
    const both = x[1].filter((r) => r[1]); if (both.length < 4) continue;
    const wrong = both.filter((r) => (left.get(who(r[2])) || 0) >= 3 && (left.get(who(r[2])) || 0) > (left.get(who(r[1])) || 0) * 2).length;
    if (wrong >= both.length * 0.5) { x[1] = x[1].map(([at, by, name]) => (by ? [at, name, by] : [at, by, name])); turned++; }
  }

  // One tune, one name: the spelling most people use.
  const tunes = new Map();
  for (const [n, list] of lists) for (const [at, by, name] of list) {
    const k = keyOf(by, name); if (k.length < 3) continue;
    const t = tunes.get(k) || tunes.set(k, { names: new Map(), in: new Map() }).get(k), said = cased(by) + '\t' + cased(usual(name));
    t.names.set(said, (t.names.get(said) || 0) + 1); if (!t.in.has(n)) t.in.set(n, at);
  }
  // A title on its own goes in with the tune of that name, if there is only the one anybody plays.
  const titled = new Map(); for (const [k, t] of tunes) { const [by, name] = k.split('|'); if (by) { if (!titled.has(name)) titled.set(name, []); titled.get(name).push([k, t.in.size]); } }
  const now = new Map();
  for (const [k, t] of tunes) if (k[0] === '|') {
    const same = (titled.get(k.slice(1)) || []).sort((a, b) => b[1] - a[1]), all = same.reduce((a, x) => a + x[1], 0);
    if (!same.length || same[0][1] < 3 || same[0][1] < all * 0.8) continue;
    const to = tunes.get(same[0][0]); for (const [n, at] of t.in) if (!to.in.has(n)) to.in.set(n, at);
    tunes.delete(k); now.set(k, same[0][0]);
  }
  for (const t of tunes.values()) t.name = [...t.names].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0];

  const files = new Map(), put = (name, x) => files.set(name, JSON.stringify({ v: '', ...x }));
  // What was played in each set.
  const shelves = new Map();
  for (const [n, list] of lists) {
    const rows = [];
    for (const [at, by, name] of list) { const k = keyOf(by, name), t = tunes.get(now.get(k) || k); if (t) rows.push(`${at}\t${t.name}`); }
    if (!rows.length) continue;
    const no = Math.floor(n / SHELF); if (!shelves.has(no)) shelves.set(no, {});
    shelves.get(no)[n % SHELF] = rows.join('\n');
  }
  for (const [no, s] of shelves) put(String(no), { s });
  // Every tune under the first letters of each word in it, the ones played most first.
  const all = [...tunes.values()].sort((a, b) => b.in.size - a.in.size || (a.name < b.name ? -1 : 1));
  const drawers = new Map();
  for (const t of all) for (const d of new Set(telling(t.name).map(drawer))) { if (!drawers.has(d)) drawers.set(d, []); drawers.get(d).push(t); }
  for (const [d, some] of drawers) put('w-' + d, { t: some.map((t) => t.name).join('\n'), s: some.map((t) => [...t.in].slice(0, 2000).flat()) });
  // The most played, leaving out sets the app keeps hidden because they might not be from the event at all.
  const count = (t) => { let c = 0; for (const n of t.in.keys()) if (sets[n].confidence) c++; return c; };
  const top = all.slice(0, 400).filter((t) => t.name[0] !== '\t').map((t) => [t.name, count(t)]).filter((x) => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 200);
  put('top', { t: top.map((x) => x[0]).join('\n'), s: top.map((x) => x[1]) });

  const mark = crypto.createHash('sha1').update(v); for (const text of files.values()) mark.update(text);
  const about = { v: mark.digest('hex').slice(0, 12), sets: lists.length, tunes: tunes.size, drawers: [...drawers.keys()].sort().join('') };
  for (const [name, text] of files) files.set(name, text.replace('"v":""', `"v":"${about.v}"`));
  return { files, about, turned };
}
