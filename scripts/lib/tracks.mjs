// Track lists. Plenty of uploaders type out what was played underneath their set. This picks the tunes out of what they wrote:
// who made each one, what it is called and, if they said, how far into the set it comes. Nothing else they wrote is kept.
//
// A line-up looks a lot like a track list ("DJ Sy - MC Storm"), and so does a list of somebody's other tapes, so a list has to
// look right as a whole before any of it is believed.

import { letters } from './letters.mjs';

const CLOCK = '(?:\\d{1,2}[:.])?\\d{1,3}[:.]\\d{2}';
const secs = (t) => t.split(/[:.]/).map(Number).reduce((a, b) => a * 60 + b, 0);
const LETTER = /\p{L}|\d/u;

const MARKS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '–', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', hellip: '…' };
const letter = (n) => { try { return String.fromCodePoint(n); } catch { return ' '; } };
const plainText = (s) => String(s)
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/<(?:br|\/p|\/div|\/li|\/tr|\/h\d)\b[^>]*>/gi, '\n').replace(/<[a-z/!][^>]*>/gi, ' ')
  .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (m, d, h, w) => (d ? letter(+d) : h ? letter(parseInt(h, 16)) : MARKS[w.toLowerCase()] ?? m))
  .replace(/[\u200b-\u200f\u2028\u2029\ufeff\u00ad]/g, '').replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ');

const HEAD = /^\W*(?:(?:full|complete|partial|rough|part|dj)\s+)*(?:track ?-?list(?:ing|s)?|tracks(?: played)?|play ?list|set ?list|tunes(?: played)?|tracklist\W.*)\W*$/i;
// Never a tune: links, credits and small print. The second lot are only ruled out when the line doesn't read "this - that".
const NEVER = /https?:|www\.|\.(?:com|net|org|co\.uk|be|de)\b|@\w|#\w+ #\w+|\b(?:subscribe|follow (?:me|us|on|the)|facebook|instagram|twitter|soundcloud|mixcloud|youtube|spotify|patreon|paypal|copyright|all rights|disclaimer|e-?mail|recorded (?:at|live|on|by|in)|ripped (?:by|from|in|at)|mixed by|hosted by|track ?-?list|line ?-?up)\b/i;
const SELDOM = /\b(?:download|donate|uploaded|bitrate|kbps|khz|flyer|venue|location|admission|tickets?|doors? open|promot(?:er|ed)|enjoy|thanks|credit|please|check out|listen to|click|channel|video|genre|duration|date|tapes?|side [ab12]|cd ?\d|part \d)\b/i;
const PADDING = /^(?:the )?(?:intro(?:duction)?|outro|speech|talking|interlude|gap|silence|crowd|mc (?:chat|intro)|(?:side|part|cd|disc|tape) ?(?:[ab]|\d+)|start|end|encore|rewind)$/i;
// The right-hand side of a line-up, or of a list of tapes, and not a title.
const LINE_UP = /\b(?:mcs?|m\.c\.|b2b|live (?:pa|set|@|at)|pt\.? ?\d|part \d|side [ab12]|tape \d|cd ?\d|main (?:room|arena|stage)|arena|room (?:one|two|three|\d))\b|\b(?:19[89]\d|20[0-2]\d)\b.*\b(?:19[89]\d|20[0-2]\d)\b|\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/i;
const NOBODY = /^(?:id|i\.d\.?|unknown|unkown|untitled|n\/a|tba|tbc|white ?label|\?+|-+|\.+|x+)(?: (?:id|track|artist|title|tune|\?+))?$/i;

