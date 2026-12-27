// Vision, Fever, Eclipse, Fusion: most countries have had a night out by each of those names, and a radio show, and now and then a rock
// band or a computer game. The ones we list are the raves in data/events.json, so a set that only shares the name does not belong there.
//
// A set counts as one of ours when anything at all ties it to that world: somebody on it who played other raves, a word or a tag like
// "hardcore" or "jungle", a hall we know that rave used, an uploader who posts rave tapes, or a night or a year we have other recordings
// of. With none of those it is a namesake: one that says it was live somewhere goes to "Other nights" under the name it gives, and the
// rest are marked as unsure. A name hardly anybody else has used (New Monkey, Klub DNA) is believed unless something speaks against it.

const RAVES = new Set(['yorkshire', 'northeast', 'hardcore']);
const WORDS = /hard ?-?core|\bjungl|\bo?ld ?-?skool|\bold ?school (?:hardcore|rave|jungle|breakbeat|d(?:nb|&b)|drum)|\brav(?:e|es|er|ers)\b|\bd ?(?:&|n|and|'n'|\+) ?b\b|\bdnb\b|drum ?(?:&|n|and|'n'|\+|') ?'?n? ?bass|break ?beat|m[aá]kina|\bdonk|\bbouncy\b|gabb[ea]r|\bhappy ?core|tape ?pack|\bside ?[ab12]\b|\bspeed garage\b|\bbassline\b/i;
const AFAR = /soul|funk|disco|r ?(?:&|n|'n'|and) ?b\b|hip ?-?hop|\brap\b|reggae|dance ?hall|\bsoca\b|latin|salsa|zouk|jazz|\brock\b|punk|goth|industrial|\bebm\b|ambient|chill|lounge|afro|\bedm\b|psy|\bgoa\b|\bpop\b|folk|world|podcast|radio|talk|news|deep|lo-?fi|\btrap\b|synth|new wave|indie|metal|minimal|progressive|melodic|big room|tech house/i; // styles from somewhere else
const NEAR = /\bhard|\btechno|\bbounce|\bbreaks\b|\bacid\b|\btrance\b|\bclub\b|\brave/i; // styles that at least could have been heard at one
const LIVE = /(?:(?<![A-Z](?=@[A-Z]))@+|\b(?:live|recorded)(?: live)? (?:at|in|from)\b|\bat (?=(?:the )?(?:club )?\p{Lu}))\s*(.+)$/u;
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*';
const WHEN = new RegExp(`[\\s\\-–|,([]*(?:\\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\\b|\\b\\d{1,2}(?:st|nd|rd|th)?[\\s./_-]*(?:of )?${MONTH}\\b|\\b${MONTH}[\\s./_'-]*\\d|\\b\\d{1,4}[._/-]\\d{1,2}[._/-]\\d{2,4}|\\b\\d{1,2} \\d{1,2} (?:19|20)?\\d\\d\\b|\\b(?:19|20)\\d\\d\\b|\\bnye\\b|\\bnew year|\\b(?:part|pt|cd)[\\s._]*\\d).*$`, 'i');
const day = (s) => (s.date?.length === 10 ? s.date : ''), number = (s) => /^(\d{1,3})(?=:|$)/.exec(s.edition || '')?.[1];
const add = (map, key, value) => (map.get(key) || map.set(key, new Set()).get(key)).add(value);

// Where a title says a set was played, without the date and the rest of what follows it.
export function placeIn(title) {
  let name = (LIVE.exec(title)?.[1] || '').replace(WHEN, '').replace(/[#*[(]?\s*free (?:download|dl)\b.*$/i, '').replace(/[\s\-–|,:([_"']+$/, '').trim();
  if (/\([^)]*$/.test(name)) name += ')';
  if (name.length > 60) name = name.slice(0, 60).replace(/[\s,]+\S*$/, '').replace(/[\s\-–|,:([_"']+$/, '');
  return /\p{L}{2}/u.test(name) ? name : '';
}

export function namesakes(sets, events) {
  const info = new Map(events.map((e) => [e.id, e])), isRave = (id) => RAVES.has(info.get(id)?.group), often = (id) => info.get(id).ambiguous || info.get(id).common;
  const scene = sets.filter((s) => s.confidence > 0 && s.events.some(isRave)), who = (s) => s.platform + '|' + (s.uploader || '').toLowerCase();
  const plainName = (s) => s.events.some((id) => isRave(id) && !often(id));
  // A tag counts when most of an upload's tags point the same way: plenty of radio shows list every style there is.
  const tagged = (s) => { const t = s.tags || [], yes = t.filter((x) => WORDS.test(x)).length; return yes > 0 && yes > t.filter((x) => AFAR.test(x)).length; };
  const says = (s) => WORDS.test(s.title) || (/\bmcs?\b/i.test(s.title) && !(s.year > 2003));
  const worded = new Map(scene.map((s) => [s, says(s) || tagged(s)]));
  // "The Colosseum, Stockton", "Coventry Eclipse": it gives the right town. In London or Manchester there have been others of the name since.
  const plainly = (t) => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), town = new Map(events.filter((e) => e.city && isRave(e.id)).map((e) => [e.id, new RegExp(`(?<![a-z])${plainly(e.city).replace(/[^a-z0-9 ]/g, '.')}(?![a-z])`)]));
  const atHome = (s) => !(s.year > 2012) && s.events.some((id) => town.has(id) && !(s.year > 2003 && /^(?:london|manchester|birmingham|glasgow|liverpool|leeds|sheffield|newcastle|nottingham|bristol|edinburgh)$/i.test(info.get(id).city)) && town.get(id).test(plainly(s.title)));
  const sure = new Map(events.filter((e) => e.sure).map((e) => [e.id, new RegExp(e.sure.join('|'), 'i')]));

  // Who is from that world: on the bill at two of its raves, or taped at one by more than one person. Names everybody uses prove nothing.
  const seen = new Map();
  for (const s of scene) if (plainName(s) && (worded.get(s) || (s.year && s.year <= 2000))) for (const x of [...s.djs, ...s.mcs]) {
    const p = seen.get(x) || seen.set(x, { at: new Set(), by: new Set(), n: 0 }).get(x);
    for (const id of s.events) p.at.add(id); p.by.add(who(s)); p.n++;
  }
  // Carl Cox and Tiësto play everywhere, so somebody counts only where raves are a good part of what we have of them.
  const every = new Map(), here = new Map();
  for (const s of sets) if (s.confidence > 0) for (const x of [...s.djs, ...s.mcs]) every.set(x, (every.get(x) || 0) + 1);
  for (const s of scene) for (const x of [...s.djs, ...s.mcs]) here.set(x, (here.get(x) || 0) + 1);
  const known = new Map([...seen].filter(([, p]) => p.at.size >= 2 || (p.n >= 3 && p.by.size >= 2)).map(([x]) => [x, here.get(x) / every.get(x)]));
  const fromHere = (s) => [...s.djs, ...s.mcs].some((x) => known.get(x) >= (s.year && s.year <= 2000 ? 0.1 : 0.3));
  const tied = new Set(scene.filter((s) => s.trusted || s.byHand || worded.get(s) || s.events.filter(isRave).length > 1 || s.events.some((id) => sure.get(id)?.test(s.title)) || atHome(s) || fromHere(s)));

  // Then the regulars of one rave, who may never have played another: two sets there that are ours for certain make the rest theirs too.
  const firm = (s) => s.trusted || s.byHand || says(s) || s.events.filter(isRave).length > 1 || fromHere(s); // more than a tag
  const regular = new Map();
  for (const s of tied) if (firm(s)) for (const id of s.events) if (isRave(id)) for (const x of [...s.djs, ...s.mcs]) add(regular, id + '|' + x, s.id);
  for (const s of scene) if (!tied.has(s) && s.events.some((id) => [...s.djs, ...s.mcs].some((x) => (regular.get(id + '|' + x)?.size || 0) >= 2))) tied.add(s);

  // Who posts rave tapes, and the nights, halls and years we have other tapes of.
  const all = new Map(), post = new Map(), nights = new Map(), halls = new Map(), years = new Map();
  for (const s of sets) all.set(who(s), (all.get(who(s)) || 0) + 1);
  for (const s of scene) {
    const p = post.get(who(s)) || post.set(who(s), { n: 0, tied: 0, at: new Set(), plain: new Set() }).get(who(s));
    p.n++; if (tied.has(s)) p.tied++;
    for (const id of s.events) {
      p.at.add(id); if (isRave(id) && !often(id)) p.plain.add(id); if (!tied.has(s) || !isRave(id)) continue;
      if (firm(s)) { if (day(s)) add(nights, id + s.date, s.id); if (number(s)) add(nights, id + '#' + number(s) + '/' + (s.year || ''), s.id); }
      if (s.venue) add(halls, id + '|' + s.venue, s.id); if (s.year) add(years, id + s.year, s.id);
    }
  }
  const count = (map, s, key) => Math.max(0, ...s.events.map((id) => map.get(id + key)?.size || 0));
  const keen = (s) => { const p = post.get(who(s)); return Boolean(s.uploader) && ((p.tied >= 4 && p.tied >= p.n * 0.5 && p.n >= all.get(who(s)) * 0.25) || (p.n >= 5 && p.plain.size >= 2 && p.n >= all.get(who(s)) * 0.6)); };
  const near = (s) => s.year && [s.year - 1, s.year, s.year + 1].reduce((n, y) => n + count(years, s, y), 0) >= 3;
  const lonely = (s) => { const p = post.get(who(s)); return Boolean(s.uploader) && !p.tied && p.n >= 3 && p.at.size === 1; }; // posts nothing else: his own show

  let moved = 0, unsure = 0;
  for (const s of scene) {
    if (tied.has(s) || keen(s) || (day(s) && count(nights, s, s.date)) || (number(s) && count(nights, s, '#' + number(s) + '/' + (s.year || '')) > 1) || (s.venue && count(halls, s, '|' + s.venue) > 1)) continue;
    if (s.year && s.year <= 1997 && count(years, s, s.year) >= (plainName(s) ? 3 : 25)) continue;
    if (plainName(s) && !lonely(s) && !((s.tags || []).length > 1 && !s.tags.some((t) => NEAR.test(t))) && (!s.year || near(s))) continue;
    s.namesake = true;
    const rest = s.events.filter((id) => !isRave(id)), other = s.events.map((id) => info.get(id)?.others?.find(([, says]) => new RegExp(says, 'i').test(s.title))?.[0]).find(Boolean), place = placeIn(s.title);
    if (rest.length) { s.events = rest; moved++; continue; }
    if (other || (place && s.djs.length)) { s.events = [other || 'other']; if (!other) s.edition = place; s.genres = []; s.confidence = 1; moved++; } else { s.confidence = 0; unsure++; }
  }
  return { moved, unsure };
}

// A tape that gives only its DJ and a date takes its night from another tape of that DJ on that date, but people play two places in a night.
// So the title must not have words left over that belong to neither the people, the date, the sound nor that night: "@ Ennenci, Napoli".
const FILLER = /\b(?:djs?|mcs?|live|sets?|liveset|mix|tapes?|pack|side|part|parte|pt|cd|disc|vol|volume|with|and|the|feat|featuring|ft|vs|b2b|rare|old|skool|school|oldskool|hardcore|happy|jungle|techno|house|trance|rave|drum|bass|dnb|full|hours?|hrs?|mins?|mp3|wav|remastered|recorded|recording|classics?|unknown|incomplete|on|at|in|of|from|pa|st|nd|rd|th|jan\w*|feb\w*|mar\w*|apr\w*|may|june?|july?|aug\w*|sept?\w*|oct\w*|nov\w*|dec\w*|mon\w*|tue\w*|wed\w*|thu\w*|fri\w*|sat\w*|sun\w*|\d+\w{0,2})\b/g;
const COMMON = new Set(['club', 'dance', 'night', 'festival', 'world', 'planet', 'the', 'love', 'nation', 'warehouse', 'trance', 'techno', 'hardcore', 'house', 'jungle', 'rave', 'music', 'party', 'hard', 'bass', 'drum', 'state', 'live']);
const low = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function saysElse(s, night, name) {
  const title = low(s.title), words = title.split(' ');
  if (low(name).split(' ').some((w) => w.length > 3 && !COMMON.has(w) && words.includes(w))) return false;
  const own = new Set(low(night.tapes.map((t) => [t.title, t.venue, t.city, t.edition].join(' ')).join(' ')).split(' ')), people = new Set([...s.djs, ...s.mcs].flatMap((n) => low(n).split(' ')));
  const over = title.replace(FILLER, ' ').split(/\s+/).filter((w) => w.length > 1 && !people.has(w) && !own.has(w));
  const both = s.djs.some((d) => night.djs.has(d)) && s.mcs.some((m) => night.mcs.has(m)); // the DJ and the MC are both right
  return over.length > (both && !placeIn(s.title) ? 2 : 0);
}
