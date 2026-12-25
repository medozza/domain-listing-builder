import "./setup.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { parseCSV, toCSV, detectDialect } from "../js/core/csv.js";
import { domainKey, domainDisplay, num } from "../js/core/util.js";
import { analyzeTemplate, diffTemplates } from "../js/core/template.js";
import { planImport, mergeImport, masterTable, gridFromPaste } from "../js/core/master.js";
import { buildExport, renderFile, nextSent, newProfile, remapRules } from "../js/core/build.js";
import { PRESETS, presetProfile } from "../js/core/presets.js";
import { readXlsx, sheetGrid, writeSimpleXlsx } from "../js/core/xlsx.js";
import { rowIssues } from "../js/core/checks.js";

const OUT = new URL("../.test-out/", import.meta.url);
await mkdir(OUT, { recursive: true });
const tpl = async (f) => new Uint8Array(await readFile(new URL(`../templates/${f}`, import.meta.url)));
const b64 = (s) => new Uint8Array(Buffer.from(s, "base64"));

// a small master list covering the cases that matter
const DOMAINS = [
  { key: "agentintranet.com", domain: "AgentIntranet.com", status: "For sale", price: 7500, min: 100, currency: "USD", x: { Strategy: "Sell", Tags: "import-dec-2026", "Estimated Value": "1109" }, mk: {} },
  { key: "jouleos.com", domain: "JouleOS.com", status: "For sale", price: null, min: 500, currency: "USD", x: {}, mk: {} },
  { key: "sandonyx.com", domain: "SandOnyx.com", status: "Dropped", price: 2500, min: 100, x: { "Dropped Date": "11/24/2026" }, mk: {} },
  { key: "zinaty.com", domain: "Zinaty.com", status: "For sale", price: 2500, min: 10, lto: "Yes", lto_months: 24, currency: "USD", description: "Short, easy to say in Arabic and English, for {domain}.", x: {}, mk: {} },
  { key: "maildn.com", domain: "maildn.com", status: "For sale", price: 999, x: {}, mk: {} },
];
const SETTINGS = { currency: "USD", blocked: ["maildn.com"] };

test("CSV reading and writing", () => {
  assert.deepEqual(parseCSV('a,"b,c","d ""e"""\r\n1,2,3\r\n'), [["a", "b,c", 'd "e"'], ["1", "2", "3"]]);
  assert.equal(toCSV(["Domain", " BIN Price"], [["x.com", 10], ["y.com", "a,b"]], { eol: "\r\n" }), 'Domain, BIN Price\r\nx.com,10\r\ny.com,"a,b"\r\n');
  assert.equal(toCSV(null, [["x.com", 1]], { bom: true, eol: "\n" }), "\ufeffx.com,1\n");
  const d = detectDialect('"Domain";"Price"\n"a.com";"1"\n');
  assert.equal(d.delimiter, ";");
  assert.equal(d.quoteHeader, true);
  assert.equal(d.eol, "\n");
});

test("domain names", () => {
  assert.equal(domainKey("https://www.AgentIntranet.com/path"), "agentintranet.com");
  assert.equal(domainKey("MediaMouse.co.uk"), "mediamouse.co.uk");
  assert.equal(domainKey("éxâmplè.com"), "xn--xmpl-boa3bb.com");
  assert.equal(domainKey("not a domain"), "");
  assert.equal(domainKey("bad-.com"), "");
  assert.equal(domainKey("example"), "");
  assert.equal(domainDisplay("www.First-Gen.com"), "First-Gen.com");
  assert.equal(num("$1,299"), 1299);
  assert.equal(num("1299,50"), 1299.5);
  assert.equal(num(""), null);
});

test("templates are read correctly", async () => {
  const af = await analyzeTemplate("a.xlsx", await tpl("afternic-bulk-upload-v4.xlsx"));
  assert.equal(af.sheet, "My List of Domains");
  assert.equal(af.headerRow, 1);
  assert.equal(af.cols.length, 12);
  assert.deepEqual(af.cols[7].list, ["Request Price", "Buy It Now", "Cashparking", "Custom Lander"]);
  assert.equal(af.saysCsv, true);
  const saw = await analyzeTemplate("s.xltx", await tpl("saw.xltx"));
  assert.equal(saw.headerRow, 8);
  assert.equal(saw.cols[1].raw, " Brokered (Y | N)");
  const atom = await analyzeTemplate("atom.csv", await tpl("atom.csv"));
  assert.equal(atom.headerRow, 0);
  assert.equal(atom.cols.length, 2);
  const sedo = await analyzeTemplate("sedo.xlsx", await tpl("sedo-domain-importer.xlsx"));
  assert.equal(sedo.exampleRows, 11);
  assert.equal(sedo.saysCsv, false);
  const moved = { ...sedo, cols: [sedo.cols[1], sedo.cols[0], ...sedo.cols.slice(2)].map((c, i) => ({ ...c, i })) };
  const diff = diffTemplates(sedo, moved);
  assert.equal(diff.moved.length, 2);
  assert.equal(diff.added.length, 0);
});

