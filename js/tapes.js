// How the list of sets is stored, and how it is read back. The builder and the app both use this file, so they can't disagree.
//
// Each detail is kept as one long column (every title, then every date and so on) and each set is just a place in those
// columns. That packs to well under half the size of one record per set, and a phone can open it several times faster.

export const LAYOUT = 4;
export const SHELF = 512; // covers, spare copies and tracklist links come in small files of this many sets, fetched as they are shown
export const PLATFORM = { m: 'mixcloud', y: 'youtube', s: 'soundcloud', a: 'archive', h: 'hearthis', o: 'odysee', p: 'podcast', w: 'web' };

// ---------- Addresses ----------

// Mixcloud makes a web address out of the title. The list leaves out every address this gets right, which is most of them.
// Only everyday letters count, so an old phone and a new one always agree.
export const slugOf = (title) => (/^[\u0000-\u04ff\u2010-\u2044]*$/.test(title) ? encodeURIComponent(title.toLowerCase().replace(/[^\p{L}\p{N}_\s-]/gu, '').trim().replace(/[-\s]+/g, '-')) : '?');

export const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const bytesOf = new TextEncoder();
const W = new Int32Array(80);

// Every set has a short code of its own, worked out from its address (the start of its SHA-1). Links and favourites use it.
export function idOf(platform, key) {
  const b = bytesOf.encode(platform + ':' + key), n = b.length;
  const m = new Int32Array((((n + 8) >> 6) + 1) << 4);
  for (let i = 0; i < n; i++) m[i >> 2] |= b[i] << (24 - (i & 3) * 8);
  m[n >> 2] |= 0x80 << (24 - (n & 3) * 8);
  m[m.length - 1] = n * 8;
  let h0 = 0x67452301, h1 = 0xefcdab89 | 0, h2 = 0x98badcfe | 0, h3 = 0x10325476, h4 = 0xc3d2e1f0 | 0;
  for (let at = 0; at < m.length; at += 16) {
    let a = h0, q = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i++) {
      if (i < 16) W[i] = m[at + i]; else { const x = W[i - 3] ^ W[i - 8] ^ W[i - 14] ^ W[i - 16]; W[i] = (x << 1) | (x >>> 31); }
      const f = i < 20 ? ((q & c) | (~q & d)) + 0x5a827999 : i < 40 ? (q ^ c ^ d) + 0x6ed9eba1 : i < 60 ? ((q & c) | (q & d) | (c & d)) + 0x8f1bbcdc : (q ^ c ^ d) + 0xca62c1d6;
      const t = (((a << 5) | (a >>> 27)) + f + e + W[i]) | 0;
      e = d; d = c; c = (q << 30) | (q >>> 2); q = a; a = t;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + q) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  return platform[0] + B64[h0 >>> 26] + B64[(h0 >>> 20) & 63] + B64[(h0 >>> 14) & 63] + B64[(h0 >>> 8) & 63] + B64[(h0 >>> 2) & 63] + B64[((h0 & 3) << 4) | (h1 >>> 28)] + B64[(h1 >>> 22) & 63];
}

