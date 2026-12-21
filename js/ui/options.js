// Settings: default currency, the never-export list, backup and restore.
import { esc, domainKey, localDate, base64FromBytes, bytesFromBase64 } from "../core/util.js";
import { saveFile, readFileBytes } from "../io.js";

let A;
const S = () => A.S;

export function init(app) {
  A = app;
  Object.assign(app.ACT, { backupSave, backupPick, wipe });
  Object.assign(app.CHG, { optCurrency, optBlocked, backupFile });
}

export function render() {
  const s = S().settings;
  const where = {
    db: "Saved in this app's own database. Only you can open or change it.",
    local: "Saved in this browser on this device (IndexedDB). Another browser or device won't see it, and clearing site data deletes it: keep a backup.",
    memory: "Not saved: this browser blocks storage. Download a backup before you close the page.",
  }[S().mode] || "";
  return `
  <section class="band head"><div class="wrap"><h1>Settings</h1><p class="muted" style="margin-top:10px">${esc(where)}</p></div></section>
  <section class="band"><div class="wrap">
    <div class="grid2">
      <label class="f"><span>Currency when a domain has none</span><input id="optCurrency" maxlength="3" data-chg="optCurrency" value="${esc(s.currency || "USD")}"></label>
    </div>
    <div class="section">
      <h2>Never export</h2>
      <label class="f"><span>Domains that never go into any marketplace file, one per line (personal or company domains)</span>
        <textarea id="optBlocked" data-chg="optBlocked" placeholder="example.com">${esc((s.blocked || []).join("\n"))}</textarea></label>
      <p class="hint">${(s.blocked || []).length} on the list.</p>
    </div>
    <div class="section">
      <h2>Backup</h2>
      <p style="max-width:65ch">One file with your domains, marketplaces (template files included), change tracking, history and settings.</p>
      <div class="btns" style="margin-top:12px">
        <button type="button" class="btn primary" data-act="backupSave">Download backup</button>
        <button type="button" class="btn" data-act="backupPick">Restore from a backup</button>
        <input type="file" id="backupFile" accept=".json" data-chg="backupFile" hidden>
      </div>
      <p class="hint" style="margin-top:8px">Restoring adds and replaces items with the same domain or marketplace; nothing else is deleted.</p>
    </div>
    <div class="section">
      <h2>Delete everything</h2>
      <p style="max-width:65ch">Removes every domain, marketplace, history entry and setting kept by this app. Marketplaces themselves are not touched.</p>
      <div class="grid2" style="margin-top:12px;align-items:end">
        <label class="f"><span>Type DELETE to confirm</span><input id="wipeWord" autocomplete="off"></label>
        <div><button type="button" class="btn go" data-act="wipe">Delete everything</button></div>
      </div>
    </div>
  </div></section>`;
}

function optCurrency(el) {
  const v = el.value.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(v)) { A.toast("Use a three-letter code such as USD.", "error"); el.value = S().settings.currency || "USD"; return; }
  A.saveSettings({ currency: v });
  A.toast("Saved.");
}
function optBlocked(el) {
  const lines = el.value.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
  const keys = [], bad = [];
  for (const l of lines) { const k = domainKey(l); if (k) keys.push(k); else bad.push(l); }
  A.saveSettings({ blocked: [...new Set(keys)] });
  if (bad.length) A.toast(`Not domain names, left out: ${bad.join(", ")}`, "error");
  else A.toast("Saved.");
  A.render();
}

async function backupSave() {
  const done = A.busy("Collecting your data…");
  try {
    const tpl = {};
    for (const p of S().profiles) {
      if (!p.tplParts) continue;
      const b = await A.templateBytes(p).catch(() => null);
      if (b) tpl[p.id] = base64FromBytes(b);
    }
    const data = {
      app: "domain-listing-builder", version: 1, saved: new Date().toISOString(),
      settings: S().settings, domains: A.domainList(), profiles: S().profiles, sent: S().sent, history: S().history, templates: tpl,
    };
    done();
    const r = await saveFile(`Listing builder backup ${localDate()}.json`, JSON.stringify(data));
    if (r === "saved") A.toast("Backup saved.");
  } catch (e) { done(); A.toast(e.message, "error"); }
}
function backupPick() { document.getElementById("backupFile")?.click(); }
async function backupFile(el) {
  const f = el.files[0];
  if (!f) return;
  let data;
  try {
    data = JSON.parse(new TextDecoder().decode(await readFileBytes(f)));
    if (data.app !== "domain-listing-builder") throw new Error("This isn't a backup from this app.");
  } catch (e) { A.toast(e.message, "error"); return; }
  const ok = await A.confirm(`Restore ${data.domains?.length || 0} domains and ${data.profiles?.length || 0} marketplaces?`, "Restore", false, "Items with the same domain or marketplace are replaced. Nothing else is deleted.");
  if (!ok) return;
  const done = A.busy("Restoring…");
  try {
    if (data.settings) await A.saveSettings(data.settings);
    for (const p of data.profiles || []) {
      const b64 = data.templates?.[p.id];
      const q = { ...p };
      delete q.tplParts;
      await A.saveProfile(q, b64 ? bytesFromBase64(b64) : null);
    }
    for (const [pid, map] of Object.entries(data.sent || {})) { S().sent[pid] = map; await S().store.saveSent(pid, map); }
    for (const h of data.history || []) if (!S().history.some((x) => x.id === h.id)) { S().history.push(h); await S().store.addHistory(h); }
    S().history.sort((a, b) => String(b.iso || "").localeCompare(String(a.iso || "")));
    done();
    await A.commitDomains((data.domains || []).filter((d) => d && d.key).map((d) => ({ key: d.key, after: d })), "restore", true);
    A.toast("Backup restored.");
  } catch (e) { done(); A.toast("Restore stopped: " + e.message, "error"); }
}

async function wipe() {
  if ((document.getElementById("wipeWord")?.value || "").trim() !== "DELETE") { A.toast("Type DELETE first.", "error"); return; }
  if (!(await A.confirm("Delete everything this app keeps?", "Delete everything", true, "This can't be undone. Download a backup first if you may want it back."))) return;
  const done = A.busy("Deleting…");
  const s = S();
  try {
    for (const k of [...s.domains.keys()]) await s.store.deleteDomain(k);
    for (const p of [...s.profiles]) await A.deleteProfile(p.id);
    for (const h of s.history) await s.store.deleteHistory(h.id);
    s.domains.clear(); s.history = []; s.sent = {}; s.undo = []; s.ui.sel.clear();
    await A.saveSettings({ currency: "USD", blocked: [] });
    done();
    A.toast("Everything was deleted.");
    s.ui.tab = "domains";
    A.render();
  } catch (e) { done(); A.toast("Deleting stopped: " + e.message, "error"); A.render(); }
}
