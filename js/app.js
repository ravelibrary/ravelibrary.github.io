import { lib, setAtPlace, keptBack, onTheNight, openLibrary, checkForUpdates, applyFilters, countBy, newest, yearHistogram, yearRow, fmtDate, fmtNight, fmtLength, headline, eventLine, pictureFor, hasPicture, extrasOf, loadExtras, movedTo, linkFor, idOf, fold, PLATFORM_NAME, siteName, LENGTHS, SORTS } from './data.js';
import { haveSongs, findSongs, songSets, tracksOf, topSongs } from './songs.js';
import { store } from './store.js';
import { player, elsewhere, canSkip } from './player.js';
import { pin } from './board.js';
import { esc, icon, toast, openSheet, closeSheet, shareOrCopy } from './ui.js';
import { device, DEVICES, inApp, inside, canAsk, ask, offer, has as hasApp, noteApp, steps } from './install.js';

const view = document.getElementById('view');
const num = (n) => n.toLocaleString('en-GB');
const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
const enc = encodeURIComponent;
const FACETS = {
  e: { label: 'Event', pick: (s) => s.events, name: (v) => lib.eventById.get(v)?.name || v },
  dj: { label: 'DJ', pick: (s) => s.djs },
  mc: { label: 'MC', pick: (s) => s.mcs },
  g: { label: 'Genre', pick: (s) => s.genres },
  c: { label: 'Place', pick: (s) => s.city },
  v: { label: 'Venue', pick: (s) => s.venue },
  p: { label: 'Site', pick: (s) => s.platform, name: (v) => PLATFORM_NAME[v] },
  len: { label: 'Length', pick: (s) => Object.keys(LENGTHS).filter((k) => LENGTHS[k][1](s.duration)), name: (v) => LENGTHS[v][0] },
};

// ---------- Routing ----------

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  const params = {};
  for (const pair of query.split('&')) { if (!pair) continue; const [k, v = ''] = pair.split('='); params[k] = v; }
  return { parts, params };
}
const list = (v) => (v ? v.split(',').map(decodeURIComponent).filter(Boolean) : []);
function filtersFrom(params) {
  const f = { q: params.q ? decodeURIComponent(params.q) : '', sort: params.sort || '', u: params.unsure === '1', unsure: params.unsure === '1' || !!store.setting('unsure'), conf: params.conf || '', pic: params.pic === '1', night: params.night || '' };
  for (const k of Object.keys(FACETS)) f[k] = list(params[k]);
  f.y0 = +params.y0 || 0; f.y1 = +params.y1 || 0;
  return f;
}
function hashFor(path, f = {}) {
  const q = [];
  if (f.q) q.push('q=' + enc(f.q));
  for (const k of Object.keys(FACETS)) if (f[k]?.length) q.push(`${k}=${f[k].map(enc).join(',')}`);
  if (f.y0) q.push('y0=' + f.y0);
  if (f.y1) q.push('y1=' + f.y1);
  if (f.pic) q.push('pic=1');
  if (f.conf) q.push('conf=' + f.conf);
  if (f.night) q.push('night=' + f.night);
  if (f.u) q.push('unsure=1');
  if (f.sort) q.push('sort=' + f.sort);
  return '#/' + path + (q.length ? '?' + q.join('&') : '');
}
const browseLink = (f) => hashFor('browse', f);

const scrolls = new Map();
let lastHash = '';
let keepSheet = false;
function route() {
  if (lastHash) scrolls.set(lastHash, window.scrollY);
  const { parts, params } = parseHash();
  if (!keepSheet) closeSheet();
  observer?.disconnect();
  const pages = { home, browse, events: eventsPage, event: eventPage, night: nightPage, artists: artistsPage, dj: personPage, mc: personPage, flyers: flyersPage, saved: savedPage, help: helpPage, set: setPage, visitors: visitorsPage, shop: shopPage, wanted: wantedPage, songs: songsPage, song: songPage, app: appPage };
  const page = Object.keys(pages).includes(parts[0]) ? parts[0] : 'home'; // an old link to a page that has gone opens the front page
  document.body.dataset.page = page;
  (enough(page, parts, params) ? pages[page] : opening)(parts, params);
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('is-on', a.dataset.nav === navFor(page)));
  const y = scrolls.get(location.hash) || 0;
  lastHash = location.hash;
  requestAnimationFrame(() => window.scrollTo(0, y));
  document.title = page === 'home' ? 'Rave Library' : `${view.querySelector('h1')?.firstChild?.textContent?.trim() || 'Rave Library'} | Rave Library`;
}
// The front page and the events can be shown before the list has arrived. The first part of it is enough for
// "Your scene" and the biggest names. Everything else waits for the rest.
const EARLY = ['home', 'events', 'visitors', 'app', 'shop'];
function enough(page, parts, params) {
  if (lib.full || EARLY.includes(page)) return true;
  if (!lib.ready) return false;
  const first = (id) => !!lib.eventById.get(id)?.first;
  if (page === 'event' || page === 'night') return first(parts[1]) || !!lib.eventById.get(parts[1])?.shop; // a night that is sold only needs sending to the shop page
  if (page === 'browse') return !!params.e && list(params.e).every(first);
  return page === 'help' || (page === 'set' && lib.byId.has(parts[1]));
}
const opening = () => {
  view.innerHTML = lib.stuck ? empty('The rest of the library did not load', 'Check your connection, then try again.', '<button class="btn primary" onclick="location.reload()">Try again</button>')
    : '<p class="loading" role="status">Opening the library</p>';
};
let onceOpen = null;
const whenReady = (fn) => { if (lib.ready) return fn(); onceOpen = fn; toast('One moment, the library is still opening'); };
const navFor = (page) => ({ home: 'home', browse: 'browse', events: 'events', event: 'events', night: 'events', songs: 'songs', song: 'songs', artists: 'artists', dj: 'artists', mc: 'artists', flyers: 'flyers', saved: 'saved', help: 'help', app: 'app', shop: 'events' }[page] || 'home');

// ---------- Building blocks ----------

function eventStyle(set) {
  const e = lib.eventById.get(set.events[0]);
  return `--c1:${e?.colors?.[0] || '#FF4D97'};--c2:${e?.colors?.[1] || '#FFD84A'}`;
}

const initials = (e) => esc((e?.name || '?').replace(/^The /, '').slice(0, 2));

const pic = (src) => `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`;
function art(set, size = 112) {
  const src = pictureFor(set, size);
  const e = lib.eventById.get(set.events[0]);
  return `<span class="art${size > 200 ? ' big' : ''}" aria-hidden="true"${src ? '' : cover(set, size)}>${src ? pic(src) : ''}<b>${initials(e)}</b></span>`;
}

// Covers arrive in small files of their own, fetched as the rows that need them come on screen.
const coverWatch = new IntersectionObserver((seen) => { for (const x of seen) if (x.isIntersecting) { coverWatch.unobserve(x.target); hangCover(x.target); } }, { rootMargin: '300px' });
let coverTimer = 0;
const watchCovers = () => { coverTimer ||= setTimeout(() => { coverTimer = 0; document.querySelectorAll('[data-cover]').forEach((el) => coverWatch.observe(el)); }, 0); };
function cover(set, size) { if (!set.hasCover) return ''; watchCovers(); return ` data-cover="${set.id}" data-size="${size}"`; }
let hung = new Set(); // on the artwork page a cover used for several nights is only shown once
async function hangCover(el) {
  const set = lib.byId.get(el.dataset.cover); if (!set) return;
  await loadExtras(set);
  const src = pictureFor(set, +el.dataset.size); if (!src || !el.dataset.cover) return;
  delete el.dataset.cover;
  if (el.classList.contains('tile')) { if (hung.has(src)) return el.remove(); hung.add(src); }
  el.insertAdjacentHTML('afterbegin', pic(src));
}

const placeOf = (s) => (s.venue && s.city && !s.venue.includes(s.city) ? `${s.venue}, ${s.city}` : s.venue || s.city);
const placeOfNight = (sets) => countBy(sets.filter((s) => s.venue), placeOf)[0]?.[0] || countBy(sets, (s) => s.city)[0]?.[0] || '';

