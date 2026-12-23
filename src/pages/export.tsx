// Export: a checklist of marketplaces with what goes out, in which format, and the downloads. Each row opens to its contents, problems and upload steps. History is its second tab.
import { CircleCheck, ClipboardCopy, Copy, Download, Eye, FileArchive, MoreHorizontal, TriangleAlert } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { fieldLabel } from "../../js/core/fields.js";
import { goTo } from "@/app";
import { ask, Chips, HoverInfo, MarketBadge, PageHead, Tip } from "@/components/bits";
import { DetailRow, Found, NameCell, NoMatch, Part, rowClick, RowHead, SearchBox, siteOf, UploadSteps, Warn } from "@/components/market-info";
import { Pill, TONE } from "@/components/option-pill";
import { Pick } from "@/components/domain-sheet";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { build, type Fmt, FMT_LABEL, formatOf, type Made, make, type Mode, ownFormat, type Pending, record, saveAll } from "@/lib/exporting";
import { cn } from "@/lib/utils";
import { type HistoryItem, message, type Profile, useWorkspace } from "@/lib/workspace";

const FMTS = Object.entries(FMT_LABEL) as [Fmt, string][];
const plural = (n: number, w: string, end = "s") => `${n} ${w}${n === 1 ? "" : end}`;

type Show = "all" | "look" | "ready" | "none";

