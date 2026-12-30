// Everything is kept in this browser (IndexedDB). Nothing leaves the device unless a backup runs.
//
// Each item remembers when each of its fields last changed (_t), and deleted items leave a small
// marker, so copies from two devices can be combined without either one losing newer edits.
const COLS = ['goals', 'plans', 'tasks', 'habits', 'hlog', 'vision', 'journal', 'meta'];
const S = Object.fromEntries(COLS.map(c => [c, {}])); // S.goals[id] = {...}
const Gone = {}; // 'goals/id' -> time it was deleted
const Store = { db: null, mem: false, loaded: false, onchange() {}, onstatus() {} };

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const merge = (a, b) => {
  const o = { ...a };
  for (const k in b) o[k] = isObj(b[k]) && isObj(o[k]) ? merge(o[k], b[k]) : b[k];
  return o;
};
// {a:{b:1}} -> {'a/b': 1}
const leaves = (o, pre = '', out = {}) => {
  for (const k in o) if (k !== '_t') isObj(o[k]) ? leaves(o[k], pre + k + '/', out) : out[pre + k] = o[k];
  return out;
};
const stamp = (data, t = Date.now()) => Object.fromEntries(Object.keys(leaves(data)).map(p => [p, t]));
const timeOf = (doc, p) => doc._t?.[p] ?? doc.at ?? 0;
const newest = doc => Math.max(0, ...Object.keys(leaves(doc)).map(p => timeOf(doc, p)));

// Combine two copies of one item, field by field: the later change wins.
function combine(a, b) {
  const val = {}, t = {};
  for (const d of [a, b]) for (const [p, v] of Object.entries(leaves(d))) {
    const n = timeOf(d, p); if (!(p in t) || n > t[p]) { val[p] = v; t[p] = n; }
  }
  for (const p of Object.keys(val)) { // a removed entry (null) against edits inside that entry
    const parts = p.split('/');
    for (let i = 1; i < parts.length; i++) {
      const up = parts.slice(0, i).join('/'); if (!(up in val)) continue;
      const inside = Math.max(...Object.keys(val).filter(x => x.startsWith(up + '/')).map(x => t[x]));
      if (inside > t[up]) delete val[up]; else { delete val[p]; break; }
    }
  }
  const o = { _t: {} };
  for (const p in val) {
    const parts = p.split('/'), last = parts.pop(); let x = o;
    for (const k of parts) x = x[k] ??= {};
    x[last] = val[p]; o._t[p] = t[p];
  }
  return o;
}

/* ---------- IndexedDB ---------- */
const tx = (store, mode, fn) => new Promise((ok, no) => {
  const t = Store.db.transaction(store, mode), r = fn(t.objectStore(store));
  t.oncomplete = () => ok(r?.result); t.onabort = t.onerror = () => no(t.error);
});
const tabs = 'BroadcastChannel' in self ? new BroadcastChannel('life-planner') : null;
async function write(key, value) {
  if (Store.mem) return;
  try { await tx('items', 'readwrite', s => s.put(value, key)); tabs?.postMessage({ key, value }); }
  catch (e) { Store.onstatus('save', e); throw e; }
}
function take(key, value) {
  const i = key.indexOf('/'), col = key.slice(0, i), id = key.slice(i + 1);
  if (!S[col]) return;
  if (value._gone) { delete S[col][id]; Gone[key] = value._gone; } else { S[col][id] = value; delete Gone[key]; }
}
if (tabs) tabs.onmessage = async e => {
  const { key, value } = e.data; take(key, value); Store.onchange();
  const id = value.asset; if (!id || Photos.get(id) || Store.mem) return; // the picture itself isn't in the message
  const b = await tx('photos', 'readonly', s => s.get(id)); if (b) { Photos.blobs[id] = b; Photos.urls[id] = URL.createObjectURL(b); Store.onchange(); }
};

// Whole item (new items, undo, restore)
function put(col, id, data) {
  const { _t, ...d } = data; d._t = stamp(d);
  take(col + '/' + id, d); Store.onchange();
  return write(col + '/' + id, d);
}
// Change some fields
function patch(col, id, data) {
  const old = S[col][id] || {}, d = merge(old, data); d._t = { ...old._t, ...stamp(data) };
  take(col + '/' + id, d); Store.onchange();
  return write(col + '/' + id, d);
}
function drop(col, id) {
  const old = S[col][id], v = { _gone: Date.now() };
  take(col + '/' + id, v); Store.onchange();
  write(col + '/' + id, v).catch(() => {});
  return old;
}
// Bring in another device's copy. Returns how many items changed here.
async function combineAll(data, gone = {}) {
  let n = 0; const text = o => JSON.stringify(sorted(o)), values = o => text(leaves(o));
  for (const col of COLS) if (col !== 'meta' && isObj(data[col])) for (const [id, theirs] of Object.entries(data[col])) {
    if (!isObj(theirs)) continue;
    const key = col + '/' + id, mine = S[col][id];
    if (!mine && Gone[key] >= newest(theirs)) continue;
    const v = mine ? combine(mine, theirs) : combine(theirs, {});
    if (mine && text(mine) === text(v)) continue;
    if (!mine || values(mine) !== values(v)) n++; // otherwise only the change times differ
    take(key, v); await write(key, v);
  }
  for (const [key, t] of Object.entries(gone)) {
    const i = key.indexOf('/'), mine = S[key.slice(0, i)]?.[key.slice(i + 1)];
    if (key.startsWith('meta/') || !Number.isFinite(t) || (mine ? newest(mine) > t : Gone[key] >= t)) continue;
    take(key, { _gone: t }); await write(key, { _gone: t }); if (mine) n++;
  }
  Store.onchange(); return n;
}
const sorted = o => isObj(o) ? Object.fromEntries(Object.keys(o).sort().map(k => [k, sorted(o[k])])) : o;

Store.ready = () => Store.loaded;
Store.start = async () => {
  try {
    Store.db = await new Promise((ok, no) => {
      const r = indexedDB.open('life-planner', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('items'); r.result.createObjectStore('photos'); };
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
    const keys = await tx('items', 'readonly', s => s.getAllKeys()), vals = await tx('items', 'readonly', s => s.getAll());
    keys.forEach((k, i) => take(k, vals[i]));
    await Photos.load();
    navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear this under pressure
  } catch { Store.mem = true; Store.onstatus('mem'); }
  Store.loaded = true; Store.onchange();
};

/* ---------- photos ---------- */
const Photos = {
  blobs: {}, urls: {},
  url: id => Photos.urls[id] || '',
  get: id => Photos.blobs[id],
  async save(id, blob) {
    if (!Store.mem) await tx('photos', 'readwrite', s => s.put(blob, id));
    Photos.blobs[id] = blob; Photos.urls[id] = URL.createObjectURL(blob);
  },
  async upload(blob) { const id = 'p' + newId(); await Photos.save(id, blob); return { id }; },
  async load() {
    const used = new Set(Object.values(S.vision).map(v => v.asset)), keys = await tx('photos', 'readonly', s => s.getAllKeys());
    for (const id of keys) {
      if (!used.has(id)) { // picture of a deleted card: clear it a day later, so undo always works
        if (!(Date.now() - parseInt(id.slice(1, 9), 36) < 864e5)) await tx('photos', 'readwrite', s => s.delete(id));
        continue;
      }
      const b = await tx('photos', 'readonly', s => s.get(id)); Photos.blobs[id] = b; Photos.urls[id] = URL.createObjectURL(b);
    }
  },
};
