// The player dock. Sets play through each site's own embedded player, so the audio never leaves the original upload.

import { PLATFORM_NAME, siteName, headline, eventLine, fmtDate, lib, playsHere, spareOf } from './data.js';
import { store } from './store.js';
import { icon, esc } from './ui.js';
import { musicPage } from './phone.js';

let current = null;
let dock = null;
let scTimer = null;
let onUnlock = false; // the queue is waiting for the phone to be unlocked
let gauge = null; // asks the player how far it has got, in seconds. Not every site's player can say
let heard = false; // whether it is really making a noise, as opposed to being told to
let left = null; // where the set had got to when the screen went off
const scripts = new Map();

function loadScript(src) {
  if (!scripts.has(src)) {
    scripts.set(src, new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    }));
  }
  return scripts.get(src);
}

function embed(set) {
  const k = set.key;
  if (set.platform === 'mixcloud') return { src: `https://player-widget.mixcloud.com/widget/iframe/?hide_cover=1&mini=1&autoplay=1&feed=${encodeURIComponent(k)}`, height: 60 };
  if (set.platform === 'youtube') return { src: `https://www.youtube-nocookie.com/embed/${k}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`, video: true };
  if (set.platform === 'soundcloud') return { src: `https://w.soundcloud.com/player/?url=${encodeURIComponent('https://soundcloud.com/' + k)}&auto_play=true&show_comments=false&show_teaser=false&visual=false&color=%23ffd84a`, height: set.crate ? 0 : 120 };
  if (set.platform === 'odysee') return { src: `https://odysee.com/$/embed/${encodeURI(k)}?autoplay=1`, video: true };
  if (set.platform === 'hearthis') return { src: `https://app.hearthis.at/embed/${encodeURIComponent(set.embed)}/transparent_black/?hcolor=&color=&style=2&block_size=2&block_space=1&background=1&waveform=0&cover=0&autoplay=1&css=`, height: 150 };
  // The Internet Archive and podcasts let a recording be streamed straight from its own address, so the phone's own player is used.
  // That keeps going with the screen locked and shows the set on the lock screen.
  if (set.platform === 'podcast') return { audio: 'https://' + k, height: 56 };
  const file = set.embed ? `${k}/${set.embed}` : k.includes('/') ? k : '';
  if (file) {
    const at = 'https://archive.org/download/' + file.split('/').map(encodeURIComponent).join('/');
    return /\.(?:mp4|m4v)$/i.test(file) ? { film: at, video: true } : { audio: at, height: 56 };
  }
  return { src: `https://archive.org/embed/${encodeURIComponent(k)}?autoplay=1`, height: 120 };
}

// One player is kept for every recording that plays straight from its own address. A phone lets a player it already
// knows start the next recording by itself, but not a new one.
const tape = document.createElement('audio');
tape.controls = true; tape.preload = 'auto';
let handlers = {};
for (const ev of ['playing', 'waiting', 'pause', 'ended', 'error', 'timeupdate', 'stalled']) tape.addEventListener(ev, () => { if (left && ev !== 'timeupdate') left.log.push(`${ev} ${Math.round((Date.now() - left.at) / 1000)}s`); handlers[ev]?.(); });

function setPlaying(on) { dock?.classList.toggle('is-playing', on); }
// Sets that open somewhere else: a collector's own site, or Mixcloud's app if that switch is on.
export const elsewhere = (set) => set.platform === 'web' || (set.platform === 'mixcloud' && !!store.setting('mixapp'));
// A real link, because that is what a phone hands to an app.
function goTo(url) { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); }
function sound(on) { heard = on; setPlaying(on); if (left) left.log.push(`${on ? 'play' : 'pause'} ${Math.round((Date.now() - left.at) / 1000)}s`); }

