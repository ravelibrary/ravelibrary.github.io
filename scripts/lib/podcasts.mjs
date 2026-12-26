// Plenty of DJs and tape collectors put their sets out as podcasts, which are made to be played in any app. The Podcast Index
// (podcastindex.org) is an open list of every podcast there is, free for anybody to use. Once a month the likely ones are picked
// out of it, and each of those is then read from its own feed, the same way a podcast app does it.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const INDEX = process.env.PODCAST_INDEX || 'https://public.podcastindex.org/podcastindex_feeds.db.tgz';
export const siteOf = (url) => { try { const h = new URL(url).hostname.split('.'); return h.slice(/^(?:co|com|org|net|ac)$/.test(h.at(-2)) && h.length > 2 ? -3 : -2).join('.'); } catch { return ''; } };

// Without the word "podcast", which would make the finder take it for a talk show.
export const notShow = (name) => name.replace(/\b(?:the )?(?:official )?podcasts?\b/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s:|-]+|[\s:|-]+$/g, '') || name;

// ---------- Telling a set from a show ----------

// "Sasha @ The Palais", "Recorded live at Naughty But Nice". Not the @ of "@djsomebody" or "a tod@s".
const AT = /(?<!^\W*)(?:(?<=^|[^\w@])@ ?(?=["'(]?\w)|(?<=\w)@ (?=\w)|(?<=[a-z0-9)])@(?=[A-Z]))|^@ (?=\w)/;
const LIVE = /\b(?:live|recorded) ?(?:at|@|from|in)(?!\w)|\brecorded live\b|\blive ?@/i;
const SHOW = /\b(?:podcasts?|episod\w*|folge|ep\.? ?\d+|shows?|radio|\w*fm|kiis|guest ?mix|studio|promo|mix ?tape|mixed by|\w*cast|in session|sessions? \d{2,3}(?!\d)|sesi[oó]n|selection|weekly|year ?mix|compilation|album|(?<!dj )demo|megamix|interviews?|entrevistas?|temporada|line-?up|slow jam|twitch|live ?streams?|new (?:tracks|music)|bangers|top \w+ songs|warm ?up|tribute|unofficial|unboxing|discussion)\b|#\s?\d{2,}/i;
// "01. Orkidea - Revolution", "1st Song", three or more names between slashes: what was played, not who played.
const TRACKS = /(?:^| - )(?:0?1[.)] ?(?=\p{L})|1 (?=\p{Lu}[\p{L}&. ]+ - ))|\b(?:1st (?:song|track)|track ?list:|hiring|explicit|mash-?ups?)|\/\/.*\/\/.*\/\/|\((?:original|extended|dub|club) mix\)/iu;
const NUMBERED = /^\W*(?!(?:19|20)\d\d\b)\d{2,4}\s*[-:|](?! ?\d)|^\d{1,2}:\d\d\b/; // "932 - Stargazing", "13:10 - ..."
const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// People talking about raves, and bands who share a name with one of ours.
const TALKERS = /^(?:hardstyle gekkenhuis|berlin sounds inside|everything flows glasgow|take u back|plafonddienst|hard house history|1000 tage techno|als muren konden|amelie lens vs|axe lords|pantheon\b.*music lover|church jams now|b\.l\. metal|disciples of hardstyle|rdy vip|usmangee universe|eclipse metalico|follow your dream|party zone revisited|flashback$|fusion podcast show|dj jahrone|electronic germany)/i;

// Whether a title reads like a set recorded out somewhere, and not an episode of a show, a list of tunes or a mix made at home.
// r is what the title was read as, and known holds the DJs and MCs on our list, in small letters.
export function wasOut(text, show, r, known) {
  const title = text.replace(/_/g, ' '), people = [...r.djs, ...r.mcs], who = people.some((n) => known.has(n.toLowerCase())), event = r.events[0] !== 'other';
  if (TRACKS.test(title) || TALKERS.test(show.trim())) return false;
  if (AT.test(title) || LIVE.test(title)) return who || Boolean(r.year && (event || r.year <= 2012));
  if (SHOW.test(title) || SHOW.test(notShow(show)) || NUMBERED.test(title)) return false;
  // The podcast's own name in the title means an episode, unless the podcast is named after the DJ or the club.
  const name = fold(notShow(show).split(/\b(?:by|with|presents?|pres|aka)\b|[|:]/i)[0]);
  if (name.length > 4 && fold(title).includes(name) && !people.some((n) => name.endsWith(fold(n))) && !(event && name.split(' ').length < 3)) return false;
  return who || Boolean(r.djs.length && ((event && r.year && r.year <= 2012) || (r.date?.length === 10 && r.year <= 2005)));
}

// ---------- Choosing them ----------

const RAVE = /\b(?:rav(?:e|es|er|ers|ing)|old ?-?sk(?:oo|00|u)l|gabb?ers?|makina|donk|hard ?-?(?:house|dance|trance|tek|core techno)|hardstyle|(?:happy|uk|breakbeat) ?hardcore|jungle|junglists?|drum ?(?:and|&|n|'n'?|\+) ?bass|d ?& ?b|d'?n'?b|speed ?garage|uk ?garage|ukg|bassline|acid ?(?:house|techno|trance)|tape ?packs?|(?:warehouse|squat|free) part(?:y|ies)|tekno)\b/i;
const CLUB = /\b(?:hardcore|breakbeats?|breaks|techno|trance|psy-?trance|clubbing|club classics|house (?:music|classics)|deep house|tech house|progressive|dj ?-?sets?|live sets?|dj mix(?:es)?|mixtapes?|ibiza|turntables|vinyl)\b/i;
const MIXES = /\b(?:djs?|mix(?:es|ed|tapes?)?|vinyl|sets?|records)\b/i;
const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// "The Official DJ Slipmatt Podcast" is Slipmatt's.
const bare = (s) => plain(s).replace(/\b(?:djs?|mcs?|official|podcasts?|presents?|the|shows?|radio|mix(?:es|tapes?)?|sessions?|live|sets?|music|feed|by)\b|['’]s\b/g, ' ').replace(/[^a-z0-9]+/g, '');

// Everybody on SoundCloud has a feed of their own, and it lists the recordings they have ticked to be played in other apps. Few of
// them call it a podcast or say what is in it, so theirs also count when we already hold a set they have shared, or when the newest
// recording is named like a set or is as long as one.
export const spelt = (name) => plain(name).replace(/[^a-z0-9]+/g, '');
const fileName = (url) => { try { return decodeURIComponent(new URL(url).pathname.split('/').pop()).replace(/\.\w{2,4}$/, '').replace(/^\d{5,}-/, '').replace(/[-_+.]+/g, ' ').trim(); } catch { return ''; } };

// How likely a podcast is to hold what we are after: 0 not at all, 4 very. isNight() says whether some words name one of our
// events, isSet() whether a title reads like a set, and owners holds the accounts we have sets from.
export function rater(names, isNight, { isSet = () => false, owners = new Set() } = {}) {
  const known = new Set(names.map(bare).filter((n) => n.length >= 5));
  const byName = (row) => {
    const name = `${row.title || ''} | ${row.itunesAuthor || ''}`, about = `${name} | ${row.itunesOwnerName || ''} | ${String(row.description || '').slice(0, 1500)}`;
    const kinds = String(row.kinds || '').trim(), music = /music/i.test(kinds);
    if (RAVE.test(name) && (music || MIXES.test(about))) return 4;
    const who = [row.title, row.itunesAuthor, row.itunesOwnerName].some((n) => known.has(bare(n)));
    if (music && (who || RAVE.test(about))) return 3;
    if (music && (CLUB.test(about) || isNight(name))) return 2;
    return (music || (!kinds && who)) && MIXES.test(about) ? 1 : 0; // "My mixes", or not filed under anything
  };
  const byOwner = (row) => {
    const at = /\b(?:soundcloud\.com|hearthis\.at|mixcloud\.com|podomatic\.com\/podcasts)\/([^/?#\s]+)/i.exec(row.link || '')?.[1] || '';
    if (spelt(at).length >= 4 && owners.has(spelt(at))) return 3;
    const kinds = String(row.kinds || '').trim();
    if (kinds && !/music/i.test(kinds)) return 0;
    if (row.newestEnclosureUrl && isSet(fileName(row.newestEnclosureUrl))) return 2;
    return siteOf(row.url) === 'soundcloud.com' && row.newestEnclosureDuration >= 2700 ? 1 : 0;
  };
  return Object.assign((row) => byName(row) || byOwner(row), { byName });
}

// The list itself: about 2 GB to fetch and 5 GB unpacked, read once from end to end and thrown away.
export async function likelyFeeds({ rate, since = 0, skip = () => false, ua, log }) {
  const file = path.join(os.tmpdir(), 'podcasts.db');
  log('Podcasts: fetching the open list of every podcast');
  const got = spawnSync('bash', ['-o', 'pipefail', '-c', 'curl -sSfL --retry 4 --retry-delay 20 -A "$UA" "$INDEX" | tar -xzO > "$FILE"'], { env: { ...process.env, UA: ua, INDEX, FILE: file }, stdio: ['ignore', 'inherit', 'inherit'], timeout: 45 * 60000 });
  if (got.status !== 0) { fs.rmSync(file, { force: true }); throw new Error('the list of podcasts could not be fetched'); }
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(file, { readOnly: true });
  const cols = db.prepare('PRAGMA table_info(podcasts)').all().map((c) => c.name);
  const kinds = cols.filter((c) => /^category\d+$/i.test(c));
  const want = ['id', 'url', 'title', 'link', 'itunesAuthor', 'itunesOwnerName', 'description', 'newestItemPubdate', 'newestEnclosureUrl', 'newestEnclosureDuration', 'episodeCount'].filter((c) => cols.includes(c));
  const all = `SELECT ${want.join(', ')}${kinds.length ? `, ${kinds.map((k) => `coalesce(${k}, '')`).join(" || ' ' || ")} AS kinds` : ''} FROM podcasts${cols.includes('dead') ? ' WHERE dead = 0' : ''}`;
  const out = []; let seen = 0;
  for (const r of db.prepare(all).iterate()) {
    seen++;
    if (!/^https?:/i.test(r.url || '') || r.episodeCount === 0 || (since && r.newestItemPubdate && r.newestItemPubdate < since)) continue;
    const n = rate(r); if (n && !skip(r)) out.push([n, r.id, r.url, String(r.title || '').replace(/\s+/g, ' ').trim().slice(0, 80)]);
  }
  db.close(); fs.rmSync(file, { force: true });
  log(`Podcasts: ${seen} on the list${cols.includes('description') ? '' : ' (without descriptions)'}, ${out.length} worth reading: ${[4, 3, 2, 1].map((k) => out.filter((x) => x[0] === k).length).join(' + ')}, of them ${out.filter((x) => siteOf(x[2]) === 'soundcloud.com').length} on SoundCloud`);
  return out.sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([, id, url, title]) => [id, url, title]);
}

// ---------- Reading one ----------

const MARKS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', hellip: '…', eacute: 'é', egrave: 'è', uuml: 'ü', ouml: 'ö', auml: 'ä', ntilde: 'ñ', ccedil: 'ç' };
const letter = (n) => { try { return String.fromCodePoint(n); } catch { return ' '; } };
const decode = (s) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (m, d, h, w) => (d ? letter(+d) : h ? letter(parseInt(h, 16)) : MARKS[w.toLowerCase()] ?? m));
const words = (s) => decode(decode(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[^\S\n]+/g, ' ').trim();
const inside = (x, tag) => { const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(x); return m ? words(m[1]) : ''; };
const attr = (x, name) => { const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(x); return m ? decode(m[1] ?? m[2]).trim() : ''; };
const seconds = (t) => { const p = t.trim().split(':').map(Number); const n = p.some(Number.isNaN) ? 0 : p.reduce((a, b) => a * 60 + b, 0); return n > 0 && n < 864e2 ? Math.round(n) : 0; };

export function readFeed(xml) {
  const top = xml.search(/<item[\s>]/i), items = [];
  if (top < 0) return { name: inside(xml, 'title'), items };
  for (const [x] of xml.slice(top).matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const file = [...x.matchAll(/<(?:enclosure|media:content)\b[^>]*>/gi)].map((m) => [attr(m[0], 'url'), attr(m[0], 'type')]).find(([url, type]) => /^https?:/i.test(url) && (/^audio\/(?!x-ms|ogg)/i.test(type) || (!/^video/i.test(type) && /\.(?:mp3|m4a|aac)(?:$|\?)/i.test(url))));
    if (!file) continue;
    const at = Date.parse(inside(x, 'pubDate')), page = inside(x, 'link');
    items.push({
      title: (inside(x, 'title') || inside(x, 'itunes:title')).replace(/\s+/g, ' '), note: (inside(x, 'itunes:subtitle') || inside(x, 'description') || inside(x, 'itunes:summary')).split('\n').map((l) => l.trim()).find(Boolean) || '',
      about: ['content:encoded', 'description', 'itunes:summary'].map((tag) => inside(x, tag)).sort((a, b) => b.length - a.length)[0],
      url: file[0].replace(/\s/g, '%20'), length: seconds(inside(x, 'itunes:duration')), day: at > 0 ? new Date(at).toISOString().slice(0, 10) : '', page: /^https?:/i.test(page) ? page : '', mark: inside(x, 'guid') || file[0],
    });
  }
  return { name: inside(xml.slice(0, top), 'title').replace(/\s+/g, ' '), items };
}

export async function fetchFeed(url, ua) {
  const res = await fetch(url, { headers: { 'User-Agent': ua, Accept: 'application/rss+xml, application/xml, text/xml, */*' }, signal: AbortSignal.timeout(45000) });
  if (!res.ok) { await res.body?.cancel(); return { status: res.status }; }
  const got = []; let size = 0;
  for await (const part of res.body) { got.push(part); size += part.length; if (size > 25e6) break; } // a feed that never ends
  const bytes = Buffer.concat(got), said = /charset=["']?([\w-]+)/i.exec(res.headers.get('content-type') || '')?.[1] || /^[^>]{0,200}encoding=["']([\w-]+)/i.exec(bytes.subarray(0, 200).toString('latin1'))?.[1] || 'utf-8';
  let text; try { text = new TextDecoder(said).decode(bytes); } catch { text = bytes.toString('utf8'); }
  return { status: res.status, text };
}

// Whether a phone could play a recording from its own address: it has to be there, over a safe connection, and an iPhone has to be
// able to ask for it a piece at a time. Only the first few bytes are asked for.
export async function plays(url, ua) {
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), 25000);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': ua, Range: 'bytes=0-1', Referer: 'https://ravelibrary.github.io/' }, signal: stop.signal });
    const kind = res.headers.get('content-type') || '';
    const ok = res.status === 206 && /^https:/.test(res.url) && (!/^(?:text|image|video)\//i.test(kind) || /\.m4a(?:$|\?)/i.test(url));
    return { ok, status: res.status, size: +(/\/(\d+)$/.exec(res.headers.get('content-range') || '')?.[1] || 0) };
  } catch (err) { return { ok: false, status: 0, why: err.message }; } finally { clearTimeout(late); stop.abort(); }
}