test("importing the Deqo portfolio file into the master list", async () => {
  // DEQO_SAMPLE=path/to/deqo-portfolio-import.csv npm test (the real portfolio file is not in the repository)
  const text = process.env.DEQO_SAMPLE ? await readFile(process.env.DEQO_SAMPLE, "utf8") : null;
  if (!text) return;
  const grid = parseCSV(text);
  const plan = planImport(grid);
  assert.equal(plan.headerRow, 1);
  const targets = Object.fromEntries(plan.cols.map((c) => [c.header, c.target]));
  assert.equal(targets["Domain name"], "domain");
  assert.equal(targets["Buy Now Price"], "price");
  assert.equal(targets["Minimum Offer"], "min");
  assert.equal(targets["Status"], "status");
  assert.equal(targets["Estimated Value"], "x:Estimated Value");
  const res = mergeImport(grid, plan, new Map());
  assert.equal(res.added, 39);
  assert.equal(res.invalid.length, 0);
  const sand = res.records.find((r) => r.key === "sandonyx.com");
  assert.equal(sand.status, "Dropped");
  assert.equal(sand.x["Dropped Date"], "11/24/2026");
  const ai = res.records.find((r) => r.key === "agentintranet.com");
  assert.equal(ai.domain, "AgentIntranet.com");
  assert.equal(ai.status, "For sale");
  assert.equal(ai.price, 7500);
  // importing again changes nothing and deletes nothing
  const again = mergeImport(grid, plan, new Map(res.records.map((r) => [r.key, r])));
  assert.equal(again.added, 0);
  assert.equal(again.updated, 0);
  assert.equal(again.records.length, 0);
  await writeFile(new URL("seed-domains.json", OUT), JSON.stringify(res.records, null, 1));
});

test("pasted domains", () => {
  const g = gridFromPaste("alpha.com 2500\nbeta.io, 900\n\ngamma.net");
  const res = mergeImport(g, planImport(g), new Map());
  assert.equal(res.added, 3);
  assert.equal(res.records.find((r) => r.key === "beta.io").price, 900);
});

test("pasted prices with a thousands comma", () => {
  const cells = (t) => gridFromPaste(t)[0];
  // cells copied from a spreadsheet, or a price with a thousands comma: once read as 1 dollar
  assert.deepEqual(cells("a-sample.com\t$1,250\t100"), ["a-sample.com", "$1,250", "100"]);
  assert.deepEqual(cells("a-sample.com, $1,250"), ["a-sample.com", "$1250"]);
  assert.deepEqual(cells("a-sample.com 1,200,000"), ["a-sample.com", "1200000"]);
  assert.deepEqual(cells('a-sample.com,"1,250",100'), ["a-sample.com", "1,250", "100"]);
  assert.deepEqual(cells("a-sample.com,900,100"), ["a-sample.com", "900", "100"]);
  assert.deepEqual(cells("a-sample.com, 900, 100"), ["a-sample.com", "900", "100"]);
  assert.deepEqual(cells("a-sample.com; 1250,100"), ["a-sample.com", "1250", "100"]);
  // lines of both kinds in one list
  assert.deepEqual(gridFromPaste("a-sample.com, 500\nb-sample.com\t$1,250\n\nc-sample.com 700\n\t900"), [["a-sample.com", "500"], ["b-sample.com", "$1,250"], ["c-sample.com", "700"], ["", "900"]]);
});

test("Afternic CSV", async () => {
  const { profile } = presetProfile("afternic");
  const built = buildExport(profile, DOMAINS, { settings: SETTINGS });
  assert.deepEqual(built.rows.map((r) => r.key), ["agentintranet.com", "jouleos.com", "zinaty.com"]);
  assert.deepEqual(built.skipped.blocked, ["maildn.com"]);
  assert.deepEqual(built.skipped.notForSale, ["sandonyx.com"]);
  const f = await renderFile(built, null, new Date(2026, 11, 21));
  assert.equal(f.name, "Afternic 2026-12-21.csv");
  const lines = f.data.split("\r\n");
  assert.equal(lines[0], "Domain,Buy Now Price,Floor Price,Min Offer,Lease to Own,Max Lease Period,Down Payment,Sale Lander,Show Buy Now Option,Show Lease to Own Option,Show Make Offer Option,Hidden");
  assert.equal(lines[1], "AgentIntranet.com,7500,,100,,,,,,,,N");
  assert.equal(lines[2], "JouleOS.com,,,500,,,,,,,,N");
  assert.equal(lines[3], "Zinaty.com,2500,,10,Y,24,,,,,,N");
  assert.ok(!f.data.startsWith("\ufeff"));
  const z = built.rows.find((r) => r.key === "zinaty.com");
  assert.ok(z.issues.some((i) => /Min Offer is below 20/.test(i.msg)));
  const j = built.rows.find((r) => r.key === "jouleos.com");
  assert.ok(!j.issues.some((i) => /buy now/i.test(i.msg))); // offers only, and the file carries its minimum offer
  await writeFile(new URL(f.name, OUT), f.data);
});

test("Atom CSV has no header and no BOM", async () => {
  const { profile } = presetProfile("atom");
  const f = await renderFile(buildExport(profile, DOMAINS, { settings: SETTINGS }), null, new Date(2026, 11, 21));
  assert.equal(f.data, "AgentIntranet.com,7500\nJouleOS.com,\nZinaty.com,2500\n");
});

