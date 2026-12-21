// Export: one row per marketplace with what will go out, checks, take-offs, and the downloads.
import { esc, localDate, str } from "../core/util.js";
import { fieldLabel as fieldName } from "../core/fields.js";
import { buildExport, renderFile, nextSent } from "../core/build.js";
import { saveFile, zipFiles } from "../io.js";

let A;
const S = () => A.S;

export function init(app) {
  A = app;
  Object.assign(app.ACT, { exPreview, exOne, exZip, forgetGone, exPaste, exCopy, exPasteDone, goMarkets: () => { S().ui.tab = "marketplaces"; A.render(); } });
  Object.assign(app.CHG, { exMode, pick, remPick, skipErr, exIssuesOnly });
}

function picked() {
  if (!S().ui.pick) S().ui.pick = new Set(S().profiles.map((p) => p.id));
  return S().ui.pick;
}
function build(p) {
  return buildExport(p, A.domainList(), {
    settings: S().settings, sent: S().sent[p.id] || {}, mode: S().ui.exportMode,
    removals: S().ui.rem[p.id] || new Set(),
  });
}

export function render() {
  const ps = S().profiles;
  if (!ps.length) return `<section class="band head"><div class="wrap"><h1>Export</h1></div></section>
    <section class="band"><div class="wrap"><p style="max-width:60ch">Add a marketplace first: its template tells the app what file to make.</p><div class="btns" style="margin-top:14px"><button type="button" class="btn primary" data-act="goMarkets">Add a marketplace</button></div></div></section>`;
  const mode = S().ui.exportMode;
  const pk = picked();
  const all = ps.map((p) => ({ p, b: build(p) }));
  const files = all.filter(({ p, b }) => pk.has(p.id) && b.rows.length + b.removalRows.length > 0);
  const rows = files.reduce((n, { b }) => n + b.rows.length, 0);
  const look = all.reduce((n, { p, b }) => n + (pk.has(p.id) ? b.counts.warnings : 0), 0);
  return `
  <section class="band head"><div class="wrap">
    <div class="headrow"><h1>Export</h1>
      <div class="btns" role="radiogroup" aria-label="What to include">
        <label class="chk btn ${mode === "all" ? "primary" : "quiet"}"><input type="radio" name="exm" value="all" data-chg="exMode" ${mode === "all" ? "checked" : ""}> Every listing</label>
        <label class="chk btn ${mode === "changes" ? "primary" : "quiet"}"><input type="radio" name="exm" value="changes" data-chg="exMode" ${mode === "changes" ? "checked" : ""}> Only new and changed</label>
      </div>
    </div>
    <div class="nums">
      <div><b class="num">${files.length}</b><span>file${files.length === 1 ? "" : "s"} to make</span></div>
      <div><b class="num">${rows}</b><span>rows</span></div>
      <div><b class="num${look ? " red" : ""}">${look}</b><span>rows need a look</span></div>
    </div>
  </div></section>
  <section class="band"><div class="wrap">
    ${!S().domains.size ? `<p class="warnbox">Your domain list is empty. Import it on the Domains screen.</p>` : ""}
    ${all.map(({ p, b }) => card(p, b)).join("")}
    <div class="sticky"><div class="btns">
      <button type="button" class="btn go" data-act="exZip" ${files.length ? "" : "disabled"}>Download ${files.length} file${files.length === 1 ? "" : "s"} as one .zip</button>
      <span class="muted small" style="align-self:center">Tick or untick marketplaces above. Each file can also be saved on its own.</span>
    </div></div>
  </div></section>`;
}

