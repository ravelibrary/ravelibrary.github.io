import { lib, openLibrary, checkForUpdates, applyFilters, countBy, newest, yearHistogram, yearRow, fmtDate, fmtNight, fmtLength, headline, eventLine, pictureFor, hasPicture, extrasOf, loadExtras, movedTo, linkFor, idOf, fold, staysOn, isFilm, playsHere, PLATFORM_NAME, siteName, crateSet, LENGTHS, SORTS } from './data.js';
import { store } from './store.js';
import { player, elsewhere } from './player.js';
import { pin } from './board.js';
import { phone, iphone, trouble, where, right, wayOut, about } from './phone.js';
import { esc, icon, toast, openSheet, closeSheet, sheetOpen, shareOrCopy } from './ui.js';

const view = document.getElementById('view');
const num = (n) => n.toLocaleString('en-GB');
const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
const enc = encodeURIComponent;
const FACETS = {
  e: { label: 'Event', pick: (s) => s.events, name: (v) => lib.eventById.get(v)?.name || v },
  dj: { label: 'DJ', pick: (s) => s.djs },
  mc: { label: 'MC', pick: (s) => s.mcs },
  g: { label: 'Genre', pick: (s) => s.genres },
  c: { label: 'Town', pick: (s) => s.city },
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
  const f = { q: params.q ? decodeURIComponent(params.q) : '', sort: params.sort || '', u: params.unsure === '1', unsure: params.unsure === '1' || !!store.setting('unsure'), conf: params.conf || '', pic: params.pic === '1', lock: params.lock === '1', hold: store.setting('lock'), night: params.night || '' };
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
  if (f.lock) q.push('lock=1');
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
  const page = parts[0] || 'home';
  if (page !== 'locked') test = null;
  if (!keepSheet) closeSheet();
  observer?.disconnect();
  const pages = { home, browse, events: eventsPage, event: eventPage, night: nightPage, artists: artistsPage, dj: personPage, mc: personPage, flyers: flyersPage, saved: savedPage, help: helpPage, set: setPage, visitors: visitorsPage, wanted: wantedPage, crates: cratesPage, locked: lockedPage };
  document.body.dataset.page = page;
  (!pages[page] || enough(page, parts, params) ? pages[page] || home : opening)(parts, params);
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('is-on', a.dataset.nav === navFor(page)));
  const y = scrolls.get(location.hash) || 0;
  lastHash = location.hash;
  requestAnimationFrame(() => window.scrollTo(0, y));
  document.title = page === 'home' ? 'Rave Library' : `${view.querySelector('h1')?.firstChild?.textContent?.trim() || 'Rave Library'} | Rave Library`;
}
// The front page, the events and the phone check can be shown before the list has arrived. The first part of it is enough for
// "Your scene" and the biggest names. Everything else waits for the rest.
const EARLY = ['home', 'events', 'locked', 'visitors', 'crates'];
function enough(page, parts, params) {
  if (lib.full || EARLY.includes(page)) return true;
  if (!lib.ready) return false;
  const first = (id) => !!lib.eventById.get(id)?.first;
  if (page === 'event' || page === 'night') return first(parts[1]);
  if (page === 'browse') return !!params.e && list(params.e).every(first);
  return page === 'help' || (page === 'set' && lib.byId.has(parts[1]));
}
const opening = () => {
  view.innerHTML = lib.stuck ? empty('The rest of the library did not load', 'Check your connection, then try again.', '<button class="btn primary" onclick="location.reload()">Try again</button>')
    : '<p class="loading" role="status">Opening the library</p>';
};
let onceOpen = null;
const whenReady = (fn) => { if (lib.ready) return fn(); onceOpen = fn; toast('One moment, the library is still opening'); };
const navFor = (page) => ({ home: 'home', browse: 'browse', events: 'events', event: 'events', night: 'events', crates: 'events', artists: 'artists', dj: 'artists', mc: 'artists', flyers: 'flyers', saved: 'saved', help: 'help', locked: 'help' }[page] || 'home');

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

