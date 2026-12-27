// Getting the Rave Library as an app. Android phones and most computers can add it from one button. iPhones don't let a
// website do that, so there the page shows where to tap, matched to the browser it has been opened in.

import { icon } from './ui.js';

const ua = navigator.userAgent, is = (re) => re.test(ua);
const ipad = is(/iPad/) || (is(/Macintosh/) && navigator.maxTouchPoints > 1); // an iPad says it is a Mac
const apple = ipad || is(/iPhone|iPod/);
export const device = apple ? 'iphone' : is(/Android/) ? 'android' : 'computer';
export const DEVICES = { iphone: 'iPhone or iPad', android: 'Android', computer: 'Computer' };

export const inApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)').matches;

// Facebook and the rest open links in a small browser of their own, and that can't add anything to a phone.
const HOSTS = [[/messenger/i, 'Messenger'], [/FBAN|FBAV|FB_IAB/, 'Facebook'], [/Instagram/, 'Instagram'], [/TikTok|musical_ly|Bytedance/i, 'TikTok'], [/Snapchat/, 'Snapchat'], [/Twitter/, 'X'], [/LinkedInApp/, 'LinkedIn'], [/Pinterest/, 'Pinterest'], [/GSA\//, 'the Google app']];
export const inside = inApp() ? '' : HOSTS.find(([re]) => is(re))?.[1] || (is(/; wv\)/) || (apple && !is(/Safari\//)) ? 'another app' : '');

// ---------- One button ----------
// The browser hands over its own "Install this app?" question as soon as it can, often before the page is ready. index.html keeps hold of it.

const KEPT = 'rl-app';
const kept = () => { try { return !!localStorage.getItem(KEPT); } catch { return false; } };
export const canAsk = () => !!window.appPrompt;
export async function ask() {
  const q = window.appPrompt; if (!q) return false;
  window.appPrompt = null; // it can only be used once. The browser sends another if they say no.
  try { await q.prompt(); } catch { return false; }
  return true;
}
// Worth offering? Not inside the app, nor in the browser of a phone that already has it.
const macSafari = is(/Macintosh/) && !apple && is(/Version\/[\d.]+ Safari/);
export const offer = () => !inApp() && (canAsk() || (!kept() && (device !== 'computer' || macSafari)));
export const has = () => inApp() || (kept() && !canAsk());
// Runs once on each phone or computer that has the app.
export function noteApp(fn) { if (kept()) return; try { localStorage.setItem(KEPT, new Date().toISOString().slice(0, 10)); } catch { return; } fn(); }

// ---------- Where to tap ----------

const tap = (name) => `<i class="tap">${icon(name)}</i>`, dim = (name) => `<i>${icon(name)}</i>`;
const pic = (html) => `<span class="shot" aria-hidden="true">${html}</span>`;
const address = (left, right) => `<span class="addr">${left}<span>ravelibrary.github.io</span>${right}</span>`;
const menu = (...rows) => pic(rows.map(([name, text]) => `<span class="line">${icon(name)}${text}</span>`).join(''));
const button = (text) => pic(`<span class="press">${text}</span>`);
const list = (steps) => `<ol class="taps">${steps.map(([text, picture = '', note = '']) => `<li><div><p>${text}</p>${note ? `<p class="quiet">${note}</p>` : ''}${picture}</div></li>`).join('')}</ol>`;

const ADD = ['Tap <b>Add</b>.', button('Add')];
const HOME = ['Scroll down and tap <b>Add to Home Screen</b>.', menu(['addbox', 'Add to Home Screen'])];
const MORE = ['Tap <b>View More</b>, then <b>Add to Home Screen</b>.', menu(['down', 'View More'], ['addbox', 'Add to Home Screen'])];
const SHARE = ['Tap <b>Share</b>.', menu(['share', 'Share'])];
const WEBAPP = [ADD[0], ADD[1], 'Leave <b>Open as Web App</b> switched on.'];
const READY = 'If there is a Share button on the bar already, tap that instead.';

function apples(mine) {
  if (mine && is(/CriOS/)) return [['Tap the <b>Share</b> button at the right of the address bar.', pic(address('', tap('share')))], ['Tap <b>Add to Home Screen</b>. It may be under <b>View More</b>.', HOME[1]], ADD];
  if (mine && (is(/FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|Ddg\//) || navigator.brave)) return [['Open the browser’s menu and tap <b>Share</b>.', SHARE[1]], ['Tap <b>Add to Home Screen</b>. It may be under <b>View More</b>.', HOME[1]], [ADD[0], ADD[1], 'Can’t find it? Open this page in Safari and try there.']];
  const safari = mine ? +(ua.match(/Version\/(\d+)/)?.[1] || 0) : 27;
  if (mine && ipad) return [['Tap the <b>Share</b> button at the top, next to the address.', pic(address('', '') + tap('share')), safari > 25 ? 'No Share button? Tap the three lines or the three dots by the address first.' : ''], safari > 25 ? MORE : HOME, safari > 25 ? WEBAPP : ADD];
  if (safari > 26) return [['Tap the <b>three lines</b> at the left of the address bar.', pic(address(tap('lines'), '') + dim('tabs')), mine ? READY : 'Older iPhones have three dots on the right, or a Share button.'], SHARE, MORE, WEBAPP];
  if (safari === 26) return [['Tap the <b>three dots</b> at the right of the address bar.', pic(address('', '') + tap('dots')), READY], SHARE, MORE, WEBAPP];
  return [['Tap the <b>Share</b> button at the bottom of the screen.', pic(dim('back') + tap('share') + dim('book') + dim('tabs'))], HOME, ADD];
}
function androids(mine) {
  if (mine && is(/SamsungBrowser/)) return [['Tap the <b>three lines</b> at the bottom right.', pic(dim('back') + dim('home') + dim('tabs') + tap('lines'))], ['Tap <b>Add page to</b>, then <b>Home screen</b>.', menu(['plus', 'Add page to'], ['home', 'Home screen'])], ADD];
  return [['Tap the <b>three dots</b> by the address bar.', pic(address('', '') + tap('dotsv')), mine ? '' : 'On a Samsung it may be three lines at the bottom.'], ['Tap <b>Install app</b>. Some phones call it <b>Add to Home screen</b>.', menu(['phone', 'Install app'])], ['Tap <b>Install</b>.', button('Install')]];
}
function computers(mine) {
  if (mine && macSafari) return [['Open the <b>File</b> menu at the top of the screen.', ''], ['Click <b>Add to Dock</b>, then <b>Add</b>.', menu(['addbox', 'Add to Dock…'])]];
  const chrome = mine && is(/Chrome\//);
  return [...(chrome ? [] : [['Open <b>ravelibrary.github.io</b> in Chrome or Edge.', '', 'On a Mac, Safari can do it too: open the File menu and click Add to Dock.']]), ['Click the <b>install</b> button at the right of the address bar.', pic(address('', tap('install')))], ['Click <b>Install</b>.', button('Install')]];
}
const outside = () => {
  const real = apple ? 'Safari' : 'Chrome';
  return [[`Tap the <b>three dots</b> in the corner of the screen.`, pic(address('', '') + tap('dots'))], [`Tap <b>Open in external browser</b>. It may say <b>Open in ${real}</b> or <b>Open in browser</b>.`, menu(['out', 'Open in external browser'])], ['Tap <b>Get the app</b> again when it opens there.', '']];
};

export const steps = (kind) => {
  const mine = kind === device && !inApp();
  return list(mine && inside ? outside() : { iphone: apples, android: androids, computer: computers }[kind](mine));
};
