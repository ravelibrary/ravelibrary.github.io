// MixesDB (mixesdb.com) is a community database of DJ sets, and its pages say where each set can be heard.
// Only its ordinary pages are read, at less than half the pace its robots.txt allows and a couple of hundred at a
// time, and only the title of a set and the address of its player are taken. If it says no, we leave it alone for days. The app links back to the page, which often has the tracklist.

import crypto from 'node:crypto';
import { linkInfo } from './links.mjs';

const SITE = 'https://www.mixesdb.com';
const GAP = 9500;
const MOST = 220; // pages in one run
const plain = (s) => s.replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const short = (path) => crypto.createHash('sha1').update(path).digest('base64url').slice(0, 9);

// The players on one set's page.
export function playersOn(html) {
  const found = new Set();
  for (const m of html.matchAll(/data-playerurl="([^"]+)"/g)) {
    const info = linkInfo(plain(m[1]));
    if (info) found.add(info.platform + ':' + info.key);
  }
  return [...found];
}

// The sets with a player on one page of a list, and where the next page starts.
export function setsOn(html) {
  const sets = [];
  for (const [tag] of html.matchAll(/<a\s[^>]*\bplayerLink\b[^>]*>/g)) {
    const path = /href="(\/w\/[12]\d{3}[^"]*)"/.exec(tag)?.[1];
    const title = /title="([^"]+)"/.exec(tag)?.[1];
    if (path && title) sets.push([plain(path), plain(title)]);
  }
  const next = /href="[^"]*?[?;&]pagefrom=([^"#&]+)[^"]*"[^>]*>\s*next\s+\d+/i.exec(html);
  return { sets, next: next ? next[1] : '' };
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const COUNTRY = /^(?:uk|england|scotland|wales|northern ireland|united kingdom)$/i;
const TOWN = /^(?:london|leeds|manchester|liverpool|birmingham|sheffield|newcastle|sunderland|coventry|bristol|nottingham|derby|leicester|glasgow|edinburgh|cardiff|milton keynes|northampton|stoke(?:-on-trent| on trent)?|hull|york|bradford|doncaster|rotherham|barnsley|wakefield|morley|cambridge|oxford|brighton|southampton|portsmouth|exeter|plymouth|norwich|ipswich|luton|coalville|shepton mallet|blackpool|bournemouth|hastings|belfast|portrush|dublin|carlisle|stockton|middlesbrough|ayr|aberdeen|dundee)$/i;
const EDITION = /\b(?:birthday|anniversary|new year|years?|special|part|party|festival|reunion|weekender|tour|launch|closing|opening|ball|carnival|xmas|christmas|easter|halloween|summer|winter|spring|nye|vol(?:ume)?)\b|\d/i;

// "2001-03-03 - Andy C @ Helter Skelter, The Boys Are Back In Town, Sanctuary Music Arena, Milton Keynes"
// becomes 'Andy C @ Helter Skelter "The Boys Are Back In Town" 2001-03-03', with the venue and the town kept apart.
export function layOut(title) {
  const m = /^([12]\d{3})(?:-([\dX]{2}))?(?:-([\dX]{2}))? - (.+)$/i.exec(title);
  if (!m) return { title, venue: '', city: '' };
  const month = /^\d\d$/.test(m[2] || '') && +m[2] >= 1 && +m[2] <= 12 ? m[2] : '';
  const date = month && /^\d\d$/.test(m[3] || '') && +m[3] ? m[1] + '-' + month + '-' + m[3] : month ? MON[month - 1] + ' ' + m[1] : m[1];
  const at = m[4].indexOf(' @ ');
  if (at === -1) return { title: m[4] + ' ' + date, venue: '', city: '' };
  const who = m[4].slice(0, at);
  const rest = m[4].slice(at + 3).split(/,\s+/);
  let event = rest.shift(), edition = '', venue = '', city = '';
  const dash = /^(.+?) - (.+)$/.exec(event);
  if (dash) { event = dash[1]; edition = dash[2]; }
  if (rest.length && COUNTRY.test(rest[rest.length - 1])) rest.pop();
  if (rest.length > 1 || (rest.length && TOWN.test(rest[0]))) city = rest.pop();
  if (rest.length) venue = rest.pop();
  if (venue && !rest.length && !edition && EDITION.test(venue) && !/\b(?:arena|centre|center|club|hall|rooms?|warehouse|showground|aerodrome|studios?|theatre|ballroom)\b/i.test(venue)) { edition = venue; venue = ''; }
  if (rest.length) edition = edition ? edition + ': ' + rest.join(', ') : rest.join(', ');
  edition = edition.replace(/["'\u2018\u2019\u201C\u201D]/g, '').trim();
  if (edition.length > 38) edition = edition.replace(/\s*[(:].*$/, '').slice(0, 38).trim();
  return { title: who + ' @ ' + event + (edition ? ' "' + edition + '"' : '') + ' ' + date, venue: venue.replace(/\s*\([^)]*\)\s*$/, '').slice(0, 60), city: city.replace(/\s*\([^)]*\)\s*$/, '').slice(0, 40) };
}

// wanted(title) and held(title) say whether a set is one of ours and whether we already have it.
export async function readMixesdb({ get, wanted, held, notes, save, raw, events, today, daysAgo, sleep, log }) {
  notes.lists ??= {}; notes.at ??= {}; notes.todo ??= {}; notes.done ??= {};
  if (notes.restUntil > today) { log('MixesDB: resting until ' + notes.restUntil); return 0; }
  let last = 0, added = 0, opened = 0, asked = 0;
  class Enough extends Error {}
  const page = async (path) => {
    if (++asked > MOST) throw new Enough('enough for one run');
    await sleep(Math.max(0, GAP - (Date.now() - last)));
    try { return (await get(SITE + path, { text: true, tries: 1 })) || ''; } catch (err) {
      if (/keeps answering/.test(err.message)) { notes.refused = (notes.refused || 0) + 1; notes.restUntil = daysAgo(-3 * notes.refused); }
      throw err;
    } finally { last = Date.now(); }
  };
  const open = async () => {
    for (const [path, title] of Object.entries(notes.todo)) {
      for (const key of playersOn(await page(path))) {
        if (!raw[key]) added++;
        raw[key] = { n: title, pg: path.slice(3), f: raw[key]?.f || today };
      }
      notes.done[short(path)] = 1; delete notes.todo[path];
      if (++opened % 40 === 0) save();
    }
  };
  const list = async (name, most) => {
    if (notes.lists[name] > daysAgo(45)) return;
    let seen = 0, take = 0;
    for (let i = 0; i < most; i++) {
      const from = notes.at[name] || '';
      const { sets, next } = setsOn(await page('/w/Category:' + encodeURIComponent(name.replace(/ /g, '_')) + (from ? '?pagefrom=' + from : '')));
      for (const [path, title] of sets) {
        seen++;
        if (notes.done[short(path)] || !wanted(title)) continue;
        if (held(title)) raw['page:' + path.slice(3)] = { n: title }; else { notes.todo[path] = title; take++; }
      }
      if (!next || next === from) break;
      notes.at[name] = next;
    }
    delete notes.at[name];
    notes.lists[name] = today; save();
    if (seen) log('  ' + name + ': ' + seen + ' with a player, ' + take + ' we do not have');
  };
  try {
    log('MixesDB: reading ' + Object.keys(notes.todo).length + ' set(s) left from last time');
    await open();
    log('MixesDB: lists for each event');
    for (const e of events) { await list(e, 12); await open(); }
    log('MixesDB: lists for each year');
    for (let y = 1987; y <= 2008; y++) { await list(String(y), 140); await open(); }
    notes.refused = 0;
  } catch (err) { if (!(err instanceof Enough)) throw err; notes.refused = 0; } finally { save(); log('MixesDB: ' + opened + ' pages read, ' + added + ' new recordings'); }
  return added;
}