test("Saw CSV keeps the # lines and the header text", async () => {
  const { profile } = presetProfile("saw");
  const built = buildExport(profile, DOMAINS, { settings: SETTINGS });
  const f = await renderFile(built, null, new Date(2026, 11, 21));
  const lines = f.data.split("\r\n");
  assert.equal(lines[0], "# Please complete and save file as CSV format before uploading.,,,,,,,");
  assert.equal(lines[2], "\"# For a combination of 'Buy It Now' and 'Make Offer,' specify amounts in both the BIN and minimum offer fields.\",,,,,,,");
  assert.equal(lines[5], "# Choose one of the listed templates,,https://market.saw.com/templates,,,,,");
  assert.equal(lines[6], ",,,,,,,");
  assert.equal(lines[7], "Domain, Brokered (Y | N), BIN Price, Minimum Offer, Reserve Price,Sale Setting,Lander Template,Description");
  assert.equal(lines[8], "AgentIntranet.com,N,7500,100,,Bin/Offer,Random,");
  assert.equal(lines[9], "JouleOS.com,N,,500,,Offer,Random,"); // offer only: BIN stays empty
  assert.equal(lines[10], 'Zinaty.com,N,2500,10,,Bin/Offer,Random,"Short, easy to say in Arabic and English, for Zinaty.com."');
  await writeFile(new URL(f.name, OUT), f.data);
});

test("Sedo XLSX is filled in place, examples removed", async () => {
  const { profile, b64: data } = presetProfile("sedo");
  const built = buildExport(profile, DOMAINS, { settings: SETTINGS, removals: new Set(["sandonyx.com"]) });
  assert.equal(built.removalRows.length, 1);
  const f = await renderFile(built, b64(data), new Date(2026, 11, 21));
  assert.equal(f.name, "Sedo 2026-12-21.xlsx");
  await writeFile(new URL(f.name, OUT), f.data);
  const wb = await readXlsx(f.data);
  const g = sheetGrid(wb.sheets[0]);
  assert.deepEqual(g[0], ["Domain Name", "Selling Option", "For Sale", "Price", "Minimum Price", "Currency", "Action Type"]);
  assert.deepEqual(g[1], ["AgentIntranet.com", "BUY_NOW", "yes", 7500, 100, "USD"]);
  assert.deepEqual(g[2], ["JouleOS.com", "MAKE_OFFER", "yes", "", 500, "USD"]);
  assert.deepEqual(g[4], ["SandOnyx.com", "", "", "", "", "", "DELETE"]);
  assert.equal(g.length, 5);
});

test("Saw template can also be written as XLSX", async () => {
  const { profile, b64: data } = presetProfile("saw");
  profile.out = "xlsx";
  const f = await renderFile(buildExport(profile, DOMAINS, { settings: SETTINGS }), b64(data), new Date(2026, 11, 21));
  await writeFile(new URL("Saw as workbook.xlsx", OUT), f.data);
  const wb = await readXlsx(f.data);
  const g = sheetGrid(wb.sheets[0]);
  assert.equal(g[7][0], "Domain");
  assert.equal(g[8][0], "AgentIntranet.com");
  assert.equal(g.length, 11);
  const JSZip = globalThis.JSZip;
  const ct = await (await JSZip.loadAsync(f.data)).file("[Content_Types].xml").async("string");
  assert.ok(ct.includes("spreadsheetml.sheet.main+xml"));
});

test("Deqo sends every domain with its own status words", async () => {
  const { profile } = presetProfile("deqo");
  const f = await renderFile(buildExport(profile, DOMAINS, { settings: SETTINGS }), null, new Date(2026, 11, 21));
  const lines = f.data.split("\r\n");
  assert.equal(lines[0], "Domain name,Status,Strategy,Tags,Buy Now Price,Minimum Offer,Estimated Value,Dropped Date");
  assert.equal(lines[1], "AgentIntranet.com,Own,Sell,import-dec-2026,7500,100,1109,");
  assert.equal(lines[3], "SandOnyx.com,Dropped,Sell,,2500,100,,11/24/2026");
});

