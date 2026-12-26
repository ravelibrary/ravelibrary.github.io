// Which piece of a recording an upload is: "Tape 2 Side B", "parte 3", "2e uur", "... 6 Aug 1995 (4)". Two uploads that say
// they are different pieces are never copies of each other, however alike the rest of the title is.

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, first: 1, second: 2, third: 3, fourth: 4 };
const num = (x) => WORDS[x.toLowerCase()] || +x || 0;
const N = '(\\d{1,2}|one|two|three|four|five|six|i{1,3}|iv|vi?)(?![a-z\\d]|[-./]\\d{1,2}[-./]\\d)'; // not "set 14-11-19"
const SIDE = [/(?<![a-z])(?:side|face|cara|lato|kant|seite|faccia|strona)[\s.:_-]*([a-h]|\d{1,2}|one|two)(?![a-z\d])/i, /(?<![a-z])tape[\s.:_-]*([a-d])(?![a-z\d])/i, /(?<![a-z\d'’])([a-d])[\s'’-]?(?:side|kant|seite|face|lato)(?![a-z])/i, /\sS([AB])\s*$/]; // "Dreamscape 22 SB"
const NUMBERED = [/(?<![a-z])(?:tape|cassette|k7|cd|disc|disk|part|parte|partie|pt)[\s.:#_-]*\d{1,2}[\s_-]?([ab])(?![a-z\d])/i, /(?<![a-z])rec[\s.]*\d[\s.,]*([ab])(?![a-z\d])/i]; // "Tape 1A"
const LETTER = [/\s[-–]\s([ab])\s[-–]\s/i, /[([]\s*([a-d])\s*[)\]]/i, /[\d)\]][\s_)\].,-]*[\s_-]([a-d])(?:\.mp3)?\s*$/i, /\s[-–]\s([a-d])(?:\.mp3)?\s*$/i];
const PART = [new RegExp(`(?<![a-z])(?:part|parte|partie|pt|prt|deel|teil|bloco|segment|set|hour|hora|uur|stunde|heure|section|czesc|część)[\\s.:#_-]*${N}`, 'i'), /(?<![a-z\d])p\.? ?(\d)(?![a-z\d]|[-./]\d)/i,
  /(?<![\d./-])(\d|first|second|third|fourth)\s*(?:st|nd|rd|th|e|er|ste|de|ª|º|°)?\s*(?<=[a-zª-º°]\s*)(?:h|hour|hora|uur|stunde|heure|hr|set|part|parte|half|session)(?![a-z])/i,
  /(?<![\d./-])(\d)\s*(?:of|van|von|di|de)\s*\d(?![\d./-])/i, /[([]\s*(\d)\s*\/\s*\d\s*[)\]]/, /\s(\d)\/\d\s*$/, /\)\s-\s0?([1-9])\s*$/];
const TAPE = /(?<![a-z])(?:tape|cassette|k7|cd|disc|disk|reel|rec)[\s.:#_-]*(\d{1,2})(?!\d)/i;
const VOL = /(?<![a-z])(?:vol|volume)[\s.:#_-]*(\d{1,3})(?!\d)/i;

const CLOCK = /(?<![\d.:])([01]?\d|2[0-3])[.:]([0-5]\d)[.:]00(?![\d.:])/; // "House Top 1000 23-04-07 20.00.00" goes out hour by hour

const read = (t) => {
  const first = (list) => { for (const re of list) { const m = re.exec(t); if (m) return m[1]; } return ''; };
  let side = first(SIDE) || first(NUMBERED) || first(LETTER); const said = /\d|one|two/i.test(side) ? num(side) : 0; if (said) side = String.fromCharCode(64 + said); // side 2 is side B
  const both = /[([]?\b(?:a ?[&+/] ?b|sides? a (?:and|&) b)\b[)\]]?/i.test(t);
  const part = num(first(PART)) || num(/[([]\s*#?(\d{1,2})\s*[)\]]/.exec(t)?.[1] || '');
  return { side: both ? 'AB' : side.toUpperCase(), said, part, tape: num(TAPE.exec(t)?.[1] || ''), vol: num(VOL.exec(t)?.[1] || ''), no: num(/#\s?(\d{1,4})(?!\d)/.exec(t)?.[1] || ''), at: CLOCK.exec(t)?.[0] || '' };
};
const KINDS = ['side', 'part', 'tape', 'vol', 'no', 'at'];
// Internet Archive titles are "file @ item", and the file's own name is the one that says which piece it is.
export const pieceOf = (title, platform = '') => {
  const t = title.replace(/_/g, ' '), at = platform === 'archive' ? t.indexOf(' @ ') : -1, own = at > 0 ? read(t.slice(0, at)) : null;
  return own && KINDS.some((k) => own[k]) ? own : read(t);
};
// Side B is as good as part 2, if that is all there is to go by.
const nth = (p) => (p.part && !p.side ? p.part : p.side.length === 1 && !p.part ? p.side.charCodeAt(0) - 64 : 0);
// false: they say they are different. 'yes': they say the same. 'maybe': only one of them says.
export function samePiece(p, q) {
  let sure = 'yes';
  for (const k of KINDS) if (p[k] && q[k]) { if (p[k] !== q[k]) return false; } else if (p[k] || q[k]) sure = 'maybe';
  return nth(p) && nth(q) && nth(p) !== nth(q) ? false : sure;
}
export const pieceName = (p) => [p.tape ? `Tape ${p.tape}` : '', p.part ? `Part ${p.part}` : '', p.side ? (p.side === 'AB' ? 'Sides A and B' : `Side ${p.said || p.side}`) : ''].filter(Boolean).join(', ');

const guests = (t) => /(?<![a-z])ft\b\W*(.+)$/i.exec(t)?.[1] || '';
const squash = (t) => t.toLowerCase().replace(/\.mp3$/, '').replace(/[^\p{L}\p{N}]+/gu, '');
export const apart = (a, b) => (a.duration && b.duration ? Math.abs(a.duration - b.duration) : -1); // in seconds, or -1 if nobody said
// Whether two uploads with the same night, date and names are the same recording. "a" and "b" carry title, platform, uploader, duration.
export function copies(a, b) {
  const same = samePiece(a.piece ||= pieceOf(a.title, a.platform), b.piece ||= pieceOf(b.title, b.platform)); if (!same) return false;
  const gap = apart(a, b), own = a.platform === b.platform && a.uploader === b.uploader;
  if (own) {
    // Nobody puts the same tape up twice, unless it is the very same file. Sometimes a number is all that tells two apart ("01-",
    // "4. Chris Liebing"), and next to somebody's "Part 2" the one without a number is part 1.
    if (gap > 15) return false;
    if (gap > 1) { const x = squash(a.title), y = squash(b.title); if (x !== y && x.replace(/\d/g, '') === y.replace(/\d/g, '')) return false; }
    if (gap > 1 && guests(a.title) !== guests(b.title)) return false; // "... ft.Pal Joey, Timmy Regisford", "... ft.Satoshi Tomiie"
    if (same === 'maybe') { const p = KINDS.every((k) => !a.piece[k]) ? b.piece : a.piece; if (nth(p) > 1 || p.tape > 1) return false; }
  }
  if (same === 'maybe') return gap < 0 ? [a.platform, b.platform].includes('web') : gap <= Math.max(90, a.duration * 0.025);
  return gap < Math.max(240, a.duration * 0.08); // a gap of -1 is a length nobody gave
}