const tidy = (s) => s.replace(/\s+/g, ' ').replace(/^[\s"“”'‘’*_~|.,:;•–—-]+(?=[^\s])/, (m) => (/['’]/.test(m) ? "'" : '')).replace(/[\s*_~|,:;•–—-]+$/, '').replace(/^["“](.*)["”]$/, '$1').trim();
// "Title [XL Recordings]", "Title (Suburban Base 1993)": the label is no part of the name, but "(Slipmatt Remix)" is.
const noLabel = (s) => s.replace(/\s*[[{][^\]}]*[\]}]\s*$/, (m) => (/\b(?:mix|remix|edit|dub|vip|version|bootleg|rework|refix|instrumental|vocal|original|feat|ft|vs)\b/i.test(m) ? m : '')).trim();

function readLine(line, numbered) {
  let t = line.trim(), at = null, no = null, mark = false, m;
  t = t.replace(/^[\s•*·▪■►▶●○◦»>→✅🎵🎶-]+(?=\S)/u, '').replace(/^[A-H]\d{1,2}\s*[.):/-]\s*(?=\S)/, (x) => { mark = true; return ''; });
  for (let i = 0; i < 3; i++) {
    if (at === null && (m = new RegExp(`^[[(<{]?\\s*(${CLOCK})\\s*(?:[-–—]\\s*${CLOCK}\\s*)?[\\])>}]?(?=\\s|\\D)\\s*(?:[-–—|:.)]+\\s+|\\s*)`).exec(t)) && !/^\d+\.\d+$/.test(m[1].replace(/^\d+:/, ''))) { at = secs(m[1]); t = t.slice(m[0].length); mark = true; continue; }
    if (no === null && (m = /^(?:track |tune |no\.? ?|#)?(\d{1,3})\s*(?:[.):\]/|]+|\s?[-–—](?=\s))\s*(?=\S)/i.exec(t))) { no = +m[1]; t = t.slice(m[0].length); mark = true; continue; }
    if (no === null && numbered && (m = /^(\d{1,3})\s+(?=\S)/.exec(t))) { no = +m[1]; t = t.slice(m[0].length); mark = true; continue; }
    break;
  }
  if (at === null && (m = new RegExp(`\\s*[-–—|[(]*\\s*(?<![\\d:.])(${CLOCK.replaceAll('[:.]', ':')})\\s*[\\])]?$`).exec(t)) && m.index > 4) { at = secs(m[1]); t = t.slice(0, m.index); }
  t = t.replace(/^(?:w\/|\+|mixed (?:with|into)|into|then)\s+(?=\S)/i, '').trim();
  if (t.length < 4 || t.length > 150 || !LETTER.test(t)) return null;
  // "Artist - Title". The dash needs a space on one side at least, or "Jay-Z" and "Re-Con" would be cut in half.
  const d = /^(.{1,80}?)(?:\s+[-–—~]+\s*|\s*[–—]\s*|\s*-\s+)(\S.*)$/.exec(t);
  let by = '', name = t;
  if ((m = /^["“]([^"“”]{2,80})["”]\s*(?:by|[-–—])\s*([^"“”]{2,60})$/i.exec(t))) { name = m[1]; by = m[2]; } // "Out Of Space" by The Prodigy
  else if (d) { by = d[1]; name = d[2]; }
  else if (mark && (m = /^(.{2,80}?)\s+by\s+(.{2,60})$/i.exec(t))) { name = m[1]; by = m[2]; }
  return { by: tidy(noLabel(by)), name: tidy(noLabel(name)), at, no, dash: Boolean(d) || by !== '', raw: t };
}

