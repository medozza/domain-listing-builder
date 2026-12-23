// Marketplaces: a list to compare commissions, with fees, steps and rules under each row, adding one from the ready-made list or its own template, and the editor.
import { Copy, MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { FACTS } from "../../js/core/facts.js";
import { newProfile as newProfileJs } from "../../js/core/build.js";
import { PRESETS as PRESETS_JS } from "../../js/core/presets-list.js";
import { analyzeTemplate as analyzeJs } from "../../js/core/template.js";
import { clone, num as numJs } from "../../js/core/util.js";
import { readFileBytes } from "../../js/io.js";
import { ask, Chips, Help, MarketBadge, PageHead } from "@/components/bits";
import { Pick } from "@/components/domain-sheet";
import { FileDrop } from "@/components/import-dialog";
import { MarketEditor } from "@/components/market-editor";
import { CHECKED, type Commission, commission, DetailRow, factsFor, type Facts, type Fee, Found, GoodToKnow, NameCell, NoMatch, Out, Part, PLAIN, rowClick, RowHead, SearchBox, siteOf, UploadSteps, Warn, webUrl, youKeep } from "@/components/market-info";
import { Pill, TONE } from "@/components/option-pill";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FMT_LABEL, formatOf } from "@/lib/exporting";
import { zipReady } from "@/lib/lazy";
import { cn } from "@/lib/utils";
import { message, type Profile, useWorkspace } from "@/lib/workspace";

const PRESETS = PRESETS_JS as unknown as { id: string; name: string; blurb: string; notes?: string }[];
const num = numJs as (v: unknown) => number | null;
export type Editing = { p: Profile; bytes: Uint8Array | null; isNew: boolean; preview?: any[][] };

type Show = "all" | "known" | "confirm";
const SORTS: [string, string][] = [["added", "In the order added"], ["fee", "Lowest commission"], ["name", "Name"], ["domains", "Most domains"]];
const money = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
/** One amount, or a range in whole dollars. */
const range = ([a, b]: [number, number]) => (a === b ? `$${money(a)}` : `$${money(Math.round(a))}–${money(Math.round(b))}`);
const sure = (c: Commission) => c.status === "ok" || c.status === "mine";

