// Ready-made marketplace profiles, built from each marketplace's own template.
// Each rule list follows the template's columns in order.
import { PRESET_DATA } from "./presets-data.js";
import { newProfile } from "./build.js";
import { clone } from "./util.js";

const R = (src, more = {}) => ({ src: "blank", field: "", fixed: "", map: {}, fmt: "", def: "", req: false, min: null, max: null, maxLen: null, when: "", ...src, ...more });
const field = (f, more) => R({ src: "field", field: f }, more);
const fixed = (v, more) => R({ src: "fixed", fixed: v }, more);
const blank = (more) => R({}, more);
const money = (f, more) => field(f, { fmt: "number", ...more });

export const PRESETS = [
  {
    id: "afternic", name: "Afternic",
    blurb: "Bulk upload v4. Upload as CSV; also lists on GoDaddy.",
    out: "csv", csv: { bom: false, eol: "\r\n" }, currency: "USD",
    cols: [
      field("domain", { req: true }),
      money("price", { when: "bin" }),
      money("floor"),
      money("min", { req: true, min: 20 }),
      field("lto", { fmt: "YN" }),
      field("lto_months", { fmt: "integer", min: 2, max: 60 }),
      blank(), blank(), blank(), blank(), blank(),
      fixed("N"),
    ],
    removal: { enabled: true, cols: { 11: "Y" } },
    notes: "On Afternic's bulk upload page choose Update, never Replace: Replace deletes every listing that isn't in this file. Prices must be in USD. Lease to own needs a buy now price between $495 and $5M. A blank cell leaves that setting as it is on Afternic. Results show under Upload History after a few hours.",
  },
  {
    id: "sedo", name: "Sedo",
    blurb: "Domain Importer workbook (.xlsx).",
    out: "xlsx",
    cols: [
      field("domain", { req: true }),
      field("sale_type", { map: { "Buy now": "BUY_NOW", "Make offer": "MAKE_OFFER", "Buy now or offer": "BUY_NOW" } }),
      field("status", { fmt: "yesno" }),
      money("price"),
      money("min"),
      field("currency"),
      blank(),
    ],
    removal: { enabled: true, cols: { 6: "DELETE" } },
    notes: "In Sedo's Bulk Uploader choose Import, never Sync: Sync deletes every listing that isn't in this file. Sedo checks that you own each new domain.",
  },
  {
    id: "atom", name: "Atom",
    blurb: "CSV with no header: domain, price.",
    out: "csv", csv: { bom: false, eol: "\n" },
    cols: [field("domain", { req: true }), money("price")],
    removal: { enabled: false, cols: {} },
    notes: "Atom reviews new listings and may approve a different price. Remove sold names in your Atom dashboard.",
  },
  {
    id: "saw", name: "Saw.com",
    blurb: "Template saved as CSV, with Saw's # lines on top.",
    out: "csv", csv: { bom: false, eol: "\r\n", keepAbove: true },
    cols: [
      field("domain", { req: true }),
      fixed("N"),
      money("price", { when: "bin" }),
      money("min", { when: "offer" }),
      money("floor"),
      field("sale_type", { map: { "Buy now": "Bin", "Make offer": "Offer", "Buy now or offer": "Bin/Offer" } }),
      fixed("Random"),
      field("description", { maxLen: 200 }),
    ],
    removal: { enabled: true, cols: { 5: "Not for sale" } },
    notes: "Point each domain's nameservers to NS1.SAWSELLS.COM and NS2.SAWSELLS.COM at your registrar. Offer-only names go out with BIN empty; Saw uses a $500 minimum offer when that cell is blank. Brokered is set to N and the lander to Random: change them under Columns.",
  },
  {
    id: "deqo", name: "Deqo",
    blurb: "Portfolio import CSV. Sends every domain, sold and dropped ones too.",
    out: "csv", csv: { bom: false, eol: "\r\n" }, select: "all", currency: "USD",
    lists: { 1: ["Own", "Sold", "Dropped", "Watching"], 2: ["Hold", "Sell", "Drop"] },
    cols: [
      field("domain", { req: true }),
      field("status", { map: { "For sale": "Own", Paused: "Own", Sold: "Sold", Dropped: "Dropped" } }),
      field("x:Strategy", { def: "Sell" }),
      field("x:Tags", { fmt: "semi" }),
      money("price", { min: 95 }),
      money("min"),
      field("x:Estimated Value"),
      field("x:Dropped Date"),
    ],
    removal: { enabled: false, cols: {} },
    notes: "On Deqo's Import page, leave Estimated Value Source on None unless you want these values saved as an appraisal. Imports only add tags, never remove them. Don't add a Notes column: every import adds its notes again. Prices are USD only, and a Buy Now Price under $95 is refused. Sold names only take tags and notes; Dropped names keep their status. New names come in unverified.",
  },
  {
    id: "perfectdomains", name: "PerfectDomains",
    blurb: "CSV: domain, desired price, min offer.",
    out: "csv", csv: { bom: false, eol: "\n" },
    cols: [field("domain", { req: true }), money("price"), money("min")],
    removal: { enabled: false, cols: {} },
    notes: "Both prices are optional in PerfectDomains' file. Remove sold names in your PerfectDomains account.",
  },
  {
    id: "daaz", name: "Daaz",
    blurb: "CSV with price, min offer, currency, category and lander text.",
    out: "csv", csv: { bom: false, eol: "\n" },
    cols: [
      field("domain", { req: true }),
      money("price"),
      money("min"),
      field("currency", { fmt: "lower" }),
      field("category"),
      blank(),
      field("description"),
      blank(),
    ],
    removal: { enabled: false, cols: {} },
    notes: "Daaz's sample writes the currency in lower case (usd). Category must be one of Daaz's own category names; Theme and Summary are left blank so Daaz keeps its defaults.",
  },
  {
    id: "domainagents", name: "DomainAgents",
    blurb: "CSV or TXT, no header: domain, Buy It Now price (USD).",
    out: "csv", csv: { bom: false, eol: "\n", trimTrailing: true }, currency: "USD",
    cols: [field("domain", { req: true }), money("price", { when: "bin" })],
    removal: { enabled: false, cols: {} },
    notes: "On DomainAgents' Upload Domains page (Upload A CSV File), choose the portfolio and the Default Minimum Offer there: the file only carries each domain and its Buy It Now price in USD. Domains without a price go in as the name alone. Remove sold names under Manage Domains.",
  },
  {
    id: "spaceship", name: "Spaceship",
    blurb: "SellerHub import CSV: offer minimum, buy now, lease to own, sale page.",
    out: "csv", csv: { bom: false, eol: "\n" }, currency: "USD",
    lists: { 5: ["on", "off"] },
    cols: [
      field("domain", { req: true }),
      money("min"),
      money("price", { when: "bin" }),
      field("lto_months", { fmt: "integer", when: "lto" }),
      blank(),
      fixed("on"),
    ],
    removal: { enabled: false, cols: {} },
    notes: "Import in Spaceship's SellerHub (Domains, Import domains). For Sale Page is set to on for every domain; set it to off under Columns if you use your own for-sale pages. LTO Period is filled only for domains with lease to own on. Domains registered elsewhere need SellerHub's ownership check before they list. Remove sold names in SellerHub.",
  },
  {
    id: "unstoppable", name: "Unstoppable Domains",
    blurb: "Bulk listing CSV (List via CSV): buy now, offers, lease to own.",
    out: "csv", csv: { bom: false, eol: "\n" }, currency: "USD",
    lists: { 1: ["yes", "no"], 8: ["yes", "no"] },
    cols: [
      field("domain", { req: true, fmt: "lower" }),
      field("status", { fmt: "yesno" }),
      money("price", { when: "bin" }),
      field("lto_months", { fmt: "integer", when: "lto" }),
      blank(),
      blank(),
      field("domain"),
      money("min", { when: "offer" }),
      field("sale_type", { map: { "Buy now": "no", "Make offer": "yes", "Buy now or offer": "yes" } }),
    ],
    removal: { enabled: true, cols: { 1: "no" } },
    notes: "In Unstoppable Domains go to Marketplace, List for Sale, List via CSV. Domains registered elsewhere have to be added and verified there first (List for Sale, Registered elsewhere). Domain goes in lower case and Display Name keeps your capitals. LTO Down Payment and Fee Split are left blank so Unstoppable's defaults apply. Prices are USD. A domain you tick under Take off sale gets For Sale = no.",
  },
  {
    id: "dynadot", name: "Dynadot",
    blurb: "Import Listings workbook (.xlsx): domains at Dynadot and verified domains from other registrars.",
    out: "xlsx",
    lists: { 3: ["Yes", "No"], 8: ["Yes", "No"], 10: ["Yes", "No"] },
    cols: [
      field("domain", { req: true }),
      field("currency"),
      money("price", { when: "bin" }),
      field("sale_type", { map: { "Buy now": "No", "Make offer": "Yes", "Buy now or offer": "Yes" } }),
      money("min", { when: "offer" }),
      field("category"),
      blank(),
      field("description", { fmt: "nocomma" }),
      field("lto", { fmt: "YesNo" }),
      field("lto_months", { fmt: "integer", when: "lto", min: 2, max: 60 }),
      fixed("No"),
      blank(),
      blank(),
    ],
    removal: { enabled: false, cols: {} },
    notes: "In Dynadot: Aftermarket, Seller, My Listings, Bulk Upload. Leave “Cancel existing listings not listed in the XLSX file” unticked: it cancels every listing missing from this file. Tick “Set installment payment plan to max…” so a plan that is too long is capped instead of dropped. Same-name listings are overwritten. Every for-sale domain goes in, wherever it is registered: Dynadot lists domains from other registrars too, once they are added to your Dynadot account and their ownership is verified (add and verify new external names before uploading, or Dynadot skips them). Dynadot shows no for-sale lander for externally registered names. Descriptions lose their commas, which Dynadot doesn't allow. Enable For-Sale Landing Page is No and the List on Afternic and List on Sedo columns are empty, because you list there directly; change them under Columns. Delete sold names in My Listings.",
  },
  {
    id: "namepros", name: "NamePros",
    blurb: "NamePros landers import: their own export format, all 63 columns.",
    out: "csv", csv: { bom: false, eol: "\r\n", keepBelow: true }, currency: "USD",
    // set by column name; every other column stays empty, which NamePros reads as "leave as it is"
    byHeader: {
      "Domain": field("domain", { req: true }),
      "Min. offer": money("min", { fmt: "integer", when: "offer", min: 1 }),
      "Buy now": money("price", { fmt: "integer", when: "bin", min: 1 }),
      "Accept offers": field("sale_type", { map: { "Buy now": "never", "Make offer": "always", "Buy now or offer": "always" } }),
      "Short desc.": field("description"),
      "Categories": field("category"),
      "For sale": field("status", { map: { "For sale": "for_sale", Paused: "unlisted", Sold: "unlisted", Dropped: "unlisted" } }),
    },
    listsByHeader: { "Accept offers": ["always", "with_price", "without_price", "never"], "For sale": ["for_sale", "promote_only", "unlisted"] },
    removalByHeader: { "For sale": "unlisted" },
    notes: "In NamePros: Import domain names, CSV file upload, choose this file, Preview, then Add domains. The file keeps all of NamePros' columns and its second header row, so it is read as your own export and every column is matched for you. Only filled cells change anything: everything else is left empty, which keeps each lander setting as it is (writing (inherit) would reset it to your account setting). Prices are whole US dollars. New domains are added and checked for verification; domains not in the file are left alone. Don't use Re-run import on an older file: it applies every value in it again.",
  },
  {
    id: "domaineasy", name: "DomainEasy",
    blurb: "Bulk upload CSV (Domain List sheet): BIN, offers, lease to own, theme.",
    out: "csv", csv: { bom: false, eol: "\r\n" },
    lists: { 3: ["Contact Owner", "Make Offer", "Price Request"], 4: ["0", "12", "24", "36", "60", "80"], 5: ["Default", "Minimal", "Brandable", "Financing"], 6: ["Yellow", "Purple", "Blue", "Rose", "Green", "Orange"] },
    cols: [
      field("domain", { req: true }),
      money("min", { when: "offer" }),
      money("price", { when: "bin" }),
      // a blank Contact Type means Price Request, which can't be used with a BIN, so it is always filled
      field("sale_type", { map: { "Buy now": "Contact Owner", "Make offer": "Make Offer", "Buy now or offer": "Make Offer" } }),
      field("lto_term"),
      fixed("Minimal", { req: true }),
      blank(),
      field("description"),
      blank(), blank(), blank(), blank(), blank(), blank(),
    ],
    removal: { enabled: false, cols: {} },
    notes: "Upload in DomainEasy: My Domains, Add Domains, Bulk Upload, then Continue. Listings go live once the domains use the nameservers ns1.domaineasy.com and ns2.domaineasy.com. Contact Type is always filled, because a blank cell means Price Request and that can't be used with a BIN. Theme is required and set to Minimal; a bulk upload sets each sales page's look, so change Theme (and Color) under Columns to the look you use. LTO Term is 0 where lease to own is off; DomainEasy only takes 0, 12, 24, 36, 60 or 80 months. Balloon, deposit and equal-monthly settings are left blank, so your account settings apply. Remove sold names under My Domains.",
  },
  {
    id: "aftermarket", name: "Aftermarket.com",
    blurb: "Domainio bulk import CSV: price, floor, offers, installments, groups.",
    out: "csv", csv: { bom: false, eol: "\n" },
    lists: { 3: ["1", "0"], 5: ["1", "0"] },
    byHeader: {
      "Domain": field("domain", { req: true }),
      "Price": money("price", { when: "bin" }),
      "Floor Price": money("floor"),
      "Allow Offers": field("sale_type", { map: { "Buy now": "0", "Make offer": "1", "Buy now or offer": "1" } }),
      "Min Offer": money("min", { when: "offer" }),
      "Allow Installments": field("lto", { fmt: "10" }),
      "Max Installments": field("lto_months", { fmt: "integer", when: "lto" }),
      "Currency": field("currency"),
      "Groups": field("category", { fmt: "pipe" }),
      "Description": field("description"),
    },
    removal: { enabled: false, cols: {} },
    notes: "In Aftermarket.com: Add Domains, Bulk Import, upload this file, match the columns (the names are the same as their template), then Import, and Refresh to load registrar and nameserver details. Only the listing columns are filled; headline, portfolio, custom links, analytics, redirect, purchase and sale columns are left empty. Their help page doesn't say whether an empty cell clears a value on a domain that's already there, so check one domain after your first import. Allow Offers is 1 unless the sale type is Buy now; Groups use | between names. Remove sold names in your Aftermarket.com dashboard.",
  },
  {
    id: "fruits", name: "Fruits",
    blurb: "Fruits.co import CSV: price (0 = offers), currency, net or gross.",
    out: "csv", csv: { bom: false, eol: "\n" },
    lists: { 3: ["net", "gross"] },
    cols: [
      field("domain", { req: true }),
      // Fruits' example: a price of 0 means the domain takes offers
      money("price", { def: "0" }),
      field("currency"),
      blank(),
      blank(),
    ],
    removal: { enabled: false, cols: {} },
    notes: "Price 0 means the domain takes offers (Fruits' own example), so names with no buy now price go in as 0. Pricing is left empty so your Fruits account's net or gross setting applies; set it to net or gross under Columns to fix it per file. Comment is left empty. Currency comes from your list (USD, EUR, GBP…). Remove sold names in your Fruits account.",
  },
  {
    id: "nameshift", name: "Nameshift",
    blurb: "Nameshift import CSV: buy now, min offer, lease before own, upsert or delete.",
    out: "csv", csv: { bom: false, eol: "\n" },
    lists: { 4: ["yes", "no"], 6: ["yes", "no"], 10: ["upsert", "delete"] },
    byHeader: {
      domain: field("domain", { req: true, fmt: "lower" }),
      currency: field("currency"),
      buy_now: money("price", { when: "bin" }),
      min_offer: money("min", { when: "offer" }),
      lease_before_own_enabled: field("lto", { fmt: "yesno" }),
      lease_before_own_max_months: field("lto_months", { fmt: "integer", when: "lto" }),
      custom_display_name: field("domain"),
      action: fixed("upsert", { req: true }),
    },
    removalByHeader: { action: "delete" },
    notes: "Drag the file into Nameshift's Import box. Each row is upserted (added or updated); a domain you tick under Take off sale gets action = delete. The domain goes in lower case and custom_display_name keeps your capitals. Rent and the lease-before-own minimum months are left empty. Nameshift's help page doesn't document this format, so check a couple of domains after the first import.",
  },
  {
    id: "dnx", name: "DNX",
    blurb: "CSV: Domain, Asking Price, Reserve Price, Min Offer.",
    out: "csv", csv: { bom: false, eol: "\n" }, currency: "USD",
    cols: [field("domain", { req: true }), money("price"), money("floor"), money("min")],
    removal: { enabled: false, cols: {} },
    notes: "DNX: My Domains > Import > Import from CSV (one .csv file, header row required). DNX then asks you to pick the Domain column and, step by step, the Asking Price, Reserve Price and Min Offer columns: pick the matching names (any price step can be skipped). Prices must be plain numbers. Values in the file can replace prices already saved at DNX. Import > Add manually only takes domain names, one per line, no prices. Mark sold names in DNX itself.",
  },
  {
    id: "above", name: "Above.com",
    blurb: "Domain-Upload-Template CSV: Reserve, Min Offer, BIN, Bin Active (every cell in quotes).",
    out: "csv", csv: { bom: false, eol: "\n", quoteHeader: true, quoteAll: true }, currency: "USD",
    byHeader: {
      "Domain Name": field("domain", { req: true }),
      Reserve: money("floor"),
      "Min Offer": money("min"),
      BIN: money("price", { when: "bin" }),
      "Adult Based Domain": fixed("N"),
      "Bin Active": field("sale_type", { map: { "Buy now": "Y", "Buy now or offer": "Y", "Make offer": "N" } }),
    },
    removal: { enabled: false, cols: {} },
    notes: "Above.com: Portfolio Manager > Add Domains. New names: Add New Domains, upload this file (CSV or TXT, under 5 MB, UTF-8), pick the folder ((ForSale), (Brokered) or your own), Add Domains. Price changes for names already there: Update Existing Domains > Only Update Domain Datapoints (or Update Domain Datapoints and Move Folders to move them too); a name that isn't there yet is created in the selected folder. Above says a file overwrites the saved data of names already in your account, so Paid, Acquired Date and Authcode, left empty here, may be cleared: try one name first. Bin Active is Y when the domain has a buy now price, N for offers only. Above lists added names as Make Offer by default. To take names off sale set For Sale to N in My Domains For Sale, or use Remove Domains.",
  },
  {
    id: "nameclub", name: "NameClub",
    blurb: "Other Registrars import workbook: currency, buy now, offers, min offer, description, lander.",
    out: "xlsx",
    only: { field: "x:Registrar", text: "dynadot", not: true },
    byHeader: {
      Domain: field("domain", { req: true }),
      Currency: field("currency", { def: "USD" }),
      "Buy Now Price": money("price", { when: "bin" }),
      "Enable Offers": field("sale_type", { map: { "Buy now": "No", "Make offer": "Yes", "Buy now or offer": "Yes" } }),
      "Minimum Offer": money("min", { when: "offer" }),
      Description: field("description"),
      "For-Sale Lander": fixed("No"),
    },
    removal: { enabled: false, cols: {} },
    notes: "NameClub (Dynadot's marketplace): Manage Domains > Other Registrars > Add Domains > Upload your list of domain names (CSV or XLSX), using this workbook. This file is for names held at other registrars: names in your Dynadot account already show under NameClub's Dynadot tab, so domains whose Registrar contains \"dynadot\" are left out (import Deqo's My Names export or your registrar list to fill Registrar; with no Registrar a name goes in). Names added here must pass NameClub's ownership check (Verify Status) before they sell. Enable Offers is Yes unless the sale type is Buy now; Minimum Offer only when offers are on. For-Sale Lander is No because your names use other landers: switch it to Yes under Columns if you point a name at NameClub. The manual box there takes names only, separated by commas or spaces. Remove sold names in NameClub's Manage Domains.",
  },
  {
    id: "brandstore", name: "BrandStore",
    blurb: "CSV without a header, separated by ;  domain;minOffer;buyItNowPrice (USD).",
    out: "csv", csv: { delimiter: ";", bom: false, eol: "\n" }, currency: "USD",
    cols: [
      field("domain", { req: true }),
      money("min", { when: "offer", min: 100, max: 1000000 }),
      money("price", { when: "bin", min: 100, max: 10000000 }),
    ],
    removal: { enabled: false, cols: {} },
    notes: "BrandStore: Dashboard > Selling > Add Domain > Import domains to BrandStore. Drop this .csv (up to 10 MB). Format from BrandStore's dialog (22 Dec 2026): no header, fields separated by ; as domain;minOffer;buyItNowPrice, prices in USD. Min offer is 100 to 1,000,000 and buy it now 100 to 10,000,000: lower or higher prices get a warning here, fix them before uploading. Min offer only for names that take offers, buy it now only for buy-now names. The box under the file takes names only, separated by spaces or commas. Turn sold names off with the For sale switch in BrandStore's portfolio.",
  },
  {
    id: "namegulf", name: "NameGulf",
    blurb: "Paste box: one domain per line, 10 at a time.",
    out: "paste", batch: 10, csv: {}, labels: ["Domain"],
    cols: [field("domain", { req: true })],
    removal: { enabled: false, cols: {} },
    notes: "NameGulf has no file upload: in Domains, Add Domains, paste one batch of up to 10 domains at a time and Submit. To list them straight away, turn on “Generate content and list instantly” and choose Accept Offer with a minimum, or Domain Inquiry; prices and details can be set later under Manage Listing.",
  },
  {
    id: "gname", name: "Gname",
    blurb: "Bulk List paste box: Domain|Price|Description, up to 2,000 a time.",
    out: "paste", batch: 2000, csv: { delimiter: "|" }, labels: ["Domain", "Price", "Description", "Cost price"],
    cols: [
      field("domain", { req: true }),
      money("price", { when: "bin" }),
      field("description", { when: "bin" }),
      blank(),
    ],
    removal: { enabled: false, cols: {} },
    notes: "Gname has no file upload: Marketplace, Seller, Bulk List. Choose the sale method (Buy It Now only works for domains held at Gname), set Operation method to List for new names or Modify for price changes, paste a batch and click Next. Lines use Gname's Domain|Price|Description format; a name without a price goes in alone. Any | in a description is replaced with a space.",
  },
  {
    id: "fourcn", name: "4.cn",
    blurb: "Paste box or TXT upload: one domain per line.",
    out: "paste", batch: 0, csv: {}, labels: ["Domain"],
    cols: [field("domain", { req: true })],
    removal: { enabled: false, cols: {} },
    notes: "4.cn takes domains as text: Domain Manage, Add domain (paste the list or upload the .txt file), choose a group, accept the terms and click Add domain. Each domain must pass ownership verification first: a TXT record 4.cn-verify-<your member ID>, or nameservers NS1.4.CN and NS2.4.CN. Then Sell Domains: paste the verified names and pick the sale type (BIN, Hot Sales, Negotiation or Auction); prices are set there.",
  },
];

