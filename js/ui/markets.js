// Marketplaces: add one from a preset or from its own template file, and set how each column is filled.
import { esc, str, clone, num } from "../core/util.js";
import { FIELDS, FORMATS, STATUS, SALE_TYPES, YES_NO, MARKET_FIELDS, DERIVED_FIELDS, fieldLabel, FIELD } from "../core/fields.js";
import { analyzeTemplate, diffTemplates } from "../core/template.js";
import { newProfile, remapRules, buildExport } from "../core/build.js";
import { PRESETS, presetProfile } from "../core/presets.js";
import { readFileBytes } from "../io.js";

let A;
const S = () => A.S;
const E = () => S().ui.editing; // { p: draft profile, bytes, isNew, dirty, diff, preview }

export function init(app) {
  A = app;
  Object.assign(app.ACT, { addPreset, pickTemplate, editMk, dupMk, removeMk, resetTracking, edSave, edCancel, edReplace, edValues, mapSave, edPreview });
  Object.assign(app.CHG, { tplFile, tplReplace, edName, edSheet, edHeaderRow, colSrc, colFixed, colFmt, colWhen, colDef, colReq, colLim, edSelect, edOnlyField, edOnlyNot, edOnlyText, edAdjust, edRound, edCurrency, edOut, edBatch, edCsv, edFileName, edRemOn, edRemVal, edNotes });
  app.DROP.template = (files) => newFromFile(files[0]);
}

/* ---------- list ---------- */
export function render() {
  if (E()) return editor();
  const ps = S().profiles;
  const have = new Set(ps.map((p) => p.preset).filter(Boolean));
  const last = (pid) => S().history.find((h) => h.pid === pid);
  return `
  <section class="band head"><div class="wrap">
    <div class="headrow"><h1>Marketplaces</h1></div>
    <div class="nums"><div><b class="num">${ps.length}</b><span>set up</span></div></div>
  </div></section>
  <section class="band"><div class="wrap">
    ${ps.length ? ps.map((p) => {
      const h = last(p.id);
      const mapped = p.cols.filter((c) => c.src !== "blank").length;
      const n = A.domainList().filter((d) => A.goesTo(d, p)).length;
      return `<article class="mk">
        <div><b class="num">${n}</b><div class="muted small">domains go here</div></div>
        <div>
          <h3>${esc(p.name)}</h3>
          <p class="meta">${p.out === "xlsx" ? "Excel file" : p.out === "paste" ? `Text to paste${p.batch ? `, ${p.batch} a time` : ""}` : "CSV file"} · ${p.cols.length} columns, ${mapped} filled · template ${esc(p.template.file)}${h ? ` · last file ${esc(h.at)}` : " · no file made yet"}</p>
          <div class="btns">
            <button type="button" class="btn" data-act="editMk" data-id="${esc(p.id)}">Edit columns and rules</button>
            <button type="button" class="btn quiet" data-act="dupMk" data-id="${esc(p.id)}">Duplicate</button>
            ${S().sent[p.id] && Object.keys(S().sent[p.id]).length ? `<button type="button" class="btn quiet" data-act="resetTracking" data-id="${esc(p.id)}">Forget what was sent</button>` : ""}
            <button type="button" class="btn link" data-act="removeMk" data-id="${esc(p.id)}">Remove</button>
          </div>
        </div>
      </article>`;
    }).join("") : `<p class="muted">No marketplaces yet. Add one below.</p>`}
    <div class="section">
      <h2>Add a marketplace</h2>
      <p class="hint">Ready-made, from each marketplace's own template. You can change every column afterwards.</p>
      <div class="presets">
        ${PRESETS.map((x) => `<button type="button" class="preset" data-act="addPreset" data-id="${x.id}" ${have.has(x.id) ? "disabled" : ""}><b>${esc(x.name)}</b><span>${have.has(x.id) ? "Added" : esc(x.blurb)}</span></button>`).join("")}
      </div>
      <div class="drop" data-drop="template" style="margin-top:16px;min-height:140px">
        <b>Another marketplace? Drop its upload template here</b>
        <p class="muted small">CSV, XLSX or XLTX, exactly as the marketplace gives it. The app finds the header row, the columns and any dropdown values.</p>
        <div class="btns"><button type="button" class="btn primary" data-act="pickTemplate">Choose the template file</button></div>
        <input type="file" id="tplFile" accept=".csv,.txt,.xlsx,.xltx" data-chg="tplFile" hidden>
      </div>
    </div>
  </div></section>`;
}

