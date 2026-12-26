// What people say under a video about the music in it. Now and then somebody types out everything that was played. More often it is
// one tune at a time, "12:40 Awesome 3 - Don't Go", or an answer to somebody who asked what was on at 12:40. Only the tunes and
// where they come are kept: not who said it, nor anything else they said.

import { readTracks } from './tracks.mjs';
import { keyOf } from './songs.mjs';

const TIME = /(?<![\d:.])(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)(?![\d:]|\.\d)/g;
const DOTTED = /(?<=^\W{0,3}|\b(?:at|from|around|about|on) |@ ?)()(\d{1,2})\.([0-5]\d)(?![\d:.%]|\s?(?:ghz|k|am|pm))/gi; // "tune at 14.20"
const timesIn = (s) => { const some = [...s.matchAll(TIME)]; return (some.length ? some : [...s.matchAll(DOTTED)]).map((m) => ({ at: +(m[1] || 0) * 3600 + +m[2] * 60 + +m[3], i: m.index, n: m[0].length })); };
// Where in the set a question is about: "at 14:20", "23 mins in", "the first tune".
function askedAt(q) {
  const t = timesIn(q); if (t.length) return t.length === 1 ? t[0].at : -1;
  const m = /\b(\d{1,3}) ?(?:mins?|minutes?)\b(?! (?:ago|mix|set|long|later))/i.exec(q);
  return m ? m[1] * 60 : /\b(?:first|1st|opening|starting|intro) (?:tune|track|song|record|one)\b/i.test(q) ? 0 : -1;
}
const plain = (s) => String(s || '').normalize('NFC').replace(/https?:\S+/g, ' ').replace(/[\p{Extended_Pictographic}\u200b-\u200f\ufe0f\u{1f3fb}-\u{1f3ff}]/gu, ' ').replace(/[‘’`´]/g, "'").replace(/[“”]/g, '"').replace(/[^\S\n]+/g, ' ').trim();

// Somebody asking what a tune is, and somebody saying that a guess was right.
const ASKS = /\?|\b(?:what(?:'?s| is| was)?|wh?at|wot'?s?|which|any ?(?:one|1|body)|some ?(?:one|body)|help|need|please|pls|plz|track ?id|id\b|name of|name the|tune name|track name|know)\b/i;
const AGREES = /^\W*(?:@\S+\s+)*(?:yes|yeah|yep|yup|yh|aye|correct|it is|sure is|spot on|that'?s (?:it|the one|right|correct)|definitely|deffo)\b/i;
// The way into an answer: "It's", "the tune at", "@somebody I think that's".
const LEAD = /^(?:[@+][\w.\-']+[,:]?\s*|(?:hi|hey|hiya|yo|mate|bro|m8|lad|pal|yeah|yes|yep|aye|erm?|well|ok|i think|think|i reckon|pretty sure|i'?m (?:pretty )?sure|sure|sounds like|probably|maybe|it'?s|its|it is|that'?s|thats|that is|that'?d be|that would be|this is|this one is|answer is|ans|is|was|its called|it'?s called|called|name is|named|id|the)\b[\s,:=-]*|(?:the )?(?:tune|track|song|record|one|mix|name|title)(?:'?s)?(?: (?:at|@|from|around|about|after|is|was|called|name|you'?re after|you want|ur after))*[\s,:=-]*|[\s"'(\[\])=:;,.>~*#|–—-]+)/i;
const TAIL = /(?:\s*(?:\b(?:at|@|from|around|about|starts?|is|on|in|the|and|then|mixed into|into|tune|track)\b|[\s"(\[@=:;,.>~*#|–—-])+)$/i;
const lead = (s) => { for (let i = 0; i < 8; i++) { const t = s.replace(LEAD, ''); if (t === s || !t) return t; s = t; } return s; };
// The name is often followed by how good it is, "Awesome 3 - Don't Go!! What a tune", so it is tried with less and less of the end.
const ENDS = [/\s*[!?…]+[\s\S]*$/, /\.\s[\s\S]*$/, /\s*[,;]\s[\s\S]*$/, /\s+(?:\/\/|\|\|?)\s[\s\S]*$/, /\s*[(\[][^)\]]*[)\]][\s\S]*$/, /\s+(?:mate|bro|pal|m8|lads?|fella|man|buddy|dude|x+)\W*$/i,
  /\s+(?:what a|absolute|proper|such a|love (?:this|it|that)|class|tune+|banger|mint|quality|belter|unreal|legend|top|best|lol|haha)\b[\s\S]*$/i];
// Words people use to one another, so not part of a name.
const CHAT = /\b(?:lol|haha+|omg|wow|lads?|mate|bro|pal|cheers|thanks?|thank you|ta|remember(?:s|ed)?|love(?:d|s)? (?:this|it|that)|this|that|those|these|was|were|were?n'?t|i'?m|i'?ve|i was|you'?re|he'?s|she'?s|they|his|hers|what|who|when|where|why|how|best|quality|class|banger|tune+s?|track|mint|belter|proper|absolute(?:ly)?|unreal|legend(?:s|ary)?|goosebumps|hairs|memories|days|years?|night|crowd|rave[rs]*|sounds?|sample[sd]?|played|plays|playing|drops?|mixing|mixed|video|upload(?:ed)?|channel|tape|set|dj on|mc'?s?|anyone|somebody|someone|anybody|please|pls|name|called|think|thought|know|knows|sure|maybe|not|no|can'?t|help|finds?|found|looking|search(?:ed|ing)?|shazam|google|link|sorry|good|great|nice|amazing|still|ever|been|also|too|rip|massive|big up|shout ?out)\b/i;
// "Side A - Slipmatt" and "Room 2 - Sy" say who was on.
const PARTS = /^(?:side|part|pt|disc|disk|cd|tape|track|room|arena|vol(?:ume)?|set|hour)\b\.? ?(?:[a-d]|\d+|one|two|three)?$/i;
const many = (s) => s.split(/\s+/).length;
const opens = (s) => /^["'(]?(?:\p{Lu}|\d)/u.test(s);
const parts = (by, name) => keyOf(by, name).split('|');

// Every tune in the lists we have, ready to be recognised however it is written: "pont aeri flying free", "Flying Free by Pont Aeri".
export function tunesWeKnow(lists) {
  const all = new Map(), left = new Map();
  for (const list of lists) if (Array.isArray(list)) {
    const once = new Set();
    for (const [, by, name] of list) {
      if (!by) continue;
      const [a, b] = parts(by, name), k = a + '|' + b; if (!a || !b || once.has(k)) continue;
      if (!once.has(a)) { once.add(a); left.set(a, (left.get(a) || 0) + 1); }
      once.add(k);
      const x = all.get(k) || all.set(k, { n: 0, names: new Map() }).get(k), said = by + '\t' + name;
      x.n++; x.names.set(said, (x.names.get(said) || 0) + 1);
    }
  }
  const said = new Map(), titles = new Map();
  for (const [k, x] of all) {
    const [a, b] = k.split('|'); if (a.length + b.length < 7) continue;
    const [by, name] = [...x.names].sort((p, q) => q[1] - p[1])[0][0].split('\t'), it = { by, name, n: x.n };
    for (const w of [a + b, b + a]) if (!(said.get(w)?.n >= x.n)) said.set(w, it);
    if (b.length > 7 && /\S\s\S/.test(name)) { const t = titles.get(b) || titles.set(b, { all: 0, top: null }).get(b); t.all += x.n; if (!(t.top?.n >= x.n)) t.top = it; }
  }
  const flat = (s) => parts('', s.replace(/^(?:the|dj)\s+(?=\S)/i, ''))[1];
  return {
    size: all.size,
    // The whole of what was said is the name of a tune.
    is: (s) => said.get(flat(s)) || null,
    // Only its title, when there is just the one tune by that name that anybody plays.
    title: (s) => { const t = titles.get(flat(s)); return t && t.top.n >= 3 && t.top.n >= t.all * 0.8 ? t.top : null; },
    pair: (by, name) => said.get(parts(by, name).join('')) || null,
    artist: (s) => left.get(parts(s, 'x')[0]) || 0,
    // A tune we have seen in at least three lists, somewhere in a short line of other words.
    within: (s) => {
      const w = s.replace(/[^\p{L}\p{N}'&]+/gu, ' ').replace(/ by /gi, ' ').trim().split(' '); if (w.length < 3 || w.length > 14) return null;
      for (let len = Math.min(w.length, 9); len >= 3; len--) for (let i = 0; i + len <= w.length; i++) { const part = w.slice(i, i + len).join(' '), hit = part.length >= 11 && said.get(flat(part)); if (hit && hit.n >= 3) return hit; }
      return null;
    },
  };
}

// One tune out of a few words, or null. asked says that somebody had just asked for it, so a plain title will do.
function tuneIn(words, { known, isDj, isNight }, asked = false) {
  const t = lead(plain(words).replace(/\n[\s\S]*$/, '')).replace(TAIL, '').trim();
  if (t.length < 5 || t.length > 160) return null;
  const cuts = [...new Set([t, ...ENDS.map((re) => t.replace(re, ''))].map((s) => s.replace(TAIL, '').trim()))].filter((s) => s.length > 4);
  for (const s of cuts) { const hit = known.is(s) || (asked && known.title(s)); if (hit) return [hit.by, hit.name]; }
  const people = (x) => { const some = x.split(/\s*(?:[,&+/]|\band\b|\bb2b\b|\bvs?\b\.?|\bw\/)\s*/i).map((y) => y.replace(/^(?:dj|mc)s? /i, '').trim()).filter(Boolean); return some.length > 0 && some.every((y) => isDj(y) || isDj('DJ ' + y)); };
  for (const s of cuts.sort((a, b) => a.length - b.length)) {
    const by = /^["']?(.{2,60}?)["']?\s+by\s+(.{2,45})$/i.exec(s), told = by && known.pair(by[2], by[1]); if (told) return [told.by, told.name];
    const d = /^(.{2,48}?)\s+[-–—~]+\s*(\S.{1,58})$/.exec(s) || /^(.{2,48}?)\s*[–—]\s*(\S.{1,58})$/.exec(s) || /^(.{2,48}?)-\s+(\S.{1,58})$/.exec(s); if (!d) continue;
    const a = d[1].trim(), b = d[2].trim(), hit = known.pair(a, b); if (hit) return [hit.by, hit.name];
    // Not one we have seen before, so it has to look right.
    if (/\?/.test(words) || (asked ? many(a) > 4 || many(b) > 6 : !opens(a) || !opens(b) || many(a) > 6 || many(b) > 9)) continue;
    if (PARTS.test(a) || PARTS.test(b) || people(b) || / [-–—] /.test(b) || /\bmcs?\b|\bmic\b/i.test(s) || /\b(?:19|20)\d\d\b/.test(s) || isNight(a) || isNight(b) || CHAT.test(a) || CHAT.test(b.replace(/[(\[][^)\]]*[)\]]/g, ''))) continue;
    const it = [a, b].map((x) => x.replace(/^["'](.*)["']$/, '$1'));
    return known.artist(b) > 2 && known.artist(b) > known.artist(a) * 2 ? it.reverse() : it; // written the other way round
  }
  const hit = known.within(t); return hit ? [hit.by, hit.name] : null;
}

// threads is a list of { text, replies: [text] }, and length is how long the video is.
// Gives back { t: [[seconds or -1, who, what]] }, with p: 1 when it is only some of the tunes, or null if nobody named any.
export function readTalk(threads, { known, isDj = () => false, isNight = () => false, length = 0 } = {}) {
  const look = { known, isDj, isNight }, timed = (l) => l.filter((x) => x[0] >= 0).length;
  // Everything that was played, in one go. If two people have done it, the longest is taken, or the one with times.
  let best = null;
  for (const text of threads.flatMap((t) => [t.text, ...t.replies])) {
    const l = readTracks(text, { isDj, isNight }); if (l.length < 4) continue;
    if (!best || l.length > best.length * 1.4 || (l.length >= best.length * 0.7 && timed(l) > timed(best)) || (l.length > best.length && timed(l) >= timed(best))) best = l;
  }
  if (best && best.length >= Math.min(8, length ? length / 600 : 4)) return { t: best };

  const said = [], note = (at, hit, weight) => { if (hit && at >= 0 && (!length || at < length - 5)) said.push({ at, by: hit[0], name: hit[1], weight }); };
  for (const { text, replies } of threads) {
    for (const [n, body] of [text, ...replies].entries()) for (const line of plain(body).split('\n')) {
      const times = timesIn(line); if (!times.length || times.length > 2 || line.length > 240) continue;
      if (times.length === 2 && !/^\s*[-–—]\s*$/.test(line.slice(times[0].i + times[0].n, times[1].i))) continue; // "3:10 - 6:40" is one tune, two times apart are two
      if (!n && /\?/.test(line) && !replies.some((r) => AGREES.test(plain(r)))) continue; // "12:40 is that Airwave?"
      const end = times.at(-1), after = line.slice(end.i + end.n), before = line.slice(0, times[0].i);
      note(times[0].at, (after.trim().length > 4 && tuneIn(after, look)) || (before.trim().length > 4 && tuneIn(before, look)) || null, n ? 2 : 1);
    }
    // Somebody asks, somebody answers.
    const q = plain(text), at = askedAt(q);
    if (at >= 0 && q.length < 260 && ASKS.test(q)) for (const r of replies) {
      if (plain(r).length > 160 || timesIn(plain(r)).length) continue;
      const hit = tuneIn(r, look, true); if (hit) { note(at, hit, 2); break; }
    }
  }
  if (!said.length) return best ? { t: best } : null;
  // The same moment named twice: whoever has the most people behind them, or was asked, is believed.
  const out = [];
  for (const x of said.sort((a, b) => a.at - b.at)) {
    const same = out.find((y) => Math.abs(y.at - x.at) <= 100 && keyOf(y.by, y.name) === keyOf(x.by, x.name));
    if (same) same.weight += x.weight; else out.push({ ...x });
  }
  const list = out.filter((x, i) => !out.some((y, j) => i !== j && Math.abs(y.at - x.at) <= 12 && (y.weight > x.weight || (y.weight === x.weight && j < i)))).map((x) => [x.at, x.by, x.name]);
  return best && best.length >= list.length ? { t: best } : { t: list, p: 1 };
}
