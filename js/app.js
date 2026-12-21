// App shell: loads the saved data, keeps it in memory, saves changes, and draws the screens.
import { openStore } from "./store.js";
import { PRESET_DATA } from "./core/presets-data.js";
import { effective } from "./core/build.js";
import { esc, uid, localStamp, base64FromBytes, bytesFromBase64, clone } from "./core/util.js";
import * as Domains from "./ui/domains.js";
import * as Markets from "./ui/markets.js";
import * as Exporter from "./ui/export.js";
import * as History from "./ui/history.js";
import * as Options from "./ui/options.js";

const VIEWS = { domains: Domains, marketplaces: Markets, export: Exporter, history: History, options: Options };
const $ = (id) => document.getElementById(id);

const S = {
  store: null, mode: "", stale: false,
  settings: { currency: "USD", blocked: [] },
  domains: new Map(), profiles: [], sent: {}, history: [],
  tpl: new Map(),
  ui: { tab: "domains", q: "", status: "", sel: new Set(), editing: null, exportMode: "all", pick: null, rem: {}, skipErr: {} },
  undo: [],
};

const app = {
  S, ACT: {}, CHG: {}, INP: {}, DROP: {},
  render, renderTabs, toast, modal, closeModal, confirm, busy,
  commitDomains, undo, saveSettings, saveProfile, deleteProfile, templateBytes, recordExport,
  domainList, customNames, goesTo, profileById: (id) => S.profiles.find((p) => p.id === id),
};

/* ---------- drawing ---------- */
function render() {
  const v = VIEWS[S.ui.tab] || Domains;
  $("view").innerHTML = v.render(app);
  v.after?.(app);
  renderTabs();
}
function renderTabs() {
  for (const b of document.querySelectorAll("#tabs button")) {
    if (b.dataset.tab === S.ui.tab) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  const note = { db: "", local: "Saved in this browser only", memory: "Not saved: storage is unavailable" }[S.mode] || "";
  $("storeNote").textContent = S.stale ? "Saved data didn't load. Changes are paused." : note;
}
function setTab(t) {
  if (S.ui.tab === "marketplaces" && S.ui.editing && t !== "marketplaces" && S.ui.editing.dirty) {
    confirm("Leave without saving this marketplace?", "Leave", true).then((ok) => { if (ok) { S.ui.editing = null; S.ui.tab = t; render(); window.scrollTo(0, 0); } });
    return;
  }
  S.ui.tab = t;
  render();
  window.scrollTo(0, 0);
}
app.ACT.tab = (el) => setTab(el.dataset.tab);

/* ---------- messages and dialogs ---------- */
function toast(msg, kind = "", ms) {
  const box = document.createElement("div");
  box.className = "toast " + kind;
  box.innerHTML = `<span></span><button type="button" aria-label="Close">Close</button>`;
  box.firstChild.textContent = msg;
  box.lastChild.onclick = () => box.remove();
  $("toast").appendChild(box);
  while ($("toast").children.length > 3) $("toast").firstChild.remove();
  setTimeout(() => box.remove(), ms || (kind === "error" ? 12000 : 4500));
}
let onModalClose = null;
function modal(html, { wide = false, onClose = null, lock = false } = {}) {
  const m = $("modal");
  m.innerHTML = `<div class="dlg${wide ? " wide" : ""}" role="dialog" aria-modal="true">${html}</div>`;
  m.hidden = false;
  m.dataset.lock = lock ? "1" : "";
  onModalClose = onClose;
  const first = m.querySelector("[autofocus], input, select, textarea, button");
  first && first.focus();
  return m.firstElementChild;
}
function closeModal() {
  const m = $("modal");
  if (m.hidden) return;
  m.hidden = true;
  m.innerHTML = "";
  const f = onModalClose;
  onModalClose = null;
  f && f();
}
app.ACT.closeModal = () => closeModal();
$("modal").addEventListener("mousedown", (e) => { if (e.target.id === "modal" && !$("modal").dataset.lock) closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("modal").hidden && !$("modal").dataset.lock) closeModal(); });

