// Turns a ready-made marketplace into a profile, with its own template file.
import { newProfile } from "./build.js";
import { PRESET_DATA } from "./presets-data.js";
import { blank, PRESETS } from "./presets-list.js";
import { clone } from "./util.js";

export { PRESETS };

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
