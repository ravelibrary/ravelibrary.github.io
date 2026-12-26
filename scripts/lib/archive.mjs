// Opens an Internet Archive item and lists each recording inside it as a set of its own.
// Big tape collections there hold hundreds of sets in one item, named in a handful of regular ways.
// Only names, lengths and links are read. The audio stays on the Internet Archive.

const AUDIO = /\.(?:mp3|m4a|mp4a|ogg|oga|opus|flac|wav|aiff?|aac|wma)$/i;
const PLAYS = /\.(?:mp3|m4a|aac)$/i;
const FILM = /\.(?:mp4|m4v)$/i;
const RADIO = /\b(?:fm|\w*radio\w*|\w+fm|ssl|hr3|clubnight|a state of trance|asot|global dj broadcast|trekstor|sunshine live|kiss ?100|resident nation|hardtraxx|evosonic|digitally imported|solid sounds|rinse|kool london|solid steel|essential mix|podcasts?|live ?stream|kiss 100|key 103|one in the jungle|bassdrive|breezeblock|peel session|jungletrain|green apple|bbc|1xtra|wbmx|studio (?:mix|set)|promo|demo (?:mix|tape)|interview|documentary)\b/i;

export const secs = (l) => { if (!l) return 0; const s = String(l); return s.includes(':') ? s.split(':').reduce((a, b) => a * 60 + +b, 0) : +s || 0; };
const stem = (n) => n.replace(/\.[a-z0-9]{2,5}$/i, '');
const squash = (s) => s.replace(/\s+/g, ' ').trim();
const people = (s) => squash(s.replace(/\bfeat\.?(?=\s)/ig, 'w/').replace(/\s*\[(?:part|pt)\.? ?(\d+)\]/i, ' Part $1'));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// 1993-XX-XX is just 1993, and 1990-01 is written "Jan 1990" so the parser reads it.
const realDate = (d) => { const t = String(d || '').replace(/-(?:xx|00|99)/ig, ''); const m = /^(\d{4})-(\d\d)$/.exec(t); return m && MON[m[2] - 1] ? MON[m[2] - 1] + ' ' + m[1] : t; };