const clock = (at) => { const h = Math.floor(at / 3600), m = Math.floor(at / 60) % 60, s = String(at % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`; };

// at: how far in to start, for a tune somebody looked up.
function setRow(set, { showEvent = true, inNight = false, at = 0 } = {}) {
  const fav = store.isFav(set.id);
  const playing = player.current()?.id === set.id;
  const meta = [];
  if (at) meta.push(`<span class="at">${canSkip(set) ? 'Starts at' : 'Played at'} ${clock(at)}</span>`);
  if (set.mcs.length) meta.push(`<span class="mcs">MC${set.mcs.length > 1 ? 's' : ''} ${esc(set.mcs.join(', '))}</span>`);
  if (!inNight && placeOf(set)) meta.push(`<span>${esc(placeOf(set))}</span>`); // the night's own page says it once, at the top
  if (set.arena) meta.push(`<span>${esc(set.arena)}</span>`);
  if (set.part) meta.push(`<span>${esc(set.part)}</span>`);
  if (set.duration) meta.push(`<span>${fmtLength(set.duration)}</span>`);
  if (elsewhere(set)) meta.push(`<span>Plays on ${esc(siteName(set))}</span>`);
  return `<li class="row${playing ? ' is-current' : ''}${store.wasPlayed(set.id) ? ' was-played' : ''}" style="${eventStyle(set)}" data-set="${set.id}" data-ev="${inNight ? 2 : showEvent ? 1 : 0}"${at ? ` data-at="${at}"` : ''}>
    <button class="row-main" data-action="play" data-id="${set.id}"${at ? ` data-at="${at}"` : ''} aria-label="Play ${esc(headline(set))}, ${esc(eventLine(set))} ${esc(fmtDate(set))}${at ? ' from ' + clock(at) : ''}">
      ${art(set)}
      <span class="row-text">
        <strong>${esc(headline(set))}</strong>
        ${inNight ? '' : `<span class="row-event">${showEvent ? `<span>${esc(eventLine(set))}</span>` : set.edition ? `<span>${esc(set.edition)}</span>` : ''}${fmtDate(set) ? `<time>${esc(fmtDate(set))}</time>` : ''}</span>`}
        ${meta.length ? `<span class="row-meta">${meta.join('')}</span>` : ''}
        ${set.conf === 0 ? '<span class="row-flag">Unsure match</span>' : ''}
      </span>
    </button>
    <span class="row-tools">
      <button class="icon-btn fav${fav ? ' is-on' : ''}" data-action="fav" data-id="${set.id}" aria-pressed="${fav}" aria-label="${fav ? 'Remove from' : 'Add to'} favourites">${icon('heart')}</button>
      <button class="icon-btn" data-action="details" data-id="${set.id}" aria-label="Details and more">${icon('info')}</button>
    </span>
  </li>`;
}

let observer;
function renderList(target, sets, opts = {}) {
  const step = 60;
  let shown = 0;
  target.innerHTML = '<ul class="rows"></ul><div class="sentinel"></div>';
  const ul = target.querySelector('ul');
  const more = () => {
    ul.insertAdjacentHTML('beforeend', sets.slice(shown, shown + step).map((s) => setRow(s, opts.ats ? { ...opts, at: opts.ats.get(s.id) } : opts)).join(''));
    shown += step;
    if (shown >= sets.length) { observer?.unobserve(target.querySelector('.sentinel')); target.querySelector('.sentinel').remove(); }
  };
  more();
  if (shown < sets.length) {
    observer = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) more(); }, { rootMargin: '900px' });
    observer.observe(target.querySelector('.sentinel'));
  }
}

function histogram(data, linkOf, noun = 'set') {
  if (data.filter((d) => d[1]).length < 4) return '';
  const max = Math.max(...data.map((d) => d[1]));
  return `<div class="years" role="list" aria-label="${noun === 'set' ? 'Sets' : 'Recordings'} by year">${data.map(([y, n]) => {
    const h = n ? Math.max(6, Math.round((n / max) * 100)) : 0;
    const label = y % 5 === 0 || data.length <= 12 ? `<i>${data.length > 12 ? "'" + String(y).slice(2) : y}</i>` : '';
    return n ? `<a role="listitem" href="${linkOf(y)}" title="${y}: ${plural(n, noun)}" aria-label="${y}, ${plural(n, noun)}"><span style="height:${h}%"></span>${label}</a>` : `<span class="gap" role="listitem" aria-label="${y}, no ${noun}s">${label}</span>`;
  }).join('')}</div>`;
}

const sizeOf = (e) => (store.setting('unsure') ? e.all : e.sure);
// Where a night that is sold, not played, opens the shop page: at its own shelf if it has one.
const SHOP_AT = { dekadance: 'more', retrospekt: 'retro' };
const shopLink = (e) => '#/shop' + (SHOP_AT[e?.id] ? '?tab=all&g=' + SHOP_AT[e.id] : '');
const leadFirst = (a, b) => !!b.lead - !!a.lead;
// An old link to one of them opens the shop page instead, from the top: the page being left may have been scrolled.
const toShop = (e) => { window.scrollTo(0, 0); location.replace(shopLink(e)); };
function pack(e) {
  // Not played here: the people who ran it sell the recordings, and the spine opens the page that says where.
  if (e.shop) return `<a class="pack" href="${shopLink(e)}" style="--c1:${e.colors[0]};--c2:${e.colors[1]}"><span class="pack-name">${esc(e.name)}</span><span class="pack-foot"><b>On CD and MP3</b><span>Doncaster Warehouse</span></span></a>`;
  const n = sizeOf(e);
  const yrs = e.years[0] ? (e.years[0] === e.years[1] ? e.years[0] : `${e.years[0]} to ${e.years[1]}`) : '';
  return `<a class="pack" href="#/event/${e.id}" style="--c1:${e.colors[0]};--c2:${e.colors[1]}">
    <span class="pack-name">${esc(e.name)}</span>
    <span class="pack-foot"><b>${n ? plural(n, 'set') : 'Still looking'}</b>${yrs ? `<span>${yrs}</span>` : ''}</span>
  </a>`;
}

const chipLink = (label, href, count) => `<a class="chip" href="${href}">${esc(label)}${count != null ? `<b>${num(count)}</b>` : ''}</a>`;
const pageHead = (title, sub = '', back = '') => `<header class="page-head">${back ? `<a class="back" href="${back}" aria-label="Back">${icon('back')}</a>` : ''}<div><h1>${esc(title)}</h1>${sub ? `<p>${sub}</p>` : ''}</div></header>`;
const empty = (title, text, action = '') => `<div class="empty"><h2>${esc(title)}</h2><p>${text}</p>${action}</div>`;
// What to show: unsure matches only if asked for.
const shown = (s) => store.setting('unsure') || s.conf > 0;
const visible = () => lib.sets.filter(shown);

// ---------- Home ----------

const blankRows = (n) => '<li class="row is-blank"></li>'.repeat(n);
const eventCount = () => lib.events.filter((e) => e.group !== 'radio' && e.id !== 'other' && sizeOf(e)).length; // the radio shows aren't nights out
const homeCount = () => `${plural(lib.front.total[store.setting('unsure') ? 'all' : 'sure'], 'live set')} from ${plural(eventCount(), 'event')}, free to stream. Tap a spine to open a tape pack.`;
const homePacks = () => lib.events.filter((e) => e.core).sort(leadFirst).map(pack).join('');
const homeYears = () => histogram(lib.full ? yearHistogram(visible()) : yearRow(new Map(Object.entries(lib.front.years).map(([y, n]) => [+y, n]))), (y) => browseLink({ y0: y, y1: y }));
function home() {
  const played = Math.min(4, store.history().length);
  // The nights that are sold, not played, keep their spines, and the one that leads them stands first on the shelf.
  const shelved = lib.events.filter((e) => !e.auto && (e.shop || sizeOf(e))).sort(leadFirst);
  const spine = (e) => (e.shop ? `<a href="${shopLink(e)}" style="--c1:${e.colors[0]};--c2:${e.colors[1]};flex-grow:${e.lead ? 48 : 12}" title="${esc(e.name)}: on CD and MP3 at Doncaster Warehouse"><span>${esc(e.name)}</span></a>`
    : `<a href="#/event/${e.id}" style="--c1:${e.colors[0]};--c2:${e.colors[1]};flex-grow:${Math.sqrt(sizeOf(e)).toFixed(2)}" title="${esc(e.name)}: ${plural(sizeOf(e), 'set')}"><span>${esc(e.name)}</span></a>`);
  const shelf = shelved.length ? `<nav class="shelf" aria-label="Events, sized by number of sets">${shelved.map(spine).join('')}</nav>` : '';
  const updated = lib.generated ? new Date(lib.generated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

  view.innerHTML = `
    <section class="hero">
      <h1 class="wordmark">Rave<br>Library</h1>
      <p class="hero-sub">${homeCount()}</p>
      ${shelf}
      <form class="search" data-action="search" role="search">
        ${icon('search')}
        <input type="search" name="q" placeholder="DJ, MC, event, year or song" aria-label="Search the library" autocomplete="off" enterkeyhint="search">
        <button class="btn primary" type="submit">Search</button>
      </form>
      <div class="hero-actions even">
        <button class="btn" data-action="lucky">${icon('dice')}Lucky dip</button>
        <button class="btn" data-action="share-app">${icon('share')}Share</button>
        <a class="btn" href="#/artists">${icon('people')}DJs and MCs</a>
        <a class="btn" href="#/songs">${icon('note')}Songs</a>
        <a class="btn" href="#/wanted">${icon('flag')}Wanted sets</a>
        <a class="btn" href="#/help">${icon('help')}Help</a>
        ${offer() ? `<a class="btn get-app" href="#/app" data-action="get-app"><img src="icons/icon-192.png" width="38" height="38" alt=""><span>Get the app<small>Opens from your home screen</small></span>${icon('phone')}</a>` : ''}
      </div>
    </section>
    <section id="recent"${played ? '' : ' hidden'}><h2>Carry on listening</h2><ul class="rows">${blankRows(played)}</ul></section>
    <section><h2>Your scene</h2><div class="packs">${homePacks()}</div><p class="more"><a href="#/events">All ${num(eventCount())} events</a></p></section>
    <section><h2>Dizstruxshon on CD</h2><p class="quiet">Dizstruxshon, Dekadance and Retrospekt aren’t streamed here. Their recordings are sold by the people who put the nights on, at Doncaster Warehouse.</p><div class="hero-actions"><a class="btn primary" href="#/shop">See what’s on sale</a></div></section>
    <section id="years"><h2>Through the years</h2>${homeYears()}</section>
    <section id="added"><h2>Just added</h2><ul class="rows">${blankRows(6)}</ul><p class="more"><a href="${browseLink({ sort: 'added' })}">More new arrivals</a></p></section>
    <footer class="foot">${updated ? `Library updated ${updated}. ` : ''}Every set plays from where it was shared: Mixcloud, YouTube, SoundCloud, HearThis, Odysee, the Internet Archive, a podcast or a tape collector’s own site. <a href="#/help">About this app</a></footer>`;
  if (lib.ready) fillHome();
}
// The two lists on the front page that need the library. They go in as soon as the rest of the list can't change them, and are
// left alone if they come out the same again.
function fillHome() {
  const put = (id, sets) => {
    const box = view.querySelector(id), rows = box && [...box.querySelectorAll('[data-set]')].map((x) => x.dataset.set).join();
    if (!box || (rows && rows === sets.map((s) => s.id).join())) return;
    box.hidden = !sets.length; box.querySelector('ul').innerHTML = sets.map((s) => setRow(s)).join('');
  };
  const played = store.history(), recent = [];
  for (const h of played) { const s = lib.byId.get(h.id); if (s) recent.push(s); if (recent.length === 4) break; }
  if (lib.full || recent.length === Math.min(4, played.length)) put('#recent', recent);
  const added = newest(6, shown), { days } = lib.from;
  if (lib.full || (added.length === 6 && added.every((s) => s.added === days[days.length - 1] && s.events.some((id) => lib.eventById.get(id)?.core)))) put('#added', added);
}
// The numbers on the front page, brought up to date without touching the search box.
function countHome() {
  const put = (at, html) => { const el = view.querySelector(at); if (el && el.innerHTML !== html) el.innerHTML = html; };
  put('.hero-sub', homeCount()); put('.packs', homePacks()); put('#years', '<h2>Through the years</h2>' + homeYears());
}

// ---------- Browse ----------

function activeChips(f, path) {
  const chips = [];
  const drop = (change, label) => chips.push(`<a class="chip is-on" href="${hashFor(path, { ...f, ...change })}" aria-label="Remove filter ${esc(label)}">${esc(label)}${icon('close')}</a>`);
  for (const [k, facet] of Object.entries(FACETS)) for (const v of f[k]) drop({ [k]: f[k].filter((x) => x !== v) }, (facet.name?.(v)) || v);
  if (f.y0 || f.y1) drop({ y0: 0, y1: 0 }, f.y0 && f.y1 ? (f.y0 === f.y1 ? String(f.y0) : `${f.y0} to ${f.y1}`) : f.y0 ? `From ${f.y0}` : `Up to ${f.y1}`);
  if (f.pic) drop({ pic: false }, 'Has artwork');
  if (f.conf === 'top') drop({ conf: '' }, 'Full details only');
  if (f.night) drop({ night: '' }, fmtNight(f.night));
  if (f.u) drop({ u: false }, 'Unsure matches included');
  return chips.join('');
}

function browse(parts, params) {
  const f = filtersFrom(params);
  const results = applyFilters(f);
  const any = Object.keys(FACETS).some((k) => f[k].length) || f.y0 || f.y1 || f.pic || f.conf || f.night || f.u;
  view.innerHTML = `
    ${pageHead('Browse', '')}
    <form class="search" data-action="search" role="search">
      ${icon('search')}
      <input type="search" name="q" value="${esc(f.q)}" placeholder="DJ, MC, event, year or song" aria-label="Search the library" autocomplete="off" enterkeyhint="search">
      <button class="btn primary" type="submit">Search</button>
    </form>
    <div class="facets" role="group" aria-label="Filters">
      ${['e', 'year', 'dj', 'mc', 'g', 'c', 'v', 'len', 'p', 'more'].map((k) => {
        const label = k === 'year' ? 'Year' : k === 'more' ? 'More' : FACETS[k].label;
        const n = k === 'year' ? (f.y0 || f.y1 ? 1 : 0) : k === 'more' ? (f.pic ? 1 : 0) + (f.conf ? 1 : 0) + (f.u ? 1 : 0) : f[k].length;
        return `<button class="chip${n ? ' has' : ''}" data-action="facet" data-facet="${k}">${label}${n ? `<b>${n}</b>` : ''}</button>`;
      }).join('')}
    </div>
    ${any ? `<div class="active">${activeChips(f, 'browse')}<a class="clear" href="${browseLink({ q: f.q, sort: f.sort })}">Clear filters</a></div>` : ''}
    <section id="songs" hidden></section>
    ${(lib.events.some((e) => e.shop && f.e.includes(e.id)) || /d[iy]z+[- ]?s?tru|dekadance|retro[- ]?spekt|frixs?hon|\bb\.?y\.?o\b|doncaster warehouse/i.test(f.q)) ? '<p class="lead">Dizstruxshon and the other Doncaster Warehouse nights aren’t streamed here. <a class="link" href="#/shop">See their recordings on sale at Doncaster Warehouse</a>.</p>' : ''}
    <div class="result-bar">
      <strong aria-live="polite">${plural(results.length, 'set')}</strong>
      <label>Sort <select data-action="sort">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}"${(f.sort || 'date') === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
    </div>
    <div id="results"></div>`;
  const target = view.querySelector('#results');
  if (results.length) renderList(target, results);
  else target.innerHTML = lib.sets.length
    ? empty('Nothing matches that', 'Try fewer filters or a different spelling. Old tapes are often labelled loosely. If you are after one set in particular, put it on the wanted list and other ravers can help.', `<a class="btn" href="#/browse">Start again</a> <a class="btn" href="#/wanted?ask=1">Ask for a set</a>`)
    : empty('No sets yet', 'The set finder has not finished its first run.');
  if (f.q && lib.full) songBox(f.q, !results.length);
}
// Tunes that match what was typed, above the sets that do.
async function songBox(q, only) {
  const box = view.querySelector('#songs'), slow = setTimeout(() => { box.innerHTML = '<p class="quiet" role="status">Looking for songs by that name too</p>'; box.hidden = false; }, 700);
  const hits = (await findSongs(q)).filter(played); clearTimeout(slow); if (!box.isConnected) return;
  if (!hits.length) return (box.hidden = true);
  box.innerHTML = `<h2>Songs</h2>${songList(hits.slice(0, only ? 12 : 4))}${hits.length > (only ? 12 : 4) ? `<p class="more"><a href="#/songs?q=${enc(q)}">All ${num(hits.length)} songs</a></p>` : ''}`;
  box.hidden = false;
  if (only) view.querySelector('#results').innerHTML = '<p class="quiet">No set has that in its own name. Tap a song above to see the sets it was played in.</p>';
}

function facetSheet(key) {
  const { params } = parseHash();
  const f = filtersFrom(params);
  if (key === 'year') {
    const hist = yearHistogram(applyFilters({ ...f, y0: 0, y1: 0 }));
    const years = hist.map((h) => h[0]);
    const opts = (sel) => `<option value="0">Any</option>` + years.map((y) => `<option${y === sel ? ' selected' : ''}>${y}</option>`).join('');
    const decades = [...new Set(years.map((y) => Math.floor(y / 10) * 10))];
    openSheet(`<header class="sheet-head"><h2>Year</h2><button class="icon-btn" data-action="close-sheet" aria-label="Close">${icon('close')}</button></header>
      <div class="sheet-body">
        <div class="year-pick"><label>From <select data-action="year" data-which="y0">${opts(f.y0)}</select></label><label>To <select data-action="year" data-which="y1">${opts(f.y1)}</select></label></div>
        <div class="chips">${decades.map((d) => `<button class="chip${f.y0 === d && f.y1 === d + 9 ? ' is-on' : ''}" data-action="decade" data-decade="${d}">${d}s</button>`).join('')}<button class="chip" data-action="decade" data-decade="0">Any year</button></div>
      </div><footer class="sheet-foot"><button class="btn primary" data-action="close-sheet">Show sets</button></footer>`);
    return;
  }
  if (key === 'more') {
    const tick = (on, action, label, hint) => `<button class="option${on ? ' is-on' : ''}" data-action="${action}" aria-pressed="${on}"><span>${label}<small>${hint}</small></span>${icon('check')}</button>`;
    openSheet(`<header class="sheet-head"><h2>More filters</h2><button class="icon-btn" data-action="close-sheet" aria-label="Close">${icon('close')}</button></header>
      <div class="sheet-body options">
        ${tick(f.pic, 'toggle-pic', 'Has artwork', 'Only sets whose upload has a cover image')}
        ${tick(f.conf === 'top', 'toggle-top', 'Full details only', 'The upload names the event, the DJ and the date')}
        ${tick(f.u || f.unsure, 'toggle-unsure', 'Include unsure matches', 'Uploads that might not be from the event at all')}
      </div><footer class="sheet-foot"><button class="btn primary" data-action="close-sheet">Show sets</button></footer>`);
    return;
  }
  const facet = FACETS[key];
  const pool = applyFilters({ ...f, [key]: [] });
  const counts = countBy(pool, facet.pick);
  const chosen = new Set(f[key]);
  const body = counts.length ? counts.slice(0, 400).map(([v, n]) => `<button class="option${chosen.has(v) ? ' is-on' : ''}" data-action="toggle" data-facet="${key}" data-value="${esc(v)}" data-find="${esc(fold(facet.name?.(v) || v))}" aria-pressed="${chosen.has(v)}"><span>${esc(facet.name?.(v) || v)}</span><em>${num(n)}</em>${icon('check')}</button>`).join('') : '<p class="quiet">Nothing to pick from with the current filters.</p>';
  openSheet(`<header class="sheet-head"><h2>${facet.label}</h2><button class="icon-btn" data-action="close-sheet" aria-label="Close">${icon('close')}</button></header>
    ${counts.length > 12 ? `<div class="sheet-find"><input type="search" placeholder="Find ${{ e: 'an event', dj: 'a DJ', mc: 'an MC' }[key] || 'a ' + facet.label.toLowerCase()}" data-action="find-option" aria-label="Find in list"></div>` : ''}
    <div class="sheet-body options">${body}</div>
    <footer class="sheet-foot"><button class="btn primary" data-action="close-sheet">Show sets</button></footer>`);
}

function updateFilters(change) {
  const { parts, params } = parseHash();
  const f = { ...filtersFrom(params), ...change };
  history.replaceState(null, '', hashFor(parts.map(enc).join('/') || 'browse', f));
  const y = window.scrollY;
  lastHash = ''; keepSheet = true;
  route();
  keepSheet = false;
  requestAnimationFrame(() => window.scrollTo(0, y));
}

// ---------- Events ----------

function eventsPage() {
  view.innerHTML = pageHead('Events', `${num(eventCount())} nights, clubs and festivals, with some radio shows from the time at the end. More get added as they turn up.`) +
    lib.groups.map((g) => {
      const evs = lib.events.filter((e) => e.group === g.id).sort((a, b) => leadFirst(a, b) || !!b.shop - !!a.shop || sizeOf(b) - sizeOf(a) || a.name.localeCompare(b.name));
      return evs.length ? `<section><h2>${esc(g.name)}</h2><div class="packs">${evs.map(pack).join('')}</div></section>` : '';
    }).join('');
}

function flyerLinks(query) {
  const q = enc(query);
  return `<div class="chips">
    <a class="chip" href="https://www.google.com/search?tbm=isch&q=${q}+flyer" target="_blank" rel="noopener">Image search${icon('out')}</a>
    <a class="chip" href="https://www.google.com/search?q=${q}+flyer+site%3Aphatmedia.co.uk" target="_blank" rel="noopener">Phatmedia flyer archive${icon('out')}</a>
    <a class="chip" href="https://www.google.com/search?q=${q}+site%3Aravepreservationproject.com" target="_blank" rel="noopener">Rave Preservation Project${icon('out')}</a>
  </div>`;
}

// Scans of the original flyers, shown from the Internet Archive where they are kept.
const scan = (p) => 'https://archive.org/download/' + p.split('/').map(encodeURIComponent).join('/');
function flyerWall(list, named = false) {
  if (!list.length) return '';
  return `<div class="wall flyers">${list.map((f) => {
    const e = lib.eventById.get(f.e);
    const when = f.d ? fmtNight(f.d.length === 4 ? '' : f.d) || f.d : '';
    return `<a class="tile" href="${esc(scan(f.f))}" target="_blank" rel="noopener" style="--c1:${e.colors[0]};--c2:${e.colors[1]}"><img src="${esc(scan(f.f))}" alt="${esc(e.name)} flyer${when ? ', ' + esc(when) : ''}" loading="lazy" decoding="async" onerror="this.closest('.tile').remove()"><span>${named ? `<strong>${esc(e.name)}</strong>` : ''}<time>${esc(when || 'Flyer')}</time></span></a>${f.b && !named ? `<a class="tile" href="${esc(scan(f.b))}" target="_blank" rel="noopener"><img src="${esc(scan(f.b))}" alt="Back of the flyer" loading="lazy" decoding="async" onerror="this.closest('.tile').remove()"><span><time>Back</time></span></a>` : ''}`;
  }).join('')}</div><p class="quiet">Scans kept by the Internet Archive. Flyers belong to the promoters and artists who made them.</p>`;
}

function nightsOf(e) {
  const nights = new Map();
  for (const s of e.sets) if (s.date.length === 10 && shown(s)) { if (!nights.has(s.date)) nights.set(s.date, []); nights.get(s.date).push(s); }
  return [...nights.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

function nightCard(e, date, sets) {
  const edition = countBy(sets, (s) => s.edition)[0]?.[0] || '';
  const cover = sets.find(hasPicture), place = placeOfNight(sets);
  const djs = countBy(sets, (s) => s.djs).slice(0, 6).map((d) => d[0]).join(', ');
  const mcs = countBy(sets, (s) => s.mcs).slice(0, 6).map((d) => d[0]).join(', ');
  return `<a class="night" href="#/night/${e.id}/${date}" style="--c1:${e.colors[0]};--c2:${e.colors[1]}">
    ${cover ? art(cover, 160) : '<span class="art" aria-hidden="true"><b>' + initials(e) + '</b></span>'}
    <span class="night-text"><time>${fmtNight(date)}${place && place !== e.city ? ', ' + esc(place) : ''}</time><strong>${esc(edition ? (/^[\dIVX]+(?::|$)/.test(edition) ? `${e.name} ${edition}` : edition) : djs || e.name)}</strong><span>${esc(edition ? djs : mcs ? 'MCs ' + mcs : '')}</span></span>
    <b class="night-count">${sets.length}<small>${sets.length === 1 ? 'set' : 'sets'}</small></b>
  </a>`;
}

// Nights and names get tidied up now and then, and a link somebody saved or passed on should still land.
const slug = (t) => fold(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const nightNow = (id = '') => { const was = id.replace(/^a-/, ''); return was && (lib.events.find((e) => e.id === was || slug(e.name) === was) || lib.events.find((e) => slug(`${e.name} ${e.city || ''}`) === was || slug(e.name).startsWith(was + '-'))); };
function nameNow(role, name = '') {
  const f = fold(name), best = (from) => [...from].filter(([n, l]) => l.some(shown) && (fold(n) === f || fold(n) === 'dj ' + f || 'dj ' + fold(n) === f || (!f.includes(' ') && fold(n).endsWith(' ' + f)))).sort((a, b) => b[1].length - a[1].length)[0]?.[0];
  const [here, there] = role === 'mc' ? [lib.mcs, lib.djs] : [lib.djs, lib.mcs], n = f && (best(here) || best(there)); return n ? `#/${here.has(n) ? role : role === 'mc' ? 'dj' : 'mc'}/${enc(n)}` : null;
}