async function addPreset(el) {
  const { profile } = presetProfile(el.dataset.id);
  if (await A.saveProfile(profile)) { A.toast(`${profile.name} added. Check its columns under Edit.`); A.render(); }
}
function pickTemplate() { document.getElementById("tplFile")?.click(); }
function tplFile(el) { if (el.files[0]) newFromFile(el.files[0]); }
async function newFromFile(file) {
  try {
    const bytes = await readFileBytes(file);
    const t = await analyzeTemplate(file.name, bytes);
    const base = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\b(template|sample|bulk|upload|example|file)\b/gi, "").replace(/\s+/g, " ").trim();
    const p = newProfile(base || "New marketplace", t, A.customNames());
    S().ui.editing = { p, bytes, isNew: true, dirty: true, preview: t.preview };
    A.render();
    window.scrollTo(0, 0);
  } catch (e) { A.toast("Couldn't read that template: " + e.message, "error"); }
}
async function editMk(el) {
  const p = clone(A.profileById(el.dataset.id));
  S().ui.editing = { p, bytes: null, isNew: false, dirty: false, preview: null };
  A.render();
  window.scrollTo(0, 0);
  try {
    const bytes = await A.templateBytes(p);
    if (bytes && E() && E().p.id === p.id) {
      const t = await analyzeTemplate(p.template.file, bytes, { sheet: p.template.sheet || undefined, headerRow: p.template.headerRow });
      E().preview = t.preview;
      const box = document.getElementById("tplPreview");
      if (box) box.innerHTML = previewGrid();
    }
  } catch { /* the preview is optional */ }
}
async function dupMk(el) {
  const src = A.profileById(el.dataset.id);
  const p = clone(src);
  p.id = "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  p.name = src.name + " copy";
  delete p.created; delete p.tplParts; delete p.preset;
  let bytes = null;
  try { bytes = await A.templateBytes(src); } catch {}
  if (await A.saveProfile(p, bytes)) { A.toast(`Made ${p.name}.`); A.render(); }
}
async function removeMk(el) {
  const p = A.profileById(el.dataset.id);
  if (await A.confirm(`Remove ${p.name}?`, "Remove", true, "Its column setup, template file and change tracking are deleted. Your domains and history stay.")) {
    await A.deleteProfile(p.id);
    A.render();
  }
}
async function resetTracking(el) {
  const p = A.profileById(el.dataset.id);
  if (!(await A.confirm(`Forget what was sent to ${p.name}?`, "Forget", false, "The next “only new and changed” file will hold every domain again."))) return;
  S().sent[p.id] = {};
  try { await S().store.saveSent(p.id, {}); } catch (e) { A.toast(e.message, "error"); }
  A.render();
}

/* ---------- editor ---------- */
const SRC_OPTS = () => {
  const custom = A.customNames();
  return `<option value="blank">Leave empty</option><option value="fixed">Same value for every domain</option>
    <optgroup label="From your domain list">${FIELDS.map((f) => `<option value="f:${f.id}">${esc(f.label)}</option>`).join("")}</optgroup>
    ${custom.length ? `<optgroup label="Your extra fields">${custom.map((c) => `<option value="f:x:${esc(c)}">${esc(c)}</option>`).join("")}</optgroup>` : ""}
    <optgroup label="Worked out">${DERIVED_FIELDS.map((f) => `<option value="f:${f.id}">${esc(f.label)}</option>`).join("")}</optgroup>
    <optgroup label="Per marketplace">${MARKET_FIELDS.map((f) => `<option value="f:${f.id}">${esc(f.label)}</option>`).join("")}</optgroup>`;
};
function srcValue(r) { return r.src === "field" ? "f:" + r.field : r.src; }
function selOpts(html, value) {
  // mark the current value as selected in a prepared <option> list
  return html.replace(new RegExp(`value="${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/"/g, "&quot;")}"`), `$& selected`);
}

