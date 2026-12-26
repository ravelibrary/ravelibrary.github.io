#!/usr/bin/env node
// Reads the Discogs release list, which Discogs gives away each month as public domain (CC0), and keeps two things:
//
//   data/raw/discogs.json   YouTube recordings that people have attached to a release, where they are live rave sets
//   data/packs.json         the tape packs of the events in the library and who is on each tape, to see what is missing
//
// Releases arrive one to a line from discogs-sift.pl. See scripts/discogs.sh.

import readline from 'node:readline';
import { readJson, writeJson, readRaw, writeRaw, sleep, log } from './lib/io.mjs';
import { makeParser, parseDate } from './lib/parse.mjs';

const artists = readJson('data/artists.json');
const parser = makeParser(readJson('data/events.json'), artists, []);
const people = [...artists.djs, ...artists.mcs].filter((n) => n.length > 3).map((n) => n.toLowerCase());
const today = new Date().toISOString().slice(0, 10);

const RAVE = /<style>(?:[^<]*(?:Hardcore|Breakbeat|Jungle|Drum n Bass|Gabber|Acid|Makina|Techno|House|Trance|Breaks|Hardstyle|Garage|Bassline|Rave|Hands Up|Donk)[^<]*)<\/style>/i;
const dec = (s) => (s || '').replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const plain = (n) => dec(n).replace(/\s*\(\d+\)$/, ''); // "Helter Skelter (2)" is Discogs keeping two labels of the same name apart
const between = (x, a, b) => { const i = x.indexOf(a); if (i < 0) return ''; const j = x.indexOf(b, i); return j < 0 ? '' : x.slice(i + a.length, j); };