function eventPage(parts, params) {
  const e = lib.eventById.get(parts[1]), now = !e && nightNow(parts[1]);
  if (now) return location.replace('#/event/' + now.id);
  if (e?.shop) return toShop(e);
  if (!e) return (view.innerHTML = pageHead('Event not found', '', '#/events') + empty('No such event', 'It may have been renamed.', '<a class="btn" href="#/events">All events</a>'));
  const tab = params.tab || 'nights';
  const sets = e.sets.filter(shown);
  const nights = nightsOf(e);
  const hidden = store.setting('unsure') ? 0 : e.sets.filter((s) => s.conf === 0).length;
  view.innerHTML = `
    <header class="event-head" style="--c1:${e.colors[0]};--c2:${e.colors[1]}">
      <a class="back" href="#/events" aria-label="All events">${icon('back')}</a>
      <h1>${esc(e.name)}</h1>
      <p>${[e.city, lib.groups.find((g) => g.id === e.group)?.name, sets.length ? plural(sets.length, 'set') : '', e.years[0] ? (e.years[0] === e.years[1] ? e.years[0] : `${e.years[0]} to ${e.years[1]}`) : ''].filter(Boolean).map(esc).join('<i></i>')}</p>
    </header>
    ${sets.length ? `
      <div class="hero-actions">${sets.some((s) => !elsewhere(s)) ? `<button class="btn primary" data-action="lucky" data-event="${e.id}">${icon('dice')}Lucky dip</button>` : ''}<button class="btn" data-action="share-page" data-note="${plural(sets.length, 'live set')}, free to stream">${icon('share')}Share</button></div>
      ${histogram(yearHistogram(sets), (y) => browseLink({ e: [e.id], y0: y, y1: y }))}
      <div class="tabs" role="tablist">
        ${[['nights', 'Nights', nights.length], ['all', 'All sets', sets.length], ['djs', 'DJs', countBy(sets, (s) => s.djs).length], ['mcs', 'MCs', countBy(sets, (s) => s.mcs).length], ['flyers', 'Flyers', null]].map(([k, label, n]) => `<a role="tab" aria-selected="${tab === k}" class="${tab === k ? 'is-on' : ''}" href="#/event/${e.id}${k === 'nights' ? '' : '?tab=' + k}">${label}${n != null ? `<b>${num(n)}</b>` : ''}</a>`).join('')}
      </div>
      <div id="results"></div>
      ${hidden ? `<p class="quiet">${plural(hidden, 'unsure match', 'unsure matches')} hidden. <button class="link" data-action="show-unsure">Show them</button></p>` : ''}`
    : empty('Nothing found yet', `The set finder has not turned up any recordings for ${esc(e.name)} so far. If you know of one, send the link.`, '<a class="btn primary" href="#/help?suggest=1">Suggest a set</a>')}`;
  const target = view.querySelector('#results');
  if (!target) return;
  const people = (role) => `<ol class="people">${countBy(sets, (s) => s[role === 'dj' ? 'djs' : 'mcs']).map(([n, c]) => `<li><a href="${browseLink({ e: [e.id], [role]: [n] })}"><span>${esc(n)}</span><b>${num(c)}</b></a></li>`).join('')}</ol>`;
  if (tab === 'all') {
    target.innerHTML = `<p class="more"><a href="${browseLink({ e: [e.id] })}">Search and filter these sets</a></p><div id="all"></div>`;
    renderList(target.querySelector('#all'), applyFilters({ unsure: true }, sets), { showEvent: false });
  } else if (tab === 'djs') target.innerHTML = people('dj');
  else if (tab === 'mcs') target.innerHTML = people('mc') || empty('No MCs named', 'None of the uploads for this event name an MC.');
  else if (tab === 'flyers') target.innerHTML = `${flyerWall(lib.flyers.filter((f) => f.e === e.id))}<h2>Look for more</h2>${flyerLinks(e.name.replace(/^The /, '') + ' rave')}<p class="more"><a href="#/flyers?e=${e.id}">Cover art from the uploads</a></p>`;
  else {
    const undated = sets.filter((s) => s.date.length !== 10);
    target.innerHTML = (nights.length ? `<div class="nights">${nights.map(([d, ss]) => nightCard(e, d, ss)).join('')}</div>` : '') +
      (undated.length ? `<section><h2>No exact date</h2><div id="undated"></div></section>` : '');
    if (undated.length) renderList(target.querySelector('#undated'), applyFilters({ unsure: true }, undated), { showEvent: false });
  }
}