function srcSelect(r) {
  let opts = SRC_OPTS();
  const v = srcValue(r);
  if (!opts.includes(`value="${esc(v)}"`)) opts += `<option value="${esc(v)}">${esc(fieldLabel(r.field))} (no data yet)</option>`;
  return selOpts(opts, v);
}

function colCard(j) {
  const ed = E(), p = ed.p, r = p.cols[j], c = p.template.cols[j];
  const sample = str(c.sample);
  const list = c.list || [];
  const missingField = r.src === "field" && r.field.startsWith("x:") && !A.customNames().includes(r.field.slice(2));
  const hasMap = Object.keys(r.map || {}).length;
  const enumField = r.src === "field" && (["status", "sale_type", "lto", "currency"].includes(r.field) || r.field.startsWith("x:") || list.length);
  return `<div class="col" id="col${j}">
    <div>
      <div class="letter">${esc(c.letter)}</div>
      <div class="hd">${esc(c.raw || c.header)}${!c.raw ? ` <span class="muted small">(no header)</span>` : ""}</div>
      ${sample ? `<div class="muted small">Example: ${esc(sample)}</div>` : ""}
      ${list.length ? `<div class="small" style="margin-top:4px">${list.slice(0, 8).map((v) => `<span class="chip">${esc(v)}</span>`).join("")}${list.length > 8 ? `<span class="muted small">+${list.length - 8} more</span>` : ""}</div>` : ""}
    </div>
    <div class="colctl">
      <label class="f"><span>Filled from</span><select data-chg="colSrc" data-j="${j}">${srcSelect(r)}</select></label>
      ${r.src === "fixed" ? `<label class="f"><span>Value</span><input data-chg="colFixed" data-j="${j}" value="${esc(r.fixed)}" list="ls${j}" placeholder="${esc(sample || "Text, or {domain}")}">${list.length ? `<datalist id="ls${j}">${list.map((v) => `<option value="${esc(v)}">`).join("")}</datalist>` : ""}</label>` : ""}
      ${r.src !== "blank" ? `
        <label class="f"><span>Format</span><select data-chg="colFmt" data-j="${j}">${FORMATS.map((f) => `<option value="${f.id}" ${f.id === (r.fmt || "") ? "selected" : ""}>${esc(f.label)}</option>`).join("")}</select></label>
        <label class="f"><span>Fill for</span><select data-chg="colWhen" data-j="${j}"><option value="">Every domain</option><option value="bin" ${r.when === "bin" ? "selected" : ""}>Buy now listings only</option><option value="offer" ${r.when === "offer" ? "selected" : ""}>Offer listings only</option><option value="lto" ${r.when === "lto" ? "selected" : ""}>Lease-to-own domains only</option></select></label>
        ${r.src === "field" ? `<label class="f"><span>If empty, use</span><input data-chg="colDef" data-j="${j}" value="${esc(r.def || "")}" list="ls${j}"></label>` : ""}
        <label class="chk"><input type="checkbox" data-chg="colReq" data-j="${j}" ${r.req ? "checked" : ""}> Warn when empty</label>
        ${enumField ? `<button type="button" class="btn quiet" data-act="edValues" data-j="${j}">Translate values${hasMap ? ` (${hasMap})` : ""}</button>` : ""}
        <details style="grid-column:1/-1"><summary class="small">Limits</summary><div class="colctl" style="margin-top:8px">
          <label class="f"><span>Lowest number</span><input data-chg="colLim" data-k="min" data-j="${j}" inputmode="decimal" value="${esc(r.min ?? "")}"></label>
          <label class="f"><span>Highest number</span><input data-chg="colLim" data-k="max" data-j="${j}" inputmode="decimal" value="${esc(r.max ?? "")}"></label>
          <label class="f"><span>Most characters</span><input data-chg="colLim" data-k="maxLen" data-j="${j}" inputmode="numeric" value="${esc(r.maxLen ?? "")}"></label>
        </div></details>` : ""}
      ${missingField ? `<p class="red small" style="grid-column:1/-1">No domain has the field “${esc(r.field.slice(2))}” yet, so this column stays empty.</p>` : ""}
    </div>
  </div>`;
}