// Event "Edition": long editions lose their bracketed subtitle so the parser can still read them.
function nightName(event, edition) {
  let ed = squash(String(edition || '').replace(/["'\u2018\u2019\u201C\u201D]/g, ''));
  if (ed.length > 38) ed = squash(ed.replace(/\s*\(.*$/, ''));
  return ed ? event + ' "' + ed.slice(0, 38).trim() + '"' : event;
}
const night = nightName;
const build = (who, ev, date, part, venue) => { let event = squash(String(ev || '').replace(/_ /g, ': ')).replace(/^[ ,]+/, ''); if (!event && venue) event = venue.split(',')[0]; if (event.split('(').length > event.split(')').length) event = event.replace(/\((?=[^)]*$)/, ''); return { title: squash(people(who) + ' @ ' + event + (date ? ' ' + realDate(date) : '') + (part ? ' ' + part : '')), venue: venue ? squash(venue).slice(0, 60) : '' }; };
const splitVenue = (s) => { const i = s.indexOf(', '); return i === -1 ? [s, ''] : [s.slice(0, i), s.slice(i + 2)]; };
const splitEdition = (s) => { const m = /^(.+?) - (.+)$/.exec(s); return m ? night(m[1], m[2]) : s; };

// Releases from the old tape trading scene, where the folder says nearly everything:
//   1994/VA-Live_At_Dreamscape_XIV_The_Halloween_Ball-29-10-8TAPE-1994-PiCKLE/402-jason_jay-live_at_dreamscape_xiv-pickle
//   Defqon/2014/Defqon_2014_(Gold)_-_Sequence_and_Ominous-STREAM-06-28-2014-iND_INT/01-defqon_2014_(gold)_-_...
const SOURCE = /^[([]?(?:\d{0,2}x?(?:tapes?|cds?|cdr|cdrs|dat|md|vinyl|lp|dvd|mc)|sbd|line|cable|sat|stream|web|fm|dab|dvbs?|repack|proper|rerip|int|mic|aud|audience|live|liveset|retail|promo|xx|bootleg|tape_repack|radio)[)\]]?$/i;
const MONTH_FIRST = /^(?:ind|talion|hsalive|hsa|twclive|twcmp3|twc|ptc|xds)/i; // these groups wrote 06-28 for 28 June
const AT = /(?:^|[-_]+)(?:recorded_)?(?:live(?:set)?|mix(?:ed)?(?:_and_live|_live)?)_?(?:at|@|from)_+/i;
const caps = (s) => (s === s.toLowerCase() ? s.replace(/(^|[\s(&])([a-z])/g, (x, a, b) => a + b.toUpperCase()) : s);
const words = (s) => squash(s.replace(/_/g, ' '));
function sceneName(folder, raw, has) {
  const m = /^(.+)-((?:19|20)\d\d|19[89]x|20[01]x)-([a-z0-9]{2,14})(?:[-_](?:int|rerip|proper|repack))*$/i.exec(folder);
  if (!m) return null;
  const year = /x/i.test(m[2]) ? '' : m[2];
  let body = m[1], a = '', b = '', month = '';
  body = body.replace(/[([]?\b(\d\d)-(\d\d)-(?:19|20)\d\d\b[)\]]?/, (x, p, q) => { a = p; b = q; return ''; });
  if (!a) body = body.replace(/-[([]?(\d\d)-(\d\d)[)\]]?(?=-|$)/, (x, p, q) => { a = p; b = q; return ''; });
  if (!a) body = body.replace(/-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?=-|$)/i, (x, p) => { month = p; return ''; });
  if (a && (MONTH_FIRST.test(m[3]) ? +a <= 12 : +b > 12)) [a, b] = [b, a];
  const date = year && a && +a > 0 && +a < 32 && +b > 0 && +b < 13 ? year + '-' + b + '-' + a : month && year ? month + ' ' + year : year;
  const bits = body.split('-').map((t) => t.replace(/^[_\s]+|[_\s]+$/g, '')).filter((t) => t && !SOURCE.test(t) && !/^(?:19|20)\d\d$/.test(t));
  if (!bits.length) return null;
  let who = '', night = '';
  const at = bits.findIndex((t) => AT.test(t));
  if (at !== -1) {
    const cut = AT.exec(bits[at]);
    who = [...bits.slice(0, at), bits[at].slice(0, cut.index)].filter(Boolean).join(' & ');
    night = bits[at].slice(cut.index + cut[0].length);
  } else if (bits.length > 1) {
    // "Nature_One_2011 - Mike_MH4_Live" puts the event first, "Hazz - Hardcore_Battle_3" the DJ.
    const eventFirst = /^va$/i.test(bits[0]) ? false : /(?:^|_)(?:19|20)\d\d(?:_|$)/.test(bits[0]) || (has(words(bits[0])) && !has(words(bits[1])));
    [night, who] = eventFirst ? [bits[0], bits[1]] : [bits.slice(1).join(' '), bits[0]];
  } else night = bits[0];
  // On a tape pack each file names its own DJ, and a tape shared by two is split between them.
  const file = raw.replace(/^\d{1,4}[-_. ]+/, '');
  const cut = file.search(AT);
  const own = words((cut > 0 ? file.slice(0, cut) : file.split(/-|_-_/)[0]).replace(/[-_]+$/, '')).replace(/-/g, ' & ');
  if (!who || /^va$/i.test(who) || (own.length > 1 && own.length < who.length && words(who).toLowerCase().includes(own.toLowerCase()))) who = own;
  who = caps(words(who).replace(/\s+(?:live|liveset|in the mix)$/i, ''));
  let event = caps(words(night).replace(/[([][A-Z]{2,5}\d{2,4}[)\]]/g, '').replace(/\b(?:19|20)\d\d\b/g, ' ').replace(/\s+(?:live|liveset|event)$/i, ''));
  event = squash(event.replace(/\s*\([^)]*$/, ''));
  if (!event || !who) return null;
  const w = event.split(' ');
  for (let i = 1; i <= Math.min(5, w.length); i++) if (has(w.slice(0, i).join(' '))) {
    const rest = w.slice(i).join(' ').replace(/^[(]([^()]*)[)]$/, '$1');
    if (rest && !/^(?:and|vs?|meets|&|with|\W)/i.test(rest)) event = nightName(w.slice(0, i).join(' '), rest);
    break;
  }
  const side = /side[_ ]?([ab])(?:\b|_)/i.exec(raw);
  return { title: squash(who + ' @ ' + event + (date ? ' ' + date : '') + (side ? ' Side ' + side[1].toUpperCase() : '')), venue: '', scene: true };
}

const DATE = '(\\d{4}(?:-(?:\\d\\d|xx))?(?:-(?:\\d\\d|xx))?)';

export function readName(file, itemTitle, has) {
  const parts = file.split('/');
  let raw = stem(parts.pop());
  const folders = parts;
  let m;

  if (folders.length) { const r = sceneName(folders[folders.length - 1], raw, has); if (r) return r; }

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

  // EXTREME - 1996.03.23-01 - Tom - side A: the club first, then the date, then the DJ if there is one
  m = /^(.+?) - (\d{4})\.(\d\d)\.(\d\d)(?:-\d\d)?(?: - (.+?))?(?: - side ([ab]))?$/i.exec(raw);
  if (m) {
    const club = { extreme: 'Club Extreme', illusion: 'Club Illusion', cherrymoon: 'Cherry Moon' }[m[1].toLowerCase()] || caps(m[1].toLowerCase());
    return { title: squash((m[5] ? people(m[5]) + ' @ ' : '') + club + ' ' + realDate(m[2] + '-' + m[3] + '-' + m[4]) + (m[6] ? ' Side ' + m[6].toUpperCase() : '')), venue: '' };
  }

  // Chris Liebing - 2004-03-05 - Awakenings, Amsterdam - Part 1
  m = /^(.+?) - (\d{4}-(?:\d\d|xx)-(?:\d\d|xx)) - (?:(?:live )?(?:at|@) )?(.+?)(?: - (Part \d+))?$/i.exec(raw);
  if (m && !/^\d+$/.test(m[1])) { const [ev, venue] = splitVenue(m[3]); return build(m[1], ev, m[2], m[4], venue); }

  // 92_02_21__Fantazia-Second Sight__Ellis Dee (B)
  m = /^(\d\d)_(\d\d|xx)_(\d\d|xx)__(.+?)__(.+)$/i.exec(raw);
  if (m) {
    const side = /\(([ab])\)\s*$/i.exec(m[5]);
    const e = /^(.+?)-(.+)$/.exec(m[4]);
    return build(m[5].replace(/\s*\([ab]\)\s*$/i, ''), e ? night(e[1], e[2]) : m[4], '19' + m[1] + '-' + m[2] + '-' + m[3], side ? 'Side ' + side[1].toUpperCase() : '');
  }

  // Everything else: the file's own name, with the folder or item it sits in filling in the event and date.
  let base = squash(raw.replace(/^\d{2,4}-(?=[A-Z])/, '').replace(/-(?:\d+kbps-)?KMA$/i, '').replace(/\+/g, ' ').replace(/_{1,}/g, ' ').replace(/\s*-?\s*ravetapes\.uk\s*/i, ' '));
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
  // A film of a night plays from the smaller copy the Archive makes for watching in a browser.
  const film = meta.metadata?.mediatype === 'movies' && (meta.files || []).filter((f) => FILM.test(f.name)).length * 2 > (meta.files || []).filter((f) => PLAYS.test(f.name)).length;
  const files = (meta.files || []).filter((f) => (film ? FILM : AUDIO).test(f.name));
  const byStem = new Map();
  // "tape_64kb.mp3" is a smaller copy the Archive makes of "tape.mp3", not another recording.
  const plainStem = (n) => stem(n).replace(/_(?:\d{2,3}kb|vbr|sample)$/i, '');
  for (const f of files) { const k = plainStem(f.source === 'derivative' && typeof f.original === 'string' && AUDIO.test(f.original) ? f.original : f.name); if (!byStem.has(k)) byStem.set(k, []); byStem.get(k).push(f); }
  const best = new Map();
  // An item called "Mickey Finn, Live at One Nation" that holds hundreds of tapes is really somebody's whole
  // collection, so its name says nothing about the other recordings and must not be lent to them.
  const mixed = (byStem.size > 8 && Boolean(has.dj && has.dj(title))) || (byStem.size > 60 && !(has.pack && has.pack(id)));
  for (const group of byStem.values()) {
    const original = group.find((f) => f.source === 'original') || group[0];
    const length = Math.max(...group.map((f) => secs(f.length)));
    if (length ? length < 600 : +original.size < 12e6) continue;
    const play = (film && (group.filter((f) => f.source === 'derivative').sort((a, b) => a.size - b.size)[0] || (+original.size < 3e9 && original))) || (PLAYS.test(original.name) && original) || group.filter((f) => PLAYS.test(f.name)).sort((a, b) => b.size - a.size)[0] || original;
    const r = readName(original.name, mixed ? '' : title, has);
    if (RADIO.test(r.title) || RADIO.test(original.name) || r.title.length < 6) continue;
    const rate = length ? Math.min(320, (+original.size * 8) / length / 1000) : 64;
    // Two files with one name in a tape release are its two sides, not two copies.
    const place = original.name.slice(0, original.name.lastIndexOf('/') + 1);
    if (r.scene) for (let n = 2; best.has(r.title) && best.get(r.title).place === place && n < 30; n++) r.title = r.title.replace(/ Part \d+$/, '') + ' Part ' + n;
    const old = best.get(r.title);
    // The same recording is often saved at several qualities: keep the best one.
    if (old && (old.rate > rate || (old.rate === rate && old.length >= length))) continue;
    best.set(r.title, { key: id + '/' + play.name, title: r.title, venue: r.venue, length: Math.round(length), rate, place });
  }
  const list = [...best.values()];
  list.mixed = mixed;
  return list;
}
