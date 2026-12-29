// Some nights are not played in the app: the people who ran them sell the recordings, and the app sends people to their shop
// instead (data/shop.json). data/keptback.json says which nights. Their sets are left out of everything the app is given, so
// the list, the covers and the track lists hold nothing of them. What is kept is who played on the nights the shop sells, names
// and dates only, for the page that points there, and the sets' codes, so that an old link to one opens that page.

const count = (list, pick) => {
  const m = new Map();
  for (const s of list) for (const v of [].concat(pick(s) || [])) if (v) m.set(v, (m.get(v) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).map((x) => x[0]);
};

export function keepBack(sets, rule, shop) {
  if (!rule?.events?.length) return { shown: sets, kept: [], sold: null, nights: null };
  const re = (t) => (t ? new RegExp(t, 'i') : null), events = new Set(rule.events), title = re(rule.title), tags = re(rule.tags), links = re(rule.links);
  const places = (rule.places || []).map(([venue, city]) => [re(venue), city]), ok = new Set(rule.ok || []), items = shop?.items || [];
  // A night the shop sells is kept back whoever put it on: "Hangar 13 Tour Night" is a Hangar 13 tape, and it is on their shelves.
  const soldOn = new Map();
  for (const x of items) for (const d of x.n || []) for (const id of x.e || []) { if (!soldOn.has(d)) soldOn.set(d, new Set()); soldOn.get(d).add(id); }
  const sold = (s) => !!soldOn.get(s.date) && s.events.some((id) => soldOn.get(s.date).has(id));
  // An uploader's tags only count for a set that belongs to no night at all. Collectors put "Dizstruxshon" on everything.
  const loose = (s) => s.events.every((id) => id === 'other');
  // The address of the upload, or of another copy of it, can say what the title leaves out: /dizstruxshon-mark-eg-26082008/.
  const linked = (s) => !!links && [[0, s.key], ...(s.copies || s.alt || []), ...(s.was ? [s.was] : [])].some((c) => links.test(c[1] || ''));
  const isKept = (s) => !(ok.has(s.id) || ok.has(s.date)) && (s.events.some((id) => events.has(id)) || !!title?.test(s.title) || !!title?.test(s.arena || '') || places.some(([v, c]) => s.city === c && v.test(s.venue || ''))
    || sold(s) || linked(s) || (!!tags && loose(s) && tags.test((s.tags || []).join(' | '))));
  const shown = [], kept = [];
  for (const s of sets) (isKept(s) ? kept : shown).push(s);

  // Who played on the nights that are on sale, going by the tapes that were found.
  const byDay = new Map();
  for (const s of kept) if (s.confidence > 0 && s.date?.length === 10 && (sold(s) || s.events.some((id) => events.has(id)))) { if (!byDay.has(s.date)) byDay.set(s.date, []); byDay.get(s.date).push(s); }
  const place = (s) => (s.venue && s.city && !s.venue.includes(s.city) ? `${s.venue}, ${s.city}` : s.venue || s.city), real = (n) => n !== 'DJ Unknown';
  const nights = [];
  for (const [date, all] of [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const on = soldOn.get(date), list = on ? all.filter((s) => s.events.some((id) => on.has(id))) : [];
    if (!list.length) continue;
    nights.push({ date, sets: list.length, events: [...new Set(list.flatMap((s) => s.events))].filter((id) => on.has(id)), edition: count(list, (s) => s.edition)[0] || '',
      place: count(list.filter((s) => s.venue), place)[0] || count(list, (s) => s.city)[0] || '', djs: count(list, (s) => s.djs).filter(real).slice(0, 8), mcs: count(list, (s) => s.mcs).slice(0, 6) });
  }
  const who = {};
  for (const x of items) {
    if (!x.n?.length || !x.e?.length || x.g === 'single') continue;
    const list = x.n.flatMap((d) => byDay.get(d) || []).filter((s) => x.e.some((id) => s.events.includes(id)));
    if (list.length >= 3) who[x.s] = count(list, (s) => s.djs).filter(real).slice(0, 8); // one stray tape proves little
  }
  return { shown, kept, sold: rule.events, nights: { nights, who, gone: kept.map((s) => s.id).join('') } };
}
