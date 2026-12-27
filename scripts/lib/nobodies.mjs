// A name that turns up once or twice in the whole library is somebody, or else it is the next few words of the title: "Micky Finn Pisces
// Memories @ The Edge", "OMEN Frankfurt Techno Classics", "HTID I Miss You". What speaks for a person: being called DJ or MC, standing in a
// list with others, "aka", an ordinary first name, more than one uploader who writes it, or opening the title the way "Somebody @ Somewhere"
// does. What speaks against: words like party, showcase and memories, a town at the end, or nothing between it and the person in front.

import { GIVEN } from './given.mjs';
import { PEOPLE } from './leftovers.mjs';

const NOUNS = new Set(`memories memory memorial classic classics anthem anthems session sessions sesion sesiones sessie showcase showcas label labels sublabels records recordings recording recorded rec music musik musica
  night nights nacht noche notte nuit soiree serata party parties fiesta festa fest festival rave raves raver ravers club clubs klub disco discoteca discotheque discotheek bar cafe lounge arena hall halle stadium stadion
  park beach strand castle hotel studio studios university school college academy theatre theater teatro cinema church warehouse factory fabrik palace palais centre center zentrum plaza square street road avenue lane
  hill valley quarry farm field forest island boat ship cruise camp camping terrace terrasse rooftop garden gardens room floor stage tent area zone world planet universe galaxy sanctuary leisure bowl rink
  tour birthday bday bash anniversary aniversario cumpleanos geburtstag jubilee reunion opening closing apertura inauguracion inaugurazione cierre clausura chiusura finale final special spezial edition edicion episode
  chapter volume vol part parte teil side lato cara tape tapes cassette kassette cinta cd disc vinyl vinyls set sets mix mixes megamix mixtape mixsession trancemix remix remixes remixed rework reworks reworked bootleg mashup
  medley playlist podcast radio fm tv stream streaming video live review recap highlights trailer interview talk show hosted presents presented welcomes invites meets versus supporting featuring including playing
  january february march april june july august september october november december enero febrero abril mayo junio julio agosto septiembre octubre noviembre diciembre gennaio febbraio marzo aprile maggio giugno luglio settembre
  ottobre dicembre januar februar juni juli oktober dezember monday tuesday wednesday thursday friday saturday sunday summer summertime winter spring autumn verano invierno sommer herbst
  showground hiphop promomix deephouse dance techno trance house hardcore jungle junglist garage dnb drum bass breaks breakbeat electro gabber hardstyle hardtek makina donk psytrance goa minimal progressive oldskool oldschool retro remember reggae dancehall dubstep grime
  ukg rap hiphop warfare domination experience revolution evolution tribute tributo homage homenaje hommage years year jahre jaar anos anni award awards winner winners contest competition clash championship championships
  weekender weekend holiday xmas christmas halloween easter pasqua nye valentine valentines carnival karneval parade best greatest top hits selection collection compilation archive archives original quality fase transicion
  exclusiva regalo edits edit track tracks tune tunes style styles vibes flavour flavours flavor lesson lessons enthusiasts legends allstars residents resident network programme program project? stories story chronicles journey
  journeys adventure adventures dream dreams dreaming invasion mission operation level levels limits edges heights land wonderland paradise heaven hell universe? nation nations unite unity united movement? massive gathering
  audio exclusive exclusiva cam livecam broadcast version extract extracts snippet clip full complete unknown unreleased rare lost promo demo dubplate dubplates business page birthday's bangers madness mayhem spotlight takeover rules pub`.split(/\s+/).filter((w) => !w.endsWith('?')));
const SMALL = new Set(`this that these those my your our their his her we you they is was were are be been it its what when where how why who whose once upon not no dont get let lets go goes going turn save feel feels make makes take takes
  come comes back to from for with without into out off over before after again forever never always only just more than every everybody everything all and or but if as at in on of by the an until while during looked like wake wide`.split(/\s+/));
