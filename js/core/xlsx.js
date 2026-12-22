// Minimal XLSX reader and writer built on JSZip and the DOM's XML parser.
// It fills a marketplace's own workbook in place (keeping its sheets, styles,
// dropdowns, comments and instructions) instead of re-creating the file, so the
// upload looks exactly like the template the marketplace handed out.

const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PNS = "http://schemas.openxmlformats.org/package/2006/relationships";
const X14 = "http://schemas.microsoft.com/office/spreadsheetml/2009/9/main";
const XM = "http://schemas.microsoft.com/office/excel/2006/main";
const XMLNS = "http://www.w3.org/XML/1998/namespace";
const DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const Zip = () => {
  const Z = globalThis.JSZip;
  if (!Z) throw new Error("The ZIP library did not load. Check your connection and reload the page.");
  return Z;
};
const parseXml = (s) => new DOMParser().parseFromString(s, "application/xml");
const serialize = (doc) => {
  const s = new XMLSerializer().serializeToString(doc);
  return s.startsWith("<?xml") ? s : DECL + s;
};
const kids = (el, ns, name) => Array.from(el.childNodes).filter((n) => n.nodeType === 1 && n.localName === name && (!ns || n.namespaceURI === ns));
const all = (el, ns, name) => Array.from(el.getElementsByTagNameNS(ns, name));
const rid = (el) => el.getAttributeNS(RNS, "id") || el.getAttribute("r:id");

export function colLetter(i) {
  let s = "";
  i += 1;
  while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
  return s;
}
export function colIndex(letters) {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
function splitRef(ref) {
  const m = /^\$?([A-Z]+)\$?(\d+)$/i.exec(ref.trim());
  return m ? { c: colIndex(m[1]), r: Number(m[2]) } : null;
}
function parseRange(ref) {
  const [a, b] = ref.replace(/^.*!/, "").split(":");
  const p = splitRef(a);
  const q = b ? splitRef(b) : p;
  if (!p || !q) return null;
  return { c1: Math.min(p.c, q.c), c2: Math.max(p.c, q.c), r1: Math.min(p.r, q.r), r2: Math.max(p.r, q.r) };
}
function resolvePath(base, target) {
  if (target.startsWith("/")) return target.slice(1);
  const parts = base.split("/").slice(0, -1);
  for (const seg of target.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== ".") parts.push(seg);
  }
  return parts.join("/");
}
const relsPath = (p) => {
  const i = p.lastIndexOf("/");
  return p.slice(0, i + 1) + "_rels/" + p.slice(i + 1) + ".rels";
};
async function readRels(zip, partPath) {
  const f = zip.file(relsPath(partPath));
  if (!f) return [];
  const doc = parseXml(await f.async("string"));
  return all(doc, PNS, "Relationship").map((r) => ({
    id: r.getAttribute("Id"), type: r.getAttribute("Type") || "", target: r.getAttribute("Target") || "",
    path: r.getAttribute("TargetMode") === "External" ? null : resolvePath(partPath, r.getAttribute("Target") || ""),
  }));
}

function sstText(si) {
  // text of <t> under <si> or <si><r>, ignoring phonetic runs
  let s = "";
  for (const t of all(si, NS, "t")) {
    const p = t.parentNode;
    if (p.localName === "si" || p.localName === "is" || p.localName === "r") s += t.textContent;
  }
  return s;
}