function card(p, b) {
  const mode = S().ui.exportMode;
  const n = b.rows.length;
  const errs = b.counts.errors;
  const sentBefore = S().sent[p.id] || {};
  const newCount = b.rows.filter((r) => r.isNew).length;
  const cands = p.removal?.enabled ? b.candidates : [];
  const rem = S().ui.rem[p.id] || new Set();
  const gone = !p.removal?.enabled ? b.gone : [];
  return `<article class="mk${n + b.removalRows.length ? "" : " zero"}">
    <div><b class="num">${n}</b><div class="muted small">row${n === 1 ? "" : "s"}${b.removalRows.length ? ` + ${b.removalRows.length} off sale` : ""}</div></div>
    <div>
      <h3>${esc(p.name)}</h3>
      <p class="meta">${p.out === "xlsx" ? "Excel file" : p.out === "paste" ? `Text to paste${p.batch ? `, ${p.batch} lines a time` : ""}` : "CSV file"}${mode === "changes" ? ` · ${newCount} new, ${n - newCount} changed, ${b.skipped.unchanged} unchanged` : ""}${b.skipped.notForSale.length ? ` · ${b.skipped.notForSale.length} not for sale` : ""}${b.skipped.optOut.length ? ` · ${b.skipped.optOut.length} turned off here` : ""}${b.skipped.blocked.length ? ` · ${b.skipped.blocked.length} on your never-export list` : ""}${b.skipped.filtered.length ? ` · ${b.skipped.filtered.length} left out because ${esc(fieldName(p.only.field))} ${p.only.not ? "contains" : "doesn't contain"} “${esc(p.only.text)}”` : ""}</p>
      ${b.counts.warnings ? `<p class="red" style="margin-bottom:8px"><b>${b.counts.warnings} row${b.counts.warnings === 1 ? " needs" : "s need"} a look.</b> They stay in the file; open the preview to see why.</p>` : ""}
      ${errs ? `<div class="warnbox" style="margin-bottom:8px"><b>${errs} row${errs === 1 ? " isn't" : "s aren't"} valid.</b> <label class="chk"><input type="checkbox" data-chg="skipErr" data-pid="${esc(p.id)}" ${S().ui.skipErr[p.id] ? "checked" : ""}> Leave ${errs === 1 ? "it" : "them"} out of the file</label></div>` : ""}
      ${p.notes ? `<p class="note small" style="margin-bottom:10px">${esc(p.notes)}</p>` : ""}
      ${cands.length ? `<details ${rem.size ? "open" : ""} style="margin-bottom:10px"><summary><b>Take off sale on ${esc(p.name)}</b> <span class="muted small">(${cands.length} not for sale${rem.size ? `, ${rem.size} ticked` : ""})</span></summary>
        <p class="hint" style="margin:6px 0">Ticked domains get a row that removes or hides the listing. Nothing is ticked for you.</p>
        <div class="grid2">${cands.map((c) => `<label class="chk"><input type="checkbox" data-chg="remPick" data-pid="${esc(p.id)}" data-key="${esc(c.key)}" ${rem.has(c.key) ? "checked" : ""}> <span>${esc(c.domain)} <span class="muted small">${esc(c.why)}${c.key in sentBefore ? ", in an earlier file" : ""}</span></span></label>`).join("")}</div>
      </details>` : ""}
      ${gone.length ? `<div class="warnbox small" style="margin-bottom:10px">In an earlier ${esc(p.name)} file but not in this one: <b>${esc(gone.map((k) => S().domains.get(k)?.domain || k).join(", "))}</b>. Take ${gone.length === 1 ? "it" : "them"} off by hand on ${esc(p.name)} if needed. <button type="button" class="btn link" data-act="forgetGone" data-pid="${esc(p.id)}">Done, stop reminding me</button></div>` : ""}
      <div class="btns">
        <label class="chk btn quiet"><input type="checkbox" data-chg="pick" data-pid="${esc(p.id)}" ${picked().has(p.id) ? "checked" : ""}> In the .zip</label>
        <button type="button" class="btn" data-act="exPreview" data-pid="${esc(p.id)}" ${n + b.removalRows.length ? "" : "disabled"}>Preview</button>
        ${p.out === "paste" ? `<button type="button" class="btn primary" data-act="exPaste" data-pid="${esc(p.id)}" ${n ? "" : "disabled"}>Show text to paste</button>` : ""}
        <button type="button" class="btn ${p.out === "paste" ? "" : "primary"}" data-act="exOne" data-pid="${esc(p.id)}" ${n + b.removalRows.length ? "" : "disabled"}>Download ${p.out === "paste" ? ".txt" : "this file"}</button>
      </div>
    </div>
  </article>`;
}

