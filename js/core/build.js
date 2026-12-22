// Turns the master list into one marketplace's rows: picks the domains, works out each
// cell from the column rules, checks the result and writes the CSV or XLSX file.
import { FIELD, guessField, isCustom } from "./fields.js";
import { toCSV } from "./csv.js";
import { fillXlsx, writeSimpleXlsx } from "./xlsx.js";
import { hash, num, plainNumber, str, truthy, localDate, safeFileName, norm } from "./util.js";

/** A new profile from an analysed template: every column gets a suggested rule. */
export function newProfile(name, template, customNames = []) {
  const out = template.kind === "xlsx" && !template.saysCsv ? "xlsx" : "csv";
  return {
    id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name, template, out,
    cols: template.cols.map((c) => ruleFor(c, customNames)),
    select: "forsale",
    adjust: { pct: 0, round: "none" },
    currency: "",
    csv: {
      delimiter: template.csv?.delimiter || ",",
      eol: template.csv?.eol || "\r\n",
      bom: template.kind === "csv" ? !!template.csv?.bom : true,
      quoteHeader: !!template.csv?.quoteHeader,
      quoteAll: !!template.csv?.quoteAll,
      trailingNewline: template.csv?.endsWithNewline !== false,
      keepAbove: template.headerRow > 1,
      keepBelow: !!template.subRows?.length,
    },
    fileName: "{name} {date}",
    removal: { enabled: false, cols: {} },
    notes: "",
  };
}

export function ruleFor(col, customNames = []) {
  let field = guessField(col.raw || "", customNames);
  if (!field && !col.raw && col.i === 0) field = "domain";
  if (!field && !col.raw && col.i === 1 && typeof col.sample === "number") field = "price";
  const f = FIELD[field];
  let fmt = "";
  if (f && (f.kind === "money" || f.kind === "number")) fmt = "number";
  const list = col.list || [];
  const yn = list.length === 2 && list.every((v) => /^(y|n)$/i.test(v));
  if (yn) fmt = list.includes("Y") ? "YN" : "";
  return { i: col.i, header: col.raw || col.header, src: field ? "field" : "blank", field, fixed: "", map: {}, fmt, def: "", req: field === "domain", min: null, max: null, maxLen: null, when: "" };
}

/** Re-attach rules after the template was replaced: same header text keeps its rule. */
export function remapRules(oldRules, newTemplate, customNames = []) {
  const byHeader = new Map(oldRules.map((r) => [norm(r.header), r]));
  return newTemplate.cols.map((c) => {
    const old = byHeader.get(norm(c.raw || c.header));
    return old ? { ...old, i: c.i, header: c.raw || c.header } : ruleFor(c, customNames);
  });
}

const round = (n, how) => (n == null ? null : how === "whole" ? Math.round(n) : Math.round(n * 100) / 100);

/** A domain's values as one marketplace sees them (overrides, price adjustment, derived sale type). */
export function effective(d, profile, settings = {}) {
  const mk = (d.mk && d.mk[profile.id]) || {};
  const pct = Number(profile.adjust?.pct) || 0;
  const adj = (v) => (v == null ? null : round(v * (1 + pct / 100), profile.adjust?.round));
  const price = adj(mk.price ?? d.price ?? null);
  const min = adj(mk.min ?? d.min ?? null);
  const floor = adj(d.floor ?? null);
  const sale = d.sale_type || (price != null ? "Buy now or offer" : "Make offer");
  return {
    key: d.key, domain: d.domain || d.key, status: d.status || "For sale",
    price, min, floor, currency: (d.currency || settings.currency || "USD").toUpperCase(),
    sale_type: sale, saleBin: sale !== "Make offer", saleOffer: sale !== "Buy now",
    lto: d.lto || "", lto_months: d.lto_months ?? null,
    lto_term: d.lto === "Yes" ? d.lto_months ?? "" : d.lto === "No" ? 0 : "",
    category: d.category || "", description: d.description || "", notes: d.notes || "",
    listing_url: mk.url || "", x: d.x || {},
    include: mk.inc || "",
  };
}

function fieldValue(e, id) {
  if (isCustom(id)) return e.x[id.slice(2)] ?? "";
  const v = e[id];
  return v == null ? "" : v;
}