export function MarketplacesPage() {
  const ws = useWorkspace();
  const [editing, setEditing] = React.useState<Editing | null>(null);
  const [adding, setAdding] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [show, setShow] = React.useState<Show>("all");
  const [open, setOpen] = React.useState("");
  const [sample, setSample] = React.useState(String(ws.settings.samplePrice || 2500));
  if (editing) return <MarketEditor key={editing.p.id} start={editing} onClose={() => setEditing(null)} />;

  const sort = ws.settings.marketSort || "added", price = num(sample) || 0;
  const skip = new Set<string>(ws.settings.skipZip || []);
  const list = ws.list(), find = q.trim().toLowerCase();
  // an open row stays while you type its rate, even when that moves it to the other group
  const rows = ws.profiles.map((p) => ({ p, c: commission(p), n: list.filter((d) => ws.goesTo(d, p)).length, upload: p.out === "paste" ? "Paste" : FMT_LABEL[formatOf(p)] }));
  const known = rows.filter((r) => sure(r.c)).length;
  const shown = rows
    .filter((r) => (show === "all" || r.p.id === open || sure(r.c) === (show === "known")) && [r.p.name, siteOf(r.p), r.upload, r.p.mine?.memo || ""].some((t) => t.toLowerCase().includes(find)))
    .sort((a, b) => (sort === "name" ? a.p.name.localeCompare(b.p.name) : sort === "domains" ? b.n - a.n : sort === "fee" ? (a.c.lo ?? 999) - (b.c.lo ?? 999) || (a.c.hi ?? 999) - (b.c.hi ?? 999) : 0));
  const edit = (p: Profile) => setEditing({ p: clone(p) as Profile, bytes: null, isNew: false });
  const toggle = (id: string) => setOpen((o) => (o === id ? "" : id));
  const copy = async (src: Profile) => {
    const p = clone(src) as Profile;
    p.id = "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    p.name = src.name + " copy";
    if (src.preset) p.copyOf = src.preset;
    delete p.created; delete p.tplParts; delete p.preset;
    if (await ws.saveProfile(p, await ws.templateBytes(src).catch(() => null))) toast.success(`Made ${p.name}`);
  };
  const remove = async (p: Profile) => {
    if (await ask(`Remove ${p.name}?`, "Remove", { danger: true, detail: "This deletes its column setup and template. Your domains and history stay." })) await ws.deleteProfile(p.id);
  };
  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <PageHead title="Marketplaces" help={<p>Compare what each marketplace charges, and click one for its fees, upload steps and rules. The switch decides whether its file goes into the .zip on Export.</p>}>
        <Button size="lg" onClick={() => setAdding(true)}><Plus />Add marketplace</Button>
      </PageHead>
      {ws.profiles.length ? (
        <>
          <search className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <SearchBox label="Search marketplaces" placeholder="Search name or website" value={q} onChange={setQ} />
            <Chips<Show> label="Commission" value={show} onChange={(v) => { setShow(v); setOpen(""); }} items={[{ id: "all", label: "All", n: rows.length }, { id: "known", label: "Commission known", n: known }, { id: "confirm", label: "To confirm", n: rows.length - known }]} />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 text-sm max-sm:w-full lg:ms-auto">
              <label className="flex items-center gap-2 max-sm:w-full max-sm:justify-between"><span className="text-muted-foreground">If a domain sells for</span>
                <InputGroup className="h-9 w-32 bg-background"><InputGroupAddon>$</InputGroupAddon><InputGroupInput inputMode="decimal" className="tabular-nums" value={sample} onChange={(e) => setSample(e.target.value)} onBlur={() => { if (price > 0) void ws.saveSettings({ samplePrice: price }); else setSample(String(ws.settings.samplePrice || 2500)); }} /></InputGroup></label>
              <label className="flex items-center gap-2 max-sm:w-full max-sm:justify-between"><span className="text-muted-foreground">Sort by</span><Pick className="w-48" value={sort} onChange={(v) => void ws.saveSettings({ marketSort: v })} options={SORTS} /></label>
            </div>
            <Found n={shown.length} of={rows.length} />
          </search>
          <div className="overflow-x-auto rounded-lg border bg-background">
            <Table aria-label="Marketplaces">
              <TableHeader className="bg-muted"><TableRow className="hover:bg-transparent">
                <TableHead className="ps-4 max-sm:ps-3">Marketplace</TableHead><TableHead className="w-32 text-right max-sm:w-auto max-sm:px-1">Commission</TableHead><TableHead className="w-44 text-right max-sm:w-auto max-sm:ps-1 max-sm:pe-3 max-lg:pe-4">You keep</TableHead>
                <TableHead className="w-28 ps-8 max-xl:hidden">Upload</TableHead><TableHead className="w-24 text-right max-xl:hidden">Domains</TableHead><TableHead className="w-32 ps-8 max-lg:hidden">In the .zip</TableHead><TableHead className="w-14 max-lg:hidden"><span className="sr-only">Actions</span></TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {shown.map(({ p, c, n, upload }) => {
                  const on = !skip.has(p.id), keep = youKeep(price, c), isOpen = open === p.id;
                  const zip = <Switch aria-label={`Include ${p.name} in the .zip`} checked={on} onCheckedChange={(v) => void ws.saveSettings({ skipZip: v ? [...skip].filter((x) => x !== p.id) : [...skip, p.id] })} />;
                  const more = (
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button size="icon" variant="ghost" aria-label={`More for ${p.name}`}><MoreHorizontal /></Button>} />
                      <DropdownMenuContent align="end" className="w-44"><DropdownMenuItem onClick={() => edit(p)}><Pencil />Edit columns</DropdownMenuItem><DropdownMenuItem onClick={() => void copy(p)}><Copy />Duplicate</DropdownMenuItem><DropdownMenuItem variant="destructive" onClick={() => void remove(p)}><Trash2 />Remove</DropdownMenuItem></DropdownMenuContent>
                    </DropdownMenu>
                  );
                  return (
                    <React.Fragment key={p.id}>
                      <TableRow onClick={rowClick(() => toggle(p.id))} className="h-15 cursor-pointer">
                        <RowHead className="ps-4 max-sm:ps-3 max-sm:whitespace-normal"><NameCell p={p} open={isOpen} onToggle={() => toggle(p.id)} /></RowHead>
                        <TableCell className="text-right tabular-nums max-sm:px-1"><span className={cn("font-medium", c.lo == null && "font-normal text-muted-foreground")}>{c.text}</span>{c.status === "check" ? <span className="block text-amber-800 dark:text-amber-300">To confirm</span> : c.status === "mine" ? <span className="block text-muted-foreground">Your rate</span> : null}</TableCell>
                        <TableCell className="text-right tabular-nums max-sm:ps-1 max-sm:pe-3 max-lg:pe-4">{keep ? range(keep) : <span className="text-muted-foreground">Not known</span>}</TableCell>
                        <TableCell className="ps-8 max-xl:hidden">{upload}</TableCell>
                        <TableCell className="text-right tabular-nums max-xl:hidden">{n}</TableCell>
                        <TableCell className="ps-8 max-lg:hidden">{zip}</TableCell>
                        <TableCell className="pe-3 max-lg:hidden">{more}</TableCell>
                      </TableRow>
                      {isOpen ? (
                        <DetailRow span={7} label={`${p.name} details`}>
                          <div className="flex items-center justify-between gap-3 lg:col-span-3 xl:hidden"><span>{n} domain{n === 1 ? "" : "s"}, {upload}</span><span className="flex items-center gap-3 lg:hidden"><label className="flex items-center gap-2">In the .zip{zip}</label>{more}</span></div>
                          <Part title="What they charge"><Fees p={p} c={c} price={price} /></Part>
                          <Part title="How to upload"><UploadSteps p={p} /></Part>
                          <Part title="Good to know"><GoodToKnow p={p} /></Part>
                          <Mine key={p.id} p={p} onEdit={() => edit(p)} />
                        </DetailRow>
                      ) : null}
                    </React.Fragment>
                  );
                })}
                {!shown.length ? <NoMatch span={7} onClear={() => { setQ(""); setShow("all"); }}>{find ? <>No marketplace matches “{q.trim()}”.</> : "None in this group."}</NoMatch> : null}
              </TableBody>
            </Table>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed bg-background p-16 text-center"><p className="font-medium">No marketplaces yet</p><p className="max-w-sm text-sm text-muted-foreground">Pick the ones you sell on. {PRESETS.length} are ready to use, and any other works from its own template file.</p><Button size="lg" onClick={() => setAdding(true)}><Plus />Add marketplace</Button></div>
      )}
      <Dialog open={adding} onOpenChange={setAdding}><DialogContent className="flex max-h-[88svh] flex-col sm:max-w-2xl">{adding ? <AddDialog onTemplate={(e) => { setAdding(false); setEditing(e); }} /> : null}</DialogContent></Dialog>
    </div>
  );
}

