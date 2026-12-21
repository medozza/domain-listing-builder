// Dashboard: the core fields every marketplace shares, edited in place.
// Required first: domain, minimum offer, buy now price; then sale type, status and lease to own.
import { esc, num, plainNumber, clone } from "../core/util.js";
import { STATUS, SALE_TYPES } from "../core/fields.js";

let A;
const S = () => A.S;
const F = () => (S().ui.dash = S().ui.dash || { filter: "all", q: "" });

export function init(app) {
  A = app;
  Object.assign(app.ACT, { dbFilter, dbFill, dbUndo: () => A.undo() });
  Object.assign(app.CHG, { dbCell });
  Object.assign(app.INP, { dbQ });
}

/** What a row still needs before it can go everywhere. level: "req" (a marketplace refuses it) or "warn". */
export function rowIssues(d, settings = {}) {
  const out = [];
  const st = d.status || "For sale";
  if (!STATUS.includes(st)) out.push({ level: "warn", msg: `Unknown status “${st}”` });
  if (st !== "For sale") return out;
  const explicitBin = d.sale_type === "Buy now" || d.sale_type === "Buy now or offer";
  if (d.min == null && d.sale_type !== "Buy now") out.push({ level: "req", msg: "Min offer missing (Afternic requires it)" });
  if (d.price == null && explicitBin) out.push({ level: "req", msg: "Buy now price missing for a buy-now listing" });
  if (d.min != null && d.min < 20) out.push({ level: "req", msg: "Min offer under $20 (Afternic refuses it)" });
  if (d.price != null && d.price < 95) out.push({ level: "req", msg: "Buy now under $95 (Deqo refuses it)" });
  if (d.price != null && d.min != null && d.min > d.price) out.push({ level: "warn", msg: "Min offer above buy now price" });
  if (d.lto === "Yes" && d.lto_months == null) out.push({ level: "warn", msg: "Lease-to-own months missing" });
  const cur = (d.currency || settings.currency || "USD").toUpperCase();
  if (cur !== "USD") out.push({ level: "warn", msg: `Prices in ${cur}: most marketplaces take USD only` });
  return out;
}

function stats() {
  const all = A.domainList();
  const sale = all.filter((d) => (d.status || "For sale") === "For sale");
  const look = sale.filter((d) => rowIssues(d, S().settings).length);
  return {
    all, sale, look,
    ready: sale.length - look.length,
    noMin: sale.filter((d) => d.min == null && d.sale_type !== "Buy now"),
    noPrice: sale.filter((d) => d.price == null),
  };
}

function shown() {
  const { filter, q } = F();
  const qq = q.trim().toLowerCase();
  const st = S().settings;
  return A.domainList().filter((d) => {
    if (qq && !(d.domain || d.key).toLowerCase().includes(qq)) return false;
    const forSale = (d.status || "For sale") === "For sale";
    if (filter === "sale") return forSale;
    if (filter === "look") return rowIssues(d, st).length > 0;
    if (filter === "nomin") return forSale && d.min == null && d.sale_type !== "Buy now";
    if (filter === "noprice") return forSale && d.price == null;
    if (filter === "off") return !forSale;
    return true;
  });
}

function head() {
  const s = stats();
  const u = S().undo[S().undo.length - 1];
  const f = F().filter;
  const chip = (id, label, n) => `<button type="button" class="btn ${f === id ? "primary" : "quiet"}" data-act="dbFilter" data-f="${id}">${label}${n != null ? ` <span>${n}</span>` : ""}</button>`;
  return `<div class="headrow"><h1>Dashboard</h1>
      <div class="btns">${u ? `<button type="button" class="btn quiet" data-act="dbUndo">Undo ${esc(u.label)}</button>` : ""}</div></div>
    <div class="nums">
      <div><b class="num">${s.sale.length}</b><span>for sale</span></div>
      <div><b class="num">${s.ready}</b><span>ready for every marketplace</span></div>
      <div><b class="num${s.look.length ? " red" : ""}">${s.look.length}</b><span>need a look</span></div>
      <div><b class="num${s.noMin.length ? " red" : ""}">${s.noMin.length}</b><span>without a min offer</span></div>
      <div><b class="num">${s.noPrice.length}</b><span>without a buy now price</span></div>
    </div>
    <div class="btns" style="margin-top:18px" role="group" aria-label="Show">
      ${chip("all", "All", s.all.length)}${chip("sale", "For sale", s.sale.length)}${chip("look", "Need a look", s.look.length)}${chip("nomin", "No min offer", s.noMin.length)}${chip("noprice", "No buy now price", s.noPrice.length)}${chip("off", "Not for sale", s.all.length - s.sale.length)}
    </div>`;
}

