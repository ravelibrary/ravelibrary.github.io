// Reading the date out of an upload's title. People write them every way there is, so the clearest kinds are looked for first.

// Months in English, then as the Spanish, Italians, French, Germans, Dutch and Portuguese write them.
const MONTH_WORDS = ['jan(?:uary|uari|uar|vier|eiro)?|gennaio|enero', 'feb(?:ruary|ruari|ruar|rero|braio)?|f[eé]vrier|fevereiro', 'mar(?:ch|zo)?|m[aä]rz|maerz|maart|março', 'apr(?:il(?:e)?)?|abril|avril', 'may(?:o)?|maggio|mai|mei|maio',
  'june?|juni(?:o)?|juin|giugno|junho', 'july?|juli(?:o)?|juillet|luglio|julho', 'aug(?:ust(?:us)?)?|agosto|ao[uû]t', 'sept?(?:ember|embre|iembre)?|setiembre|settembre|setembro', 'oct(?:ober|ubre|obre)?|oktober|okt|ottobre|outubro', 'nov(?:ember|embre|iembre|embro)?', 'dec(?:ember)?|d[eé]cembre|dezember|diciembre|dicembre|dezembro'];
export const MONTH_RE = `(${MONTH_WORDS.join('|')})`;
const THIS_YEAR = new Date().getFullYear();
const WORD_OF = MONTH_WORDS.map((w) => new RegExp(`^(?:${w})$`, 'i')), monthNo = (w) => WORD_OF.findIndex((r) => r.test(w)) + 1;
const pad = (n) => String(n).padStart(2, '0');

function yearFrom(y) {
  y = String(y).replace(/['’´`]/g, '');
  if (y.length === 4) { const n = +y; return n >= 1987 && n <= THIS_YEAR ? n : null; }
  const n = +y;
  if (n >= 87 && n <= 99) return 1900 + n;
  if (n >= 0 && n <= THIS_YEAR - 2000) return 2000 + n;
  return null;
}
const full = (y) => (String(y).length === 4 && +y >= 1980 && +y <= THIS_YEAR ? +y : yearFrom(y)); // the whole date is there, so an older year can be trusted
const lastDay = (y, mo) => new Date(Date.UTC(y, mo, 0)).getUTCDate();
export const real = (y, mo, d) => Boolean(y) && mo >= 1 && mo <= 12 && d >= 1 && d <= lastDay(y, mo);

// "88-98", "1995 - 2005", "1989 to 1995", "93/95": somebody's history mix, or a box of tapes, and not a night in the first of those
// years. They are rubbed out before looking for a year, leaving as much space as they took up.
const SPANS = /(?<![\d./-])'?((?:19|20)\d\d|[5-9]\d)(\s*(?:[-–—/+&]|to|till?|until|al?|and|y|bis|tot)\s*)'?((?:19|20)\d\d|\d\d)(?!\d|[-–./]\d)/gi;
const noSpans = (t) => t.replace(/#\s?\d{1,3}(?!\d)/g, (x) => ' '.repeat(x.length)).replace(SPANS, (x, a, sep, b) => {
  const y = a.length === 4 ? +a : 1900 + +a, z = b.length === 4 ? +b : +b > 12 ? 1900 + +b : 0; // "1998-05" is a month
  return z - y >= 2 && z - y <= 45 && (b.length === 4 || !/\s/.test(sep) || /to/i.test(sep)) ? ' '.repeat(x.length) : x;
});

const TH = '(?:\\s?(?:st|nd|rd|th)(?![a-z])|(?:er|e)(?![a-z])|º|ª)?';
const GAP = "(?:[./_-]|\\s?[,.]\\s?|\\s+(?:(?:of|del?|di)\\s+)?|(?<=(?:st|nd|rd|th))\\s*[-–]\\s*|)"; // between a day and its month: "16MAY", "14th - Dec", but not "Slinky 19 - April 2018"
const AFT = "(?:\\s+del?\\s+|[\\s./,-]*)", Y4 = "'?((?:19|20)\\d\\d)(?!\\d|…)", Y2 = "['’´`]?(\\d\\d)(?!\\d|:\\d\\d|…|(?:st|nd|rd|th)\\b|[./-]\\d)"; // but not "4th April, 01:00", nor "Dreamscape 7 November 26th"
// "Volume 3 October 1993" is the third one, not the third of October. "Canterbury.25th april 1996" is the 25th.
const COUNTS = '(?<!(?:vol|volume|part|parte|pt|cd|tape|disc|disk|side|seite|cara|lato|teil|deel|kant|partie|no|number|episode|ep|pack|chapter|round|room|hour|set|session|event|area|stage|track|top)[. ]?\\s?)';
const D = `(?<!\\d|\\d[:./])(?:(?=\\d{1,2}(?:st|nd|rd|th))|(?<!\\.)${COUNTS})(\\d{1,2})${TH}`, M = `(?<![a-z])${MONTH_RE}(?![a-z])`;
const TWO = `(?<!\\d|\\d[:./-])(\\d{1,2})(?:${TH}\\.?(?:[-–/]|\\s?[&+]\\s?|\\s(?:to|till|until|and|into|bis)\\s)|(?:st|nd|rd|th)\\s[-–/]\\s?)(\\d{1,2})${TH}`; // "27th/28th", "19 to 26", but not "Volume 1 - 12th May"
const re = (x) => new RegExp(x, 'i');
const RANGE4 = re(`${TWO}${GAP}${M}\\.?${AFT}${Y4}`), RANGE2 = re(`${TWO}${GAP}${M}\\.?${AFT}${Y2}`);
const DM4 = re(`${D}${GAP}${M}\\.?${AFT}${Y4}`), DM2 = re(`${D}${GAP}${M}\\.?${AFT}${Y2}`);
const MD4 = re(`${M}[\\s./,-]*(\\d{1,2})${TH}(?![\\d:])${AFT}${Y4}`);
const MD2 = re(`${M}[\\s./,-]*(\\d{1,2})(st|nd|rd|th)?(?![\\d:])[\\s.,/-]+['’´\`]?(\\d\\d)(?![\\d.:…]|(?:st|nd|rd|th)\\b)`);
const YMD = re(`(?<!\\d)((?:19|20)\\d\\d)[\\s./,-]+${M}[\\s./,-]*(\\d{1,2})${TH}(?!\\d|:\\d)`), YMD2 = re(`['’´\`]([89]\\d|[01]\\d)[\\s./,-]+${M}[\\s./,-]*(\\d{1,2})${TH}(?!\\d|:\\d)`), YDM = re(`(?<!\\d)((?:19|20)\\d\\d)[\\s./,-]+(\\d{1,2})${TH}${GAP}${M}`);
const MY4 = re(`${M}(?:\\s+del?\\s+|[\\s./,'’-]*)((?:19|20)\\d\\d)(?!\\d|…)`), MY2 = re(`${M}(?:\\.?\\s*['’´\`]|\\.?\\s+|[./-])(\\d\\d)(?!\\d|:\\d\\d|…|[./-]\\d|(?:st|nd|rd|th)\\b|[.,]?\\s+(?:19|20)\\d\\d)`);
const DAY_MONTH = re(`${D}${GAP}${M}`), MONTH_DAY = re(`${M}[\\s./,-]*(\\d{1,2})(?:st|nd|rd|th)(?![a-z])`);

// The two years a New Year's Eve falls between, and days that are the same every year.
const EASTER = (y) => { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114; return new Date(Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1)); };
const from = (day, n) => new Date(+day + n * 864e5).toISOString().slice(5, 10);
const FEASTS = [
  [/(?:nye|new year'?s? eve|new years eve)/, () => '12-31', 'NYE'], [/(?:nyd|new year'?s? day)/, () => '01-01'],
  [/boxing (?:day|night)/, () => '12-26'], [/(?:x-?mas|christmas) eve/, () => '12-24'], [/(?:x-?mas|christmas) day/, () => '12-25'],
  [/good friday/, (y) => from(EASTER(y), -2)], [/easter (?:sunday|sun)/, (y) => from(EASTER(y), 0)], [/easter (?:monday|mon)/, (y) => from(EASTER(y), 1)],
].map(([r, day, keep]) => [new RegExp(`(?<![a-z])${r.source}(?![a-z])[^\\d]{0,12}?(?:((?:19|20)\\d\\d)(?!\\d)|['’]?(\\d\\d)(?!\\d|:\\d\\d|(?:st|nd|rd|th)\\b|[.]\\d))`, 'i'), day, keep]);

