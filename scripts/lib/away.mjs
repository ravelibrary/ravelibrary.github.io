// A night on tour. "Cream Amnesia Ibiza" wasn't in Liverpool, nor "Time Warp New York" in Mannheim: a night's own town only stands when the
// title gives no other. A town can be in a title for other reasons: "Dash Berlin", "Rotterdam Terror Corps", "Wigan Pier", "Ibiza Classics".
const plain = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BEFORE = /(?:\b(?:from|to|vs\.?|versus|meets|studio|ex|dj|mc|man|sounds? of(?: the)?|new|\d+ hours in|ft\.?|feat\.?|and|b2b|w\/?|with|little|sub|electric)\s*|[&+/]\s*|\bmichael\s+|['"‘“]\s*)$/i, WORDS = /^(?:phoenix|boom|nice|reading|bath|deal|split|ware)$/;
const AFTER = /^['’"”]?\s*(?:terror|corps|underground|nights?|rooms?|classics?|re-?union|tour|mix|edition|stage|takeover|trax|pier|anthems|bass|sounds?|street|square|bar|experience|weekend(?:er)?|sonica|memories|specials?|mania|style|house|techno|trance|massive|crew|posse|records?|recordings|fm|radio|zone|connection|express|all ?-?stars?|meets|vs\.?|versus|&|and|dj|mc|based|legends?|invasion|theme|vibes|summer mix|foam|marittima|impression|the midlands|\d{2,3}\.\d\s?fm)(?![\p{L}])/iu;
const PLACE = /(?:[,(@|–—-]\s*|\b(?:in|at|near|@)\s+)$/i, ENDS = /^\s*(?:$|[,()[\]|–—_-]|\d|(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|(?:pt|part|side|tape|cd|summer|winter|uk|usa|us|nl|be|de|russia|poland|spain|italy|live|belgium|germany|netherlands|holland|france|switzerland|austria|scotland|england|ireland|wales|australia|canada|japan)\b)/i;

// Countries, and how titles write them.
const LAND = Object.entries({ 'United States': 'usa|u\\.s\\.a\\.?|united states', 'United Kingdom': 'uk|united kingdom', Germany: 'germany|deutschland', Spain: 'spain|espana', Italy: 'italy|italia', Belgium: 'belgium|belgie', Netherlands: 'holland|netherlands|nederland',
  Poland: 'poland|polska', Austria: 'austria|osterreich', Brazil: 'brazil|brasil', Mexico: 'mexico(?! city)', 'Czech Republic': 'czech republic|czech(?=[)\\]])', China: 'china(?! white| moves| ?town)', Korea: '(?:south )?korea', 'Northern Ireland': '(?:northern|n\\.?) ireland', Ireland: 'ireland|eire' });
for (const n of 'France Japan Canada Australia Switzerland Argentina Portugal Greece Hungary Romania Bulgaria Serbia Croatia Slovenia Slovakia Russia Ukraine Sweden Norway Denmark Finland Estonia Latvia Lithuania Iceland Turkey Israel Lebanon Egypt Dubai Taiwan Thailand Singapore Malaysia Indonesia Philippines India Morocco Tunisia Cyprus Malta Andorra Luxembourg Peru Chile Colombia Uruguay Scotland Wales England'.split(' ')) LAND.push([n, n.toLowerCase()]);
LAND.push(['South Africa', 'south africa'], ['New Zealand', 'new zealand']);
const LANDS = LAND.map(([to, says]) => [to, new RegExp(`(?<![\\p{L}\\p{N}'’])(?:${says})(?![\\p{L}\\p{N}])`, 'giu')]), BRITAIN = new Set(['England', 'Scotland', 'Wales', 'Northern Ireland', 'United Kingdom']);
const NO_LAND = /(?:\b(?:v|vs|versus|and|n|of|from|to|feat|ft|featuring|dj|mc|miss|hardcore|techno|makina|trance|house|hard|bella|para|pour|radio|fm|fever|le|[nswe]\.?|north|south|east|west|new|(?<!\bin )the)\.?\s*|[&+*#]\s*)$/i;
const LAND_AS = /^['’]?s?\s*(?:v|vs|versus|mix|based|day|specials?|nights?|style|house|classics?|goes|crew|massive|connection|team|trance|techno|hardcore|makina|&|and|\/)(?![\p{L}\p{N}])/iu, LAND_ENDS = /^\s*(?:$|[,.;()[\]|–—_"'”’/-]|\d|(?:pt|part|side|tape|cd|live|set|for|by|tour|warm|after|closing|opening|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\b|@)/i;
const FILL = /^[\s'"“”’)\]!.]*(?:(?:white|black|festival|weekend(?:er)?|club|tour|label|party|on|in|the|open air|indoor|outdoor|world|goes|goes to|special|source of light|(?:19|20)\d\d|['’]\d\d)[\s'"“”’)\]-]*)*[\s,(["'“‘–—|@:-]*$/i;

// towns: how a town can be written -> its name. home: a night's own town. match: the events as the parser reads them. stays: towns that change nothing for a night.
export function away({ towns, home, match, stays = {}, lands = () => false, countries = {} }) {
  const list = [...towns.keys()].filter((t) => t === 'nyc' || (t.length > 3 && !lands(t) && !WORDS.test(t))).sort((a, b) => b.length - a.length);
  const all = new RegExp(`(?<![\\p{L}\\p{N}])(${list.map((t) => esc(t).replace(/ /g, '[\\s_]+')).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
  const said = new Map([...match].map((e) => [e.id, e.res.map((r) => r.source).filter((r) => !/\(\?[<=!]/.test(r)).join('|')]));
  const inTitle = (s, own, from = 0) => { // from: only a town behind this spot counts, and nothing but the end of the name may follow // the first town the title gives as the place it was
    const id = s.events[0], t = s.title.normalize('NFD').replace(/\p{M}/gu, '').replace(/_/g, ' '), names = plain([...s.djs, ...s.mcs].join(' ')).split(' '), night = said.get(id);
    for (const m of t.matchAll(all)) {
      const to = towns.get(plain(m[1])), before = t.slice(0, m.index), after = t.slice(m.index + m[1].length);
      if (!to || m.index < from || to === own || (stays[id] || []).includes(to) || BEFORE.test(before) || AFTER.test(after) || plain(m[1]).split(' ').every((w) => names.includes(w))) continue;
      if ((from ? /(?:@|\b(?:in|at|near))\s*$/i : PLACE).test(before) || ENDS.test(after) || (night && new RegExp(`(?:${night})[\\s,:@!.()-]*$`, 'i').test(before))) return to;
    }
    return '';
  };
  const says = (s, town) => (' ' + plain(s.title) + ' ').includes(` ${plain(town)} `);
  const elsewhere = (s) => { const own = home.get(s.events[0]); return own && !says(s, own) ? inTitle(s, own) : ''; }; // the town it really was in, or ''
  // "FAC51 The Haçienda @ The Warehouse Leeds": the title has it in another town than this one.
  elsewhere.clash = (s, town) => { if (!town || says(s, town)) return false; const to = inTitle(s, ''); return Boolean(to) && plain(to) !== plain(town) && !plain(town).startsWith(plain(to)); };
  // For a night without a town of its own: "Dj Mike E Block @ Banshee Manchester 1992". Only what stands behind the "@" counts.
  elsewhere.town = (s, from) => inTitle(s, '', from);
  // "Defqon.1 Australia 2012", "Homelands, Ireland, 1999", "Sensation White (Russia)": the country is all the title gives, and it isn't the night's own.
  const landOf = new Map(Object.entries(countries).flatMap(([land, list]) => list.map((t) => [t, land])));
  elsewhere.abroad = (s) => {
    const own = home.get(s.events[0]); if (!own || says(s, own)) return '';
    const here = landOf.get(own) || 'England', t = s.title.normalize('NFD').replace(/\p{M}/gu, '').replace(/_/g, ' '), names = plain([...s.djs, ...s.mcs].join(' ')).split(' ');
    const night = said.get(s.events[0]), n = night && new RegExp(night, 'i').exec(t), from = n ? n.index + n[0].length : -1, at = t.indexOf('@'); let found = '';
    for (const [to, res] of LANDS) for (const m of t.matchAll(res)) {
      if (to === here || (to === 'United Kingdom' && BRITAIN.has(here)) || (to === 'Ireland' && here === 'Northern Ireland' && own !== here)) return '';
      const before = t.slice(0, m.index), after = t.slice(m.index + m[0].length);
      if (found || NO_LAND.test(before) || LAND_AS.test(after) || plain(m[0]).split(' ').every((w) => names.includes(w))) continue;
      const straight = n && m.index >= from && FILL.test(t.slice(from, m.index)) && !(to === 'United Kingdom' && /\(\s*$/.test(before));
      if (straight || (to !== 'United Kingdom' && LAND_ENDS.test(after) && ((n && m.index >= from) || (at >= 0 && m.index > at) || (!n && at < 0 && /^[^\p{L}]*(?:mp3)?$/iu.test(after)) || /\bin\s+$/i.test(before)))) found = to;
    }
    return found;
  };
  return elsewhere;
}
