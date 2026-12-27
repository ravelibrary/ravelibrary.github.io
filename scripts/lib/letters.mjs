// Titles come from everywhere, and some arrive with their accents broken or dressed up in fancy lettering.

const CP1252 = new Map([...'€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ'].map((c, i) => [c, 0x80 + i]));
const BROKEN = /Ã[\u0080-\u00BF€-™ŒœŠšŽžŸƒ‚„…†‡ˆ‰‹›]|Â[\u00A0-\u00BF]|â€|Å[\u0080-\u00BF‘’“”]/;
const LOST = { V: 'Väth', Z: 'Zürich', W: 'Würzburg', Cocoric: 'Cocoricò', Ph: 'Phüric', Caf: 'Café', Hern: 'Hernán', Catt: 'Cattáneo', Montr: 'Montréal', Si: 'Siófok', Mikl: 'Miklós', R: 'Rózsa', N: 'Nürnberg', M: 'München', K: 'Köln', D: 'Düsseldorf', Ti: 'Tiësto' };
const ENTITY = { amp: '&', quot: '"', '#39': "'", apos: "'", lt: '<', gt: '>', nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘' };

// "Sven VÃ¤th" and "Z�rich": what the uploader typed, before something on the way broke it.
export function mend(t) {
  t = t.normalize('NFC');
  if (BROKEN.test(t)) {
    const bytes = [...t].map((c) => CP1252.get(c) ?? (c.codePointAt(0) < 256 ? c.codePointAt(0) : -1));
    if (!bytes.includes(-1)) { const fixed = Buffer.from(bytes).toString('utf8'); if (!fixed.includes('\uFFFD')) t = fixed.normalize('NFC'); }
    else t = t.replace(/(?:[ÃÂÅ][\u0080-\u00BF€-™ŒœŠšŽžŸƒ‚„…†‡ˆ‰‹›])+/g, (x) => { const f = Buffer.from([...x].map((c) => CP1252.get(c) ?? c.codePointAt(0))).toString('utf8'); return f.includes('\uFFFD') ? x : f; });
  }
  if (t.includes('\uFFFD')) t = t.replace(/(\p{L}+)\uFFFD(\p{L}+)?/gu, (x, a, b = '') => (LOST[a] && LOST[a].length === x.length && LOST[a].endsWith(b) ? LOST[a] : x));
  t = t.replace(/\b2oo(\d)\b/g, '200$1'); // "Love Parade 2oo1"
  return t.replace(/&(amp|quot|#39|apos|lt|gt|nbsp|ndash|mdash|rsquo|lsquo);/g, (x, k) => ENTITY[k]);
}

const SMALL = Object.fromEntries([...'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢ'].map((c, i) => [c, 'ABCDEFGHIJKLMNOPRSTUVWYZ'[i]]));
// "𝗗𝗝 𝗣𝗘𝗣𝗢", "ⓢⓐⓒⓡⓔ" and "ᴅᴊ" are ordinary letters to anybody reading them. Flags are only decoration.
export const letters = (t) => t.replace(/[\u{1D400}-\u{1D7FF}\uFF01-\uFF5E\u24B6-\u24E9\u{1F130}-\u{1F149}]/gu, (c) => c.normalize('NFKC')).replace(/[\u{1F150}-\u{1F169}]/gu, (c) => String.fromCharCode(65 + c.codePointAt(0) - 0x1f150)).replace(/[\u{1F170}-\u{1F189}]/gu, (c) => String.fromCharCode(65 + c.codePointAt(0) - 0x1f170))
  .replace(/[ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢ]{2,}/gu, (w) => [...w].map((c) => SMALL[c]).join('')).replace(/[\u{1F1E6}-\u{1F1FF}]+/gu, ' ').normalize('NFC');