/** Every rate with what it leaves you, where it came from and when it was checked. */
function Fees({ p, c, price }: { p: Profile; c: Commission; price: number }) {
  const f = factsFor(p);
  const left = (x: Fee) => { const k = youKeep(price, { lo: x.lo, hi: x.hi, min: x.own ? 0 : c.min, status: "ok", text: "" }); return k ? range(k) : ""; };
  return (
    <>
      {c.status === "mine" ? <p>You set your own rate, <b className="font-semibold">{c.text}</b>. “You keep” uses it.</p> : null}
      {f?.fees.length ? (
        <table className="w-full"><thead className="sr-only"><tr><th>Sale</th><th>Commission</th><th>You keep</th></tr></thead><tbody>{f.fees.map((x) => (
          <tr key={x.label} className="group align-top [&>td]:border-t first:[&>td]:border-0"><td className="py-1.5 pe-3">{x.label}</td><td className="py-1.5 text-right font-medium whitespace-nowrap tabular-nums">{x.lo === x.hi ? `${x.lo}%` : `${x.lo}–${x.hi}%`}</td><td className="py-1.5 ps-4 text-right whitespace-nowrap text-muted-foreground tabular-nums">{left(x)}</td></tr>
        ))}</tbody></table>
      ) : <p className="text-muted-foreground">{f ? "No published commission found. Ask them, or look in your account, then type it under Your details." : "Type its commission under Your details to compare it here."}</p>}
      {f?.min ? <p>At least ${f.min} per sale.</p> : null}
      {f?.status === "check" ? <Warn>This rate is old or unclear. Confirm it with them, then type it under Your details.</Warn> : null}
      {f?.source ? <p className="text-muted-foreground">Checked {CHECKED}. <Out href={f.source}>{f.sourceName ? `Source: ${f.sourceName}` : "See their fees page"}</Out></p> : null}
    </>
  );
}

