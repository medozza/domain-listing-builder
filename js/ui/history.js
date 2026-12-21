// History: every file the app made, with the domains in it.
import { esc } from "../core/util.js";

let A;
const S = () => A.S;

export function init(app) {
  A = app;
  Object.assign(app.ACT, { histOpen, histDelete });
}

export function render() {
  const h = S().history;
  const last = h[0];
  return `
  <section class="band head"><div class="wrap">
    <h1>History</h1>
    <div class="nums">
      <div><b class="num">${h.length}</b><span>file${h.length === 1 ? "" : "s"} made</span></div>
      <div><b class="num">${h.reduce((n, x) => n + (x.rows || 0), 0)}</b><span>rows sent</span></div>
    </div>
    ${last ? `<p class="muted" style="margin-top:12px">Last file: ${esc(last.file)} on ${esc(last.at)}.</p>` : ""}
  </div></section>
  <section class="band"><div class="wrap">
    ${h.length ? `<div class="scroll"><table class="stack" id="history-table"><thead><tr><th>When</th><th>Marketplace</th><th class="n">Rows</th><th class="n">Off sale</th><th>What</th><th>File</th></tr></thead><tbody>
      ${h.map((x) => `<tr><td>${esc(x.at)}</td><td><button type="button" class="dom" data-act="histOpen" data-id="${esc(x.id)}">${esc(x.name)}</button></td><td class="n">${x.rows}</td><td class="n">${x.removals || ""}</td><td>${x.mode === "changes" ? "New and changed" : "Every listing"}</td><td class="small">${esc(x.file)}</td></tr>`).join("")}
    </tbody></table></div>` : `<p class="muted">No files yet. They are listed here once you save them on the Export screen.</p>`}
  </div></section>`;
}

function histOpen(el) {
  const x = S().history.find((h) => h.id === el.dataset.id);
  if (!x) return;
  A.modal(`<h2>${esc(x.name)}, ${esc(x.at)}</h2>
    <p><b>${esc(x.file)}</b> · ${x.mode === "changes" ? "new and changed only" : "every listing"}${x.warnings ? ` · ${x.warnings} row${x.warnings === 1 ? "" : "s"} needed a look` : ""}</p>
    <div><h3 style="margin-bottom:6px">${x.rows} domain${x.rows === 1 ? "" : "s"}</h3><p class="small">${esc((x.domains || []).join(", ")) || "None"}</p></div>
    ${x.removed?.length ? `<div><h3 style="margin-bottom:6px">Taken off sale</h3><p class="small">${esc(x.removed.join(", "))}</p></div>` : ""}
    <div class="btns"><button type="button" class="btn quiet" data-act="closeModal">Close</button><button type="button" class="btn link" data-act="histDelete" data-id="${esc(x.id)}">Delete this entry</button></div>`);
}
async function histDelete(el) {
  const id = el.dataset.id;
  A.closeModal();
  if (!(await A.confirm("Delete this history entry?", "Delete", true, "Only the record goes; change tracking for the marketplace stays as it is."))) return;
  S().history = S().history.filter((h) => h.id !== id);
  try { await S().store.deleteHistory(id); } catch (e) { A.toast(e.message, "error"); }
  A.render();
}
