// Domains: the master list, with search, inline bulk changes, an editor and import.
import { esc, showNumber, num, str, domainKey, domainDisplay, localDate, clone } from "../core/util.js";
import { FIELDS, STATUS, SALE_TYPES, fieldLabel, isCustom } from "../core/fields.js";
import { parseCSV } from "../core/csv.js";
import { readXlsx, sheetGrid, writeSimpleXlsx } from "../core/xlsx.js";
import { planImport, mergeImport, gridFromPaste, masterTable } from "../core/master.js";
import { readFileBytes, saveFile } from "../io.js";

let A; // the app

export function init(app) {
  A = app;
  Object.assign(app.ACT, { importOpen, pasteRead, importGo, editDomain, editSave, editDelete, addField, undoLast: () => A.undo(), downloadList, downloadBlank, selAll, selNone, bulkDelete, pickFile });
  Object.assign(app.CHG, { sel, bulkStatus, bulkSale, bulkMk, dstatus, importFile, impTarget, impSheet, impBlank });
  Object.assign(app.INP, { dq });
  app.DROP.import = (files) => readImportFile(files[0]);
}

const S = () => A.S;

function filtered() {
  const { q, status } = S().ui;
  const qq = q.trim().toLowerCase();
  return A.domainList().filter((d) => {
    if (qq && !(d.domain || d.key).toLowerCase().includes(qq) && !(d.notes || "").toLowerCase().includes(qq)) return false;
    if (!status) return true;
    if (status === "noprice") return d.price == null;
    return (d.status || "For sale") === status;
  });
}

function rowHtml(d) {
  const sel = S().ui.sel.has(d.key);
  const goes = S().profiles.filter((p) => A.goesTo(d, p)).map((p) => `<span class="chip on">${esc(p.name)}</span>`).join("");
  const st = d.status || "For sale";
  return `<tr class="${sel ? "sel" : ""}">
    <td><input type="checkbox" data-chg="sel" data-key="${esc(d.key)}" ${sel ? "checked" : ""} aria-label="Select ${esc(d.domain)}"></td>
    <td><button type="button" class="dom" data-act="editDomain" data-key="${esc(d.key)}">${esc(d.domain || d.key)}</button></td>
    <td>${st === "For sale" ? esc(st) : `<span class="chip${STATUS.includes(st) ? "" : " warn"}">${esc(st)}</span>`}</td>
    <td class="n">${d.price == null ? `<span class="red">none</span>` : esc(showNumber(d.price))}</td>
    <td class="n">${esc(showNumber(d.min))}</td>
    <td>${esc(d.sale_type || "")}${d.sale_type ? "" : `<span class="muted">${d.price == null ? "Make offer" : "Buy now or offer"}</span>`}</td>
    <td>${goes || `<span class="muted">none</span>`}</td>
  </tr>`;
}

function counts() {
  const all = [...S().domains.values()];
  return { all: all.length, sale: all.filter((d) => (d.status || "For sale") === "For sale").length, noPrice: all.filter((d) => d.price == null && (d.status || "For sale") === "For sale").length };
}

function bulkBar() {
  const n = S().ui.sel.size;
  if (!n) return "";
  const mk = S().profiles.map((p) => `<option value="${esc(p.id)}|Yes">${esc(p.name)}: always</option><option value="${esc(p.id)}|No">${esc(p.name)}: never</option><option value="${esc(p.id)}|">${esc(p.name)}: as usual</option>`).join("");
  return `<div class="toolbar panel" style="padding:10px 14px">
    <b>${n} selected</b>
    <select data-chg="bulkStatus" aria-label="Set status"><option value="">Set status…</option>${STATUS.map((s) => `<option>${s}</option>`).join("")}</select>
    <select data-chg="bulkSale" aria-label="Set sale type"><option value="">Set sale type…</option><option value="-">Automatic</option>${SALE_TYPES.map((s) => `<option>${s}</option>`).join("")}</select>
    ${mk ? `<select data-chg="bulkMk" aria-label="Marketplace"><option value="">Marketplace…</option>${mk}</select>` : ""}
    <button type="button" class="btn quiet" data-act="bulkDelete">Delete</button>
    <button type="button" class="btn link" data-act="selNone">Clear selection</button>
  </div>`;
}