export function formatValue(v, fmt) {
  if (v === "" || v == null) return "";
  switch (fmt) {
    case "number": { const n = num(v); return n == null ? String(v) : n; }
    case "integer": { const n = num(v); return n == null ? String(v) : Math.round(n); }
    case "YN": case "yesno": case "YesNo": case "TF": case "10": {
      const t = truthy(v);
      if (t == null) return String(v);
      return { YN: ["Y", "N"], yesno: ["yes", "no"], YesNo: ["Yes", "No"], TF: ["TRUE", "FALSE"], 10: ["1", "0"] }[fmt][t ? 0 : 1];
    }
    case "lower": return String(v).toLowerCase();
    case "upper": return String(v).toUpperCase();
    case "semi": return String(v).split(/\s*[,;|]\s*/).filter(Boolean).join(";");
    case "pipe": return String(v).split(/\s*[,;|]\s*/).filter(Boolean).join("|");
    case "nocomma": return String(v).replace(/\s*,\s*/g, " ").replace(/\s+/g, " ").trim();
    default: return v;
  }
}

/** One cell. Returns a string or a number. */
export function cellValue(rule, e) {
  if (!rule || rule.src === "blank") return "";
  if (rule.when === "bin" && !e.saleBin) return "";
  if (rule.when === "offer" && !e.saleOffer) return "";
  if (rule.when === "lto" && truthy(e.lto) !== true) return "";
  let v = rule.src === "fixed" ? String(rule.fixed ?? "").replace(/\{domain\}/gi, e.domain) : fieldValue(e, rule.field);
  if (typeof v === "string") v = v.replace(/\{domain\}/gi, e.domain);
  const map = rule.map || {};
  if (v !== "" && Object.keys(map).length) {
    const hit = Object.keys(map).find((k) => k.toLowerCase() === String(v).toLowerCase());
    if (hit != null) v = map[hit];
  } else if (v === "" && map[""] != null) v = map[""];
  if ((v === "" || v == null) && rule.def) v = String(rule.def).replace(/\{domain\}/gi, e.domain);
  return formatValue(v, rule.fmt);
}

function checkRow(profile, e, cells) {
  const issues = [];
  const cols = profile.template.cols;
  profile.cols.forEach((r, j) => {
    const v = cells[j];
    const head = str(r.header) || `Column ${j + 1}`;
    const blank = v === "" || v == null;
    if (r.req && blank) issues.push({ level: "warn", msg: `${head} is empty` });
    if (blank) return;
    const list = cols[j]?.list;
    if (list && list.length && !list.includes(String(v))) issues.push({ level: "warn", msg: `${head}: "${v}" is not in the template's list (${list.slice(0, 6).join(", ")}${list.length > 6 ? "…" : ""})` });
    const n = num(v);
    if (r.min != null && r.min !== "" && n != null && n < Number(r.min)) issues.push({ level: "warn", msg: `${head} is below ${r.min}` });
    if (r.max != null && r.max !== "" && n != null && n > Number(r.max)) issues.push({ level: "warn", msg: `${head} is above ${r.max}` });
    if (r.maxLen && String(v).length > Number(r.maxLen)) issues.push({ level: "warn", msg: `${head} is longer than ${r.maxLen} characters` });
  });
  const usesPrice = profile.cols.some((r) => r.src === "field" && r.field === "price");
  // an offers-only domain is fine without a price, unless this file has nowhere to put its minimum offer
  const usesMin = profile.cols.some((r) => r.src === "field" && r.field === "min");
  if (usesPrice && e.price == null && (e.saleBin || !usesMin))
    issues.push({ level: "warn", msg: e.saleBin ? "Buy now listing without a price: the price stays blank" : `No buy now price, and ${profile.name}'s file has no column for a minimum offer: the price stays blank` });
  if (e.price != null && e.min != null && e.min > e.price) issues.push({ level: "warn", msg: "Minimum offer is higher than the buy now price" });
  const usesMoney = profile.cols.some((r) => r.src === "field" && ["price", "min", "floor"].includes(r.field));
  if (profile.currency && usesMoney && e.currency !== profile.currency.toUpperCase())
    issues.push({ level: "warn", msg: `Prices are in ${e.currency}; ${profile.name} takes ${profile.currency.toUpperCase()} only` });
  if (!e.key) issues.push({ level: "error", msg: "Not a valid domain name" });
  return issues;
}

