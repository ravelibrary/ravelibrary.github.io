// Some titles were cut down long after the upload ("Dougal", "Replaced 12"), and the page's address still has the first one:
// /mark-smith51/dougal-slammin-vinyl-nye-2004/. When everything the title says is at the front of the address, what comes after it
// is put back.
const flat = (t) => String(t || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/&amp;/g, ' ').replace(/['’´`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const EMPTY = /^\W*replaced?\W*\d{0,3}\W*$/i;
const cased = (w) => (/^(?:htid|nye|nec|uk|mc|dj|eg|jb|ss|ec|ufo)$/.test(w) ? w.toUpperCase() : /^(?:b2b|vs|and|at|in|the|to|of|on|with|ft|feat|n)$/.test(w) || /^\d/.test(w) ? w : w[0].toUpperCase() + w.slice(1));

// names: everybody we know. Two people who play together lose their "&" in an address: force-styles, sy-unknown.
export function addressBook(names) {
  const known = new Map();
  for (const n of names) { const f = flat(n); if (f.includes(' ') || /[^\w ]/.test(n)) { const k = f.replace(/ /g, '-'); if (k.length > 3 && !known.has(k)) known.set(k, n); const j = f.replace(/ /g, ''); if (j.length > 4 && /[^\w ]/.test(n) && !known.has(j)) known.set(j, n); } } // Squad-E is "squade" there
  const all = [...known.keys()].filter((k) => k.includes('-') || k.length > 4).sort((a, b) => b.length - a.length);
  const re = all.length ? new RegExp(`(?<![a-z0-9])(?:${all.join('|')})(?![a-z0-9])`, 'g') : null;
  const written = (words) => (re ? words.join('-').replace(re, (m) => '\u0001' + known.get(m).replace(/-/g, '\u0002') + '\u0001') : words.join('-')).split('\u0001').map((x, i) => (i % 2 ? x.replace(/\u0002/g, '-') : x.split('-').filter(Boolean).map(cased).join(' '))).filter(Boolean).join(' ');
  return function fuller(title, key) {
    // ...-20221126-180000 at the end is only when somebody pressed the button.
    const slug = decodeURIComponent(String(key).replace(/\/+$/, '').split('/').pop() || '').replace(/-20[12]\d[01]\d[0-3]\d-\d{4}(?:\d\d)?$/, ''), words = flat(slug.replace(/[-_]+/g, ' ')).split(' ').filter(Boolean);
    if (words.length < 2) return null;
    if (EMPTY.test(title)) return written(words);
    const said = flat(title).replace(/ /g, ''); if (!said) return null;
    let i = 0, had = ''; while (i < words.length && had.length < said.length) had += words[i++];
    if (had !== said) return null;
    const rest = words.slice(i); if (rest.join('').length < 4 || rest.every((w) => /^(?:\d{1,3}|part|pt|side|mix|live|set|dj)$/.test(w))) return null;
    return `${title.trim()} - ${written(rest)}`;
  };
}