test("Deqo's rules: $95 minimum, USD only, its own status and strategy words, ; between tags", () => {
  const { profile } = presetProfile("deqo");
  const doms = [
    { key: "cheap.com", domain: "Cheap.com", status: "For sale", price: 80, currency: "USD", x: { Tags: "short, brandable" }, mk: {} },
    { key: "euro.com", domain: "Euro.com", status: "For sale", price: 500, currency: "EUR", x: { Strategy: "Keep" }, mk: {} },
  ];
  const b = buildExport(profile, doms, { settings: SETTINGS });
  const [cheap, euro] = b.rows;
  assert.equal(cheap.cells[3], "short;brandable");
  assert.ok(cheap.issues.some((i) => /Buy Now Price is below 95/.test(i.msg)));
  assert.ok(euro.issues.some((i) => /takes USD only/.test(i.msg)));
  assert.ok(euro.issues.some((i) => /Strategy: "Keep" is not in the template's list/.test(i.msg)));
});

test("PerfectDomains CSV keeps its # header and LF endings", async () => {
  const { profile } = presetProfile("perfectdomains");
  const f = await renderFile(buildExport(profile, DOMAINS, { settings: SETTINGS }), null, new Date(2026, 11, 21));
  assert.equal(f.data, "#domain name(required),desired price(optional),min offer(optional)\nAgentIntranet.com,7500,100\nJouleOS.com,,500\nZinaty.com,2500,10");
  const t = await analyzeTemplate("pd.csv", await tpl("perfectdomains.csv"));
  assert.deepEqual(newProfile("PD", t).cols.map((c) => c.field), ["domain", "price", "min"]);
});

test("DNX CSV: Domain, Asking Price, Reserve Price, Min Offer", async () => {
  const { profile } = presetProfile("dnx");
  const doms = DOMAINS.map((d, i) => (i === 0 ? { ...d, floor: 5000 } : d));
  const f = await renderFile(buildExport(profile, doms, { settings: SETTINGS }), null, new Date(2026, 11, 21));
  const lines = f.data.trimEnd().split("\n");
  assert.equal(lines[0], "Domain,Asking Price,Reserve Price,Min Offer");
  assert.equal(lines[1], "AgentIntranet.com,7500,5000,100");
  assert.equal(lines[2], "JouleOS.com,,,500");
  assert.ok(!/\r/.test(f.data));
  const t = await analyzeTemplate("dnx.csv", await tpl("dnx-import.csv"));
  assert.deepEqual(newProfile("DNX", t).cols.map((c) => c.field), ["domain", "price", "floor", "min"]);
});

test("Above.com: quoted template, Bin Active from sale type", async () => {
  const { profile } = presetProfile("above");
  const doms = DOMAINS.map((d, i) => (i === 0 ? { ...d, floor: 5000 } : d));
  const f = await renderFile(buildExport(profile, doms, { settings: SETTINGS }), null, new Date(2026, 11, 21));
  const lines = f.data.split("\n");
  assert.equal(lines[0], '"Domain Name","Paid","Acquired Date","Reserve","Min Offer","BIN","Adult Based Domain","Authcode","Bin Active"');
  assert.equal(lines[1], '"AgentIntranet.com","","","5000","100","7500","N","","Y"');
  assert.equal(lines[2], '"JouleOS.com","","","","500","","N","","N"');
  assert.ok(f.data.endsWith("\n") && !/\r/.test(f.data));
  const t = await analyzeTemplate("above.csv", await tpl("above-domain-upload-template.csv"));
  assert.equal(t.csv.quoteAll, true);
  // Above's own export: empty first column on every row, "USD $2,222" prices
  const grid = parseCSV(',Domain,Minimum Sale Value,Reserve Price,Buy It Now Price\n,858988.com,USD $100,USD $101,"USD $2,222"\n');
  const plan = planImport(grid);
  const r = mergeImport(grid, plan, new Map());
  assert.deepEqual([r.added, r.records[0].min, r.records[0].floor, r.records[0].price], [1, 100, 101, 2222]);
});

test("BrandStore: no header, ; separated, domain;minOffer;buyItNowPrice", async () => {
  const { profile } = presetProfile("brandstore");
  const b = buildExport(profile, DOMAINS, { settings: SETTINGS });
  const f = await renderFile(b, null, new Date(2026, 11, 21));
  const lines = f.data.trimEnd().split("\n");
  assert.equal(lines[0], "AgentIntranet.com;100;7500");
  assert.equal(lines[1], "JouleOS.com;500;");
  assert.equal(lines[2], "Zinaty.com;10;2500");
  assert.ok(b.rows.find((r) => r.key === "zinaty.com").issues.some((i) => /below 100/.test(i.msg)), "min offer under 100 is flagged");
  const t = await analyzeTemplate("brandstore.csv", await tpl("brandstore-import.csv"));
  assert.equal(t.headerRow, 0);
  assert.equal(t.csv.delimiter, ";");
});

test("Daaz CSV", async () => {
  const { profile } = presetProfile("daaz");
  const f = await renderFile(buildExport(profile, DOMAINS, { settings: SETTINGS }), null, new Date(2026, 11, 21));
  const lines = f.data.split("\n");
  assert.equal(lines[0], "Domain,Price,Min. Offer,Currency,Category,Theme,Description,Summary");
  assert.equal(lines[1], "AgentIntranet.com,7500,100,usd,,,,");
});

test("DomainAgents: no header, name alone when there is no price", async () => {
  const { profile } = presetProfile("domainagents");
  const b = buildExport(profile, DOMAINS, { settings: SETTINGS });
  const f = await renderFile(b, null, new Date(2026, 11, 21));
  assert.equal(f.data, "AgentIntranet.com,7500\nJouleOS.com\nZinaty.com,2500\n");
  const t = await analyzeTemplate("da.csv", await tpl("domainagents.csv"));
  assert.equal(t.headerRow, 0); // "domain1.com" is data, not a header
  const eur = buildExport(profile, [{ ...DOMAINS[0], currency: "EUR" }], { settings: SETTINGS });
  assert.ok(eur.rows[0].issues.some((i) => /takes USD only/.test(i.msg)));
});

test("Spaceship SellerHub CSV", async () => {
  const { profile } = presetProfile("spaceship");
  const f = await renderFile(buildExport(profile, DOMAINS, { settings: SETTINGS }), null, new Date(2026, 11, 21));
  // LTO Period only for Zinaty (lease to own on); no price for JouleOS (offers only); no line break at the end, like the example
  assert.equal(f.data, "Domain,Offer Minimum,Buy Now Price,LTO Period,Downpayment %,For Sale Page\nAgentIntranet.com,100,7500,,,on\nJouleOS.com,500,,,,on\nZinaty.com,10,2500,24,,on");
  const t = await analyzeTemplate("sh.csv", await tpl("spaceship-sellerhub.csv"));
  assert.deepEqual(newProfile("SH", t).cols.map((c) => c.field), ["domain", "min", "price", "lto_months", "", ""]);
});

test("Unstoppable Domains bulk listing CSV", async () => {
  const { profile } = presetProfile("unstoppable");
  const b = buildExport(profile, DOMAINS, { settings: SETTINGS, removals: new Set(["sandonyx.com"]) });
  const f = await renderFile(b, null, new Date(2026, 11, 21));
  assert.equal(f.data, [
    "Domain,For Sale,BIN Price,LTO Term (Months),LTO Down Payment (%),Fee Split,Display Name,Min Offer (USD),Offers Enabled",
    "agentintranet.com,yes,7500,,,,AgentIntranet.com,100,yes",
    "jouleos.com,yes,,,,,JouleOS.com,500,yes",
    "zinaty.com,yes,2500,24,,,Zinaty.com,10,yes",
    "sandonyx.com,no,,,,,,,",
  ].join("\n"));
  assert.equal(b.counts.warnings, 0); // JouleOS takes offers only, which this file can say
  const t = await analyzeTemplate("ud.csv", await tpl("unstoppable-bulk-listing.csv"));
  assert.deepEqual(newProfile("UD", t).cols.map((c) => c.field), ["domain", "status", "price", "lto_months", "", "", "", "min", ""]);
});

test("Dynadot workbook: every for-sale name, wherever registered; prices as text like the sample", async () => {
  const { profile, b64: data } = presetProfile("dynadot");
  const doms = [
    { ...DOMAINS[3], x: { Registrar: "Dynadot LLC" } },                       // Zinaty: at Dynadot, lease to own on
    { ...DOMAINS[1], x: {} },                                                 // JouleOS: no registrar known
    { ...DOMAINS[0], x: { Registrar: "GoDaddy.com, LLC" } },                  // external, Dynadot lists these too
  ];
  const b = buildExport(profile, doms, { settings: SETTINGS });
  assert.deepEqual(b.rows.map((r) => r.key), ["zinaty.com", "jouleos.com", "agentintranet.com"]);
  assert.deepEqual(b.skipped.filtered, []);
  const f = await renderFile(b, b64(data), new Date(2026, 11, 21));
  assert.equal(f.name, "Dynadot 2026-12-21.xlsx");
  await writeFile(new URL(f.name, OUT), f.data);
  const g = sheetGrid((await readXlsx(f.data)).sheets[0]);
  assert.equal(g.length, 4);
  assert.deepEqual(g[1], ["Zinaty.com", "USD", "2500", "Yes", "10", "", "", "Short easy to say in Arabic and English for Zinaty.com.", "Yes", 24, "No"]);
  assert.deepEqual(g[2], ["JouleOS.com", "USD", "", "Yes", "500", "", "", "", "", "", "No"]);
});

test("NameClub workbook: other registrars only, offers and lander like the sample", async () => {
  const { profile, b64: data } = presetProfile("nameclub");
  const doms = [
    { ...DOMAINS[3], x: { Registrar: "Dynadot LLC" } },       // Zinaty: at Dynadot, left out
    { ...DOMAINS[0], x: { Registrar: "GoDaddy.com, LLC" } },  // AgentIntranet: buy now + offers
    { ...DOMAINS[1], x: {} },                                 // JouleOS: offers only, no registrar known
  ];
  const b = buildExport(profile, doms, { settings: SETTINGS });
  assert.deepEqual(b.rows.map((r) => r.key), ["agentintranet.com", "jouleos.com"]);
  assert.deepEqual(b.skipped.filtered, ["zinaty.com"]);
  const f = await renderFile(b, b64(data), new Date(2026, 11, 21));
  assert.equal(f.name, "NameClub 2026-12-21.xlsx");
  await writeFile(new URL(f.name, OUT), f.data);
  const g = sheetGrid((await readXlsx(f.data)).sheets[0]);
  assert.deepEqual(g[0], ["Domain", "Currency", "Buy Now Price", "Enable Offers", "Minimum Offer", "Description", "For-Sale Lander"]);
  assert.equal(g.length, 3);
  assert.deepEqual(g[1].slice(0, 5), ["AgentIntranet.com", "USD", 7500, "Yes", 100]);
  assert.equal(g[1][6], "No");
  assert.deepEqual(g[2].slice(0, 5), ["JouleOS.com", "USD", "", "Yes", 500]);
});

test("NamePros: both header rows kept exactly, only our cells filled, (inherit) never written", async () => {
  const { profile } = presetProfile("namepros");
  const b = buildExport(profile, DOMAINS, { settings: SETTINGS, removals: new Set(["sandonyx.com"]) });
  const f = await renderFile(b, null, new Date(2026, 11, 21));
  const tplText = new TextDecoder().decode(await tpl("namepros-domains.csv"));
  assert.ok(f.data.startsWith(tplText), "header and notes rows are byte-identical to NamePros' export");
  const rows = parseCSV(f.data);
  assert.equal(rows.length, 2 + 4);
  const h = rows[0];
  const cell = (r, name) => rows[r][h.indexOf(name)];
  assert.equal(cell(2, "Domain"), "AgentIntranet.com");
  assert.equal(cell(2, "Buy now"), "7500");
  assert.equal(cell(2, "Min. offer"), "100");
  assert.equal(cell(2, "Accept offers"), "always");
  assert.equal(cell(2, "For sale"), "for_sale");
  assert.equal(cell(2, "Google Analytics tag"), "");
  assert.equal(cell(3, "Buy now"), ""); // JouleOS: offers only, its NamePros price is left as it is
  assert.equal(cell(5, "Domain"), "SandOnyx.com");
  assert.equal(cell(5, "For sale"), "unlisted");
  assert.ok(!f.data.slice(tplText.length).includes("(inherit)"));
  assert.ok(rows.every((r) => r.length === 63));
});

test("a NamePros export imports into the master list without its notes row", async () => {
  const text = new TextDecoder().decode(await tpl("namepros-domains.csv")) + "DeepLooker.com,99,2889,always" + ",".repeat(59) + "\r\n";
  const grid = parseCSV(text);
  const plan = planImport(grid);
  assert.equal(plan.skip, 1);
  const res = mergeImport(grid, plan, new Map());
  assert.equal(res.invalid.length, 0);
  assert.equal(res.records[0].price, 2889);
  assert.equal(res.records[0].min, 99);
});

test("DomainEasy: Contact Type always filled, LTO Term 0 when off, Theme set", async () => {
  const { profile } = presetProfile("domaineasy");
  const doms = [...DOMAINS, { key: "binonly.com", domain: "BinOnly.com", status: "For sale", price: 900, sale_type: "Buy now", lto: "No", x: {}, mk: {} }];
  const b = buildExport(profile, doms, { settings: SETTINGS });
  const f = await renderFile(b, null, new Date(2026, 11, 21));
  const lines = f.data.split("\r\n");
  assert.equal(lines[0], "*Domain,Min Offer,BIN,Contact Type,LTO Term,*Theme,Color,Description,Balloon First %,Balloon Last %,Deposit %,Deposit Enabled,Balloon Enabled,Equal Monthly Enabled");
  assert.equal(lines[1], "AgentIntranet.com,100,7500,Make Offer,,Minimal,,,,,,,,");
  assert.equal(lines[2], "JouleOS.com,500,,Make Offer,,Minimal,,,,,,,,");
  assert.equal(lines[3], 'Zinaty.com,10,2500,Make Offer,24,Minimal,,"Short, easy to say in Arabic and English, for Zinaty.com.",,,,,,');
  assert.equal(lines[4], "BinOnly.com,,900,Contact Owner,0,Minimal,,,,,,,,");
  assert.ok(!f.data.endsWith("\r\n")); // like DomainEasy's own CSV
  const t = await analyzeTemplate("de.csv", await tpl("domaineasy-domain-list.csv"));
  assert.equal(t.exampleRows, 6);
});

test("Aftermarket.com Domainio CSV", async () => {
  const { profile } = presetProfile("aftermarket");
  const doms = [{ ...DOMAINS[3], category: "Brandable, Beauty" }, DOMAINS[1]];
  const f = await renderFile(buildExport(profile, doms, { settings: SETTINGS }), null, new Date(2026, 11, 21));
  const rows = parseCSV(f.data);
  const h = rows[0];
  assert.equal(h.length, 26);
  const cell = (r, n) => rows[r][h.indexOf(n)];
  assert.equal(cell(1, "Domain"), "Zinaty.com");
  assert.equal(cell(1, "Allow Offers"), "1");
  assert.equal(cell(1, "Allow Installments"), "1");
  assert.equal(cell(1, "Max Installments"), "24");
  assert.equal(cell(1, "Groups"), "Brandable|Beauty");
  assert.equal(cell(1, "Currency"), "USD");
  assert.equal(cell(2, "Price"), "");
  assert.equal(cell(2, "Notes"), "");
});

test("Fruits CSV: 0 for offers-only names", async () => {
  const { profile } = presetProfile("fruits");
  const f = await renderFile(buildExport(profile, DOMAINS, { settings: SETTINGS }), null, new Date(2026, 11, 21));
  assert.equal(f.data, "Domain,Price,Currency,Pricing,Comment\nAgentIntranet.com,7500,USD,,\nJouleOS.com,0,USD,,\nZinaty.com,2500,USD,,");
});

test("Nameshift CSV: upsert rows, delete for take-offs", async () => {
  const { profile } = presetProfile("nameshift");
  const b = buildExport(profile, DOMAINS, { settings: SETTINGS, removals: new Set(["sandonyx.com"]) });
  const f = await renderFile(b, null, new Date(2026, 11, 21));
  assert.equal(f.data, [
    "domain,currency,buy_now,min_offer,rent_enabled,rent,lease_before_own_enabled,lease_before_own_min_months,lease_before_own_max_months,custom_display_name,action",
    "agentintranet.com,USD,7500,100,,,,,,AgentIntranet.com,upsert",
    "jouleos.com,USD,,500,,,,,,JouleOS.com,upsert",
    "zinaty.com,USD,2500,10,,,yes,,24,Zinaty.com,upsert",
    "sandonyx.com,,,,,,,,,,delete",
  ].join("\n")); // no line break at the end, like Nameshift's example
});

test("paste-box sites: NameGulf batches of 10, Gname Domain|Price|Description, 4.cn names only", async () => {
  const many = Array.from({ length: 23 }, (_, i) => ({ key: `name${i}.com`, domain: `Name${i}.com`, status: "For sale", price: 1000 + i, x: {}, mk: {} }));
  const ng = await renderFile(buildExport(presetProfile("namegulf").profile, many, { settings: SETTINGS }), null);
  assert.equal(ng.batches.length, 3);
  assert.equal(ng.batches[0].split("\n").length, 10);
  assert.equal(ng.batches[2], "Name20.com\nName21.com\nName22.com");
  assert.equal(ng.name.endsWith(".txt"), true);
  const doms = [...DOMAINS, { key: "pipe.com", domain: "Pipe.com", status: "For sale", price: 900, description: "Short | sharp", x: {}, mk: {} }];
  const gn = await renderFile(buildExport(presetProfile("gname").profile, doms, { settings: SETTINGS }), null);
  assert.equal(gn.lines[0], "AgentIntranet.com|7500");
  assert.equal(gn.lines[1], "JouleOS.com");
  assert.ok(gn.lines.includes("Pipe.com|900|Short   sharp"));
  assert.equal(gn.batches.length, 1);
  const cn = await renderFile(buildExport(presetProfile("fourcn").profile, DOMAINS, { settings: SETTINGS }), null);
  assert.equal(cn.data, "AgentIntranet.com\r\nJouleOS.com\r\nZinaty.com\r\n");
});

test("dashboard checks: what a marketplace would refuse", () => {
  const msgs = (d) => rowIssues(d, { currency: "USD" }).map((i) => i.level + ": " + i.msg);
  assert.deepEqual(msgs({ status: "For sale", price: 7500, min: 100 }), []);
  assert.deepEqual(msgs({ status: "For sale", price: 7500, min: null }), ["req: Min offer missing (Afternic requires it)"]);
  assert.deepEqual(msgs({ status: "For sale", price: null, min: 100, sale_type: "Buy now or offer" }), ["req: Buy now price missing for a buy-now listing"]);
  assert.deepEqual(msgs({ status: "For sale", price: 80, min: 10 }), ["req: Min offer under $20 (Afternic refuses it)", "req: Buy now under $95 (Deqo refuses it)"]);
  assert.deepEqual(msgs({ status: "Dropped", price: null, min: null }), []);
  assert.deepEqual(msgs({ status: "For sale", price: 500, min: 100, currency: "EUR" }), ["warn: Prices in EUR: most marketplaces take USD only"]);
});

test("only changes since the last file", () => {
  const { profile } = presetProfile("afternic");
  const first = buildExport(profile, DOMAINS, { settings: SETTINGS });
  const sent = nextSent({}, first);
  const none = buildExport(profile, DOMAINS, { settings: SETTINGS, sent, mode: "changes" });
  assert.equal(none.rows.length, 0);
  assert.equal(none.skipped.unchanged, 3);
  const changed = DOMAINS.map((d) => (d.key === "zinaty.com" ? { ...d, price: 2600 } : d));
  const one = buildExport(profile, changed, { settings: SETTINGS, sent, mode: "changes" });
  assert.deepEqual(one.rows.map((r) => r.key), ["zinaty.com"]);
  const sold = DOMAINS.map((d) => (d.key === "jouleos.com" ? { ...d, status: "Sold" } : d));
  const g = buildExport(profile, sold, { settings: SETTINGS, sent, mode: "changes" });
  assert.deepEqual(g.gone, ["jouleos.com"]);
});

test("per-marketplace overrides and price adjustment", () => {
  const { profile } = presetProfile("atom");
  profile.id = "atom1";
  profile.adjust = { pct: 10, round: "whole" };
  const doms = [
    { ...DOMAINS[0], mk: { atom1: { price: 8000 } } },
    { ...DOMAINS[3], mk: { atom1: { inc: "No" } } },
  ];
  const b = buildExport(profile, doms, { settings: SETTINGS });
  assert.deepEqual(b.rows.map((r) => r.cells), [["AgentIntranet.com", 8800]]);
  assert.deepEqual(b.skipped.optOut, ["zinaty.com"]);
});

test("a new profile guesses its columns", async () => {
  const t = await analyzeTemplate("sedo.xlsx", await tpl("sedo-domain-importer.xlsx"));
  const p = newProfile("Sedo copy", t);
  assert.equal(p.out, "xlsx");
  assert.deepEqual(p.cols.map((c) => c.field), ["domain", "sale_type", "status", "price", "min", "currency", ""]);
  const t2 = { ...t, cols: [...t.cols, { i: 7, letter: "H", header: "Notes", raw: "Notes", sample: "", list: null }] };
  const r = remapRules(p.cols, t2);
  assert.equal(r.length, 8);
  assert.equal(r[7].field, "notes");
  const saw = await analyzeTemplate("saw.xltx", await tpl("saw.xltx"));
  assert.equal(newProfile("Saw", saw).out, "csv");
});

test("master list round trip through XLSX", async () => {
  const { profile } = presetProfile("afternic");
  const { header, rows } = masterTable(DOMAINS, [profile]);
  const bytes = await writeSimpleXlsx([{ name: "Domains", header, rows }]);
  await writeFile(new URL("master.xlsx", OUT), bytes);
  const wb = await readXlsx(bytes);
  const grid = sheetGrid(wb.sheets[0]);
  const plan = planImport(grid, [profile]);
  assert.equal(plan.cols.find((c) => c.header === "Afternic: price").target, `mk:${profile.id}:price`);
  const res = mergeImport(grid, plan, new Map());
  assert.equal(res.added, 5);
  const z = res.records.find((r) => r.key === "zinaty.com");
  assert.equal(z.lto, "Yes");
  assert.equal(z.lto_months, 24);
});

test("format choice: every marketplace can be saved as CSV, Excel or text", async () => {
  const when = new Date(2026, 11, 22);
  // CSV marketplace: own format unchanged, .txt has the same text, Excel has the same cells
  const dnx = presetProfile("dnx").profile;
  const b = buildExport(dnx, DOMAINS, { settings: SETTINGS });
  const own = await renderFile(b, null, when);
  const txt = await renderFile(b, null, when, "txt");
  assert.equal(own.name, "DNX 2026-12-22.csv");
  assert.equal(txt.name, "DNX 2026-12-22.txt");
  assert.equal(txt.data, own.data);
  const x = await renderFile(b, null, when, "xlsx");
  assert.equal(x.name, "DNX 2026-12-22.xlsx");
  const g = sheetGrid((await readXlsx(x.data)).sheets[0]);
  assert.deepEqual(g[0], ["Domain", "Asking Price", "Reserve Price", "Min Offer"]);
  assert.deepEqual([g[1][0], Number(g[1][1]), Number(g[1][3])], ["AgentIntranet.com", 7500, 100]);
  // no header row: Excel starts with the first domain
  const bs = presetProfile("brandstore").profile;
  const h = sheetGrid((await readXlsx((await renderFile(buildExport(bs, DOMAINS, { settings: SETTINGS }), null, when, "xlsx")).data)).sheets[0]);
  assert.equal(h[0][0], "AgentIntranet.com");
  // Excel marketplace as CSV
  const nc = presetProfile("nameclub");
  const c = await renderFile(buildExport(nc.profile, DOMAINS, { settings: SETTINGS }), null, when, "csv");
  assert.equal(c.name, "NameClub 2026-12-22.csv");
  assert.match(c.data, /^Domain,Currency,Buy Now Price/);
  // paste site as CSV uses commas, not its paste separator
  const gn = presetProfile("gname").profile;
  const gc = await renderFile(buildExport(gn, DOMAINS, { settings: SETTINGS }), null, when, "csv");
  assert.ok(gc.data.includes("AgentIntranet.com,7500"));
});

test("no buy now price warns only when the file can't carry the minimum offer, or it was set to Buy now", () => {
  const { profile } = presetProfile("dnx");
  const offer = { key: "a.com", domain: "a.com", status: "For sale", min: 200, x: {}, mk: {} };
  const msgs = (p, d) => buildExport(p, [d], { settings: SETTINGS }).rows[0].issues.map((i) => i.msg).join("; ");
  assert.doesNotMatch(msgs(profile, offer), /price/i);
  assert.match(msgs(profile, { ...offer, sale_type: "Buy now" }), /Buy now listing without a price/);
  const noMin = { ...profile, cols: profile.cols.filter((c) => c.field !== "min") };
  assert.match(msgs(noMin, offer), /no column for a minimum offer/);
});

test("import counts domains, not lines", () => {
  const imp = (text, had = []) => { const g = gridFromPaste(text); return mergeImport(g, planImport(g), new Map(had.map((r) => [r.key, r]))); };
  const head = "Domain\tBuy Now Price\n";
  const r = imp(head + "a.com\t100\nb.com\t200\na.com\t300");
  assert.deepEqual([r.added, r.updated, r.unchanged, r.records.length], [2, 0, 0, 2]);
  assert.deepEqual(r.repeated, ["a.com"]);
  assert.equal(r.records.find((x) => x.key === "a.com").price, 300);
  const again = imp(head + "a.com\t300\nb.com\t250\nb.com\t260\nc.com\t1", r.records);
  assert.deepEqual([again.added, again.updated, again.unchanged], [1, 1, 1]);
  // changed on one line and put back on the next: nothing to save
  const back = imp(head + "a.com\t1\na.com\t300", r.records);
  assert.deepEqual([back.added, back.updated, back.unchanged, back.records.length], [0, 0, 1, 0]);
});

test("marketplace facts: every preset has them, and a missing rate is never guessed", async () => {
  const { FACTS, commission, factsFor, ownSteps, webUrl } = await import("../js/core/facts.js");
  assert.deepEqual(Object.keys(FACTS).sort(), PRESETS.map((p) => p.id).sort());
  for (const [id, f] of Object.entries(FACTS)) {
    assert.ok(webUrl(f.site) && f.steps.length && f.rules.length, id);
    assert.equal(f.status === "none", f.fees.length === 0, id);
    if (f.fees.length) assert.ok(webUrl(f.source), id + " needs a source");
    for (const x of f.fees) assert.ok(x.lo >= 0 && x.hi >= x.lo && x.hi <= 100, id);
    assert.ok(ownSteps(presetProfile(id).profile), id);
  }
  const dnx = presetProfile("dnx").profile;
  assert.equal(commission(dnx).text, "Not known");
  assert.equal(factsFor({ name: "My own site" }), null);
  assert.equal(ownSteps({ ...dnx, notes: "My own steps" }), false);
});

test("commission and what the seller keeps", async () => {
  const { commission, webUrl, youKeep } = await import("../js/core/facts.js");
  const p = (id, mine) => ({ ...presetProfile(id).profile, mine });
  assert.equal(commission(p("afternic")).text, "15–30%");
  assert.deepEqual(youKeep(2500, commission(p("afternic"))), [1750, 2125]);
  assert.deepEqual(youKeep(100, commission(p("saw"))), [25, 25]); // the $75 minimum is more than 9%
  assert.deepEqual(youKeep(20, commission(p("saw"))), [0, 0]);
  assert.deepEqual(youKeep(1000, commission(p("fruits"))), [901, 901]);
  assert.equal(commission(p("dynadot")).text, "10%"); // the rate for your own buyer stays out of the headline
  assert.equal(youKeep(2500, commission(p("dnx"))), null);
  assert.deepEqual(youKeep(2500, commission(p("dnx", { rate: 10 }))), [2250, 2250]);
  assert.equal(commission(p("afternic", { rate: 20 })).status, "mine");
  assert.equal(commission(p("namepros", { rate: 0 })).text, "0%");
  assert.equal(webUrl("sedo.com"), "https://sedo.com/");
  for (const bad of ["javascript:alert(1)", "not a link", "localhost", ""]) assert.equal(webUrl(bad), "");
});
