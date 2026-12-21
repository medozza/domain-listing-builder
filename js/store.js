// Where the app keeps its data.
// 1. Published as a Claude artifact: the artifact's own database (private to the owner).
// 2. Anywhere else (AI Studio, a local copy): this browser's IndexedDB.
// 3. If neither works: memory only, with a warning on screen.
// Every backend has the same small API, so the screens never care which one is in use.

const ROOT = "ws/main";
const CHUNK = 180000; // characters of base64 per stored piece (documents are capped at 256 KiB)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const plain = (o) => JSON.parse(JSON.stringify(o ?? null));

function chunks(b64) {
  const out = [];
  for (let i = 0; i < b64.length; i += CHUNK) out.push(b64.slice(i, i + CHUNK));
  return out.length ? out : [""];
}
const domId = (k) => k.replace(/[^a-z0-9._~:@+-]/g, (c) => "+" + c.codePointAt(0).toString(16));

/* ---------- artifact database ---------- */
function dbBackend(db) {
  const col = (name) => `${ROOT}/${name}`;
  let active = 0;
  const waiters = [];
  async function slot() {
    if (active < 4) { active++; return; }
    await new Promise((r) => waiters.push(r));
    active++;
  }
  const release = () => { active--; const w = waiters.shift(); if (w) w(); };
  async function run(fn) {
    await slot();
    try {
      for (let attempt = 0; ; attempt++) {
        try { return await fn(); }
        catch (e) {
          const code = e && e.code;
          if (code === "resource_exhausted" && attempt < 5) { await sleep(1200 * (attempt + 1)); continue; }
          if (code === "unavailable" && attempt < 1) { await sleep(500 + Math.random() * 1000); continue; }
          throw new Error(
            code === "quota_exceeded" ? "The app's storage is full. Delete old history or domains you no longer need." :
            code === "revoked" || code === "not_granted" ? "This page lost its connection to its saved data. Reload the page." :
            (e && e.message) || "Saving failed.");
        }
      }
    } finally { release(); }
  }
  function loadCol(path, ms = 12000) {
    return new Promise((resolve) => {
      let last = null, done = false, unsub = () => {};
      const finish = (stale) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { unsub(); } catch {}
        resolve({ docs: last ? last.docs.map((d) => ({ id: d.id, data: plain(d.data()) })) : [], stale });
      };
      const timer = setTimeout(() => finish(true), ms);
      try {
        unsub = db.collection(path).onSnapshot((snap) => { last = snap; if (!snap.metadata.fromCache) finish(false); }, () => finish(true));
      } catch { finish(true); }
    });
  }
  function loadDoc(path, ms = 12000) {
    return new Promise((resolve) => {
      let last = null, done = false, unsub = () => {};
      const finish = (stale) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { unsub(); } catch {}
        resolve({ data: last && last.exists ? plain(last.data()) : null, stale });
      };
      const timer = setTimeout(() => finish(true), ms);
      try {
        unsub = db.doc(path).onSnapshot((snap) => { last = snap; if (!snap.metadata.fromCache) finish(false); }, () => finish(true));
      } catch { finish(true); }
    });
  }
  return {
    mode: "db",
    async load() {
      const [s, d, p, h, sent] = await Promise.all([loadDoc(ROOT), loadCol(col("domains")), loadCol(col("profiles")), loadCol(col("history")), loadCol(col("sent"))]);
      const stale = s.stale || d.stale || p.stale || h.stale || sent.stale;
      return {
        stale,
        settings: s.data || null,
        domains: d.docs.map((x) => x.data),
        profiles: p.docs.map((x) => x.data),
        history: h.docs.map((x) => x.data),
        sent: Object.fromEntries(sent.docs.map((x) => [x.id, x.data.map || {}])),
      };
    },
    saveSettings: (s) => run(() => db.doc(ROOT).set(plain(s))),
    saveDomain: (d) => run(() => db.doc(`${col("domains")}/${domId(d.key)}`).set(plain(d))),
    deleteDomain: (key) => run(() => db.doc(`${col("domains")}/${domId(key)}`).delete()),
    saveProfile: (p) => run(() => db.doc(`${col("profiles")}/${p.id}`).set(plain(p))),
    async deleteProfile(id, parts = 0) {
      await run(() => db.doc(`${col("profiles")}/${id}`).delete());
      await run(() => db.doc(`${col("sent")}/${id}`).delete());
      for (let i = 0; i < parts; i++) await run(() => db.doc(`${col("tpl")}/${id}~${i}`).delete());
    },
    async saveTemplate(id, b64, oldParts = 0) {
      const parts = chunks(b64);
      for (let i = 0; i < parts.length; i++) await run(() => db.doc(`${col("tpl")}/${id}~${i}`).set({ b64: parts[i] }));
      for (let i = parts.length; i < oldParts; i++) await run(() => db.doc(`${col("tpl")}/${id}~${i}`).delete());
      return parts.length;
    },
    async loadTemplate(id, parts) {
      let out = "";
      for (let i = 0; i < parts; i++) {
        const r = await loadDoc(`${col("tpl")}/${id}~${i}`);
        if (!r.data) throw new Error("A piece of the saved template is missing. Upload the template again.");
        out += r.data.b64;
      }
      return out;
    },
    saveSent: (id, map) => run(() => db.doc(`${col("sent")}/${id}`).set({ map: plain(map) })),
    addHistory: (h) => run(() => db.doc(`${col("history")}/${h.id}`).set(plain(h))),
    deleteHistory: (id) => run(() => db.doc(`${col("history")}/${id}`).delete()),
  };
}