function setRow(set, { showEvent = true, inNight = false } = {}) {
  const fav = store.isFav(set.id);
  const playing = player.current()?.id === set.id;
  const meta = [];
  if (set.mcs.length) meta.push(`<span class="mcs">MC${set.mcs.length > 1 ? 's' : ''} ${esc(set.mcs.join(', '))}</span>`);
  if (set.venue) meta.push(`<span>${esc(set.venue)}</span>`); else if (set.city) meta.push(`<span>${esc(set.city)}</span>`);
  if (set.arena) meta.push(`<span>${esc(set.arena)}</span>`);
  if (set.part) meta.push(`<span>${esc(set.part)}</span>`);
  if (set.duration) meta.push(`<span>${fmtLength(set.duration)}</span>`);
  if (elsewhere(set)) meta.push(`<span>${set.platform === 'web' ? 'Plays on' : 'Opens in'} ${esc(siteName(set))}</span>`);
  else if (phone && !staysOn(set)) meta.push('<span>Stops when locked</span>');
  return `<li class="row${playing ? ' is-current' : ''}${store.wasPlayed(set.id) ? ' was-played' : ''}" style="${eventStyle(set)}" data-set="${set.id}" data-ev="${inNight ? 2 : showEvent ? 1 : 0}">
    <button class="row-main" data-action="play" data-id="${set.id}" aria-label="Play ${esc(headline(set))}, ${esc(eventLine(set))} ${esc(fmtDate(set))}">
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
    ul.insertAdjacentHTML('beforeend', sets.slice(shown, shown + step).map((s) => setRow(s, opts)).join(''));
    shown += step;
    if (shown >= sets.length) { observer?.unobserve(target.querySelector('.sentinel')); target.querySelector('.sentinel').remove(); }
  };
  more();
  if (shown < sets.length) {
    observer = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) more(); }, { rootMargin: '900px' });
    observer.observe(target.querySelector('.sentinel'));
  }
}

function histogram(data, linkOf) {
  if (data.filter((d) => d[1]).length < 4) return '';
  const max = Math.max(...data.map((d) => d[1]));
  return `<div class="years" role="list" aria-label="Sets by year">${data.map(([y, n]) => {
    const h = n ? Math.max(6, Math.round((n / max) * 100)) : 0;
    const label = y % 5 === 0 || data.length <= 12 ? `<i>${data.length > 12 ? "'" + String(y).slice(2) : y}</i>` : '';
    return n ? `<a role="listitem" href="${linkOf(y)}" title="${y}: ${plural(n, 'set')}" aria-label="${y}, ${plural(n, 'set')}"><span style="height:${h}%"></span>${label}</a>` : `<span class="gap" role="listitem" aria-label="${y}, no sets">${label}</span>`;
  }).join('')}</div>`;
}

const sizeOf = (e) => (store.setting('unsure') ? e.all : e.sure);
function pack(e) {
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
// What to show: unsure matches only if asked for, and nothing that stops when the phone locks if that switch is on.
// The switch has two strengths: YouTube off, or ('here') everything this phone was found to stop, which leaves the recordings the app plays itself.
const keeps = (s) => (store.setting('lock') === 'here' ? playsHere(s) : staysOn(s));
const shown = (s) => (store.setting('unsure') || s.conf > 0) && (!store.setting('lock') || keeps(s));
const visible = () => lib.sets.filter(shown);
const held = (list) => (store.setting('lock') ? list.filter((s) => (store.setting('unsure') || s.conf > 0) && !keeps(s)).length : 0);
const heldNote = (list) => { const n = held(list); return n ? `<p class="quiet">${plural(n, 'set')} hidden because ${n === 1 ? 'it stops' : 'they stop'} when your phone locks. <button class="link" data-action="setting-lock">Show ${n === 1 ? 'it' : 'them'}</button></p>` : ''; };

// ---------- Home ----------

const blankRows = (n) => '<li class="row is-blank"></li>'.repeat(n);
const fussy = () => store.setting('unsure') || store.setting('lock'); // counts and years are worked out from the list if either switch is on
const homeCount = () => {
  const lock = store.setting('lock'), n = lib.front.total[(store.setting('unsure') ? 'all' : 'sure') + (lock === 'here' ? 'Here' : lock ? 'On' : '')];
  return `${plural(n, 'live set')} from ${plural(lib.events.filter(sizeOf).length, 'event')}, free to stream. Tap a spine to open a tape pack.`;
};
const homePacks = () => lib.events.filter((e) => e.core).map(pack).join('');
const homeYears = () => histogram(lib.full && fussy() ? yearHistogram(visible()) : yearRow(new Map(Object.entries(lib.front.years).map(([y, n]) => [+y, n]))), (y) => browseLink({ y0: y, y1: y }));
function home() {
  const withSets = lib.events.filter(sizeOf);
  const played = Math.min(4, store.history().length);
  const shelved = withSets.filter((e) => !e.auto);
  const shelf = shelved.length ? `<nav class="shelf" aria-label="Events, sized by number of sets">${shelved.map((e) => `<a href="#/event/${e.id}" style="--c1:${e.colors[0]};--c2:${e.colors[1]};flex-grow:${Math.sqrt(sizeOf(e)).toFixed(2)}" title="${esc(e.name)}: ${plural(sizeOf(e), 'set')}"><span>${esc(e.name)}</span></a>`).join('')}</nav>` : '';
  const updated = lib.generated ? new Date(lib.generated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

  view.innerHTML = `
    <section class="hero">
      <h1 class="wordmark">Rave<br>Library</h1>
      <p class="hero-sub">${homeCount()}</p>
      ${trouble ? `<p class="tip">${esc(where)}, so the music will stop when your phone locks. <a href="#/locked">Fix it</a></p>` : ''}
      ${shelf}
      <form class="search" data-action="search" role="search">
        ${icon('search')}
        <input type="search" name="q" placeholder="DJ, MC, event, venue or year" aria-label="Search the library" autocomplete="off" enterkeyhint="search">
        <button class="btn primary" type="submit">Search</button>
      </form>
      <div class="hero-actions">
        <button class="btn" data-action="lucky">${icon('dice')}Lucky dip</button>
        <a class="btn" href="#/artists">${icon('people')}DJs and MCs</a>
        <a class="btn" href="#/crates">${icon('crate')}Crates</a>
        <a class="btn" href="#/wanted">${icon('flag')}Wanted sets</a>
        <a class="btn" href="#/help">${icon('help')}Help</a>
      </div>
      ${phone ? holdSwitch() : ''}
    </section>
    <section id="recent"${played ? '' : ' hidden'}><h2>Carry on listening</h2><ul class="rows">${blankRows(played)}</ul></section>
    <section><h2>Your scene</h2><div class="packs">${homePacks()}</div><p class="more"><a href="#/events">All ${lib.events.length} events</a></p></section>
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
  if (f.hold) chips.push(`<button class="chip is-on" data-action="setting-lock" aria-label="Show sets that stop when the phone locks as well">Keeps playing when locked${icon('close')}</button>`);
  else if (f.lock) drop({ lock: false }, 'Keeps playing when locked');
  if (f.conf === 'top') drop({ conf: '' }, 'Full details only');
  if (f.night) drop({ night: '' }, fmtNight(f.night));
  if (f.u) drop({ u: false }, 'Unsure matches included');
  return chips.join('');
}