export function render(app) {
  const s = S();
  if (!s.domains.size) return emptyState();
  const c = counts();
  const list = filtered();
  const u = s.undo[s.undo.length - 1];
  return `
  <section class="band head"><div class="wrap">
    <div class="headrow"><h1>Domains</h1>
      <div class="btns">
        <button type="button" class="btn primary" data-act="importOpen">Add or import</button>
        <button type="button" class="btn" data-act="downloadList">Download list</button>
        ${u ? `<button type="button" class="btn quiet" data-act="undoLast">Undo ${esc(u.label)}</button>` : ""}
      </div>
    </div>
    <div class="nums">
      <div><b class="num">${c.all}</b><span>domains</span></div>
      <div><b class="num">${c.sale}</b><span>for sale</span></div>
      <div><b class="num${c.noPrice ? " red" : ""}">${c.noPrice}</b><span>for sale without a price</span></div>
      <div><b class="num">${s.profiles.length}</b><span>marketplaces</span></div>
    </div>
  </div></section>
  <section class="band"><div class="wrap">
    <div class="toolbar">
      <input type="search" id="dq" data-inp="dq" placeholder="Search domains or notes" value="${esc(s.ui.q)}" aria-label="Search">
      <select id="dstatus" data-chg="dstatus" aria-label="Show">
        <option value="">All statuses</option>${STATUS.map((x) => `<option ${s.ui.status === x ? "selected" : ""}>${x}</option>`).join("")}
        <option value="noprice" ${s.ui.status === "noprice" ? "selected" : ""}>No price</option>
      </select>
      <button type="button" class="btn link" data-act="selAll">Select all shown</button>
      <span class="muted small" id="dcount">${list.length} shown</span>
    </div>
    <div id="bulk">${bulkBar()}</div>
    <div class="scroll"><table class="stack" id="domains-table">
      <thead><tr><th><span class="muted">Pick</span></th><th>Domain</th><th>Status</th><th class="n">Buy now</th><th class="n">Min offer</th><th>Sale type</th><th>Goes to</th></tr></thead>
      <tbody id="dbody">${list.map(rowHtml).join("")}</tbody>
    </table></div>
    ${list.length ? "" : `<p class="muted" style="padding:16px 0">No domains match.</p>`}
  </div></section>`;
}

function emptyState() {
  return `<section class="band head"><div class="wrap"><h1>Start with your domain list</h1>
    <p class="muted" style="margin-top:10px;max-width:60ch">Bring in the spreadsheet or CSV you already keep. The app reads its columns, keeps your prices and statuses, and never deletes anything on import.</p></div></section>
  <section class="band"><div class="wrap empty">
    <div class="drop" data-drop="import">
      <h2>Drop a CSV or Excel file here</h2>
      <p class="muted">Any export works: a Deqo or registrar export, your own sheet, or the blank template below.</p>
      <div class="btns"><button type="button" class="btn primary" data-act="pickFile">Choose a file</button><button type="button" class="btn" data-act="importOpen">Paste domains</button></div>
      <input type="file" id="impFileHidden" accept=".csv,.txt,.xlsx,.xltx" data-chg="importFile" hidden>
    </div>
    <ol class="steps">
      <li><b class="num">1</b><div><b>Import your domains</b><p class="muted">Domain, price, minimum offer, status and any extra columns.</p></div></li>
      <li><b class="num">2</b><div><b>Add your marketplaces</b><p class="muted">Afternic, Sedo, Atom, Saw.com, Deqo, PerfectDomains, Daaz, DomainAgents, Spaceship, Unstoppable Domains, Dynadot, NamePros, DomainEasy, Aftermarket.com, Fruits, Nameshift, NameGulf, Gname and 4.cn are ready to add; any other template can be mapped once.</p></div></li>
      <li><b class="num">3</b><div><b>Download the files</b><p class="muted">One click makes every marketplace's upload file, or only what changed.</p></div></li>
      <li><div></div><div><button type="button" class="btn link" data-act="downloadBlank">Download a blank master template (.xlsx)</button></div></li>
    </ol>
  </div></section>`;
}