function nightPage(parts) {
  const e = lib.eventById.get(parts[1]); const date = parts[2];
  const sets = (lib.nights.get(`${parts[1]}/${date}`) || []).filter(shown), now = !e && nightNow(parts[1]);
  if (now) return location.replace(`#/night/${now.id}/${date}`);
  if (e?.shop) return toShop(e);
  if (!e || !sets.length) return (view.innerHTML = pageHead('Night not found', '', '#/events') + empty('Nothing here', 'That night has no sets in the library.', '<a class="btn" href="#/events">All events</a>'));
  const edition = countBy(sets, (s) => s.edition)[0]?.[0] || '';
  const venue = placeOfNight(sets);
  const total = sets.reduce((n, s) => n + s.duration, 0);
  view.innerHTML = `
    <header class="event-head" style="--c1:${e.colors[0]};--c2:${e.colors[1]}">
      <a class="back" href="#/event/${e.id}" aria-label="Back to ${esc(e.name)}">${icon('back')}</a>
      <h1>${esc(e.name)}${edition ? `<small>${esc(edition)}</small>` : ''}</h1>
      <p>${[fmtNight(date), venue, plural(sets.length, 'set'), total ? fmtLength(total) + ' of tape' : ''].filter(Boolean).map(esc).join('<i></i>')}</p>
    </header>
    <div class="hero-actions">
      <button class="btn primary" data-action="play-night" data-night="${e.id}/${date}">${icon('play')}Play the night</button>
      <button class="btn" data-action="share-page">${icon('share')}Share</button>
    </div>
    ${(() => { const of = lib.flyers.filter((f) => f.e === e.id), own = of.filter((f) => f.d === date), month = own.length ? [] : of.filter((f) => f.d.length === 7 && date.startsWith(f.d)); return own.length ? `<section><h2>The flyer</h2>${flyerWall(own)}</section>` : month.length ? `<section><h2>${month.length > 1 ? 'Flyers' : 'A flyer'} from that month</h2>${flyerWall(month)}</section>` : ''; })()}
    <section><h2>Find the flyer</h2>${flyerLinks(`${e.name.replace(/^The /, '')} ${edition} ${fmtNight(date)}`)}</section>
    <section><h2>The tape pack</h2><div id="results"></div></section>`;
  renderList(view.querySelector('#results'), applyFilters({ unsure: true, sort: 'az' }, sets), { inNight: true });
}

// ---------- DJs and MCs ----------

function artistsPage(parts, params) {
  const role = params.role === 'mc' ? 'mc' : 'dj';
  const q = params.q ? fold(decodeURIComponent(params.q)) : '';
  const map = role === 'mc' ? lib.mcs : lib.djs;
  let people = [...map.entries()].map(([name, sets]) => [name, sets.filter(shown).length]).filter((p) => p[1]);
  if (q) people = people.filter(([n]) => fold(n).includes(q));
  people.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  view.innerHTML = `${pageHead('DJs and MCs', 'Names are read from upload titles, so the odd one will be spelt two ways.')}
    <div class="tabs" role="tablist">
      <a role="tab" class="${role === 'dj' ? 'is-on' : ''}" aria-selected="${role === 'dj'}" href="#/artists">DJs<b>${num(lib.djs.size)}</b></a>
      <a role="tab" class="${role === 'mc' ? 'is-on' : ''}" aria-selected="${role === 'mc'}" href="#/artists?role=mc">MCs<b>${num(lib.mcs.size)}</b></a>
    </div>
    <form class="search slim" data-action="find-artist" data-role="${role}" role="search">${icon('search')}<input type="search" name="q" value="${esc(params.q ? decodeURIComponent(params.q) : '')}" placeholder="Find a ${role === 'mc' ? 'MC' : 'DJ'}" aria-label="Find a name" autocomplete="off"></form>
    ${people.length ? `<ol class="people">${people.slice(0, 600).map(([n, c]) => `<li><a href="#/${role}/${enc(n)}"><span>${esc(n)}</span><b>${num(c)}</b></a></li>`).join('')}</ol>` : empty('Nobody by that name', 'Try a shorter spelling.')}`;
}

function personPage(parts) {
  const role = parts[0]; const name = parts[1];
  const all = ((role === 'mc' ? lib.mcs : lib.djs).get(name) || []).filter(shown);
  const now = !all.length && nameNow(role, name); if (now && now !== location.hash) return location.replace(now);
  if (!all.length) return (view.innerHTML = pageHead(name || 'Not found', '', '#/artists') + empty('No sets found', 'Nothing in the library under that name.', '<a class="btn" href="#/artists">DJs and MCs</a>'));
  const evs = countBy(all, (s) => s.events);
  const other = (role === 'mc' ? lib.djs : lib.mcs).has(name);
  view.innerHTML = `${pageHead(name, `${role === 'mc' ? 'MC' : 'DJ'}<i></i>${plural(all.length, 'set')}${other ? `<i></i><a href="#/${role === 'mc' ? 'dj' : 'mc'}/${enc(name)}">Also listed as ${role === 'mc' ? 'a DJ' : 'an MC'}</a>` : ''}`, '#/artists' + (role === 'mc' ? '?role=mc' : ''))}
    <div class="hero-actions">${all.some((s) => !elsewhere(s)) ? `<button class="btn primary" data-action="lucky" data-${role}="${esc(name)}">${icon('dice')}Lucky dip</button>` : ''}<button class="btn" data-action="share-page" data-note="${plural(all.length, 'live set')}, free to stream">${icon('share')}Share</button></div>
    ${histogram(yearHistogram(all), (y) => browseLink({ [role]: [name], y0: y, y1: y }))}
    <section><h2>Played at</h2><div class="chips">${evs.map(([id, c]) => chipLink(lib.eventById.get(id)?.name || id, browseLink({ [role]: [name], e: [id] }), c)).join('')}</div></section>
    <div class="hero-actions"><a class="btn" href="${browseLink({ [role]: [name] })}">${icon('filter')}Filter these sets</a></div>
    <div id="results"></div>`;
  renderList(view.querySelector('#results'), applyFilters({ unsure: true }, all));
}

// ---------- Songs ----------
// Tunes can be looked up in any set that somebody has written a track list for.

const played = (x) => { x.count ??= x.at.reduce((n, at, i) => (i % 2 || !setAtPlace(at) || !shown(setAtPlace(at)) ? n : n + 1), 0); return x.count; };
const songLink = (by, name) => `#/song?by=${enc(by)}&name=${enc(name)}`;
const songList = (some) => `<ul class="songs">${some.map((x) => `<li><a href="${songLink(x.by, x.name)}"><span><strong>${esc(x.name)}</strong>${x.by ? `<span>${esc(x.by)}</span>` : ''}</span><b>${plural(x.count ?? x.sets, 'set')}</b></a></li>`).join('')}</ul>`;
const noSongs = () => empty('The track lists are not here yet', 'They arrive with the newest copy of the library, so check your connection and try again in a minute.');

async function songsPage(parts, params) {
  const q = params.q ? decodeURIComponent(params.q) : '', at = location.hash;
  view.innerHTML = `${pageHead('Songs', haveSongs() ? `${num(lib.songs.tunes)} different tunes, from ${plural(lib.songs.sets, 'set')} where somebody wrote down what was played.` : '')}
    <form class="search" data-action="find-song" role="search">${icon('search')}<input type="search" name="q" value="${esc(q)}" placeholder="Song or artist" aria-label="Find a song" autocomplete="off" enterkeyhint="search"><button class="btn primary" type="submit">Search</button></form>
    <div id="results"></div>`;
  const box = view.querySelector('#results');
  if (!haveSongs()) return (box.innerHTML = noSongs());
  box.innerHTML = '<p class="loading" role="status">Looking through the track lists</p>';
  const hits = q ? (await findSongs(q)).filter(played) : await topSongs();
  if (location.hash !== at || !box.isConnected) return;
  box.innerHTML = hits.length ? `<section><h2>${q ? plural(hits.length, 'song') : 'Played the most'}</h2>${songList(hits.slice(0, 400))}</section>`
    : q ? empty('No song by that name', 'Try one word of the title, or just the artist. Plenty of tapes have no track list, so it may well have been played without anybody writing it down.') : noSongs();
}

async function songPage(parts, params) {
  const by = decodeURIComponent(params.by || ''), name = decodeURIComponent(params.name || ''), at = location.hash;
  const head = (n) => pageHead(name || 'Song', [by && `<a href="#/songs?q=${enc(by)}">${esc(by)}</a>`, n && plural(n, 'set')].filter(Boolean).join('<i></i>'), '#/songs');
  view.innerHTML = `${head(0)}<p class="loading" role="status">Looking through the track lists</p>`;
  const hits = (await songSets(by, name)).filter(([s]) => shown(s));
  if (location.hash !== at) return;
  if (!hits.length) return (view.innerHTML = head(0) + (haveSongs() ? empty('Nothing here', 'That song is not in any track list at the moment.', '<a class="btn" href="#/songs">Songs</a>') : noSongs()));
  // Sets that can be started right at the tune come first.
  const ats = new Map(hits.filter((x) => x[1] > 0).map(([s, t]) => [s.id, t])), sets = applyFilters({ unsure: true }, hits.map((x) => x[0]));
  sets.sort((a, b) => ats.has(b.id) - ats.has(a.id));
  view.innerHTML = `${head(hits.length)}
    <div class="hero-actions"><button class="btn" data-action="share-page">${icon('share')}Share</button></div>
    ${ats.size ? '<p class="quiet">Where somebody noted the time, the set starts at the tune.</p>' : ''}
    <div id="results"></div>`;
  renderList(view.querySelector('#results'), sets, { ats });
  document.title = `${name} | Rave Library`;
}

// ---------- Flyers and artwork ----------

function flyersPage(parts, params) {
  const pick = params.e || '';
  hung = new Set(); const tiles = [];
  for (const [key, sets] of lib.nights) {
    const [id, date] = key.split('/');
    if (pick && id !== pick) continue;
    const front = sets.find((s) => s.platform === 'mixcloud' && s.hasCover && (s.conf > 0 || store.setting('unsure')));
    if (front) tiles.push({ id, date, front });
  }
  tiles.sort((a, b) => a.date.localeCompare(b.date));
  const evs = lib.events.filter(sizeOf).sort((a, b) => sizeOf(b) - sizeOf(a));
  const originals = lib.flyers.filter((f) => !pick || f.e === pick);
  view.innerHTML = `${pageHead('Flyers and artwork', 'Original flyers first, then cover art from the uploads, one per night. Tap a cover to open its tape pack.')}
    <div class="facets"><a class="chip${pick ? '' : ' is-on'}" href="#/flyers">All events</a>${evs.slice(0, 40).map((e) => `<a class="chip${pick === e.id ? ' is-on' : ''}" href="#/flyers?e=${e.id}">${esc(e.name)}</a>`).join('')}</div>
    ${originals.length ? `<section><h2>Original flyers</h2>${flyerWall(originals, true)}</section><h2>Cover art</h2>` : ''}
    ${tiles.length ? `<div class="wall" id="wall"></div><div class="sentinel"></div>` : empty('No artwork yet', 'Artwork appears here once dated sets have been found.')}`;
  const wall = view.querySelector('#wall'); if (!wall) return;
  let shown = 0;
  const more = () => {
    wall.insertAdjacentHTML('beforeend', tiles.slice(shown, shown + 48).map((t) => {
      const e = lib.eventById.get(t.id);
      return `<a class="tile" href="#/night/${t.id}/${t.date}" style="--c1:${e.colors[0]};--c2:${e.colors[1]}"${cover(t.front, 320)}><span><strong>${esc(e.name)}</strong><time>${fmtNight(t.date)}</time></span></a>`;
    }).join(''));
    shown += 48;
    if (shown >= tiles.length) view.querySelector('.sentinel')?.remove();
  };
  more();
  if (shown < tiles.length) { observer = new IntersectionObserver((en) => { if (en.some((x) => x.isIntersecting)) more(); }, { rootMargin: '800px' }); observer.observe(view.querySelector('.sentinel')); }
}

