// The groups that shared radio and club recordings put the day in the file name, each in its own order: "Timewarp_Nord_2003-Carl_Cox_Live-
// MD-10-02-2003-MiM" is the second of October, because MiM, like nearly all of them, wrote the month first. The days past the 12th give each
// group's habit away, and with that the rest can be read too.

import { parseDate } from './dates.mjs';

const WHOLE = /[-_ (]\(?(\d\d)-(\d\d)-((?:19|20)?\d\d)\)?(?:[-_ ]side[-_ ]?[ab12])?[-_ ]([a-z0-9]{2,14})(?:[-_ ](?:int|rerip|proper|repack))*$/i; // ...-10-02-2003-MiM
const APART = /-\(?(\d\d)-(\d\d)\)?-(?:[^-]+-)*?((?:19|20)\d\d)-([a-z0-9]{2,14})(?:[-_](?:int|rerip|proper|repack))*$/i; // ...-29-10-8TAPE-1994-PiCKLE
const pad = (n) => String(n).padStart(2, '0');

function read(key) {
  const parts = key.split('/'), file = parts.pop().replace(/\.[a-z0-9]{2,5}$/i, '').replace(/ /g, '_'), folder = parts.length > 1 ? parts.pop().replace(/ /g, '_') : '';
  for (const [r, n, kind] of [[WHOLE, folder, 'w'], [WHOLE, file, 'w'], [APART, folder, 'a']]) {
    const m = r.exec(n); if (!m) continue;
    const a = +m[1], b = +m[2]; if (!a || !b || a > 31 || b > 31 || (a > 12 && b > 12) || !/[a-z]/i.test(m[4])) continue;
    return { a, b, y: m[3].length === 4 ? m[3] : (m[3] > '85' ? '19' : '20') + m[3], short: m[3].length === 2, said: `${m[1]}-${m[2]}-${m[3]}`, group: kind + m[4].toLowerCase() };
  }
  return null;
}

export function sceneDays(keys) {
  const habit = new Map(), all = { w: [0, 0], a: [0, 0] };
  for (const key of keys) {
    const x = read(key); if (!x || (x.a <= 12 && x.b <= 12)) continue;
    const h = habit.get(x.group) || habit.set(x.group, [0, 0]).get(x.group), i = x.a > 12 ? 0 : 1; h[i]++; all[x.group[0]][i]++;
  }
  // The title with the day as the group meant it, or null when it names another one of its own. Where the day could still be read either
  // way it comes with the other reading and the group's habit, for settle() in dates.mjs to weigh against what else is known of the night.
  return (key, title) => {
    const x = read(key); if (!x) return null;
    const { a, b, y, said } = x, dm = { iso: `${y}-${pad(b)}-${pad(a)}`, how: 'd', y: +y, mo: b, d: a }, md = { iso: `${y}-${pad(a)}-${pad(b)}`, how: 'm', y: +y, mo: a, d: b };
    let is = a > 12 || a === b ? dm : md, not = null, habits = null;
    if (a <= 12 && b <= 12 && a !== b) {
      let [d, m] = habit.get(x.group) || [0, 0]; if (d + m < 3) { if (x.short) return null; const [D, M] = all[x.group[0]], n = D + M || 1; d += (3 * D) / n; m += (3 * M) / n; }
      if (d > m * 8) { is = dm; not = md; } else if (m > d * 8) { is = md; not = dm; } else return null;
      habits = { d, m, y: 0 };
    }
    const day = is.iso, real = new Date(day + 'T12:00Z'); if (Number.isNaN(+real) || real.toISOString().slice(0, 10) !== day) return null; // the 31st of June
    const ok = (t) => ({ title: t, date: day, year: +y, ...(not ? { dateHow: is.how, dateOther: [{ how: not.how, y: +y, mo: not.mo, d: not.d }], dateHabit: habits } : {}) });
    if (title.includes(day) || title.includes(said)) return ok(title);
    if (not && title.includes(not.iso)) return ok(title.replace(not.iso, day));
    const has = parseDate(title); if (has.date?.length === 10 || (has.year && has.year !== +y)) return null;
    return ok(title.replace(new RegExp(`\\s+"?0?(?:${is.d}|${is.mo})"?\\s+${y}$`), ' ' + day)); // 'AniMe @ Defqon.1 "23" 2018'
  };
}