/* ---------- this browser (IndexedDB) ---------- */
function idbBackend(idb) {
  const tx = (mode, fn) => new Promise((resolve, reject) => {
    const t = idb.transaction("kv", mode);
    const store = t.objectStore("kv");
    let result;
    Promise.resolve(fn(store)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error("Saving was cancelled by the browser."));
  });
  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const put = (k, v) => tx("readwrite", (s) => { s.put(plain(v), k); });
  const del = (k) => tx("readwrite", (s) => { s.delete(k); });
  const prefix = (p) => tx("readonly", (s) => req(s.getAll(IDBKeyRange.bound(p, p + "\uffff"))));
  const prefixKeys = (p) => tx("readonly", (s) => req(s.getAllKeys(IDBKeyRange.bound(p, p + "\uffff"))));
  return {
    mode: "local",
    async load() {
      const [settings] = await tx("readonly", (s) => Promise.all([req(s.get("settings"))]));
      const sentKeys = await prefixKeys("sent/");
      const sentVals = await prefix("sent/");
      return {
        stale: false,
        settings: settings || null,
        domains: await prefix("domains/"),
        profiles: await prefix("profiles/"),
        history: await prefix("history/"),
        sent: Object.fromEntries(sentKeys.map((k, i) => [k.slice(5), sentVals[i]?.map || {}])),
      };
    },
    saveSettings: (s) => put("settings", s),
    saveDomain: (d) => put("domains/" + d.key, d),
    deleteDomain: (key) => del("domains/" + key),
    saveProfile: (p) => put("profiles/" + p.id, p),
    async deleteProfile(id) { await del("profiles/" + id); await del("sent/" + id); await del("tpl/" + id); },
    async saveTemplate(id, b64) { await put("tpl/" + id, { b64 }); return 1; },
    async loadTemplate(id) {
      const r = await tx("readonly", (s) => req(s.get("tpl/" + id)));
      if (!r) throw new Error("The saved template is missing. Upload it again.");
      return r.b64;
    },
    saveSent: (id, map) => put("sent/" + id, { map }),
    addHistory: (h) => put("history/" + h.id, h),
    deleteHistory: (id) => del("history/" + id),
  };
}

/* ---------- memory only ---------- */
function memoryBackend() {
  const m = new Map();
  const list = (p) => [...m.entries()].filter(([k]) => k.startsWith(p)).map(([, v]) => plain(v));
  return {
    mode: "memory",
    async load() {
      return {
        stale: false, settings: m.get("settings") || null, domains: list("domains/"), profiles: list("profiles/"), history: list("history/"),
        sent: Object.fromEntries([...m.entries()].filter(([k]) => k.startsWith("sent/")).map(([k, v]) => [k.slice(5), v.map])),
      };
    },
    saveSettings: async (s) => { m.set("settings", plain(s)); },
    saveDomain: async (d) => { m.set("domains/" + d.key, plain(d)); },
    deleteDomain: async (k) => { m.delete("domains/" + k); },
    saveProfile: async (p) => { m.set("profiles/" + p.id, plain(p)); },
    deleteProfile: async (id) => { m.delete("profiles/" + id); m.delete("sent/" + id); m.delete("tpl/" + id); },
    saveTemplate: async (id, b64) => { m.set("tpl/" + id, { b64 }); return 1; },
    loadTemplate: async (id) => { const r = m.get("tpl/" + id); if (!r) throw new Error("The template is missing. Upload it again."); return r.b64; },
    saveSent: async (id, map) => { m.set("sent/" + id, { map: plain(map) }); },
    addHistory: async (h) => { m.set("history/" + h.id, plain(h)); },
    deleteHistory: async (id) => { m.delete("history/" + id); },
  };
}

function openIdb() {
  return new Promise((resolve, reject) => {
    try {
      const r = indexedDB.open("domain-listing-builder", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(new Error("blocked"));
    } catch (e) { reject(e); }
  });
}

/** Pick the best place to keep data. onWait is called if the artifact database is slow to answer. */
export async function openStore(onWait) {
  const use = globalThis.claude && typeof globalThis.claude.use === "function" ? globalThis.claude.use : null;
  if (use) {
    const slow = setTimeout(() => onWait && onWait(), 4000);
    const db = await Promise.race([use("db").catch(() => null), sleep(20000).then(() => null)]);
    clearTimeout(slow);
    if (db) return dbBackend(db);
  }
  try { return idbBackend(await openIdb()); }
  catch { return memoryBackend(); }
}