// ---------- Saved ----------

function savedPage(parts, params) {
  const tab = params.tab || 'favs';
  const get = (ids) => ids.map((id) => lib.byId.get(id)).filter(Boolean);
  const lists = { favs: get(store.favs()), queue: get(store.queue()), history: get(store.history().map((h) => h.id)), notes: get(Object.keys(store.notes())) };
  const names = { favs: 'Favourites', queue: 'Queue', history: 'Played', notes: 'Notes' };
  const blanks = {
    favs: ['No favourites yet', 'Tap the heart on any set to keep it here.'],
    queue: ['Nothing queued', 'Open a set and choose Add to queue. Queued sets play one after another.'],
    history: ['Nothing played yet', 'Sets you play are listed here so you can find them again.'],
    notes: ['No notes yet', 'Open a set to write a note about it, such as a tune ID or who you were with.'],
  };
  if (inApp() && device === 'iphone') blanks.favs[1] += ' Any you saved in Safari are still in Safari: open Saved there, save a backup, then load it below.';
  view.innerHTML = `${pageHead('Saved', 'Kept on this device only. Back it up before changing phone.')}
    <div class="tabs" role="tablist">${Object.keys(names).map((k) => `<a role="tab" aria-selected="${tab === k}" class="${tab === k ? 'is-on' : ''}" href="#/saved${k === 'favs' ? '' : '?tab=' + k}">${names[k]}<b>${lists[k].length}</b></a>`).join('')}</div>
    ${tab === 'queue' && lists.queue.length ? `<div class="hero-actions"><button class="btn primary" data-action="next">${icon('play')}Play the queue</button><button class="btn" data-action="clear-queue">${icon('trash')}Clear queue</button></div>` : ''}
    ${tab === 'history' && lists.history.length ? `<div class="hero-actions"><button class="btn" data-action="clear-history">${icon('trash')}Clear played list</button></div>` : ''}
    <div id="results"></div>
    <section class="backup"><h2>Back up</h2><p class="quiet">Save your favourites, queue, played list and notes to a file, or load them from one.</p>
      <div class="hero-actions"><button class="btn" data-action="export">Save a backup</button><label class="btn">Load a backup<input type="file" accept="application/json,.json" data-action="import" hidden></label></div></section>`;
  const target = view.querySelector('#results');
  if (!lists[tab].length) target.innerHTML = empty(...blanks[tab], lib.sets.length ? '<a class="btn" href="#/browse">Browse sets</a>' : '');
  else if (tab === 'notes') target.innerHTML = `<ul class="rows">${lists.notes.map((s) => setRow(s).replace('</li>', `<p class="row-note">${esc(store.note(s.id))}</p></li>`)).join('')}</ul>`;
  else renderList(target, lists[tab]);
}

// ---------- Help ----------

function helpPage(parts, params) {
  const s = lib.front.total.all; const unsure = s - lib.front.total.sure;
  view.innerHTML = `${pageHead('Help', '')}
    <section><h2>Get the app</h2><p>Put the Rave Library on your phone or computer and it opens like any other app. It’s free, and you don’t need an app store.</p><div class="hero-actions"><a class="btn" href="#/app"${offer() ? ' data-action="get-app"' : ''}>${icon('phone')}${inApp() ? 'Put it on another phone' : 'Get the app'}</a></div></section>
    <section><h2>Tell your mates</h2><p>Send them the link, or let them scan the code off your screen. To share one set, tap Share while it is playing.</p><div class="hero-actions"><button class="btn" data-action="share-app">${icon('share')}Share the Rave Library</button></div></section>
    <section id="suggest"><h2>Add a set</h2><p class="quiet">Found a recording that is not in here? Paste the link. If it opens and its title reads like a rave set, it goes in by itself, usually within a few hours. Looking for one instead? See the <a href="#/wanted">wanted list</a>.</p>
      ${setForm()}</section>
    <section><h2>How it works</h2>
      <p>Several times a day a finder looks through public uploads on Mixcloud, HearThis, the Internet Archive, YouTube, Odysee and podcasts for recordings from these events, and follows up links that ravers send in. It reads each upload's title to work out the event, the date, the DJ and the MC. It never copies the audio: every set plays from its original upload, so if an uploader takes a tape down it disappears from here too.</p>
      <p>Where somebody has written down what was played, the set has a track list, and searching finds the songs in it. Tap a time to go straight to that tune. Plenty of old tapes were never written down, and Mixcloud does not share its track lists with apps. If you know the tunes in a set, open it and add them.</p>
      <p>SoundCloud does not let an app copy its lists either, so only single sets from there are in here.${lib.crates.length ? ' These collections are worth a look on SoundCloud itself:' : ''}</p>
      ${lib.crates.length ? `<div class="chips">${lib.crates.map((c) => `<a class="chip" href="https://soundcloud.com/${esc(c.u)}" target="_blank" rel="noopener">${esc(c.t)}${icon('out')}</a>`).join('')}</div>` : ''}
      <p>Dizstruxshon, Dekadance, Retrospekt and the other Doncaster Warehouse nights are the exception. Their recordings are sold by Doncaster Warehouse, who ran the nights, so they aren’t streamed here. <a href="#/shop">See what they have on sale</a>.</p>
      <p>Old tapes are labelled by hand, so some details will be wrong or missing. Each set carries one of three marks.</p>
      <dl class="marks"><dt>Full details</dt><dd>The upload names the event, the DJ and the date.</dd><dt>Partial</dt><dd>The event is clear but something is missing, usually the date.</dd><dt>Unsure match</dt><dd>It might not be from the event at all. These are hidden unless you switch them on.</dd></dl>
      <button class="option${store.setting('unsure') ? ' is-on' : ''}" data-action="setting-unsure" aria-pressed="${!!store.setting('unsure')}"><span>Show unsure matches everywhere<small>${plural(unsure, 'set')} of ${num(s)}</small></span>${icon('check')}</button>
      <p class="quiet">Spotted a mistake? Open the set and tap Report a problem.</p></section>
    <section><h2>Thanks to</h2><p>The people who taped these nights, kept the tapes for thirty years and uploaded them, above all <a href="https://www.mixcloud.com/Dizzyuk/" target="_blank" rel="noopener">Rave Archive UK</a> and the uploaders named on each set. Flyers and logos belong to the promoters and artists who made them. Some recordings were tracked down through <a href="https://www.mixesdb.com" target="_blank" rel="noopener">MixesDB</a>, where fans write down what was played, <a href="https://www.ukraves.co.uk" target="_blank" rel="noopener">UK Raves</a>, a diary of past nights, and the <a href="https://podcastindex.org" target="_blank" rel="noopener">Podcast Index</a>, an open list of every podcast.</p>
      <p class="quiet">${lib.generated ? `Library last updated ${new Date(lib.generated).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}. ` : ''}<button class="link" data-action="refresh">Check for updates</button></p>
      <p class="quiet">The app adds one to a public total when somebody opens it, plays a set or goes through to the shop. It doesn’t know or keep who you are. <a href="#/visitors">See the numbers</a>.</p></section>`;
  if (params.suggest) requestAnimationFrame(() => view.querySelector('#suggest')?.scrollIntoView());
}

// ---------- Get the app ----------

function appPage(parts, params) {
  const kind = DEVICES[params.for] ? params.for : device, mine = kind === device && !inApp(), saved = Object.keys(store.notes()).length + store.favs().length;
  const button = mine && canAsk() ? `<div class="hero-actions"><button class="btn primary big" data-action="get-app">${icon('phone')}Install the app</button></div>` : '';
  const there = mine && !button && hasApp(), how = button ? '' : there ? `<details class="more-help"><summary>Can’t find it?</summary><p>If it has been taken off, put it back like this.</p>${steps(kind)}</details>` : steps(kind);
  view.innerHTML = `${pageHead('Get the app', 'Put the Rave Library on your phone or computer and it opens like any other app. It’s free, and you don’t need an app store.', '#/')}
    <div class="tabs" role="tablist">${Object.entries(DEVICES).map(([k, name]) => `<a role="tab" aria-selected="${k === kind}" class="${k === kind ? 'is-on' : ''}" href="#/app?for=${k}">${name}</a>`).join('')}</div>
    ${inApp() && kind === device ? '<p class="lead">You’re in the app now. This is how to put it on another one.</p>' : there ? '<p class="lead">It’s on here already.</p>' : ''}
    ${mine && inside ? `<p class="lead">You’re inside ${inside === 'another app' ? 'another app' : esc(inside)}, which can’t do this. Open the page in ${device === 'iphone' ? 'Safari' : 'Chrome'} first.</p>` : ''}
    ${there ? '' : button + how}
    ${mine && inside ? `<div class="hero-actions"><button class="btn" data-action="copy-get-app">Copy the link instead</button></div>` : `<p class="look"><img src="icons/icon-192.png" width="60" height="60" alt="The Rave Library icon, five coloured spines on a shelf"><span>${there ? 'Look' : 'Then look'} for this ${kind === 'computer' ? 'with your other apps' : 'on your home screen'}.</span></p>`}
    ${there ? how : ''}
    ${mine && device === 'iphone' && saved ? `<section><h2>Your saved sets</h2><p>The app starts with an empty Saved list. To bring yours with you, <a class="link" href="#/saved">open Saved</a> and save a backup first, then load it in the app.</p></section>` : ''}
    <section><h2>Helping a mate?</h2><p>Send them this page. It works out what they are using and shows them where to tap.</p><div class="hero-actions"><button class="btn" data-action="share-get-app">${icon('share')}Send this page</button></div></section>`;
}
// The button on the front page and in the menu comes and goes as the browser makes up its mind.
const menuButton = () => { const link = document.getElementById('nav-app'); if (link) link.hidden = !offer(); };
function appButtons() {
  menuButton();
  if (document.body.dataset.page === 'app') { lastHash = ''; route(); } else if (!offer()) view.querySelector('.get-app')?.remove();
}
addEventListener('app-ready', appButtons);
addEventListener('appinstalled', () => { noteApp(() => addOne('apps')); toast('Done. Look for it with your other apps.'); appButtons(); });

// ---------- Passing it on ----------

const SITE = 'https://ravelibrary.github.io/';
const INVITE = () => `${num(Math.floor((lib.front?.total.sure || 250000) / 1000) * 1000)}+ live rave sets, all free to stream. Uprising, Helter Skelter, Dreamscape, New Monkey and loads more.`;
function shareApp() {
  const words = encodeURIComponent(`${INVITE()}\n${SITE}`), out = 'target="_blank" rel="noopener"';
  openSheet(`<header class="sheet-head"><h2>Share the Rave Library</h2><button class="icon-btn" data-action="close-sheet" aria-label="Close">${icon('close')}</button></header>
    <div class="sheet-body pass-on">
      <a class="btn wa" href="https://wa.me/?text=${words}" ${out}>WhatsApp</a>
      <a class="btn fb" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(SITE)}" ${out}>Facebook</a>
      ${matchMedia('(pointer: coarse)').matches ? `<a class="btn" href="sms:?&body=${words}">Text message</a>` : ''}
      <button class="btn" data-action="copy-app">Copy the link</button>
      ${navigator.share ? '<button class="btn" data-action="share-more">Another app</button>' : ''}
      <figure><img src="icons/qr.svg" width="200" height="200" alt="QR code that opens the Rave Library"><figcaption>Stood next to them? Get them to point their camera at this.</figcaption></figure>
    </div>`);
}

// ---------- Visitor count ----------
// Plain totals and nothing else: new visitors, visits, people arriving from Facebook, sets played, and taps through to the shop.
// Abacus is a free public counter. It is sent the name of the total to add one to, and no other details.

const COUNTER = 'https://abacus.jasoncameron.dev';
const COUNTS = 'ravelibrary-github-io';
const live = location.hostname === 'ravelibrary.github.io' && !navigator.webdriver;
const dayKey = (back = 0) => new Date(Date.now() - back * 864e5).toISOString().slice(0, 10);
const addOne = (k) => { if (live) fetch(`${COUNTER}/hit/${COUNTS}/${k}`, { referrerPolicy: 'no-referrer', credentials: 'omit', keepalive: true }).catch(() => {}); };
const readCount = (k) => fetch(`${COUNTER}/get/${COUNTS}/${k}`, { referrerPolicy: 'no-referrer', credentials: 'omit' }).then((r) => (r.ok ? r.json() : r.status === 404 ? { value: 0 } : Promise.reject(new Error(r.status)))).then((r) => r.value || 0);