function wire(set, frame) {
  const stillThis = () => current && current.id === set.id;
  gauge = null; heard = false;
  // Another site's player puts its own name on the lock screen, so ours is taken off first.
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = null;
    for (const k of ['seekbackward', 'seekforward', 'nexttrack']) try { navigator.mediaSession.setActionHandler(k, null); } catch { /* not offered on this phone */ }
  }
  if (frame.tagName === 'AUDIO' || frame.tagName === 'VIDEO') {
    const note = dock.querySelector('.dock-note') || document.createElement('p');
    const on = {
      playing: () => { if (stillThis()) { heard = true; setPlaying(true); note.hidden = true; } },
      waiting: () => { if (stillThis()) note.hidden = false; },
      pause: () => { if (stillThis()) { heard = false; setPlaying(false); } },
      ended: () => stillThis() && player.next(true),
      error: async () => {
        if (!stillThis()) return;
        heard = false; setPlaying(false); note.hidden = false;
        const who = set.platform === 'podcast' ? 'This podcast' : 'The Internet Archive';
        note.textContent = `${who} is not answering. Try again in a minute, or open it with the arrow above.`;
        const spare = await spareOf(set).catch(() => null);
        if (!spare || current !== set) return;
        note.innerHTML = `${who} is not answering. <button class="link" type="button">Play the copy on ${siteName(spare)}</button>`;
        note.querySelector('button').onclick = () => player.play(spare);
      },
      // With the screen locked, an iPhone goes to sleep the moment a recording ends, so the next one is put on just before that.
      timeupdate: () => { if (document.hidden && stillThis() && frame.duration > 60 && frame.duration - frame.currentTime < 1.5 && store.queue().some((id) => { const s = lib.byId.get(id); return s && playsHere(s); })) player.next(true); },
    };
    gauge = async () => frame.currentTime;
    if (frame === tape) handlers = on; else for (const [k, fn] of Object.entries(on)) frame.addEventListener(k, fn);
    frame.play()?.catch((err) => { if (err.name === 'NotAllowedError') note.hidden = true; }); // the phone wants a tap on the play button first
    if ('mediaSession' in navigator) {
      const event = lib.eventById.get(set.events[0]);
      navigator.mediaSession.metadata = new MediaMetadata({ title: headline(set), artist: [eventLine(set), fmtDate(set)].filter(Boolean).join(', '), album: event?.name || 'Rave Library', artwork: [{ src: new URL('icons/icon-192.png', document.baseURI).href, sizes: '192x192', type: 'image/png' }] });
      const act = (k, fn) => { try { navigator.mediaSession.setActionHandler(k, fn); } catch { /* not offered on this phone */ } };
      act('seekbackward', () => { frame.currentTime = Math.max(0, frame.currentTime - 30); });
      act('seekforward', () => { frame.currentTime += 30; });
      act('nexttrack', store.queue().length ? () => player.next(document.hidden) : null);
    }
    return;
  }
  if (set.platform === 'mixcloud') {
    loadScript('https://widget.mixcloud.com/media/js/widgetApi.js').then(() => {
      if (!stillThis() || !window.Mixcloud) return;
      const w = window.Mixcloud.PlayerWidget(frame);
      w.ready.then(() => {
        if (stillThis()) gauge = () => w.getPosition();
        w.events.play.on(() => stillThis() && sound(true));
        w.events.pause.on(() => stillThis() && sound(false));
        w.events.progress.on(() => { if (stillThis() && !heard) sound(true); }); // it may have started before we were listening
        w.events.ended.on(() => stillThis() && player.next(true));
      });
    }).catch(() => {});
  } else if (set.platform === 'soundcloud') {
    loadScript('https://w.soundcloud.com/player/api.js').then(() => {
      if (!stillThis() || !window.SC) return;
      const w = window.SC.Widget(frame);
      gauge = () => new Promise((done) => w.getPosition((ms) => done(ms / 1000)));
      w.bind(window.SC.Widget.Events.PLAY, () => {
        if (!stillThis()) return;
        sound(true);
        if (set.crate) w.getCurrentSound((x) => { const name = dock.querySelector('.dock-title strong'); if (stillThis() && x?.title && name) name.textContent = x.title; }); // say which set out of the crate it is
      });
      w.bind(window.SC.Widget.Events.PAUSE, () => stillThis() && sound(false));
      w.bind(window.SC.Widget.Events.FINISH, () => stillThis() && !set.crate && player.next(true)); // a crate goes on to its own next one
    }).catch(() => {});
  } else if (set.platform === 'youtube') {
    frame.addEventListener('load', () => {
      clearInterval(scTimer);
      let n = 0;
      scTimer = setInterval(() => {
        if (!stillThis() || ++n > 20) return clearInterval(scTimer);
        frame.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'rave-library', channel: 'widget' }), '*');
      }, 500);
    });
  }
}

