// Reads a marketplace template (CSV, XLSX or XLTX) and works out its layout:
// which row holds the headers, the columns, example rows to remove, dropdown values,
// and how a CSV is written (delimiter, BOM, line endings).
import { detectDialect, parseCSV, dropBlankRows } from "./csv.js";
import { readXlsx, sheetGrid, colLetter } from "./xlsx.js";
import { domainKey, norm, str } from "./util.js";

/** Pick the header row in the first rows of a grid. 0 = the file has no header row. */
export function detectHeaderRow(grid) {
  const top = grid.slice(0, 30);
  const first = top.findIndex((r) => r.some((c) => str(c)));
  if (first < 0) return 0;
  const firstCell = str(top[first].find((c) => str(c)));
  // a file whose first line already holds data (like Atom's) has no header row
  if (domainKey(firstCell)) return 0;
  let best = first, score = -1;
  top.forEach((r, i) => {
    const cells = r.map(str).filter(Boolean);
    if (!cells.length || cells.every((c) => /^#/.test(c))) return;
    const texty = cells.filter((c) => !/^-?[\d.,]+$/.test(c)).length;
    const hasDomain = cells.some((c) => /domain/i.test(c));
    const s = texty * 2 + (hasDomain ? 15 : 0) - (cells.some((c) => domainKey(c)) ? 20 : 0);
    if (s > score) { score = s; best = i; }
  });
  return best + 1;
}

/** Rows straight under the header with an empty first cell, such as NamePros' row of accepted values. */
export function subRowsAfter(grid, headerRow) {
  const out = [];
  if (!headerRow) return out;
  for (let r = headerRow; r < grid.length && out.length < 5; r++) {
    const row = grid[r] || [];
    // a notes row has an empty first cell and no domain name in it (Above.com's exports
    // leave their first column empty on every data row)
    if (str(row[0]) === "" && row.slice(1).some((c) => str(c) !== "") && !row.some((c) => /^[^\s,]+\.[a-z]{2,}$/i.test(str(c)) && domainKey(str(c)))) out.push(row);
    else break;
  }
  return out;
}

function columnsFrom(grid, headerRow, lists = []) {
  const header = headerRow ? grid[headerRow - 1] || [] : [];
  const sub = subRowsAfter(grid, headerRow);
  const examples = dropBlankRows(grid.slice(headerRow + sub.length));
  const width = Math.max(header.length, ...examples.slice(0, 50).map((r) => r.length), 1);
  const cols = [];
  for (let i = 0; i < width; i++) {
    const raw = headerRow ? String(header[i] ?? "") : "";
    const sample = examples.map((r) => r[i]).find((v) => str(v) !== "");
    const list = lists.find((l) => i >= l.c1 && i <= l.c2 && l.r2 > headerRow)?.list || null;
    cols.push({ i, letter: colLetter(i), header: raw || `Column ${colLetter(i)}`, raw, sample: sample == null ? "" : sample, list });
  }
  // trailing columns with no header, no example and no list are padding
  while (cols.length > 1) {
    const c = cols[cols.length - 1];
    if (c.raw.trim() || str(c.sample) || c.list) break;
    cols.pop();
  }
  return { cols, exampleRows: examples.length, subRows: sub };
}

/**
 * Analyse a template file. opts may force a sheet or header row.
 * Returns a plain JSON description (the file's bytes are kept separately).
 */
export async function analyzeTemplate(fileName, bytes, opts = {}) {
  const ext = (fileName.split(".").pop() || "").toLowerCase();
  if (ext === "xls") throw new Error("This is an old .xls file. Open it in Excel and save it as .xlsx, then upload that.");
  if (["csv", "txt", "tsv"].includes(ext)) {
    const text = new TextDecoder("utf-8").decode(bytes);
    const dialect = detectDialect(text);
    const grid = parseCSV(text, dialect.delimiter);
    const headerRow = opts.headerRow ?? detectHeaderRow(grid);
    const { cols, exampleRows, subRows } = columnsFrom(grid, headerRow);
    return {
      file: fileName, kind: "csv", sheet: "", sheets: [], headerRow, cols, exampleRows, subRows,
      preamble: headerRow > 1 ? grid.slice(0, headerRow - 1) : [], csv: dialect,
      preview: grid.slice(0, Math.max(headerRow, 0) + 6), notes: [],
    };
  }
  if (!["xlsx", "xltx", "xlsm"].includes(ext)) throw new Error("Upload the template as a .csv, .xlsx or .xltx file.");
  const wb = await readXlsx(bytes);
  if (!wb.sheets.length) throw new Error("The workbook has no sheets.");
  const pick = opts.sheet
    ? wb.sheets.find((s) => s.name === opts.sheet)
    : wb.sheets.find((s) => s.state === "visible" && sheetGrid(s, 30).some((r) => r.some((c) => /domain/i.test(str(c))))) || wb.sheets[0];
  if (!pick) throw new Error(`No sheet called "${opts.sheet}".`);
  const grid = sheetGrid(pick, 5000);
  const headerRow = opts.headerRow ?? detectHeaderRow(grid);
  const { cols, exampleRows, subRows } = columnsFrom(grid, headerRow, pick.lists);
  const notes = [];
  if (pick.hasTable) notes.push("This sheet uses an Excel table. Check the first file you make from it.");
  // instruction text in the workbook that tells sellers to upload a CSV
  const allText = wb.sheets.flatMap((s) => sheetGrid(s, 80).flat()).map(str).join(" ");
  const saysCsv = /save[^.]{0,60}\bcsv\b|\bcsv\b[^.]{0,40}before upload/i.test(allText);
  return {
    file: fileName, kind: "xlsx", sheet: pick.name, sheets: wb.sheets.map((s) => s.name), headerRow, cols, exampleRows, subRows,
    preamble: headerRow > 1 ? grid.slice(0, headerRow - 1) : [],
    csv: { delimiter: ",", bom: false, eol: "\r\n", quoteHeader: false, endsWithNewline: true },
    saysCsv, preview: grid.slice(0, Math.max(headerRow, 0) + 6), notes,
  };
}

/** Compare two templates' columns by header text. */
export function diffTemplates(oldT, newT) {
  const key = (c) => norm(c.raw || c.header);
  const before = new Map(oldT.cols.map((c) => [key(c), c]));
  const after = new Map(newT.cols.map((c) => [key(c), c]));
  const added = newT.cols.filter((c) => !before.has(key(c)));
  const removed = oldT.cols.filter((c) => !after.has(key(c)));
  const moved = newT.cols.filter((c) => before.has(key(c)) && before.get(key(c)).i !== c.i);
  return { added, removed, moved, same: !added.length && !removed.length && !moved.length };
}