/** What only the user knows: their own rate, the page they upload on, and a note. Saved when they leave a box. */
function Mine({ p, onEdit }: { p: Profile; onEdit: () => void }) {
  const ws = useWorkspace();
  const m = p.mine || {}, id = React.useId(), noSite = !factsFor(p);
  const [f, setF] = React.useState({ rate: m.rate == null ? "" : String(m.rate), upload: m.upload || "", site: m.site || "", memo: m.memo || "" });
  const [bad, setBad] = React.useState<Record<string, string>>({});
  const save = (k: keyof typeof f) => {
    const v = f[k].trim();
    let out: string | number | undefined = v || undefined;
    if (k === "rate" && v) { const n = num(v.replace("%", "")); if (n == null || !(n >= 0 && n <= 100)) return setBad((b) => ({ ...b, rate: "Type a number from 0 to 100" })); out = n; }
    if ((k === "upload" || k === "site") && v && !webUrl(v)) return setBad((b) => ({ ...b, [k]: "That isn't a web address" }));
    const now = ws.profile(p.id);
    if (!now || (now.mine?.[k] ?? undefined) === out) return;
    void ws.saveProfile({ ...now, mine: { ...(now.mine || {}), [k]: out } });
  };
  const box = (k: keyof typeof f, label: string, more: React.ComponentProps<"input"> = {}) => (
    <div className="flex min-w-0 flex-col gap-1.5"><label htmlFor={`${id}-${k}-in`} className="font-medium">{label}</label>
      <Input {...more} id={`${id}-${k}-in`} value={f[k]} aria-invalid={!!bad[k]} aria-describedby={`${id}-${k}`} onChange={(e) => { setF((o) => ({ ...o, [k]: e.target.value })); setBad((b) => ({ ...b, [k]: "" })); }} onBlur={() => save(k)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) save(k); }} />
      <span id={`${id}-${k}`} aria-live="polite" className="text-destructive empty:hidden">{bad[k]}</span></div>
  );
  return (
    <section className="flex flex-col gap-2.5 border-t pt-5 lg:col-span-3">
      <h2 className="font-semibold">Your details</h2>
      <div className={cn("grid gap-4 sm:grid-cols-2", noSite ? "lg:grid-cols-[9rem_1fr_1fr_1fr_auto]" : "lg:grid-cols-[9rem_1fr_1fr_auto]")}>
        {box("rate", "Your rate (%)", { inputMode: "decimal", placeholder: "Theirs" })}
        {noSite ? box("site", "Website", { ...PLAIN, inputMode: "url", placeholder: "example.com" }) : null}
        {box("upload", "Upload page", { ...PLAIN, inputMode: "url", placeholder: "Paste its address for a quick link" })}
        {box("memo", "Note", { placeholder: "Only for you" })}
        <Button size="default" variant="outline" className="self-start lg:mt-[1.75rem]" onClick={onEdit}><Pencil />Edit columns</Button>
      </div>
    </section>
  );
}

