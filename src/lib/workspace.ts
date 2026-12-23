// The app's data: loads it from storage, keeps it in memory, saves changes and undoes them.
// Same storage and record format as before (js/store.js), so nothing saved earlier is lost.
import * as React from "react";
import { toast } from "sonner";

import * as buildJs from "../../js/core/build.js";
import * as checksJs from "../../js/core/checks.js";
import * as util from "../../js/core/util.js";
import { openStore as openStoreJs } from "../../js/store.js";

type Any = any;
export type Domain = {
  key: string; domain: string; status?: string; price?: number | null; min?: number | null; floor?: number | null;
  currency?: string; sale_type?: string; lto?: string; lto_months?: number | null; category?: string; description?: string; notes?: string;
  x?: Record<string, string>; mk?: Record<string, { inc?: string; price?: number | null; min?: number | null; url?: string }>; updated?: string;
};
export type Profile = { id: string; name: string; template: Any; out: string; cols: Any[]; preset?: string; notes?: string; only?: Any; removal?: Any; csv?: Any; tplParts?: number; created?: string; [k: string]: Any };
export type HistoryItem = { id: string; at: string; iso: string; pid: string; name: string; file: string; mode: string; rows: number; removals: number; domains: string[]; removed: string[]; warnings: number };
export type Settings = { currency: string; blocked: string[]; formats?: Record<string, string>; [k: string]: Any };
export type Change = { key: string; after: Domain | null };
export type Issue = { level: string; msg: string; short: string };

// settings that only change how a page looks, not what goes into a file
const LOOKS = new Set(["skipZip", "formats", "samplePrice", "marketSort"]);
const clone = util.clone as <T>(o: T) => T;
export const leftOut = buildJs.leftOut as (d: Domain, p: Profile, s: Settings) => string;
export const rowIssues = checksJs.rowIssues as (d: Partial<Domain>, s: Settings) => Issue[];
export const isForSale = (d: Partial<Domain>) => (d.status || "For sale") === "For sale";
export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

class Workspace {
  store: Any = null;
  mode = "";
  stale = false;
  loading = true;
  settings: Settings = { currency: "USD", blocked: [] };
  domains = new Map<string, Domain>();
  profiles: Profile[] = [];
  sent: Record<string, Record<string, string>> = {};
  history: HistoryItem[] = [];
  undoStack: { label: string; before: { key: string; rec: Domain | null }[] }[] = [];
  version = 0;
  /** Moves only when something that ends up in a file changed, so pages can keep the files they built. */
  dataVersion = 0;
  private tpl = new Map<string, Uint8Array>();
  private listeners = new Set<() => void>();

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  bump = (data = true) => { this.version++; if (data) this.dataVersion++; for (const fn of this.listeners) fn(); };

  async start() {
    try {
      this.store = await (openStoreJs as Any)();
      this.mode = this.store.mode;
      const data = await this.store.load();
      this.stale = !!data.stale;
      if (data.settings) this.settings = { currency: "USD", blocked: [], ...data.settings };
      this.domains = new Map(data.domains.filter((d: Any) => d && d.key).map((d: Any) => [d.key, d]));
      this.profiles = data.profiles.filter(Boolean).sort((a: Any, b: Any) => String(a.created || "").localeCompare(String(b.created || "")));
      this.sent = data.sent || {};
      this.history = data.history.filter(Boolean);
      this.sortHistory();
      if (!this.stale) await this.fixOldDynadot();
    } catch (e) {
      this.stale = true;
      toast.error("Your saved data couldn't be loaded: " + message(e), { duration: Infinity });
    }
    if (this.stale) toast.error("Your saved data couldn't be reached, so changes are paused. Reload the page to try again.", { duration: Infinity });
    this.loading = false;
    this.bump();
  }
  /** Dynadot was first set up to take only names registered there, which wrongly dropped external ones. Clear that rule where it was saved. */
  private async fixOldDynadot() {
    const p = this.profiles.find((x) => x.preset === "dynadot" && x.only?.field === "x:Registrar" && !x.only.not && String(x.only.text).toLowerCase() === "dynadot");
    if (!p) return;
    const { PRESETS } = await import("../../js/core/presets-list.js");
    const now = (PRESETS as Any[]).find((x) => x.id === "dynadot");
    if (await this.saveProfile({ ...p, only: undefined, notes: /Only domains in your Dynadot account/.test(p.notes || "") ? now.notes : p.notes })) toast.success("Dynadot now takes all your domains, not only the ones registered there");
  }
  private sortHistory() { this.history.sort((a, b) => String(b.iso || "").localeCompare(String(a.iso || ""))); }
  private paused() {
    if (this.stale) toast.error("Changes are paused until your saved data loads. Reload the page.");
    return this.stale;
  }