/** Read a workbook: sheets with their cell values, and list-type dropdowns per sheet. */
export async function readXlsx(bytes) {
  const zip = await Zip().loadAsync(bytes);
  const rootRels = await readRels(zip, "");
  const wbRel = rootRels.find((r) => r.type.endsWith("/officeDocument"));
  const wbPath = wbRel ? wbRel.path : "xl/workbook.xml";
  if (!zip.file(wbPath)) throw new Error("This file is not an Excel workbook (.xlsx).");
  const wbDoc = parseXml(await zip.file(wbPath).async("string"));
  const wbRels = await readRels(zip, wbPath);
  const sstRel = wbRels.find((r) => r.type.endsWith("/sharedStrings"));
  let sst = [];
  if (sstRel && zip.file(sstRel.path)) {
    const sdoc = parseXml(await zip.file(sstRel.path).async("string"));
    sst = all(sdoc, NS, "si").map(sstText);
  }
  const defined = {};
  for (const dn of all(wbDoc, NS, "definedName")) defined[dn.getAttribute("name")] = dn.textContent;

  const sheets = [];
  for (const s of all(wbDoc, NS, "sheet")) {
    const rel = wbRels.find((r) => r.id === rid(s));
    if (!rel || !zip.file(rel.path)) continue;
    const doc = parseXml(await zip.file(rel.path).async("string"));
    const rows = new Map();
    for (const row of all(doc, NS, "row")) {
      const r = Number(row.getAttribute("r"));
      const arr = [];
      let next = 0;
      for (const c of kids(row, NS, "c")) {
        const ref = c.getAttribute("r");
        const col = ref ? splitRef(ref).c : next;
        next = col + 1;
        const t = c.getAttribute("t") || "n";
        const v = kids(c, NS, "v")[0];
        let val = null;
        if (t === "s") val = v ? sst[Number(v.textContent)] ?? "" : "";
        else if (t === "inlineStr") { const is = kids(c, NS, "is")[0]; val = is ? sstText(is) : ""; }
        else if (t === "b") val = v ? v.textContent === "1" : null;
        else if (t === "str" || t === "e") val = v ? v.textContent : "";
        else if (v) { const n = Number(v.textContent); val = Number.isFinite(n) ? n : v.textContent; }
        if (val !== null && val !== "") arr[col] = val;
      }
      if (arr.length) rows.set(r, arr);
    }
    sheets.push({ name: s.getAttribute("name"), path: rel.path, state: s.getAttribute("state") || "visible", rows, doc });
  }

  // dropdown lists (classic and Excel 2010 extLst forms)
  const listFrom = (f) => {
    f = (f || "").trim();
    if (!f) return null;
    if (f.startsWith('"')) return f.replace(/^"|"$/g, "").split(",").map((x) => x.trim()).filter(Boolean);
    if (defined[f]) f = defined[f];
    const m = /^(?:'?([^'!]+)'?!)?(\$?[A-Z]+\$?\d+(?::\$?[A-Z]+\$?\d+)?)$/i.exec(f);
    if (!m) return null;
    const sh = m[1] ? sheets.find((x) => x.name === m[1]) : null;
    const rg = parseRange(m[2]);
    if (!sh || !rg) return null;
    const out = [];
    for (let r = rg.r1; r <= rg.r2 && out.length < 500; r++)
      for (let c = rg.c1; c <= rg.c2; c++) {
        const v = sh.rows.get(r)?.[c];
        if (v != null && v !== "") out.push(String(v));
      }
    return out;
  };
  for (const sh of sheets) {
    sh.lists = [];
    for (const dv of all(sh.doc, NS, "dataValidation")) {
      if (dv.getAttribute("type") !== "list") continue;
      const list = listFrom(kids(dv, NS, "formula1")[0]?.textContent);
      if (!list) continue;
      for (const ref of (dv.getAttribute("sqref") || "").split(/\s+/).filter(Boolean)) {
        const rg = parseRange(ref);
        if (rg) sh.lists.push({ ...rg, list });
      }
    }
    for (const dv of all(sh.doc, X14, "dataValidation")) {
      if (dv.getAttribute("type") !== "list") continue;
      const f1 = all(dv, X14, "formula1")[0];
      const list = listFrom(f1 ? all(f1, XM, "f")[0]?.textContent : "");
      const sq = all(dv, XM, "sqref")[0]?.textContent || "";
      if (!list) continue;
      for (const ref of sq.split(/\s+/).filter(Boolean)) {
        const rg = parseRange(ref);
        if (rg) sh.lists.push({ ...rg, list });
      }
    }
    sh.hasTable = (await readRels(zip, sh.path)).some((r) => r.type.endsWith("/table"));
    delete sh.doc;
  }
  return { sheets };
}

/** Sheet rows as a dense array of arrays from row 1 to the last used row (up to maxRows). */
export function sheetGrid(sheet, maxRows = Infinity) {
  const last = Math.min(Math.max(0, ...sheet.rows.keys()), maxRows);
  const out = [];
  for (let r = 1; r <= last; r++) {
    const src = sheet.rows.get(r) || [];
    out.push(Array.from({ length: src.length }, (_, i) => (src[i] == null ? "" : src[i])));
  }
  return out;
}

const cleanXml = (s) => String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, "");

/**
 * Fill a template workbook. Rows below the header row are removed (the template's examples)
 * and the given rows are written in their place, reusing each column's example-row style.
 * cells: values per row, in column order; numbers are written as numbers.
 */
