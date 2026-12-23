// Per-domain checks shared by the screens: what a row still needs before every marketplace takes it.
import { STATUS } from "./fields.js";

/** What a row still needs before it can go everywhere. level: "req" (a marketplace refuses it) or "warn". */
export function rowIssues(d, settings = {}) {
  const out = [];
  const st = d.status || "For sale";
  if (!STATUS.includes(st)) out.push({ level: "warn", msg: `Unknown status “${st}”` });
  if (st !== "For sale") return out;
  const explicitBin = d.sale_type === "Buy now" || d.sale_type === "Buy now or offer";
  if (d.min == null && d.sale_type !== "Buy now") out.push({ level: "req", msg: "Min offer missing (Afternic requires it)" });
  if (d.price == null && explicitBin) out.push({ level: "req", msg: "Buy now price missing for a buy-now listing" });
  if (d.min != null && d.min < 20) out.push({ level: "req", msg: "Min offer under $20 (Afternic refuses it)" });
  if (d.price != null && d.price < 95) out.push({ level: "req", msg: "Buy now under $95 (Deqo refuses it)" });
  if (d.price != null && d.min != null && d.min > d.price) out.push({ level: "warn", msg: "Min offer above buy now price" });
  if (d.lto === "Yes" && d.lto_months == null) out.push({ level: "warn", msg: "Lease-to-own months missing" });
  const cur = (d.currency || settings.currency || "USD").toUpperCase();
  if (cur !== "USD") out.push({ level: "warn", msg: `Prices in ${cur}: most marketplaces take USD only` });
  return out;
}
