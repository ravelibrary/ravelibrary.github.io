// What this phone can do about keeping the music going once the screen locks.
//
// On an iPhone only Safari itself carries on. Other browsers, the small browsers inside Facebook and the like, and anything
// opened from a home-screen icon are cut off by the phone. A web page can't change that, so the app spots it and says so.

const ua = navigator.userAgent;
export const iphone = /iPhone|iPad|iPod/.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
export const android = /Android/.test(ua);
export const phone = iphone || android;

const INSIDE = [[/MessengerForiOS|MessengerLite|Orca-Android/i, 'Messenger'], [/FBAN|FBAV|FB_IAB/, 'Facebook'], [/Instagram/, 'Instagram'], [/Snapchat/, 'Snapchat'], [/musical_ly|BytedanceWebview|TikTok/i, 'TikTok'], [/Twitter/, 'X'], [/LinkedInApp/, 'LinkedIn'], [/Pinterest/, 'Pinterest'], [/WhatsApp/, 'WhatsApp']];
const OTHERS = [[/CriOS/, 'Chrome'], [/FxiOS/, 'Firefox'], [/EdgiOS/, 'Edge'], [/OPiOS|OPT\//, 'Opera'], [/GSA\//, 'the Google app'], [/DuckDuckGo|Ddg\//, 'DuckDuckGo'], [/YaBrowser/, 'Yandex']];
const ANDROID = [[/SamsungBrowser/, 'Samsung Internet'], [/Firefox/, 'Firefox'], [/EdgA/, 'Edge'], [/OPR\//, 'Opera'], [/DuckDuckGo|Ddg\//, 'DuckDuckGo']];
const which = (list) => (list.find(([re]) => re.test(ua)) || [])[1] || '';

const fromIcon = navigator.standalone === true;
const inside = phone ? which(INSIDE) || (iphone && !fromIcon && !/Safari\//.test(ua) ? 'another app' : '') || (android && /; wv\)/.test(ua) ? 'another app' : '') : '';
const other = iphone && !inside ? which(OTHERS) : '';

// '' when nothing is in the way, otherwise what is: 'icon', 'inside' or 'other'.
export const trouble = fromIcon ? 'icon' : inside ? 'inside' : other ? 'other' : '';
export const right = iphone ? 'Safari' : 'Chrome'; // the browser that does it properly on this phone
// For the lock test: which phone, which browser and which versions, and nothing that says whose it is.
export const about = [iphone ? 'iPhone' : android ? 'Android' : 'computer', fromIcon ? 'home screen icon' : inside ? 'inside ' + inside : other || (android && which(ANDROID)) || right, (ua.match(/Version\/[\d.]+/) || ua.match(/Chrome\/\d+/) || [''])[0], (ua.match(/OS [\d_]+(?= like)|Android [\d.]+/) || [''])[0].replace(/_/g, '.')].filter(Boolean).join(', ');
export const where = fromIcon ? 'You opened this from the icon on your home screen' : inside ? `You’re inside ${inside}` : other ? `You’re in ${other}` : `You’re in ${(android && which(ANDROID)) || right}`;

// An address that hands the page over to the right browser. Some apps ignore it, so there are always instructions as well.
export const wayOut = (page = 'locked') => {
  const at = `ravelibrary.github.io/?go=${encodeURIComponent(page)}`;
  return iphone ? `x-safari-https://${at}` : `intent://${at}#Intent;scheme=https;package=com.android.chrome;end`;
};

// Tells the phone this page plays music, not sound effects. Players from other sites can't say so for themselves.
export function musicPage() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older phones don't have it */ }
}