function browse(parts, params) {
  const f = filtersFrom(params);
  const results = applyFilters(f);
  const any = Object.keys(FACETS).some((k) => f[k].length) || f.y0 || f.y1 || f.pic || f.lock || f.hold || f.conf || f.night || f.u;
  view.innerHTML = `
    ${pageHead('Browse', '')}
    <form class="search" data-action="search" role="search">
      ${icon('search')}
      <input type="search" name="q" value="${esc(f.q)}" placeholder="DJ, MC, event, venue or year" aria-label="Search the library" autocomplete="off" enterkeyhint="search">
      <button class="btn primary" type="submit">Search</button>
    </form>
    <div class="facets" role="group" aria-label="Filters">
      ${['e', 'year', 'dj', 'mc', 'g', 'c', 'v', 'len', 'p', 'more'].map((k) => {
        const label = k === 'year' ? 'Year' : k === 'more' ? 'More' : FACETS[k].label;
        const n = k === 'year' ? (f.y0 || f.y1 ? 1 : 0) : k === 'more' ? (f.pic ? 1 : 0) + (f.lock || f.hold ? 1 : 0) + (f.conf ? 1 : 0) + (f.u ? 1 : 0) : f[k].length;
        return `<button class="chip${n ? ' has' : ''}" data-action="facet" data-facet="${k}">${label}${n ? `<b>${n}</b>` : ''}</button>`;
      }).join('')}
    </div>
    ${any ? `<div class="active">${activeChips(f, 'browse')}<a class="clear" href="${browseLink({ q: f.q, sort: f.sort })}">Clear filters</a></div>` : ''}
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
        ${tick(f.lock || f.hold, 'toggle-lock', 'Keeps playing when locked', 'Leaves out YouTube, which stops when a phone locks')}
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
  view.innerHTML = pageHead('Events', `${lib.events.length} nights, clubs and festivals. More get added as they turn up.`) +
    lib.groups.map((g) => {
      const evs = lib.events.filter((e) => e.group === g.id).sort((a, b) => sizeOf(b) - sizeOf(a) || a.name.localeCompare(b.name));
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
  const cover = sets.find(hasPicture);
  const djs = countBy(sets, (s) => s.djs).slice(0, 6).map((d) => d[0]).join(', ');
  const mcs = countBy(sets, (s) => s.mcs).slice(0, 6).map((d) => d[0]).join(', ');
  return `<a class="night" href="#/night/${e.id}/${date}" style="--c1:${e.colors[0]};--c2:${e.colors[1]}">
    ${cover ? art(cover, 160) : '<span class="art" aria-hidden="true"><b>' + initials(e) + '</b></span>'}
    <span class="night-text"><time>${fmtNight(date)}</time><strong>${esc(edition ? (/^[\dIVX]+(?::|$)/.test(edition) ? `${e.name} ${edition}` : edition) : djs || e.name)}</strong><span>${esc(edition ? djs : mcs ? 'MCs ' + mcs : '')}</span></span>
    <b class="night-count">${sets.length}<small>${sets.length === 1 ? 'set' : 'sets'}</small></b>
  </a>`;
}

function eventPage(parts, params) {
  const e = lib.eventById.get(parts[1]);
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
      ${histogram(yearHistogram(sets), (y) => browseLink({ e: [e.id], y0: y, y1: y }))}
      <p class="crate-line" id="crate-line" data-event="${e.id}">${crateLine(e.id)}</p>
      <div class="tabs" role="tablist">
        ${[['nights', 'Nights', nights.length], ['all', 'All sets', sets.length], ['djs', 'DJs', countBy(sets, (s) => s.djs).length], ['mcs', 'MCs', countBy(sets, (s) => s.mcs).length], ['flyers', 'Flyers', null]].map(([k, label, n]) => `<a role="tab" aria-selected="${tab === k}" class="${tab === k ? 'is-on' : ''}" href="#/event/${e.id}${k === 'nights' ? '' : '?tab=' + k}">${label}${n != null ? `<b>${num(n)}</b>` : ''}</a>`).join('')}
      </div>
      <div id="results"></div>
      ${hidden ? `<p class="quiet">${plural(hidden, 'unsure match', 'unsure matches')} hidden. <button class="link" data-action="show-unsure">Show them</button></p>` : ''}
      ${heldNote(e.sets)}`
    : held(e.sets) ? empty('All hidden', `Every set from ${esc(e.name)} stops when your phone locks, so they are hidden.`, '<button class="btn primary" data-action="setting-lock">Show them</button>')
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
  const sets = (lib.nights.get(`${parts[1]}/${date}`) || []).filter(shown);
  const all = lib.nights.get(`${parts[1]}/${date}`) || [];
  if (e && !sets.length && held(all)) return (view.innerHTML = pageHead(`${e.name}, ${fmtNight(date)}`, '', `#/event/${e.id}`) + heldNote(all));
  if (!e || !sets.length) return (view.innerHTML = pageHead('Night not found', '', '#/events') + empty('Nothing here', 'That night has no sets in the library.', '<a class="btn" href="#/events">All events</a>'));
  const edition = countBy(sets, (s) => s.edition)[0]?.[0] || '';
  const venue = countBy(sets, (s) => s.venue)[0]?.[0] || countBy(sets, (s) => s.city)[0]?.[0] || '';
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
    ${(() => { const own = lib.flyers.filter((f) => f.e === e.id && (f.d === date || (f.d.length === 7 && date.startsWith(f.d)))); return own.length ? `<section><h2>The flyer</h2>${flyerWall(own)}</section>` : ''; })()}
    <section><h2>Find the flyer</h2>${flyerLinks(`${e.name.replace(/^The /, '')} ${edition} ${fmtNight(date)}`)}</section>
    <section><h2>The tape pack</h2><div id="results"></div>${heldNote(all)}</section>`;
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
  const every = (role === 'mc' ? lib.mcs : lib.djs).get(name) || [];
  if (!all.length && held(every)) return (view.innerHTML = pageHead(name, '', '#/artists') + heldNote(every));
  if (!all.length) return (view.innerHTML = pageHead(name || 'Not found', '', '#/artists') + empty('No sets found', 'Nothing in the library under that name.', '<a class="btn" href="#/artists">DJs and MCs</a>'));
  const evs = countBy(all, (s) => s.events);
  const other = (role === 'mc' ? lib.djs : lib.mcs).has(name);
  view.innerHTML = `${pageHead(name, `${role === 'mc' ? 'MC' : 'DJ'}<i></i>${plural(all.length, 'set')}${other ? `<i></i><a href="#/${role === 'mc' ? 'dj' : 'mc'}/${enc(name)}">Also listed as ${role === 'mc' ? 'a DJ' : 'an MC'}</a>` : ''}`, '#/artists' + (role === 'mc' ? '?role=mc' : ''))}
    ${histogram(yearHistogram(all), (y) => browseLink({ [role]: [name], y0: y, y1: y }))}
    <section><h2>Played at</h2><div class="chips">${evs.map(([id, c]) => chipLink(lib.eventById.get(id)?.name || id, browseLink({ [role]: [name], e: [id] }), c)).join('')}</div></section>
    <div class="hero-actions"><a class="btn" href="${browseLink({ [role]: [name] })}">${icon('filter')}Filter these sets</a><button class="btn" data-action="share-page">${icon('share')}Share</button></div>
    <div id="results"></div>`;
  renderList(view.querySelector('#results'), applyFilters({ unsure: true }, all));
  view.insertAdjacentHTML('beforeend', heldNote(every));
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
    <section><h2>Put it on your phone</h2>
      <div class="cols">
        <div><h3>iPhone or iPad</h3><ol class="steps"><li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose Add to Home Screen.</li><li>Switch off Open as Web App, then tap Add.</li></ol></div>
        <div><h3>Android</h3><ol class="steps"><li>Open this page in Chrome.</li><li>Tap the three dots.</li><li>Choose Install app, or Add to Home screen.</li></ol></div>
      </div>
      <p class="quiet">On an iPhone, step 4 matters: the music only keeps going with the phone locked when the app opens in Safari.</p></section>
    <section><h2>Playing with the phone locked</h2>
      <p>Most sets carry on when the screen locks. YouTube never does, unless you have YouTube Premium.</p>
      ${holdSwitch()}
      <div class="hero-actions"><a class="btn" href="#/locked">Check my phone</a></div></section>
    <section id="suggest"><h2>Add a set</h2><p class="quiet">Found a recording that is not in here? Paste the link. If it opens and its title reads like a rave set, it goes in by itself, usually within a few hours. Looking for one instead? See the <a href="#/wanted">wanted list</a>.</p>
      ${setForm()}</section>
    <section><h2>How it works</h2>
      <p>Several times a day a finder looks through public uploads on Mixcloud, HearThis, the Internet Archive, YouTube, Odysee and podcasts for recordings from these events, and follows up links that ravers send in. It reads each upload's title to work out the event, the date, the DJ and the MC. It never copies the audio: every set plays from its original upload, so if an uploader takes a tape down it disappears from here too.</p>
      <p>SoundCloud does not let an app copy its lists. Its big collections are in the <a href="#/crates">crates</a>, just as their owners keep them, and play here in SoundCloud’s own player.</p>
      <p>Old tapes are labelled by hand, so some details will be wrong or missing. Each set carries one of three marks.</p>
      <dl class="marks"><dt>Full details</dt><dd>The upload names the event, the DJ and the date.</dd><dt>Partial</dt><dd>The event is clear but something is missing, usually the date.</dd><dt>Unsure match</dt><dd>It might not be from the event at all. These are hidden unless you switch them on.</dd></dl>
      <button class="option${store.setting('unsure') ? ' is-on' : ''}" data-action="setting-unsure" aria-pressed="${!!store.setting('unsure')}"><span>Show unsure matches everywhere<small>${plural(unsure, 'set')} of ${num(s)}</small></span>${icon('check')}</button>
      <p class="quiet">Spotted a mistake? Open the set and tap Report a problem.</p></section>
    <section><h2>Thanks to</h2><p>The people who taped these nights, kept the tapes for thirty years and uploaded them, above all <a href="https://www.mixcloud.com/Dizzyuk/" target="_blank" rel="noopener">Rave Archive UK</a> and the uploaders named on each set. Flyers and logos belong to the promoters and artists who made them. Some recordings were tracked down through <a href="https://www.mixesdb.com" target="_blank" rel="noopener">MixesDB</a>, where fans write down what was played, <a href="https://www.ukraves.co.uk" target="_blank" rel="noopener">UK Raves</a>, a diary of past nights, and the <a href="https://podcastindex.org" target="_blank" rel="noopener">Podcast Index</a>, an open list of every podcast.</p>
      <p class="quiet">${lib.generated ? `Library last updated ${new Date(lib.generated).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}. ` : ''}<button class="link" data-action="refresh">Check for updates</button></p>
      <p class="quiet">The app adds one to a public total when somebody opens it, plays a set, or has a set carry on or stop as their phone locks. It doesn’t know or keep who you are. <a href="#/visitors">See the totals</a></p></section>`;
  if (params.suggest) requestAnimationFrame(() => view.querySelector('#suggest')?.scrollIntoView());
}

