// Titles that say too little on their own ("Dreamscape 05", "DJ Brisk The Edge", "Sidewinder UK Collection Vol 16") stay hidden, unless something
// else speaks for them: somebody on it whom other people have taped at that night again and again, a day we have from other people, or an
// uploader we have looked through, who posts tapes of these nights and nothing else (data/sources.json, "believed").
const FILLER = /\b(?:djs?|mcs?|live|sets?|liveset|tapes?|pack|side|part|parte|pt|cd|dis[ck]|vol|volume|with|w|and|the|feat|featuring|ft|vs|b2b|b2|rare|old|skool|school|oldskool|hardcore|happy|jungle|techno|house|trance|rave|drum|bass|dnb|full|hours?|hrs?|mins?|mp3|wav|wmv|remastered|recorded|recording|unknown|incomplete|on|at|in|of|from|pa|jan\w*|feb\w*|mar|march|apr\w*|may|june?|july?|aug\w*|sept?\w*|oct\w*|nov|november|dec\w*|mon\w*day|tue\w*|wed\w*|thu\w*|fri\w*|sat\w*|sun\w*|birthday|bday|nye|xmas|christmas|new|years?|eve|halloween|reunion|anniversary|event|room|main|arena|stage|video|vhs|dvd|club|night|party|special|all ?nighter|all|uk|garage|bonus|residents?|after ?club|after|k7|face|early|great|original|\w|\d+\w{0,2}|i{2,3}|iv|vi{0,3}|ix|xi{0,3})\b/g;
const flat = (t) => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const out = (text, words) => ` ${text} `.split(` ${words} `).join('  ').trim();
// Names that are found by accident in all sorts of titles: rap, kid, vibes.
const EASY = new Set(['dj rap', 'rap', 'dj kid', 'kid', 'dj unknown', 'unknown', 'seduction', 'vibes']);
const THERE = /@|\b(?:live )?(?:at|from)\b/i;
const HOLIDAY = /-(?:12-(?:2[3-7]|3[01])|01-01)$/;
// What a collector writes on something he put together himself.
const HOMELY = /\b(?:stylee?|lock ?down|promo\w*|tribute|rewind|track ?(?:ids?|names)|tension|live ?stream\w*|quarantine|mash ?up|my (?:set|mix)|re-?mix(?:ed|es)?|mega ?mix|podcast|requests?|imagined|interview|documentary|countdown|special squad|cd release|collaboration|selections|decade of dance|kidz on didz|revisited|minutes of|challenge|years vol|history)\b|^\W*colosseum classics\W*$/i;

export function believing(list = []) {
  const who = new Map(list.map((x) => { const [platform, by, nights] = x.toLowerCase().split('|'); return [platform + '|' + by, nights ? new Set(nights.split(',')) : null]; }));
  // nights: which ones it would go under. Some people are only believed about one or two.
  return (platform, by, title, nights) => { const only = who.get(platform + '|' + String(by || '').toLowerCase()); return only !== undefined && !HOMELY.test(title) && (only === null || Boolean(nights?.some((id) => only.has(id)))); };
}

export function vouch(sets, { events, known, ownMix, believed }) {
  const info = new Map(events.filter((e) => e.group !== 'radio' && !e.auto).map((e) => [e.id, e])), often = (id) => info.get(id).ambiguous || info.get(id).common, by = (s) => s.platform + '|' + String(s.uploader || '').toLowerCase();
  const played = new Map(), days = new Map(), at = (map, k) => map.get(k) || map.set(k, new Map()).get(k);
  for (const s of sets) if (s.confidence > 0) for (const id of s.events) if (info.has(id)) {
    for (const n of [...s.djs, ...s.mcs]) { const m = at(played, id + '|' + n.toLowerCase()); m.set(by(s), (m.get(by(s)) || 0) + 1); }
    if (s.date?.length === 10) at(days, id + '|' + s.date).set(by(s), 1);
  }
  const others = (map, k, s) => [...(map.get(k) || [])].reduce((n, [u, x]) => n + (u === by(s) ? 0 : x), 0);
  let count = 0;
  for (const s of sets) {
    if (s.confidence !== 0) continue;
    const ids = s.events.filter((id) => info.has(id)); if (!ids.length) continue;
    if (believed(s.platform, s.uploader, s.title, ids)) { s.confidence = 1; count++; continue; }
    if (ownMix.test(s.title) || (s.year && s.duration && s.duration < 600)) continue;
    const clear = ids.filter((id) => !often(id)), late = s.year > 2012, names = [...s.djs, ...s.mcs].map((n) => n.toLowerCase());
    if (s.platform === 'odysee' && !clear.length) continue;
    let left = flat(s.title); for (const n of [...names].sort((a, b) => b.length - a.length)) left = out(left, flat(n)); for (const id of ids) for (const w of flat(info.get(id).name).split(' ')) { left = out(left, w); left = out(left, w + 's'); }
    const over = left.replace(FILLER, ' ').split(/\s+/).filter((w) => w.length > 1).length;
    const meant = (n) => !EASY.has(n) || (over === 0 && THERE.test(s.title)) || new RegExp('\\bdj ' + n.replace(/^dj /, '') + '\\b', 'i').test(s.title);
    const regular = names.some((n) => meant(n) && ids.some((id) => others(played, id + '|' + n, s) >= 5));
    const day = s.date?.length === 10 && ([0, 5, 6].includes(new Date(s.date + 'T12:00Z').getUTCDay()) || HOLIDAY.test(s.date)) && (!names.length || names.some((n) => known.has(n))) ? Math.max(0, ...(clear.length ? clear : ids).map((id) => others(days, id + '|' + s.date, s))) : 0;
    if ((regular && (clear.length ? over < 2 : over === 0 && !late)) || (clear.length ? day > 0 && over < 4 : day > 1 && !late && over < 2)) { s.confidence = 1; count++; }
  }
  return count;
}