function exMode(el) { S().ui.exportMode = el.value; A.render(); }
function pick(el) { const s = picked(); if (el.checked) s.add(el.dataset.pid); else s.delete(el.dataset.pid); A.render(); }
function remPick(el) {
  const pid = el.dataset.pid;
  const s = (S().ui.rem[pid] = S().ui.rem[pid] || new Set());
  if (el.checked) s.add(el.dataset.key); else s.delete(el.dataset.key);
  A.render();
}
function skipErr(el) { S().ui.skipErr[el.dataset.pid] = el.checked; A.render(); }

let previewOnlyIssues = false, previewPid = null;
function exPreview(el) { previewPid = el.dataset.pid; previewOnlyIssues = false; showPreview(); }
function exIssuesOnly(el) { previewOnlyIssues = el.checked; showPreview(); }
function showPreview() {
  const p = A.profileById(previewPid);
  const b = build(p);
  const t = p.template;
  const rows = [...b.rows, ...b.removalRows].filter((r) => !previewOnlyIssues || r.issues.length);
  const shown = rows.slice(0, 400);
  A.modal(`<div class="headrow"><h2>${esc(p.name)}: ${b.rows.length} row${b.rows.length === 1 ? "" : "s"}${b.removalRows.length ? ` + ${b.removalRows.length} off sale` : ""}</h2><button type="button" class="btn quiet" data-act="closeModal">Close</button></div>
    <label class="chk"><input type="checkbox" data-chg="exIssuesOnly" ${previewOnlyIssues ? "checked" : ""}> Only rows that need a look (${b.counts.warnings + b.counts.errors})</label>
    <div class="scroll"><table class="prev"><thead><tr>${t.cols.map((c) => `<th>${esc(c.raw || c.header)}</th>`).join("")}<th>Check</th></tr></thead>
    <tbody>${shown.map((r) => `<tr class="${r.issues.length ? "issue" : ""}">${r.cells.map((v) => `<td>${esc(String(v))}</td>`).join("")}<td>${r.removal ? "<b>Off sale</b>" : r.issues.map((i) => `<div class="${i.level === "error" ? "red" : ""}">${esc(i.msg)}</div>`).join("") || `<span class="muted">OK</span>`}</td></tr>`).join("")}</tbody></table></div>
    ${rows.length > shown.length ? `<p class="muted small">Showing the first ${shown.length} of ${rows.length}.</p>` : ""}`, { wide: true });
}

