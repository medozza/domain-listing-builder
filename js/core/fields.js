// The master list's fields, the words marketplaces use for them, and value formats.
import { norm } from "./util.js";

export const STATUS = ["For sale", "Paused", "Sold", "Dropped"];
export const SALE_TYPES = ["Buy now", "Make offer", "Buy now or offer"];
export const YES_NO = ["Yes", "No"];

export const FIELDS = [
  { id: "domain", label: "Domain", kind: "text", syn: ["domain", "domain name", "domains", "domainname", "name", "url"] },
  { id: "status", label: "Status", kind: "enum", values: STATUS, syn: ["status", "listing status", "for sale"] },
  { id: "price", label: "Buy now price", kind: "money", syn: ["price", "buy now price", "buy now", "bin", "bin price", "buy it now", "buy it now price", "asking price", "list price", "listing price", "sale price", "fixed price", "selling price", "desired price"] },
  { id: "min", label: "Minimum offer", kind: "money", syn: ["min offer", "minimum offer", "offer minimum", "min", "minimum", "minimum price", "min price", "minimum bid", "min bid", "starting offer", "minimum sale value"] },
  { id: "floor", label: "Floor price", kind: "money", syn: ["floor", "floor price", "reserve", "reserve price", "auto accept price", "accept price"] },
  { id: "currency", label: "Currency", kind: "text", syn: ["currency", "cur", "currency code"] },
  { id: "sale_type", label: "Sale type", kind: "enum", values: SALE_TYPES, syn: ["sale type", "selling option", "sale setting", "sales option", "listing type", "price type", "sale option", "sale mode"] },
  { id: "lto", label: "Lease to own", kind: "enum", values: YES_NO, syn: ["lease to own", "lto", "rent to own", "payment plan"] },
  { id: "lto_months", label: "LTO months", kind: "number", syn: ["max lease period", "lease period", "lto period", "lto term", "lto months", "lease term", "installment months"] },
  { id: "category", label: "Category", kind: "text", syn: ["category", "categories", "industry"] },
  { id: "description", label: "Description", kind: "text", syn: ["description", "desc", "short description", "short desc"] },
  { id: "notes", label: "Notes", kind: "text", syn: ["notes", "note", "internal notes"] },
];
export const FIELD = Object.fromEntries(FIELDS.map((f) => [f.id, f]));
/** Extra fields only marketplaces use, filled from each domain's marketplace settings. */
export const MARKET_FIELDS = [{ id: "listing_url", label: "Listing URL (this marketplace)" }];
/** Values worked out from other fields. */
export const DERIVED_FIELDS = [{ id: "lto_term", label: "Lease-to-own months (0 when lease to own is off)" }];

export const customId = (name) => "x:" + name;
export const isCustom = (id) => typeof id === "string" && id.startsWith("x:");
export const fieldLabel = (id) => (isCustom(id) ? id.slice(2) : FIELD[id]?.label || [...MARKET_FIELDS, ...DERIVED_FIELDS].find((f) => f.id === id)?.label || id);

/** Best master field for a column header, or "" when nothing fits. */
export function guessField(header, customNames = []) {
  // "#domain name(required)", "Min Offer (USD)" and "Price *" read as "domain name", "min offer" and "price"
  const h = norm(String(header ?? "").replace(/\([^)]*\)/g, " ").replace(/^\s*#/, ""));
  if (!h) return "";
  for (const f of FIELDS) if (f.syn.includes(h) || norm(f.label) === h) return f.id;
  for (const c of customNames) if (norm(c) === h) return customId(c);
  return "";
}

/** Output formats for a column. */
export const FORMATS = [
  { id: "", label: "As is" },
  { id: "number", label: "Number, no separators" },
  { id: "integer", label: "Whole number" },
  { id: "YN", label: "Y / N" },
  { id: "yesno", label: "yes / no" },
  { id: "YesNo", label: "Yes / No" },
  { id: "TF", label: "TRUE / FALSE" },
  { id: "10", label: "1 / 0" },
  { id: "lower", label: "lower case" },
  { id: "upper", label: "UPPER CASE" },
  { id: "semi", label: "List with ; between items" },
  { id: "nocomma", label: "Text without commas" },
  { id: "pipe", label: "List with | between items" },
];

/** Canonical status from whatever a file says. Unknown words are kept as typed. */
export function toStatus(v) {
  const s = norm(v);
  if (!s) return "";
  if (["for sale", "own", "owned", "active", "listed", "yes", "y", "true", "1", "sell", "available", "live"].includes(s)) return "For sale";
  if (["paused", "inactive", "hidden", "not for sale", "no", "n", "false", "0", "keep", "hold", "draft", "unlisted"].includes(s)) return "Paused";
  if (["sold", "transferred", "sold out"].includes(s)) return "Sold";
  if (["dropped", "expired", "deleted", "lapsed", "drop"].includes(s)) return "Dropped";
  return String(v).trim();
}
export function toSaleType(v) {
  const s = norm(v).replace(/\s/g, "");
  if (!s) return "";
  if (["buynow", "bin", "fixed", "fixedprice", "buyitnow"].includes(s)) return "Buy now";
  if (["makeoffer", "offer", "offeronly", "requestprice", "makeanoffer", "offers"].includes(s)) return "Make offer";
  if (["buynoworoffer", "bin|offer", "binoffer", "both", "buynowandoffer", "buynow+offer", "binandoffer"].includes(s) || /bin.*offer|buynow.*offer/.test(s)) return "Buy now or offer";
  return "";
}
