// The same person on the same day with something more in common (the hall, the party, who was on the mic, the length to the second) is
// the same night, whatever each uploader calls it: "Miss Kittin @ 'Pussyalarm II', 1040 (Leipzig)" beside "Miss Kittin @ 1040 Leipzig".
// Words that are in half the titles going, so having them in common says nothing.
const EVERYDAY = new Set(`live side part tape from with club clubs party parties festival classic classics vinyl techno house trance jungle drum bass hardcore
  recorded recording full first last only this that july june january february march april august september october november december janvier fevrier
  mars avril juin juillet aout septembre octobre novembre decembre januar februar marz mayo junio julio agosto septiembre octubre noviembre diciembre enero
  febrero marzo abril gennaio febbraio aprile maggio giugno luglio settembre ottobre dicembre friday saturday sunday monday tuesday wednesday thursday
  freitag samstag sonntag hour hours minutes night nights nacht notte noche nuit days opening closing after afterhours warm warmup main room stage arena floor essential radio show
  guest original remaster remastered version unknown unreleased tracklist download free music musik musica sound sounds system records recordings label tour world wide special edition
  volume disc audio video quality complete best years year anniversary birthday bday christmas xmas halloween easter event events official podcast session sessions
  mixtape mixed mixing deep tech progressive minimal electro acid rave raves raving skool oldskool oldschool school happy gabber hardstyle hard style breaks
  breakbeat garage dubstep digital analog cassette minidisc soundboard broadcast mixes presents present pres featuring feat versus back both sides start
  intro outro promo city town world hall centre center what when where have been they their there them will your more then than over into just like very much some please
  thanks thank united states kingdom america germany deutschland france spain espana italy italia belgium belgique belgie holland netherlands nederland poland polska japan england
  scotland ireland wales russia austria switzerland schweiz canada australia brazil brasil argentina mexico portugal greece hungary romania bulgaria serbia croatia
  slovenia slovakia czech republic sweden norway denmark finland turkey israel lebanon africa china india korea thailand singapore europe unofficial incomplete global transitions perfecto`.split(/\s+/));
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').replace(/ø/g, 'o');
const wordsOf = (t) => new Set((plain(t).replace(/\b10[ ./]40\b/g, '1040').match(/[a-z][a-z0-9]{3,}|\b[a-z]\d{2,}\b|\b\d{3,4}\b/g) || []).filter((w) => !/^(?:(?:19|20)\d\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\d+)$/.test(w))); // nor is "03APR26" a word
const squash = (t) => plain(t).replace(/[^a-z0-9]+/g, '');
const EVERYWHERE = /-(?:12-(?:2[4-7]|31)|01-01)$/; // everybody plays three places on New Year's Eve

// nameOf: a night's name by its id. towns: words that only say which town. notThat(id, set): the title says it isn't that night.
export function sameDay(sets, nameOf, towns, notThat) {
  const on = new Map(), words = new Map(), found = (id) => id.startsWith('a-'), joined = [];
  const says = (s) => {
    if (words.has(s)) return words.get(s);
    const people = wordsOf([...s.djs, ...s.mcs, s.uploader || ''].join(' ')), all = new Set([...wordsOf([s.title, s.venue, s.city].filter(Boolean).join(' '))].filter((w) => !EVERYDAY.has(w) && !people.has(w)));
    words.set(s, all); return all;
  };
  for (const s of sets) if (s.events[0] !== 'other' && s.confidence > 0 && s.date?.length === 10) for (const d of s.djs) { const k = s.date + '|' + d.toLowerCase(); if (!on.has(k)) on.set(k, []); on.get(k).push(s); }
  for (const s of sets) {
    if (s.date?.length !== 10 || !(s.events[0] === 'other' || found(s.events[0]))) continue;
    const near = new Set(s.djs.flatMap((d) => on.get(s.date + '|' + d.toLowerCase()) || [])); if (!near.size) continue;
    const mine = says(s), title = squash(s.title), nights = new Map();
    for (const o of near) {
      const id = o.events[0]; if (o === s || notThat(id, s)) continue;
      const n = nights.get(id) || nights.set(id, { hall: 0, town: 0, mic: 0, twin: 0, name: 0, from: o }).get(id);
      for (const w of mine) if (says(o).has(w)) { if (towns.has(w)) n.town = 1; else n.hall = 2; }
      if (s.mcs.some((m) => o.mcs.includes(m))) n.mic = EVERYWHERE.test(s.date) ? 1 : 2;
      if (s.duration > 600 && o.duration > 600 && Math.abs(s.duration - o.duration) <= 4) { n.twin = 3; n.from = o; }
    }
    for (const [id, n] of nights) {
      const k = squash(nameOf(id) || ''); if (k.length >= 5 && title.includes(k)) n.name = 2;
      const here = [...mine].filter((w) => towns.has(w)), there = [...says(n.from)].filter((w) => towns.has(w));
      if (here.length && there.length && !here.some((w) => there.includes(w)) && !n.hall && !n.name) n.mic = n.twin = 0; // the same people, in another town
      n.all = n.hall + n.mic + n.twin + n.name + n.town;
    }
    if (s.events[0] !== 'other') {
      // "Frankie Bones @ Amnesia" on the day he played Amnesia House
      const own = plain(nameOf(s.events[0]) || '').split(/[^a-z0-9]+/).filter((w) => w.length > 3);
      const [id, n] = [...nights].find(([k, x]) => !found(k) && own.length && x.hall && own.every((w) => plain(nameOf(k) || '').split(/[^a-z0-9]+/).includes(w))) || []; if (!id) continue;
      joined.push([s, n.from, n]); continue;
    }
    // The town on its own will do when the title has nothing else to go on: "Sven Väth - Live @ Plovdiv".
    if (![...mine].some((w) => !towns.has(w))) for (const n of nights.values()) if (n.town) n.all++;
    const best = [...nights].sort((a, b) => b[1].all - a[1].all || found(a[0]) - found(b[0])); if (!best.length || best[0][1].all < 2) continue;
    const [first, second] = best; if (second && second[1].all === first[1].all && found(second[0]) === found(first[0])) continue; // no telling which
    joined.push([s, first[1].from, first[1]]);
  }
  for (const [s, o] of joined) {
    const name = squash(nameOf(o.events[0]) || '');
    s.events = [...o.events]; s.edition = (s.edition || '').split(/:\s+/).filter((x) => { const k = squash(x); return k && k !== name && !(k.length > 4 && name.startsWith(k)) && k !== squash(s.city || o.city || '') && !(k.startsWith(name) && /^\d*$/.test(k.slice(name.length))); }).join(': ') || o.edition || null;
    s.city ||= o.city; s.venue ||= o.venue; if (!s.genres.length) s.genres = o.genres; s.confidence = Math.max(s.confidence, 1);
  }
  return joined;
}