/* ---------- list interactions ---------- */
function refreshRows() {
  const list = filtered();
  const body = document.getElementById("dbody");
  if (!body) return A.render();
  body.innerHTML = list.map(rowHtml).join("");
  document.getElementById("dcount").textContent = `${list.length} shown`;
  document.getElementById("bulk").innerHTML = bulkBar();
}
function dq(el) { S().ui.q = el.value; refreshRows(); }
function dstatus(el) { S().ui.status = el.value; refreshRows(); }
function sel(el) {
  const k = el.dataset.key;
  if (el.checked) S().ui.sel.add(k); else S().ui.sel.delete(k);
  el.closest("tr").classList.toggle("sel", el.checked);
  document.getElementById("bulk").innerHTML = bulkBar();
}
function selAll() { for (const d of filtered()) S().ui.sel.add(d.key); refreshRows(); }
function selNone() { S().ui.sel.clear(); refreshRows(); }
function selected() { return [...S().ui.sel].map((k) => S().domains.get(k)).filter(Boolean); }
function bulkStatus(el) {
  if (!el.value) return;
  const v = el.value, list = selected();
  A.commitDomains(list.map((d) => ({ key: d.key, after: { ...clone(d), status: v } })), `status for ${list.length}`);
}
function bulkSale(el) {
  if (!el.value) return;
  const v = el.value === "-" ? "" : el.value, list = selected();
  A.commitDomains(list.map((d) => ({ key: d.key, after: { ...clone(d), sale_type: v } })), `sale type for ${list.length}`);
}
function bulkMk(el) {
  if (!el.value) return;
  const [pid, inc] = el.value.split("|");
  const list = selected();
  A.commitDomains(list.map((d) => {
    const after = clone(d);
    after.mk = after.mk || {};
    after.mk[pid] = { ...(after.mk[pid] || {}), inc };
    return { key: d.key, after };
  }), `marketplace setting for ${list.length}`);
}
async function bulkDelete() {
  const list = selected();
  const ok = await A.confirm(`Delete ${list.length} domain${list.length === 1 ? "" : "s"} from this list?`, "Delete", true,
    "This changes only this app's list, not any marketplace. You can undo it straight after.");
  if (ok) A.commitDomains(list.map((d) => ({ key: d.key, after: null })), `delete of ${list.length}`);
}