// text is what the uploader wrote. isNight() says whether some words name one of our events, isDj() whether they are one of our DJs.
// Gives back a list of [seconds or -1, who, what], which is empty when there is no track list to be found.
export function readTracks(text, { isNight = () => false, isDj = () => false } = {}) {
  let t = plainText(text || '');
  if (t.length < 60) return [];
  // All on one line: "1. This - That 2. Him - Her 3. ..."
  let lines = t.split('\n');
  if (lines.length < 6 || lines.some((l) => l.length > 400)) lines = lines.flatMap((l) => (l.length < 160 ? [l] : l.split(/(?<=\S)\s+(?=(?:\d{1,2}[.)]|\[?\d{1,2}:\d{2}(?::\d{2})?\]?)\s*\S)/)));
  // "01 Artist - Title" only counts as a number if the lines go up one at a time: 2 Bad Mice and 808 State are bands.
  const firsts = lines.map((l) => +(/^\W*(\d{1,3})\s+\S/.exec(l)?.[1] ?? NaN)).filter((n) => n >= 0);
  const numbered = firsts.length >= 4 && firsts.filter((n, i) => i && n === firsts[i - 1] + 1).length >= (firsts.length - 1) * 0.7;

  // Runs of lines that could be tunes, with room for a stray line ("Side B") here and there.
  const runs = []; let run = null, gap = 0;
  for (const line of lines) {
    if (!line.trim()) { if (run) gap += 0.5; continue; }
    if (HEAD.test(line)) { run = { list: [], told: true }; runs.push(run); gap = 0; continue; }
    const x = NEVER.test(line) || (SELDOM.test(line) && !/ [-–—] /.test(line)) ? null : readLine(line, numbered);
    const fits = x && (x.dash || x.at !== null || x.no !== null || run?.told) && LETTER.test(x.name);
    if (!fits) { gap++; if (gap > 2) run = null; continue; }
    if (!run || gap > 3) { run = { list: [], told: false }; runs.push(run); }
    gap = 0; run.list.push(x);
  }

  const folk = (t) => { const some = t.split(/\s*(?:[,&+/]|\band\b|\bb2b\b|\bvs?\b\.?|\bft\b\.?|\bfeat\b\.?|\bwith\b)\s*/i).map((x) => x.replace(/^(?:dj|mc)s? /i, '').trim()).filter(Boolean); return some.length > 0 && some.every((x) => isDj(x) || isDj('DJ ' + x)); };
  const good = [];
  for (const { list, told } of runs) {
    const n = list.length; if (n < (told ? 3 : 4)) continue;
    const share = (f) => list.filter(f).length / n;
    const dashed = share((x) => x.dash), marked = share((x) => x.at !== null || x.no !== null);
    // Most lines have to say who and what. Bare names will do under a heading, or with a time or a number on every one.
    if (dashed < 0.6 && !(n >= 5 && (told || marked >= 0.9))) continue;
    if (share((x) => LINE_UP.test(x.name) || LINE_UP.test(x.by)) > 0.34) continue;
    if (share((x) => isNight(x.raw)) > 0.34) continue;
    // "Sy - Storm", "22:00 Slipmatt": people we know on their own are a line-up. A producer's own tunes have a title as well.
    if (share((x) => folk(x.name) && (!x.by || folk(x.by))) > 0.3) continue;
    // Sentences with a dash in: "What a night - we were all there."
    if (share((x) => /[a-z]{2}[.!]$/.test(x.raw)) > 0.4 || share((x) => /^\p{Ll}/u.test(x.name) && /^\p{Lu}/u.test(x.by)) > (told || marked > 0.8 ? 0.8 : 0.4)) continue;
    // Every quarter of an hour on the dot is a timetable.
    const times = list.map((x) => x.at).filter((a) => a !== null);
    if (times.length >= 4 && times.slice(1).filter((a) => a % 900 === 0).length > times.length * 0.8) continue;
    if (share((x) => x.raw.length > 110) > 0.3) continue;
    good.push(...list);
  }
  if (good.length < 3) return [];

  // Times have to climb, or they are something else, such as how long each tune is.
  const times = good.map((x) => x.at), told = times.filter((a) => a !== null);
  const climbs = told.length >= 3 && told.length >= good.length * 0.5 && told.filter((a, i) => i && a >= told[i - 1]).length >= (told.length - 1) * 0.85 && told.at(-1) - told[0] > 300;
  const out = [];
  for (const x of good) {
    let { by, name } = x;
    if (NOBODY.test(name) || (NOBODY.test(by) && name.length < 3) || (!by && PADDING.test(name))) continue;
    if (NOBODY.test(by)) by = '';
    if (!LETTER.test(name) || name.length < 2 || by.length > 80 || name.length > 110) continue;
    out.push([climbs && x.at !== null ? x.at : -1, by, name]);
  }
  return out.length >= 3 ? out.slice(0, 120) : [];
}