const commissionLine = (id: string) => { const c = commission({ preset: id } as Profile); return c.lo == null ? "Commission not known." : `Commission ${c.text}${c.status === "check" ? ", to confirm" : ""}.`; };
function AddDialog({ onTemplate }: { onTemplate: (e: Editing) => void }) {
  const ws = useWorkspace();
  const [q, setQ] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const have = new Set(ws.profiles.map((p) => p.preset).filter(Boolean));
  const left = PRESETS.filter((x) => !have.has(x.id));
  const add = async (ids: string[]) => {
    setBusy(true);
    try {
      const { presetProfile } = await import("../../js/core/presets.js");
      for (const id of ids) await ws.saveProfile(presetProfile(id).profile as unknown as Profile);
    } catch (e) { toast.error("Couldn't add them: " + message(e)); return; } finally { setBusy(false); }
    toast.success(ids.length === 1 ? `${PRESETS.find((x) => x.id === ids[0])!.name} added` : `${ids.length} marketplaces added`);
  };
  const fromFile = async (file: File) => {
    try {
      const bytes = await (readFileBytes as any)(file);
      await zipReady();
      const t: any = await (analyzeJs as any)(file.name, bytes);
      const base = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\b(template|sample|bulk|upload|example|file)\b/gi, "").replace(/\s+/g, " ").trim();
      onTemplate({ p: (newProfileJs as any)(base || "New marketplace", t, ws.customNames()), bytes, isNew: true, preview: t.preview });
    } catch (e) { toast.error("Couldn't read that template: " + message(e)); }
  };
  return (
    <>
      <DialogHeader><DialogTitle>Add marketplaces</DialogTitle><DialogDescription>Ready to use, built from each site's own template.</DialogDescription></DialogHeader>
      <div className="flex gap-2">
        <InputGroup className="h-9 flex-1"><InputGroupAddon><Search /></InputGroupAddon><InputGroupInput autoFocus aria-label="Search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></InputGroup>
        {left.length > 1 ? <Button size="lg" variant="outline" disabled={busy} onClick={() => void add(left.map((x) => x.id))}>Add all {left.length}</Button> : null}
      </div>
      <ul className="grid min-h-40 flex-1 content-start gap-2 overflow-y-auto sm:grid-cols-2">
        {PRESETS.filter((x) => x.name.toLowerCase().includes(q.trim().toLowerCase())).map((x) => (
          <li key={x.id} className="flex items-center gap-2.5 rounded-lg border p-2">
            <MarketBadge name={x.name} className="size-8" /><span className="min-w-0 flex-1 truncate text-sm font-medium">{x.name}</span>
            <Help label={`About ${x.name}`} className="w-96"><p className="font-medium">{x.blurb}</p><p>{commissionLine(x.id)}</p><ol className="flex list-decimal flex-col gap-1.5 ps-5">{(FACTS as Record<string, Facts>)[x.id].steps.map((t) => <li key={t}>{t}</li>)}</ol></Help>
            {have.has(x.id) ? <Pill className={TONE.good}>Added</Pill> : <Button variant="outline" aria-label={`Add ${x.name}`} disabled={busy} onClick={() => void add([x.id])}><Plus />Add</Button>}
          </li>
        ))}
      </ul>
      <FileDrop onFile={fromFile} title="Another site? Drop its upload template here" note="CSV or Excel, exactly as the site gives it" />
    </>
  );
}
