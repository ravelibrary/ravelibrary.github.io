// Works out which site a link belongs to and the short key we store for it.
export function linkInfo(url) {
  let m;
  if ((m = /mixcloud\.com(\/[^/?#]+\/[^/?#]+\/?)/i.exec(url))) return { platform: 'mixcloud', key: m[1].endsWith('/') ? m[1] : m[1] + '/' };
  if ((m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|embed\/))([\w-]{11})/i.exec(url))) return { platform: 'youtube', key: m[1] };
  if ((m = /soundcloud\.com\/([^?#]+)/i.exec(url))) return { platform: 'soundcloud', key: m[1].replace(/\/$/, '') };
  if ((m = /archive\.org\/(?:details|embed)\/([^/?#]+)/i.exec(url))) return { platform: 'archive', key: m[1] };
  return null;
}