function countVisit() {
  try {
    if (!localStorage.getItem('rl-visitor')) {
      localStorage.setItem('rl-visitor', dayKey());
      // On an iPhone the app keeps its own records, so the first time it opens is somebody already counted in the browser.
      if (!(inApp() && device === 'iphone')) {
        addOne('visitors'); addOne('new-' + dayKey());
        if (/facebook|fbclid/i.test(document.referrer + location.search)) addOne('from-facebook');
      }
    }
    if (inApp()) noteApp(() => addOne('apps'));
    if (localStorage.getItem('rl-last') !== dayKey()) { localStorage.setItem('rl-last', dayKey()); addOne('visits'); addOne('day-' + dayKey()); }
  } catch { /* private browsing with storage switched off: not counted */ }
}

// Taps through to Doncaster Warehouse: every one, and the first from each device.
function countShop(ev) {
  if (ev.type === 'auxclick' && ev.button !== 1) return;
  if (!ev.target.closest?.('a[href^="https://www.doncasterwarehouse.co.uk/"]')) return;
  addOne('shop');
  try { if (!localStorage.getItem('rl-shop')) { localStorage.setItem('rl-shop', dayKey()); addOne('shop-people'); } } catch { /* storage switched off */ }
}
document.addEventListener('click', countShop, true);
document.addEventListener('auxclick', countShop, true);

async function visitorsPage() {
  document.title = 'Visitors | Rave Library';
  view.innerHTML = `${pageHead('Visitors', 'How many people have opened the Rave Library since counting began on 26 December 2026.', '#/help')}<div id="counts"><p class="quiet">Fetching the numbers</p></div>`;
  const box = view.querySelector('#counts');
  try {
    const [visitors, facebook, plays, apps, shopPeople, shopTaps, ...days] = await Promise.all([readCount('visitors'), readCount('from-facebook'), readCount('plays'), readCount('apps'), readCount('shop-people'), readCount('shop'), ...Array.from({ length: 7 }, (_, i) => readCount('day-' + dayKey(i)))]);
    if (!box.isConnected) return;
    const row = (k, v) => `<div><dt>${k}</dt><dd>${num(v)}</dd></div>`;
    box.innerHTML = `<dl class="facts">${row('People', visitors)}${row('From Facebook', facebook)}${row('Sets played', plays)}${row('Got the app', apps)}</dl>
      <section><h2>Through to Doncaster Warehouse</h2><p class="quiet">Counted since 30 December.</p><dl class="facts">${row('People', shopPeople)}${row('Shop links tapped', shopTaps)}</dl></section>
      <section><h2>Last 7 days</h2><dl class="facts">${days.map((n, i) => row(i === 0 ? 'Today' : i === 1 ? 'Yesterday' : fmtNight(dayKey(i)), n)).join('')}</dl></section>
      <p class="quiet">Someone who opens it on two devices, or in two browsers, counts as two people. The daily figures count each device once a day. The app has been counted since 27 December.</p>`;
  } catch { if (box.isConnected) box.innerHTML = empty('The counter is not answering', 'Try again in a few minutes. Nothing has been lost.'); }
}

let lastPlayed = '';
document.addEventListener('player:change', () => { const id = player.current()?.id || ''; if (id && id !== lastPlayed) addOne('plays'); lastPlayed = id; });

// ---------- The shop ----------
// Recordings sold by the people who ran the nights (data/shop.json). The page is laid out like any other event's: the years
// across the top, the nights in date order, a wall of covers. The one difference is that nothing on it plays. Every card opens
// the page on their website where that recording is sold.

