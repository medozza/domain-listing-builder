// Per-domain checks shared by the screens: what a row still needs before every marketplace takes it.
import { STATUS } from "./fields.js";

/** What a row still needs before it can go everywhere. level: "req" (a marketplace refuses it) or "warn"; short: the few words the row itself shows. */
export function rowIssues(d, settings = {}) {
  const out = [];
  const st = d.status || "For sale";
  if (!STATUS.includes(st)) out.push({ level: "warn", msg: `Unknown status “${st}”`, short: "Unknown status" });
  if (st !== "For sale") return out;
  const explicitBin = d.sale_type === "Buy now" || d.sale_type === "Buy now or offer";
  if (d.min == null && d.sale_type !== "Buy now") out.push({ level: "req", msg: "Min offer missing (Afternic requires it)", short: "No min offer" });
  if (d.price == null && explicitBin) out.push({ level: "req", msg: "Buy now price missing for a buy-now listing", short: "No buy now price" });
  if (d.min != null && d.min < 20) out.push({ level: "req", msg: "Min offer under $20 (Afternic refuses it)", short: "Min offer under $20" });
  if (d.price != null && d.price < 95) out.push({ level: "req", msg: "Buy now under $95 (Deqo refuses it)", short: "Buy now under $95" });
  if (d.price != null && d.min != null && d.min > d.price) out.push({ level: "warn", msg: "Min offer above buy now price", short: "Min above buy now" });
  if (d.lto === "Yes" && d.lto_months == null) out.push({ level: "warn", msg: "Lease-to-own months missing", short: "No LTO months" });
  const cur = (d.currency || settings.currency || "USD").toUpperCase();
  if (cur !== "USD") out.push({ level: "warn", msg: `Prices in ${cur}: most marketplaces take USD only`, short: `Prices in ${cur}` });
  return out;
}