window.addEventListener('message', (ev) => {
  if (!current || current.platform !== 'youtube' || !/youtube(-nocookie)?\.com$/.test(new URL(ev.origin).hostname)) return;
  let data; try { data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data; } catch { return; }
  const st = data?.info?.playerState;
  if (st === undefined) return;
  clearInterval(scTimer);
  if (st === 1) setPlaying(true); else if (st === 2) setPlaying(false); else if (st === 0) player.next(true);
});

function render(soundOnly = false) {
  dock = document.getElementById('dock');
  if (!current || !playsHere(current)) { handlers = {}; if (tape.src) { tape.pause(); tape.removeAttribute('src'); tape.load(); } }
  if (!current) { gauge = null; dock.hidden = true; dock.innerHTML = ''; document.body.classList.remove('has-dock'); return; }
  const set = current;
  const own = embed(set);
  const e = own.film && soundOnly ? { audio: own.film, height: 56 } : own;
  const queued = store.queue().length;
  const event = lib.eventById.get(set.events[0]);
  const tip = player.tipFor?.(set, soundOnly) || '';
  dock.hidden = false;
  dock.className = 'dock' + (e.video ? ' dock-video' : '') + (set.crate ? ' dock-crate' : '');
  dock.style.setProperty('--c1', event?.colors?.[0] || '#FF4D97');
  dock.style.setProperty('--c2', event?.colors?.[1] || '#FFD84A');
  dock.innerHTML = `
    <div class="dock-bar">
      <span class="reels" aria-hidden="true">${icon('reel')}${icon('reel')}</span>
      ${set.crate ? `<a class="dock-title" href="#/crates"><strong>${esc(set.title)}</strong><span>${esc(set.line)}</span></a>` : `<button class="dock-title" data-action="details" data-id="${set.id}" aria-label="Set details">
        <strong>${esc(headline(set))}</strong>
        <span>${esc(eventLine(set))}${fmtDate(set) ? `<i>${esc(fmtDate(set))}</i>` : ''}</span>
      </button>`}
      ${queued ? `<button class="icon-btn" data-action="next" aria-label="Play next in queue (${queued} waiting)">${icon('next')}<b class="badge">${queued}</b></button>` : ''}
      ${set.crate ? `<button class="icon-btn" data-action="crate-list" aria-expanded="true" aria-label="List of sets">${icon('list')}</button>` : ''}
      <a class="icon-btn" href="${esc(set.url)}" target="_blank" rel="noopener" aria-label="Open on ${PLATFORM_NAME[set.platform]}">${icon('out')}</a>
      <button class="icon-btn" data-action="stop" aria-label="Close player">${icon('close')}</button>
    </div>
    ${tip ? `<p class="dock-tip">${tip}</p>` : ''}
    <div class="dock-frame" style="${e.video || e.audio || set.crate ? '' : `height:${e.height}px`}">
      ${e.audio ? `<p class="dock-note">Starting. ${set.platform === 'podcast' ? 'This' : 'The Internet Archive'} can take a few seconds.</p>` : e.film ? `<video controls autoplay playsinline preload="metadata" src="${esc(e.film)}"></video>` : `<iframe title="${PLATFORM_NAME[set.platform]} player" src="${esc(e.src)}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" loading="eager" referrerpolicy="strict-origin-when-cross-origin"></iframe>`}
    </div>`;
  document.body.classList.add('has-dock');
  if (e.audio) { tape.src = e.audio; dock.querySelector('.dock-frame').prepend(tape); }
  wire(set, dock.querySelector('audio, video, iframe'));
}

