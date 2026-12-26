// How tunes are filed so they can be found by name. The builder and the app both use this file, so they can't disagree.

const plain = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’‘`´]/g, '').replace(/&/g, ' and ');
export const foldTune = (s) => plain(s).replace(/[^a-z0-9]+/g, ' ').trim();

// "N-Joi" can be typed "njoi", so a name with a dash or a dot in the middle goes by both.
const joined = (s) => plain(s).split(/\s+/).filter((w) => /[a-z0-9][-.][a-z0-9]/.test(w)).map((w) => w.replace(/[^a-z0-9]+/g, ''));
// Every word of a tune, with a space in front of each, ready to be looked through.
export const spread = (s) => [' ' + foldTune(s), ...joined(s)].join(' ');

// Words in so many names that they are no help in finding one.
const COMMON = new Set('the a an of and to in on is it its my me your you i im dj mc mix remix feat ft featuring vs original edit dub version vip part pt'.split(' '));
export const telling = (text) => [...new Set(spread(text).trim().split(' '))].filter((w) => w.length > 1 && !COMMON.has(w));

// Tunes are kept in small files, one for each pair of letters a word can start with.
export const drawer = (word) => word.slice(0, 2);
