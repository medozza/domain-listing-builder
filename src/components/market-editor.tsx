// One marketplace's setup: how each template column is filled, which domains go in, the file, and its notes.
import { ArrowLeft, Settings2, Upload } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import * as buildJs from "../../js/core/build.js";
import { DERIVED_FIELDS, FIELD, FIELDS, FORMATS, MARKET_FIELDS, SALE_TYPES, STATUS, YES_NO } from "../../js/core/fields.js";
import * as tplJs from "../../js/core/template.js";
import { num, str } from "../../js/core/util.js";
import { readFileBytes } from "../../js/io.js";
import { setLeaveGuard } from "@/app";
import { ask, Help, MarketBadge } from "@/components/bits";
import { Labeled, Pick } from "@/components/domain-sheet";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { buildExport } from "@/lib/exporting";
import { zipReady } from "@/lib/lazy";
import { cn } from "@/lib/utils";
import { message, type Profile, useWorkspace } from "@/lib/workspace";
import { RowsTable } from "@/pages/export";
import type { Editing } from "@/pages/marketplaces";

type Any = any;
const analyze: Any = async (...a: Any[]) => { await zipReady(); return (tplJs.analyzeTemplate as Any)(...a); }, remap = buildJs.remapRules as Any;
const WHEN: [string, string][] = [["", "Every domain"], ["bin", "Buy now only"], ["offer", "Offers only"], ["lto", "Lease to own only"]];
const Tick = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) => <label className="flex items-center gap-2.5 text-sm"><Checkbox checked={checked} onCheckedChange={(c) => onChange(!!c)} />{children}</label>;
const Card = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="flex flex-col gap-4 rounded-lg border bg-background p-5"><h2 className="font-medium">{title}</h2>{children}</section>;