const opt = (vals, cur, blank) => (blank != null ? `<option value="">${esc(blank)}</option>` : "") + vals.map((v) => `<option ${v === cur ? "selected" : ""}>${esc(v)}</option>`).join("");

function rowHtml(d) {
  const issues = rowIssues(d, S().settings);
  const st = d.status || "For sale";
  const k = esc(d.key);
  const inp = (f, v, label) => `<input data-chg="dbCell" data-key="${k}" data-f="${f}" inputmode="decimal" value="${esc(v == null ? "" : plainNumber(v))}" aria-label="${label} for ${esc(d.domain)}" class="${f === "min" && v == null && st === "For sale" && d.sale_type !== "Buy now" ? "miss" : ""}">`;
  return `<tr id="dbr-${k}" class="${issues.some((i) => i.level === "req") ? "issue" : ""}">
    <td><button type="button" class="dom" data-act="editDomain" data-key="${k}">${esc(d.domain || d.key)}</button></td>
    <td class="n">${inp("min", d.min, "Minimum offer")}</td>
    <td class="n">${inp("price", d.price, "Buy now price")}</td>
    <td><select data-chg="dbCell" data-key="${k}" data-f="sale_type" aria-label="Sale type for ${esc(d.domain)}">${opt(SALE_TYPES, d.sale_type || "", d.price == null ? "Auto: offers only" : "Auto: buy now + offers")}</select></td>
    <td><select data-chg="dbCell" data-key="${k}" data-f="status" aria-label="Status for ${esc(d.domain)}">${opt(STATUS.includes(st) ? STATUS : [...STATUS, st], st)}</select></td>
    <td><select data-chg="dbCell" data-key="${k}" data-f="lto" aria-label="Lease to own for ${esc(d.domain)}">${opt(["Yes", "No"], d.lto || "", "Not set")}</select></td>
    <td class="n"><input data-chg="dbCell" data-key="${k}" data-f="lto_months" inputmode="numeric" value="${esc(d.lto_months ?? "")}" aria-label="Lease-to-own months for ${esc(d.domain)}" ${d.lto === "Yes" ? "" : "disabled"}></td>
    <td class="chk-cell">${issues.length ? issues.map((i) => `<div class="${i.level === "req" ? "red" : ""}">${esc(i.msg)}</div>`).join("") : `<span class="muted">Ready</span>`}</td>
  </tr>`;
}

export function render() {
  if (!S().domains.size) {
    return `<section class="band head"><div class="wrap"><h1>Dashboard</h1><p class="muted" style="margin-top:10px">Import your domains on the Domains screen first; their prices show up here to edit.</p>
      <div class="btns" style="margin-top:14px"><button type="button" class="btn primary" data-act="tab" data-tab="domains">Go to Domains</button></div></div></section>`;
  }
  const list = shown();
  return `
  <style>
    .dbgrid td{vertical-align:middle;padding:6px 8px}
    .dbgrid input{min-height:40px;padding:6px 8px;text-align:right;max-width:130px}
    .dbgrid input[data-f=lto_months]{max-width:80px}
    .dbgrid select{min-height:40px;padding:6px 8px}
    .dbgrid select[data-f=sale_type]{min-width:205px}
    .dbgrid select[data-f=status]{min-width:115px}
    .dbgrid select[data-f=lto]{min-width:100px}
    .dbgrid input[data-f=min],.dbgrid input[data-f=price]{min-width:96px}
    .dbgrid input.miss{border:2px solid var(--red)}
    .dbgrid tr.issue td{background:light-dark(#fff2f4,#2a1016)}
    .dbgrid .chk-cell{font-size:14px;min-width:200px}
    .dbgrid th.req::after{content:" *";color:var(--red)}
    @media(max-width:600px){.dbgrid input,.dbgrid select{max-width:none}}
  </style>
  <section class="band head"><div class="wrap" id="dbHead">${head()}</div></section>
  <section class="band"><div class="wrap">
    <div class="toolbar">
      <input type="search" id="dbq" data-inp="dbQ" placeholder="Search domains" value="${esc(F().q)}" aria-label="Search domains">
      <span class="muted small" id="dbCount">${list.length} shown</span>
      <span style="flex:1"></span>
      <label class="f" style="flex-direction:row;align-items:center;gap:8px"><span>Fill empty min offers with</span><input id="dbFillVal" inputmode="decimal" placeholder="100" style="max-width:110px"></label>
      <button type="button" class="btn" data-act="dbFill">Fill</button>
    </div>
    <p class="hint" style="margin-bottom:10px"><span class="red">*</span> needed by at least one marketplace. Changes save as you go; Enter moves down a row.</p>
    <div class="scroll"><table class="stack dbgrid" id="dashboard-table">
      <thead><tr><th class="req">Domain</th><th class="n req">Min offer</th><th class="n req">Buy now price</th><th>Sale type</th><th>Status</th><th>Lease to own</th><th class="n">LTO months</th><th>Check</th></tr></thead>
      <tbody id="dbBody">${list.map(rowHtml).join("")}</tbody>
    </table></div>
    ${list.length ? "" : `<p class="muted" style="padding:16px 0">Nothing to show here.</p>`}
  </div></section>`;
}