/* ---------- editor ---------- */
function editDomain(el) {
  const d = S().domains.get(el.dataset.key);
  if (!d) return;
  const custom = A.customNames();
  const opt = (vals, cur, blank) => (blank != null ? `<option value="">${esc(blank)}</option>` : "") + vals.map((v) => `<option ${v === cur ? "selected" : ""}>${esc(v)}</option>`).join("");
  const st = d.status || "For sale";
  const mk = S().profiles.map((p) => {
    const m = (d.mk && d.mk[p.id]) || {};
    return `<div class="grid2" style="align-items:end;padding:10px 0;border-bottom:1px solid var(--line)">
      <b style="align-self:center">${esc(p.name)}</b>
      <label class="f"><span>Include</span><select id="mi_${esc(p.id)}"><option value="">As usual</option><option value="Yes" ${m.inc === "Yes" ? "selected" : ""}>Always</option><option value="No" ${m.inc === "No" ? "selected" : ""}>Never</option></select></label>
      <label class="f"><span>Price here</span><input id="mp_${esc(p.id)}" inputmode="decimal" value="${esc(m.price ?? "")}" placeholder="Same as list"></label>
      <label class="f"><span>Min offer here</span><input id="mn_${esc(p.id)}" inputmode="decimal" value="${esc(m.min ?? "")}" placeholder="Same as list"></label>
      <label class="f"><span>Listing URL</span><input id="mu_${esc(p.id)}" value="${esc(m.url || "")}" placeholder="https://"></label>
    </div>`;
  }).join("");
  A.modal(`<h2>${esc(d.domain || d.key)}</h2>
    <div class="grid2">
      <label class="f"><span>Domain (as shown on landers)</span><input id="e_domain" value="${esc(d.domain || d.key)}"></label>
      <label class="f"><span>Status</span><select id="e_status">${opt(STATUS.includes(st) ? STATUS : [...STATUS, st], st)}</select></label>
      <label class="f"><span>Buy now price</span><input id="e_price" inputmode="decimal" value="${esc(d.price ?? "")}"></label>
      <label class="f"><span>Minimum offer</span><input id="e_min" inputmode="decimal" value="${esc(d.min ?? "")}"></label>
      <label class="f"><span>Floor price</span><input id="e_floor" inputmode="decimal" value="${esc(d.floor ?? "")}"></label>
      <label class="f"><span>Currency</span><input id="e_currency" maxlength="3" value="${esc(d.currency || "")}" placeholder="${esc(S().settings.currency || "USD")}"></label>
      <label class="f"><span>Sale type</span><select id="e_sale">${opt(SALE_TYPES, d.sale_type || "", "Automatic (from the price)")}</select></label>
      <label class="f"><span>Lease to own</span><select id="e_lto">${opt(["Yes", "No"], d.lto || "", "Not set")}</select></label>
      <label class="f"><span>LTO months</span><input id="e_ltom" inputmode="numeric" value="${esc(d.lto_months ?? "")}"></label>
      <label class="f"><span>Category</span><input id="e_category" value="${esc(d.category || "")}"></label>
    </div>
    <label class="f"><span>Description (use {domain} for the name)</span><textarea id="e_description">${esc(d.description || "")}</textarea></label>
    <label class="f"><span>Notes (only for you)</span><textarea id="e_notes">${esc(d.notes || "")}</textarea></label>
    ${custom.length ? `<div class="grid2" id="e_custom">${custom.map((c, i) => `<label class="f"><span>${esc(c)}</span><input id="x_${i}" data-name="${esc(c)}" value="${esc(d.x?.[c] ?? "")}"></label>`).join("")}</div>` : `<div id="e_custom" class="grid2"></div>`}
    <div class="btns"><button type="button" class="btn link" data-act="addField">Add a field</button></div>
    ${mk ? `<div><h3 style="margin-bottom:6px">Marketplaces</h3>${mk}</div>` : ""}
    <div class="btns"><button type="button" class="btn primary" data-act="editSave" data-key="${esc(d.key)}">Save</button><button type="button" class="btn quiet" data-act="closeModal">Cancel</button><button type="button" class="btn link" data-act="editDelete" data-key="${esc(d.key)}">Delete this domain</button></div>`, { wide: true });
}
function addField() {
  const box = document.getElementById("e_custom");
  const i = box.querySelectorAll("input").length;
  const wrap = document.createElement("div");
  wrap.className = "grid2";
  wrap.style.gridColumn = "1 / -1";
  wrap.innerHTML = `<label class="f"><span>Field name</span><input id="xn_${i}"></label><label class="f"><span>Value</span><input id="xv_${i}" data-newfield="${i}"></label>`;
  box.appendChild(wrap);
  wrap.querySelector("input").focus();
}
function editSave(el) {
  const old = S().domains.get(el.dataset.key);
  const v = (id) => document.getElementById(id)?.value ?? "";
  const text = v("e_domain");
  const key = domainKey(text);
  if (!key) { A.toast(`"${text}" isn't a domain name.`, "error"); return; }
  if (key !== old.key && S().domains.has(key)) { A.toast(`${text} is already in the list.`, "error"); return; }
  const d = clone(old);
  Object.assign(d, {
    key, domain: domainDisplay(text), status: v("e_status"), price: num(v("e_price")), min: num(v("e_min")), floor: num(v("e_floor")),
    currency: str(v("e_currency")).toUpperCase(), sale_type: v("e_sale"), lto: v("e_lto"), lto_months: num(v("e_ltom")),
    category: str(v("e_category")), description: v("e_description").trim(), notes: v("e_notes").trim(),
  });
  d.x = { ...(d.x || {}) };
  for (const inp of document.querySelectorAll("#e_custom input[data-name]")) d.x[inp.dataset.name] = str(inp.value);
  for (const inp of document.querySelectorAll("#e_custom input[data-newfield]")) {
    const name = str(document.getElementById("xn_" + inp.dataset.newfield)?.value);
    if (name) d.x[name] = str(inp.value);
  }
  for (const [k, val] of Object.entries(d.x)) if (val === "") delete d.x[k];
  d.mk = { ...(d.mk || {}) };
  for (const p of S().profiles) {
    const m = { inc: v("mi_" + p.id), price: num(v("mp_" + p.id)), min: num(v("mn_" + p.id)), url: str(v("mu_" + p.id)) };
    if (!m.inc && m.price == null && m.min == null && !m.url) delete d.mk[p.id]; else d.mk[p.id] = m;
  }
  A.closeModal();
  const changes = key === old.key ? [{ key, after: d }] : [{ key: old.key, after: null }, { key, after: d }];
  A.commitDomains(changes, `edit of ${d.domain}`);
}
async function editDelete(el) {
  const d = S().domains.get(el.dataset.key);
  A.closeModal();
  const ok = await A.confirm(`Delete ${d.domain} from this list?`, "Delete", true, "This changes only this app's list, not any marketplace. You can undo it straight after.");
  if (ok) A.commitDomains([{ key: d.key, after: null }], `delete of ${d.domain}`);
}

