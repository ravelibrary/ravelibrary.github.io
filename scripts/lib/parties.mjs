// One night, one name. Of thirty tapes from the same night one says "The Strings Of Life", another "TD The Strings of Life", a third
// "STRINGS OF LIFE" and a fourth nothing at all. They all get the name most of them give, written the way most of them write it.
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/&/g, ' and ').replace(/['’´`]/g, '')
  .replace(/\bnew years? eve\b|\bnew years?\b|\bnye\b/g, 'nye').replace(/\bx ?mas\b/g, 'christmas').replace(/\ball ?-?nighter\b/g, 'allnighter').replace(/\bb ?-?day\b/g, 'birthday').replace(/\bmill?enn?ium\b/g, 'millennium').replace(/\bburnin\b/g, 'burning').replace(/\bcomplusion\b/g, 'compulsion')
  .replace(/[^a-z0-9]+/g, ' ').trim();
// Rooms and halls, tapes and packs: they say which bit of the night it was, and not what the night was called.
const ROOM = /\b(?:the|a|td|technodrome|rollers?|sanctuary|warehouse|arena|room|tent|main|tape|pack|cd|vol(?:ume)?|pt ?\d?|part|side|set|special|party|bash|all night|oldskool|drum (?:and|n) bass|hardcore|jungle)\b/g;
const JUNK = /^(?:the|a|tour|\d* ?khz|\d* ?kbps|pa|hq|xx.*|unknown.*|keepin|collection|box|pack|dublado|footage|style|demo|promo|sat \d.*|rave|strings|legendary|the legendary|sign|tape ?\d*|untitled|live|full set|part ?\d*)$/;
const split = (e) => { const m = /^(\d{1,4})(?::\s*(.*))?$/.exec(e || ''); return m ? [m[1], m[2] || ''] : ['', e || '']; };
const shouted = (t) => /\p{Lu}{4}/u.test(t) && (t.match(/\p{Lu}/gu) || []).length > (t.match(/\p{Ll}/gu) || []).length;
// "II - The Standard Has Been Set" is Dreamscape 2 already, "NYE 2003" is New Year's Eve, and "(Hyperspace)" needs no brackets.
const nice = (name, no, year) => { let n = name.replace(/\s+/g, ' ').replace(/\s+(?=[,.!?])/g, '').replace(/\bb[ -]?day\b/gi, (m) => (m === 'BDAY' || m === 'B DAY' ? 'BIRTHDAY' : 'Birthday')).replace(/^(?:j ?\.?d\.? )?walker'?s? (?=birthday)/i, "JD Walker's ").trim();
  if (no) n = n.replace(/^(?:0*(\d{1,3})|([IVX]+))\s*[-–:.]\s*(?=\p{L})/u, (m, d) => (d && +d !== +no ? m : '')).replace(/^(\d{1,3})\s+(?=\p{L}{4})/u, (m, d) => (+d === +no ? '' : m));
  n = n.replace(/\s*\((?:the|a)?\s*\)?\s*$/i, '').replace(/^[([{"“”'\s-]+(?=[^)\]}]*$)|^\(([^()]*)\)$/, (m, x) => x ?? '').replace(/[\s,;:([{-]+$/, '').trim();
  return /^(?:nye?|new year'?s?(?: eve)?|new years? eve)$/i.test(year ? n.replace(new RegExp(`[\\s,-]+(?:${year}|'?${String(year).slice(2)})$`), '') : n) ? "New Year's Eve" : n; };

const keyOf = (name, year) => plain(name).replace(ROOM, ' ').replace(year ? new RegExp(`\\b(?:${year}|${String(year).slice(2)})\\b`, 'g') : /$^/, ' ').replace(/\s+/g, ' ').trim();

// spread: nights where a tape that says nothing gets the name too. isPlace: "Bagleys London" is where it was.
export function oneName(sets, { skip = () => false, spread = () => true, isPlace = () => false } = {}) {
  const nights = new Map(); let changed = 0;
  for (const s of sets) {
    if (s.edition) { // "Helter Skelter 97: 97" and "Universe 1993" only say the year again
      let [no, name] = split(s.edition); const y = String(s.year || '');
      if (y && (no === y || (no.length === 2 && no === y.slice(2) && +no > 86))) no = '';
      if (y && (name === y || name === y.slice(2) || name === `'${y.slice(2)}`)) name = '';
      if (JUNK.test(plain(name)) || (s.date?.length === 10 && /^vol(?:ume)?\.? ?\d+$/i.test(name))) name = '';
      name = nice(name, no, s.year); if (no && name === no) name = '';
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
    const name = [...best.forms].sort((a, b) => shouted(a[0]) - shouted(b[0]) || b[1] - a[1] || b[0].length - a[0].length)[0][0], words = new Set(key.split(' ')), place = isPlace(name, list);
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