// ---------- Playing with the phone locked ----------
// This page looks at the phone it is opened on and says what, if anything, needs changing. It is the one to send to a friend.

const holdSwitch = () => {
  const on = !!store.setting('lock');
  return `<button class="option${on ? ' is-on' : ''}" data-action="setting-lock" aria-pressed="${on}"><span>Only show sets that keep playing when my phone locks<small>${store.setting('lock') === 'here' ? 'Leaves out YouTube and Mixcloud, which stop on this phone' : 'Leaves out YouTube, which always stops'}</small></span>${icon('check')}</button>`;
};

function lockedPage() {
  const hold = !!store.setting('lock');
  const step = (ok, title, body) => `<li class="check${ok ? ' is-ok' : ''}">${icon(ok ? 'check' : 'close')}<div><h2>${title}</h2>${body}</div></li>`;
  const why = {
    icon: 'An iPhone stops the music when an app opened from an icon is locked. Safari carries on, so open it there and delete the icon.',
    inside: 'It has a small browser of its own that goes quiet when the phone locks.',
    other: 'On an iPhone, only Safari keeps playing when the phone locks.',
  }[trouble];
  const byHand = trouble === 'icon' ? 'If nothing happens, open Safari yourself and go to ravelibrary.github.io.'
    : trouble === 'other' ? 'If nothing happens, copy the address and paste it into Safari.'
      : `If nothing happens, tap the three dots or the share button and choose Open in ${right} or Open in external browser.`;
  view.innerHTML = `${pageHead('Playing with the phone locked', phone ? 'This page has checked your phone. Anything with a cross needs sorting.' : 'Open this page on your phone and it checks what needs changing.', '#/help')}
    ${phone ? `<ol class="checks">
      ${trouble ? step(false, esc(where), `<p>${why}</p><div class="hero-actions"><a class="btn primary" href="${esc(wayOut())}">Open in ${right}</a><button class="btn" data-action="copy-address">Copy the address</button></div><p class="quiet">${byHand}</p>`) : step(true, esc(where), '<p>That one keeps playing when the phone locks.</p>')}
      ${hold ? step(true, store.setting('lock') === 'here' ? 'Sets that stop on this phone are hidden' : 'YouTube sets are hidden', '<p>Everything you see now keeps playing.</p><button class="link" data-action="setting-lock">Show them again</button>') : step(false, 'YouTube sets are showing', '<p>Those always stop when a phone locks, unless you pay for YouTube Premium. Hide them and everything left keeps playing.</p><div class="hero-actions"><button class="btn primary" data-action="setting-lock">Hide YouTube sets</button></div>')}
    </ol>
    <section id="test">${testBox()}</section>` : `<section><p>On an iPhone, open it in Safari, not from a home screen icon and not inside Facebook or Messenger. On Android, open it in Chrome. YouTube sets always stop when a phone locks, unless you pay for YouTube Premium.</p></section>`}
    <section><h2>If it still stops</h2><ul class="steps plain">
      <li>Press play on the lock screen. If that does nothing, unlock the phone and press play in the app.</li>
      ${phone ? remedies() : '<li>Close any other tabs that are playing something, then turn the phone off and on again.</li>'}
    </ul>${store.setting('mixapp') ? mixSwitch() : ''}<p class="quiet">Queued sets from the Internet Archive and podcasts follow on by themselves with the phone locked. The rest wait until you unlock it.</p></section>
    <div class="hero-actions"><button class="btn" data-action="share-locked">${icon('share')}Send this page to a friend</button></div>`;
}

