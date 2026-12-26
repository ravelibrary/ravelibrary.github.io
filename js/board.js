// Links, requests and corrections are pinned to a public noticeboard that the set finder reads every few hours.
// There is no account, and nothing goes with a note except what was typed. ntfy.sh is a free message board.

const BOARD = 'https://ntfy.sh/ravelibrary-noticeboard-q8f3';
const tidy = (v, k) => (k === 'tunes' ? String(v || '').replace(/[^\S\n]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim().slice(0, 3000) : String(v || '').replace(/\s+/g, ' ').trim().slice(0, 300));

export async function pin(kind, fields) {
  const note = { v: 1, kind };
  for (const [k, v] of Object.entries(fields)) if (tidy(v, k)) note[k] = tidy(v, k);
  const res = await fetch(BOARD, { method: 'POST', body: JSON.stringify(note), referrerPolicy: 'no-referrer', credentials: 'omit' });
  if (!res.ok) throw new Error('noticeboard ' + res.status);
}