/** A full profile for a preset, ready to save. */
export function presetProfile(id) {
  const p = PRESETS.find((x) => x.id === id);
  const data = PRESET_DATA[id];
  const t = clone(data.template);
  const prof = newProfile(p.name, t);
  prof.preset = id;
  prof.out = p.out;
  // values the marketplace accepts, from its documentation, for columns its template has no dropdown for
  const byName = (map) => Object.fromEntries(Object.entries(map || {}).map(([h, v]) => [t.cols.findIndex((c) => (c.raw || c.header).trim() === h), v]).filter(([j]) => j >= 0));
  const lists = { ...(p.lists || {}), ...byName(p.listsByHeader) };
  for (const [j, list] of Object.entries(lists)) if (t.cols[j] && !t.cols[j].list) t.cols[j].list = list;
  (p.labels || []).forEach((l, j) => { if (t.cols[j] && !t.cols[j].raw) t.cols[j].header = l; });
  const specs = p.byHeader ? t.cols.map((c) => p.byHeader[(c.raw || c.header).trim()] || blank()) : p.cols;
  prof.cols = t.cols.map((c, j) => ({ ...specs[j], i: c.i, header: c.raw || c.header }));
  prof.csv = { ...prof.csv, ...(p.csv || {}) };
  if (!t.headerRow || t.headerRow <= 1) prof.csv.keepAbove = false;
  prof.currency = p.currency || "";
  prof.select = p.select || "forsale";
  if (p.batch != null) prof.batch = p.batch;
  if (p.only) prof.only = clone(p.only);
  prof.removal = p.removalByHeader ? { enabled: true, cols: byName(p.removalByHeader) } : clone(p.removal);
  prof.notes = p.notes;
  return { profile: prof, b64: data.b64 };
}
