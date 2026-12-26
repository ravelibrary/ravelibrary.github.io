#!/usr/bin/env node
// Checks a batch of saved links each run and marks the ones that have been taken down.
//   node scripts/check-links.mjs --count 400 --only mixcloud

import { readJson, writeJson, readRaw, writeRaw, sleep, log } from './lib/io.mjs';

const args = process.argv.slice(2);
const count = +(args[args.indexOf('--count') + 1] || 400);
const today = new Date().toISOString().slice(0, 10);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : '';
const UA = 'rave-library/1.0 (personal set index; ravelibrary.github.io)';

const probes = {
  mixcloud: (key) => `https://api.mixcloud.com${key}`,
  youtube: (key) => `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + key)}`,
  archive: (key) => `https://archive.org/metadata/${key.split('/')[0]}/metadata`,
};

let dead = 0, back = 0, checked = 0, stopped = false;
for (const [name, probe] of Object.entries(probes)) {
  if (only && name !== only) continue;
  const place = readJson(`data/state/checks-${name}.json`, { at: 0 }); // how far round the list we have got
  const raw = readRaw(name);
  const keys = Object.keys(raw).sort();
  if (!keys.length) continue;
  const start = (place.at || 0) % keys.length;
  const batch = Math.min(name === 'mixcloud' ? count : Math.ceil(count / 4), keys.length);
  let done = 0;
  for (; done < batch && !stopped; done++) {
    const key = keys[(start + done) % keys.length];
    let status = 0;
    try {
      const res = await fetch(probe(key), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
      status = res.status;
      if (name === 'archive' && res.ok) { const j = await res.json(); if (!j.result) status = 404; }
    } catch { status = 0; }
    checked++;
    if (status === 404 || (name === 'youtube' && (status === 401 || status === 400))) { if (!raw[key].dead) { raw[key].dead = today; dead++; } }
    else if (status === 200 && raw[key].dead) { delete raw[key].dead; back++; }
    else if (status === 429 || status === 403) { log(`${name} is rate limiting, stopping checks for now`); stopped = name === 'mixcloud'; break; }
    await sleep(300);
  }
  writeJson(`data/state/checks-${name}.json`, { at: (start + done) % keys.length });
  writeRaw(name, raw);
}
log(`Checked ${checked} links: ${dead} newly dead, ${back} back online.`);
