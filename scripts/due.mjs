#!/usr/bin/env node
// Says which searches are due. GitHub's own timer can take days to wake up on a new project, so the Mixcloud search, which is
// nearly always running, starts the others when their time comes. Once the timer works they are never late, and this has nothing to do.

import { readJson, writeJson } from './lib/io.mjs';

const EVERY = { manual: 4, archive: 22, odysee: 22, hearthis: 22, podcasts: 94, mixesdb: 70 }; // hours
const now = Date.now();
const reset = new Date(now); reset.setUTCHours(8, 5, 0, 0); // YouTube's daily allowance comes back at 08:00 UTC
if (reset > now) reset.setUTCDate(reset.getUTCDate() - 1);

const clock = readJson('data/state/clock.json', {}), due = [], was = JSON.stringify(clock);
for (const lane of ['youtube', ...Object.keys(EVERY)]) {
  const last = Math.max(Date.parse(readJson(`data/state/${lane}.json`, {}).runs?.[0]?.started || '') || 0, clock[lane] || 0);
  if (!last) { clock[lane] = now; continue; } // never seen, so start counting from here
  if (lane === 'youtube' ? last < reset : now - last > EVERY[lane] * 36e5) { due.push(lane); clock[lane] = now; }
}
if (JSON.stringify(clock) !== was) writeJson('data/state/clock.json', clock);
console.log(due.join(','));