export function readRelease(x) {
  const top = x.slice(0, x.indexOf('<labels>') > 0 ? x.indexOf('<labels>') : 4000);
  const names = (part) => [...part.matchAll(/<artist><id>\d*<\/id><name>([^<]*)<\/name>(?:<anv>([^<]*)<\/anv>)?/g)].map((m) => plain(m[1])).filter((n) => !/^(?:various|unknown artist|no artist)$/i.test(n));
  const tracks = [];
  for (const m of between(x, '<tracklist>', '</tracklist>').matchAll(/<track>(.*?)<\/track>/g)) {
    const t = m[1];
    tracks.push([dec(between(t, '<position>', '</position>')), dec(between(t, '<title>', '</title>')), [...new Set([...names(between(t, '<artists>', '</artists>')), ...names(between(t, '<extraartists>', '</extraartists>'))])].join(', ')]);
  }
  return {
    id: +(/<release id="(\d+)"/.exec(x) || [])[1] || 0,
    title: dec((/<title>([^<]*)<\/title>\s*$/.exec(top) || /<\/artists><title>([^<]*)<\/title>/.exec(x) || [])[1]),
    artists: names(between(x, '<artists>', '</artists>')),
    labels: [...new Set([...x.matchAll(/<label name="([^"]*)"/g)].map((m) => plain(m[1])))],
    cat: dec((/<label name="[^"]*" catno="([^"]*)"/.exec(x) || [])[1]),
    tape: x.includes('<format name="Cassette"'), rave: RAVE.test(x),
    sides: +((/<format name="Cassette" qty="(\d+)"/.exec(x) || [])[1] || 0),
    country: dec(between(x, '<country>', '</country>')), out: between(x, '<released>', '</released>'),
    notes: dec(between(x, '<notes>', '</notes>')).slice(0, 600), tracks,
    videos: [...x.matchAll(/<video src="[^"]*?(?:v=|youtu\.be\/)([\w-]{11})[^"]*" duration="(\d+)"[^>]*>\s*<title>([^<]*)<\/title>/g)].map((m) => ({ id: m[1], l: +m[2], n: dec(m[3]) })).filter((v) => v.l >= 600),
  };
}

// Which of our events put a release out: named by the label or the title. An everyday word such as "Quest" has to be the
// whole of the label's name, or open the title.
export function eventsOf(r) {
  const found = [];
  for (const e of parser.events) {
    const texts = [...r.labels, r.title, ...r.artists];
    if (e.nots.some((n) => texts.some((t) => n.test(t)))) continue;
    const hit = texts.some((t) => e.res.some((re) => { re.lastIndex = 0; const m = re.exec(t); re.lastIndex = 0; return m && (!e.ambiguous || (m.index === 0 && (m[0].length >= t.length - 1 || t === r.title))); }));
    if (hit) found.push(e.id);
  }
  return found;
}

async function main() {
  const videos = readRaw('discogs');
  const packs = [];
  const strangers = new Map(); // labels putting out rave tapes that we have no event for
  let read = 0, linked = 0;
  for await (const line of readline.createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    if (!line.includes('<release ')) continue;
    read++;
    const x = line.slice(line.indexOf('<release '));
    const r = readRelease(x);
    const events = r.tape && r.rave ? eventsOf(r) : [];
    const live = events.length > 0;
    if (live) packs.push({ id: r.id, e: events, t: r.title, l: r.labels[0] || '', c: r.cat, y: r.out, q: r.sides, a: r.artists.slice(0, 6), n: r.notes, tr: r.tracks.slice(0, 80), v: r.videos.map((v) => v.id) });
    else if (r.tape && r.rave) for (const l of r.labels.slice(0, 1)) { const s = strangers.get(l) || { n: 0, v: 0, eg: [] }; s.n++; s.v += r.videos.length ? 1 : 0; if (s.eg.length < 4) s.eg.push(`${r.artists.slice(0, 2).join(' & ')}${r.artists.length ? ' - ' : ''}${r.title} (${r.out})`); strangers.set(l, s); }
    for (const v of r.videos) {
      const p = parser.parse({ title: v.n, uploader: '', tags: [] });
      const own = p && p.confidence >= 1;
      // A long recording attached to an event's tape pack is one of its tapes, whatever the video is called.
      if (!own && !live) continue;
      const low = v.n.toLowerCase();
      if (!own && !people.some((n) => low.includes(n)) && !/\b(?:dj|mc|side|tape|live|rave)\b/i.test(v.n)) continue;
      linked++;
      const old = videos[v.id];
      if (old && (old.ev || !live)) continue;
      const when = parseDate(r.title).year ? parseDate(r.title) : parseDate(r.notes);
      videos[v.id] = { ...(old || { f: today }), n: old?.n || v.n, l: v.l, r: r.id, ...(live ? { ev: events, rt: r.title, ...(when.date ? { d: when.date } : {}), y: when.year || +r.out.slice(0, 4) || 0 } : {}) };
    }
    if (read % 100000 === 0) log(`  ${read} looked at: ${packs.length} tape packs, ${Object.keys(videos).length} recordings`);
  }
  log(`${read} releases looked at: ${packs.length} tape packs from our events, ${linked} live recordings linked, ${Object.keys(videos).length} different ones`);
  packs.sort((a, b) => a.e[0].localeCompare(b.e[0]) || String(a.y).localeCompare(String(b.y)) || a.id - b.id);
  writeJson('data/packs.json', packs);
  writeJson('data/raw/discogs-labels.json', Object.fromEntries([...strangers].filter(([, s]) => s.n >= 3 || s.v).sort((a, b) => b[1].n - a[1].n).slice(0, 1500)));
  writeRaw('discogs', videos);

  // Old links die. YouTube's own lookup says which are still up, and gives the title and channel as they are now.
  const have = readRaw('youtube');
  const list = Object.keys(videos).filter((id) => !have[id] && videos[id].u === undefined && !videos[id].dead);
  log(`Checking ${list.length} that we don't have yet`);
  let i = 0, alive = 0, gone = 0, refused = 0;
  await Promise.all([1, 2, 3].map(async () => {
    while (i < list.length && refused < 5) {
      const id = list[i++];
      try {
        const res = await fetch(`https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D${id}`, { signal: AbortSignal.timeout(20000) });
        if (res.ok) { const o = await res.json(); Object.assign(videos[id], { n: o.title || videos[id].n, u: o.author_name || '', uu: (o.author_url || '').replace(/^https?:\/\/(?:www\.)?youtube\.com\//, '') }); alive++; refused = 0; }
        else if ([400, 401, 403, 404].includes(res.status)) { videos[id].dead = today; gone++; refused = 0; } // taken down, private, or not allowed in other sites' players
        else { refused++; i--; await sleep(20000 * refused); }
      } catch { refused++; await sleep(5000); }
      await sleep(350);
      if ((alive + gone) % 500 === 0) { writeRaw('discogs', videos); log(`  ${alive} up, ${gone} gone`); }
    }
  }));
  writeRaw('discogs', videos);
  log(`Done: ${alive} still up, ${gone} gone.`);
}
if (process.argv[1]?.endsWith('discogs.mjs')) main();