const SHOP_COLORS = { bitd: ['#FF4D97', '#FFD84A'], diz: ['#FF4D97', '#FFD84A'], retro: ['#3FE0D0', '#7A5CFF'], more: ['#FF7A3D', '#FF4D97'], bounce: ['#7CF55C', '#12463F'], single: ['#31D7FF', '#1B2E7A'], offer: ['#FFD84A', '#7A2B1F'] };
const shopYear = (x) => (x.n?.length ? +x.n[0].slice(0, 4) : x.y || 0), shopDay = (x) => x.n?.[0] || (x.y ? String(x.y) : '');
const shopWhen = (x) => [(x.n || []).map(fmtNight).join(' and ') || (x.y ? String(x.y) : ''), x.v, x.x].filter(Boolean).join(', ');
// Their own picture of the pack. Only its address is kept (data/shopart.json): the picture itself comes from their website, at the
// size asked for. 'fit' gives the whole picture, for the cards; 'fill' gives its middle as a square, for the wall.
const shopPic = (x, how) => { const a = lib.shop.art?.[x.s]; return a && lib.shop.artAt ? `${lib.shop.artAt}${a[0]}/v1/${how}/file.jpg` : ''; };
// The card's picture keeps the shape of the cover, within reason: most are upright pack covers, the single CDs are wider than tall.
const shopShape = (x) => { const a = lib.shop.art?.[x.s]; return a?.[1] ? ` style="--r:${Math.min(134, Math.max(75, a[1])) / 100}"` : ''; };
function shopCard(x) {
  const [c1, c2] = SHOP_COLORS[x.g] || SHOP_COLORS.diz, when = shopWhen(x), src = shopPic(x, 'fit/w_180,h_240,q_85');
  // Who played, for whole nights the library knew well.
  const kind = x.o ? 'Sold out for now' : x.f || '', who = onTheNight(x), more = [when ? kind : '', who ? 'On the night: ' + who.join(', ') : ''].filter(Boolean).join('. ');
  return `<a class="night" href="${esc(lib.shop.base + x.s)}" target="_blank" rel="noopener" style="--c1:${c1};--c2:${c2}">
    <span class="art" aria-hidden="true"${src ? shopShape(x) : ''}><b>${/USB/.test(x.f) ? 'USB' : 'CD'}</b>${src ? pic(src) : ''}</span>
    <span class="night-text"><time>${esc(when || kind)}</time><strong>${esc(x.t)}</strong><span data-item="${esc(x.s)}">${esc(more)}</span></span>${icon('out')}
  </a>`;
}
// The covers on their own, as the flyers of any other event are shown: the picture and its date. One with no date, or whose
// picture is missing or won't load, shows its name.
function shopWall(list) {
  return `<div class="wall covers">${list.map((x) => {
    const [c1, c2] = SHOP_COLORS[x.g] || SHOP_COLORS.diz, src = shopPic(x, 'fill/w_400,h_400,al_c,q_85'), when = (x.n || []).map(fmtNight).join(' and ') || (x.y ? String(x.y) : '');
    return `<a class="tile${src && when ? '' : ' bare'}" href="${esc(lib.shop.base + x.s)}" target="_blank" rel="noopener" title="${esc(x.t)}" style="--c1:${c1};--c2:${c2}">${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" onerror="this.closest('.tile').classList.add('bare'); this.remove()">` : ''}<span><strong>${esc(x.t)}</strong>${when ? `<time>${esc(when)}</time>` : ''}</span></a>`;
  }).join('')}</div>`;
}
function shopPage(parts, params) {
  const shop = lib.shop, lead = lib.events.find((e) => e.lead), group = lib.groups.find((g) => g.id === lead?.group)?.name, [c1, c2] = lead?.colors || SHOP_COLORS.diz;
  const head = (sub = '') => `<header class="event-head" style="--c1:${c1};--c2:${c2}"><a class="back" href="#/events" aria-label="All events">${icon('back')}</a><h1>Dizstruxshon<small>Sold by Doncaster Warehouse</small></h1>${sub ? `<p>${sub}</p>` : ''}</header>`;
  if (shop === null) return (view.innerHTML = head() + '<p class="loading" role="status">Fetching the shop list</p>');
  if (!shop) return (view.innerHTML = head() + empty('The shop list did not load', 'You can still go straight to Doncaster Warehouse, where Dizstruxshon’s recordings are sold.', `<a class="btn primary" href="https://www.doncasterwarehouse.co.uk/store" target="_blank" rel="noopener">Visit Doncaster Warehouse${icon('out')}</a>`));
  // Oldest first, as the nights of any event are. A pack with only a year on it comes before that year's nights.
  const dated = shop.items.filter(shopYear).sort((a, b) => shopDay(a).localeCompare(shopDay(b)) || a.t.localeCompare(b.t)), undated = shop.items.filter((x) => !shopYear(x));
  const years = new Map(); for (const x of dated) years.set(shopYear(x), (years.get(shopYear(x)) || 0) + 1);
  const walled = Object.keys(shop.art || {}).length > 0, tab = params.tab === 'all' || (params.tab === 'flyers' && walled) ? params.tab : 'nights', y = tab === 'nights' && years.has(+params.y) ? +params.y : 0, span = [...years.keys()];
  const cards = (list) => `<div class="nights shop-cards">${list.map(shopCard).join('')}</div>`;
  view.innerHTML = `${head([lead?.city, group, plural(shop.items.length, 'recording'), span.length ? `${Math.min(...span)} to ${Math.max(...span)}` : ''].filter(Boolean).map(esc).join('<i></i>'))}
    <p class="lead">Dizstruxshon and its sister nights aren’t streamed here. Doncaster Warehouse, who put them on, sell the recordings. Tap a night to see it in their shop.</p>
    <div class="hero-actions">${shop.links.map((l, i) => `<a class="btn${i ? '' : ' primary'}" href="${esc(l.u)}" target="_blank" rel="noopener">${esc(l.t)}${icon('out')}</a>`).join('')}<button class="btn" data-action="share-page" data-title="Dizstruxshon" data-note="the nights on CD and USB, sold by Doncaster Warehouse">${icon('share')}Share</button></div>
    ${histogram(yearRow(years), (yy) => `#/shop?y=${yy}`, 'recording')}
    <div class="tabs" role="tablist">${[['nights', 'Nights', dated.length], ['all', 'All recordings', shop.items.length], ...(walled ? [['flyers', 'Flyers', null]] : [])].map(([k, label, n]) => `<a role="tab" aria-selected="${tab === k}" class="${tab === k ? 'is-on' : ''}" href="#/shop${k === 'nights' ? '' : '?tab=' + k}">${label}${n != null ? `<b>${num(n)}</b>` : ''}</a>`).join('')}</div>
    <div id="results">${tab === 'all' ? shop.groups.map((g) => { const l = shop.items.filter((x) => x.g === g.id); return l.length ? `<section id="g-${esc(g.id)}"><h2>${esc(g.name)}</h2>${cards(l)}</section>` : ''; }).join('')
    : tab === 'flyers' ? `${shopWall([...dated, ...undated])}<p class="quiet">These are the shop’s own pictures of each pack, and they load from the Doncaster Warehouse website. Tap one to see it there. Flyers and covers belong to the promoters and artists who made them.</p>`
    : `${y ? `<div class="active"><a class="chip is-on" href="#/shop" aria-label="Remove filter ${y}">${y}${icon('close')}</a><a class="clear" href="#/shop">All years</a></div>` : ''}${cards(y ? dated.filter((x) => shopYear(x) === y) : dated)}${!y && undated.length ? `<section><h2>No exact date</h2>${cards(undated)}</section>` : ''}`}</div>
    <p class="quiet">${esc(shop.about)}</p>`;
  // A spine such as Retrospekt's opens the page at its own shelf, once, and not again after the reader has moved. A year or a tab
  // picked on this page keeps the years at the top of the screen, so that what the tap changed is in sight.
  if (scrolls.get(location.hash)) return;
  const here = lastHash.startsWith('#/shop') && lastHash !== location.hash ? view.querySelector('.years, .tabs') : null, shelf = params.g && tab === 'all' && document.getElementById('g-' + params.g);
  if (shelf) requestAnimationFrame(() => requestAnimationFrame(() => shelf.scrollIntoView()));
  else if (here) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, Math.max(0, here.getBoundingClientRect().top + window.scrollY - 14))));
}

// ---------- Wanted ----------
// Sets people are hunting for. An entry moves to "Turned up" by itself once the library has that night with that DJ.

const wantName = (x) => [...x.djs, ...x.mcs.map((m) => 'MC ' + m)].join(' & ') || lib.eventById.get(x.event)?.name || 'A set';
const wantNight = (x) => [lib.eventById.get(x.event)?.name, x.night].filter(Boolean).join(': ');
const setAt = (key) => ['youtube', 'mixcloud', 'archive', 'hearthis', 'soundcloud'].map((p) => lib.byId.get(idOf(p, key))).find(Boolean);
const turnedUp = (x) => (x.date && x.djs.length ? lib.sets.filter((s) => s.date === x.date && (!x.event || s.events.includes(x.event)) && x.djs.some((d) => s.djs.includes(d)) && !x.clips.includes(s.key)) : []);

function setForm(want) {
  return `<form class="form" data-action="suggest"${want ? ` data-want="${esc(want.id)}"` : ''}>
    <label>Link to the set<input name="url" type="url" required placeholder="Mixcloud, YouTube, SoundCloud or archive.org link" inputmode="url"></label>
    ${want ? '' : `<label>Event<input name="event" list="event-names" placeholder="Uprising"></label>
    <div class="cols"><label>DJ<input name="dj"></label><label>MC<input name="mc"></label></div>
    <label>Date, if you know it<input name="date" placeholder="14 Dec 1996"></label>${eventNames()}`}
    <label>Anything else<textarea name="note" rows="2"></textarea></label>
    <div class="hero-actions"><button class="btn primary" type="submit">${icon('share')}Send link</button></div>
    <p class="quiet">This goes on a public noticeboard without your name, so leave out anything private.</p>
  </form>`;
}
const eventNames = () => `<datalist id="event-names">${lib.events.filter((e) => !e.shop).map((e) => `<option value="${esc(e.name)}">`).join('')}</datalist>`;

function wantedPage(parts, params) {
  const all = lib.wanted.map((x) => ({ x, hits: turnedUp(x) }));
  const open = all.filter((r) => !r.hits.length);
  const done = all.filter((r) => r.hits.length);
  view.innerHTML = `${pageHead('Wanted sets', 'If you taped one of these, or know where it is, you could make somebody’s year.', '#/')}
    ${open.length ? `<ul class="wants">${open.map(({ x }) => `<li style="${eventStyle({ events: [x.event] })}">
      <h2>${esc(wantName(x))}</h2>
      <p>${esc(wantNight(x))}${x.date || x.year ? `<time>${esc(fmtDate(x))}</time>` : ''}</p>
      ${x.note ? `<p class="quiet">${esc(x.note)}</p>` : ''}
      <div class="hero-actions"><button class="btn" data-action="have" data-id="${esc(x.id)}">I know where it is</button>${x.clips.map(setAt).filter(Boolean).slice(0, 3).map((s, i) => `<button class="btn" data-action="play" data-id="${s.id}">${icon('play')}Clip ${i + 1}</button>`).join('')}</div></li>`).join('')}</ul>` : empty('Nothing on the list', 'Every set people have asked for has turned up. Ask for another below.')}
    ${done.length ? `<section><h2>Turned up</h2><ul class="rows">${done.map((r) => setRow(r.hits[0])).join('')}</ul></section>` : ''}
    <section id="ask"><h2>Ask for a set</h2>
      <p class="quiet">Say who was playing and which night. It joins this list within a few hours, and the finder looks for it every day.</p>
      <form class="form" data-action="ask">
        <div class="cols"><label>DJ<input name="dj" placeholder="Topgroove"></label><label>MC<input name="mc"></label></div>
        <label>Event<input name="event" list="event-names" placeholder="Uprising"></label>${eventNames()}
        <label>Date or year<input name="date" placeholder="10 Dec 2005"></label>
        <div class="hero-actions"><button class="btn primary" type="submit">Add to the list</button></div>
      </form></section>`;
  if (params.ask) requestAnimationFrame(() => view.querySelector('#ask')?.scrollIntoView());
}

// ---------- Set details ----------

async function setPage(parts) {
  const set = lib.byId.get(parts[1]);
  if (!set) {
    if (keptBack(parts[1])) return toShop();
    view.innerHTML = pageHead('Finding that set', '', '#/');
    const at = location.hash, now = await movedTo(parts[1] || '');
    if (location.hash !== at) return;
    if (now) return location.replace('#/set/' + now.id);
    view.innerHTML = pageHead('Set not found', '', '#/') + empty('That set is no longer here', 'The upload may have been taken down.', '<a class="btn" href="#/browse">Browse sets</a>');
    return;
  }
  // A shared link lands on the set's night, or its event, with the details open on top.
  const e = lib.eventById.get(set.events[0]);
  if (set.date.length === 10 && e) nightPage(['night', e.id, set.date]); else if (e) eventPage(['event', e.id], {}); else home();
  details(set);
}

// dip is set when a lucky dip picked it: what to pick from if they want another go.
function details(set, dip = null) {
  const e = lib.eventById.get(set.events[0]);
  const fav = store.isFav(set.id);
  const fact = (label, html) => (html ? `<div><dt>${label}</dt><dd>${html}</dd></div>` : '');
  const links = (names, role) => names.map((n) => `<a href="#/${role}/${enc(n)}">${esc(n)}</a>`).join(', ');
  const night = set.date.length === 10 && e ? lib.nights.get(`${e.id}/${set.date}`) || [] : [];
  const mark = ['Unsure match: this might not be from the event at all.', 'Partial details: the event is clear but something is missing.', 'Full details: the upload names the event, the DJ and the date.'][set.conf];
  openSheet(`
    <header class="sheet-head"><h2>${dip ? 'Lucky dip' : 'Set details'}</h2><button class="icon-btn" data-action="close-sheet" aria-label="Close">${icon('close')}</button></header>
    <div class="sheet-body detail" style="${eventStyle(set)}">
      <div class="detail-top">
        ${art(set, 320)}
        <div><h3>${esc(headline(set))}</h3><p>${esc(eventLine(set))}</p><p><time>${esc(fmtDate(set))}</time></p></div>
      </div>
      <div class="detail-actions">
        ${dip ? `<button class="btn primary again" data-action="lucky"${Object.entries(dip).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}>${icon('dice')}Dip again</button>` : `<button class="btn primary" data-action="play" data-id="${set.id}">${icon('play')}Play</button>
        <button class="btn" data-action="queue" data-id="${set.id}">${icon('queue')}Add to queue</button>`}
        <button class="btn fav${fav ? ' is-on' : ''}" data-action="fav" data-id="${set.id}" aria-pressed="${fav}">${icon('heart')}<span>${fav ? 'Saved' : 'Save'}</span></button>
        <button class="btn" data-action="share" data-id="${set.id}">${icon('share')}Share</button>
      </div>
      ${dip ? '<p class="quiet">It should be playing now. No sound? Close this and press play.</p>' : ''}
      <dl class="facts">
        ${fact(set.djs.length > 1 ? 'DJs' : 'DJ', links(set.djs, 'dj'))}
        ${fact(set.mcs.length > 1 ? 'MCs' : 'MC', links(set.mcs, 'mc'))}
        ${fact('Event', set.events.map((id) => `<a href="#/event/${id}">${esc(lib.eventById.get(id)?.name || id)}</a>`).join(', '))}
        ${fact('Venue', esc(set.venue))}
        ${fact('Place', set.venue.includes(set.city) ? '' : esc(set.city))}
        ${fact('Arena', esc(set.arena))}
        ${fact('Sound', esc(set.genres.join(', ')))}
        ${fact('Length', esc([fmtLength(set.duration), set.part].filter(Boolean).join(', ')))}
        ${set.platform === 'web' ? fact('Shared by', esc(siteName(set))) : set.platform === 'podcast' ? fact('Podcast', esc(set.uploader)) : fact('Uploaded by', `${esc(set.uploader)} on ${PLATFORM_NAME[set.platform]}`)}
        ${fact('Upload title', esc(set.title))}
      </dl>
      <p class="quiet mark c${set.conf}">${mark}</p>
      <div class="chips">
        <a class="chip" href="${esc(set.url)}" target="_blank" rel="noopener">${set.platform === 'podcast' ? 'Open the podcast' : `Open on ${esc(siteName(set))}`}${icon('out')}</a>
        <span data-more="${set.id}">${moreLinks(set)}</span>
        ${night.length > 1 ? `<a class="chip" href="#/night/${e.id}/${set.date}">All ${night.length} sets from this night</a>` : ''}
      </div>
      <section class="tunes" id="tunes"></section>
      <label class="note">Your note<textarea rows="2" data-action="note" data-id="${set.id}" placeholder="Tune IDs, who you were with, anything">${esc(store.note(set.id))}</textarea></label>
      <button class="link" data-action="report" data-id="${set.id}">${icon('flag')}Report a problem with this set</button>
    </div>`, { wide: true });
  if (!extrasOf(set)) loadExtras(set).then(() => { const box = document.querySelector(`[data-more="${set.id}"]`); if (box) box.innerHTML = moreLinks(set); });
  hangTunes(set, document.getElementById('tunes'));
}
// What was played, in order. With a time beside a tune, tapping it goes straight there.
async function hangTunes(set, box, all = false) {
  const list = await tracksOf(set); if (!box.isConnected) return;
  if (!list.length) { box.innerHTML = haveSongs() ? `<p class="quiet">Nobody has written down the tunes in this one yet. <button class="link" data-action="add-tunes" data-id="${set.id}">Add them</button></p>` : ''; return; }
  const most = 12, some = all || list.length <= most + 3 ? list : list.slice(0, most), timed = list.some((t) => t.at >= 0), skips = canSkip(set);
  const few = set.duration > 1200 && list.length < set.duration / 600; // a tune or two that somebody named, rather than the lot
  box.innerHTML = `<h3>${few ? 'Some of the tracks' : 'Tracks played'}</h3><ol${timed ? ' class="timed"' : ''}>${some.map((t) => `<li>${timed ? (t.at < 0 ? '<span></span>' : skips ? `<button data-action="play" data-id="${set.id}" data-at="${t.at || 1}" aria-label="Play from ${clock(t.at)}">${clock(t.at)}</button>` : `<span>${clock(t.at)}</span>`) : ''}<a href="${songLink(t.by, t.name)}"><strong>${esc(t.name)}</strong>${t.by ? `<span>${esc(t.by)}</span>` : ''}</a></li>`).join('')}</ol>
    ${some.length < list.length ? `<button class="link" data-action="all-tunes" data-id="${set.id}">All ${list.length} tracks</button>` : ''}${few ? `<p class="quiet"><button class="link" data-action="add-tunes" data-id="${set.id}">Add some more</button></p>` : ''}`;
}
function tunesSheet(set) {
  openSheet(`<header class="sheet-head"><h2>Add the tunes</h2><button class="icon-btn" data-action="close-sheet" aria-label="Close">${icon('close')}</button></header>
    <form class="sheet-body form" data-action="send-tunes" data-id="${set.id}">
      <p class="quiet">${esc([headline(set), eventLine(set), fmtDate(set)].filter(Boolean).join(', '))}</p>
      <label>One tune on each line, artist first<textarea name="tunes" rows="9" maxlength="3000" required placeholder="Baby D - Let Me Be Your Fantasy&#10;12:40 Awesome 3 - Don’t Go"></textarea></label>
      <p class="quiet">Put the time in front if you know it. This goes on a public noticeboard without your name.</p>
      <div class="hero-actions"><button class="btn primary" type="submit">Send the tunes</button></div>
    </form>`);
}
// Spare copies and a tracklist, if there are any.
function moreLinks(set) {
  const { alt = [], page = '' } = extrasOf(set) || {};
  return alt.map((a) => `<a class="chip" href="${esc(linkFor(a.platform, a.key))}" target="_blank" rel="noopener">Another copy on ${esc(siteName(a))}${icon('out')}</a>`).join('')
    + (page ? `<a class="chip" href="https://www.mixesdb.com/w/${esc(page)}" target="_blank" rel="noopener">Tracklist page on MixesDB${icon('out')}</a>` : '');
}

function reportSheet(set) {
  openSheet(`<header class="sheet-head"><h2>Report a problem</h2><button class="icon-btn" data-action="close-sheet" aria-label="Close">${icon('close')}</button></header>
    <form class="sheet-body form" data-action="send-report" data-id="${set.id}">
      <p class="quiet">${esc(headline(set))}, ${esc(eventLine(set))} ${esc(fmtDate(set))}</p>
      <label>What is wrong?<select name="kind"><option>Wrong event</option><option>Wrong DJ or MC</option><option>Wrong date</option><option>Link is dead</option><option>Not a live set</option><option>Something else</option></select></label>
      <label>What should it say?<textarea name="fix" rows="3" required></textarea></label>
      <div class="hero-actions"><button class="btn primary" type="submit">Send correction</button></div>
    </form>`);
}

// Sends a form to the noticeboard. If that can't be reached, the phone's own share menu takes the same words.
async function send(form, kind, fields, thanks) {
  const btn = form.querySelector('[type="submit"]');
  btn.disabled = true;
  try { await pin(kind, fields); form.reset(); closeSheet(); toast(thanks); } catch {
    const text = 'Rave Library\n' + Object.entries(fields).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n');
    if (await shareOrCopy({ title: 'Rave Library', text }) === 'copied') toast('It would not send from here, so it has been copied. Paste it to whoever gave you this link.');
  }
  btn.disabled = false;
}

// ---------- Actions ----------

function refreshRows(id) {
  document.querySelectorAll(`[data-set="${id}"]`).forEach((li) => {
    const set = lib.byId.get(id); if (!set) return;
    const note = li.querySelector('.row-note')?.outerHTML || '';
    li.outerHTML = setRow(set, { showEvent: li.dataset.ev === '1', inNight: li.dataset.ev === '2', at: +li.dataset.at || 0 }).replace('</li>', note + '</li>');
  });
}

const actions = {
  play(el) { const set = lib.byId.get(el.dataset.id), at = +el.dataset.at || 0; if (!set) return; const prev = player.current()?.id; player.play(set, canSkip(set) ? at : 0); closeSheet(); if (prev) refreshRows(prev); refreshRows(set.id); },
  details(el) { const set = lib.byId.get(el.dataset.id); if (set) details(set); },
  fav(el) {
    const on = store.toggleFav(el.dataset.id);
    document.querySelectorAll(`[data-action="fav"][data-id="${el.dataset.id}"]`).forEach((b) => { b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); const t = b.querySelector('span'); if (t) t.textContent = on ? 'Saved' : 'Save'; });
    toast(on ? 'Saved to favourites' : 'Removed from favourites');
  },
  queue(el) { toast(store.enqueue(el.dataset.id) ? 'Added to queue' : 'Already in the queue'); player.refresh(); if (!player.current()) player.next(); },
  next() { player.next(); },
  stop() { const prev = player.current()?.id; player.stop(); if (prev) refreshRows(prev); },
  'close-sheet': closeSheet,
  share(el) { const set = lib.byId.get(el.dataset.id); if (set) shareOrCopy({ title: 'Rave Library', text: `${headline(set)}, ${eventLine(set)} ${fmtDate(set)}`.trim(), url: `${location.origin}${location.pathname}#/set/${set.id}` }); },
  'share-app': shareApp,
  async 'get-app'() { if (!(await ask()) && parseHash().parts[0] !== 'app') location.hash = '#/app'; },
  'share-get-app'() { shareOrCopy({ title: 'Rave Library', text: 'Get the Rave Library on your phone:', url: SITE + '#/app' }); },
  async 'copy-get-app'() { try { await navigator.clipboard.writeText(SITE + '#/app'); toast(`Link copied. Paste it into ${device === 'iphone' ? 'Safari' : 'Chrome'}.`); } catch { window.prompt('Copy this:', SITE + '#/app'); } },
  'share-more'() { shareOrCopy({ title: 'Rave Library', text: INVITE(), url: SITE }); },
  async 'copy-app'() { try { await navigator.clipboard.writeText(SITE); toast('Link copied. Paste it anywhere.'); } catch { window.prompt('Copy this:', SITE); } },
  // The heading in words: the name, then the smaller line under it if there is one.
  'share-page'(el) { shareOrCopy({ title: 'Rave Library', text: [el.dataset.title || [...(view.querySelector('h1')?.childNodes || [])].map((n) => n.textContent.trim()).filter(Boolean).join(', '), el.dataset.note].filter(Boolean).join(': '), url: location.href }); },
  // Any set at all from the front page, or one from the event, DJ or MC whose page it is on.
  lucky(el) { const { event, dj, mc } = el.dataset; whenReady(() => { const from = event ? lib.eventById.get(event)?.sets : dj ? lib.djs.get(dj) : mc ? lib.mcs.get(mc) : null, now = player.current()?.id; let pool = (from ? from.filter(shown) : visible()).filter((s) => !elsewhere(s)); if (pool.length > 1) pool = pool.filter((s) => s.id !== now); if (!pool.length) return toast('No sets yet'); const set = pool[Math.floor(Math.random() * pool.length)]; player.play(set); if (now) refreshRows(now); refreshRows(set.id); details(set, event ? { event } : dj ? { dj } : mc ? { mc } : {}); }); },
  'play-night'(el) {
    const sets = applyFilters({ unsure: true, sort: 'az' }, (lib.nights.get(el.dataset.night) || []).filter((s) => !elsewhere(s) && shown(s)));
    if (!sets.length) return toast('These open on another site one at a time. Tap one below.');
    store.clearQueue(); sets.slice(1).forEach((s) => store.enqueue(s.id));
    player.play(sets[0]); refreshRows(sets[0].id); toast(`Playing ${plural(sets.length, 'set')} in order`);
  },
  facet(el) { facetSheet(el.dataset.facet); },
  toggle(el) {
    const { params } = parseHash(); const f = filtersFrom(params); const k = el.dataset.facet; const v = el.dataset.value;
    const on = !f[k].includes(v);
    el.classList.toggle('is-on', on); el.setAttribute('aria-pressed', on);
    updateFilters({ [k]: on ? [...f[k], v] : f[k].filter((x) => x !== v) });
  },
  decade(el) { const d = +el.dataset.decade; updateFilters({ y0: d, y1: d ? d + 9 : 0 }); closeSheet(); },
  'toggle-pic'(el) { const on = !el.classList.contains('is-on'); el.classList.toggle('is-on', on); updateFilters({ pic: on }); },
  'toggle-top'(el) { const on = !el.classList.contains('is-on'); el.classList.toggle('is-on', on); updateFilters({ conf: on ? 'top' : '' }); },
  'toggle-unsure'(el) { const on = !el.classList.contains('is-on'); el.classList.toggle('is-on', on); updateFilters({ u: on }); },
  'setting-unsure'() { store.set('unsure', !store.setting('unsure')); lastHash = ''; route(); },
  'show-unsure'() { store.set('unsure', true); lastHash = ''; route(); },
  'clear-queue'() { store.clearQueue(); player.refresh(); lastHash = ''; route(); },
  'clear-history'() { if (confirmTwice(this)) { store.clearHistory(); lastHash = ''; route(); } },
  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([store.exportAll()], { type: 'application/json' }));
    a.download = 'rave-library-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  report(el) { const set = lib.byId.get(el.dataset.id); if (set) reportSheet(set); },
  'add-tunes'(el) { const set = lib.byId.get(el.dataset.id); if (set) tunesSheet(set); },
  'all-tunes'(el) { const set = lib.byId.get(el.dataset.id); if (set) hangTunes(set, el.closest('.tunes'), true); },
  have(el) {
    const x = lib.wanted.find((o) => o.id === el.dataset.id); if (!x) return;
    openSheet(`<header class="sheet-head"><h2>${esc(wantName(x))}</h2><button class="icon-btn" data-action="close-sheet" aria-label="Close">${icon('close')}</button></header><div class="sheet-body"><p class="quiet">${esc([wantNight(x), fmtDate(x)].filter(Boolean).join(', '))}. If it is on a tape in a drawer, upload it to Mixcloud or YouTube first, then paste the link here.</p>${setForm(x)}</div>`);
  },
  async refresh() { toast('Checking for updates'); try { const more = await checkForUpdates(); lastHash = ''; route(); toast(more ? 'New sets are in' : 'Up to date'); const reg = await navigator.serviceWorker?.getRegistration(); reg?.update(); } catch { toast('Could not reach the library. Check your connection.'); } },
};