export function MarketEditor({ start, onClose }: { start: Editing; onClose: () => void }) {
  const ws = useWorkspace();
  const [p, setP] = React.useState<Profile>(start.p);
  const [bytes, setBytes] = React.useState(start.bytes);
  const [preview, setPreview] = React.useState<Any[][] | undefined>(start.preview);
  const [dirty, setDirty] = React.useState(start.isNew);
  const [note, setNote] = React.useState("");
  const file = React.useRef<HTMLInputElement>(null);
  const t = p.template, csv = p.csv || {}, isX = t.kind === "xlsx";
  const patch = (o: Partial<Profile>) => { setDirty(true); setP((x) => ({ ...x, ...o }) as Profile); };
  const setCol = (j: number, o: Any) => patch({ cols: p.cols.map((r, i) => (i === j ? { ...r, ...o } : r)) });
  const setCsv = (o: Any) => patch({ csv: { ...csv, ...o } });

  React.useEffect(() => {
    if (preview) return;
    void (async () => { try { const b = await ws.templateBytes(p); if (b) setPreview((await analyze(t.file, b, { sheet: t.sheet || undefined, headerRow: t.headerRow })).preview); } catch { /* the preview is optional */ } })();
  }, []);
  const leave = React.useCallback(async () => !dirty || ask("Leave without saving?", "Discard changes", { danger: true, cancel: "Keep editing", detail: `Your changes to ${p.name} will be lost.` }), [dirty, p.name]);
  React.useEffect(() => { setLeaveGuard(leave); return () => setLeaveGuard(null); }, [leave]);

  const relayout = async (opts: Any) => {
    try {
      const b = bytes || (await ws.templateBytes(p));
      if (!b) throw new Error("The template file isn't here any more. Replace it with a new copy.");
      const n = await analyze(t.file, b, opts);
      setPreview(n.preview); delete n.preview;
      patch({ cols: remap(p.cols, n, ws.customNames()), template: n });
    } catch (e) { toast.error(message(e), { duration: Infinity }); }
  };
  const replace = async (f: File) => {
    try {
      const b = await (readFileBytes as Any)(f);
      const n = await analyze(f.name, b);
      const d = (tplJs.diffTemplates as Any)(t, n);
      const names = (l: Any[]) => l.map((c) => c.raw || c.header).join(", ");
      setNote(d.same ? "Same columns as before." : [d.added.length && `New: ${names(d.added)}.`, d.removed.length && `Gone: ${names(d.removed)}.`, d.moved.length && `Moved: ${names(d.moved)}.`].filter(Boolean).join(" ") + " Columns with the same name kept their setup.");
      setPreview(n.preview); delete n.preview; setBytes(b);
      patch({ cols: remap(p.cols, n, ws.customNames()), template: n, ...(n.kind !== "xlsx" && p.out === "xlsx" ? { out: "csv" } : {}) });
    } catch (e) { toast.error("Couldn't read that template: " + message(e), { duration: Infinity }); }
  };
  const save = async () => {
    if (!p.name.trim()) return toast.error("Give the marketplace a name.", { duration: Infinity });
    if (!p.cols.some((r) => r.src === "field" && r.field === "domain")) return toast.error("One column has to be filled from Domain.", { duration: Infinity });
    if (await ws.saveProfile({ ...p, name: p.name.trim() }, bytes)) { setLeaveGuard(null); toast.success(`${p.name} saved`); onClose(); }
  };
  const doms = ws.list();
  const built = React.useMemo(() => (doms.length ? buildExport(p, doms, { settings: ws.settings }) : null), [p, ws.version]);
  const custom = ws.customNames();
  const filterFields: [string, string][] = [["", "Any domain"], ...(FIELDS as Any[]).filter((f) => f.id !== "domain").map((f): [string, string] => [f.id, f.label]), ...[...new Set([...custom, ...(p.only?.field?.startsWith("x:") ? [p.only.field.slice(2)] : [])])].map((c): [string, string] => ["x:" + c, c])];

  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b bg-background px-4 py-3 md:px-6">
        <Button size="icon" variant="ghost" aria-label="Back to marketplaces" onClick={async () => { if (await leave()) onClose(); }}><ArrowLeft /></Button>
        <MarketBadge name={p.name || "?"} />
        <Input aria-label="Marketplace name" className="h-9 w-56 text-base font-medium" value={p.name} onChange={(e) => patch({ name: e.target.value })} />
        <span className="text-sm text-muted-foreground tabular-nums">{built ? `${built.rows.length} domains go in` : ""}</span>
        <Button size="lg" className="ms-auto" disabled={!dirty} onClick={() => void save()}>{start.isNew ? "Add marketplace" : "Save changes"}</Button>
      </div>
      <Tabs defaultValue="columns" className="gap-4 p-4 md:p-6">
        <div className="overflow-x-auto"><TabsList><TabsTrigger value="columns">Columns</TabsTrigger><TabsTrigger value="rules">Which domains</TabsTrigger><TabsTrigger value="file">File</TabsTrigger><TabsTrigger value="off">Off sale</TabsTrigger><TabsTrigger value="notes">Upload steps</TabsTrigger><TabsTrigger value="template">Template</TabsTrigger><TabsTrigger value="sample">Result</TabsTrigger></TabsList></div>

        <TabsContent value="columns" className="overflow-x-auto rounded-lg border bg-background">
          <table className="w-full min-w-[60rem] text-sm">
            <thead className="bg-muted text-start"><tr>{["Column in the file", "Filled from", "Value, or value if empty", "Format", "Fill for", ""].map((h) => <th key={h} className="px-3 py-2.5 text-start font-medium">{h}</th>)}</tr></thead>
            <tbody>{p.cols.map((r, j) => <ColRow key={j} r={r} c={t.cols[j]} set={(o) => setCol(j, o)} custom={custom} market={p.name} />)}</tbody>
          </table>
        </TabsContent>

        <TabsContent value="rules" className="flex max-w-3xl flex-col gap-4">
          <Card title="Which domains go in">
            <Pick aria-label="Domains" className="w-80" value={p.select === "all" ? "all" : "forsale"} onChange={(v) => patch({ select: v })} options={[["forsale", "Only domains for sale"], ["all", "Every domain (portfolio tools)"]]} />
            <div className="flex flex-wrap items-end gap-2">
              <Labeled label="And only where"><Pick className="w-52" value={p.only?.field || ""} onChange={(v) => patch({ only: v ? { ...(p.only || {}), field: v } : undefined })} options={filterFields} /></Labeled>
              {p.only?.field ? <><Pick aria-label="Rule" className="w-40" value={p.only.not ? "1" : ""} onChange={(v) => patch({ only: { ...p.only, not: !!v } })} options={[["", "contains"], ["1", "doesn't contain"]]} /><Input aria-label="Text" className="w-44" value={p.only.text || ""} onChange={(e) => patch({ only: { ...p.only, text: e.target.value } })} /></> : null}
            </div>
            <p className="text-sm text-muted-foreground">A domain's own “Always” or “Never” for this marketplace wins over these rules.</p>
          </Card>
          <Card title="Prices">
            <div className="grid gap-4 sm:grid-cols-3">
              <Labeled label="Change by %"><Input type="number" step="0.5" value={p.adjust?.pct ?? 0} onChange={(e) => patch({ adjust: { ...(p.adjust || {}), pct: num(e.target.value) || 0 } })} /></Labeled>
              <Labeled label="Rounding"><Pick value={p.adjust?.round || "none"} onChange={(v) => patch({ adjust: { ...(p.adjust || {}), round: v } })} options={[["none", "None"], ["whole", "Whole numbers"]]} /></Labeled>
              <Labeled label="Only accepts"><Input maxLength={3} placeholder="Any currency" value={p.currency || ""} onChange={(e) => patch({ currency: e.target.value.toUpperCase() })} /></Labeled>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="file" className="flex max-w-3xl flex-col gap-4">
          <Card title="File">
            <div className="grid gap-4 sm:grid-cols-2">
              <Labeled label="Format this site takes"><Pick value={p.out} onChange={(v) => patch({ out: v })} options={[["csv", "CSV"], ...(isX ? [["xlsx", "Excel (its template, filled in)"] as [string, string]] : []), ["txt", "Text file (.txt)"], ["paste", "Text to paste on the site"]]} /></Labeled>
              <Labeled label="File name"><Input value={p.fileName || "{name} {date}"} onChange={(e) => patch({ fileName: e.target.value })} /></Labeled>
              {p.out !== "xlsx" ? <Labeled label="Between the fields"><Pick value={csv.delimiter || ","} onChange={(v) => setCsv({ delimiter: v })} options={[[",", "Comma"], [";", "Semicolon"], ["|", "Pipe |"], ["\t", "Tab"], ...(p.out === "paste" ? [[" ", "Space"] as [string, string]] : [])]} /></Labeled> : null}
              {p.out === "paste" ? <Labeled label="Lines at a time (0 = all)"><Input type="number" min={0} value={p.batch ?? 0} onChange={(e) => patch({ batch: Math.max(0, Number(e.target.value) || 0) })} /></Labeled> : null}
              {p.out === "csv" || p.out === "txt" ? <Labeled label="Line endings"><Pick value={csv.eol === "\n" ? "lf" : "crlf"} onChange={(v) => setCsv({ eol: v === "lf" ? "\n" : "\r\n" })} options={[["crlf", "Windows"], ["lf", "Unix"]]} /></Labeled> : null}
            </div>
            {isX && t.saysCsv && p.out === "xlsx" ? <p className="text-sm text-amber-800 dark:text-amber-300">The template's own instructions ask for a CSV.</p> : null}
            {p.out === "csv" || p.out === "txt" ? (
              <div className="flex flex-col gap-2.5">
                <Tick checked={!!csv.quoteAll} onChange={(v) => setCsv({ quoteAll: v })}>Put quotes around every cell</Tick>
                <Tick checked={csv.trailingNewline !== false} onChange={(v) => setCsv({ trailingNewline: v })}>End with a line break</Tick>
                <Tick checked={!!csv.trimTrailing} onChange={(v) => setCsv({ trimTrailing: v })}>Drop empty cells at the end of a row</Tick>
                <Tick checked={!!csv.bom} onChange={(v) => setCsv({ bom: v })}>Start with a BOM (Excel shows accents better, some uploaders refuse it)</Tick>
                {t.headerRow > 1 ? <Tick checked={!!csv.keepAbove} onChange={(v) => setCsv({ keepAbove: v })}>Keep the template's lines above the header</Tick> : null}
                {t.subRows?.length ? <Tick checked={csv.keepBelow !== false} onChange={(v) => setCsv({ keepBelow: v })}>Keep the template's notes row under the header</Tick> : null}
              </div>
            ) : null}
          </Card>
        </TabsContent>

        <TabsContent value="off" className="max-w-3xl">
          <Card title="Taking a domain off sale">
            <Tick checked={!!p.removal?.enabled} onChange={(v) => patch({ removal: { cols: {}, ...(p.removal || {}), enabled: v } })}>This site's file can take a listing off sale</Tick>
            {p.removal?.enabled ? <><p className="text-sm text-muted-foreground">On Export you tick the domains. Each gets a row with its name and these values.</p><div className="grid gap-4 sm:grid-cols-2">{t.cols.map((c: Any, j: number) => (p.cols[j].src === "field" && p.cols[j].field === "domain" ? null : <Labeled key={j} label={c.raw || c.header}><Input value={p.removal.cols?.[j] ?? ""} onChange={(e) => { const cols = { ...(p.removal.cols || {}) }; if (e.target.value) cols[j] = e.target.value; else delete cols[j]; patch({ removal: { ...p.removal, cols } }); }} /></Labeled>))}</div></> : null}
          </Card>
        </TabsContent>

        <TabsContent value="notes" className="max-w-3xl"><Card title="Upload steps"><p className="text-sm text-muted-foreground">Shown when you open this marketplace on Marketplaces or Export. Changing them replaces the ready-made steps.</p><Textarea aria-label="Upload steps" className="min-h-48" value={p.notes || ""} onChange={(e) => patch({ notes: e.target.value })} /></Card></TabsContent>

        <TabsContent value="template" className="flex flex-col gap-4">
          <Card title={t.file}>
            <div className="flex flex-wrap items-end gap-4">
              {isX && t.sheets?.length > 1 ? <Labeled label="Sheet"><Pick className="w-48" value={t.sheet} options={t.sheets} onChange={(v) => void relayout({ sheet: v })} /></Labeled> : null}
              <Labeled label="Header row (0 = none)"><Input type="number" min={0} max={30} className="w-32" value={t.headerRow} onChange={(e) => void relayout({ sheet: t.sheet || undefined, headerRow: Math.max(0, Number(e.target.value) || 0) })} /></Labeled>
              <Button size="lg" variant="outline" onClick={() => file.current?.click()}><Upload />Replace with a newer template</Button>
              <input ref={file} type="file" className="hidden" accept=".csv,.txt,.xlsx,.xltx" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void replace(f); }} />
            </div>
            {note ? <p className="rounded-lg bg-muted p-3 text-sm">{note}</p> : null}
            {preview?.length ? <div className="overflow-x-auto rounded-lg border"><table className="text-sm"><tbody>{preview.slice(0, t.headerRow + 4).map((r, i) => <tr key={i} className={cn("border-b last:border-0", i + 1 === t.headerRow && "bg-muted font-medium")}><td className="px-3 py-1.5 text-muted-foreground tabular-nums">{i + 1}</td>{r.map((v, k) => <td key={k} className="px-3 py-1.5 whitespace-nowrap">{str(v)}</td>)}</tr>)}</tbody></table></div> : <p className="text-sm text-muted-foreground">No preview of this template.</p>}
          </Card>
        </TabsContent>

        <TabsContent value="sample">{!built ? <p className="text-sm text-muted-foreground">Add domains to see the result here.</p> : built.rows.length ? <RowsTable p={p} rows={built.rows.slice(0, 50)} className="max-h-[70svh] bg-background" /> : <p className="text-sm text-muted-foreground">No domain goes into this file with these rules.</p>}</TabsContent>
      </Tabs>
    </div>
  );
}