  list(): Domain[] {
    return [...this.domains.values()].sort((a, b) => (a.domain || a.key).localeCompare(b.domain || b.key, "en", { sensitivity: "base" }));
  }
  customNames(): string[] {
    const s = new Set<string>();
    for (const d of this.domains.values()) for (const k of Object.keys(d.x || {})) s.add(k);
    return [...s].sort((a, b) => a.localeCompare(b));
  }
  profile(id: string) { return this.profiles.find((p) => p.id === id); }
  goesTo(d: Domain, p: Profile) { return !leftOut(d, p, this.settings); }

  /** Apply domain changes, save them and allow undo. */
  async commit(changes: Change[], label: string, undoable = true) {
    if (this.paused()) return false;
    if (!changes.length) return true;
    const before = changes.map((c) => ({ key: c.key, rec: this.domains.has(c.key) ? clone(this.domains.get(c.key)!) : null }));
    const stamp = new Date().toISOString();
    for (const c of changes) {
      if (c.after) this.domains.set(c.key, { ...c.after, key: c.key, updated: stamp });
      else this.domains.delete(c.key);
    }
    if (undoable) { this.undoStack.push({ label, before }); if (this.undoStack.length > 50) this.undoStack.shift(); }
    this.bump();
    try {
      await Promise.all(changes.map((c) => (c.after ? this.store.saveDomain(this.domains.get(c.key)) : this.store.deleteDomain(c.key))));
    } catch (e) { toast.error("Couldn't save: " + message(e), { duration: Infinity }); }
    return true;
  }
  undo = async () => {
    const u = this.undoStack.pop();
    if (!u) return;
    // restore in reverse, so a rename (delete + add) comes back whole
    await this.commit([...u.before].reverse().map((b) => ({ key: b.key, after: b.rec })), "", false);
    toast.success("Undone: " + u.label);
  };
  /** A message with an Undo button for the change just made. */
  undoToast(msg: string) { toast.success(msg, { action: { label: "Undo", onClick: () => void this.undo() } }); }

