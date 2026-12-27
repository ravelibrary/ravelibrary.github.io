// Words from the rest of a title that were left on somebody's name: "Maetrik-Live", "Yves Retro House", or "Jan Illusion" for DJ Jan at
// Illusion. They come off when what is left is somebody the library knows, or the uploader himself. A "name" that is nothing but a
// style of music or an occasion ("Melodic Techno", "Halloween Showcase"), or that ends the way a hall or a party does ("Pelican Club",
// "Heineken Thirst Tour", "Melkweg Amsterdam"), is nobody.

const DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day';
const TAIL = new RegExp(`(?:[\\s–-]+(?:live(?: ?(?:pa|set|mix))?|wmv|avi|mp3|mpe?g|flv|wav|playing|guestmix|showcase|promo|birthday|closing|opening|warm-?up|after-?hours?|cassette|tapes?|nr|vol|pt|pres|presents|meets|goes|early|late|mixes|new(?: years?)?|inverno|estate|primavera|autunno|r[eé]tro|house|techno|trance|hardstyle|progressive|makina|classics?|electro|jungle|vinyl|dance|hardcore|gabber|old ?-?s[ck](?:h?oo)l|psv|no(?=$)|${DAY})|-(?:sat|cable|dab|dvbc?|hsinc|stream))$`, 'iu');
const PLACE = /[\s'’–-]+(?:club|tour|events?|floor|stream|nights|(?<!new )years?|video|dvd|megamix|raves|podcast|open air|summer|winter|party|ibiza|berlin|london|amsterdam|manchester|(?:soundboard|hi-?res|digital|afm) audio)$/iu;
const WORDS = new Set(`retro house techno trance hardstyle progressive makina classic classics electro jungle vinyl dance disco hardcore gabber garage breaks breakbeat minimal acid
  psy goa hard deep funky melodic hypnotic heavy twisted urban dirty banging maximum future euphoric epic chill vintage freeform vocal uplifting old oldskool oldschool skool school dark tribal
  tech pure session sessions drum bass and happy bouncy uk us detroit chicago french dutch german italian latin afro nu new underground commercial real true mainstream industrial ecstatic remember
  world series plus showcase halloween hallowen xmas christmas easter flashback throwback yellow monday tuesday wednesday thursday friday saturday sunday mix sat eve year years`.split(/\s+/));
export const PEOPLE = new Set(['psy funky', 'liquid bass', 'dr trance', 'mike vinyl', 'jean no', 'vibe playing', 'tim progressive', 'new classic', 'ralf summer', 'pedro winter', 'miro von berlin', // and these do call themselves that
  'cannibal cooking club', 'bonito house club', 'le knight club', 'midi fight club', 'chicago social club', 's club', 'wild pitch club', 'rind retro club', 'otark breakfast club', 'rockit science club', 'jazz club']);
const plain = (t) => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const letters = (t) => plain(t).replace(/^(?:dj|mc) (?=\S)/, '').replace(/ /g, '');
const weekday = (date) => (date?.length === 10 ? new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }).toLowerCase() : '');

export function leftovers(sets, nameOf, listed) {
  const known = new Set([...listed].map(letters)), changed = [];
  for (const role of ['djs', 'mcs']) {
    const count = new Map(), ways = new Map(), many = (n) => count.get(letters(n)) || 0;
    for (const s of sets) for (const n of s[role]) {
      const k = letters(n), m = ways.get(k) || ways.set(k, new Map()).get(k); m.set(n, (m.get(n) || 0) + 1);
      if (s.confidence > 0) count.set(k, (count.get(k) || 0) + 1);
    }
    const spelt = (n) => { const m = ways.get(letters(n)); return m ? [...m].sort((a, b) => b[1] - a[1])[0][0] : n; };
    const isKnown = (base, n) => { const k = letters(base); return k.length >= 2 && (known.has(k) || (k.length >= 3 && many(base) >= Math.max(3, 2 * many(n)))); };
    for (const s of sets) {
      if (!s[role].length) continue;
      const title = plain(s.title), by = letters(s.uploader), nights = s.events.filter((id) => id !== 'other').map((id) => plain(nameOf(id)).replace(/^(?:the|club) (?=\S)/, '')).filter((n) => n.length >= 4);
      const now = s[role].flatMap((n) => {
        const k = letters(n), p = plain(n), words = p.split(' '); if (known.has(k) || many(n) > 9 || k === by || PEOPLE.has(p)) return [n];
        // "Dj Yves Club X" is DJ Yves, but "Ricci DJ Matis Club" is Ricci.
        const say = role === 'djs' ? 'dj ' : 'mc ', called = new RegExp(`(?:^|[^\\p{L}\\s.]\\s*)${say.trim()}[\\s_.]+${words[0]}`, 'iu').test(s.title), next = title.includes(say + p);
        if (/^(?:awards|theater|set) |^matis$/.test(p)) return []; // "MC Theater Amsterdam" is a hall, the DJ Awards a prize, and Ricci was DJ at the Matis
        for (const night of nights) for (const rest of [p.endsWith(' ' + night) && p.slice(0, -night.length - 1), p.startsWith(night + ' ') && p.slice(night.length + 1)]) if (rest && isKnown(rest, n)) return [spelt(rest)];
        if (words.length > 1 && many(n) <= 3 && PLACE.test(n)) {
          const rest = n.replace(PLACE, '').replace(PLACE, ''), town = /(?:ibiza|berlin|london|amsterdam|manchester)$/.test(p), safe = n.replace(/[^\p{L}\p{N}\s]/gu, '.');
          if (town && new RegExp(`,\\s*${safe}\\s*,|&\\s*${safe}`, 'iu').test(s.title)) return [n]; // "Darkfire, GFB Berlin, Lonely Freek"
          const his = called ? letters(rest).length > 1 : town ? (/ /.test(plain(rest)) && isKnown(rest, n)) || new RegExp(p + ' (?:sessions?|live week|set)\\b').test(title)
            : p.endsWith(' club') && ((letters(rest).length > 5 && isKnown(rest, n)) || new RegExp(p + ' (?:telepathy|achtermai|illusion|carat)\\b').test(title));
          return his ? [spelt(rest)] : [];
        }
        const off = (t) => {
          const m = TAIL.exec(t), w = m && plain(m[0]); if (!m || !m.index) return t;
          if (w === 'no' && !title.includes(p + ' mc')) return t; // "Tony Hall No Mc"
          if (w.endsWith('day') && w !== 'birthday' && weekday(s.date) !== w && !new RegExp(`${p} (?:night|morning|afternoon|evening|street|session|closing|opening|skool|party)`).test(title)) return t; // Phil Monday is a man
          return t.slice(0, m.index);
        };
        let base = n; for (let i = 0; i < 3; i++) base = off(base);
        if (words.length > 1 && words.every((w) => WORDS.has(w))) return next && base !== n && letters(base).length > 2 && !/^mix$| /.test(plain(base)) ? [spelt(base)] : [];
        if (!next && title.includes(p + ' party') && base !== n) return []; // "Magic Retro Party - Zolex"
        return base !== n && (isKnown(base, n) || (letters(base).length > 2 && letters(base) === by)) ? [spelt(base)] : [n];
      });
      const uniq = [...new Set(now)]; if (uniq.join('|') !== s[role].join('|')) { changed.push([s, role, s[role], uniq]); s[role] = uniq; }
    }
  }
  return changed;
}