document.addEventListener('visibilitychange', () => { if (!document.hidden && onUnlock) { onUnlock = false; player.next(true); } });

// When the screen goes off, note how far the set has got. When it comes back on, see whether the set kept up. That is how
// the app finds out what carries on with this phone locked, instead of guessing. 'moved' is null if it wasn't playing.
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) {
    left = current ? { set: current, at: Date.now(), from: gauge && heard ? gauge() : null, log: [] } : null;
    return;
  }
  const note = left; left = null;
  if (!note || current !== note.set) return; // a queued set has taken over, so it plainly carried on
  const away = (Date.now() - note.at) / 1000;
  const soon = (answer) => Promise.race([answer, new Promise((done) => setTimeout(() => done(null), 4000))]);
  const from = await soon(note.from), to = note.from && gauge ? await soon(gauge()) : null;
  const moved = !note.from ? null : from === null || to === null ? 0 : Math.max(0, to - from); // no answer means the player has been shut down
  document.dispatchEvent(new CustomEvent('player:away', { detail: { set: note.set, away, moved, log: note.log } }));
});

export const player = {
  current: () => current,
  play(set, here = false) {
    if (elsewhere(set) && !here) { store.played(set.id); store.dequeue(set.id); goTo(set.url); return; }
    current = set; onUnlock = false;
    musicPage();
    if (!set.crate) { store.played(set.id); store.dequeue(set.id); }
    render();
    setPlaying(true);
    document.dispatchEvent(new CustomEvent('player:change'));
  },
  next(auto = false) {
    // A set that plays on another site can't follow on by itself, so it is passed over. With the screen locked, only a
    // recording that plays in the app's own player can start, so the first of those goes next and the rest keep their place.
    store.queue().filter((id) => !lib.byId.has(id)).forEach((id) => store.dequeue(id)); // taken down since it was queued
    const asleep = auto && document.hidden;
    const waiting = store.queue().map((id) => lib.byId.get(id)).filter((s) => s && !(auto && elsewhere(s)));
    const set = asleep ? waiting.find(playsHere) : waiting[0];
    if (set) this.play(set);
    else if (auto) { setPlaying(false); onUnlock = asleep && waiting.length > 0; }
  },
  justSound() { if (current) { render(true); setPlaying(true); } },
  // Puts a message in the line above the player.
  say(html) {
    if (!current || !dock) return;
    let line = dock.querySelector('.dock-tip');
    if (!line) { line = document.createElement('p'); line.className = 'dock-tip'; dock.querySelector('.dock-bar').after(line); }
    line.innerHTML = html;
  },
  stop() { current = null; clearInterval(scTimer); render(); document.dispatchEvent(new CustomEvent('player:change')); },
  refresh() {
    // Queue changed: update the "next" button without reloading the iframe.
    if (!current || !dock) return;
    const bar = dock.querySelector('.dock-bar');
    const queued = store.queue().length;
    const btn = bar.querySelector('[data-action="next"]');
    if (queued && btn) btn.querySelector('.badge').textContent = queued;
    else if (queued && !btn) bar.querySelector('a.icon-btn').insertAdjacentHTML('beforebegin', `<button class="icon-btn" data-action="next" aria-label="Play next in queue">${icon('next')}<b class="badge">${queued}</b></button>`);
    else if (!queued && btn) btn.remove();
  },
};