const TAILS = new Set('remix remixes remixed exclusive retro classics classic set sets mix mixes playing special spezial edition promo demo original originals tape tapes session sessions sesion collection selection showcase birthday bash closing opening style part side vinyl vinyls live greatest best top hits years anos year resident residents label records recordings'.split(' '));
const STYLE = /(?:[\s-]+(?:techno|trance|house|hardcore|jungle|makina|minimal|electro|gabber|hardstyle|dnb|retro|oldskool|oldschool|remember|promo|demo|weekend|playing|mixes|set))+$/i;
const SURNAME = new Set('hall park street church hill lane field forest garden castle winter summer day friday monday sunday king power bolton holland york london paris chester lincoln kent preston derby hamilton boston houston austin washington england ireland french english german scott'.split(' '));
const PLACE = new Set('centre center university school college academy stadium theatre theater cinema hotel arena street road avenue square plaza rink bowl quarry beach club hall park warehouse studio studios building'.split(' '));
const JOINS = /^(?:e|en|et|y|und|and|an|with|w|feat|ft|vs|v|as|i|og|och|mit|con|avec|n)$/;
const plain = (t) => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const letters = (t) => plain(t).replace(/^(?:dj|mc) (?=\S)/, '').replace(/ /g, '');
const PERSON = '(?:d\\.?j\\.?|deejay|m\\.?c\\.?|voice|voce|vocalist)';
const CALLED = new RegExp(`(?<![\\p{L}\\p{N}])${PERSON}(?:['’*"]*s)?[\\s_.:"'“*-]*$`, 'iu'), AKA_BEFORE = /(?<!\p{L})(?:a\.?k\.?a\.?|alias)[\s_.:"'“(-]*$/iu, AKA_AFTER = /^[\s_"'”),-]*(?:a\.?k\.?a\.?|alias)(?!\p{L})/iu;
const LIST = '(?:[,&+/;•·]|(?<![\\p{L}\\p{N}])(?:b\\d?b|vs?\\.?|versus|and|und|et|y|e|n|x|feat\\.?|ft\\.?|featuring|with|w\\/|meets|mit|con|avec|by)(?![\\p{L}\\p{N}]))';
const LISTED_BEFORE = new RegExp(LIST + '[\\s"\'“(*_-]*$', 'iu'), LISTED_AFTER = new RegExp('^[\\s"\'”)*_.-]*(?:\\([^)]{1,30}\\)\\s*)?' + LIST, 'iu');
const PLAYED = /^[^\p{L}\p{N}@(&+,/|]*(?:\([^)]{1,30}\)\s*)?(?:['"“‘][^'"”’]{1,30}['"”’]\s*)?(?:[-–—]\s*)?(?:@|(?:re-?)?live\b|liveset\b|dj ?set\b|b\d?b\b|w\/|p\.?a\.?\b|at (?:the )?(?=["'“„]?\p{Lu}))/iu; // "Destruction Derby live @ ..."
const OPENS = /^[^\p{L}]*$/u, PLAYS = /^[\s"'”)*_.-]*(?:\([^)]{1,30}\)\s*)?(?:@|[-–—|:~]\s|[("“[]|live\b|liveset\b|dj ?set\b|d\.j\b|sets?\b|mix\b|promo\b|in the mix\b|p\.?a\.?\b|at\b|in\b|on\b|from\b|recorded\b|full\b|part\b|pt\b|$)/iu, DATED = /^[\s"'”)*_.,-]*(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day\b\s*)?\d/iu;

export function nobodies(sets, nameOf, listed, towns) {
  const known = new Set([...listed].map(letters)), changed = [], by = new Map(), roles = new Map(), ways = new Map(), who = (s) => s.platform + '|' + (s.uploader || '');
  for (const s of sets) if (s.confidence > 0) for (const role of ['djs', 'mcs']) for (const n of s[role]) {
    const k = letters(n), x = by.get(k) || by.set(k, { n: 0, who: new Set() }).get(k); x.n++; x.who.add(who(s));
    const r = roles.get(k) || roles.set(k, { djs: 0, mcs: 0 }).get(k); r[role]++; const w = ways.get(k) || ways.set(k, new Map()).get(k); w.set(n, (w.get(n) || 0) + 1);
  }
  const pairs = new Map(); for (const s of sets) if (s.confidence > 0) { const l = [...s.djs, ...s.mcs]; if (l.length > 1 && l.length < 13) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const k = [letters(l[i]), letters(l[j])].sort().join('|'); pairs.set(k, (pairs.get(k) || 0) + 1); } }
  const together = (a, b, least = 2) => (pairs.get([letters(a), letters(b)].sort().join('|')) || 0) >= least;
  const nightly = new Set([...new Set(sets.flatMap((s) => s.events))].map((id) => letters(nameOf(id))));
  const many = (n) => by.get(letters(n))?.n || 0, spelt = (n) => { const m = ways.get(letters(n)); return m ? [...m].sort((a, b) => b[1] - a[1])[0][0] : n; };
  const someone = (n, least = 8) => { const k = letters(n); return k.length > 1 && (known.has(k) || many(n) >= least); };
  // "Blast Simpson Rapid" is three MCs with nothing between them. They have to have been on together before: Dandy Jack is one man.
  const split = (words) => { if (!words.length) return []; for (let n = Math.min(3, words.length); n; n--) { const first = words.slice(0, n).join(' '); if (n === words.length && n > 1 && !known.has(letters(first))) continue; if (!someone(first, n > 1 ? 4 : 12) || SMALL.has(first) || NOUNS.has(first)) continue; const rest = split(words.slice(n)); if (rest) return [first, ...rest]; } return null; };

  for (const s of sets) for (const role of ['djs', 'mcs']) {
    if (!s[role].length) continue;
    const title = String(s.title || ''), low = title.toLowerCase(), uploader = letters(s.uploader), others = [...s.djs, ...s.mcs];
    const where = (n) => { const w = n.toLowerCase().match(/[\p{L}\p{N}]+/gu); if (!w) return null; return new RegExp(`(?<![\\p{L}\\p{N}])${w.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^\\p{L}\\p{N}]*')}(?![\\p{L}\\p{N}])`, 'u').exec(low); };
    const nights = s.events.filter((id) => id !== 'other').map((id) => plain(nameOf(id)).replace(/^(?:the|club) (?=\S)/, '')).filter((w) => w.length > 3);
    const first = (n) => others.some((o) => o !== n && someone(o, 5) && (where(o)?.index ?? 1e4) < (where(n)?.index ?? 0));
    // "(Paradiso)", "(Chemnitz)" behind the @, or an everyday word
    const single = (n) => {
      const k = plain(n), m = known.has(letters(n)) || letters(n) === uploader ? null : where(n); if (!m) return [n];
      const before = title.slice(0, m.index), after = title.slice(m.index + m[0].length); if (CALLED.test(before) || AKA_BEFORE.test(before)) return [n];
      if (/@.*[([]\s*$/.test(before) && /^\s*[)\]]/.test(after) && others.length > 1) return [];
      if ((towns.has(k) || NOUNS.has(k) || SMALL.has(k) || k === 'mr') && !(OPENS.test(before) && PLAYED.test(after)) && !(LISTED_BEFORE.test(before) && /[&+]\s*$/.test(before))) return [];
      return [n];
    };
    const judge = (n, again = 0) => {
      const words = plain(n).split(' '); if (words.length < 2) return again && (SMALL.has(words[0]) || NOUNS.has(words[0]) || words[0].length < 3) ? [] : [n];
      if (known.has(letters(n)) || PEOPLE.has(plain(n)) || letters(n) === uploader || (uploader.length > 4 && letters(n).length > 5 && uploader.includes(letters(n)))) return [n];
      const m = where(n); if (!m || /&/.test(n)) return [n];
      const before = title.slice(0, m.index), after = title.slice(m.index + m[0].length), called = CALLED.test(before), front = first(n);
      // "01-marcus vector-live at fuse", "Vertile I Defqon.1 2023 I Saturday I RED"
      const bare = n.replace(/[\s-]+live(?:[\s-]+(?:at|in|from|md|sbd|set|pa|sat|cable|bono|read.*))?$/i, '').replace(/ I$/, (x) => ((title.match(/ I(?= )/g) || []).length > 1 ? '' : x)); if (bare !== n && letters(bare).length > 2) return again ? [bare] : judge(bare, 1);
      if (AKA_BEFORE.test(before) || AKA_AFTER.test(after)) return [n];
      // "Ricky Le Roy e Francesconi", "Rascal an Kutski", "Sub Zero w'Harry Shotta"
      if (front && !called && /^(?:\p{L}+ |w['’])/iu.test(m[0]) && (JOINS.test(words[0]) || /^w['’]/i.test(n))) { const rest = n.replace(/^w['’]|^\S+\s+/i, ''); if (letters(rest).length > 2) return someone(rest, 3) ? [spelt(rest)] : again ? [rest] : judge(rest, 1); }
      { const two = /^(\p{L}{3,}) (?:e|y|en|et|und) (\p{L}{3,})$/u.exec(title.slice(m.index, m.index + m[0].length)); if (two && !called) return [two[1], two[2]].map((x) => (someone(x, 2) ? spelt(x) : x)); }
      if (/^hip hop$|^washington d c$/.test(words.join(' '))) return [];
      const parts = split(words); if (parts?.length > 1 && parts.slice(1).every((x, i) => together(parts[i], x, GIVEN.has(words[0]) && parts.length === 2 && /^\S+ \S+$/.test(title.slice(m.index, m.index + m[0].length)) ? 6 : 2))) return parts.map(spelt);
      const lead = OPENS.test(before) && !/^\W*\p{L}\p{Ll}* (?:is|was|are|to|me)\b/u.test(title), noun = words.filter((w) => NOUNS.has(w) || /^\d+$/.test(w)).length, small = SMALL.has(words[0]) || SMALL.has(words.at(-1)) || words.filter((w) => SMALL.has(w)).length > 1, town = towns.has(words.at(-1)) || (words.length > 2 && towns.has(words.slice(-2).join(' '))), whose = /^\S+['’`]s?\s/i.test(n);
      // "Tango Exclusive Remix", "Edition -Ghost": somebody we know, with a word of the title on either side.
      const trim = () => {
        const l = n.split(/[\s-]+/).filter(Boolean), no = (w) => NOUNS.has(letters(w)) || SMALL.has(letters(w)), out = (w) => NOUNS.has(plain(w)) || (lead && towns.has(plain(w)));
        while (l.length > 1 && (out(l.at(-1)) || (whose && l.length > 1))) l.pop(); if (/\s-\S/.test(n) || l.length > 2) while (l.length > 1 && NOUNS.has(plain(l[0]))) l.shift();
        const b = l.join(' ').replace(/['’`]s?$/i, ''); return letters(b) !== letters(n) && letters(b).length > 2 && !nightly.has(letters(b)) && !no(b) && (known.has(letters(b)) || someone(b, l.length > 1 ? 5 : 25)) && (l.length > 1 || whose || words.slice(1).every((w) => TAILS.has(w)) || words.slice(0, -1).every((w) => TAILS.has(w))) ? spelt(b) : '';
      };
      if (called) { // "DJ Banks Page", "DJ Flavio Pasqua"
        if (!noun && !town) return [n]; let base = n; while (/\s/.test(base) && (NOUNS.has(plain(base).split(' ').at(-1)) || towns.has(plain(base).split(' ').at(-1)))) base = base.replace(/[\s-]+[^\s-]+$/, ''); return [base !== n && someone(base, 3) ? spelt(base) : STYLE.test(n) && letters(n.replace(STYLE, '')).length > 2 ? n.replace(STYLE, '') : n];
      }
      const given = GIVEN.has(words[0]) || (words[0].length === 1 && words.length === 2 && words[1].length > 2 && words[0] !== 'a' && !JOINS.test(words[0]));
      if (lead && PLAYED.test(after) && !whose && noun < words.length && !(small && (noun || words.length > 2))) return [n];
      if (given && words.length === 2 && SURNAME.has(words[1]) && !/[@,]\s*$/.test(before)) return [n];
      if (words.length > 2 && PLACE.has(words.at(-1))) return []; // Marcus Garvey Centre
      if (lead && noun < words.length && !whose && !town && LISTED_AFTER.test(after)) return [n]; // "Ortim Cam & Cave Live"
      const base = trim(); if (base && (noun || small || town || whose)) return others.includes(base) ? [] : [base];
      if (given && !whose && !small) {
        if (!noun && !town) return [n]; if (words.length === 2 && !someone(words[0], 12)) return [n];
        const rest = n.split(/\s+/).filter((w) => !NOUNS.has(plain(w))).join(' '); if (/ \S\S/.test(rest)) return [rest];
      }
      if (front && noun === 1 && words.length === 2 && /(?:[&+]|(?<!\p{L})(?:b2b|vs?\.?))\s*$/iu.test(before) && !small && !whose && !town) return [n]; // "V Rocket & King Original"
      if (LISTED_BEFORE.test(before) && /^\s*(?:[@,&+]|$)/.test(after) && noun < 1 && !town && !/\s/.test(m[0])) return [n]; // "Djane Simone, Step-An @ ..."
      if (whose || small || town || noun) return [];
      if (LISTED_BEFORE.test(before) || LISTED_AFTER.test(after)) return [n];
      if (lead && nights.some((w) => plain(after).startsWith(w))) return [n]; // "Eliss D Fantazia Matchams"
      if (lead && (PLAYS.test(after) || (DATED.test(after) && !others.some((o) => o !== n && someone(o, 5))))) return [n];
      if (!front && /(?:\s[-–—|:]\s*|[:|@)\]]\s*|\d[\d\s./-]*)$/.test(before) && (PLAYS.test(after) || /^\s*[-–—|]/.test(after))) return [n];
      return [];
    };
    const now = s[role].flatMap((n) => (many(n) > 3 || (by.get(letters(n))?.who.size || 0) > 1 ? [n] : /[^\p{L}\p{N}]/u.test(n) ? judge(n) : single(n)));
    const uniq = [...new Set(now)]; if (uniq.join('|') !== s[role].join('|')) { changed.push([s, role, s[role], uniq]); s[role] = uniq; }
  }
  return changed;
}
