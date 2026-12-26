// Small shared helpers: escaping, icons, toasts, sheets.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const PATHS = {
  home: '<path d="M4 11.5 12 4l8 7.5V20h-5.5v-5h-5v5H4z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  packs: '<rect x="3.5" y="5" width="4.5" height="14" rx="1"/><rect x="9.75" y="5" width="4.5" height="14" rx="1"/><rect x="16" y="5" width="4.5" height="14" rx="1"/>',
  people: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19c.6-3.4 3-5 6-5s5.400 1.600 6 5"/><circle cx="17" cy="9.500" r="2.400"/><path d="M16.500 14.200c2.300.2 3.900 1.600 4.500 4.300"/>',
  poster: '<rect x="5" y="3.500" width="14" height="17" rx="1.500"/><path d="M8.500 8h7M8.500 11.500h7M8.500 15h4"/>',
  heart: '<path d="M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.200a4.300 4.300 0 0 1 7.500 2.600C19.500 15.400 12 20 12 20z"/>',
  play: '<path d="M8 5.500v13l11-6.500z" fill="currentColor" stroke="none"/>',
  next: '<path d="M6 6v12l9-6z" fill="currentColor" stroke="none"/><path d="M17.500 6v12"/>',
  out: '<path d="M14 5h5v5M19 5l-8 8M11 6H6.500A1.500 1.500 0 0 0 5 7.500v10A1.500 1.500 0 0 0 6.500 19h10a1.500 1.500 0 0 0 1.500-1.500V13"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5.500M12 7.600v.3"/>',
  share: '<path d="M12 15V4M8 7.500 12 4l4 3.500M6 12v6.500A1.500 1.500 0 0 0 7.500 20h9a1.500 1.500 0 0 0 1.500-1.500V12"/>',
  queue: '<path d="M4 7h11M4 12h11M4 17h7M17 13.500v6M14 16.500h6"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.100" fill="currentColor"/><circle cx="15" cy="15" r="1.100" fill="currentColor"/><circle cx="15" cy="9" r="1.100" fill="currentColor"/><circle cx="9" cy="15" r="1.100" fill="currentColor"/>',
  filter: '<path d="M4 7h16M7 12h10M10 17h4"/>',
  list: '<path d="M9 7h11M9 12h11M9 17h11M4.500 7v.1M4.500 12v.1M4.500 17v.1"/>',
  crate: '<path d="M4 9h16l-1.500 10.500h-13zM7 9V5.500M10.300 9V4.500M13.700 9V5M17 9V6"/>',
  back: '<path d="M14.500 5.500 8 12l6.500 6.500"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  flag: '<path d="M6 20V5h10.500l-1.800 3.500 1.800 3.500H6"/>',
  reel: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="2.200"/><path d="M12 3.500v5M12 15.500v5M4.600 16.200l4.300-2.500M15.100 10.300l4.300-2.500M4.600 7.800l4.300 2.500M15.100 13.700l4.300 2.500"/>',
  help: '<circle cx="12" cy="12" r="8.500"/><path d="M9.500 9.500a2.600 2.600 0 1 1 3.700 2.300c-.8.500-1.200 1-1.200 2M12 16.800v.3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l.8 12h8.400L17 7"/>',
};

export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || ''}</svg>`;
}

let toastTimer;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

// One sheet at a time. On phones it slides up from the bottom; on wide screens it is a centred panel.
let lastFocus = null;
export function openSheet(html, { wide = false } = {}) {
  const wrap = document.getElementById('sheet');
  lastFocus = document.activeElement;
  wrap.innerHTML = `<div class="sheet-shade" data-action="close-sheet"></div><div class="sheet-panel${wide ? ' wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  wrap.hidden = false;
  document.body.classList.add('sheet-open');
  const first = wrap.querySelector('[autofocus], .sheet-panel button, .sheet-panel input');
  first?.focus({ preventScroll: true });
  return wrap.querySelector('.sheet-panel');
}
export function closeSheet() {
  const wrap = document.getElementById('sheet');
  if (wrap.hidden) return;
  wrap.hidden = true; wrap.innerHTML = '';
  document.body.classList.remove('sheet-open');
  lastFocus?.focus?.({ preventScroll: true });
}
export const sheetOpen = () => !document.getElementById('sheet').hidden;

export async function shareOrCopy({ title, text, url }) {
  const full = [text, url].filter(Boolean).join('\n');
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return 'shared'; } catch (err) { if (err.name === 'AbortError') return 'cancelled'; }
  }
  try { await navigator.clipboard.writeText(full); toast('Copied. Paste it into a message.'); return 'copied'; } catch {
    window.prompt('Copy this:', full); return 'prompt';
  }
}
