// CSV reading and writing with full control over delimiter, BOM, line endings and quoting,
// because each marketplace's uploader is picky about these in its own way.

const BOM = "\ufeff";

/** Work out how a CSV file is written: delimiter, BOM, line ending, header quoting. */
export function detectDialect(text) {
  const bom = text.startsWith(BOM);
  const body = bom ? text.slice(1) : text;
  const eol = /\r\n/.test(body) ? "\r\n" : "\n";
  const firstLines = body.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
  const counts = { ",": 0, ";": 0, "\t": 0, "|": 0 };
  for (const d of Object.keys(counts)) {
    const per = firstLines.map((l) => splitLine(l, d).length);
    // a delimiter that gives the same column count (>1) on every line wins
    if (per.length && per.every((n) => n === per[0]) && per[0] > 1) counts[d] = per[0] * 10 + per.length;
    else counts[d] = per.reduce((a, b) => a + (b > 1 ? 1 : 0), 0);
  }
  let delimiter = ",";
  for (const d of Object.keys(counts)) if (counts[d] > counts[delimiter]) delimiter = d;
  const quoteHeader = /^"/.test(firstLines[0] || "");
  // every cell of every data line in quotes, as Above.com's template has it
  const data = firstLines.slice(1);
  const quoteAll = quoteHeader && data.length > 0 && data.every((l) => allQuoted(l, delimiter));
  const endsWithNewline = /\r?\n$/.test(body);
  return { delimiter, bom, eol, quoteHeader, quoteAll, endsWithNewline };
}

function allQuoted(line, d) {
  const esc = d.replace(/[|\\]/g, "\\$&");
  return new RegExp(`^"(?:[^"]|"")*"(?:${esc}"(?:[^"]|"")*")*$`).test(line.trim());
}

function splitLine(line, d) {
  return parseCSV(line, d)[0] || [];
}

/** RFC 4180 parser. Returns an array of rows (arrays of strings). Drops a leading BOM. */
export function parseCSV(text, delimiter = ",") {
  if (text.startsWith(BOM)) text = text.slice(1);
  const rows = [];
  let row = [], cell = "", i = 0, q = false;
  while (i < text.length) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i += 2; continue; }
        q = false; i++; continue;
      }
      cell += c; i++; continue;
    }
    if (c === '"' && cell === "") { q = true; i++; continue; }
    if (c === delimiter) { row.push(cell); cell = ""; i++; continue; }
    if (c === "\r" || c === "\n") {
      row.push(cell); rows.push(row); row = []; cell = "";
      i += c === "\r" && text[i + 1] === "\n" ? 2 : 1;
      continue;
    }
    cell += c; i++;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Rows that hold nothing but empty cells are dropped. */
export const dropBlankRows = (rows) => rows.filter((r) => r.some((c) => String(c ?? "").trim() !== ""));

/**
 * Write CSV. opts: delimiter, eol, bom, quote ("minimal" | "all"), quoteHeader, trailingNewline.
 * header is written as-is (the marketplace's exact header text) when given.
 */
export function toCSV(header, rows, opts = {}) {
  const d = opts.delimiter || ",";
  const eol = opts.eol || "\r\n";
  const all = opts.quote === "all";
  const cell = (v, forceQuote) => {
    const s = v == null ? "" : String(v);
    // quote only when needed, as Excel's "Save as CSV" does
    if (forceQuote || all || s.includes(d) || /["\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  };
  const lines = [];
  if (header && header.length) lines.push(header.map((h) => cell(h, opts.quoteHeader)).join(d));
  for (const r of rows) lines.push(r.map((v) => cell(v, false)).join(d));
  let out = lines.join(eol);
  if (opts.trailingNewline !== false && lines.length) out += eol;
  return (opts.bom ? BOM : "") + out;
}