export function after() {
  const body = document.getElementById("dbBody");
  if (!body) return;
  // Enter moves to the same field one row down, like a spreadsheet
  body.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.target.tagName !== "INPUT") return;
    e.preventDefault();
    const f = e.target.dataset.f;
    e.target.blur();
    const rows = [...body.querySelectorAll("tr")];
    const i = rows.indexOf(e.target.closest("tr"));
    const next = rows.slice(i + 1).map((r) => r.querySelector(`input[data-f="${f}"]:not([disabled])`)).find(Boolean);
    if (next) { next.focus(); next.select(); }
  });
}

function refreshRow(key) {
  const d = S().domains.get(key);
  const tr = document.getElementById("dbr-" + key);
  if (!tr || !d) return;
  const tmp = document.createElement("tbody");
  tmp.innerHTML = rowHtml(d);
  // keep the field the person is in; replace the rest of the row
  const fresh = tmp.firstElementChild;
  tr.className = fresh.className;
  tr.querySelector(".chk-cell").innerHTML = fresh.querySelector(".chk-cell").innerHTML;
  const months = tr.querySelector('input[data-f="lto_months"]');
  months.disabled = d.lto !== "Yes";
  const min = tr.querySelector('input[data-f="min"]');
  min.className = fresh.querySelector('input[data-f="min"]').className;
  const sale = tr.querySelector('select[data-f="sale_type"]');
  if (document.activeElement !== sale) sale.outerHTML = fresh.querySelector('select[data-f="sale_type"]').outerHTML;
}
function refreshHead() {
  const h = document.getElementById("dbHead");
  if (h) h.innerHTML = head();
  A.renderTabs();
}

async function dbCell(el) {
  const d = S().domains.get(el.dataset.key);
  if (!d) return;
  const f = el.dataset.f;
  const after = clone(d);
  if (f === "min" || f === "price" || f === "lto_months") {
    const raw = el.value.trim();
    const v = raw === "" ? null : num(raw);
    if (raw !== "" && v == null) { A.toast(`“${raw}” isn't a number.`, "error"); el.value = d[f] == null ? "" : plainNumber(d[f]); return; }
    if (v != null && v < 0) { A.toast("Prices can't be negative.", "error"); el.value = d[f] == null ? "" : plainNumber(d[f]); return; }
    if (v === d[f] || (v == null && d[f] == null)) return;
    after[f] = v;
    el.value = v == null ? "" : plainNumber(v);
  } else {
    if ((d[f] || "") === el.value) return;
    after[f] = el.value;
  }
  const label = { min: "min offer", price: "buy now price", sale_type: "sale type", status: "status", lto: "lease to own", lto_months: "LTO months" }[f];
  await A.commitDomains([{ key: d.key, after }], `${label} of ${d.domain}`, true, { render: false });
  refreshRow(d.key);
  refreshHead();
}

function dbFilter(el) { F().filter = el.dataset.f; A.render(); }
function dbQ(el) {
  F().q = el.value;
  const list = shown();
  document.getElementById("dbBody").innerHTML = list.map(rowHtml).join("");
  document.getElementById("dbCount").textContent = `${list.length} shown`;
}
async function dbFill() {
  const v = num(document.getElementById("dbFillVal")?.value || "");
  if (v == null || v <= 0) { A.toast("Type the minimum offer to use first, for example 100.", "error"); return; }
  const targets = A.domainList().filter((d) => (d.status || "For sale") === "For sale" && d.min == null && d.sale_type !== "Buy now");
  if (!targets.length) { A.toast("Every domain for sale already has a min offer."); return; }
  const ok = await A.confirm(`Set the min offer to ${plainNumber(v)} on ${targets.length} domain${targets.length === 1 ? "" : "s"}?`, "Fill", false, "Only domains for sale with no min offer change. You can undo it straight after.");
  if (!ok) return;
  await A.commitDomains(targets.map((d) => ({ key: d.key, after: { ...clone(d), min: v } })), `min offer fill on ${targets.length}`);
  A.toast(`Min offer set on ${targets.length} domain${targets.length === 1 ? "" : "s"}.`);
}