// A Mixcloud cover's address is 32 random hex digits with a fixed pattern of dashes, so three of them fit in two letters.
export function shrink(path) {
  const m = /^extaudio\/(\w)\/(\w)\/(\w)\/(\w)\/([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})$/.exec(path);
  if (!m || !/^[0-9a-f]{32}$/.test(m.slice(1).join(''))) return path ? '!' + path : '';
  return (m.slice(1).join('') + '0').replace(/.{3}/g, (h) => { const n = parseInt(h, 16); return B64[n >> 6] + B64[n & 63]; });
}
export function grow(code) {
  if (!code || code[0] === '!') return code ? code.slice(1) : '';
  let h = '';
  for (let i = 0; i < code.length; i += 2) h += ((B64.indexOf(code[i]) << 6) | B64.indexOf(code[i + 1])).toString(16).padStart(3, '0');
  return `extaudio/${h[0]}/${h[1]}/${h[2]}/${h[3]}/${h.slice(4, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

// ---------- Reading ----------

const NONE = [];
const one = (list) => list.map((x) => [x]); // most sets have one event and one DJ, so those little lists are shared
const few = (v, single, list) => (v === 0 ? NONE : typeof v === 'number' ? single[v - 1] : v.map((i) => list[i - 1]));

// One set: a place in the columns. Everything about it is looked up when it is asked for.
class Tape {
  constructor(from, n) { this.from = from; this.n = n; }
  get platform() { return PLATFORM[this.from.p[this.n]]; }
  get title() { return this.from.t[this.n]; }
  get uploader() { const u = this.from.u[this.n]; return u ? this.from.uploaders[u - 1] : ''; }
  get key() {
    const k = this.from.k[this.n];
    return this.from.p[this.n] !== 'm' || k[0] === '/' ? k : `/${this.uploader}/${k || slugOf(this.title)}/`;
  }
  get id() { const { ids } = this.from; return (ids[this.n] ??= idOf(this.platform, this.key)); }
  get events() { return few(this.from.e[this.n], this.from.oneEvent, this.from.eventIds); }
  get djs() { return few(this.from.j[this.n], this.from.onePerson, this.from.people); }
  get mcs() { return few(this.from.c[this.n], this.from.onePerson, this.from.people); }
  get genres() { return few(this.from.g[this.n], this.from.oneGenre, this.from.genres); }
  get edition() { return this.from.s[this.n]; }
  get when() { return this.from.when[this.n]; } // the date as a number, 19971231, with zeros for what isn't known
  get year() { return Math.floor(this.from.when[this.n] / 10000) || null; }
  get date() { const d = this.from.d[this.n]; return d.length > 4 ? d : ''; }
  get venue() { return this.from.words[this.from.w[0][this.n]]; }
  get city() { return this.from.words[this.from.w[1][this.n]]; }
  get arena() { return this.from.words[this.from.w[2][this.n]]; }
  get part() { return this.from.words[this.from.w[3][this.n]]; }
  get duration() { return this.from.l[this.n] * 60; }
  get added() { return this.from.days[this.from.a[this.n]]; }
  get plays() { return this.from.h[this.n]; }
  get conf() { return +this.from.q[this.n] % 3; }
  get hasCover() { return this.from.q[this.n] > '2'; }
  get embed() { return this.from.embeds.get(this.n) || ''; }
  get url() { return ['web', 'podcast'].includes(this.platform) && this.embed ? this.embed : linkFor(this.platform, this.key); }
}

export function linkFor(platform, key) {
  if (platform === 'mixcloud') return 'https://www.mixcloud.com' + key;
  if (platform === 'youtube') return 'https://www.youtube.com/watch?v=' + key;
  if (platform === 'soundcloud') return 'https://soundcloud.com/' + key;
  if (platform === 'hearthis') return 'https://hearthis.at/' + key + '/';
  if (platform === 'odysee') return 'https://odysee.com/' + encodeURI(key);
  if (platform === 'web' || platform === 'podcast') return 'https://' + key;
  return 'https://archive.org/details/' + key.split('/').map(encodeURIComponent).join('/');
}

// The list comes in two parts, so a phone has something to show within a second or two. The first can be opened by itself,
// and again with the second on the end of it.
export function unpack(raw, rest = null) {
  if (raw.layout !== LAYOUT || (rest && rest.v !== raw.v)) throw new Error('made for another version of the app');
  const from = { ...raw, full: !raw.more || !!rest }, lines = ['t', 'k', 'd', 's'];
  for (const k of lines) from[k] = raw[k].split('\n');
  if (rest) {
    from.n += rest.n;
    for (const k of lines) from[k] = from[k].concat(rest[k].split('\n'));
    for (const k of ['p', 'q', 'i', 'e', 'j', 'c', 'g', 'l', 'u', 'a', 'h', 'people', 'genres', 'uploaders', 'words']) from[k] = raw[k].concat(rest[k]);
    for (const k of ['w', 'z']) from[k] = raw[k].map((col, i) => col.concat(rest[k][i]));
  }
  from.when = new Int32Array(from.n);
  for (let i = 0; i < from.n; i++) { const d = from.d[i]; if (d) from.when[i] = +d.slice(0, 4) * 10000 + (+d.slice(5, 7) || 0) * 100 + (+d.slice(8, 10) || 0); }
  from.eventIds = raw.front.events.map((e) => e.id);
  from.oneEvent = one(from.eventIds); from.onePerson = one(from.people); from.oneGenre = one(from.genres);
  from.embeds = new Map(from.z[0].map((n, i) => [n, from.z[1][i]]));
  from.ids = [];
  from.sets = Array.from({ length: from.n }, (_, n) => new Tape(from, n));

  // Finding a set by its code: the list holds two letters of each, which narrows it to a few dozen to work out in full.
  let near = null;
  const known = new Map();
  from.byId = {
    get(id) {
      if (typeof id !== 'string' || id.length !== 8) return undefined;
      if (known.has(id)) return known.get(id);
      if (!near) { near = new Map(); for (let n = 0; n < from.n; n++) { const k = from.i[2 * n] + from.i[2 * n + 1]; const l = near.get(k); if (l) l.push(n); else near.set(k, [n]); } }
      const hit = (near.get(id[1] + id[2]) || []).find((n) => from.p[n] === id[0] && from.sets[n].id === id);
      const set = hit === undefined ? undefined : from.sets[hit];
      known.set(id, set);
      return set;
    },
    has(id) { return !!this.get(id); },
  };
  return from;
}