// Numbers on their own: every run of them ("Part 2 26 05 2000", "17/18.8.91", "1996-12-14") is taken apart and the likeliest three in a
// row are the date. first says which way round this uploader writes them, where that is known: 'd', 'm' or 'y'. What comes back
// says whether they could have been read another way.
const RUN = /(?<!\d|\d:)\d{1,4}(?:(?:\s?[./,&+–-]\s?|\.\s?[/&+–-]\s?|\s)\d{1,4})+(?!\d)/g;
function readings(a, b, c, first) {
  const out = [], add = (how, y, mo, d) => { if (real(y, mo, d)) out.push({ how, y, mo, d }); };
  add('d', full(c), +b, +a); add('m', full(c), +a, +b); if (c.length === 2) add('y', yearFrom(pad(+a)), +b, +c);
  if (!out.length) return null;
  const x = out.find((o) => o.how === first) || out[0];
  return { ...x, others: out.filter((o) => o !== x && (o.y !== x.y || o.mo !== x.mo || o.d !== x.d)) };
}
const day = (y, mo, d) => `${y}-${pad(mo)}-${pad(d)}`;
const sooner = (a, b) => (((b.score >= 100) - (a.score >= 100) || (day(b.y, b.mo, b.d) < day(a.y, a.mo, a.d) ? 1 : -1)) > 0 ? b : a);
function numbers(t, first) {
  let all = null;
  for (const run of t.matchAll(RUN)) {
    let best = null; const offer = (score, x) => { x.score = score; best = !best ? x : x.span[0] >= best.span[1] ? sooner(best, x) : score >= best.score ? x : best; }; // of two that overlap, the last if they are as good as each other
    const k = []; let sep = '', i = run.index;
    for (const p of run[0].split(/(\d+)/)) { if (/^\d/.test(p)) k.push({ n: p, sep, s: i, e: i + p.length }); else sep = p; i += p.length; }
    if (/^:\d\d|^…/.test(t.slice(i))) k.pop(); // "... 20:30", or cut off
    for (let j = 0; j + 2 < k.length; j++) {
      const [a, b, c] = [k[j], k[j + 1], k[j + 2]], sign = b.sep.trim(), same = b.sep === c.sep, tight = sign && b.sep.length === 1 && c.sep.length === 1, span = [a.s, c.e];
      if (/[&+]/.test(b.sep + c.sep)) continue;
      if (a.n.length === 4 && b.n.length <= 2 && c.n.length <= 2) { // 1996-12-14, 1996.31.12
        const y = full(a.n), x = real(y, +b.n, +c.n) ? [+b.n, +c.n] : sign && real(y, +c.n, +b.n) ? [+c.n, +b.n] : y && tight && +b.n >= 1 && +b.n <= 12 && +c.n <= 31 && c.n.length === 2 ? [+b.n, 0] : null; // the 31st of April
        if (x && same && (tight || (!sign && b.n.length === 2 && c.n.length === 2))) offer(sign ? 130 : 40, // but "Chicago July 2 1985-3.1" is part 3.1
          { y, mo: x[0], d: x[1], span, how: 'i', others: x[1] && +b.n <= 12 && +c.n <= 12 && b.n !== c.n ? [{ how: 'j', y, mo: x[1], d: x[0] }] : [] });
      } else if (a.n.length <= 2 && b.n.length <= 2 && (c.n.length === 4 || c.n.length === 2)) { // 14.12.1996, 14/12-1996, 14 12 96
        if (c.n.length === 2 && !same && !(sign && sign === c.sep.trim())) continue;
        if (c.n.length === 4 && !same && !tight && !(sign && c.sep === ' ') && sign !== c.sep.trim()) continue;
        const d = k[j + 3]; // "31.12.12.95" has the month twice over
        if (a.n + b.n + c.n === '311212' && d?.n.length === 2 && yearFrom(d.n)) { offer(90, { y: yearFrom(d.n), mo: 12, d: 31, span: [a.s, d.e], others: [] }); break; }
        const x = readings(a.n, b.n, c.n, first), score = (c.n.length === 4 ? 100 : 50) + (same ? 10 : 0) + (sign ? 5 : 0);
        if (x) {
          const p = k[j - 1]; // "17/18.8.91": the night of the 17th
          if (p && x.how === 'd' && +p.n === x.d - 1 && p.n.length <= 2 && (/^\.?\s?[&+]\s?$|^\.?[-–/]$/.test(a.sep) || (a.sep === ' ' && !sign && p.n.length === a.n.length)) && !(a.sep === b.sep && sign)) offer(score, { ...x, d: x.d - 1, span: [p.s, c.e], others: [] });
          else offer(score, { ...x, span });
        } else { // "31.04.02": there is no such day, but the month is plain
          const y = full(c.n); if (y && +b.n >= 1 && +b.n <= 12 && +a.n <= 31 && +a.n > lastDay(y, +b.n)) offer(score - 30, { y, mo: +b.n, d: 0, span, others: [] });
        }
      }
    }
    // Two dates in one title are the night and, later on, the day it went out on the radio: "Perfecto On Tour 088 (2008.08.08) [Live @ Long Beach 2008.06.14]".
    all = best && all ? sooner(all, best) : all || best;
  }
  return all;
}

