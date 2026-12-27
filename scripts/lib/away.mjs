// A night on tour. "Cream Amnesia Ibiza" wasn't in Liverpool, nor "Time Warp New York" in Mannheim: a night's own town only stands when the
// title gives no other. A town can be in a title for other reasons: "Dash Berlin", "Rotterdam Terror Corps", "Wigan Pier", "Ibiza Classics".
const plain = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BEFORE = /(?:\b(?:from|to|vs\.?|versus|meets|studio|ex|dj|mc|man|sounds? of(?: the)?|the new|\d+ hours in|ft\.?|feat\.?|and|b2b|w\/?|with|little|sub|electric)\s*|[&+/]\s*|\bmichael\s+|['"‘“]\s*)$/i, WORDS = /^(?:phoenix|boom|nice|reading|bath|deal|split|ware)$/;
const AFTER = /^['’"”]?\s*(?:terror|corps|underground|nights?|rooms?|classics?|re-?union|tour|mix|edition|stage|takeover|trax|pier|anthems|bass|sounds?|street|square|bar|experience|weekend(?:er)?|sonica|memories|specials?|mania|style|house|techno|trance|massive|crew|posse|records?|recordings|fm|radio|zone|connection|express|all ?-?stars?|meets|vs\.?|versus|&|and|dj|mc|based|legends?|invasion|theme|vibes|summer mix|foam|the midlands|\d{2,3}\.\d\s?fm)(?![\p{L}])/iu;
const PLACE = /(?:[,(@|–—-]\s*|\b(?:in|at|near|@)\s+)$/i, ENDS = /^\s*(?:$|[,()[\]|–—_-]|\d|(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|(?:pt|part|side|tape|cd|summer|winter|uk|usa|us|nl|be|de|russia|poland|spain|italy|live)\b)/i;

// towns: how a town can be written -> its name. home: a night's own town. match: the events as the parser reads them. stays: towns that change nothing for a night.
export function away({ towns, home, match, stays = {}, lands = () => false }) {
  const list = [...towns.keys()].filter((t) => t.length > 3 && !lands(t) && !WORDS.test(t)).sort((a, b) => b.length - a.length);
  const all = new RegExp(`(?<![\\p{L}\\p{N}])(${list.map((t) => esc(t).replace(/ /g, '[\\s_]+')).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
  const said = new Map([...match].map((e) => [e.id, e.res.map((r) => r.source).filter((r) => !/\(\?[<=!]/.test(r)).join('|')]));
  const inTitle = (s, own) => { // the first town the title gives as the place it was
    const id = s.events[0], t = s.title.normalize('NFD').replace(/\p{M}/gu, '').replace(/_/g, ' '), names = plain([...s.djs, ...s.mcs].join(' ')).split(' '), night = said.get(id);
    for (const m of t.matchAll(all)) {
      const to = towns.get(plain(m[1])), before = t.slice(0, m.index), after = t.slice(m.index + m[1].length);
      if (!to || to === own || (stays[id] || []).includes(to) || BEFORE.test(before) || AFTER.test(after) || plain(m[1]).split(' ').every((w) => names.includes(w))) continue;
      if (PLACE.test(before) || ENDS.test(after) || (night && new RegExp(`(?:${night})[\\s,:@!.()-]*$`, 'i').test(before))) return to;
    }
    return '';
  };
  const says = (s, town) => (' ' + plain(s.title) + ' ').includes(` ${plain(town)} `);
  const elsewhere = (s) => { const own = home.get(s.events[0]); return own && !says(s, own) ? inTitle(s, own) : ''; }; // the town it really was in, or ''
  // "FAC51 The Haçienda @ The Warehouse Leeds": the title has it in another town than this one.
  elsewhere.clash = (s, town) => { if (!town || says(s, town)) return false; const to = inTitle(s, ''); return Boolean(to) && plain(to) !== plain(town) && !plain(town).startsWith(plain(to)); };
  return elsewhere;
}