function confirm(text, ok = "OK", danger = false, detail = "") {
  return new Promise((resolve) => {
    let answered = false;
    modal(`<h2>${esc(text)}</h2>${detail ? `<p>${detail}</p>` : ""}<div class="btns"><button type="button" class="btn ${danger ? "go" : "primary"}" id="cfOk">${esc(ok)}</button><button type="button" class="btn quiet" id="cfNo">Cancel</button></div>`,
      { onClose: () => { if (!answered) resolve(false); } });
    $("cfOk").onclick = () => { answered = true; closeModal(); resolve(true); };
    $("cfNo").onclick = () => { answered = true; closeModal(); resolve(false); };
  });
}
function busy(label) {
  modal(`<div class="busy"><span class="bar-anim" aria-hidden="true"></span><span>${esc(label)}</span></div>`, { lock: true });
  return () => closeModal();
}

/* ---------- data helpers ---------- */
function domainList() {
  return [...S.domains.values()].sort((a, b) => (a.domain || a.key).localeCompare(b.domain || b.key, "en", { sensitivity: "base" }));
}
function customNames() {
  const s = new Set();
  for (const d of S.domains.values()) for (const k of Object.keys(d.x || {})) s.add(k);
  return [...s].sort((a, b) => a.localeCompare(b));
}
/** Does this domain go into this marketplace's file? */
function goesTo(d, p) {
  if ((S.settings.blocked || []).includes(d.key)) return false;
  const e = effective(d, p, S.settings);
  if (e.include === "No") return false;
  if (p.select === "all") return true;
  return e.status === "For sale" || e.include === "Yes";
}

/** Apply domain changes ([{key, after}] with after = record or null to delete), save them and allow undo. */
async function commitDomains(changes, label, undoable = true) {
  if (S.stale) { toast("Your saved data didn't load, so changes are paused. Reload the page.", "error"); return false; }
  if (!changes.length) return true;
  const before = changes.map((c) => ({ key: c.key, rec: S.domains.has(c.key) ? clone(S.domains.get(c.key)) : null }));
  const stamp = new Date().toISOString();
  for (const c of changes) {
    if (c.after) S.domains.set(c.key, { ...c.after, key: c.key, updated: stamp });
    else { S.domains.delete(c.key); S.ui.sel.delete(c.key); }
  }
  if (undoable) { S.undo.push({ label, before }); if (S.undo.length > 25) S.undo.shift(); }
  render();
  try {
    await Promise.all(changes.map((c) => (c.after ? S.store.saveDomain(S.domains.get(c.key)) : S.store.deleteDomain(c.key))));
  } catch (e) { toast("Couldn't save: " + e.message, "error"); }
  return true;
}
async function undo() {
  const u = S.undo.pop();
  if (!u) return;
  const changes = u.before.map((b) => ({ key: b.key, after: b.rec }));
  await commitDomains(changes, "", false);
  toast("Undone: " + u.label);
}
async function saveSettings(patch) {
  if (S.stale) { toast("Changes are paused until your saved data loads. Reload the page.", "error"); return; }
  S.settings = { ...S.settings, ...patch };
  try { await S.store.saveSettings(S.settings); } catch (e) { toast("Couldn't save settings: " + e.message, "error"); }
}

/** Save a marketplace; bytes (Uint8Array) is a new template file to keep with it. */
async function saveProfile(p, bytes) {
  if (S.stale) { toast("Changes are paused until your saved data loads. Reload the page.", "error"); return false; }
  const prof = clone(p);
  delete prof.dirty;
  if (prof.template) delete prof.template.preview;
  prof.updated = new Date().toISOString();
  if (!prof.created) prof.created = prof.updated;
  try {
    if (bytes) {
      prof.tplParts = await S.store.saveTemplate(prof.id, base64FromBytes(bytes), p.tplParts || 0);
      S.tpl.set(prof.id, bytes);
    }
    await S.store.saveProfile(prof);
  } catch (e) { toast("Couldn't save the marketplace: " + e.message, "error"); return false; }
  const i = S.profiles.findIndex((x) => x.id === prof.id);
  if (i >= 0) S.profiles[i] = prof; else S.profiles.push(prof);
  return true;
}
async function deleteProfile(id) {
  const p = app.profileById(id);
  if (!p) return;
  try { await S.store.deleteProfile(id, p.tplParts || 0); } catch (e) { toast("Couldn't remove it: " + e.message, "error"); return; }
  S.profiles = S.profiles.filter((x) => x.id !== id);
  delete S.sent[id];
  S.tpl.delete(id);
}
/** The template workbook behind a marketplace (needed for XLSX files and for re-reading the layout). */
async function templateBytes(p) {
  if (S.tpl.has(p.id)) return S.tpl.get(p.id);
  let bytes = null;
  if (p.tplParts) bytes = bytesFromBase64(await S.store.loadTemplate(p.id, p.tplParts));
  else if (p.preset && PRESET_DATA[p.preset] && PRESET_DATA[p.preset].template.file === p.template.file) bytes = bytesFromBase64(PRESET_DATA[p.preset].b64);
  if (bytes) S.tpl.set(p.id, bytes);
  return bytes;
}
async function recordExport(p, built, fileName, mode, sentMap) {
  S.sent[p.id] = sentMap;
  const h = {
    id: uid("h"), at: localStamp(), iso: new Date().toISOString(), pid: p.id, name: p.name, file: fileName, mode,
    rows: built.rows.length, removals: built.removalRows.length,
    domains: built.rows.map((r) => r.domain), removed: built.removalRows.map((r) => r.domain),
    warnings: built.rows.filter((r) => r.issues.length).length,
  };
  S.history.unshift(h);
  try { await S.store.saveSent(p.id, sentMap); await S.store.addHistory(h); }
  catch (e) { toast("The file was saved, but its history entry wasn't: " + e.message, "error"); }
}

