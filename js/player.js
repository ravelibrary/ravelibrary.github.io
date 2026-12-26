// The player dock. Sets play through each site's own embedded player, so the audio never leaves the original upload.

import { PLATFORM_NAME, headline, eventLine, fmtDate, lib } from './data.js';
import { store } from './store.js';
import { icon, esc } from './ui.js';

let current = null;
let dock = null;
let scTimer = null;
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
  if (set.platform === 'soundcloud') return { src: `https://w.soundcloud.com/player/?url=${encodeURIComponent('https://soundcloud.com/' + k)}&auto_play=true&show_comments=false&show_teaser=false&visual=false&color=%23ffd84a`, height: 120 };
  if (set.platform === 'hearthis') return { src: `https://app.hearthis.at/embed/${encodeURIComponent(set.embed)}/transparent_black/?hcolor=&color=&style=2&block_size=2&block_space=1&background=1&waveform=0&cover=0&autoplay=1&css=`, height: 150 };
  // The Internet Archive lets a recording be streamed straight from its own address, so the phone's own player is used.
  // That keeps going with the screen locked and shows the set on the lock screen.
  const file = set.embed ? `${k}/${set.embed}` : k.includes('/') ? k : '';
  if (file) {
    const at = 'https://archive.org/download/' + file.split('/').map(encodeURIComponent).join('/');
    return /\.(?:mp4|m4v)$/i.test(file) ? { film: at, video: true } : { audio: at, height: 56 };
  }
  return { src: `https://archive.org/embed/${encodeURIComponent(k)}?autoplay=1`, height: 120 };
}

function setPlaying(on) { dock?.classList.toggle('is-playing', on); }

function wire(set, frame) {
  const stillThis = () => current && current.id === set.id;
  if (frame.tagName === 'AUDIO' || frame.tagName === 'VIDEO') {
    const note = dock.querySelector('.dock-note') || document.createElement('p');
    frame.addEventListener('playing', () => { if (stillThis()) { setPlaying(true); note.hidden = true; } });
    frame.addEventListener('waiting', () => { if (stillThis()) note.hidden = false; });
    frame.addEventListener('pause', () => stillThis() && setPlaying(false));
    frame.addEventListener('ended', () => stillThis() && player.next(true));
    frame.addEventListener('error', () => { if (stillThis()) { setPlaying(false); note.hidden = false; note.textContent = 'The Internet Archive is not answering. Try again in a minute, or open it with the arrow above.'; } });
    frame.play()?.catch(() => { note.hidden = true; });
    if ('mediaSession' in navigator) {
      const event = lib.eventById.get(set.events[0]);
      navigator.mediaSession.metadata = new MediaMetadata({ title: headline(set), artist: [eventLine(set), fmtDate(set)].filter(Boolean).join(', '), album: event?.name || 'Rave Library', artwork: [{ src: new URL('icons/icon-192.png', document.baseURI).href, sizes: '192x192', type: 'image/png' }] });
      const act = (k, fn) => { try { navigator.mediaSession.setActionHandler(k, fn); } catch { /* not offered on this phone */ } };
      act('seekbackward', () => { frame.currentTime = Math.max(0, frame.currentTime - 30); });
      act('seekforward', () => { frame.currentTime += 30; });
      act('nexttrack', store.queue().length ? () => player.next() : null);
    }
    return;
  }
  if (set.platform === 'mixcloud') {
    loadScript('https://widget.mixcloud.com/media/js/widgetApi.js').then(() => {
      if (!stillThis() || !window.Mixcloud) return;
      const w = window.Mixcloud.PlayerWidget(frame);
      w.ready.then(() => {
        w.events.play.on(() => stillThis() && setPlaying(true));
        w.events.pause.on(() => stillThis() && setPlaying(false));
        w.events.ended.on(() => stillThis() && player.next(true));
      });
    }).catch(() => {});
  } else if (set.platform === 'soundcloud') {
    loadScript('https://w.soundcloud.com/player/api.js').then(() => {
      if (!stillThis() || !window.SC) return;
      const w = window.SC.Widget(frame);
      w.bind(window.SC.Widget.Events.PLAY, () => stillThis() && setPlaying(true));
      w.bind(window.SC.Widget.Events.PAUSE, () => stillThis() && setPlaying(false));
      w.bind(window.SC.Widget.Events.FINISH, () => stillThis() && player.next(true));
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

function render() {
  dock = document.getElementById('dock');
  if (!current) { dock.hidden = true; dock.innerHTML = ''; document.body.classList.remove('has-dock'); return; }
  const set = current;
  const e = embed(set);
  const queued = store.queue().length;
  const event = lib.eventById.get(set.events[0]);
  dock.hidden = false;
  dock.className = 'dock' + (e.video ? ' dock-video' : '');
  dock.style.setProperty('--c1', event?.colors?.[0] || '#FF4D97');
  dock.style.setProperty('--c2', event?.colors?.[1] || '#FFD84A');
  dock.innerHTML = `
    <div class="dock-bar">
      <span class="reels" aria-hidden="true">${icon('reel')}${icon('reel')}</span>
      <button class="dock-title" data-action="details" data-id="${set.id}" aria-label="Set details">
        <strong>${esc(headline(set))}</strong>
        <span>${esc(eventLine(set))}${fmtDate(set) ? `<i>${esc(fmtDate(set))}</i>` : ''}</span>
      </button>
      ${queued ? `<button class="icon-btn" data-action="next" aria-label="Play next in queue (${queued} waiting)">${icon('next')}<b class="badge">${queued}</b></button>` : ''}
      <a class="icon-btn" href="${esc(set.url)}" target="_blank" rel="noopener" aria-label="Open on ${PLATFORM_NAME[set.platform]}">${icon('out')}</a>
      <button class="icon-btn" data-action="stop" aria-label="Close player">${icon('close')}</button>
    </div>
    <div class="dock-frame" style="${e.video || e.audio ? '' : `height:${e.height}px`}">
      ${e.audio ? `<audio controls autoplay preload="auto" src="${esc(e.audio)}"></audio><p class="dock-note">Starting. The Internet Archive can take a few seconds.</p>` : e.film ? `<video controls autoplay playsinline preload="metadata" src="${esc(e.film)}"></video>` : `<iframe title="${PLATFORM_NAME[set.platform]} player" src="${esc(e.src)}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" loading="eager" referrerpolicy="strict-origin-when-cross-origin"></iframe>`}
    </div>`;
  document.body.classList.add('has-dock');
  wire(set, dock.querySelector('audio, video, iframe'));
}

export const player = {
  current: () => current,
  play(set) {
    // Hobby sites play from their own page, so that is where the listener goes.
    if (set.platform === 'web') { store.played(set.id); store.dequeue(set.id); window.open(set.url, '_blank', 'noopener'); return; }
    current = set;
    store.played(set.id);
    store.dequeue(set.id);
    render();
    setPlaying(true);
    document.dispatchEvent(new CustomEvent('player:change'));
  },
  next(auto = false) {
    let id, set;
    // A set that plays on another site can't follow on by itself, so it is passed over.
    while ((id = store.shiftQueue())) { set = lib.byId.get(id); if (set && !(auto && set.platform === 'web')) break; set = null; }
    if (set) this.play(set);
    else if (auto) setPlaying(false);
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