/** Does a domain pass the marketplace's field filter ("only domains whose Registrar contains Dynadot", or with not: true, "doesn't contain")? */
export function passesFilter(d, profile) {
  const o = profile.only;
  if (!o || !o.field || !str(o.text)) return true;
  const v = isCustom(o.field) ? d.x?.[o.field.slice(2)] : d[o.field];
  const has = String(v ?? "").toLowerCase().includes(str(o.text).toLowerCase());
  return o.not ? !has : has;
}

/** Why a domain is left out of a marketplace's file, or "" when it goes in. */
export function leftOut(d, profile, settings = {}) {
  if ((settings.blocked || []).map((x) => x.toLowerCase()).includes(d.key)) return "blocked";
  const e = effective(d, profile, settings);
  if (e.include === "No") return "optOut";
  if (e.include === "Yes") return "";
  if (profile.select !== "all" && e.status !== "For sale") return "notForSale";
  if (!passesFilter(d, profile)) return "filtered";
  return "";
}

/**
 * Build a marketplace's rows.
 * opts: settings, sent (key -> hash of the last file's row), mode ("all" | "changes"), removals (Set of keys)
 */
export function buildExport(profile, domains, opts = {}) {
  const settings = opts.settings || {};
  const sent = opts.sent || {};
  const blocked = new Set((settings.blocked || []).map((s) => s.toLowerCase()));
  const rows = [], skipped = { notForSale: [], optOut: [], blocked: [], filtered: [], unchanged: 0 };
  const included = new Set();
  const candidates = [];
  for (const d of domains) {
    const e = effective(d, profile, settings);
    if (blocked.has(d.key)) { skipped.blocked.push(d.key); continue; }
    if (e.include === "No") { skipped.optOut.push(d.key); candidates.push({ key: d.key, domain: e.domain, why: "Turned off for this marketplace" }); continue; }
    const forSale = e.status === "For sale";
    if (profile.select !== "all" && !forSale && e.include !== "Yes") {
      skipped.notForSale.push(d.key);
      if (passesFilter(d, profile) || d.key in sent) candidates.push({ key: d.key, domain: e.domain, why: e.status });
      continue;
    }
    if (e.include !== "Yes" && !passesFilter(d, profile)) { skipped.filtered.push(d.key); continue; }
    const cells = profile.cols.map((r) => cellValue(r, e));
    const h = hash(cells.map((c) => String(c)).join("\u0001"));
    included.add(d.key);
    if (opts.mode === "changes" && sent[d.key] === h) { skipped.unchanged++; continue; }
    rows.push({ key: d.key, domain: e.domain, cells, hash: h, issues: checkRow(profile, e, cells), isNew: !(d.key in sent) });
  }
  const gone = Object.keys(sent).filter((k) => !included.has(k) && !blocked.has(k));
  // removal rows the person ticked (only for marketplaces whose file can remove a listing)
  const removalRows = [];
  if (profile.removal?.enabled && opts.removals) {
    const byKey = new Map(domains.map((d) => [d.key, d]));
    for (const k of opts.removals) {
      const d = byKey.get(k) || { key: k, domain: k };
      const e = effective(d, profile, settings);
      const domRule = profile.cols.findIndex((r) => r.src === "field" && r.field === "domain");
      const cells = profile.cols.map((r, j) => (j === domRule ? cellValue(r, e) : str(profile.removal.cols?.[j] ?? "")));
      removalRows.push({ key: k, domain: e.domain, cells, removal: true, issues: [] });
    }
  }
  const counts = {
    rows: rows.length, removals: removalRows.length,
    warnings: rows.filter((r) => r.issues.some((i) => i.level === "warn")).length,
    errors: rows.filter((r) => r.issues.some((i) => i.level === "error")).length,
  };
  return { profile, rows, removalRows, skipped, gone, candidates, counts };
}

/** The formats a file can be saved in. "txt" is the CSV text with a .txt name, or one line per domain for paste sites. */
export const FILE_FORMATS = [{ id: "csv", label: "CSV" }, { id: "xlsx", label: "Excel" }, { id: "txt", label: "Text" }];
/** The format this marketplace's file normally has. */
export const ownFormat = (p) => (p.out === "paste" ? "txt" : p.out === "xlsx" ? "xlsx" : p.out === "txt" ? "txt" : "csv");
/** Does saving in this format need the template workbook? */
export const needsTemplate = (p, format) => (format || ownFormat(p)) === "xlsx" && p.template.kind === "xlsx";

/**
 * The upload file for a built export. format ("csv" | "xlsx" | "txt") overrides the marketplace's own.
 * templateBytes is needed when an Excel template is filled in.
 */