// "16TH MAY 19972" and "19973" are the second and the third tape of that night in 1997, but "19-09-20115" is 2015 with a digit too many.
// Where it could be either, the day of the week tells, and without a day the year stays open.
const MONTHS3 = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], thisYear = new Date().getUTCFullYear();
function fiveDigits(x, before) {
  const tape = x.slice(0, 4) + ' ', twice = [1, 2, 3].filter((i) => x[i] === x[i + 1]).map((i) => x.slice(0, i) + x.slice(i + 1)).filter((y) => y !== x.slice(0, 4) && +y > 1984 && +y <= thisYear);
  if (/\bvibealite 8th bday $/i.test(before)) return '2001 '; if (!twice.length) return tape;
  const m = /(?<!\d)(\d{1,2})(?:st|nd|rd|th)?[ .,/-]+(?:(\d{1,2})|([a-z]{3})[a-z]*)[ .,/-]+$/i.exec(before); if (!m) return x;
  const month = m[2] ? +m[2] : MONTHS3.indexOf(m[3].toLowerCase()) + 1, out = (y) => [0, 5, 6].includes(new Date(Date.UTC(+y, month - 1, +m[1])).getUTCDay());
  const could = [...new Set([x.slice(0, 4), ...twice])].filter(out); return could.length === 1 ? could[0] + ' ' : x;
}

// "10th aprill 1999", "FEBUARY 2019", "1st Novemeber 1997", "29th 0ctober 1993": a month with a letter wrong is that month where a day and a
// year stand on either side of it. With only a year after it, it has to be one of the long ones.
const LONG = ['january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december'], OTHER_WORDS = new Set(['fever', 'remember', 'match', 'mach', 'movember', 'rocktober']), seenWords = new Map();
function lettersOut(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]))); row = next; }
  return row[b.length];
}
function monthLike(word) {
  if (seenWords.has(word)) return seenWords.get(word);
  const w = word.replace(/^0/, 'o'); let found = null;
  if (word !== w || !WORD_OF.some((r) => r.test(w))) if (!OTHER_WORDS.has(w)) for (const m of LONG) { const n = lettersOut(w, m); if (n <= (w.length > 6 ? 2 : 1) && w[0] === m[0] || n === 1 && w.length > 4) { if (!found || n < found[1]) found = [m, n]; } }
  if (seenWords.size > 50000) seenWords.clear(); seenWords.set(word, found && found[0]); return found && found[0];
}
const MISSPELT = /(?<![\p{L}\d])0?\p{L}{3,11}(?=[ .,'’_-]{1,3}(?:(\d{1,2})(?:st|nd|rd|th)?[ ,._-]{1,3})?(?:(?:19[89]|20[0-2])\d|\d\d)(?!\d))/giu;
const spelt = (t) => t.replace(MISSPELT, (x, dayAfter, i, all) => {
  const w = x.toLowerCase(), m = w.length > 3 && monthLike(w); if (!m) return x;
  return (dayAfter && /^[ .,'’_-]{1,3}\d{1,2}(?:st|nd|rd|th)?[ ,._-]{1,3}(?:19[89]|20[0-2])\d/i.test(all.slice(i + x.length))) || /(?<!\d)\d{1,2} ?(?:st|nd|rd|th)?(?: of)?[ .,_-]{1,3}$/i.test(all.slice(0, i)) || (w.length > 5 && /^[ .,'’_-]{1,3}(?:19[89]|20[0-2])\d/.test(all.slice(i + x.length))) || /^(?:aprill|aprl|apil)$/.test(w) ? m.slice(0, 3) + ' '.repeat(x.length - 3) : x;
});

// "xx.06.1991", "1995-02-xx", "00-00-1999", "??.??.1995": whoever wrote it knew the month or the year, and no more. It is written out as "Jun 1991",
// in the same number of letters. The same for "18 04 '97", for "22/0/2001", and for "Loveparade 1998-2", which is the second tape and not February.
const NAMES = MONTH_WORDS.map((w) => w.slice(0, 3)), NOT = '(?:x{1,2}|\\?{1,2}|_{2}|0{2}|[0-3](?:x|\\?))', century = (y) => (y.length === 4 ? y : (+y > 86 ? '19' : '20') + y);
const DAY_XX = new RegExp(`(?<![a-z\\d?./-])${NOT}([ ./_-])(\\d{1,2}|${NOT})\\1((?:19|20)\\d\\d|(?<!0{2}.{1,4})\\d\\d)(?!\\d|\\1\\d)`, 'gi'), XX_DAY = new RegExp(`(?<![\\d./-])((?:19[89]|20[0-2])\\d)([ ./_-])(\\d{1,2}|${NOT})\\2${NOT}(?![a-z\\d?]|\\2\\d)`, 'gi');
const MO_XX = /(?<![a-z\d?./-])(\d\d)([./-])xx\2((?:19|20)\d\d)(?!\d)/gi, ROMANS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'], ROMAN = /(?<![\d./'’-])([0-2]?\d|3[01])(?:\.? ?[-/.] ?(?=[IVX])| (?=[IVX]{2}))(VI{0,3}|I[XV]|I{1,3}|XI{0,2})\.? ?[-/. ] ?((?:19[89]|20[0-2])\d)(?!\d)/g; // "10-XI-2001"
const roughly = (x, mo, y) => { const no = /^\d/.test(mo) ? +mo : 0; if (no > 12 || !(+y > 1979 && +y <= THIS_YEAR)) return x; return (no ? (x.length > 7 ? NAMES[no - 1] + ' ' : NAMES[no - 1]) + y : y).padStart(x.length); };
const half = (t) => t.replace(DAY_XX, (x, sep, mo, y) => roughly(x, mo, century(y))).replace(XX_DAY, (x, y, sep, mo) => roughly(x, mo, y)).replace(MO_XX, (x, mo, sep, y) => roughly(x, mo, y)).replace(ROMAN, (x, d, mo, y) => `${d}${NAMES[ROMANS.indexOf(mo)]}${y}`.padEnd(x.length)).replace(/(?<![\d./-])(\d{1,2}([ ./-])\d{1,2}\2)['’´`](\d\d)(?!\d|['’´`])/g, '$1$3 ')
  .replace(/(?<![\d./-])\d{1,2}([./-])0\1(?=(?:19|20)\d\d(?!\d))/g, (x) => ' '.repeat(x.length)).replace(/(?<=\blove ?parade (?:19|20)\d\d)-(?!0[678](?!\d))\d{1,2}(?![-./\d])/gi, (x) => ' '.repeat(x.length));

// A number in the name of a machine or of a person is no year, and neither is one that counts something: "2x CDJ2000", "RBE2000 set @ Facefest 2014",
// "Mix 16 by @mousse1987", "1991 @ EDC Vegas 2026", "L-Vis 1990", "Set @ O2 Academy", "the first 90 minutes", "98 bpm", "99%", "93,6".
const NAMED = [/\b(?:cdj|djm|mpc|pdx|xdj)[- ]?(?:19|20)\d\d\b/gi, /\b(?:rbe|matrix|skyraver|cleopard|prada|newby|sd|djrbe|muscle_d)20\d\d\b|\baka dj ?2001\b/gi, /(?<=^|[\s(])@[a-z._]{3,}(?:19[89]|20[0-2])\d\b/g, /\bl[- ]?vis 1990\b/gi, /^\W*1991(?= (?:@|b2b|live)\s)(?=.*\b20[0-2]\d\b)/gi, /\b[0o]2(?= (?:academy|arena|institute|ritz|forum|abc)\b)/gi,
  /(?<![\d'’´`‘./-])(?:8[789]|9\d)(?= ?(?:min(?:ute)?s?\b|mi…|bpm\b|%|°))/gi, /(?<=\s)(?:8[789]|9\d)(?=,\d(?!\d))/g, /(?<=\b(?:chapter|\w+cast|mix ?show|mag mix|amplify series|people mix) )(?:8[789]|9\d)\b/gi];