// ---------- The lock test ----------
// Plays a set, waits for the phone to be locked and unlocked, then compares how long that was with how far the set got.
// First a recording the app plays itself, then one in Mixcloud's player, because a phone can allow one and stop the other.

let test = null; // { step: 'archive', 'mixcloud' or 'done', note, archive: {away, moved}, mixcloud: {away, moved} }
const kept = (r) => r && r.moved >= Math.max(r.away * 0.6, r.away - 6);
const secs = (n) => plural(Math.max(1, Math.round(n)), 'second');

// What to try on a phone that ought to manage it and doesn't. Private tabs come first: Apple locks those along with the phone.
const remedies = () => (iphone ? `
      <li>Check you’re not in a private tab, as those lock when the phone does. Tap the tabs button: if it says Private, go back to your normal tabs.</li>
      <li>Close any other tabs or apps that are playing something, then turn the phone off and on again.</li>
      <li>Update the phone: Settings, General, Software Update.</li>
      ${trouble ? '' : '<li>Open this page in Chrome instead and run the test there. Some iPhones stop one browser and not the other.</li>'}` : `
      <li>Close any other tabs that are playing something, then turn the phone off and on again.</li>
      <li>Let the browser run in the background: Settings, Apps, ${right}, Battery, Unrestricted.</li>`);

function testBox() {
  const quit = '<button class="link" data-action="lock-quit">Stop the test</button>';
  const note = test?.note ? `<p class="tip">${esc(test.note)}</p>` : '';
  if (!test) return `<h2>Test this phone</h2><p>It plays a set while you lock the phone for 20 seconds, then tells you whether it kept going and what to do if it didn’t.</p>
    <div class="hero-actions"><button class="btn primary" data-action="lock-test"${lib.ready ? '' : ' disabled'}>${icon('play')}${lib.ready ? 'Start the test' : 'Getting ready'}</button></div>
    <p class="quiet">The result is sent in so problems can be fixed: the kind of phone, the browser and what happened. Nothing about you.</p>`;
  if (test.step === 'archive') return `<h2>Test 1 of 2</h2>${note}<ol class="steps"><li>Wait until you can hear it. If it’s quiet after 10 seconds, press play at the bottom of the screen.</li><li>Lock your phone and count to 20.</li><li>Unlock it and come back here.</li></ol>${quit}`;
  if (test.step === 'mixcloud') return `<h2>Test 2 of 2</h2><p>${kept(test.archive) ? 'That one kept playing. ' : `That one stopped after ${secs(test.archive.moved)}. `}Now the same with Mixcloud, where most of the sets are.</p>${note}<ol class="steps"><li>If it’s quiet, press play on the player at the bottom of the screen.</li><li>Lock your phone and count to 20.</li><li>Unlock it and come back here.</li></ol>${quit}`;
  const a = kept(test.archive), m = kept(test.mixcloud);
  const again = '<button class="btn" data-action="lock-test">Test again</button>';
  if (a && m) return `<h2>This phone is fine</h2><p>Both kinds of set kept playing with it locked. If one stops on you, it was a YouTube one.</p><div class="hero-actions">${store.setting('lock') ? '' : '<button class="btn primary" data-action="setting-lock">Hide YouTube sets</button>'}${again}</div>`;
  if (a) return `<h2>Mixcloud stops on this phone</h2><p>It stopped ${secs(test.mixcloud.moved)} after you locked it. Sets from the Internet Archive keep playing.</p>
    <div class="hero-actions"><button class="btn primary" data-action="only-here">Only show the ${num(lib.front.total.sureHere || 0)} that keep playing</button>${again}</div>
    <p>Want the Mixcloud ones too? <a href="${MIXAPP}" target="_blank" rel="noopener">Get Mixcloud’s own free app</a> and turn this on. They then open in there instead of here.</p>
    ${mixSwitch()}`;
  return `<h2>${trouble ? 'It stopped when the phone locked' : m ? 'Internet Archive sets stop on this phone' : 'Everything stops on this phone'}</h2><p>${m ? `It stopped ${secs(test.archive.moved)} after you locked it. Mixcloud sets keep playing.` : test.mixcloud ? `The first stopped after ${secs(test.archive.moved)} and the second after ${secs(test.mixcloud.moved)}.` : `It stopped after ${secs(test.archive.moved)}.`}</p>
    ${trouble ? `<p>${esc(where)}, and that’s why.</p><div class="hero-actions"><a class="btn primary" href="${esc(wayOut())}">Open in ${right}</a>${again}</div>` : `<p>${m ? 'Try the test again. If it’s the same, the signal may be dropping when the phone locks.' : `It should work in ${esc(where.replace(/^You’re in /, ''))}, so something on the phone is stopping it. Try the list below, one thing at a time, and test again after each.`}</p><div class="hero-actions">${again}</div>`}`;
}
const drawTest = () => { const box = view.querySelector('#test'); if (box) box.innerHTML = testBox(); };

function testStep(step) {
  const pool = lib.sets.filter((s) => s.conf === 2 && s.duration > 2400 && (step === 'archive' ? s.platform === 'archive' && playsHere(s) : s.platform === 'mixcloud') && lib.eventById.get(s.events[0])?.core);
  const set = pool[Math.floor(Math.random() * pool.length)]; if (!set) return toast('No sets yet');
  test = step === 'archive' ? { step, id: set.id } : { ...test, step, id: set.id, note: '' };
  player.play(set, true); drawTest();
  view.querySelector('#test')?.scrollIntoView({ block: 'start' });
}