export async function fillXlsx(bytes, { sheet: sheetName, headerRow, rows }) {
  const zip = await Zip().loadAsync(bytes);
  const rootRels = await readRels(zip, "");
  const wbPath = rootRels.find((r) => r.type.endsWith("/officeDocument"))?.path || "xl/workbook.xml";
  const wbDoc = parseXml(await zip.file(wbPath).async("string"));
  const wbRels = await readRels(zip, wbPath);
  const sEl = all(wbDoc, NS, "sheet").find((s) => s.getAttribute("name") === sheetName);
  if (!sEl) throw new Error(`The template has no sheet called "${sheetName}".`);
  const sheetPath = wbRels.find((r) => r.id === rid(sEl))?.path;
  const doc = parseXml(await zip.file(sheetPath).async("string"));
  const sheetData = all(doc, NS, "sheetData")[0];
  const prefix = sheetData.prefix ? sheetData.prefix + ":" : "";
  const mk = (name) => doc.createElementNS(NS, prefix + name);

  // remember the example row's cell styles, then drop every row below the header
  const styleByCol = {};
  const textCol = {}; // columns whose example cell holds text: numbers are written as text there too
  let rowAttrs = null;
  let width = 0;
  for (const row of kids(sheetData, NS, "row")) {
    const r = Number(row.getAttribute("r"));
    for (const c of kids(row, NS, "c")) {
      const col = splitRef(c.getAttribute("r") || "A1").c;
      if (r <= headerRow && c.getAttribute("t")) width = Math.max(width, col + 1);
      if (r === headerRow + 1 && c.getAttribute("s") && styleByCol[col] == null) styleByCol[col] = c.getAttribute("s");
      if (r === headerRow + 1 && ["s", "inlineStr", "str"].includes(c.getAttribute("t") || "")) textCol[col] = true;
    }
    if (r === headerRow + 1) rowAttrs = row.getAttributeNS("http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac", "dyDescent");
    if (r > headerRow) sheetData.removeChild(row);
  }

  // shared strings: reuse what is there, append the rest
  let sstRel = wbRels.find((r) => r.type.endsWith("/sharedStrings"));
  let sstDoc;
  if (sstRel && zip.file(sstRel.path)) sstDoc = parseXml(await zip.file(sstRel.path).async("string"));
  else {
    sstDoc = parseXml(`${DECL}<sst xmlns="${NS}" count="0" uniqueCount="0"/>`);
    const relDoc = parseXml(await zip.file(relsPath(wbPath)).async("string"));
    const ids = all(relDoc, PNS, "Relationship").map((r) => r.getAttribute("Id"));
    let n = ids.length + 1;
    while (ids.includes("rId" + n)) n++;
    const rel = relDoc.createElementNS(PNS, "Relationship");
    rel.setAttribute("Id", "rId" + n);
    rel.setAttribute("Type", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings");
    rel.setAttribute("Target", "sharedStrings.xml");
    relDoc.documentElement.appendChild(rel);
    zip.file(relsPath(wbPath), serialize(relDoc));
    const ctDoc = parseXml(await zip.file("[Content_Types].xml").async("string"));
    const ov = ctDoc.createElementNS("http://schemas.openxmlformats.org/package/2006/content-types", "Override");
    ov.setAttribute("PartName", "/" + resolvePath(wbPath, "sharedStrings.xml"));
    ov.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml");
    ctDoc.documentElement.appendChild(ov);
    zip.file("[Content_Types].xml", serialize(ctDoc));
    sstRel = { path: resolvePath(wbPath, "sharedStrings.xml") };
  }
  const sstRoot = sstDoc.documentElement;
  const sp = sstRoot.prefix ? sstRoot.prefix + ":" : "";
  const sis = all(sstDoc, NS, "si");
  const index = new Map();
  sis.forEach((si, i) => { const t = sstText(si); if (!index.has(t)) index.set(t, i); });
  let uniq = sis.length, used = 0;
  const sIdx = (text) => {
    used++;
    if (index.has(text)) return index.get(text);
    const si = sstDoc.createElementNS(NS, sp + "si");
    const t = sstDoc.createElementNS(NS, sp + "t");
    if (/^\s|\s$/.test(text)) t.setAttributeNS(XMLNS, "xml:space", "preserve");
    t.appendChild(sstDoc.createTextNode(text));
    si.appendChild(t);
    sstRoot.appendChild(si);
    index.set(text, uniq);
    return uniq++;
  };

  let lastRow = headerRow, lastCol = Math.max(width - 1, 0);
  rows.forEach((vals, i) => {
    const r = headerRow + 1 + i;
    const row = mk("row");
    row.setAttribute("r", String(r));
    if (rowAttrs) row.setAttributeNS("http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac", "x14ac:dyDescent", rowAttrs);
    vals.forEach((v, col) => {
      if (v == null || v === "") return;
      const c = mk("c");
      c.setAttribute("r", colLetter(col) + r);
      if (styleByCol[col] != null) c.setAttribute("s", styleByCol[col]);
      const ve = mk("v");
      if (typeof v === "number" && Number.isFinite(v) && !textCol[col]) ve.appendChild(doc.createTextNode(String(v)));
      else {
        const text = typeof v === "number" ? (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100)) : cleanXml(v);
        c.setAttribute("t", "s");
        ve.appendChild(doc.createTextNode(String(sIdx(text))));
      }
      c.appendChild(ve);
      row.appendChild(c);
      lastCol = Math.max(lastCol, col);
    });
    sheetData.appendChild(row);
    lastRow = r;
  });
  const prevCount = Number(sstRoot.getAttribute("count") || 0);
  sstRoot.setAttribute("count", String(prevCount + used));
  sstRoot.setAttribute("uniqueCount", String(uniq));
  zip.file(sstRel.path, serialize(sstDoc));

  const span = `A1:${colLetter(lastCol)}${Math.max(lastRow, 1)}`;
  const dim = all(doc, NS, "dimension")[0];
  if (dim) dim.setAttribute("ref", span);
  const af = kids(doc.documentElement, NS, "autoFilter")[0];
  if (af && headerRow) af.setAttribute("ref", `A${headerRow}:${colLetter(lastCol)}${Math.max(lastRow, headerRow + 1)}`);
  zip.file(sheetPath, serialize(doc));

  // tables on this sheet grow or shrink with the data
  for (const rel of (await readRels(zip, sheetPath)).filter((r) => r.type.endsWith("/table"))) {
    const f = zip.file(rel.path);
    if (!f) continue;
    const tdoc = parseXml(await f.async("string"));
    const ref = parseRange(tdoc.documentElement.getAttribute("ref") || "A1:A2");
    const nref = `${colLetter(ref.c1)}${ref.r1}:${colLetter(ref.c2)}${Math.max(lastRow, ref.r1 + 1)}`;
    tdoc.documentElement.setAttribute("ref", nref);
    const taf = all(tdoc, NS, "autoFilter")[0];
    if (taf) taf.setAttribute("ref", nref);
    zip.file(rel.path, serialize(tdoc));
  }

  // the calculation chain may point at removed cells; Excel rebuilds it when missing
  const cc = wbRels.find((r) => r.type.endsWith("/calcChain"));
  if (cc) {
    zip.remove(cc.path);
    const relDoc = parseXml(await zip.file(relsPath(wbPath)).async("string"));
    for (const r of all(relDoc, PNS, "Relationship")) if (r.getAttribute("Type").endsWith("/calcChain")) r.parentNode.removeChild(r);
    zip.file(relsPath(wbPath), serialize(relDoc));
    const ctDoc = parseXml(await zip.file("[Content_Types].xml").async("string"));
    for (const o of Array.from(ctDoc.documentElement.childNodes)) if (o.nodeType === 1 && /calcChain/.test(o.getAttribute("PartName") || "")) ctDoc.documentElement.removeChild(o);
    zip.file("[Content_Types].xml", serialize(ctDoc));
  }
  // an Excel template (.xltx) becomes an ordinary workbook (.xlsx)
  const ct = await zip.file("[Content_Types].xml").async("string");
  if (ct.includes("spreadsheetml.template.main+xml")) zip.file("[Content_Types].xml", ct.replace("spreadsheetml.template.main+xml", "spreadsheetml.sheet.main+xml"));
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

const x = (s) => cleanXml(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A fresh, plain workbook. Each sheet: { name, header?, rows, headerAt? }; headerAt is the row index to bold and freeze (-1 = none). */
export async function writeSimpleXlsx(sheets) {
  const zip = new (Zip())();
  zip.file("[Content_Types].xml", `${DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`);
  zip.file("_rels/.rels", `${DECL}<Relationships xmlns="${PNS}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file("xl/workbook.xml", `${DECL}<workbook xmlns="${NS}" xmlns:r="${RNS}"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `${DECL}<Relationships xmlns="${PNS}">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file("xl/styles.xml", `${DECL}<styleSheet xmlns="${NS}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  sheets.forEach((s, i) => {
    const all = s.header ? [s.header, ...s.rows] : s.rows;
    const headerAt = s.headerAt ?? (s.header ? 0 : -1);
    const ncol = Math.max(1, ...all.map((r) => r.length));
    const widths = Array.from({ length: ncol }, (_, c) => Math.min(60, Math.max(10, ...all.slice(0, 200).map((r) => String(r[c] ?? "").length + 2))));
    const rowsXml = all.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
      if (v == null || v === "") return "";
      const ref = colLetter(ci) + (ri + 1);
      const st = ri === headerAt ? ' s="1"' : "";
      return typeof v === "number" && Number.isFinite(v)
        ? `<c r="${ref}"${st}><v>${v}</v></c>`
        : `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
    }).join("")}</row>`).join("");
    zip.file(`xl/worksheets/sheet${i + 1}.xml`, `${DECL}<worksheet xmlns="${NS}" xmlns:r="${RNS}"><dimension ref="A1:${colLetter(ncol - 1)}${all.length}"/><sheetViews><sheetView workbookViewId="0"${i === 0 ? ' tabSelected="1"' : ""}>${headerAt >= 0 ? `<pane ySplit="${headerAt + 1}" topLeftCell="A${headerAt + 2}" activePane="bottomLeft" state="frozen"/>` : ""}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${widths.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${rowsXml}</sheetData></worksheet>`);
  });
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