function ColRow({ r, c, set, custom, market }: { r: Any; c: Any; set: (o: Any) => void; custom: string[]; market: string }) {
  const list: string[] = c.list || [];
  const id = React.useId();
  const src = r.src === "field" ? "f:" + r.field : r.src;
  const name = c.raw || c.header;
  const extra = r.src === "field" && r.field.startsWith("x:") && !custom.includes(r.field.slice(2)) ? [r.field.slice(2)] : [];
  const pick = (v: string) => {
    if (v === "blank" || v === "fixed") return set({ src: v, field: "" });
    const field = v.slice(2), f = (FIELD as Any)[field];
    set({ src: "field", field, ...(f && (f.kind === "money" || f.kind === "number") && !r.fmt ? { fmt: "number" } : {}) });
  };
  const on = r.src !== "blank";
  const sel = "w-full";
  return (
    <tr className={cn("border-t", !on && "text-muted-foreground")}>
      <td className="px-3 py-2"><span className="flex items-center gap-2"><span className="w-6 shrink-0 text-xs text-muted-foreground">{c.letter}</span><span className="font-medium">{name}</span>{str(c.sample) || list.length ? <Help label={`About ${name}`}>{str(c.sample) ? <p>Example: {str(c.sample)}</p> : null}{list.length ? <p>Accepts: {list.slice(0, 20).join(", ")}{list.length > 20 ? "…" : ""}</p> : null}</Help> : null}</span></td>
      <td className="w-56 px-3 py-2">
        <NativeSelect aria-label={`${name}: filled from`} className={sel} value={src} onChange={(e) => pick(e.target.value)}>
          <NativeSelectOption value="blank">Leave empty</NativeSelectOption><NativeSelectOption value="fixed">Same for every domain</NativeSelectOption>
          <NativeSelectOptGroup label="Your domain list">{(FIELDS as Any[]).map((f) => <NativeSelectOption key={f.id} value={"f:" + f.id}>{f.label}</NativeSelectOption>)}</NativeSelectOptGroup>
          {custom.length + extra.length ? <NativeSelectOptGroup label="Extra fields">{[...custom, ...extra].map((n) => <NativeSelectOption key={n} value={"f:x:" + n}>{n}{extra.includes(n) ? " (no data yet)" : ""}</NativeSelectOption>)}</NativeSelectOptGroup> : null}
          <NativeSelectOptGroup label="Other">{[...(DERIVED_FIELDS as Any[]), ...(MARKET_FIELDS as Any[])].map((f) => <NativeSelectOption key={f.id} value={"f:" + f.id}>{f.label}</NativeSelectOption>)}</NativeSelectOptGroup>
        </NativeSelect>
      </td>
      <td className="w-52 px-3 py-2">{on ? <><Input aria-label={r.src === "fixed" ? `${name}: value` : `${name}: value if empty`} list={list.length ? id : undefined} placeholder={r.src === "fixed" ? "Text, or {domain}" : "Leave empty"} value={(r.src === "fixed" ? r.fixed : r.def) || ""} onChange={(e) => set(r.src === "fixed" ? { fixed: e.target.value } : { def: e.target.value })} />{list.length ? <datalist id={id}>{list.map((v) => <option key={v} value={v} />)}</datalist> : null}</> : null}</td>
      <td className="w-48 px-3 py-2">{on ? <Pick aria-label={`${name}: format`} className={sel} value={r.fmt || ""} onChange={(v) => set({ fmt: v })} options={(FORMATS as Any[]).map((f): [string, string] => [f.id, f.label])} /> : null}</td>
      <td className="w-44 px-3 py-2">{on ? <Pick aria-label={`${name}: fill for`} className={sel} value={r.when || ""} onChange={(v) => set({ when: v })} options={WHEN} /> : null}</td>
      <td className="w-32 px-3 py-2 text-end">{on ? <MoreRules r={r} name={name} list={list} set={set} market={market} /> : null}</td>
    </tr>
  );
}

