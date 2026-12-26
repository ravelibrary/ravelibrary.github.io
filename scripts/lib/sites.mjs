// Hobby sites that share digitised rave tapes for free. The app lists what they hold and opens their own pages to
// play it, so the visit, the credit and the say over it stay with them. A few requests a week is all it takes.

const plain = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&#821[12];|&[nm]dash;/g, '-').replace(/&#0?38;|&amp;/g, '&').replace(/&#821[67];|&#0?39;|&[lr]squo;/g, "'").replace(/&#822[01];|&quot;/g, '"').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim();
const caps = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s('"-])([a-z])/g, (x, a, b) => a + b.toUpperCase()).replace(/\b(Dj|Mc|Ltj|Nye|Awol|Gq|Ss|Sy)\b/g, (x) => x.toUpperCase()).replace(/\b(At|The|Of|And|With|Vs)\b/g, (x) => x.toLowerCase()).replace(/^\w/, (x) => x.toUpperCase()) : s);

// ravetapepacks.com: one page for each tape pack, with the year, the MCs and who is on each recording.
export function packPage(post) {
  const night = plain(post.title.rendered);
  const body = post.content.rendered;
  const year = /YEAR:?\s*((?:19|20)\d\d)/i.exec(plain(body))?.[1] || '';
  const picture = /<img[^>]+src="(https:[^"]+)"/.exec(body)?.[1] || '';
  const cut = /^(.+?) - (.+)$/.exec(night);
  const name = (cut ? cut[1] + ' "' + cut[2].replace(/["']/g, '') + '"' : night) + (year && !night.includes(year) ? ' ' + year : '');
  const out = [];
  let label = '';
  for (const m of body.matchAll(/<p[^>]*>([\s\S]*?)<\/p>|<audio[^>]*\ssrc="([^"]+\.mp3)"/gi)) {
    if (m[2] === undefined) { const t = plain(m[1]); if (t && !/^(?:year|mcs?|mp3s?|fresh rips?)\b/i.test(t)) label = t; continue; }
    const src = m[2].replace(/&#0?38;|&amp;/g, '&');
    const file = decodeURIComponent(src.split('/').pop()).replace(/\.mp3$/i, '').replace(/_/g, ' ');
    const line = label && label.length < 90 ? label : file;
    const side = /side ([ab12])/i.exec(line)?.[1] || '';
    const who = line.replace(/^(?:tape|cd|disc) ?\d+\s*/i, '').replace(/\(?\bside [ab12]\b\)?/i, '').replace(/^[\s:.-]+|[\s:.-]+$/g, '') || file;
    out.push({ key: src.replace(/^https?:\/\/(?:www\.)?/, ''), n: (/^(?:dj|mc)\b/i.test(who) ? '' : 'DJ ') + who + ' @ ' + name + (side ? ' Side ' + side.toUpperCase() : ''), u: 'Rave Tape Packs', z: post.link, p: picture });
    label = '';
  }
  return out;
}

// 20bensons.com: one long list of links.
export function bensons(html) {
  const out = [];
  for (const m of html.matchAll(/<a\s[^>]*href="(mp3\/[^"]+\.mp3)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const title = caps(plain(m[2]).replace(/\((?:VBR|\.\.[^)]*|Begin here[^)]*)\)/gi, '').replace(/\bFANTASIA\b/i, 'FANTAZIA').replace(/ - SIDE/i, ' SIDE').trim());
    const path = plain(m[1]).split('/').map((s) => encodeURIComponent(decodeURIComponent(s))).join('/');
    if (title) out.push({ key: '20bensons.com/' + path, n: title, u: '20bensons', z: 'https://20bensons.com/' + path, p: '' });
  }
  return out;
}

export async function readSites({ get, raw, wanted, today, sleep, log }) {
  let added = 0;
  const keep = (r) => {
    if (!wanted(r.n)) return;
    if (!raw[r.key]) added++;
    raw[r.key] = { n: r.n, u: r.u, z: r.z, ...(r.p ? { p: r.p } : {}), f: raw[r.key]?.f || today };
  };
  for (let page = 1; page <= 10; page++) {
    const list = await get('https://www.ravetapepacks.com/?rest_route=/wp/v2/posts&per_page=100&page=' + page, { tries: 2, timeout: 90000 });
    if (!Array.isArray(list)) break;
    list.flatMap(packPage).forEach(keep);
    if (list.length < 100) break;
    await sleep(3000);
  }
  bensons((await get('https://20bensons.com/', { text: true, tries: 2 })) || '').forEach(keep);
  log('Other sites: ' + Object.keys(raw).length + ' recordings, ' + added + ' new');
  return added;
}

// ukraves.co.uk keeps a diary of past nights, with links to the sets on YouTube. Only the links are noted, as somewhere to look:
// what a set is called, who put it up and whether it can be played here all come from YouTube.
export async function readPointers({ get, notes, sleep, log }) {
  let added = 0;
  for (const [list, address] of [['sets', 'https://www.ukraves.co.uk/mixes/streams'], ['mixes', 'https://www.ukraves.co.uk/mixes/other-streams']]) {
    const have = new Set(notes[list]);
    let last = 0;
    for (let page = 1; page <= Math.min(last || 1, 400); page++) {
      const html = await get(`${address}?sort=date_desc&page=${page}`, { text: true, tries: 3 });
      const ids = [...(html || '').matchAll(/youtube\.com\/(?:watch\?v=|embed\/)([\w-]{11})(?![\w-])/g)].map((m) => m[1]);
      last = Math.max(last, ...[...(html || '').matchAll(/[?;&]page=(\d+)/g)].map((m) => +m[1])); // some pages have no links, so go by the page numbers
      if (page === 1 && !last) throw new Error('the list could not be read');
      for (const id of ids) if (!have.has(id)) { have.add(id); added++; }
      notes[list] = [...have];
      await sleep(3000);
    }
    log(`UK Raves: ${notes[list].length} YouTube links to ${list}`);
  }
  return added;
}