export async function renderFile(built, templateBytes, when = new Date(), format = "") {
  const p = built.profile;
  const t = p.template;
  const fmt = format || ownFormat(p);
  const all = [...built.rows.filter((r) => !r.skip), ...built.removalRows];
  const base = safeFileName(String(p.fileName || "{name} {date}").replace(/\{name\}/g, p.name).replace(/\{date\}/g, localDate(when)));
  if (p.out === "paste" && fmt === "txt") {
    // one line per domain for sites with a paste box: no header, no quoting
    const sep = p.csv?.delimiter || ",";
    const clean = (v) => String(typeof v === "number" ? plainNumber(v) : v ?? "").split(sep).join(" ").replace(/[\r\n\t]+/g, " ").trim();
    const lines = all.map((r) => {
      const x = r.cells.map(clean);
      while (x.length > 1 && x[x.length - 1] === "") x.pop();
      return x.join(sep);
    });
    const size = Number(p.batch) > 0 ? Number(p.batch) : lines.length || 1;
    const batches = [];
    for (let i = 0; i < lines.length; i += size) batches.push(lines.slice(i, i + size).join("\n"));
    return { name: base + ".txt", data: lines.join("\r\n") + (lines.length ? "\r\n" : ""), type: "txt", batches, lines };
  }
  if (fmt === "xlsx" && t.kind === "xlsx") {
    if (!templateBytes) throw new Error(`${p.name}: the template file is missing. Upload it again in Marketplaces.`);
    const keep = p.csv?.keepBelow !== false ? (t.subRows?.length || 0) : 0;
    const data = await fillXlsx(templateBytes, { sheet: t.sheet, headerRow: t.headerRow + keep, rows: all.map((r) => r.cells) });
    return { name: base + ".xlsx", data, type: "xlsx" };
  }
  // a paste site's "|" is for its paste box; a CSV or Excel copy uses commas
  const c = p.out === "paste" ? { ...(p.csv || {}), delimiter: ",", eol: "\r\n", trimTrailing: false }
    : p.out === "xlsx" ? { ...(p.csv || {}), bom: false } // some uploaders read a BOM as part of the first column's name
    : p.csv || {};
  const width = t.cols.length;
  const pad = (r) => Array.from({ length: width }, (_, i) => (r[i] == null ? "" : r[i]));
  const header = t.headerRow ? t.cols.map((col) => col.raw) : null;
  const above = c.keepAbove && t.preamble?.length ? t.preamble.map(pad) : [];
  const below = c.keepBelow !== false && t.subRows?.length ? t.subRows.map(pad) : [];
  if (fmt === "xlsx") {
    const rows = [...above, ...(header ? [header] : []), ...below, ...all.map((r) => pad(r.cells))];
    const data = await writeSimpleXlsx([{ name: "Sheet1", rows, headerAt: header ? above.length : -1 }]);
    return { name: base + ".xlsx", data, type: "xlsx" };
  }
  let body = all.map((r) => r.cells.map((v) => (typeof v === "number" ? plainNumber(v) : v)));
  // some uploaders want "domain.com" rather than "domain.com," when the later cells are empty
  if (c.trimTrailing) body = body.map((r) => { const x = [...r]; while (x.length > 1 && (x[x.length - 1] === "" || x[x.length - 1] == null)) x.pop(); return x; });
  body = [...below, ...body];
  let text;
  if (above.length) {
    const top = toCSV(null, above, { delimiter: c.delimiter, eol: c.eol, trailingNewline: true });
    text = (c.bom ? "\ufeff" : "") + top + toCSV(header, body, { delimiter: c.delimiter, eol: c.eol, quote: c.quoteAll ? "all" : "minimal", quoteHeader: c.quoteHeader, trailingNewline: c.trailingNewline });
  } else {
    text = toCSV(header, body, { delimiter: c.delimiter, eol: c.eol, bom: c.bom, quote: c.quoteAll ? "all" : "minimal", quoteHeader: c.quoteHeader, trailingNewline: c.trailingNewline });
  }
  return fmt === "txt" ? { name: base + ".txt", data: text, type: "txt" } : { name: base + ".csv", data: text, type: "csv" };
}

/** The change-tracking map after a file was saved. */
export function nextSent(sent, built) {
  const out = { ...(sent || {}) };
  for (const r of built.rows) out[r.key] = r.hash;
  for (const r of built.removalRows) delete out[r.key];
  return out;
}