const notYears = (s) => { const t = s.replace(/(?<=\d[./ -]{1,2})2[oO](?=[0-2]\d(?!\d))/g, '20'); return (/\d/.test(t) ? NAMED.reduce((s, r) => s.replace(r, (x) => x.replace(/\d/g, '#')), t) : t); }; // "22.11.2o08"

export function parseDate(text, first = '') {
  // Derrick May is not a month, "Trance 21" is no day, and Back To 95 started in 2001.
  const t = spelt(half(notYears(text))).replace(/\b(derrick|brian|theresa|fiona|sophie|ricky|jason|imelda) may\b/gi, (x, a) => a + ' ###').replace(/\bmay\b(?= (?:the|contain|be)\b)/gi, '###').replace(/\bback ?(?:to|2) ?['’]?95\b/gi, (x) => x.replace('95', '##'))
    // "13 7 02 10th birthday": the tenth is no year. The 89 in "Wildcast 89" is the number of the show, and 1991 plays with Culture Shock.
    .replace(/(?<=(?<!\d)\d{1,2} \d{1,2} \d\d )\d{1,2}(?=(?:st|nd|rd|th)\b)/gi, (x) => '#'.repeat(x.length)).replace(/\bwildcast[ _]\d{2,3}/gi, (x) => x.replace(/\d/g, '#')).replace(/\bculture shock\b\W{1,4}(?:b2b |and )?1991\b/gi, (x) => x.replace('1991', '####'))
    .replace(/(?<=\d)\.\.(?=\d)/g, '. ') // "28.06..1996"
    .replace(/(?<!\d|\s[-–—]\s*)(?:19[89]\d|20[012]\d)[1-9](?=\s*$)/, (x, i, all) => fiveDigits(x, all.slice(0, i)));
  let m;
  const at = (m, rest) => ({ ...rest, span: [m.index, m.index + m[0].length] });

  const over = (m, a, b, mo, y) => (real(y, mo, b) && b > a && a > 0 ? at(m, { date: b === a + 1 ? day(y, mo, a) : `${y}-${pad(mo)}`, year: y }) : null); // the night of the first into the second. Longer than that is a week away, and only the month is certain
  const n = numbers(t, first), num = n && { date: n.d ? day(n.y, n.mo, n.d) : `${n.y}-${pad(n.mo)}`, year: n.y, span: n.span, how: n.how, others: n.others };
  if (n && n.score >= 50) return num;

  // With the month in words. The year in full first here too: "Dreamscape 7 November 26th 1993".
  if ((m = RANGE4.exec(t) || RANGE2.exec(t))) { const x = over(m, +m[1], +m[2], monthNo(m[3]), yearFrom(m[4])); if (x) return x; }
  if ((m = DM4.exec(t)) && real(full(m[3]), monthNo(m[2]), +m[1])) return at(m, { date: day(+m[3], monthNo(m[2]), +m[1]), year: +m[3] });
  if ((m = MD4.exec(t)) && real(full(m[3]), monthNo(m[1]), +m[2])) return at(m, { date: day(+m[3], monthNo(m[1]), +m[2]), year: +m[3] });
  if ((m = YMD.exec(t)) && real(full(m[1]), monthNo(m[2]), +m[3])) return at(m, { date: day(+m[1], monthNo(m[2]), +m[3]), year: +m[1] });
  if ((m = YDM.exec(t)) && real(full(m[1]), monthNo(m[3]), +m[2])) return at(m, { date: day(+m[1], monthNo(m[3]), +m[2]), year: +m[1] });
  if ((m = YMD2.exec(t)) && real(yearFrom(m[1]), monthNo(m[2]), +m[3])) return at(m, { date: day(yearFrom(m[1]), monthNo(m[2]), +m[3]), year: yearFrom(m[1]) }); // "'93 Jan.19"
  if ((m = DM2.exec(t)) && /^(?:19|20)$/.test(m[3]) && m.index + m[0].length === t.length) { const y = [...t.matchAll(/(?<!\d)((?:19|20)\d\d)(?!\d)/g)].map((x) => x[1]).filter((x) => x.startsWith(m[3])); if (new Set(y).size === 1 && real(+y[0], monthNo(m[2]), +m[1])) return at(m, { date: day(+y[0], monthNo(m[2]), +m[1]), year: +y[0] }); } // cut off: "... 2014 - 25-JUL-20"
  if (m && real(yearFrom(m[3]), monthNo(m[2]), +m[1])) return at(m, { date: day(yearFrom(m[3]), monthNo(m[2]), +m[1]), year: yearFrom(m[3]) });
  if ((m = MD2.exec(t)) && (m[3] || /[,.'’]/.test(m[0]) || +m[4] >= 87 || +m[4] <= 9) && real(yearFrom(m[4]), monthNo(m[1]), +m[2])) return at(m, { date: day(yearFrom(m[4]), monthNo(m[1]), +m[2]), year: yearFrom(m[4]) });

  if (num) return num;
  // 19961214, 14121996
  if ((m = /(?<!\d)((?:19[89]|20[0-2])\d)([01]\d)([0-3]\d)(?!\d)/.exec(t)) && real(yearFrom(m[1]), +m[2], +m[3])) return at(m, { date: day(m[1], +m[2], +m[3]), year: +m[1] });
  if ((m = /(?<![\d#])([0-3]\d)([01]\d)((?:19[89]|20[0-2])\d)(?!\d)/.exec(t)) && real(yearFrom(m[3]), +m[2], +m[1])) return at(m, { date: day(m[3], +m[2], +m[1]), year: +m[3] });

  // 051999 is May 1999, and 271104 the 27th of November 2004, as long as the title has no other year in it.
  const six = (re) => { const x = re.exec(t); return x && !/^\s*(?:k|kbps|hz)\b/i.test(t.slice(x.index + x[0].length)) ? x : null; }, only = (y) => [...t.matchAll(/(?<!\d)((?:19[89]|20[0-2])\d)(?!\d)/g)].every((x) => +x[1] === y);
  if ((m = six(/(?<![\d.\-/#:$£])(0[1-9]|1[0-2])((?:19[89]|20[0-2])\d)(?![\d:]|[./-]\d)/)) && yearFrom(m[2])) return at(m, { date: `${m[2]}-${m[1]}`, year: +m[2] });
  if ((m = six(/(?<![\d.\-/#:$£])(\d\d)(\d\d)(\d\d)(?![\d:]|[./-]\d)/))) { const x = readings(m[1], m[2], m[3], first); if (x && only(x.y)) return at(m, { date: day(x.y, x.mo, x.d), year: x.y, how: x.how, others: x.others.filter((o) => only(o.y)) }); }

  // NYE 1999, New Year's Eve 96/97, Boxing Day 95, Good Friday 1998
  for (const [r, on, keep] of FEASTS) if ((m = r.exec(t))) { const y = yearFrom(m[1] || m[2]); if (y) return keep ? at(m, { date: `${y}-${on(y)}`, year: y, keep }) : { date: `${y}-${on(y)}`, year: y, span: [m.index + m[0].length - (m[1] || m[2]).length, m.index + m[0].length] }; }

  // June 98, Dec 1996, Dec-1996, 12/1996, 1996-12. If the day is somewhere else in the title ("Sat 14th Dec, Uprising 1996"), it is put back with its year.
  if ((m = MY4.exec(t) || MY2.exec(t))) { const y = yearFrom(m[2]); if (y) return at(m, { date: `${y}-${pad(monthNo(m[1]))}`, year: y }); }
  const plain = noSpans(t), years = [...new Set([...plain.matchAll(/(?<![\d.\-/#])((?:19(?:8[7-9]|9\d))|20[0-2]\d)(?![\d]|[./]\d|…)/g)].map((x) => +x[1]))].filter((y) => y <= THIS_YEAR);
  if (years.length === 1) {
    const w = DAY_MONTH.exec(t) || MONTH_DAY.exec(t);
    if (w) { const [d, mo] = /^\d/.test(w[1]) ? [+w[1], monthNo(w[2])] : [+w[2], monthNo(w[1])]; const i = plain.indexOf(String(years[0]));
      if (real(years[0], mo, d) && !/^\d{1,2}(?:st|nd|rd|th)? *(?:of )?(?:may|mar|march)$/i.test(w[0].trim()) | /(?:st|nd|rd|th)/i.test(w[0])) return { date: day(years[0], mo, d), year: years[0], span: [w.index, w.index + w[0].length], also: [i, i + 4] }; }
  }
  if ((m = /(?<![\d./]|\d ?-)(0[1-9]|1[0-2])[./-]((?:19[89]|20[0-2])\d)(?!\d|…)/i.exec(t) || /(?<![\d./-])([1-9])\/((?:19[89]|20[0-2])\d)(?!\d|…)/.exec(t)) && yearFrom(m[2]) && !(years.length > 1 || (years.length && years[0] !== +m[2]))) return at(m, { date: `${m[2]}-${pad(+m[1])}`, year: +m[2] });
  if ((m = /(?<![\d./-])((?:19[89]|20[0-2])\d)[./-](0[1-9]|1[0-2])(?![\d/]|[.-]\d)/.exec(t)) && yearFrom(m[1])) return at(m, { date: `${m[1]}-${m[2]}`, year: +m[1] });
  // "Chicago 1988-1.1" is tape 1, part 1 of what somebody has from 1988.
  if ((m = /(?<![\d.\-/])(19[89]\d|20[0-2]\d)(?=-\d{1,2}\.\d(?!\d))/.exec(t))) return at(m, { date: null, year: +m[1] });
  // Winter 96
  if ((m = /\b(?:winter|summer|spring|autumn)\s+('?\d{2}|\d{4})(?!\d)/i.exec(t))) { const y = yearFrom(m[1]); if (y) return at(m, { date: null, year: y }); }
  // 1995
  if ((m = /(?<![\d.\-/]|\bback to )(19(?:8[7-9]|9\d)|20[0-2]\d)(?![\d./]\d|-(?:0?\d|1[0-2])(?!\d)|\d|\+|…|(?<=0)[´'’`]?s\b)/i.exec(plain))) { const y = yearFrom(m[1]); if (y) return at(m, { date: null, year: y }); }
  // "Fantazia -1992", "Echoes 5-1995", "Vol 3-1994-Side A", "Live @ Sunrise 1989.2": the only year there is, whatever it hangs on, as long as it isn't "1992/93", "1995-6" or "the 1990s".
  { const hangs = [...plain.matchAll(/(?<![\d:$£€#]|\b(?:back to|since|class of|anthems? (?:from|of)|spirit of|best of) ?)(19(?:8[7-9]|9\d)|20[0-2]\d)(?!\d|\+|…|['’´`]?s\b)(?: ?[-–/&] ?(\d{1,2})(?![\d-]))?/gi)].filter((x) => x[2] === undefined || (+x[2] !== (+x[1] + 1) % 10 ** x[2].length && +x[2] < 80));
    if (years.length <= 1 && new Set(hangs.map((x) => +x[1])).size === 1 && +hangs[0][1] <= THIS_YEAR) return at(hangs[0], { date: null, year: +hangs[0][1] }); }
  // "Cherry Moon, Frankfurt 1984", for the few that go back further than the raves do.
  if (!years.length && (m = /(?<![\d/]|\d[.-]|\b(?:since|est\.?|established|born(?: in)?|from|of|back to) )(198[0-6])(?![\d./]\d|-\d|\d|\+|…|['’´`]?s\b)/i.exec(plain)) && !/\b(?:film|movie|soundtrack|anniversary|years|remember|tribute|classics?)\b/i.test(plain)) return at(m, { date: null, year: +m[1] });
  // "Qlimax '15", "Awakenings'09", but not "back to '92", "'88-'92", "the '90s" and John '00' Fleming
  if ((m = /(?<!\b(?:back ?(?:to|2|in)|class of|spirit of|sound of|best of|tribute to|from|the|around|like|since) |(?<!summer |winter |spring |autumn |x-?mas |christmas )of |['’´`‘]\d\d ?[-–/&] ?)(?<=[\p{L}\d)!@\]] |\p{L}{2})['’´`‘](8[7-9]|9\d|[01]\d|2[0-6])(?!\d|[:.,]\d|\p{L}|['’´`"”]|s\b| ?[-–/&+] ?['’´`‘]?\d)/iu.exec(plain)) && !/\b(?:remember|tribute|classics? mix)\b/i.test(plain)) { const y = yearFrom(m[1]); if (y) return at(m, { date: null, year: y }); }
  // Energy 97, Peace Fest 92 (two-digit years only from the nineties, so edition numbers are left alone)
  if ((m = /(?<!\b(?:back to|the|project|studio|class of|volume|vol|part|side|cd|no|number|fm|channel|track|episode|area|route)\s+'?)(?<=[A-Za-z]{3}\s+'?)(8[89]|9\d)(?![\d.]|(?<=0)[´'’`]?s\b)\b/i.exec(plain))) return { date: null, year: 1900 + +m[1], span: null };
  return { date: null, year: null, span: null };
}

// 03/04/98 is the third of April to most of us and March the fourth to an American, and 05.09.24 can even be 2005. Nothing in one title
// tells them apart, so this looks at how the same uploader writes the dates that can only be read one way (25/12/98), at the day of the week
// (raves are on Fridays and Saturdays), at the nights already known, and at when it went up: nobody uploads a night before it has happened.
const KINDS = [[0.9, { d: 0.985, m: 0.012, y: 0.003 }], [0.045, { d: 0.02, m: 0.975, y: 0.005 }], [0.005, { d: 0.05, m: 0.01, y: 0.94 }], [0.05, { d: 0.5, m: 0.45, y: 0.05 }]];
const WEEK = [0.119, 0.044, 0.041, 0.048, 0.059, 0.238, 0.451]; // how often a night in the library falls on each day, Sunday first
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const weekday = (iso) => new Date(iso + 'T12:00Z').getUTCDay();
const later = (iso, n) => new Date(Date.parse(iso + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10);
const isoOf = (o) => day(o.y, o.mo, o.d);
// "-SAT-08-09-2014-TALiON": files shared by recording groups, each with its own habit. SAT is a satellite dish, and not a Saturday.
const scene = (t) => (/[-_ ](?:sat|cable|line|dvbs|fm|web|stream|dab|sbd)[-_ ]{1,3}\d/i.test(t) && /-/.test(t) ? (/[-_]([a-z][a-z0-9]{2,9})\W*(?:mp3)?$/i.exec(t)?.[1] || 'sat').toLowerCase() : '');
const AMERICA = /\b(?:san francisco|los angeles|hollywood|san diego|oakland|sacramento|las vegas|new york|nyc|brooklyn|manhattan|chicago|detroit|miami|orlando|tampa|atlanta|philadelphia|philly|boston|baltimore|washington,? d\.?c|seattle|portland|denver|dallas|houston|austin|minneapolis|milwaukee|cleveland|pittsburgh|st\.? louis|phoenix|usa|u\.s\.a)\b|, (?:CA|NY|TX|FL|IL|MI|GA|PA|WA|CO|MA|NJ|OH|NC|MO|AZ|NV|OR|MN|WI|MD|VA|TN|LA|UT)\b/i;
// "Easter Showcase", "Valentine's Ball", "Xmas Party".
const SEASONS = [[/\beaster\b/i, [3, 4]], [/valentine/i, [2]], [/\bx-?mas\b|christmas/i, [12]], [/hallowe?'?en/i, [10, 11]], [/\bsummer/i, [6, 7, 8]], [/bonfire/i, [11]], [/boxing day/i, [12]], [/new year/i, [12, 1]], [/epiphany|befana/i, [1]], [/rosenmontag|\bcarnevale\b|karneval|fasching/i, [2, 3]], [/carnival/i, [2, 3, 8]]];
function habit(n, usa) {
  const w = KINDS.map(([share, says], i) => Math.log(usa ? [0.45, 0.45, 0.01, 0.09][i] : share) + ['d', 'm', 'y'].reduce((x, k) => x + (n[k] || 0) * Math.log(says[k]), 0)), top = Math.max(...w), e = w.map((x) => Math.exp(x - top)), all = e.reduce((a, b) => a + b);
  return (k) => (k === 'i' ? 0.985 : k === 'j' ? 0.015 : KINDS.reduce((x, [, says], i) => x + (e[i] / all) * says[k], 0)); // 'i' is 1996-12-04, which hardly anybody writes the other way round
}
export function settle(sets) {
  const seen = new Map(), known = new Map(), note = (k, how) => { const x = seen.get(k) || seen.set(k, { d: 0, m: 0, y: 0 }).get(k); x[how]++; };
  const own = (s) => (s.uploader ? s.platform + '|' + s.uploader + (scene(s.title) ? '|' + scene(s.title) : '') : '');
  for (const s of sets) {
    if (s.date?.length !== 10) continue;
    if (!s.dateSaid && 'dmy'.includes(s.dateHow || '-') && !(s.dateOther || []).some((o) => o.how !== 'y')) { if (own(s)) note(own(s), s.dateHow); if (scene(s.title)) note('scene|' + scene(s.title), s.dateHow); }
    if (!s.dateOther?.length) for (const e of s.events) if (e !== 'other') { const k = e + '|' + s.date; known.set(k, (known.get(k) || 0) + 1); }
  }
  const out = { turned: 0, mended: 0, sold: 0, undated: 0 };
  for (const s of sets) {
    if (s.date?.length !== 10 || !s.dateOther?.length || s.dateSaid) continue;
    const g = scene(s.title), tally = seen.get(own(s)), group = g && g !== 'sat' && seen.get('scene|' + g), says = s.dateHabit ? habit(s.dateHabit) : habit(group && group.d + group.m > (tally ? tally.d + tally.m : 0) ? group : tally || {}, AMERICA.test(s.title)), season = SEASONS.find(([r]) => r.test(s.title))?.[1];
    const told = /(?<![a-z])(sun|mon|tue|wed|thu|fri|sat)(?:s|r|rs|nes|ur)?(?:day)?(?:\s+(?:the\s+)?|,\s*|\.\s*|\s*[(\[])$/i.exec(s.title.slice(0, s.dateAt || 0))?.[1].toLowerCase();
    const all = [{ how: s.dateHow, iso: s.date }, ...s.dateOther.map((o) => ({ how: o.how, iso: isoOf(o) }))].map((o) => {
      let p = says(o.how) * WEEK[weekday(o.iso)];
      if (season) p *= season.includes(+o.iso.slice(5, 7)) ? 8 : 1;
      if (told && !g) p *= DAYS[weekday(o.iso)] === told ? 8 : 0.25;
      if (s.events.some((e) => e !== 'other' && known.has(e + '|' + o.iso))) p *= 12;
      if (/may-?day/i.test(s.title) && /-(?:04-30|05-01)$/.test(o.iso)) p *= 80; // the German one is always the night before May Day
      if (s.up && o.iso > later(s.up, 2)) p *= 0.0005;
      return { ...o, p };
    });
    s.dateAll = all.map(({ how, iso }) => ({ how, iso }));
    const sum = all.reduce((n, o) => n + o.p, 0), best = all.reduce((a, b) => (b.p > a.p ? b : a)); s.dateSure = best.p / sum;
    if (best.iso !== s.date && s.dateSure >= 0.7) { s.date = best.iso; s.year = +best.iso.slice(0, 4); out.turned++; } // if it could go either way, it stays as it reads here
  }
  // Once more, now most of them are settled. When half of what we have from one night says the 2nd of August and the other half the 8th of
  // February, it was one night, and one half has it the wrong way round. What tells which: dates written out in words, how many people say
  // so, the day of the week, and the time of year the night is always held (Nature One in August). Where both days are written out in words
  // by somebody there were two nights, and where a club was open every week the DJ has to be the same as well.
  {
    const plain = (s) => !s.dateOther?.length || s.dateSaid, who = (s) => s.platform + '|' + (s.uploader || ''), turn = (iso) => `${iso.slice(0, 5)}${iso.slice(8)}-${iso.slice(5, 7)}`, put = (map, k, v) => (map.get(k) || map.set(k, new Set()).get(k)).add(v);
    const ofYear = (iso) => Math.round((Date.parse(iso) - Date.parse(iso.slice(0, 4))) / 864e5), told = new Map(), open = new Map(), year = new Map(), week = new Map(), plays = new Map(), pairs = new Map();
    for (const s of sets) if (s.date?.length === 10) for (const e of s.events) if (e !== 'other') {
      for (const d of s.djs || []) put(plays, e + '|' + d, s.date);
      if (plain(s)) { put(told, e + '|' + s.date, who(s)); put(open, e, s.date); (year.get(e) || year.set(e, []).get(e)).push(ofYear(s.date)); const w = week.get(e) || week.set(e, Array(7).fill(0)).get(e); w[weekday(s.date)]++; continue; }
      const other = turn(s.date); if (s.dateAll?.some((o) => o.iso === other)) { const k = e + '|' + [s.date, other].sort().join('|'); (pairs.get(k) || pairs.set(k, { e, sets: [] }).get(k)).sets.push(s); }
    }
    const usual = (e, iso) => { const all = year.get(e), at = ofYear(iso); if (!all) return 1; let n = 0; for (const d of all) { const off = Math.abs(d - at); if (Math.min(off, 365 - off) <= 15) n++; } return (12 * (n + 1)) / (all.length + 12); }; // only days past the 12th can't be misread, so a night held in the first week of August is mostly known by those at the end of July
    const night = (e, iso) => { const w = week.get(e), d = weekday(iso); return w ? (w[d] + 8 * WEEK[d]) / (w.reduce((a, b) => a + b, 0) + 8) : WEEK[d]; }; // Tonic in Toronto was on Wednesdays
    const around = (e, iso, not) => { const at = Date.parse(iso); let n = 0; for (const d of open.get(e) || []) if (d !== iso && d !== not && Math.abs(Date.parse(d) - at) < 21 * 864e5) n++; return n; };
    const habitOf = (s) => { if (s.dateHabit) return habit(s.dateHabit); const g = scene(s.title), tally = seen.get(own(s)), group = g && g !== 'sat' && seen.get('scene|' + g); return habit(group && group.d + group.m > (tally ? tally.d + tally.m : 0) ? group : tally || {}, AMERICA.test(s.title)); };
    // The same people, or the same name for the party, on the other day too. A resident who is there every week says nothing.
    const party = (s) => { const k = (s.edition || '').toLowerCase().replace(/[^a-z]+/g, ''); return k.length >= 6 && !/birthday|newyear|anniversary|special$/.test(k) ? '#' + k : ''; };
    const cast = new Map(); for (const s of sets) if (s.date?.length === 10) for (const e of s.events) for (const d of [...(s.djs || []), party(s)]) if (d) put(cast, e + '|' + s.date, d);
    const guest = (e, s, day) => { const there = cast.get(e + '|' + day); return Boolean(there) && ((s.djs || []).some((d) => there.has(d) && (plays.get(e + '|' + d)?.size || 0) <= Math.max(6, (open.get(e)?.size || 1) / 4)) || (party(s) && there.has(party(s)))); };
    const moves = new Map();
    for (const { e, sets: mine } of pairs.values()) {
      const days = [mine[0].date, turn(mine[0].date)], sure = days.map((d) => told.get(e + '|' + d)?.size || 0); if (sure[0] && sure[1]) continue;
      const people = days.map((d) => new Set(mine.filter((s) => s.date === d && s.uploader).map(who))); if ([...people[0]].some((x) => people[1].has(x)) && Math.abs(Math.log(usual(e, days[0]) / usual(e, days[1]))) < 2 && Math.abs(Math.log(night(e, days[0]) / night(e, days[1]))) < 1.4) continue; // one man has tapes of both nights, 2-3-96 and 3-2-96
      const L = days.map((d, i) => Math.log(night(e, d)) + Math.log(usual(e, d)) + 2.5 * Math.min(4, sure[i])), by = [new Map(), new Map()];
      for (const s of mine) {
        const i = days.indexOf(s.date), says = habitOf(s), how = (iso) => says(s.dateAll.find((o) => o.iso === iso).how), name = [...s.title.matchAll(/\b(sun|mon|tue|wed|thu|fri|sat)(?:s|r|rs|nes|ur)?day\b/gi)].map((m) => m[1].toLowerCase());
        let v = Math.min(2, Math.max(0.3, Math.log(how(s.date) / how(days[1 - i])))); by[i].set(who(s), Math.max(by[i].get(who(s)) || 0, v));
        if (new Set(name).size === 1) for (const k of [0, 1]) if (DAYS[weekday(days[k])] === name[0]) by[k].set('day', 1.5);
        const season = SEASONS.find(([r]) => r.test(s.title))?.[1]; if (season) for (const k of [0, 1]) if (season.includes(+days[k].slice(5, 7)) && !season.includes(+days[1 - k].slice(5, 7))) by[k].set('season', 3);
      }
      for (const i of [0, 1]) [...by[i].values()].sort((a, b) => b - a).forEach((v, k) => { L[i] += v / (k + 1); }); // people copy from each other, so the tenth to say so adds little
      const w = L[0] > L[1] ? 0 : 1, to = days[w], from = days[1 - w], alike = (s) => guest(e, s, to), one = mine.some((s) => s.date === from && alike(s)), both = [...people[0]].some((x) => people[1].has(x) && !x.startsWith('archive')); // somebody with his own tapes of both days
      if (Math.abs(L[0] - L[1]) < (both ? (one ? 4.5 : 5.5) : one ? 2.2 : sure[w] ? 3.4 : mine.some((s) => s.date === to) ? 4 : 3.6)) continue;
      const quiet = around(e, from, to) <= 1, his = new Set(mine.filter((s) => s.date === from && alike(s)).map(who)); // all his tapes of that day are of one night
      for (const s of mine) if (s.date === from && (quiet || his.has(who(s)))) moves.set(s, [...(moves.get(s) || []), { e, to }]);
    }
    for (const [s, list] of moves) for (const { to } of list) {
      const season = SEASONS.find(([r]) => r.test(s.title))?.[1]; if ((s.up && (to > later(s.up, 2) || s.date > later(s.up, 2))) || (season?.includes(+s.date.slice(5, 7)) && !season.includes(+to.slice(5, 7)))) continue;
      s.date = to; s.year = +to.slice(0, 4); s.dateSure = 0.8; out.again = (out.again || 0) + 1; break;
    }
    for (const s of sets) delete s.dateAll;
  }
  // Up on the site before the night it names. Either the date was typed or cut short wrongly, or it is a mix made to sell the tickets.
  for (const s of sets) {
    if (!s.up || !(s.date || s.year) || s.dateSaid) continue;
    const upYear = +s.up.slice(0, 4), fits = (iso) => iso <= later(s.up, 2), title = s.title;
    if (s.date?.length === 10) {
      if (fits(s.date)) continue;
      const back = (n) => { const x = s.date.slice(5) === '02-29' ? '' : `${+s.date.slice(0, 4) - n}${s.date.slice(4)}`; return x && fits(x) ? x : ''; }, same = upYear + s.date.slice(4);
      const told = /\b(sun|mon|tues|wednes|thurs|fri|satur)day\b/i.exec(title)?.[1].slice(0, 3).toLowerCase(), last = back(1);
      let to = '';
      if (/\b(?:nye(?![a-z])|new year'?s? eve\b)/i.test(title) && s.date.endsWith('12-31') && later(s.up, 45) < s.date) to = last; // New Year's Eve 2014 can be the one that ends in 2014
      else if (last && told && DAYS[weekday(last)] === told && DAYS[weekday(s.date)] !== told) to = last;
      else if (/\b(?:19|20)\W*$/.test(title) && fits(same) && later(same, 14) >= s.up) to = same; // "... (Ziggo Dome) - 20.10.20": the rest of 2012 didn't fit
      if (to) { s.date = to; s.year = +to.slice(0, 4); out.mended++; continue; }
      const soon = later(s.up, 130) >= s.date, sells = /\b(?:promo\w*|warm(?:ing)?[ -]?up|teaser|taster|preview|competition|exclusive|special|upcoming|road to|countdown|mix)\b/i.test(title);
      if (soon && (sells || !/\blive\b|recorded/i.test(title))) { s.notYet = true; out.sold++; } else { s.year = soon && +s.date.slice(0, 4) <= upYear ? +s.date.slice(0, 4) : null; s.date = null; out.undated++; }
    } else if (s.date) {
      const m = MY2.exec(title), d = m && !/['’´`]/.test(m[0]) ? +m[2] : 0, mo = +s.date.slice(5), on = d && real(upYear, mo, d) ? day(upYear, mo, d) : '';
      if (on && fits(on) && s.date > s.up.slice(0, 7) && later(on, 200) >= s.up) { s.date = on; s.year = upYear; out.mended++; } // "Ampère, jan 23", up on the 26th: a day, and not a year
      else if (s.date > later(s.up, 31).slice(0, 7)) { s.year = s.year <= upYear ? s.year : null; s.date = null; out.undated++; }
    } else if (s.year > upYear) { s.year = null; out.undated++; }
  }
  return out;
}