let armed = null;
function confirmTwice() { if (armed && Date.now() - armed < 4000) { armed = null; return true; } armed = Date.now(); toast('Tap again to clear the list'); return false; }

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el || el.tagName === 'FORM' || el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return;
  const fn = actions[el.dataset.action];
  if (fn) { ev.preventDefault(); fn.call(actions, el); }
});

document.addEventListener('submit', (ev) => {
  const form = ev.target.closest('form[data-action]'); if (!form) return;
  ev.preventDefault();
  const act = form.dataset.action;
  if (act === 'search') {
    const { parts, params } = parseHash();
    const f = parts[0] === 'browse' ? filtersFrom(params) : {};
    location.hash = browseLink({ ...f, q: form.q.value.trim() });
    form.q.blur();
  } else if (act === 'find-song') {
    const q = form.q.value.trim(); location.hash = '#/songs' + (q ? '?q=' + enc(q) : ''); form.q.blur();
  } else if (act === 'send-tunes') {
    const set = lib.byId.get(form.dataset.id);
    if (form.tunes.value.trim().split(/\n+/).length < 3) return toast('Send at least three tunes, one on each line');
    send(form, 'tunes', { of: set.platform[0] + ':' + set.key, set: `${headline(set)}, ${eventLine(set)} ${fmtDate(set)}`, tunes: form.tunes.value }, 'Thanks. They will be checked and added within a few hours.');
  } else if (act === 'find-artist') {
    location.hash = `#/artists?${form.dataset.role === 'mc' ? 'role=mc&' : ''}q=${enc(form.q.value.trim())}`;
  } else if (act === 'suggest') {
    const x = lib.wanted.find((o) => o.id === form.dataset.want);
    const about = x ? { want: x.id, event: lib.eventById.get(x.event)?.name, dj: x.djs.join(', '), mc: x.mcs.join(', '), date: x.date } : { event: form.event.value, dj: form.dj.value, mc: form.mc.value, date: form.date.value };
    send(form, 'set', { url: form.url.value, ...about, note: form.note.value }, 'Thanks. It will be checked and added within a few hours.');
  } else if (act === 'ask') {
    if (!(form.dj.value.trim() || form.mc.value.trim()) || !(form.event.value.trim() || form.date.value.trim())) return toast('Say who was playing, and the event or the date');
    send(form, 'want', { dj: form.dj.value, mc: form.mc.value, event: form.event.value, date: form.date.value }, 'Thanks. It will join the list within a few hours.');
  } else if (act === 'send-report') {
    const set = lib.byId.get(form.dataset.id);
    send(form, 'report', { id: set.id, set: `${headline(set)}, ${eventLine(set)} ${fmtDate(set)}`, link: set.url, problem: form.kind.value, fix: form.fix.value }, 'Thanks. It will be looked at.');
  }
});

document.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-action]'); if (!el) return;
  if (el.dataset.action === 'sort') updateFilters({ sort: el.value === 'date' ? '' : el.value });
  else if (el.dataset.action === 'year') updateFilters({ [el.dataset.which]: +el.value });
  else if (el.dataset.action === 'import') {
    const file = el.files[0]; if (!file) return;
    file.text().then((t) => { store.importAll(t); toast('Backup loaded'); lastHash = ''; route(); }).catch((err) => toast(err.message || 'That file could not be read'));
  }
});

let noteTimer;
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.dataset.action === 'note') { clearTimeout(noteTimer); noteTimer = setTimeout(() => store.setNote(el.dataset.id, el.value), 400); }
  else if (el.dataset.action === 'find-option') {
    const q = fold(el.value);
    el.closest('.sheet-panel').querySelectorAll('.option').forEach((o) => { o.hidden = !!q && !o.dataset.find.includes(q); });
  }
});

document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') closeSheet(); });
// route() puts each page back where it was left. Left to itself the browser does that too on Back, a moment too early, and the
// page being left is then remembered at the wrong place.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.addEventListener('hashchange', route);

// ---------- Start ----------

// Favourites, the queue, the played list and notes follow a set when a better copy of it takes over.
async function followMoves() {
  let n = 0;
  for (const id of store.ids()) if (!lib.byId.has(id)) { const now = await movedTo(id); if (now) { store.swap(id, now.id); n++; } }
  if (n && document.body.dataset.page === 'saved') { lastHash = ''; route(); }
}

async function start() {
  const bar = document.getElementById('bar');
  let up = false;
  const show = (what) => {
    const page = document.body.dataset.page;
    if (what === 'extras') { if (page === 'shop' ? up : lib.ready && (['flyers', 'wanted', 'night'].includes(page) || /tab=flyers/.test(location.hash) || (page === 'set' && view.querySelector('.empty')))) route(); return; }
    // The front page is only topped up once it is showing, so nothing jumps and nobody loses what they were typing.
    if (up && page === 'home') { if (lib.ready) fillHome(); if (lib.full) countHome(); }
    else if (!up || view.querySelector('.loading')) { up = true; lastHash = ''; route(); }
    if (what === 'newer') watchCovers();
    if (lib.full) setTimeout(followMoves, 1500);
    if (lib.ready && onceOpen) { const fn = onceOpen; onceOpen = null; fn(); }
  };
  try {
    await openLibrary({ show, progress: (done) => { bar.hidden = done >= 1; bar.value = done; } });
  } catch {
    view.innerHTML = empty('The library did not load', 'Check your connection, then try again.', '<button class="btn primary" onclick="location.reload()">Try again</button>');
  }
  bar.hidden = true;
  if (!up) return;
  countVisit(); menuButton();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
start();