  async saveSettings(patch: Partial<Settings>) {
    if (this.paused()) return;
    this.settings = { ...this.settings, ...patch };
    this.bump(Object.keys(patch).some((k) => !LOOKS.has(k)));
    try { await this.store.saveSettings(this.settings); } catch (e) { toast.error("Couldn't save settings: " + message(e)); }
  }
  /** Save a marketplace; bytes is a new template file to keep with it. */
  async saveProfile(p: Profile, bytes?: Uint8Array | null) {
    if (this.paused()) return false;
    const prof = clone(p);
    if (prof.template) delete prof.template.preview;
    prof.updated = new Date().toISOString();
    if (!prof.created) prof.created = prof.updated;
    try {
      if (bytes) {
        prof.tplParts = await this.store.saveTemplate(prof.id, util.base64FromBytes(bytes), p.tplParts || 0);
        this.tpl.set(prof.id, bytes);
      }
      await this.store.saveProfile(prof);
    } catch (e) { toast.error("Couldn't save the marketplace: " + message(e)); return false; }
    const i = this.profiles.findIndex((x) => x.id === prof.id);
    this.profiles = i >= 0 ? this.profiles.map((x, j) => (j === i ? prof : x)) : [...this.profiles, prof];
    this.bump();
    return true;
  }
  async deleteProfile(id: string) {
    const p = this.profile(id);
    if (!p) return;
    try { await this.store.deleteProfile(id, p.tplParts || 0); } catch (e) { toast.error("Couldn't remove it: " + message(e)); return; }
    this.profiles = this.profiles.filter((x) => x.id !== id);
    delete this.sent[id];
    this.tpl.delete(id);
    this.bump();
  }
  /** The template file behind a marketplace (needed to fill an Excel template and to re-read the layout). */
  async templateBytes(p: Profile): Promise<Uint8Array | null> {
    if (this.tpl.has(p.id)) return this.tpl.get(p.id)!;
    let bytes: Uint8Array | null = null;
    if (p.tplParts) bytes = util.bytesFromBase64(await this.store.loadTemplate(p.id, p.tplParts));
    else if (p.preset) {
      const ready = ((await import("../../js/core/presets-data.js")).PRESET_DATA as Any)[p.preset];
      if (ready?.template.file === p.template.file) bytes = util.bytesFromBase64(ready.b64);
    }
    if (bytes) this.tpl.set(p.id, bytes);
    return bytes;
  }
  async setSent(pid: string, map: Record<string, string>) {
    this.sent = { ...this.sent, [pid]: map };
    this.bump();
    try { await this.store.saveSent(pid, map); } catch (e) { toast.error(message(e)); }
  }
  async recordExport(p: Profile, built: Any, file: string, mode: string, sentMap: Record<string, string>) {
    const h: HistoryItem = {
      id: util.uid("h"), at: util.localStamp(), iso: new Date().toISOString(), pid: p.id, name: p.name, file, mode,
      rows: built.rows.length, removals: built.removalRows.length,
      domains: built.rows.map((r: Any) => r.domain), removed: built.removalRows.map((r: Any) => r.domain),
      warnings: built.rows.filter((r: Any) => r.issues.length).length,
    };
    this.history = [h, ...this.history];
    this.sent = { ...this.sent, [p.id]: sentMap };
    this.bump();
    try { await this.store.saveSent(p.id, sentMap); await this.store.addHistory(h); }
    catch (e) { toast.error("The file was saved, but its history entry wasn't: " + message(e)); }
  }
  async deleteHistory(id: string) {
    this.history = this.history.filter((h) => h.id !== id);
    this.bump();
    try { await this.store.deleteHistory(id); } catch (e) { toast.error(message(e)); }
  }

  async backup() {
    const templates: Record<string, string> = {};
    for (const p of this.profiles) {
      if (!p.tplParts) continue;
      const b = await this.templateBytes(p).catch(() => null);
      if (b) templates[p.id] = util.base64FromBytes(b);
    }
    return JSON.stringify({ app: "domain-listing-builder", version: 1, saved: new Date().toISOString(), settings: this.settings, domains: this.list(), profiles: this.profiles, sent: this.sent, history: this.history, templates });
  }
  async restore(data: Any) {
    if (data.settings) await this.saveSettings(data.settings);
    for (const p of data.profiles || []) {
      const b64 = data.templates?.[p.id];
      const q = { ...p };
      delete q.tplParts;
      await this.saveProfile(q, b64 ? util.bytesFromBase64(b64) : null);
    }
    for (const [pid, map] of Object.entries(data.sent || {})) await this.setSent(pid, map as Any);
    for (const h of data.history || []) if (!this.history.some((x) => x.id === h.id)) { this.history.push(h); await this.store.addHistory(h); }
    this.sortHistory();
    await this.commit((data.domains || []).filter((d: Any) => d && d.key).map((d: Any) => ({ key: d.key, after: d })), "restore");
  }
  async wipe() {
    for (const k of [...this.domains.keys()]) await this.store.deleteDomain(k);
    for (const p of [...this.profiles]) await this.deleteProfile(p.id);
    for (const h of this.history) await this.store.deleteHistory(h.id);
    this.domains = new Map(); this.history = []; this.sent = {}; this.undoStack = [];
    this.settings = { currency: "USD", blocked: [] };
    this.bump();
    await this.store.saveSettings(this.settings);
  }
}

export const ws = new Workspace();

/** The workspace, re-rendering this component whenever its data changes. */
export function useWorkspace() {
  React.useSyncExternalStore(ws.subscribe, () => ws.version);
  return ws;
}