// A second look at a finished list, taken each time the library is built, so that what is learnt from one list helps with them all.
const DATED = /\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\b(?:19|20)\d\d[./-]\d\d\b|\b\d{1,2}(?:st|nd|rd|th)?(?: of)? (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,? (?:19|20)\d\d\b/i;
const LINKED = /https?:|www\.|\b[\w-]+\.[a-z]{2,6}\/\S|\bfirst appeared on\b|#\S+ #\S/i;
const RIGHTS = /[©℗]|^\W*\([cp]\) ?\d{4}|\ba division of\b|\bunder (?:exclusive )?licen[cs]e\b|\bhours of techno from\b|\beintritt:|\buhr\b.*\b(?:tage?|tag)\b/i;
const HEADING = /^(?:(?:free )?download|free ?dl|track ?list(?:ing)?|dj mix|buy|stream|listen|support|follow|website|booking|contact|genre|style|dates?|venue|location|label|format|bpm|length|duration)s?:?$/i;
// Lines with no artist that come off the back of a CD, or ask people to follow somebody.
const SMALL_PRINT = /^(?:follow\b|links?$|distribut\w+|(?:made|printed|manufactured|pressed) in\b|press(?:ed)? by|master(?:ed|ing) (?:by|at)|licen[cs]\w+|design(?:ed)?(?: by\b|:)|sleeve (?:by|design)|art(?:work| on my sleeve)? ?by|marketed by|booklet|this compilation|mix(?:ed)? engineer\w*|music compiled|a warner music|become a\b|get connected|connect with|exclusive .*content|member sales|the .*member treatment|possibility to win|support (?:me|us|the|kutski)|commission\b|grab (?:music|a)|see you\b|for more\b|thank(?:s| you)|and much more|unknown\b|d & ad\b|dmc:|all .*live ?streams|the archive on|all rights|enjoy\b|subscribe\b|merch\w*|get .* merch\w*)/i;
const ROLE = '(?:(?:re)?mix(?:ed|er)?|producer|produced|written|writer|lyrics|music|composer|composed|vocals?|featuring|artwork|photography|engineer(?:ed)?|compiled|published|distributed|licensed|recorded|mastered|manufactured|programmed|arranged|performer|instruments?|keyboards|guitar|bass)(?:[ -]by)?(?: \\[[^\\]]*\\])?';
const CREDIT = new RegExp(`^${ROLE}(?:, ?${ROLE})*:?$`, 'i'); // "Producer, Written-By - Garbage"
const A_MIX = /\b(?:mix|remix|edit|dub|vip|version|bootleg|rework|refix|mash-?up|instrumental|vocal|original|feat|ft|vs|part|pt)\b/i;
const WRAPPED = /^([=*~_#•-]+)\s*\S.*?\1$/; // "=Druid=", over the tunes he played
const NUMBERED = /^(?:\d{1,2}-\d{1,2}[a-d]?[.)]?(?=\W)|\d{1,3}\s?[_.)]|\d\d-(?=\D))\s*(?:-\s+)?(?=\S)/; // "01_Nothin I Won't Do", "2-05 Transhuman", "07-Nosferatu"
const KEYED = /^\(?\d{1,2}[AB]\)?\s+(?=\S)/; // "3A Lonely Boy": the key the tune is in, from the DJ's software
const LABELLED = /\s+[-–—]\s+([^()[\]]{2,60})$/;
const TIMED = /^[[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?(?:\s*[-–|]\s*|\s+|$)/, TIMED_LAST = /\s*[[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?$/;
const unquote = (s) => ((s.match(/[“”]/g) || []).length % 2 ? s.replace(/[“”]/g, '') : (s.match(/"/g) || []).length === 1 && !/\b(?:7|10|12)"/.test(s) ? s.replace('"', '') : s);
const climbing = (times) => times.length >= 3 && times.filter((a, i) => i && a >= times[i - 1]).length >= (times.length - 1) * 0.85 && times.at(-1) - times[0] > 300;

// Somebody talking, and no tune: "can't remember the name", "I also have this one".
const CHAT = /\b(?:remember(?:ed)? the name|can(?:'|’)?t remember|cannot remember|the name lol|i (?:also |do )?have this (?:one|on)\b|no idea (?:what|who)|(?:do(?:n't| not)|dont) know (?:what|the|this|who)|not sure (?:what|about|which)|love a coffee|fill in the gaps|title of this set|let me know\b|leave a comment|in the comments|posting comments|if (?:you|anyone|anybody) (?:like|liked|want|know|knows|can|could|enjoy))\b/i;
const PEOPLE = /\bmcs? \w+.*\bmcs? \w+|\bb2b\b|\bw\/ ?mcs?\b|\bwith mcs?\b/i; // a line off a list of sets: "DJ Hype with MC Shabba, MC Navigator & MC Spyda"

export function cleanTracks(list, { isDj = () => false, isNight = () => false } = {}) {
  if (!list?.length) return null;
  let out = list.map(([at, by, name]) => [at, letters(by), letters(name)]).filter(([, by, name]) => !HEADING.test(by) && !CREDIT.test(by) && (by || !SMALL_PRINT.test(name)) && !(by === name && /\bvol(?:ume)?\b|\be\.?p\b/i.test(name)));
  const share = (f) => out.filter(f).length / (out.length || 1), first = (x, f) => { if (x[1]) x[1] = f(x[1]); else x[2] = f(x[2]); };
  // Times typed in a way the first look didn't know, or a second one saying where the tune ends: "0:03:50 | Lomax - Artisan", "Ma Baker 00:00 - 02:28".
  for (const [re, at] of [[TIMED, (x) => x[1] || x[2]], [TIMED_LAST, (x) => x[2]]]) {
    if (share((x) => re.test(at(x))) < 0.5) continue;
    const told = out.map((x) => { const m = re.exec(at(x)); return m ? secs(m[1]) : -1; }), ok = climbing(told.filter((a) => a >= 0)), had = out.some((x) => x[0] >= 0);
    out.forEach((x, i) => { if (ok && (!had || re === TIMED_LAST)) x[0] = told[i]; if (re === TIMED) first(x, (t) => t.replace(re, '')); else x[2] = x[2].replace(re, ''); });
    break;
  }
  if (share((x) => NUMBERED.test(x[1] || x[2]) || /^\d{1,2}-\d{1,2}$/.test(x[1])) > 0.3) for (const x of out) { if (/^\d{1,2}-\d{1,2}[a-d]?$/.test(x[1])) x[1] = ''; else first(x, (t) => t.replace(NUMBERED, '')); }
  if (share((x) => /^\[\d{1,4}\]\s+\S/.test(x[1] || x[2])) > 0.3) for (const x of out) first(x, (t) => t.replace(/^\[\d{1,4}\]\s+/, '')); // "[047] Daze - Your Share"
  if (share((x) => KEYED.test(x[1] || x[2])) > 0.5) for (const x of out) first(x, (t) => t.replace(KEYED, ''));
  if (share((x) => !x[1] && /\S\s+[-–—]\s+\S/.test(x[2])) > 0.5) for (const x of out) { const m = !x[1] && /^(.{1,80}?)\s+[-–—]\s+(\S.*)$/.exec(x[2]); if (m) { x[1] = m[1]; x[2] = m[2]; } }
  out = out.map(([at, by, name]) => [at, by.replace(/^[^\p{L}\p{N}'"([¿¡$@!.&]+/u, '').replace(/^[A-H]\d{1,2}$/, ''), name.replace(/^[^\p{L}\p{N}'"([¿¡$@!.&?]+/u, '')])
    .filter(([, by, name]) => name.length > 1 && LETTER.test(name) && !LINKED.test(by + ' ' + name) && !RIGHTS.test(by + ' ' + name) && !/^\d{1,2}(?::\d\d)+$/.test(name) && !(by && !LETTER.test(by)) && !(!by && (/^[?#]/.test(name) || WRAPPED.test(name) || isDj(name))));
  // A time left in the name: "at 00:11 Pete Heller", "DJ Dag 01:04:08". It says when the tune comes in, if nothing else has.
  out = out.map(([at, by, name]) => {
    let m = !by && /^(?:at |@ ?)?((?:\d{1,2}:)?\d{1,2}:\d{2})(?: is| -|:)?\s+(?=\S)/i.exec(name);
    if (m) { name = name.slice(m[0].length); if (at < 0) at = secs(m[1]); }
    if ((m = /\s+[([]?(?<![\d:])((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?$/.exec(name)) && m.index > 3) { name = name.slice(0, m.index); if (at < 0) at = secs(m[1]); }
    return [at, by.replace(/^\d{1,3}\s*\p{Extended_Pictographic}[\p{Extended_Pictographic}\uFE0F\u200D]*\s*/u, '').trim(), name.replace(/[\s\p{Extended_Pictographic}\uFE0F\u200D☆★]+$/u, '').trim() || name];
  }).filter(([, by, name]) => !CHAT.test(by + ' ' + name) && (by || (/\p{L}{2}/u.test(name.replace(/^\W*\bid\b/i, '')) && !PEOPLE.test(name))) && !(DATED.test(by + ' ' + name) && /@|\blive\b/i.test(by + ' ' + name)) && !(/^[\d:.☆★\s]*$/u.test(by) && /^[\d:.☆★\s]*$/u.test(name)));
  // Tags ("Tidytrax, Hardhouse"), and stations with a number in front ("4 / Kool FM").
  if ((share((x) => !x[1] && !/\s/.test(x[2])) > 0.8 && share((x) => x[0] >= 0) < 0.5) || share((x) => !x[1] && /^\d{1,2} ?\/ ?\S/.test(x[2])) > 0.4) return null;
  // Somebody's other tapes ("Brockie @ Hysteria 10 - 20th January 1996"), or the same line over and over.
  const whole = (x) => x[1] + ' ' + x[2];
  if (share((x) => DATED.test(whole(x))) > 0.3 || share((x) => /\s@\s/.test(x[1])) > 0.3 || share((x) => /\bvol(?:ume)?\b|\b(?:19[89]|20[0-2])\d\b/i.test(whole(x)) && isNight(whole(x))) > 0.3 || new Set(out.map(whole)).size < out.length * 0.6) return null;
  while (out.length && (DATED.test(whole(out[0])) || /\blive\s?(?:at|@|in|from)\b/i.test(whole(out[0])))) out.shift(); // the name of the set itself, at the top
  const labelled = share((x) => LABELLED.test(x[2]) && !A_MIX.test(LABELLED.exec(x[2])[1])) > 0.6;
  out = out.map(([at, by, name]) => {
    if (labelled) name = name.replace(LABELLED, (m, a) => (A_MIX.test(a) ? m : ''));
    return [at, unquote(by).trim(), unquote(noLabel(name.replace(/^\?+\s+/, '').replace(/\s*\/\/.*$/, '').replace(/([)\]])[.,;]+$/, '$1'))).trim()];
  }).filter((x) => x[2].length > 1);
  return out.length >= 3 ? out : null;
}
