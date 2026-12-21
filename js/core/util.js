// Small helpers shared by the engine and the screens. No browser-only APIs here,
// so the engine runs the same in the page and in Node tests.

export const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const uid = (p = "") => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Local date as YYYY-MM-DD (never the UTC date). */
export function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function localStamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${localDate(d)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Trim and collapse a cell value to a string. */
export const str = (v) => (v == null ? "" : String(v).replace(/\u00a0/g, " ").trim());

/** Lower-case header text with punctuation removed, for matching. */
export const norm = (s) => str(s).toLowerCase().replace(/[*_\-./()]+/g, " ").replace(/\s+/g, " ").trim();

/** Parse a money/number cell: "1,299", "$1299", "1 299.50" -> number; blank -> null. */
export function num(v) {
  if (v == null) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = str(v).replace(/[$€£¥\s]/g, "").replace(/^(usd|eur|gbp)/i, "").replace(/(usd|eur|gbp)$/i, "");
  if (!s) return null;
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  else if (/^-?\d+,\d{1,2}$/.test(s)) s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Display a number without thousands separators (upload files must not have them). */
export function plainNumber(n) {
  if (n == null || n === "") return "";
  const x = Number(n);
  if (!Number.isFinite(x)) return String(n);
  return Number.isInteger(x) ? String(x) : String(Math.round(x * 100) / 100);
}

/** Thousands-separated, for the screen only. */
export const showNumber = (n) => (n == null || n === "" ? "" : Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 }));

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
/**
 * Normalise a domain to its lookup key: lower case, punycode for IDNs, no scheme,
 * path or www. Returns "" when the text is not a domain name.
 */
export function domainKey(input) {
  let s = str(input).toLowerCase();
  if (!s) return "";
  s = s.replace(/^[a-z]+:\/\//, "").replace(/[/?#].*$/, "").replace(/^www\./, "").replace(/\.$/, "");
  if (!s || /\s/.test(s)) return "";
  if (/[^\x00-\x7f]/.test(s)) {
    try { s = new URL("http://" + s).hostname; } catch { return ""; }
  }
  const parts = s.split(".");
  if (parts.length < 2) return "";
  if (!parts.every((p) => LABEL.test(p))) return "";
  if (!/^(xn--[a-z0-9-]+|[a-z]{2,63})$/.test(parts[parts.length - 1])) return "";
  return s;
}

/** Keep the case the user typed (Afternic and others show it on the lander), drop scheme and spaces. */
export function domainDisplay(input) {
  const s = str(input).replace(/^[a-z]+:\/\//i, "").replace(/[/?#].*$/, "").replace(/^www\./i, "").replace(/\.$/, "");
  return s;
}

/** A store-safe id for a domain key (letters, digits and _ - . ~ : @ + only). */
export const keyId = (k) => k.replace(/[^a-z0-9._~:@+-]/g, (c) => "+" + c.codePointAt(0).toString(16));

/** Short stable hash (FNV-1a, 32 bit) as 8 hex characters. */
export function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** File names: letters, digits, spaces and . _ - only. */
export const safeFileName = (s) => str(s).replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim() || "file";

export const TRUE_WORDS = new Set(["y", "yes", "true", "1", "on", "x", "for sale", "own", "enabled"]);
export const FALSE_WORDS = new Set(["n", "no", "false", "0", "off", "disabled", "not for sale"]);
/** true / false / null (blank or unknown). */
export function truthy(v) {
  if (typeof v === "boolean") return v;
  const s = str(v).toLowerCase();
  if (!s) return null;
  if (TRUE_WORDS.has(s)) return true;
  if (FALSE_WORDS.has(s)) return false;
  return null;
}

export function base64FromBytes(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = "";
  for (let i = 0; i < u8.length; i += 0x8000) out += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(out);
}
export function bytesFromBase64(b64) {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}

export const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