export function ExportPage() {
  const ws = useWorkspace();
  const [mode, setMode] = React.useState<Mode>("all");
  const [pend, setPend] = React.useState<Pending>({ removals: {}, skipBad: {} });
  const [preview, setPreview] = React.useState<Profile | null>(null);
  const [paste, setPaste] = React.useState<Made | null>(null);
  const [off, setOff] = React.useState<Profile | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [show, setShow] = React.useState<Show>("all");
  const [open, setOpen] = React.useState("");
  const skip = new Set<string>(ws.settings.skipZip || []);
  const all = React.useMemo(() => { const list = ws.list(); return ws.profiles.map((p) => ({ p, b: build(p, mode, pend, list) })); }, [ws.dataVersion, mode, pend]);
  const going = all.filter(({ p, b }) => !skip.has(p.id) && b.rows.length + b.removalRows.length > 0);
  const rows = going.reduce((n, { b }) => n + b.rows.length, 0);
  const look = going.filter(({ b }) => b.counts.errors || b.counts.warnings).length;
  // search by marketplace, or by a domain to see which files carry it
  const find = q.trim().toLowerCase();
  const state = (p: Profile, b: any): Show => (!b.rows.length && !b.removalRows.length && (p.removal?.enabled || !b.gone.length) ? "none" : b.counts.errors || b.counts.warnings || (!p.removal?.enabled && b.gone.length) ? "look" : "ready");
  const found = all.map(({ p, b }) => ({ p, b, is: state(p, b), hits: find ? b.rows.filter((r: any) => r.domain.toLowerCase().includes(find)).map((r: any) => r.domain as string) as string[] : [] }));
  const shown = found.filter((r) => (show === "all" || r.is === show) && (!find || r.hits.length > 0 || r.p.name.toLowerCase().includes(find) || siteOf(r.p).toLowerCase().includes(find)));
  const hidden = going.filter(({ p }) => !shown.some((r) => r.p.id === p.id)).length;
  const inView = shown.map((r) => r.p.id), onInView = inView.filter((id) => !skip.has(id)).length;
  const count = (k: Show) => found.filter((r) => r.is === k).length;
  const toggle = (id: string) => setOpen((o) => (o === id ? "" : id));
  const setSkip = (ids: string[]) => void ws.saveSettings({ skipZip: ids });
  const setFormat = (ids: string[], f: string) => {
    const formats = { ...(ws.settings.formats || {}) };
    for (const id of ids) { const p = ws.profile(id)!; if (!f || f === ownFormat(p)) delete formats[id]; else formats[id] = f; }
    void ws.saveSettings({ formats });
  };
  const run = async (ps: Profile[], zip: boolean) => {
    setBusy(true);
    if (await saveAll(ps, mode, pend, zip)) setPend((o) => ({ ...o, removals: Object.fromEntries(Object.entries(o.removals).filter(([id]) => !ps.some((p) => p.id === id))) }));
    setBusy(false);
  };
  const openPaste = async (p: Profile) => {
    try { const [m] = await make([p], mode, pend, "txt"); if (m) setPaste(m); else toast(`Nothing to send to ${p.name}`); } catch (e) { toast.error(message(e)); }
  };
  const fmts = new Set(all.map(({ p }) => (formatOf(p) === ownFormat(p) ? "" : formatOf(p))));
  const allFmt = fmts.size === 1 ? [...fmts][0] : "mixed";
  const last = new Map<string, HistoryItem>();
  for (const h of ws.history) if (!last.has(h.pid)) last.set(h.pid, h);

  return (
    <Tabs defaultValue="files" className="flex min-h-full flex-col gap-4 p-4 md:p-6">
      <PageHead title="Export" help={<p>Each marketplace gets its own file. Download one, or the ticked ones in a .zip, then upload them on each site. Click a marketplace for what is in its file, what to check, and its upload steps.</p>}>
        <TabsList><TabsTrigger value="files">Files</TabsTrigger><TabsTrigger value="history">History{ws.history.length ? ` (${ws.history.length})` : ""}</TabsTrigger></TabsList>
      </PageHead>
      <TabsContent value="files" className="flex flex-col gap-4">
        {!ws.profiles.length ? <Nothing title="No marketplaces yet" text="Add the marketplaces you sell on, and their files appear here." action="Add marketplaces" to="marketplaces" />
          : !ws.domains.size ? <Nothing title="No domains yet" text="Add your domains first, and their files appear here." action="Go to Domains" to="domains" /> : (
          <>
            <div className="top-0 z-20 flex flex-wrap items-center gap-x-6 md:sticky gap-y-3 rounded-lg border bg-background p-3 shadow-xs">
              <label className="flex items-center gap-2 text-sm max-sm:w-full"><span className="shrink-0 text-muted-foreground max-sm:w-14">Include</span>
                <Pick className="w-48 max-sm:w-full max-sm:min-w-0 max-sm:flex-1" value={mode} onChange={(v) => setMode(v as Mode)} options={[["all", "Every listing"], ["changes", "Only new and changed"]]} /></label>
              <label className="flex items-center gap-2 text-sm max-sm:w-full"><span className="shrink-0 text-muted-foreground max-sm:w-14">Save as</span>
                <Pick className="w-56 max-sm:w-full max-sm:min-w-0 max-sm:flex-1" value={allFmt} onChange={(v) => { if (v !== "mixed") setFormat(ws.profiles.map((p) => p.id), v); }}
                  options={[["", "Each site's own format"], ...FMTS.map(([v, l]): [string, string] => [v, `All as ${l} (.${v})`]), ...(allFmt === "mixed" ? [["mixed", "Different per site"] as [string, string]] : [])]} /></label>
              <span className="text-sm text-muted-foreground tabular-nums">{plural(going.length, "file")} ticked, {plural(rows, "row")}. {look ? <b className="font-medium text-foreground">{look} need{look === 1 ? "s" : ""} a look.</b> : "No problems found."}{hidden ? ` The list below hides ${hidden} ticked file${hidden === 1 ? "" : "s"}.` : ""}</span>
              <Button size="lg" className="ms-auto max-sm:w-full" disabled={!going.length || busy} onClick={() => void run(going.map((g) => g.p), true)}><FileArchive />{busy ? "Making the files…" : "Download ticked files (.zip)"}</Button>
            </div>
            <search className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <SearchBox label="Search marketplaces or domains" placeholder="Search marketplace or domain" value={q} onChange={setQ} />
              <Chips<Show> label="Check" value={show} onChange={setShow} items={[{ id: "all", label: "All", n: found.length }, { id: "look", label: "Needs a look", n: count("look"), tone: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300" }, { id: "ready", label: "Ready", n: count("ready") }, { id: "none", label: "Nothing to send", n: count("none") }]} />
              <Found n={shown.length} of={found.length} />
            </search>
            <div className="overflow-x-auto rounded-lg border bg-background">
              <Table aria-label="Files to upload">
                <TableHeader className="bg-muted">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-10 ps-4 max-sm:w-8 max-sm:pe-1 max-sm:ps-3"><Checkbox aria-label={shown.length < found.length ? "Include the marketplaces shown in the .zip" : "Include every marketplace in the .zip"} disabled={!shown.length} checked={shown.length > 0 && onInView === shown.length} indeterminate={onInView > 0 && onInView < shown.length} onCheckedChange={(c) => setSkip(c ? [...skip].filter((id) => !inView.includes(id)) : [...new Set([...skip, ...inView])])} /></TableHead>
                    <TableHead>Marketplace</TableHead><TableHead className="w-52 max-lg:hidden">In the file</TableHead><TableHead className="w-40 max-lg:hidden">Check</TableHead><TableHead className="w-36 max-xl:hidden">Save as</TableHead>
                    <TableHead className="w-40 max-xl:hidden">Last file</TableHead><TableHead className="w-48 pe-4 text-right max-lg:w-auto"><span className="max-sm:sr-only">Actions</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map(({ p, b, hits }) => {
                    const n = b.rows.length, any = n + b.removalRows.length > 0, h = last.get(p.id), ticked = pend.removals[p.id]?.size || 0, isOpen = open === p.id;
                    const out = leftGroups(p, b).reduce((t, [, l]) => t + l.length, 0) + (b.skipped.unchanged || 0);
                    const check = <Check p={p} b={b} skipBad={!!pend.skipBad[p.id]} open={isOpen} onOpen={() => toggle(p.id)} />;
                    const forget = async () => { if (await ask(`Forget what was sent to ${p.name}?`, "Forget", { detail: "The next “only new and changed” file will hold every domain again." })) void ws.setSent(p.id, {}); };
                    return (
                      <React.Fragment key={p.id}>
                        <TableRow onClick={rowClick(() => toggle(p.id))} className={cn("h-15 cursor-pointer", (skip.has(p.id) || !any) && "text-muted-foreground")}>
                          <TableCell className="ps-4 max-sm:pe-1 max-sm:ps-3"><Checkbox aria-label={`Include ${p.name} in the .zip`} checked={!skip.has(p.id)} onCheckedChange={(c) => setSkip(c ? [...skip].filter((x) => x !== p.id) : [...skip, p.id])} /></TableCell>
                          <RowHead className="max-sm:whitespace-normal max-sm:px-1">
                            <NameCell p={p} open={isOpen} onToggle={() => toggle(p.id)}>
                              {/* a phone has no room for the columns: what matters sits under the name, the rest in the row's menu */}
                              <span className="flex flex-wrap items-center gap-x-2 text-muted-foreground tabular-nums min-[380px]:flex-nowrap min-[380px]:whitespace-nowrap lg:hidden"><span>{plural(n, "domain")}</span>{check}</span>
                            </NameCell>
                          </RowHead>
                          <TableCell className="tabular-nums max-lg:hidden">{any ? plural(n, "domain") : "Nothing"}{b.removalRows.length ? `, ${b.removalRows.length} off sale` : ""}
                            {hits.length ? <span className="block max-w-56 truncate text-muted-foreground">{hits[0]}{hits.length > 1 ? ` and ${hits.length - 1} more match` : ""}</span> : out ? <span className="block text-muted-foreground">{out} left out</span> : null}</TableCell>
                          <TableCell className="max-lg:hidden">{check}</TableCell>
                          <TableCell className="max-xl:hidden">
                            <span className="flex items-center gap-1">
                              <Pick aria-label={`${p.name}: save as`} className="w-24" value={formatOf(p)} onChange={(v) => setFormat([p.id], v)} options={FMTS} />
                              {formatOf(p) !== ownFormat(p) ? <HoverInfo trigger={<button type="button" aria-label="Not this site's own format" className="rounded-full p-1 text-amber-600 outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-amber-400"><TriangleAlert className="size-4" /></button>}>{wrongFormat(p)}</HoverInfo> : null}
                            </span>
                          </TableCell>
                          <TableCell className="text-muted-foreground tabular-nums max-xl:hidden">{h ? h.at : "None yet"}</TableCell>
                          <TableCell className="max-sm:px-1 sm:pe-4">
                            <span className="flex justify-end gap-1 max-sm:gap-0">
                              {p.out === "paste" ? <Button variant="outline" disabled={!n} onClick={() => void openPaste(p)}><ClipboardCopy />Copy</Button> : null}
                              <Tip text={`Download ${p.name}`}><Button size={p.out === "paste" ? "icon" : "default"} variant="outline" className={cn(p.out === "paste" && "max-sm:hidden")} aria-label={`Download ${p.name}`} disabled={!any || busy} onClick={() => void run([p], false)}><Download />{p.out === "paste" ? null : <span className="max-sm:sr-only">Download</span>}</Button></Tip>
                              <DropdownMenu>
                                <DropdownMenuTrigger render={<Button size="icon" variant="ghost" aria-label={`More for ${p.name}`}><MoreHorizontal /></Button>} />
                                <DropdownMenuContent align="end" className="w-60">
                                  <DropdownMenuItem disabled={!any} onClick={() => setPreview(p)}>Preview the rows</DropdownMenuItem>
                                  {p.out === "paste" ? <DropdownMenuItem className="sm:hidden" disabled={!any || busy} onClick={() => void run([p], false)}>Download the file</DropdownMenuItem> : null}
                                  {FMTS.map(([v, l]) => <DropdownMenuCheckboxItem key={v} className="xl:hidden" checked={formatOf(p) === v} onCheckedChange={() => setFormat([p.id], v)}>Save as {l}{v === ownFormat(p) ? " (its own format)" : ""}</DropdownMenuCheckboxItem>)}
                                  <DropdownMenuItem disabled={!p.removal?.enabled || !b.candidates.length} onClick={() => setOff(p)}>Take listings off sale{ticked ? ` (${ticked} ticked)` : ""}</DropdownMenuItem>
                                  <DropdownMenuItem disabled={!Object.keys(ws.sent[p.id] || {}).length} onClick={() => void forget()}>Forget what was sent</DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </span>
                          </TableCell>
                        </TableRow>
                        {isOpen ? (
                          <DetailRow span={7} label={`${p.name} details`}>
                            <Part title="In the file"><InFile p={p} b={b} hits={hits} onPreview={() => setPreview(p)} /></Part>
                            <Part title="Check before you upload"><Problems p={p} b={b} skipBad={!!pend.skipBad[p.id]} setSkipBad={(v) => setPend((o) => ({ ...o, skipBad: { ...o.skipBad, [p.id]: v } }))} /></Part>
                            <Part title="How to upload"><UploadSteps p={p} /></Part>
                          </DetailRow>
                        ) : null}
                      </React.Fragment>
                    );
                  })}
                  {!shown.length ? <NoMatch span={7} onClear={() => { setQ(""); setShow("all"); }}>{find ? <>No marketplace or domain in these files matches “{q.trim()}”.</> : "None in this group."}</NoMatch> : null}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </TabsContent>
      <TabsContent value="history"><History /></TabsContent>
      <Dialog open={!!preview} onOpenChange={(o) => { if (!o) setPreview(null); }}><DialogContent className="max-h-[90svh] overflow-hidden sm:max-w-6xl">{preview ? <Preview p={preview} b={build(preview, mode, pend)} /> : null}</DialogContent></Dialog>
      <Dialog open={!!paste} onOpenChange={(o) => { if (!o) setPaste(null); }}><DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">{paste ? <Paste made={paste} onClose={() => setPaste(null)} onDone={async () => { setPaste(null); await record([paste], mode); toast.success(`Recorded ${paste.p.name}`); }} /> : null}</DialogContent></Dialog>
      <Sheet open={!!off} onOpenChange={(o) => { if (!o) setOff(null); }}>
        <SheetContent>{off ? (
          <>
            <SheetHeader><SheetTitle>Take off sale on {off.name}</SheetTitle><SheetDescription>Ticked domains get a row that removes or hides the listing. Nothing is ticked for you.</SheetDescription></SheetHeader>
            <div className="flex flex-col gap-1 overflow-y-auto p-4 pt-0">
              {build(off, mode, pend).candidates.map((c: any) => {
                const set = pend.removals[off.id] || new Set<string>();
                return <label key={c.key} className="flex cursor-pointer items-center gap-2.5 rounded-md p-2 text-sm hover:bg-accent"><Checkbox checked={set.has(c.key)} onCheckedChange={(v) => setPend((o) => { const next = new Set(o.removals[off.id] || []); if (v) next.add(c.key); else next.delete(c.key); return { ...o, removals: { ...o.removals, [off.id]: next } }; })} /><span className="flex-1">{c.domain}</span><span className="text-muted-foreground">{c.why}</span></label>;
              })}
            </div>
          </>
        ) : null}</SheetContent>
      </Sheet>
    </Tabs>
  );
}

function Nothing({ title, text, action, to }: { title: string; text: string; action: string; to: "domains" | "marketplaces" }) {
  return <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed bg-background p-16 text-center"><p className="font-medium">{title}</p><p className="text-sm text-muted-foreground">{text}</p><Button size="lg" onClick={() => goTo(to)}>{action}</Button></div>;
}

const wrongFormat = (p: Profile) => `${p.name} expects ${ownFormat(p) === "txt" ? "pasted text" : FMT_LABEL[ownFormat(p)]}. Its uploader may refuse a ${FMT_LABEL[formatOf(p)]} file.`;
const goneOf = (p: Profile, b: any): string[] => (p.removal?.enabled ? [] : b.gone);

/** One word on the file: ready, or how many rows to look at. The label opens the row, where the reasons are. */
function Check({ p, b, skipBad, open, onOpen }: { p: Profile; b: any; skipBad: boolean; open: boolean; onOpen: () => void }) {
  const gone = goneOf(p, b), bad = b.counts.errors, warn = b.counts.warnings;
  if (!b.rows.length && !gone.length) return <span className="text-muted-foreground">{b.removalRows.length ? "Ready" : "No rows"}</span>;
  if (!bad && !warn && !gone.length) return <span className="inline-flex items-center gap-2 align-middle"><CircleCheck className="size-4 text-emerald-600 dark:text-emerald-400" />Ready</span>;
  return <button type="button" aria-expanded={open} aria-label={`${bad ? `${bad} not valid` : warn ? `${warn} to look at` : `${gone.length} to remove`} in ${p.name}, show why`} onClick={onOpen} className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"><Pill icon={TriangleAlert} className={bad && !skipBad ? TONE.bad : TONE.warn}>{bad ? `${bad} not valid` : warn ? `${warn} to look at` : `${gone.length} to remove`}</Pill></button>;
}
function Problems({ p, b, skipBad, setSkipBad }: { p: Profile; b: any; skipBad: boolean; setSkipBad: (v: boolean) => void }) {
  const ws = useWorkspace();
  const gone = goneOf(p, b), bad = b.counts.errors, odd = formatOf(p) !== ownFormat(p);
  const seen = new Map<string, string[]>();
  for (const r of b.rows) for (const i of r.issues) seen.set(i.msg, [...(seen.get(i.msg) || []), r.domain]);
  if (!seen.size && !gone.length && !odd) return <p className="flex items-center gap-2"><CircleCheck aria-hidden className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />{b.rows.length ? "No problems found." : "Nothing to check."}</p>;
  return (
    <>
      {odd ? <Warn>{wrongFormat(p)}</Warn> : null}
      {seen.size ? <ul className="flex flex-col gap-2">{[...seen].slice(0, 8).map(([m, l]) => <li key={m}><span className="font-medium">{m}</span><span className="block text-muted-foreground">{names(l, 4)}</span></li>)}</ul> : null}
      {bad ? <label className="flex items-center gap-2"><Checkbox checked={skipBad} onCheckedChange={(c) => setSkipBad(!!c)} />Leave rows that aren't valid out of the file</label> : null}
      {gone.length ? <div className="flex flex-col items-start gap-2"><p>Sent to {p.name} before but not in this file: {names(gone.map((k) => ws.domains.get(k)?.domain || k), 8)}. Take them off by hand there.</p>
        <Button size="sm" variant="outline" onClick={() => { const s = { ...(ws.sent[p.id] || {}) }; for (const k of gone) delete s[k]; void ws.setSent(p.id, s); }}>Done, stop reminding me</Button></div> : null}
    </>
  );
}
const names = (l: string[], max: number) => l.slice(0, max).join(", ") + (l.length > max ? ` and ${l.length - max} more` : "");
/** Why domains stay out of a file, with the domains. */
function leftGroups(p: Profile, b: any): [string, string[]][] {
  const s = b.skipped, rule = p.only?.field ? `${(fieldLabel as any)(p.only.field)} ${p.only.not ? "contains" : "doesn't contain"} “${p.only.text}”` : "";
  return ([["Not for sale", s.notForSale], ["Set to Never here", s.optOut], ["On your never-export list", s.blocked], [rule, s.filtered]] as [string, string[]][]).filter(([, l]) => l?.length);
}
function InFile({ p, b, hits, onPreview }: { p: Profile; b: any; hits: string[]; onPreview: () => void }) {
  const ws = useWorkspace();
  const groups = leftGroups(p, b), all: string[] = b.rows.map((r: any) => r.domain), list = hits.length ? hits : all;
  return (
    <>
      {all.length ? <p>{hits.length ? <>{plural(hits.length, "match", "es")}: </> : null}{names(list, 8)}</p> : <p className="text-muted-foreground">No domain goes in{ws.domains.size && !groups.length && !b.skipped.unchanged ? "" : ", see why below"}.</p>}
      {all.length || b.removalRows.length ? <Button variant="outline" className="self-start" onClick={onPreview}><Eye />Preview the rows</Button> : null}
      {groups.length || b.skipped.unchanged ? (
        <div className="flex flex-col gap-1.5 border-t pt-2.5"><h3 className="font-medium">Left out</h3>
          {groups.map(([why, l]) => <p key={why}>{why}: <span className="text-muted-foreground">{names(l.map((k) => ws.domains.get(k)?.domain || k), 8)}</span></p>)}
          {b.skipped.unchanged ? <p>{b.skipped.unchanged} unchanged since the last file.</p> : null}</div>
      ) : null}
    </>
  );
}

/** The rows of a file as a table. Used here and in the marketplace editor. */
export function RowsTable({ p, rows, className }: { p: Profile; rows: any[]; className?: string }) {
  return (
    <div className={cn("min-h-0 overflow-auto rounded-lg border", className)}>
      <table className="w-full text-sm">
        <thead className="sticky top-0 z-10 bg-muted"><tr>{p.template.cols.map((c: any, i: number) => <th key={i} className="px-3 py-2 text-start font-medium whitespace-nowrap">{c.raw || c.header}</th>)}<th className="px-3 py-2 text-start font-medium">Check</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className={cn("border-t", r.issues.length && "bg-amber-50 dark:bg-amber-500/10")}>{r.cells.map((v: any, j: number) => <td key={j} className="max-w-72 truncate px-3 py-1.5 whitespace-nowrap">{String(v ?? "")}</td>)}<td className="px-3 py-1.5 whitespace-nowrap">{r.removal ? "Off sale" : r.issues.map((x: any) => x.msg).join("; ") || "OK"}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
function Preview({ p, b }: { p: Profile; b: any }) {
  const look = b.rows.filter((r: any) => r.issues.length).length;
  const [only, setOnly] = React.useState(false);
  const rows = [...b.rows, ...b.removalRows].filter((r) => !only || r.issues.length);
  return (
    <>
      <DialogHeader><DialogTitle>{p.name}: {plural(b.rows.length, "row")}</DialogTitle><DialogDescription>This is what goes into the file, column by column.</DialogDescription></DialogHeader>
      {look ? <label className="flex items-center gap-2.5 text-sm"><Checkbox checked={only} onCheckedChange={(c) => setOnly(!!c)} />Only the {look} to look at</label> : null}
      <RowsTable p={p} rows={rows.slice(0, 400)} className="max-h-[65svh]" />
      {rows.length > 400 ? <p className="text-sm text-muted-foreground">Showing the first 400 of {rows.length}.</p> : null}
    </>
  );
}
function Paste({ made, onClose, onDone }: { made: Made; onClose: () => void; onDone: () => void }) {
  const [copied, setCopied] = React.useState<number[]>([]);
  const bs = made.file.batches || [];
  return (
    <>
      <DialogHeader><DialogTitle>{made.p.name}: {plural(made.file.lines?.length || 0, "line")} to paste</DialogTitle><DialogDescription>{bs.length > 1 ? `The site takes ${made.p.batch} at a time, so there are ${bs.length} parts.` : "Copy the text, then paste it on the site."}</DialogDescription></DialogHeader>
      {bs.map((t, i) => (
        <div key={i} className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-sm"><span className="font-medium">{bs.length > 1 ? `Part ${i + 1} of ${bs.length}` : "All lines"}</span>
            <Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(t); setCopied((c) => [...c, i]); } catch { toast.error("Couldn't copy. Select the text and press Ctrl+C."); } }}><Copy />{copied.includes(i) ? "Copied" : "Copy"}</Button></div>
          <textarea readOnly aria-label={`Part ${i + 1}`} rows={Math.min(8, t.split("\n").length)} value={t} className="w-full rounded-lg border bg-muted p-2.5 font-mono text-sm" />
        </div>
      ))}
      <DialogFooter><Button size="lg" variant="outline" onClick={onClose}>Close</Button><Button size="lg" onClick={onDone}>Record as pasted</Button></DialogFooter>
    </>
  );
}

function History() {
  const ws = useWorkspace();
  const [open, setOpen] = React.useState<HistoryItem | null>(null);
  if (!ws.history.length) return <div className="rounded-lg border border-dashed bg-background p-16 text-center text-sm text-muted-foreground">Files you download are listed here, with the domains in them.</div>;
  return (
    <div className="overflow-x-auto rounded-lg border bg-background">
      <Table>
        <TableHeader className="bg-muted"><TableRow className="hover:bg-transparent"><TableHead className="ps-4">When</TableHead><TableHead>Marketplace</TableHead><TableHead className="text-right">Rows</TableHead><TableHead className="ps-6">Included</TableHead><TableHead>File</TableHead></TableRow></TableHeader>
        <TableBody>{ws.history.map((h) => (
          <TableRow key={h.id} className="h-13">
            <TableCell className="ps-4 tabular-nums">{h.at}</TableCell>
            <TableCell><button type="button" onClick={() => setOpen(h)} className="flex items-center gap-2.5 rounded-md font-medium outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"><MarketBadge name={h.name} className="size-8" />{h.name}</button></TableCell>
            <TableCell className="text-right tabular-nums">{h.rows}{h.removals ? ` + ${h.removals} off` : ""}</TableCell>
            <TableCell className="ps-6">{h.mode === "changes" ? "New and changed" : "Every listing"}</TableCell>
            <TableCell className="text-muted-foreground">{h.file}</TableCell>
          </TableRow>
        ))}</TableBody>
      </Table>
      <Sheet open={!!open} onOpenChange={(o) => { if (!o) setOpen(null); }}>
        <SheetContent>{open ? (
          <>
            <SheetHeader><SheetTitle>{open.name}</SheetTitle><SheetDescription>{open.at}, {open.file}</SheetDescription></SheetHeader>
            <div className="flex-1 overflow-y-auto px-4 text-sm"><p className="mb-2 font-medium">{plural(open.rows, "domain")}</p><ul className="flex flex-col gap-1">{(open.domains || []).map((d) => <li key={d}>{d}</li>)}</ul>
              {open.removed?.length ? <><p className="mt-4 mb-2 font-medium">Taken off sale</p><ul>{open.removed.map((d) => <li key={d}>{d}</li>)}</ul></> : null}</div>
            <div className="border-t p-4"><Button size="lg" variant="ghost" className="text-destructive" onClick={async () => { const id = open.id; if (await ask("Delete this history entry?", "Delete", { danger: true, detail: "This removes the entry from History. “Only new and changed” still knows what you sent." })) { setOpen(null); void ws.deleteHistory(id); } }}>Delete this entry</Button></div>
          </>
        ) : null}</SheetContent>
      </Sheet>
    </div>
  );
}
