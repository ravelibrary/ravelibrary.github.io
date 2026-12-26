// Opens an Internet Archive item and lists each recording inside it as a set of its own.
// Big tape collections there hold hundreds of sets in one item, named in a handful of regular ways.
// Only names, lengths and links are read. The audio stays on the Internet Archive.

const AUDIO = /\.(?:mp3|m4a|mp4a|ogg|oga|opus|flac|wav|aiff?|aac|wma)$/i;
const PLAYS = /\.(?:mp3|m4a|aac)$/i;
const RADIO = /\b(?:fm|radio\w*|rinse|kool london|solid steel|essential mix|podcasts?|live ?stream|kiss 100|key 103|one in the jungle|bassdrive|breezeblock|peel session|jungletrain|green apple|bbc|1xtra|wbmx|studio (?:mix|set)|promo|demo (?:mix|tape)|interview|documentary)\b/i;

export const secs = (l) => { if (!l) return 0; const s = String(l); return s.includes(':') ? s.split(':').reduce((a, b) => a * 60 + +b, 0) : +s || 0; };
const stem = (n) => n.replace(/\.[a-z0-9]{2,5}$/i, '');
const squash = (s) => s.replace(/\s+/g, ' ').trim();
const people = (s) => squash(s.replace(/\bfeat\.?(?=\s)/ig, 'w/').replace(/\s*\[(?:part|pt)\.? ?(\d+)\]/i, ' Part $1'));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// 1993-XX-XX is just 1993, and 1990-01 is written "Jan 1990" so the parser reads it.
const realDate = (d) => { const t = String(d || '').replace(/-(?:xx|00|99)/ig, ''); const m = /^(\d{4})-(\d\d)$/.exec(t); return m && MON[m[2] - 1] ? MON[m[2] - 1] + ' ' + m[1] : t; };