async function makeFiles(profiles) {
  const out = [];
  for (const p of profiles) {
    const b = build(p);
    if (b.counts.errors && !S().ui.skipErr[p.id]) throw new Error(`${p.name}: ${b.counts.errors} row${b.counts.errors === 1 ? " isn't" : "s aren't"} valid. Fix ${b.counts.errors === 1 ? "it" : "them"} or tick “Leave them out”.`);
    const clean = { ...b, rows: b.rows.filter((r) => !r.issues.some((i) => i.level === "error")) };
    if (!clean.rows.length && !clean.removalRows.length) continue;
    const bytes = p.out === "xlsx" ? await A.templateBytes(p) : null;
    const file = await renderFile(clean, bytes);
    out.push({ p, built: clean, file, sent: nextSent(S().sent[p.id] || {}, clean) });
  }
  return out;
}
async function finish(made) {
  for (const m of made) {
    await A.recordExport(m.p, m.built, m.file.name, S().ui.exportMode, m.sent);
    delete S().ui.rem[m.p.id];
  }
  A.render();
}
async function exOne(el) {
  const p = A.profileById(el.dataset.pid);
  const done = A.busy(`Making the ${p.name} file…`);
  let made;
  try { made = await makeFiles([p]); }
  catch (e) { done(); A.toast(e.message, "error"); return; }
  done();
  if (!made.length) { A.toast(`Nothing to send to ${p.name}.`); return; }
  try {
    const r = await saveFile(made[0].file.name, made[0].file.data);
    if (r !== "saved") { A.toast("Not saved. Nothing was recorded."); return; }
    await finish(made);
    A.toast(`Saved ${made[0].file.name}.`);
  } catch (e) { A.toast(e.message, "error"); }
}
async function exZip() {
  const list = S().profiles.filter((p) => picked().has(p.id));
  const done = A.busy("Making the files…");
  let made, blob;
  try {
    made = await makeFiles(list);
    if (made.length) blob = await zipFiles(made.map((m) => m.file));
  } catch (e) { done(); A.toast(e.message, "error"); return; }
  done();
  if (!made.length) { A.toast("Nothing to send: no marketplace has rows."); return; }
  try {
    const r = await saveFile(`Listings ${localDate()}.zip`, blob);
    if (r !== "saved") { A.toast("Not saved. Nothing was recorded."); return; }
    await finish(made);
    A.toast(`Saved ${made.length} file${made.length === 1 ? "" : "s"} in Listings ${localDate()}.zip.`);
  } catch (e) { A.toast(e.message, "error"); }
}
async function forgetGone(el) {
  const p = A.profileById(el.dataset.pid);
  const b = build(p);
  const sent = { ...(S().sent[p.id] || {}) };
  for (const k of b.gone) delete sent[k];
  S().sent[p.id] = sent;
  try { await S().store.saveSent(p.id, sent); } catch (e) { A.toast(e.message, "error"); }
  A.render();
}

/* ---------- text to paste (sites with a paste box instead of a file upload) ---------- */
let pasteMade = null; // { p, made }
async function exPaste(el) {
  const p = A.profileById(el.dataset.pid);
  let made;
  try { made = (await makeFiles([p]))[0]; } catch (e) { A.toast(e.message, "error"); return; }
  if (!made) { A.toast(`Nothing to send to ${p.name}.`); return; }
  pasteMade = { p, made };
  const bs = made.file.batches;
  A.modal(`<div class="headrow"><h2>${esc(p.name)}: ${made.file.lines.length} line${made.file.lines.length === 1 ? "" : "s"}${bs.length > 1 ? ` in ${bs.length} batches` : ""}</h2><button type="button" class="btn quiet" data-act="closeModal">Close</button></div>
    ${p.notes ? `<p class="note small">${esc(p.notes)}</p>` : ""}
    ${bs.map((t, i) => `<div><div class="headrow" style="margin-bottom:6px"><b>${bs.length > 1 ? `Batch ${i + 1} of ${bs.length}` : "All lines"} <span class="muted small">(${t.split("\n").length} lines)</span></b><button type="button" class="btn" data-act="exCopy" data-i="${i}">Copy</button></div>
      <textarea id="pb${i}" readonly rows="${Math.min(10, t.split("\n").length + 1)}" class="mono" style="font-size:14px">${esc(t)}</textarea></div>`).join("")}
    <div class="btns"><button type="button" class="btn primary" data-act="exPasteDone">I've pasted them: record it</button><button type="button" class="btn quiet" data-act="closeModal">Close without recording</button></div>
    <p class="hint">Recording adds this to History and to change tracking, like a downloaded file.</p>`, { wide: true });
}
async function exCopy(el) {
  const box = document.getElementById("pb" + el.dataset.i);
  if (!box) return;
  try { await navigator.clipboard.writeText(box.value); el.textContent = "Copied"; }
  catch { box.focus(); box.select(); el.textContent = "Selected: press Ctrl+C"; }
}
async function exPasteDone() {
  if (!pasteMade) return;
  const { made } = pasteMade;
  A.closeModal();
  await finish([made]);
  A.toast(`Recorded ${made.file.lines.length} lines for ${made.p.name}.`);
  pasteMade = null;
}
