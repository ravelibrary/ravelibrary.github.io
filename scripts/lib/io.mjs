import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (p) => path.join(ROOT, p);

export function readJson(p, fallback) {
  try { return JSON.parse(fs.readFileSync(at(p), 'utf8')); } catch (err) {
    if (fallback !== undefined) return fallback;
    throw err;
  }
}

export function writeJson(p, value, pretty = true) {
  fs.mkdirSync(path.dirname(at(p)), { recursive: true });
  fs.writeFileSync(at(p), (pretty ? JSON.stringify(value, null, 1) : JSON.stringify(value)) + '\n');
}

// Raw listings are kept one upload per line so changes show up clearly in the repo history.
// A long listing is spread over several files in a folder of its own, because GitHub refuses files over 100 MB.
const SPLIT_AT = 60000, PARTS = 12;
const partOf = (k) => { let h = 7; for (const c of k.toLowerCase().split('/').slice(0, 2).join('/')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % PARTS; };
const lines = (obj, keys) => `{\n${keys.map((k) => `${JSON.stringify(k)}:${JSON.stringify(obj[k])}`).join(',\n')}\n}\n`;
export function readRaw(name) {
  const dir = at(`data/raw/${name}`);
  if (!fs.existsSync(dir)) return readJson(`data/raw/${name}.json`, {});
  const all = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) Object.assign(all, readJson(`data/raw/${name}/${f}`));
  return all;
}
export function writeRaw(name, obj) {
  const keys = Object.keys(obj).sort();
  const dir = at(`data/raw/${name}`);
  fs.mkdirSync(at('data/raw'), { recursive: true });
  if (keys.length < SPLIT_AT && !fs.existsSync(dir)) { fs.writeFileSync(at(`data/raw/${name}.json`), lines(obj, keys)); return; }
  const parts = Array.from({ length: PARTS }, () => []);
  for (const k of keys) parts[partOf(k)].push(k);
  fs.mkdirSync(dir, { recursive: true });
  parts.forEach((list, i) => fs.writeFileSync(path.join(dir, String(i).padStart(2, '0') + '.json'), lines(obj, list)));
  fs.rmSync(at(`data/raw/${name}.json`), { force: true });
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const log = (...a) => console.log(...a);