/* ---------- import ---------- */
let imp = null; // {name, grid, sheets?, wb?, plan, blankClears}
function importOpen() {
  imp = null;
  A.modal(`<h2>Add or import domains</h2>
    <div class="drop" data-drop="import" style="min-height:150px">
      <b>Drop a CSV or Excel file</b>
      <p class="muted small">Or choose one. Columns are matched by their names; you can change any match before importing.</p>
      <div class="btns"><button type="button" class="btn primary" data-act="pickFile">Choose a file</button></div>
      <input type="file" id="impFileHidden" accept=".csv,.txt,.xlsx,.xltx" data-chg="importFile" hidden>
    </div>
    <label class="f"><span>Or paste domains, one per line (a price after the name is read too)</span><textarea id="impPaste" placeholder="example.com, 2500&#10;another.io 900"></textarea></label>
    <div class="btns"><button type="button" class="btn" data-act="pasteRead">Read pasted text</button><button type="button" class="btn quiet" data-act="closeModal">Cancel</button></div>`, { wide: true });
}
function pickFile() { document.getElementById("impFileHidden")?.click(); }
function importFile(el) { if (el.files[0]) readImportFile(el.files[0]); }
async function readImportFile(file) {
  try {
    const bytes = await readFileBytes(file);
    const ext = file.name.split(".").pop().toLowerCase();
    let grid, wb = null;
    if (ext === "xlsx" || ext === "xltx") {
      wb = await readXlsx(bytes);
      const sh = wb.sheets.find((s) => s.state === "visible") || wb.sheets[0];
      grid = sheetGrid(sh, 50000);
      imp = { name: file.name, wb, sheet: sh.name, grid };
    } else if (ext === "xls") {
      throw new Error("Save the file as .xlsx or .csv first.");
    } else {
      const text = new TextDecoder("utf-8").decode(bytes);
      const first = text.split(/\r?\n/)[0] || "";
      const delim = [";", "\t", "|"].find((d) => first.split(d).length > first.split(",").length) || ",";
      grid = parseCSV(text, delim);
      imp = { name: file.name, grid };
    }
    plan();
  } catch (e) { A.toast("Couldn't read that file: " + e.message, "error"); }
}
function pasteRead() {
  const text = document.getElementById("impPaste")?.value || "";
  if (!text.trim()) { A.toast("Paste some domains first."); return; }
  imp = { name: "Pasted text", grid: gridFromPaste(text) };
  plan();
}
function plan() {
  imp.plan = planImport(imp.grid, S().profiles, A.customNames());
  imp.blankClears = false;
  showPlan();
}
function targets() {
  const out = [["", "Ignore this column"]];
  for (const f of FIELDS) out.push([f.id, f.label]);
  const custom = new Set([...A.customNames(), ...imp.plan.cols.filter((c) => isCustom(c.target)).map((c) => c.target.slice(2))]);
  for (const c of custom) out.push(["x:" + c, `Extra field: ${c}`]);
  for (const p of S().profiles) for (const [k, l] of [["inc", "include"], ["price", "price"], ["min", "minimum offer"], ["url", "listing URL"]]) out.push([`mk:${p.id}:${k}`, `${p.name}: ${l}`]);
  return out;
}
function showPlan() {
  let res, err = "";
  try { res = mergeImport(imp.grid, imp.plan, S().domains, { blankClears: imp.blankClears }); }
  catch (e) { err = e.message; }
  const sample = imp.grid.slice(imp.plan.headerRow, imp.plan.headerRow + 3);
  const opts = targets();
  const rows = imp.plan.cols.map((c) => `<tr><td><b>${esc(c.header)}</b></td><td class="muted">${esc(sample.map((r) => r[c.i]).filter((v) => str(v)).slice(0, 2).join(", "))}</td>
    <td><select data-chg="impTarget" data-i="${c.i}" aria-label="Goes to">${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === c.target ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></td></tr>`).join("");
  const sheets = imp.wb && imp.wb.sheets.length > 1 ? `<label class="f" style="max-width:320px"><span>Sheet</span><select data-chg="impSheet">${imp.wb.sheets.map((s) => `<option ${s.name === imp.sheet ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>` : "";
  A.modal(`<h2>Import from ${esc(imp.name)}</h2>
    ${sheets}
    <p class="muted small">${imp.plan.headerRow ? `Column names are on row ${imp.plan.headerRow}.` : "This file has no header row."} Choose where each column goes.</p>
    <div class="scroll"><table class="stack"><thead><tr><th>Column</th><th>Example</th><th>Goes to</th></tr></thead><tbody>${rows}</tbody></table></div>
    <label class="chk"><input type="checkbox" data-chg="impBlank" ${imp.blankClears ? "checked" : ""}> Blank cells clear the saved value (off: blank cells change nothing)</label>
    ${err ? `<p class="warnbox">${esc(err)}</p>` : `<div class="note"><b>Adds ${res.added}, updates ${res.updated}, no change ${res.unchanged}.</b> Nothing is deleted: domains that aren't in this file stay as they are.${res.invalid.length ? `<br><span class="red">${res.invalid.length} line${res.invalid.length === 1 ? " isn't a domain name" : "s aren't domain names"} and will be skipped: ${esc(res.invalid.slice(0, 8).map((x) => x.text || `row ${x.row} (empty)`).join(", "))}${res.invalid.length > 8 ? "…" : ""}</span>` : ""}${res.repeated.length ? `<br>${res.repeated.length} domain${res.repeated.length === 1 ? " appears" : "s appear"} more than once; the last line wins.` : ""}</div>`}
    <div class="btns"><button type="button" class="btn primary" data-act="importGo" ${err || !res.records.length ? "disabled" : ""}>Import ${res ? res.added + res.updated : 0} domain${res && res.added + res.updated === 1 ? "" : "s"}</button><button type="button" class="btn quiet" data-act="closeModal">Cancel</button></div>`, { wide: true });
}
function impTarget(el) { imp.plan.cols.find((c) => c.i === Number(el.dataset.i)).target = el.value; showPlan(); }
function impBlank(el) { imp.blankClears = el.checked; showPlan(); }
function impSheet(el) {
  const sh = imp.wb.sheets.find((s) => s.name === el.value);
  imp.sheet = sh.name;
  imp.grid = sheetGrid(sh, 50000);
  plan();
}
async function importGo() {
  const res = mergeImport(imp.grid, imp.plan, S().domains, { blankClears: imp.blankClears });
  A.closeModal();
  await A.commitDomains(res.records.map((r) => ({ key: r.key, after: r })), `import of ${res.records.length}`);
  A.toast(`Imported: ${res.added} added, ${res.updated} updated.`);
  imp = null;
}

/* ---------- files out ---------- */
async function downloadList() {
  try {
    const { header, rows } = masterTable(A.domainList(), S().profiles);
    const bytes = await writeSimpleXlsx([{ name: "Domains", header, rows }]);
    const r = await saveFile(`Domain list ${localDate()}.xlsx`, bytes);
    if (r === "saved") A.toast("Domain list saved.");
  } catch (e) { A.toast(e.message, "error"); }
}
async function downloadBlank() {
  try {
    const { header } = masterTable([], S().profiles);
    const bytes = await writeSimpleXlsx([{ name: "Domains", header, rows: [] }]);
    const r = await saveFile("Domain list template.xlsx", bytes);
    if (r === "saved") A.toast("Template saved.");
  } catch (e) { A.toast(e.message, "error"); }
}