function previewGrid() {
  const ed = E();
  const rows = ed.preview;
  if (!rows || !rows.length) return `<p class="muted small">Preview of the template file isn't available.</p>`;
  const hr = ed.p.template.headerRow;
  const width = Math.min(12, Math.max(...rows.map((r) => r.length)));
  return `<div class="scroll"><table class="prev"><tbody>${rows.slice(0, hr + 4).map((r, i) => `<tr class="${i + 1 === hr ? "hdr" : ""}"><td class="muted">${i + 1}</td>${Array.from({ length: width }, (_, c) => `<td>${esc(str(r[c]).slice(0, 60))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="hint">Row ${hr || "none"} is the header${ed.p.template.subRows?.length ? `, with ${ed.p.template.subRows.length} row${ed.p.template.subRows.length === 1 ? "" : "s"} of column notes under it` : ""}${ed.p.template.exampleRows ? `; the ${ed.p.template.exampleRows} example row${ed.p.template.exampleRows === 1 ? " below it is" : "s below it are"} left out of your files` : ""}.</p>`;
}

function sampleOutput() {
  const p = E().p;
  const doms = A.domainList();
  if (!doms.length) return `<p class="muted small">Import your domains to see sample rows here.</p>`;
  const b = buildExport(p, doms, { settings: S().settings });
  const rows = b.rows.slice(0, 6);
  if (!rows.length) return `<p class="muted small">No domain goes into this file with these rules.</p>`;
  return `<div class="scroll"><table class="prev"><tbody>
    <tr class="hdr">${p.template.cols.map((c) => `<td>${esc(c.raw || c.header)}</td>`).join("")}</tr>
    ${rows.map((r) => `<tr class="${r.issues.length ? "issue" : ""}">${r.cells.map((v) => `<td>${esc(String(v))}</td>`).join("")}</tr>`).join("")}
  </tbody></table></div><p class="hint">${b.rows.length} domain${b.rows.length === 1 ? "" : "s"} go into this file${b.counts.warnings ? `; <span class="red">${b.counts.warnings} need a look</span> (see Export)` : ""}.</p>`;
}

function editor() {
  const ed = E(), p = ed.p, t = p.template;
  const isX = t.kind === "xlsx";
  const csv = p.csv || {};
  const diff = ed.diff;
  return `
  <section class="band head"><div class="wrap">
    <div class="headrow">
      <div style="flex:1;max-width:520px"><label class="f"><span>Marketplace name</span><input id="edName" data-chg="edName" value="${esc(p.name)}"></label></div>
      <div class="btns"><button type="button" class="btn primary" data-act="edSave">${ed.isNew ? "Add marketplace" : "Save changes"}</button><button type="button" class="btn quiet" data-act="edCancel">Cancel</button></div>
    </div>
  </div></section>
  <section class="band"><div class="wrap">
    ${diff ? `<div class="${diff.same ? "note" : "warnbox"}"><b>New template file read.</b> ${diff.same ? "Same columns as before." : `${diff.added.length ? `New columns: ${esc(diff.added.map((c) => c.raw || c.header).join(", "))}. ` : ""}${diff.removed.length ? `Gone: ${esc(diff.removed.map((c) => c.raw || c.header).join(", "))}. ` : ""}${diff.moved.length ? `Moved: ${esc(diff.moved.map((c) => c.raw || c.header).join(", "))}. ` : ""}Columns with the same name kept their settings; check the new ones.`}</div>` : ""}
    <div class="section" style="margin-top:0">
      <h2>Template</h2>
      <div class="grid2">
        <div><b>${esc(t.file)}</b><p class="muted small">${isX ? "Excel workbook" : "CSV file"}${t.kind === "csv" ? ` · ${t.csv.delimiter === "\t" ? "tab" : `“${esc(t.csv.delimiter)}”`} separated · ${t.csv.eol === "\r\n" ? "Windows" : "Unix"} line endings${t.csv.bom ? " · BOM" : ""}` : ""}</p></div>
        ${isX && t.sheets.length > 1 ? `<label class="f"><span>Sheet</span><select data-chg="edSheet">${t.sheets.map((s) => `<option ${s === t.sheet ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>` : ""}
        <label class="f"><span>Header row (0 = none)</span><input type="number" min="0" max="30" data-chg="edHeaderRow" value="${t.headerRow}"></label>
        <div class="btns" style="align-items:end"><button type="button" class="btn quiet" data-act="edReplace">Replace with a newer template</button><input type="file" id="tplReplace" accept=".csv,.txt,.xlsx,.xltx" data-chg="tplReplace" hidden></div>
      </div>
      ${t.notes?.length ? `<p class="warnbox small" style="margin-top:10px">${t.notes.map(esc).join(" ")}</p>` : ""}
      <div id="tplPreview" style="margin-top:12px">${previewGrid()}</div>
    </div>
    <div class="section">
      <h2>Columns</h2>
      <p class="hint">Each column of the template, and where its value comes from. Blank cells are left blank.</p>
      ${p.cols.map((_, j) => colCard(j)).join("")}
    </div>
    <div class="section">
      <h2>Which domains</h2>
      <div class="grid2">
        <label class="chk"><input type="radio" name="sel" value="forsale" data-chg="edSelect" ${p.select !== "all" ? "checked" : ""}> Only domains for sale</label>
        <label class="chk"><input type="radio" name="sel" value="all" data-chg="edSelect" ${p.select === "all" ? "checked" : ""}> Every domain (for portfolio tools)</label>
      </div>
      <div class="grid2" style="margin-top:10px;align-items:end">
        <label class="f"><span>Only domains whose…</span><select data-chg="edOnlyField"><option value="">(any domain: no filter)</option>${[...FIELDS.filter((f) => f.id !== "domain").map((f) => [f.id, f.label]), ...A.customNames().map((c) => ["x:" + c, c])].map(([v, l]) => `<option value="${esc(v)}" ${p.only?.field === v ? "selected" : ""}>${esc(l)}</option>`).join("")}${p.only?.field && p.only.field.startsWith("x:") && !A.customNames().includes(p.only.field.slice(2)) ? `<option value="${esc(p.only.field)}" selected>${esc(p.only.field.slice(2))} (no data yet)</option>` : ""}</select></label>
        <label class="f"><span>…</span><select data-chg="edOnlyNot"><option value="">contains</option><option value="1" ${p.only?.not ? "selected" : ""}>doesn't contain</option></select></label>
        <label class="f"><span>this text</span><input data-chg="edOnlyText" value="${esc(p.only?.text || "")}" placeholder="e.g. Dynadot"></label>
      </div>
      <p class="hint">A domain's own “Always” or “Never” for this marketplace wins over these rules.</p>
      <div class="grid2" style="margin-top:10px">
        <label class="f"><span>Change prices by %</span><input type="number" step="0.5" data-chg="edAdjust" value="${esc(p.adjust?.pct || 0)}"></label>
        <label class="f"><span>Rounding</span><select data-chg="edRound"><option value="none">None</option><option value="whole" ${p.adjust?.round === "whole" ? "selected" : ""}>Whole numbers</option></select></label>
        <label class="f"><span>Prices must be in (blank = any)</span><input maxlength="3" data-chg="edCurrency" value="${esc(p.currency || "")}" placeholder="USD"></label>
      </div>
    </div>
    <div class="section">
      <h2>File</h2>
      <div class="grid2">
        <label class="f"><span>File type</span><select data-chg="edOut"><option value="csv">CSV</option>${isX ? `<option value="xlsx" ${p.out === "xlsx" ? "selected" : ""}>Excel (the template filled in)</option>` : ""}<option value="paste" ${p.out === "paste" ? "selected" : ""}>Text to paste (for sites with a paste box)</option></select></label>
        ${p.out === "paste" ? `<label class="f"><span>Lines per batch (0 = all)</span><input type="number" min="0" data-chg="edBatch" value="${esc(p.batch ?? 0)}"></label>` : ""}
        <label class="f"><span>File name ({name}, {date})</span><input data-chg="edFileName" value="${esc(p.fileName || "{name} {date}")}"></label>
      </div>
      ${isX && t.saysCsv && p.out === "xlsx" ? `<p class="warnbox small" style="margin-top:10px">The template's own instructions say to upload a CSV.</p>` : ""}
      ${p.out === "paste" ? `<div class="grid2" style="margin-top:10px">
        <label class="f"><span>Between fields on a line</span><select data-chg="edCsv" data-k="delimiter">${[["|", "| (pipe)"], [",", "Comma"], [";", "Semicolon"], ["\t", "Tab"], [" ", "Space"]].map(([v, l]) => `<option value="${esc(v)}" ${(csv.delimiter || ",") === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <p class="hint" style="align-self:end">No header and no quotes. Empty fields at the end of a line are dropped.</p>
      </div>` : ""}
      ${p.out === "csv" ? `<div class="grid2" style="margin-top:10px">
        <label class="f"><span>Separator</span><select data-chg="edCsv" data-k="delimiter">${[[",", "Comma"], [";", "Semicolon"], ["\t", "Tab"], ["|", "Pipe"]].map(([v, l]) => `<option value="${esc(v)}" ${csv.delimiter === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <label class="f"><span>Line endings</span><select data-chg="edCsv" data-k="eol"><option value="crlf" ${csv.eol === "\r\n" ? "selected" : ""}>Windows (CRLF)</option><option value="lf" ${csv.eol === "\n" ? "selected" : ""}>Unix (LF)</option></select></label>
        <label class="chk"><input type="checkbox" data-chg="edCsv" data-k="bom" ${csv.bom ? "checked" : ""}> Start with a BOM (helps Excel show accents; some uploaders reject it)</label>
        <label class="chk"><input type="checkbox" data-chg="edCsv" data-k="trailingNewline" ${csv.trailingNewline !== false ? "checked" : ""}> End with a line break</label>
        <label class="chk"><input type="checkbox" data-chg="edCsv" data-k="trimTrailing" ${csv.trimTrailing ? "checked" : ""}> Drop empty cells at the end of a row</label>
        <label class="chk"><input type="checkbox" data-chg="edCsv" data-k="quoteAll" ${csv.quoteAll ? "checked" : ""}> Put quotes around every cell</label>
        ${t.headerRow > 1 ? `<label class="chk"><input type="checkbox" data-chg="edCsv" data-k="keepAbove" ${csv.keepAbove ? "checked" : ""}> Keep the template's lines above the header</label>` : ""}
        ${t.subRows?.length ? `<label class="chk"><input type="checkbox" data-chg="edCsv" data-k="keepBelow" ${csv.keepBelow !== false ? "checked" : ""}> Keep the template's ${t.subRows.length === 1 ? "row" : `${t.subRows.length} rows`} under the header (column notes)</label>` : ""}
      </div>` : ""}
    </div>
    <div class="section">
      <h2>Taking a domain off sale</h2>
      <label class="chk"><input type="checkbox" data-chg="edRemOn" ${p.removal?.enabled ? "checked" : ""}> This marketplace's file can take a listing off sale</label>
      ${p.removal?.enabled ? `<p class="hint">On the Export screen you can tick domains that are no longer for sale; each gets a row with its domain and these values. Leave a box empty to leave that cell empty.</p>
        <div class="grid2" style="margin-top:8px">${p.template.cols.map((c, j) => p.cols[j].field === "domain" && p.cols[j].src === "field" ? "" : `<label class="f"><span>${esc(c.raw || c.header)}</span><input data-chg="edRemVal" data-j="${j}" value="${esc(p.removal.cols?.[j] ?? "")}" list="ls${j}"></label>`).join("")}</div>` : ""}
    </div>
    <div class="section">
      <h2>Upload notes</h2>
      <label class="f"><span>Shown on the Export screen next to this marketplace</span><textarea data-chg="edNotes">${esc(p.notes || "")}</textarea></label>
    </div>
    <div class="section">
      <div class="headrow"><h2>Sample from your list</h2><button type="button" class="btn quiet" data-act="edPreview">Refresh</button></div>
      <div id="edSample" style="margin-top:10px">${sampleOutput()}</div>
    </div>
    <div class="sticky"><div class="btns"><button type="button" class="btn primary" data-act="edSave">${ed.isNew ? "Add marketplace" : "Save changes"}</button><button type="button" class="btn quiet" data-act="edCancel">Cancel</button></div></div>
  </div></section>`;
}

const touch = (redrawCol) => {
  E().dirty = true;
  if (redrawCol != null) {
    const el = document.getElementById("col" + redrawCol);
    if (el) el.outerHTML = colCard(redrawCol);
  }
  const s = document.getElementById("edSample");
  if (s) s.innerHTML = sampleOutput();
};
const rule = (el) => E().p.cols[Number(el.dataset.j)];
function edName(el) { E().p.name = el.value.trim() || E().p.name; touch(); }
function colSrc(el) {
  const r = rule(el), v = el.value;
  if (v === "blank" || v === "fixed") { r.src = v; r.field = ""; }
  else {
    r.src = "field"; r.field = v.slice(2);
    const f = FIELD[r.field];
    if (f && (f.kind === "money" || f.kind === "number") && !r.fmt) r.fmt = "number";
  }
  touch(Number(el.dataset.j));
}
function colFixed(el) { rule(el).fixed = el.value; touch(); }
function colFmt(el) { rule(el).fmt = el.value; touch(); }
function colWhen(el) { rule(el).when = el.value; touch(); }
function colDef(el) { rule(el).def = el.value; touch(); }
function colReq(el) { rule(el).req = el.checked; touch(); }
function colLim(el) { const v = el.value.trim(); rule(el)[el.dataset.k] = v === "" ? null : num(v); touch(); }
function edSelect(el) { E().p.select = el.value; touch(); }
function edOnlyField(el) { E().p.only = { ...(E().p.only || {}), field: el.value }; touch(); }
function edOnlyNot(el) { E().p.only = { ...(E().p.only || {}), not: !!el.value }; touch(); }
function edOnlyText(el) { E().p.only = { ...(E().p.only || {}), text: el.value.trim() }; touch(); }
function edAdjust(el) { E().p.adjust = { ...(E().p.adjust || {}), pct: num(el.value) || 0 }; touch(); }
function edRound(el) { E().p.adjust = { ...(E().p.adjust || {}), round: el.value }; touch(); }
function edCurrency(el) { E().p.currency = el.value.trim().toUpperCase(); touch(); }
function edOut(el) { E().p.out = el.value; E().dirty = true; A.render(); }
function edBatch(el) { E().p.batch = Math.max(0, Number(el.value) || 0); touch(); }
function edFileName(el) { E().p.fileName = el.value.trim() || "{name} {date}"; touch(); }
function edCsv(el) {
  const k = el.dataset.k, c = (E().p.csv = { ...(E().p.csv || {}) });
  if (k === "eol") c.eol = el.value === "lf" ? "\n" : "\r\n";
  else if (el.type === "checkbox") c[k] = el.checked;
  else c[k] = el.value;
  touch();
}
function edRemOn(el) { E().p.removal = { ...(E().p.removal || { cols: {} }), enabled: el.checked }; E().dirty = true; A.render(); }
function edRemVal(el) { const r = E().p.removal; r.cols = { ...(r.cols || {}) }; if (el.value.trim()) r.cols[el.dataset.j] = el.value.trim(); else delete r.cols[el.dataset.j]; touch(); }
function edNotes(el) { E().p.notes = el.value; touch(); }
function edPreview() { touch(); }

async function reanalyze(opts) {
  const ed = E();
  const bytes = ed.bytes || (await A.templateBytes(ed.p).catch(() => null));
  if (!bytes) { A.toast("The template file isn't available. Use “Replace with a newer template” to upload it again.", "error"); A.render(); return; }
  const t = await analyzeTemplate(ed.p.template.file, bytes, opts);
  ed.p.cols = remapRules(ed.p.cols, t, A.customNames());
  ed.preview = t.preview;
  delete t.preview;
  ed.p.template = t;
  ed.dirty = true;
  A.render();
}
async function edSheet(el) { try { await reanalyze({ sheet: el.value }); } catch (e) { A.toast(e.message, "error"); } }
async function edHeaderRow(el) { try { await reanalyze({ sheet: E().p.template.sheet || undefined, headerRow: Math.max(0, Number(el.value) || 0) }); } catch (e) { A.toast(e.message, "error"); } }
function edReplace() { document.getElementById("tplReplace")?.click(); }
async function tplReplace(el) {
  const file = el.files[0];
  if (!file) return;
  try {
    const ed = E();
    const bytes = await readFileBytes(file);
    const t = await analyzeTemplate(file.name, bytes);
    ed.diff = diffTemplates(ed.p.template, t);
    ed.p.cols = remapRules(ed.p.cols, t, A.customNames());
    ed.preview = t.preview;
    delete t.preview;
    ed.p.template = t;
    ed.bytes = bytes;
    if (t.kind !== "xlsx") ed.p.out = "csv";
    ed.dirty = true;
    A.render();
  } catch (e) { A.toast("Couldn't read that template: " + e.message, "error"); }
}

/* value translation for one column */
function edValues(el) {
  const j = Number(el.dataset.j);
  const r = E().p.cols[j], c = E().p.template.cols[j];
  let ours = [];
  if (r.field === "status") ours = STATUS;
  else if (r.field === "sale_type") ours = SALE_TYPES;
  else if (r.field === "lto") ours = YES_NO;
  else {
    const vals = new Set();
    for (const d of A.domainList()) {
      const v = r.field.startsWith("x:") ? d.x?.[r.field.slice(2)] : r.field === "currency" ? d.currency || S().settings.currency : d[r.field];
      if (v != null && v !== "") vals.add(String(v));
      if (vals.size >= 40) break;
    }
    ours = [...vals];
  }
  for (const k of Object.keys(r.map || {})) if (k && !ours.includes(k)) ours.push(k);
  const list = c.list || [];
  A.modal(`<h2>Translate values for ${esc(c.raw || c.header)}</h2>
    <p class="muted small">Left: the value in your list (${esc(fieldLabel(r.field))}). Right: what ${esc(E().p.name)} expects. Leave the right side empty to send the value unchanged.</p>
    ${list.length ? `<p class="small">The template allows: ${list.map((v) => `<span class="chip">${esc(v)}</span>`).join("")}</p>` : ""}
    <div class="grid2" id="mapRows">${ours.map((v, i) => `<label class="f"><span>${esc(v)}</span><input data-from="${esc(v)}" id="mv${i}" value="${esc(r.map?.[v] ?? "")}" list="mapList"></label>`).join("") || `<p class="muted">No values in your list yet.</p>`}</div>
    <datalist id="mapList">${list.map((v) => `<option value="${esc(v)}">`).join("")}</datalist>
    <div class="btns"><button type="button" class="btn primary" data-act="mapSave" data-j="${j}">Save</button><button type="button" class="btn quiet" data-act="closeModal">Cancel</button></div>`);
}
function mapSave(el) {
  const j = Number(el.dataset.j);
  const map = {};
  for (const inp of document.querySelectorAll("#mapRows input[data-from]")) if (inp.value.trim()) map[inp.dataset.from] = inp.value.trim();
  E().p.cols[j].map = map;
  A.closeModal();
  touch(j);
}

async function edSave() {
  const ed = E();
  if (!ed.p.name.trim()) { A.toast("Give the marketplace a name.", "error"); return; }
  if (!ed.p.cols.some((r) => r.src === "field" && r.field === "domain")) { A.toast("One column has to be filled from Domain.", "error"); return; }
  const ok = await A.saveProfile(ed.p, ed.bytes);
  if (!ok) return;
  A.toast(`${ed.p.name} saved.`);
  S().ui.editing = null;
  A.render();
  window.scrollTo(0, 0);
}
async function edCancel() {
  if (E().dirty && !(await A.confirm("Leave without saving?", "Leave", true))) return;
  S().ui.editing = null;
  A.render();
  window.scrollTo(0, 0);
}