// Event "Edition": long editions lose their bracketed subtitle so the parser can still read them.
function night(event, edition) {
  let ed = squash(String(edition || '').replace(/["'\u2018\u2019\u201C\u201D]/g, ''));
  if (ed.length > 38) ed = squash(ed.replace(/\s*\(.*$/, ''));
  return ed ? event + ' "' + ed.slice(0, 38).trim() + '"' : event;
}
const build = (who, ev, date, part, venue) => { let event = squash(String(ev || '').replace(/_ /g, ': ')).replace(/^[ ,]+/, ''); if (!event && venue) event = venue.split(',')[0]; if (event.split('(').length > event.split(')').length) event = event.replace(/\((?=[^)]*$)/, ''); return { title: squash(people(who) + ' @ ' + event + (date ? ' ' + realDate(date) : '') + (part ? ' ' + part : '')), venue: venue ? squash(venue).slice(0, 60) : '' }; };
const splitVenue = (s) => { const i = s.indexOf(', '); return i === -1 ? [s, ''] : [s.slice(0, i), s.slice(i + 2)]; };
const splitEdition = (s) => { const m = /^(.+?) - (.+)$/.exec(s); return m ? night(m[1], m[2]) : s; };

const DATE = '(\\d{4}(?:-(?:\\d\\d|xx))?(?:-(?:\\d\\d|xx))?)';

export function readName(file, itemTitle, has) {
  const parts = file.split('/');
  let raw = stem(parts.pop());
  const folders = parts;
  let m;

  // 1994-07-01 - DJ feat. MC @ Promoter - Night (Subtitle), Part 2_192_Joint Stereo_MPEG 1 Layer III_64215680
  let s = raw.replace(/_\d{1,4}_(?:Joint Stereo|Stereo|Single Channel|Dual Channel|Mono)_.*$/i, '');
  if (s !== raw) {
    let part = ''; s = s.replace(/, (Part [\d+]+)$/i, (x, p) => { part = p; return ''; });
    m = new RegExp('^(?:' + DATE + ')? ?- (.+?) @ (.+)$', 'i').exec(s);
    if (m) return build(m[2], splitEdition(m[3]), m[1], part);
  }

  // 1993-07-30_ Promoter, _Night_ @ Venue, Town, UK - DJ feat. MC - 602 - 320kbps - 66389809
  const cut = raw.replace(/(?:\s+-\s+\d{0,4})?\s+-\s+\d{2,3}(?:\.\w*)?(?:k(?:bps)?)?(?:\s+-.*)?$/i, '').replace(/\s+-\s*$/, '');
  m = new RegExp('^' + DATE + '_ (.+) - (.+?)$', 'i').exec(cut);
  if (m) {
    const [ev, venue] = (() => { const i = m[2].indexOf(' @ '); return i === -1 ? [m[2], ''] : [m[2].slice(0, i), m[2].slice(i + 3)]; })();
    const e = /^(.*?),? _(.+?)_?$/.exec(ev);
    return build(m[3], e ? night(e[1].replace(/^[ ,]+$/, '') || e[2], e[1].trim() ? e[2] : '') : ev.replace(/, (?:UK|US|NL|DE)$/, ''), m[1], '', venue.replace(/, UK$/, ''));
  }

  // 1993-09-17_-_DJ_feat._MC_@_Event_-_Night_(Subtitle),_Venue,_Town-Part_2-192-42910805
  if (/_-_|_@_/.test(raw)) {
    let part = '';
    let t = raw.replace(/-\d{1,3}-\d{5,}$/, '').replace(/-(Part_[\d+]+)$/i, (x, p) => { part = p.replace('_', ' '); return ''; }).replace(/_/g, ' ');
    m = new RegExp('^' + DATE + ' - (.+?) @ (.+)$', 'i').exec(t);
    if (m) { const [ev, venue] = splitVenue(m[3]); return build(m[2], splitEdition(ev), m[1], part, venue); }
    m = new RegExp('^' + DATE + ' - ([^,]+), (.+)$', 'i').exec(t);
    if (m) { const [ev, venue] = splitVenue(m[3]); return build(m[2], splitEdition(ev), m[1], part, venue); }
  }

  // 1993-05-28 - Dreamscape - 'Dreamscape VI - The Concept' [The Sanctuary, Milton Keynes] - 08 - DJ Ratty [Part 2]
  m = new RegExp("^" + DATE + " - (.+?)(?: - '(.+)')? \\[([^\\]]+)\\](?: - [\\d.]+)? - (.+)$", 'i').exec(raw);
  if (m) return build(m[5], m[3] ? (has(m[2]) || !has(m[3]) ? night(m[2], m[3].toLowerCase().startsWith(m[2].toLowerCase()) ? m[3].slice(m[2].length) : m[3]) : m[3]) : m[2], m[1], '', m[4]);

  // 1988-08-06 - [Haçienda, Manchester] - DJ, and the same with no venue given
  m = new RegExp('^' + DATE + ' - \\[([^\\]]+)\\](?: - [\\d.]+)? - (.+)$', 'i').exec(raw);
  if (m) return build(m[3], m[2].split(',')[0], m[1], '', m[2]);
  m = new RegExp("^" + DATE + " - (.+?) - '(.+?)'(?: - [\\d.]+)? - (.+)$", 'i').exec(raw);
  if (m) return build(m[4], night(m[2], m[3]), m[1]);

  if (cut !== raw) {
    // 1996-01-11 - DJ feat. MC - Part 1 - Uprising
    m = new RegExp('^' + DATE + ' - (.+?)(?: - (Part \\d+))? - (.+)$', 'i').exec(cut);
    if (m) return build(m[2], splitEdition(m[4]), m[1], m[3]);
    // DJ feat. MC - Event (Venue 2008-07-04) - PART 3
    let part = ''; const t = cut.replace(/ - (Part \d+)\b.*$/i, (x, p) => { part = p; return ''; });
    m = new RegExp('^(.+?) - (.+?)(?: \\((.*?) ?' + DATE + '?(?: Mix)?\\))?$', 'i').exec(t);
    if (m) {
      const named = m[3] && (!m[4] || /['"\u2018]/.test(m[3]) || has(m[3]));
      return build(m[1], named ? night(m[2], m[3]) : m[2], m[4], part, named ? '' : m[3]);
    }
  }

  // 92_02_21__Fantazia-Second Sight__Ellis Dee (B)
  m = /^(\d\d)_(\d\d|xx)_(\d\d|xx)__(.+?)__(.+)$/i.exec(raw);
  if (m) {
    const side = /\(([ab])\)\s*$/i.exec(m[5]);
    const e = /^(.+?)-(.+)$/.exec(m[4]);
    return build(m[5].replace(/\s*\([ab]\)\s*$/i, ''), e ? night(e[1], e[2]) : m[4], '19' + m[1] + '-' + m[2] + '-' + m[3], side ? 'Side ' + side[1].toUpperCase() : '');
  }

  // Everything else: the file's own name, with the folder or item it sits in filling in the event and date.
  let base = squash(raw.replace(/\+/g, ' ').replace(/_{1,}/g, ' ').replace(/\s*-?\s*ravetapes\.uk\s*/i, ' '));
  const plain = /^(?:\d+\s*)?(?:track|tape|side|cd|disc|part|untitled|audio)?\s*[-.]?\s*\d*\s*(?:side)?\s*[ab]?$/i;
  while (plain.test(base) && folders.length) base = squash(folders.pop().replace(/_/g, ' '));
  let side = '';
  base = base.replace(/^(?:tape|cd|disc|track)\s*\d+\s*(?:\(?(?:side\s*)?([ab])\)?)?\s*[-.:)]*\s+/i, (x, ab) => { if (ab) side = ' Side ' + ab.toUpperCase(); return ''; }).replace(/^\d{1,3}\s*[-.)]\s+/, '');
  const tidyTop = (t) => squash(t.replace(/_/g, ' ').replace(/^\(\w+\)\s*/, '').replace(/[\u2013\u2014]/g, '-').replace(/ - (?:complete|original|limited|\d+[ -]tape|\d+[ -]cd|tape pack|live set|full).*$/i, '').replace(/\s*\(?\d+[ -](?:tape|cd)[ -]?pack\)?.*$/i, ''));
  // "slipA" says nothing by itself, so an item about a single set lends its own title.
  if (!has(base) && has.dj && !has.dj(base) && has(itemTitle) && has.dj(itemTitle)) {
    const end = /(?:side|part|pt|tape|cd)?[ -]*([ab]|\d{1,2})$/i.exec(base);
    if (end) return { title: tidyTop(itemTitle) + (/[ab]/i.test(end[1]) ? ' Side ' + end[1].toUpperCase() : ' Part ' + +end[1]), venue: '' };
  }
  const around = [...folders].reverse().concat(itemTitle).map(tidyTop);
  if (!has(base)) { const c = around.find((t) => has(t)) || (/@| at /i.test(base) ? '' : tidyTop(itemTitle)); if (c) base += ' @ ' + c; }
  if (!has.date(base)) { const c = around.map((t) => has.date(t)).find(Boolean); if (c) base += ' ' + c; }
  return { title: squash(people(base) + side), venue: '' };
}

// Returns [{ key, title, length, venue }] for one item's file list.
export function recordings(id, meta, has) {
  const title = [].concat(meta.metadata?.title || id)[0];
  const files = (meta.files || []).filter((f) => AUDIO.test(f.name));
  const byStem = new Map();
  // "tape_64kb.mp3" is a smaller copy the Archive makes of "tape.mp3", not another recording.
  const plainStem = (n) => stem(n).replace(/_(?:\d{2,3}kb|vbr|sample)$/i, '');
  for (const f of files) { const k = plainStem(f.source === 'derivative' && typeof f.original === 'string' && AUDIO.test(f.original) ? f.original : f.name); if (!byStem.has(k)) byStem.set(k, []); byStem.get(k).push(f); }
  const best = new Map();
  for (const group of byStem.values()) {
    const original = group.find((f) => f.source === 'original') || group[0];
    const length = Math.max(...group.map((f) => secs(f.length)));
    if (length ? length < 600 : +original.size < 12e6) continue;
    const play = (PLAYS.test(original.name) && original) || group.filter((f) => PLAYS.test(f.name)).sort((a, b) => b.size - a.size)[0] || original;
    const r = readName(original.name, title, has);
    if (RADIO.test(r.title) || RADIO.test(original.name) || r.title.length < 6) continue;
    const rate = length ? Math.min(320, (+original.size * 8) / length / 1000) : 64;
    const old = best.get(r.title);
    // The same recording is often saved at several qualities: keep the best one.
    if (old && (old.rate > rate || (old.rate === rate && old.length >= length))) continue;
    best.set(r.title, { key: id + '/' + play.name, title: r.title, venue: r.venue, length: Math.round(length), rate });
  }
  return [...best.values()];
}
