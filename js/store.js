// Everything personal (favourites, history, queue, notes) stays on this device.

const KEY = 'rave-library:v1';
const blank = () => ({ favs: {}, history: [], queue: [], notes: {}, settings: { unsure: false } });
let mem = blank();

try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved) mem = { ...blank(), ...saved, settings: { ...blank().settings, ...(saved.settings || {}) } };
} catch { /* private mode or blocked storage: carry on without saving */ }

const listeners = new Set();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* nothing to do */ }
  listeners.forEach((fn) => fn());
}

export const store = {
  onChange(fn) { listeners.add(fn); },
  isFav: (id) => !!mem.favs[id],
  toggleFav(id) { if (mem.favs[id]) delete mem.favs[id]; else mem.favs[id] = Date.now(); save(); return !!mem.favs[id]; },
  favs: () => Object.entries(mem.favs).sort((a, b) => b[1] - a[1]).map(([id]) => id),
  played(id) { mem.history = [{ id, at: Date.now() }, ...mem.history.filter((h) => h.id !== id)].slice(0, 300); save(); },
  history: () => mem.history,
  wasPlayed: (id) => mem.history.some((h) => h.id === id),
  clearHistory() { mem.history = []; save(); },
  queue: () => mem.queue,
  enqueue(id) { if (!mem.queue.includes(id)) { mem.queue.push(id); save(); return true; } return false; },
  dequeue(id) { mem.queue = mem.queue.filter((q) => q !== id); save(); },
  shiftQueue() { const id = mem.queue.shift(); save(); return id; },
  clearQueue() { mem.queue = []; save(); },
  note: (id) => mem.notes[id] || '',
  setNote(id, text) { if (text.trim()) mem.notes[id] = text.trim(); else delete mem.notes[id]; save(); },
  notes: () => mem.notes,
  ids: () => [...new Set([...Object.keys(mem.favs), ...mem.queue, ...mem.history.map((h) => h.id), ...Object.keys(mem.notes)])],
  swap(old, now) { // a set's better copy takes its place in every list
    if (mem.favs[old]) { mem.favs[now] ??= mem.favs[old]; delete mem.favs[old]; }
    if (mem.notes[old]) { mem.notes[now] = [mem.notes[now], mem.notes[old]].filter(Boolean).join('\n'); delete mem.notes[old]; }
    mem.queue = [...new Set(mem.queue.map((id) => (id === old ? now : id)))];
    mem.history = mem.history.map((h) => (h.id === old ? { ...h, id: now } : h)).filter((h, i, all) => all.findIndex((x) => x.id === h.id) === i);
    save();
  },
  setting: (k) => mem.settings[k],
  set(k, v) { mem.settings[k] = v; save(); },
  exportAll: () => JSON.stringify({ app: 'rave-library', exported: new Date().toISOString(), ...mem }, null, 1),
  importAll(text) {
    const data = JSON.parse(text);
    if (data.app !== 'rave-library') throw new Error('That file is not a Rave Library backup.');
    mem = { ...blank(), favs: { ...mem.favs, ...(data.favs || {}) }, notes: { ...mem.notes, ...(data.notes || {}) }, history: [...(data.history || []), ...mem.history].slice(0, 300), queue: [...new Set([...mem.queue, ...(data.queue || [])])], settings: { ...mem.settings, ...(data.settings || {}) } };
    save();
  },
};