function MoreRules({ r, name, list, set, market }: { r: Any; name: string; list: string[]; set: (o: Any) => void; market: string }) {
  const ws = useWorkspace();
  const map = r.map || {}, count = Object.keys(map).length + (r.req ? 1 : 0) + [r.min, r.max, r.maxLen].filter((v) => v != null && v !== "").length;
  const ours = React.useMemo(() => {
    if (r.src !== "field") return [];
    const base: string[] = r.field === "status" ? [...(STATUS as string[])] : r.field === "sale_type" ? [...(SALE_TYPES as string[])] : r.field === "lto" ? [...(YES_NO as string[])] : [];
    if (!base.length && (r.field.startsWith("x:") || r.field === "currency" || list.length)) for (const d of ws.list()) { const v = r.field.startsWith("x:") ? d.x?.[r.field.slice(2)] : r.field === "currency" ? d.currency || ws.settings.currency : (d as Any)[r.field]; if (v != null && v !== "" && !base.includes(String(v))) base.push(String(v)); if (base.length >= 40) break; }
    for (const k of Object.keys(map)) if (k && !base.includes(k)) base.push(k);
    return base;
  }, [r.src, r.field, ws.version]);
  const lim = (k: string, label: string) => <Labeled label={label}><Input inputMode="decimal" value={r[k] ?? ""} onChange={(e) => set({ [k]: e.target.value.trim() === "" ? null : num(e.target.value) })} /></Labeled>;
  return (
    <Popover>
      <PopoverTrigger render={<Button variant={count ? "secondary" : "ghost"} aria-label={`More rules for ${name}`}><Settings2 />{count ? `Rules (${count})` : "Rules"}</Button>} />
      <PopoverContent align="end" className="flex max-h-[70svh] w-96 flex-col gap-4 overflow-y-auto p-4 text-start">
        <Tick checked={!!r.req} onChange={(v) => set({ req: v })}>Warn when this is empty</Tick>
        <div className="grid grid-cols-3 gap-2">{lim("min", "Lowest")}{lim("max", "Highest")}{lim("maxLen", "Max letters")}</div>
        {ours.length ? <div className="flex flex-col gap-2"><p className="text-sm font-medium">Write it the way {market} wants</p>{ours.map((v) => <label key={v} className="grid grid-cols-2 items-center gap-2 text-sm"><span className="truncate">{v}</span><Input placeholder="Unchanged" value={map[v] ?? ""} onChange={(e) => { const m = { ...map }; if (e.target.value) m[v] = e.target.value; else delete m[v]; set({ map: m }); }} /></label>)}</div> : null}
      </PopoverContent>
    </Popover>
  );
}
