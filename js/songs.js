// What was played in a set, and which sets a tune was played in. The lists are kept in small files (scripts/lib/songs.mjs makes them),
// so a phone fetches only the few it needs.

import { lib, setAtPlace } from './data.js';
import { SHELF } from './tapes.js';
import { drawer, foldTune, spread, telling } from './words.js';

const files = new Map();
// The lists belong to one version of the library, as sets are known by their place in it, so an older or newer file is no use.
function file(name) {
  const v = lib.songs?.v; if (!v || lib.songs.of !== lib.from?.v) return Promise.resolve(null);
  const url = `data/t/${name}.json?v=${v}`;
  if (!files.has(url)) files.set(url, fetch(url, { priority: 'high' }).then((r) => (r.ok ? r.json() : null)).then((d) => (d?.v === v ? d : null)).catch(() => { files.delete(url); return null; }));
  return files.get(url);
}
export const haveSongs = () => Boolean(lib.songs?.sets && lib.songs.of === lib.from?.v);

const named = (line) => { const [by, name] = line.split('\t'); return { by, name }; };
const drawerOf = (words) => { const { drawers } = lib.songs, two = (w) => { for (let i = 0; i < drawers.length; i += 2) if (drawers.startsWith(drawer(w), i)) return true; return false; }; return words.filter(two).sort((a, b) => b.length - a.length)[0]; };

// Every tune with all of these words in it, the ones played most first. Each comes with the places in the list of the sets it is in,
// and how far in, as pairs.
export async function findSongs(q) {
  const words = foldTune(q).split(' ').filter(Boolean), key = haveSongs() && drawerOf(telling(q));
  const d = key ? await file('w-' + drawer(key)) : null; if (!d) return [];
  d.names ??= d.t.split('\n'); d.plain ??= d.names.map((x) => spread(x.replace('\t', ' ')));
  const out = [];
  d.plain.forEach((x, i) => { if (words.every((w) => x.includes(' ' + w))) out.push({ ...named(d.names[i]), at: d.s[i], sets: d.s[i].length / 2 }); });
  return out;
}
// One tune, by its exact name: [set, seconds or -1] for each set it is in.
export async function songSets(by, name) {
  const hit = (await findSongs(`${by} ${name}`)).find((x) => x.by === by && x.name === name) || (await findSongs(name)).find((x) => x.by === by && x.name === name);
  if (!hit) return [];
  const out = []; for (let i = 0; i < hit.at.length; i += 2) { const s = setAtPlace(hit.at[i]); if (s) out.push([s, hit.at[i + 1]]); }
  return out;
}
// What was played in this set, in order.
export async function tracksOf(set) {
  if (!haveSongs() || set.from !== lib.from) return [];
  const d = await file(String(Math.floor(set.n / SHELF))), text = d?.s[set.n % SHELF];
  return text ? text.split('\n').map((l) => { const [at, by, name] = l.split('\t'); return { at: +at, by, name }; }) : [];
}
export async function topSongs() {
  const d = haveSongs() ? await file('top') : null;
  return d ? d.t.split('\n').map((l, i) => ({ ...named(l), sets: d.s[i] })) : [];
}
