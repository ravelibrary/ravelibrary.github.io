// One night, one name. Of thirty tapes from the same night one says "The Strings Of Life", another "TD The Strings of Life", a third
// "STRINGS OF LIFE" and a fourth nothing at all. They all get the name most of them give, written the way most of them write it.
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/&/g, ' and ').replace(/['’´`]/g, '')
  .replace(/\bnew years? eve\b|\bnew years?\b|\bnye\b/g, 'nye').replace(/\bx ?mas\b/g, 'christmas').replace(/\ball ?-?nighter\b/g, 'allnighter').replace(/\bb ?-?day\b/g, 'birthday').replace(/\bmill?enn?ium\b/g, 'millennium').replace(/\bburnin\b/g, 'burning').replace(/\bcomplusion\b/g, 'compulsion')
  .replace(/[^a-z0-9]+/g, ' ').trim();
// Rooms and halls, tapes and packs: they say which bit of the night it was, and not what the night was called.
const ROOM = /\b(?:the|a|td|technodrome|rollers?|sanctuary|warehouse|arena|room|tent|main|tape|pack|cd|vol(?:ume)?|pt ?\d?|part|side|set|special|party|bash|all night|oldskool|drum (?:and|n) bass|hardcore|jungle)\b/g;
const JUNK = /^(?:the|a|tour|\d* ?khz|\d* ?kbps|pa|hq|xx.*|unknown.*|keepin|collection|box|pack|dublado|footage|style|demo|promo|sat \d.*|rave|strings|legendary|the legendary|sign|tape ?\d*|untitled|live|full set|part ?\d*|ltd|high quality|good quality|hq audio)$/;
const split = (e) => { const m = /^(\d{1,4})(?::\s*(.*))?$/.exec(e || ''); return m ? [m[1], m[2] || ''] : ['', e || '']; };
const shouted = (t) => /\p{Lu}{4}/u.test(t) && (t.match(/\p{Lu}/gu) || []).length > (t.match(/\p{Ll}/gu) || []).length;
// "II - The Standard Has Been Set" is Dreamscape 2 already, "NYE 2003" is New Year's Eve, and "(Hyperspace)" needs no brackets.
const nice = (name, no, year) => { let n = name.replace(/^(?:&|\+|presents?\b)?\s*[-–:]\s*(?=\p{L})/iu, '').replace(/\s+/g, ' ').replace(/\s+(?=[,.!?])/g, '').replace(/\bb[ -]?day\b/gi, (m) => (m === 'BDAY' || m === 'B DAY' ? 'BIRTHDAY' : 'Birthday')).replace(/^(?:j ?\.?d\.? )?walker'?s? (?=birthday)/i, "JD Walker's ").trim();
  if (no) n = n.replace(/^(?:0*(\d{1,3})\s*[-–:.]|[IVX]+(?:\s*[:.]|\s+[-–]|[-–](?=\s)))\s*(?=\p{L})/iu, (m, d) => (d && +d !== +no ? m : '')).replace(/^(\d{1,3})\s+(?=\p{L}{4})/u, (m, d) => (+d === +no ? '' : m));
  n = n.replace(/\s*\((?:the|a)?\s*\)?\s*$/i, '').replace(/^[([{"“”'\s-]+(?=[^)\]}]*$)|^\(([^()]*)\)$/, (m, x) => x ?? '').replace(/[\s,;:([{-]+$/, '').trim();
  return /^(?:nye?|new year'?s?(?: eve)?|new years? eve)$/i.test(year ? n.replace(new RegExp(`[\\s,-]+(?:${year}|'?${String(year).slice(2)})$`), '') : n) ? "New Year's Eve" : n; };

// Our own words for a night are taken out of the title before the party's name is read, so what is left can stop half way: "The United
// Colours of" (One Nation), "The Hypnotic World Of" (Fibre Optic), "In The" (Sun). The rest of it is in the title, or on another tape.
const HANGS = /(?:^|\s)(?:the|of|in|at|to|and|through|with|for|a|an|vs\.?|by|from|into|presents?|has|meets(?: the)?|[&@+])$/i;
const STOPS = /^(?:\d{1,2}(?:st|nd|rd|th)?|(?:19|20)\d\d|(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|(?:mon|tues|wednes|thurs|fri|satur)day|(?:part|pt|side|tape|cd|volume|vol|live|dj|mc|w\/|ft|feat|b2b|at|compilation|comp|box|\d+k?bps)\.?)$/i;
const letters = (t) => t.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
function rest(name, title) { // the words that come straight after it in the title
  const want = letters(name), t = title.replace(/_/g, ' '); if (want.length < 4) return '';
  for (let i = 0; i < t.length; i++) {
    if (i && /[\p{L}\p{N}]/u.test(t[i - 1])) continue;
    let j = i, got = ''; while (j < t.length && got.length < want.length) got += letters(t[j++]);
    if (got !== want || !/[\p{L}\p{N}&@+]/u.test(t[i])) continue;
    const after = /^(\s+)([^"“”()[\]|~@/,.:;–—-]+)/.exec(t.slice(j)); if (!after) continue;
    const words = []; for (const w of after[2].split(/\s+/)) { if (!w) continue; if (STOPS.test(w) && !(!words.length && /^(?:19|20)\d\d$/.test(w))) break; words.push(w.replace(/^['’‘]+|['’‘]+$/g, '')); if (/['’]$/.test(w) || /^(?:19|20)\d\d$/.test(words[0]) || words.length > 5) break; }
    while (words.length && HANGS.test(' ' + words.at(-1))) words.pop();
    if (words.length) return words.join(' ');
  }
  return '';
}
const fitting = (word, name) => (shouted(word) && !shouted(name) ? word.toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase()) : word);
export const hangs = (name) => HANGS.test(name) && !/^live is live$|\bstand by$|\brec(?:k|on|ko)*ned with$/i.test(name);
function own(name, title, night) { // "The History of Amnesia House The Edge Coventry" ends with the night's own name
  let r = rest(name, title); if (!r) return ''; const w = r.split(' '), n = letters(night || ''); let got = '';
  for (let i = 0; n && i < w.length; i++) { got += letters(w[i]); if (got === n || got === n.replace(/^the/, '')) { r = w.slice(0, i + 1).join(' '); break; } }
  return `${name} ${fitting(r, name)}`;
}
function whole(name, title, longer, night) {
  const mine = own(name, title, night); if (mine) return mine;
  const k = plain(name) + ' ', other = [...longer].filter(([n]) => plain(n).startsWith(k)).sort((a, b) => b[1] - a[1])[0]; if (other) return other[0];
  let n = name; while (HANGS.test(n)) n = n.replace(HANGS, '').replace(/[\s,;:([{–-]+$/, ''); return n;
}

const keyOf = (name, year) => plain(name).replace(ROOM, ' ').replace(year ? new RegExp(`\\b(?:${year}|${String(year).slice(2)})\\b`, 'g') : /$^/, ' ').replace(/\s+/g, ' ').trim();

// Who put a file about, which side of the tape it was, what sort of recording: "live-cable-08-17-2002-mim", "(Lato A)", "FM broadcast".
const TAGS = /^(?:razorator|talion|xds|mim|goosebumpers|1real|e\.?u\.?a|(?:cd|dvd|disc|disk|lato|cara|side|tape)[ .-]*(?:\d+|[ab]|[ivx]+)|pt\d|side ?-?[ab]|(?:side|lato|cara|tape) \w+ (?:side|lato|cara) [ab]|\d{2,3} ?bpm|bpm|net|has|td|uni|mid|a[nñ]o|the best(?: of)?|best(?: of)?|present(?:s|ed)?|live|live (?:at|@|in|from|on)|(?:the |a )?(?:club|night|party|sessions?|evening)|side|full|frankfurt am|recorded|recordings?|meets.*)$/i;
const SIDE = /(?:\s*[-–(,:]?\s*\b(?:side|lato|cara|tape ?\d*|cd ?\d*)\s*-?\s*[ab12]\)?|(?<=\s(?:\d{2,4}|\d))\s+\(?[ab]\)?)$/i;
const ARCHIVED = /\b(?:mixes|tapes?) (?:archives?|collection|library)\b|\brave library online\b|\bdjmixes collection\b|^collection \d+$/i;

// spread: nights where a tape that says nothing gets the name too. isPlace: "Bagleys London" is where it was; moved: put it there. called: names we know, night by night.
export function oneName(sets, { skip = () => false, spread = () => true, isPlace = () => false, moved = () => {}, isTown = () => false, called = {}, named = new Map() } = {}) {
  const nights = new Map(), whole_ = new Map(); let changed = 0;
  for (const s of sets) { let [, n] = split(s.edition); if (n && hangs(n)) n = own(n, s.title || '', named.get(s.events[0])); if (n) { const m = whole_.get(s.events[0]) || whole_.set(s.events[0], new Map()).get(s.events[0]); m.set(n, (m.get(n) || 0) + 1); } }
  for (const s of sets) {
    if (s.edition) { // "Helter Skelter 97: 97" and "Universe 1993" only say the year again
      let [no, name] = split(s.edition); const y = String(s.year || ''), id = s.events[0], other = id === 'other';
      if (y && (no === y || (no.length === 2 && no === y.slice(2) && +no > 86))) no = '';
      if (y && (name === y || name === y.slice(2) || name === `'${y.slice(2)}`)) name = '';
      name = called[id]?.[name] ?? name;
      name = (other ? name.replace(/\s*[-–(,:]?\s*\b(?:side|lato|cara)\s*-?\s*[ab12]\)?$/i, '').replace(/:\s*live (?:at|@|in|from)$/i, '').replace(/[\s,-]*\b(?:tape|cd|disc|disk|side)\s*:\s*\d+$/i, '') : name.replace(SIDE, '')).trim();
      if (hangs(name) && !/^(?:live|presents?)\b/i.test(name)) name = whole(name, s.title || '', whole_.get(id) || [], named.get(id));
      name = called[id]?.[name] ?? name;
      if (JUNK.test(plain(name)) || (s.date?.length === 10 && /^vol(?:ume)?\.? ?\d+$/i.test(name))) name = '';
      if (other ? /^(?:razorator|talion|xds|mim|goosebumpers|live (?:at|@|in|from|on)|presents?)$/i.test(name) || ARCHIVED.test(name) : TAGS.test(name)) name = '';
      if (name && !other && isPlace(name, [s])) { moved(s, name); name = ''; }
      // "Tabasco: Florence" is a club in Florence, and "O2 Academy, Oxford: Oxford" says it twice.
      if (other) { const m = /^(?!\d+: )(.{3,}?): (.{2,})$/.exec(name); if (m && isTown(m[2])) { moved(s, m[2]); name = m[1]; } else if (m && plain(m[2]).length > 2 && ` ${plain(m[1])} `.includes(` ${plain(m[2])} `)) name = m[1]; }
      name = nice(name, no, s.year); name = called[id]?.[name] ?? name; if (no && name === no) name = '';
      const e = [no, name].filter(Boolean).join(': ') || null; if (e !== s.edition) { s.edition = e; changed++; }
    }
    if (s.date?.length !== 10 || s.events[0] === 'other' || skip(s.events[0])) continue;
    const k = s.events[0] + '|' + s.date; if (!nights.has(k)) nights.set(k, []); nights.get(k).push(s);
  }
  for (const list of nights.values()) {
    if (list.length < 2) continue;
    const votes = new Map();
    for (const s of list) { const [, name] = split(s.edition); if (!name) continue; const key = keyOf(name, s.year); if (key.length < 3) continue;
      const v = votes.get(key) || votes.set(key, { n: 0, forms: new Map(), by: new Set() }).get(key); v.n++; v.by.add((s.uploader || '').toLowerCase()); v.forms.set(name, (v.forms.get(name) || 0) + 1); }
    if (!votes.size) continue;
    const all = [...votes.values()].reduce((a, v) => a + v.n, 0); let [key, best] = [...votes].sort((a, b) => b[1].n - a[1].n || b[1].by.size - a[1].by.size)[0];
    if (best.n < 2 || best.n < all * 0.5) continue;
    // "TNT Birthday" says more than "Birthday Bash", when enough of them do.
    { const w = key.split(' '), more = [...votes].filter(([k, v]) => k !== key && v.n > 1 && v.n >= best.n * 0.4 && w.every((x) => k.split(' ').includes(x))).sort((a, b) => b[1].n - a[1].n)[0]; if (more) [key, best] = more; }
    const every = spread(list[0].events[0]) && best.by.size > 1 && !/^(?:festival|der|weekend|special|showcase|reunion|the reunion|club|open air)$/i.test(key);
    // The name most of them give, in small letters where anybody wrote it that way, and without the room if anybody left that out.
    const forms = [...best.forms.keys()].map(letters), cut = (n) => forms.some((f) => f.length > letters(n).length && f.length < letters(n).length + 6 && f.startsWith(letters(n)));
    const name = [...best.forms].sort((a, b) => cut(a[0]) - cut(b[0]) || shouted(a[0]) - shouted(b[0]) || b[1] - a[1] || b[0].length - a[0].length)[0][0], words = new Set(key.split(' ')), place = isPlace(name, list);
    if (place) continue;
    for (const s of list) {
      const [no, had] = split(s.edition); if (had === name || (!had && !every)) continue;
      const mine = keyOf(had, s.year), w = mine.split(' ').filter(Boolean);
      if (had && mine !== key && !(w.length && (w.every((x) => words.has(x)) || [...words].every((x) => w.includes(x))))) continue; // another party on the same day, or a room of its own
      s.edition = [no, name].filter(Boolean).join(': '); changed++;
    }
  }
  return changed;
}