document.addEventListener('player:away', (ev) => {
  const { set, away, moved, log } = ev.detail;
  if (test && test.step !== 'done' && test.id === set.id) {
    if (moved === null) { test.note = 'It wasn’t playing when the phone locked. Wait until you can hear it, then lock the phone again.'; return drawTest(); }
    if (away < 12) { test.note = `That was only ${secs(away)}. Lock it again and count to 20.`; return drawTest(); }
    const r = { away, moved, log: log.join(', ') };
    if (test.step === 'mixcloud') test.mixcloud = r;
    else { test.archive = r; if (kept(r) || !trouble) return testStep('mixcloud'); } // no need for the second if the browser is plainly the cause
    test.step = 'done'; player.stop(); drawTest();
    const say = (x) => `${kept(x) ? 'kept going' : 'stopped'}: ${Math.round(x.moved)} of ${Math.round(x.away)} seconds${x.log ? ' (' + x.log + ')' : ''}`;
    pin('lock', { phone: about, archive: say(test.archive), mixcloud: test.mixcloud ? say(test.mixcloud) : 'not tested' }).catch(() => {});
    return;
  }
  // In ordinary use it only speaks up when a set was cut off soon after the phone locked. Later on it could have been paused on purpose.
  if (!phone || moved === null || away < 20) return;
  const ok = kept({ away, moved });
  if (ok || moved < 15) addOne(`lock-${set.platform}-${iphone ? 'iphone' : 'android'}-${ok ? 'kept' : 'cut'}`);
  if (!ok && moved < 15) player.say('That stopped when your phone locked. <a href="#/locked">Find out why</a>');
});

// For phones that stop Mixcloud's player when they lock. Its own app is free and carries on, and Mixcloud links open in it.
const MIXAPP = iphone ? 'https://apps.apple.com/app/id401206431' : 'https://play.google.com/store/apps/details?id=com.mixcloud.player';
const mixSwitch = () => {
  const on = !!store.setting('mixapp');
  return `<button class="option${on ? ' is-on' : ''}" data-action="setting-mixapp" aria-pressed="${on}"><span>Open Mixcloud sets in the Mixcloud app<small>It keeps playing with the phone locked</small></span>${icon('check')}</button>`;
};

// The line above the player when a set is going to stop.
player.tipFor = (set, soundOnly) => {
  if (!phone) return '';
  if (set.platform === 'youtube' || set.platform === 'odysee') {
    const e = set.events[0];
    const dj = set.djs.find((d) => (lib.djs.get(d) || []).some((s) => s.conf > 0 && s.events.includes(e) && staysOn(s)));
    return `${siteName(set)} stops when your phone locks. <a href="${browseLink({ e: [e], dj: dj ? [dj] : [], lock: true })}">Sets that don’t</a>`;
  }
  if (store.setting('lock') === 'here' && !playsHere(set)) return `This stops when your phone locks. <a href="${esc(set.url)}" target="_blank" rel="noopener">Open it in the ${esc(siteName(set))} app</a>`;
  if (isFilm(set) && !soundOnly) return 'Films stop when your phone locks. <button data-action="just-sound">Play just the sound</button>';
  return trouble ? 'This will stop when your phone locks. <a href="#/locked">Fix it</a>' : '';
};

// ---------- Visitor count ----------
// Plain totals and nothing else: new visitors, visits, people arriving from Facebook, and sets played.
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
      addOne('visitors'); addOne('new-' + dayKey());
      if (/facebook|fbclid/i.test(document.referrer + location.search)) addOne('from-facebook');
    }
    if (localStorage.getItem('rl-last') !== dayKey()) { localStorage.setItem('rl-last', dayKey()); addOne('visits'); addOne('day-' + dayKey()); }
  } catch { /* private browsing with storage switched off: not counted */ }
}

async function visitorsPage() {
  view.innerHTML = `${pageHead('Visitors', 'How many people have opened the Rave Library since counting began on 26 December 2026.', '#/help')}<div id="counts"><p class="quiet">Fetching the numbers</p></div>`;
  const box = view.querySelector('#counts');
  try {
    const [visitors, facebook, plays, ...days] = await Promise.all([readCount('visitors'), readCount('from-facebook'), readCount('plays'), ...Array.from({ length: 7 }, (_, i) => readCount('day-' + dayKey(i)))]);
    if (!box.isConnected) return;
    const row = (k, v) => `<div><dt>${k}</dt><dd>${num(v)}</dd></div>`;
    box.innerHTML = `<dl class="facts">${row('People', visitors)}${row('From Facebook', facebook)}${row('Sets played', plays)}</dl>
      <section><h2>Last 7 days</h2><dl class="facts">${days.map((n, i) => row(i === 0 ? 'Today' : i === 1 ? 'Yesterday' : fmtNight(dayKey(i)), n)).join('')}</dl></section>
      <p class="quiet">Someone who opens it on two devices counts as two people. The daily figures count each device once a day.</p>`;
  } catch { if (box.isConnected) box.innerHTML = empty('The counter is not answering', 'Try again in a few minutes. Nothing has been lost.'); }
}

let lastPlayed = '';
document.addEventListener('player:change', () => { const id = player.current()?.id || ''; if (id && id !== lastPlayed) addOne('plays'); lastPlayed = id; });

// ---------- Wanted ----------
// Sets people are hunting for. An entry moves to "Turned up" by itself once the library has that night with that DJ.

const wantName = (x) => [...x.djs, ...x.mcs.map((m) => 'MC ' + m)].join(' & ') || lib.eventById.get(x.event)?.name || 'A set';
const wantNight = (x) => [lib.eventById.get(x.event)?.name, x.night].filter(Boolean).join(': ');
const setAt = (key) => ['youtube', 'mixcloud', 'archive', 'hearthis', 'soundcloud'].map((p) => lib.byId.get(idOf(p, key))).find(Boolean);
const turnedUp = (x) => (x.date && x.djs.length ? lib.sets.filter((s) => s.date === x.date && (!x.event || s.events.includes(x.event)) && x.djs.some((d) => s.djs.includes(d)) && !x.clips.includes(s.key)) : []);

function setForm(want) {
  return `<form class="form" data-action="suggest"${want ? ` data-want="${esc(want.id)}"` : ''}>
    <label>Link to the set<input name="url" type="url" required placeholder="Mixcloud, YouTube, SoundCloud or archive.org link" inputmode="url"></label>
    ${want ? '' : `<label>Event<input name="event" list="event-names" placeholder="Dizstruxshon"></label>
    <div class="cols"><label>DJ<input name="dj"></label><label>MC<input name="mc"></label></div>
    <label>Date, if you know it<input name="date" placeholder="14 Dec 1996"></label>${eventNames()}`}
    <label>Anything else<textarea name="note" rows="2"></textarea></label>
    <div class="hero-actions"><button class="btn primary" type="submit">${icon('share')}Send link</button></div>
    <p class="quiet">This goes on a public noticeboard without your name, so leave out anything private.</p>
  </form>`;
}
const eventNames = () => `<datalist id="event-names">${lib.events.map((e) => `<option value="${esc(e.name)}">`).join('')}</datalist>`;

