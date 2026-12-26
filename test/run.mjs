import fs from 'node:fs';
import { makeParser } from '../scripts/lib/parse.mjs';
const ev = JSON.parse(fs.readFileSync('data/events.json')), ar = JSON.parse(fs.readFileSync('data/artists.json')), src = JSON.parse(fs.readFileSync('data/sources.json'));
const p = makeParser(ev, ar, src.mixcloud.uploaders);
for (const [title, uploader] of JSON.parse(fs.readFileSync('test/titles.json'))) {
  const r = p.parse({ title, uploader, tags: [] });
  console.log(title.slice(0, 70));
  console.log('   ', r ? `${r.events.join('+')} | ${r.date || r.year || '-'} | DJ: ${r.djs.join(', ') || '-'} | MC: ${r.mcs.join(', ') || '-'} | ed: ${r.edition || '-'} | v: ${r.venue || '-'} | ${r.arena || ''} ${r.part || ''} | c${r.confidence}` : 'NO MATCH');
}
