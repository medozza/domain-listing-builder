// The master domain list: reading it from a spreadsheet or pasted text, merging it
// into what is already saved (never deleting anything), and writing it back out.
import { dropBlankRows, parseCSV } from "./csv.js";
import { FIELDS, FIELD, guessField, isCustom, customId, toStatus, toSaleType } from "./fields.js";
import { detectHeaderRow, subRowsAfter } from "./template.js";
import { domainKey, domainDisplay, num, str, truthy, norm } from "./util.js";

const PER_MK = { include: "inc", price: "price", "minimum offer": "min", "listing url": "url" };

/**
 * Work out how a grid maps onto the master list.
 * Returns { headerRow, cols: [{i, header, target}] } where target is a field id,
 * "x:Name" (a custom field), "mk:<profileId>:<inc|price|min|url>", or "" (ignored).
 */
export function planImport(grid, profiles = [], customNames = []) {
  let headerRow = detectHeaderRow(grid);
  const header = headerRow ? grid[headerRow - 1] : [];
  const width = Math.max(header.length, ...grid.slice(headerRow, headerRow + 50).map((r) => r.length), 1);
  const cols = [];
  for (let i = 0; i < width; i++) {
    const h = str(header[i]);
    let target = "";
    if (headerRow) {
      const m = /^(.+?)\s*:\s*(include|price|minimum offer|listing url)$/i.exec(h);
      const p = m && profiles.find((x) => norm(x.name) === norm(m[1]));
      if (p) target = `mk:${p.id}:${PER_MK[m[2].toLowerCase()]}`;
      else target = guessField(h, customNames) || (h ? customId(h) : "");
    } else {
      target = i === 0 ? "domain" : i === 1 ? "price" : "";
    }
    cols.push({ i, header: h || `Column ${i + 1}`, target });
  }
  // one column per field: later duplicates become custom fields
  const seen = new Set();
  for (const c of cols) {
    if (!c.target || isCustom(c.target) || c.target.startsWith("mk:")) continue;
    if (seen.has(c.target)) c.target = c.header ? customId(c.header) : "";
    seen.add(c.target);
  }
  // a second header row of column notes (NamePros' exports) is not data
  return { headerRow, cols, skip: subRowsAfter(grid, headerRow).length };
}

function convert(field, v) {
  switch (field) {
    case "status": return toStatus(v);
    case "sale_type": return toSaleType(v);
    case "price": case "min": case "floor": case "lto_months": return num(v);
    case "currency": { const s = str(v).toUpperCase(); return /^[A-Z]{3}$/.test(s) ? s : ""; }
    case "lto": { const t = truthy(v); return t == null ? "" : t ? "Yes" : "No"; }
    default: return str(v);
  }
}

/**
 * Merge rows into the saved list. existing: Map key -> domain record.
 * opts.blankClears: a blank cell clears the saved value (default: blank keeps it).
 * Returns { records: changed or new records, added, updated, unchanged, invalid: [{row, text}], repeated: [keys] }.
 */
export function mergeImport(grid, plan, existing, opts = {}) {
  const domCol = plan.cols.find((c) => c.target === "domain");
  if (!domCol) throw new Error("Choose which column holds the domain names.");
  const out = new Map(), seen = new Set();
  const res = { added: 0, updated: 0, unchanged: 0, invalid: [], repeated: [] };
  const skip = plan.skip || 0;
  const rows = grid.slice(plan.headerRow + skip);
  rows.forEach((row, n) => {
    const text = str(row[domCol.i]);
    if (!text && row.every((c) => !str(c))) return;
    if (/^#/.test(text)) return;
    const key = domainKey(text);
    if (!key) { res.invalid.push({ row: plan.headerRow + skip + n + 1, text }); return; }
    if (seen.has(key)) res.repeated.push(key);
    const base = out.get(key) || structuredClone(existing.get(key) || { key, domain: domainDisplay(text), x: {}, mk: {} });
    base.domain = domainDisplay(text) || base.domain;
    for (const c of plan.cols) {
      if (!c.target || c.target === "domain") continue;
      const raw = row[c.i];
      const blank = str(raw) === "";
      if (blank && !opts.blankClears) continue;
      if (c.target.startsWith("mk:")) {
        const [, pid, k] = c.target.split(":");
        base.mk = base.mk || {};
        base.mk[pid] = { ...(base.mk[pid] || {}) };
        if (k === "inc") { const t = truthy(raw); base.mk[pid].inc = t == null ? "" : t ? "Yes" : "No"; }
        else if (k === "url") base.mk[pid].url = str(raw);
        else base.mk[pid][k] = num(raw);
      } else if (isCustom(c.target)) {
        base.x = { ...(base.x || {}), [c.target.slice(2)]: str(raw) };
      } else {
        base[c.target] = convert(c.target, raw);
      }
    }
    seen.add(key);
    if (JSON.stringify(base) !== JSON.stringify(existing.get(key))) out.set(key, base); else out.delete(key);
  });
  // counted per domain, so a line that repeats a domain isn't an update of its own
  for (const key of out.keys()) if (existing.has(key)) res.updated++; else res.added++;
  res.unchanged = seen.size - out.size;
  res.records = [...out.values()];
  return res;
}

// A number with a comma for the thousands, such as 1,250 or 1,200,000.
const THOUSANDS = /(?<![\d,.])\d{1,3}(?:,\d{3})+(?![\d,])/g;
const joined = (s) => s.replace(/,/g, "");

/** Rows of a pasted list: cells from a spreadsheet, or lines such as "example.com, 2500". */
export function gridFromPaste(text) {
  // cells copied from a spreadsheet have tabs between them, so a comma is part of the cell
  if (text.includes("\t") && text.includes('"')) return dropBlankRows(parseCSV(text, "\t")).map((row) => row.map(str));
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  return lines.map((line) => {
    if (line.includes("\t")) return line.split("\t").map(str);
    const l = line.trim();
    if (l.includes('"')) return parseCSV(l, l.includes(";") ? ";" : ",")[0].map(str);
    // "a.com,900,100" is a price and a minimum offer. Anywhere else 1,250 is one number, and $1,250 always is.
    const plain = /^[^\s,;]+,\S/.test(l) ? l.replace(/[$€£]\s?\d{1,3}(?:,\d{3})+(?![\d,])/g, joined) : l.replace(THOUSANDS, joined);
    return plain.split(/\s*[,;]\s*|\s{2,}|\s+(?=[\d$€£])/);
  });
}

/** Header and rows for writing the master list to a file. */
export function masterTable(domains, profiles = []) {
  const custom = [...new Set(domains.flatMap((d) => Object.keys(d.x || {})))].sort();
  const header = [...FIELDS.map((f) => f.label), ...custom];
  for (const p of profiles) header.push(`${p.name}: include`, `${p.name}: price`, `${p.name}: minimum offer`, `${p.name}: listing URL`);
  const rows = domains.map((d) => {
    const r = FIELDS.map((f) => (f.id === "domain" ? d.domain || d.key : d[f.id] ?? ""));
    for (const c of custom) r.push(d.x?.[c] ?? "");
    for (const p of profiles) {
      const m = d.mk?.[p.id] || {};
      r.push(m.inc || "", m.price ?? "", m.min ?? "", m.url || "");
    }
    return r;
  });
  return { header, rows };
}

export const FIELD_LIST = FIELDS;
export { FIELD };