/* ---------- events ---------- */
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  const fn = app.ACT[el.dataset.act];
  if (!fn) return;
  if (el.tagName === "BUTTON" || el.tagName === "A") e.preventDefault();
  fn(el, e);
});
document.addEventListener("change", (e) => {
  const el = e.target.closest("[data-chg]");
  if (el && app.CHG[el.dataset.chg]) app.CHG[el.dataset.chg](el, e);
});
document.addEventListener("input", (e) => {
  const el = e.target.closest("[data-inp]");
  if (el && app.INP[el.dataset.inp]) app.INP[el.dataset.inp](el, e);
});
for (const t of ["dragenter", "dragover"]) document.addEventListener(t, (e) => {
  const z = e.target.closest?.("[data-drop]");
  if (!z) return;
  e.preventDefault();
  z.classList.add("over");
});
document.addEventListener("dragleave", (e) => { const z = e.target.closest?.("[data-drop]"); if (z) z.classList.remove("over"); });
document.addEventListener("drop", (e) => {
  const z = e.target.closest?.("[data-drop]");
  if (!z) return;
  e.preventDefault();
  z.classList.remove("over");
  const files = [...(e.dataTransfer?.files || [])];
  if (files.length && app.DROP[z.dataset.drop]) app.DROP[z.dataset.drop](files, z);
});
// Markdown export of the page hands over the whole domain list, not just the rows on screen
addEventListener("claude:export", (e) => {
  e.detail?.setRows?.("#domains-table", domainList().map((d) => ({
    Domain: d.domain || d.key, Status: d.status || "For sale", "Buy now price": d.price ?? "", "Minimum offer": d.min ?? "",
    "Sale type": d.sale_type || "Automatic", Marketplaces: S.profiles.filter((p) => goesTo(d, p)).map((p) => p.name).join(", "),
  })));
});

/* ---------- start ---------- */
for (const v of Object.values(VIEWS)) v.init?.(app);

async function start(saved = {}) {
  if (saved.tab && VIEWS[saved.tab]) S.ui.tab = saved.tab;
  if (saved.exportMode) S.ui.exportMode = saved.exportMode;
  if (typeof saved.q === "string") S.ui.q = saved.q;
  S.store = await openStore(() => { $("view").innerHTML = `<p class="boot">Connecting to your saved data… this can take a few seconds.</p>`; });
  S.mode = S.store.mode;
  try {
    const data = await S.store.load();
    S.stale = !!data.stale;
    if (data.settings) S.settings = { currency: "USD", blocked: [], ...data.settings };
    S.domains = new Map(data.domains.filter((d) => d && d.key).map((d) => [d.key, d]));
    S.profiles = data.profiles.filter(Boolean).sort((a, b) => String(a.created || "").localeCompare(String(b.created || "")));
    S.sent = data.sent || {};
    S.history = data.history.filter(Boolean).sort((a, b) => String(b.iso || "").localeCompare(String(a.iso || "")));
  } catch (e) {
    S.stale = true;
    toast("Your saved data couldn't be loaded: " + e.message, "error");
  }
  if (S.stale) toast("Your saved data couldn't be reached, so what you see may be out of date and changes are paused. Reload the page to try again.", "error", 20000);
  if (S.mode === "memory") toast("This browser won't let the app save anything. Changes last until you close the page.", "error", 15000);
  render();
}

const hot = globalThis.claude?.hot;
hot?.snapshot?.(() => ({ tab: S.ui.tab, exportMode: S.ui.exportMode, q: S.ui.q }));
if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
