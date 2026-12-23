// Making the upload files: which format, building them, saving them, and recording what went out.
import { toast } from "sonner";

import * as buildJs from "../../js/core/build.js";
import { localDate } from "../../js/core/util.js";
import * as io from "../../js/io.js";
import { zipReady } from "@/lib/lazy";
import { type Domain, message, type Profile, ws } from "@/lib/workspace";

type Any = any;
export type Mode = "all" | "changes";
export type Fmt = "csv" | "xlsx" | "txt";
export const FMT_LABEL: Record<Fmt, string> = { csv: "CSV", xlsx: "Excel", txt: "Text" };
export const ownFormat = buildJs.ownFormat as (p: Profile) => Fmt;
export const formatOf = (p: Profile): Fmt => (ws.settings.formats?.[p.id] as Fmt) || ownFormat(p);
export const buildExport = buildJs.buildExport as (p: Profile, d: Domain[], o: Any) => Any;
const saveFile = io.saveFile as (n: string, d: Any) => Promise<string>;

export type Pending = { removals: Record<string, Set<string>>; skipBad: Record<string, boolean> };
export function build(p: Profile, mode: Mode, pend: Pending, list = ws.list()) {
  return buildExport(p, list, { settings: ws.settings, sent: ws.sent[p.id] || {}, mode, removals: pend.removals[p.id] || new Set() });
}
export type Made = { p: Profile; built: Any; file: { name: string; data: Any; batches?: string[]; lines?: string[] }; sent: Record<string, string> };

export async function make(profiles: Profile[], mode: Mode, pend: Pending, format?: Fmt): Promise<Made[]> {
  await zipReady();
  const out: Made[] = [];
  for (const p of profiles) {
    const b = build(p, mode, pend);
    if (b.counts.errors && !pend.skipBad[p.id]) throw new Error(`${p.name}: ${b.counts.errors} row${b.counts.errors === 1 ? " isn't" : "s aren't"} valid. Fix them, or leave them out in the check column.`);
    const built = { ...b, rows: b.rows.filter((r: Any) => !r.issues.some((i: Any) => i.level === "error")) };
    if (!built.rows.length && !built.removalRows.length) continue;
    const fmt = format || formatOf(p);
    const bytes = (buildJs.needsTemplate as Any)(p, fmt) ? await ws.templateBytes(p) : null;
    const file = await (buildJs.renderFile as Any)(built, bytes, new Date(), fmt);
    out.push({ p, built, file, sent: (buildJs.nextSent as Any)(ws.sent[p.id] || {}, built) });
  }
  return out;
}
export async function record(made: Made[], mode: Mode) {
  for (const m of made) await ws.recordExport(m.p, m.built, m.file.name, mode, m.sent);
}
/** Save one file, or several as a .zip. Returns true when something was saved. */
export async function saveAll(profiles: Profile[], mode: Mode, pend: Pending, zip: boolean): Promise<boolean> {
  try {
    const made = await make(profiles, mode, pend);
    if (!made.length) { toast(profiles.length === 1 ? `Nothing to send to ${profiles[0].name}` : "Nothing to send"); return false; }
    const name = zip ? `Listings ${localDate()}.zip` : made[0].file.name;
    const data = zip ? await (io.zipFiles as Any)(made.map((m) => m.file)) : made[0].file.data;
    if ((await saveFile(name, data)) !== "saved") { toast("Not saved, so nothing was recorded"); return false; }
    await record(made, mode);
    toast.success(zip ? `Saved ${made.length} files in ${name}` : `Saved ${name}`);
    return true;
  } catch (e) { toast.error(message(e)); return false; }
}