function wantedPage(parts, params) {
  const all = lib.wanted.map((x) => ({ x, hits: turnedUp(x) }));
  const open = all.filter((r) => !r.hits.length);
  const done = all.filter((r) => r.hits.length);
  view.innerHTML = `${pageHead('Wanted sets', 'If you taped one of these, or know where it is, you could make somebody’s year.', '#/')}
    ${open.length ? `<ul class="wants">${open.map(({ x }) => `<li style="${eventStyle({ events: [x.event] })}">
      <h2>${esc(wantName(x))}</h2>
      <p>${esc(wantNight(x))}${x.date || x.year ? `<time>${esc(fmtDate(x))}</time>` : ''}</p>
      ${x.note ? `<p class="quiet">${esc(x.note)}</p>` : ''}
      <div class="hero-actions"><button class="btn" data-action="have" data-id="${esc(x.id)}">I know where it is</button>${x.clips.map(setAt).filter(Boolean).slice(0, 2).map((s, i) => `<button class="btn" data-action="play" data-id="${s.id}">${icon('play')}Clip ${i + 1}</button>`).join('')}</div></li>`).join('')}</ul>` : empty('Nothing on the list', 'Every set people have asked for has turned up. Ask for another below.')}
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

// ---------- Crates ----------
// Whole collections that live on SoundCloud, picked by hand. They play here, in SoundCloud's own player.

const cratesFor = (id) => lib.crates.filter((c) => c.e.includes(id));
function crateLine(id) {
  const n = cratesFor(id).length;
  return n ? `<a href="#/crates?e=${id}">${icon('crate')}${n === 1 ? 'A crate of these on SoundCloud' : `${n} crates of these on SoundCloud`}</a>` : '';
}
function cratesPage(parts, params) {
  const e = lib.eventById.get(params.e), some = e ? cratesFor(e.id) : lib.crates;
  view.innerHTML = `${pageHead(e ? `${e.name} crates` : 'Crates', 'Whole collections that live on SoundCloud. Tap one and it plays here, with a list of what is in it.', e ? '#/event/' + e.id : '#/')}
    <ul class="rows">${some.map((c) => `<li class="row${player.current()?.key === c.u ? ' is-current' : ''}" style="${eventStyle({ events: c.e })}" data-crate="${esc(c.u)}">
      <button class="row-main" data-action="crate" data-crate="${esc(c.u)}">
        <span class="art" aria-hidden="true">${icon('crate')}</span>
        <span class="row-text"><strong>${esc(c.t)}</strong>${c.s ? `<span class="row-event"><span>${esc(c.s)}</span></span>` : ''}<span class="row-meta">${c.n ? `<span>${plural(c.n, 'set')}</span>` : ''}${c.by && c.by !== c.t ? `<span>${esc(c.by)}</span>` : ''}</span></span>
      </button></li>`).join('')}</ul>
    ${e && some.length < lib.crates.length ? '<p class="more"><a href="#/crates">All the crates</a></p>' : ''}
    <p class="quiet">SoundCloud does not let an app copy its lists, so sets that are only in a crate do not come up when you search.</p>`;
}

// ---------- Set details ----------

async function setPage(parts) {
  const set = lib.byId.get(parts[1]);
  if (!set) {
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

function details(set) {
  const e = lib.eventById.get(set.events[0]);
  const fav = store.isFav(set.id);
  const fact = (label, html) => (html ? `<div><dt>${label}</dt><dd>${html}</dd></div>` : '');
  const links = (names, role) => names.map((n) => `<a href="#/${role}/${enc(n)}">${esc(n)}</a>`).join(', ');
  const night = set.date.length === 10 && e ? lib.nights.get(`${e.id}/${set.date}`) || [] : [];
  const mark = ['Unsure match: this might not be from the event at all.', 'Partial details: the event is clear but something is missing.', 'Full details: the upload names the event, the DJ and the date.'][set.conf];
  openSheet(`
    <header class="sheet-head"><h2>Set details</h2><button class="icon-btn" data-action="close-sheet" aria-label="Close">${icon('close')}</button></header>
    <div class="sheet-body detail" style="${eventStyle(set)}">
      <div class="detail-top">
        ${art(set, 320)}
        <div><h3>${esc(headline(set))}</h3><p>${esc(eventLine(set))}</p><p><time>${esc(fmtDate(set))}</time></p></div>
      </div>
      <div class="detail-actions">
        <button class="btn primary" data-action="play" data-id="${set.id}">${icon('play')}Play</button>
        <button class="btn" data-action="queue" data-id="${set.id}">${icon('queue')}Add to queue</button>
        <button class="btn fav${fav ? ' is-on' : ''}" data-action="fav" data-id="${set.id}" aria-pressed="${fav}">${icon('heart')}<span>${fav ? 'Saved' : 'Save'}</span></button>
        <button class="btn" data-action="share" data-id="${set.id}">${icon('share')}Share</button>
      </div>
      <dl class="facts">
        ${fact(set.djs.length > 1 ? 'DJs' : 'DJ', links(set.djs, 'dj'))}
        ${fact(set.mcs.length > 1 ? 'MCs' : 'MC', links(set.mcs, 'mc'))}
        ${fact('Event', set.events.map((id) => `<a href="#/event/${id}">${esc(lib.eventById.get(id)?.name || id)}</a>`).join(', '))}
        ${fact('Venue', esc(set.venue))}
        ${fact('Town', set.venue.includes(set.city) ? '' : esc(set.city))}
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
      <label class="note">Your note<textarea rows="2" data-action="note" data-id="${set.id}" placeholder="Tune IDs, who you were with, anything">${esc(store.note(set.id))}</textarea></label>
      <button class="link" data-action="report" data-id="${set.id}">${icon('flag')}Report a problem with this set</button>
    </div>`, { wide: true });
  if (!extrasOf(set)) loadExtras(set).then(() => { const box = document.querySelector(`[data-more="${set.id}"]`); if (box) box.innerHTML = moreLinks(set); });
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
    li.outerHTML = setRow(set, { showEvent: li.dataset.ev === '1', inNight: li.dataset.ev === '2' }).replace('</li>', note + '</li>');
  });
}

const actions = {
  play(el) { const set = lib.byId.get(el.dataset.id); if (!set) return; const prev = player.current()?.id; player.play(set); closeSheet(); if (prev) refreshRows(prev); refreshRows(set.id); },
  details(el) { const set = lib.byId.get(el.dataset.id); if (set) details(set); },
  fav(el) {
    const on = store.toggleFav(el.dataset.id);
    document.querySelectorAll(`[data-action="fav"][data-id="${el.dataset.id}"]`).forEach((b) => { b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); const t = b.querySelector('span'); if (t) t.textContent = on ? 'Saved' : 'Save'; });
    toast(on ? 'Saved to favourites' : 'Removed from favourites');
  },
  queue(el) { toast(store.enqueue(el.dataset.id) ? 'Added to queue' : 'Already in the queue'); player.refresh(); if (!player.current()) player.next(); },
  next() { player.next(); },
  crate(el) {
    const c = lib.crates.find((x) => x.u === el.dataset.crate), prev = player.current()?.id; if (!c) return;
    player.play(crateSet(c)); if (prev) refreshRows(prev);
    document.querySelectorAll('.row[data-crate]').forEach((li) => li.classList.toggle('is-current', li.dataset.crate === c.u));
  },
  'crate-list'(el) { const small = document.getElementById('dock').classList.toggle('is-small'); el.setAttribute('aria-expanded', !small); },
  stop() { const prev = player.current()?.id; player.stop(); if (prev) refreshRows(prev); document.querySelectorAll('.row.is-current[data-crate]').forEach((li) => li.classList.remove('is-current')); },
  'close-sheet': closeSheet,
  share(el) { const set = lib.byId.get(el.dataset.id); if (set) shareOrCopy({ title: 'Rave Library', text: `${headline(set)}, ${eventLine(set)} ${fmtDate(set)}`.trim(), url: `${location.origin}${location.pathname}#/set/${set.id}` }); },
  'share-page'() { shareOrCopy({ title: 'Rave Library', text: view.querySelector('h1')?.textContent.trim(), url: location.href }); },
  lucky() { whenReady(() => { const pool = visible().filter((s) => s.platform !== 'web'); if (!pool.length) return toast('No sets yet'); const set = pool[Math.floor(Math.random() * pool.length)]; player.play(set); details(set); }); },
  'play-night'(el) {
    const sets = applyFilters({ unsure: true, sort: 'az' }, (lib.nights.get(el.dataset.night) || []).filter((s) => !elsewhere(s) && shown(s)));
    if (!sets.length) return toast('These open in Mixcloud one at a time. Tap one below.');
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
  'toggle-lock'(el) { const on = !el.classList.contains('is-on'); el.classList.toggle('is-on', on); store.set('lock', on); updateFilters({ lock: false }); },
  'setting-lock'() { const on = !store.setting('lock'); store.set('lock', on); const y = window.scrollY; lastHash = ''; route(); window.scrollTo(0, y); toast(on ? 'YouTube sets are hidden' : 'Showing every set again'); },
  'only-here'() { store.set('lock', 'here'); lastHash = ''; route(); toast('Only showing sets that keep playing on this phone'); },
  'setting-mixapp'() { const on = !store.setting('mixapp'); store.set('mixapp', on); if (on && store.setting('lock') === 'here') store.set('lock', true); const y = window.scrollY, t = test; lastHash = ''; route(); test = t; drawTest(); window.scrollTo(0, y); toast(on ? 'Mixcloud sets now open in the Mixcloud app' : 'Mixcloud sets play here again'); },
  'lock-test'() { testStep('archive'); },
  'lock-quit'() { test = null; player.stop(); drawTest(); },
  'just-sound'() { player.justSound(); },
  async 'copy-address'() { const url = 'https://ravelibrary.github.io/#/locked'; try { await navigator.clipboard.writeText(url); toast(`Copied. Paste it into ${right}.`); } catch { window.prompt('Copy this:', url); } },
  'share-locked'() { shareOrCopy({ title: 'Rave Library', text: 'How to keep the Rave Library playing with your phone locked', url: 'https://ravelibrary.github.io/#/locked' }); },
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
window.addEventListener('hashchange', route);

// ---------- Start ----------

// Favourites, the queue, the played list and notes follow a set when a better copy of it takes over.
async function followMoves() {
  let n = 0;
  for (const id of store.ids()) if (!lib.byId.has(id)) { const now = await movedTo(id); if (now) { store.swap(id, now.id); n++; } }
  if (n && document.body.dataset.page === 'saved') { lastHash = ''; route(); }
}

async function start() {
  // Links that hand the page from one browser to another carry the page in the address, as the part after # can get lost.
  const go = new URLSearchParams(location.search).get('go') || '';
  if (/^[\w/?=&%.,-]{1,300}$/.test(go)) history.replaceState(null, '', `${location.pathname}#/${go}`);
  const bar = document.getElementById('bar');
  let up = false;
  const show = (what) => {
    const page = document.body.dataset.page;
    if (what === 'extras') { const line = document.getElementById('crate-line'); if (line) line.innerHTML = crateLine(line.dataset.event); if (page === 'crates') route(); else if (lib.ready && (['flyers', 'wanted', 'night'].includes(page) || /tab=flyers/.test(location.hash))) route(); return; }
    // The front page is only topped up once it is showing, so nothing jumps and nobody loses what they were typing.
    if (up && page === 'home') { if (lib.ready) fillHome(); if (lib.full) countHome(); }
    else if (!up || view.querySelector('.loading')) { up = true; lastHash = ''; route(); }
    if (what === 'newer') watchCovers();
    if (lib.full) setTimeout(followMoves, 1500);
    if (page === 'locked') drawTest();
    if (lib.ready && onceOpen) { const fn = onceOpen; onceOpen = null; fn(); }
  };
  try {
    await openLibrary({ show, progress: (done) => { bar.hidden = done >= 1; bar.value = done; } });
  } catch {
    view.innerHTML = empty('The library did not load', 'Check your connection, then try again.', '<button class="btn primary" onclick="location.reload()">Try again</button>');
  }
  bar.hidden = true;
  if (!up) return;
  countVisit();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
start();
