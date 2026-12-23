// Domains: one grid to see, edit, paste, filter and bulk-edit the whole list.
import { Columns3, Download, PanelRightOpen, Plus, Search, SquarePen, Trash2, Undo2, X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { masterTable as masterTableJs } from "../../js/core/master.js";
import { domainDisplay, domainKey, localDate, num } from "../../js/core/util.js";
import { writeSimpleXlsx } from "../../js/core/xlsx.js";
import { saveFile } from "../../js/io.js";
import { ask, Chips, HoverInfo, PageHead, Tip } from "@/components/bits";
import { DataGrid } from "@/components/data-grid/data-grid";
import { getDataGridSelectColumn } from "@/components/data-grid/data-grid-select-column";
import { DomainSheet, Labeled, Pick } from "@/components/domain-sheet";
import { ImportDialog } from "@/components/import-dialog";
import { OptionPill, Pill, TONE } from "@/components/option-pill";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { useDataGrid } from "@/hooks/use-data-grid";
import { getFilterFn } from "@/lib/data-grid-filters";
import type { CellEditorProps } from "@/lib/data-grid-types";
import { CHECK_OPTIONS, LTO_OPTIONS, SALE_OPTIONS, STATUS_OPTIONS } from "@/lib/options";
import { zipReady } from "@/lib/lazy";
import { cn } from "@/lib/utils";
import { type Change, type Domain, isForSale, type Issue, leftOut, message, type Profile, rowIssues, useWorkspace, ws as store } from "@/lib/workspace";

const masterTable = masterTableJs as any;

type Row = {
  id: string; key: string; domain: string; status: string; min: number | null; price: number | null; floor: number | null; sale_type: string;
  lto: string; lto_months: number | null; registrar: string; category: string; goes: number; check: string;
};
type Chip = "all" | "ready" | "look" | "nomin" | "noprice" | "off";
const isDraft = (r: { id: string; key: string }) => !r.key;
const WHY: Record<string, string> = { blocked: "on your never-export list", optOut: "set to Never", notForSale: "not for sale", filtered: "left out by this marketplace's own rule" };

// A row keeps its id while its domain is typed or renamed, so the cursor stays where it is.
const rowIds = new Map<string, string>();
const rowId = (key: string) => rowIds.get(key) ?? key;
let draftNo = 0;
const newDraft = (): Row => ({ id: `new:${++draftNo}`, key: "", domain: "", status: "For sale", min: null, price: null, floor: null, sale_type: "Auto", lto: "Not set", lto_months: null, registrar: "", category: "", goes: 0, check: "" });

function toRow(d: Domain): Row {
  const issues = rowIssues(d, store.settings);
  return {
    id: rowId(d.key), key: d.key, domain: d.domain || d.key, status: d.status || "For sale", min: d.min ?? null, price: d.price ?? null, floor: d.floor ?? null,
    sale_type: d.sale_type || "Auto", lto: d.lto || "Not set", lto_months: d.lto_months ?? null, registrar: d.x?.Registrar ?? "", category: d.category ?? "",
    goes: store.profiles.filter((p) => store.goesTo(d, p)).length, check: issues.length ? "Needs a look" : isForSale(d) ? "Ready" : "Not for sale",
  };
}
/** Put a grid row's values onto a saved domain. */
function fromRow(r: Row, base: Partial<Domain>, key: string): Domain {
  const x = { ...(base.x || {}) };
  if (r.registrar.trim()) x.Registrar = r.registrar.trim(); else delete x.Registrar;
  return {
    ...base, key, domain: domainDisplay(r.domain), status: r.status || "For sale", min: num(r.min), price: num(r.price), floor: num(r.floor),
    sale_type: r.sale_type === "Auto" ? "" : r.sale_type || "", lto: r.lto === "Not set" ? "" : r.lto || "", lto_months: num(r.lto_months), category: (r.category || "").trim(), x, mk: base.mk || {},
  } as Domain;
}

/* ---------- cells ---------- */
const Open = React.createContext<(key: string) => void>(() => {});

function DomainCell({ row }: { row: Row }) {
  const open = React.useContext(Open);
  if (isDraft(row)) return <span className={cn("truncate", row.domain ? "font-medium" : "text-muted-foreground")}>{row.domain || "Type a domain…"}</span>;
  return (
    <span className="group/domain flex w-full min-w-0 items-center gap-1">
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="truncate font-medium">{row.domain}</span>
        {row.registrar || row.category ? <span className="truncate text-xs text-muted-foreground">{row.registrar || row.category}</span> : null}
      </span>
      <button type="button" tabIndex={-1} aria-label={`Open ${row.domain}`} title="Open details" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); open(row.key); }}
        className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-primary/10 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
        <PanelRightOpen className="size-4" />
      </button>
    </span>
  );
}
function TextEditor({ value, pendingChar, onValueChange, onCommit }: CellEditorProps) {
  const first = React.useRef(true);
  React.useEffect(() => { if (first.current && pendingChar) onValueChange(pendingChar); first.current = false; }, [pendingChar, onValueChange]);
  return <Input autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="url" aria-label="Domain" className="h-12 min-w-60 rounded-none border-0 bg-transparent px-2 shadow-none focus-visible:ring-0 dark:bg-transparent" value={String(value ?? "")} onChange={(e) => onValueChange(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); onCommit(); } }} />;
}
function MarketsCell({ row }: { row: Row }) {
  const d = store.domains.get(row.key);
  const total = store.profiles.length;
  if (!d || !total) return <span className="text-muted-foreground">{total ? "" : "None added"}</span>;
  const inn: Profile[] = [], out: [Profile, string][] = [];
  for (const p of store.profiles) { const why = leftOut(d, p, store.settings); if (why) out.push([p, why]); else inn.push(p); }
  return (
    <HoverInfo trigger={<button type="button" tabIndex={-1} onMouseDown={(e) => e.stopPropagation()} className={cn("-mx-1 h-7 rounded-md px-1 tabular-nums underline decoration-muted-foreground/40 decoration-dotted underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring", inn.length === total && "text-muted-foreground")}>{inn.length} of {total}</button>}>
      {inn.length ? <p><b className="font-medium">Goes to:</b> {inn.map((p) => p.name).join(", ")}</p> : <p>No marketplace gets this domain.</p>}
      {out.length ? <ul className="flex flex-col gap-0.5 text-muted-foreground">{out.map(([p, why]) => <li key={p.id}>{p.name}: {WHY[why] ?? why}</li>)}</ul> : null}
    </HoverInfo>
  );
}
function CheckCell({ row }: { row: Row }) {
  const d = store.domains.get(row.key);
  if (!d) return null;
  const issues: Issue[] = rowIssues(d, store.settings);
  const o = CHECK_OPTIONS.find((c) => c.value === row.check)!;
  if (!issues.length) return <OptionPill option={o} label={o.label} />;
  return (
    <HoverInfo align="end" trigger={<button type="button" tabIndex={-1} onMouseDown={(e) => e.stopPropagation()} className="max-w-full rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"><OptionPill option={o} label={issues[0].short + (issues.length > 1 ? ` +${issues.length - 1}` : "")} /></button>}>
      <ul className="flex list-disc flex-col gap-1 ps-4">{issues.map((i) => <li key={i.msg}>{i.msg}</li>)}</ul>
    </HoverInfo>
  );
}

const filterFn = getFilterFn<Row>() as any;
const money = { minimumFractionDigits: 0, maximumFractionDigits: 2 };
const COLUMNS: any[] = [
  getDataGridSelectColumn<Row>({ size: 44 }),
  { id: "domain", accessorKey: "domain", header: "Domain", size: 235, filterFn, enableHiding: false, cell: ({ row }: any) => <DomainCell row={row.original} />, meta: { label: "Domain", editor: TextEditor, parseValue: (t: string) => t.trim(), filter: "text" } },
  { id: "status", accessorKey: "status", header: "Status", size: 130, filterFn, meta: { label: "Status", variant: "select", options: STATUS_OPTIONS, emptyValue: "For sale", filter: "select", filterOptions: STATUS_OPTIONS } },
  { id: "min", accessorKey: "min", header: "Min offer", size: 122, filterFn, meta: { label: "Min offer", emptyLabel: "Not set", variant: "number", min: 0, format: money, filter: "number" } },
  { id: "price", accessorKey: "price", header: "Buy now", size: 122, filterFn, meta: { label: "Buy now", emptyLabel: "Not set", variant: "number", min: 0, format: money, filter: "number" } },
  { id: "sale_type", accessorKey: "sale_type", header: "Sale type", size: 136, filterFn, meta: { label: "Sale type", variant: "select", options: SALE_OPTIONS, emptyValue: "Auto", filter: "select", filterOptions: SALE_OPTIONS } },
  { id: "check", accessorKey: "check", header: "Check", size: 184, filterFn, enableCellEditing: false, cell: ({ row }: any) => <CheckCell row={row.original} />, meta: { label: "Check", filter: "select", filterOptions: CHECK_OPTIONS } },
  { id: "goes", accessorKey: "goes", header: "Marketplaces", size: 146, filterFn, enableCellEditing: false, cell: ({ row }: any) => <MarketsCell row={row.original} />, meta: { label: "Marketplaces", filter: "number" } },
  { id: "registrar", accessorKey: "registrar", header: "Registrar", size: 170, filterFn, meta: { label: "Registrar", variant: "text", filter: "text" } },
  { id: "floor", accessorKey: "floor", header: "Floor", size: 120, filterFn, meta: { label: "Floor", variant: "number", min: 0, format: money, filter: "number" } },
  { id: "lto", accessorKey: "lto", header: "Lease to own", size: 150, filterFn, meta: { label: "Lease to own", variant: "select", options: LTO_OPTIONS, emptyValue: "Not set", filter: "select", filterOptions: LTO_OPTIONS } },
  { id: "lto_months", accessorKey: "lto_months", header: "LTO months", size: 130, filterFn, meta: { label: "LTO months", variant: "number", min: 1, max: 120, step: 1, filter: "number" } },
  { id: "category", accessorKey: "category", header: "Category", size: 160, filterFn, meta: { label: "Category", variant: "text", filter: "text" } },
];

/* ---------- page ---------- */
export function DomainsPage() {
  const ws = useWorkspace();
  const [chip, setChip] = React.useState<Chip>("all");
  const [frozen, setFrozen] = React.useState<Set<string> | null>(null);
  const [q, setQ] = React.useState("");
  const [drafts, setDrafts] = React.useState<Row[]>([]);
  const [recent, setRecent] = React.useState<string[]>([]);
  const [openKey, setOpenKey] = React.useState<string | null>(null);
  const [importing, setImporting] = React.useState(false);
  const [bulk, setBulk] = React.useState<string[] | null>(null);
  const [narrow, setNarrow] = React.useState(() => window.innerWidth < 700);
  const box = React.useRef<HTMLDivElement>(null);
  const [height, setHeight] = React.useState(480);

  React.useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => { setHeight(Math.max(260, el.clientHeight - 2)); setNarrow(window.innerWidth < 700); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.isContentEditable) { e.preventDefault(); void ws.undo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ws]);

  const all = React.useMemo(() => ws.list(), [ws.version]);
  const groups = React.useMemo(() => {
    const sale = all.filter(isForSale);
    const look = all.filter((d) => rowIssues(d, ws.settings).length);
    return {
      all, look, ready: sale.filter((d) => !rowIssues(d, ws.settings).length), off: all.filter((d) => !isForSale(d)),
      nomin: sale.filter((d) => d.min == null && d.sale_type !== "Buy now"), noprice: sale.filter((d) => d.price == null),
    } satisfies Record<Chip, Domain[]>;
  }, [all, ws.version]);
  // the rows of a chip stay put while you fix them, until you pick the chip again
  const pickChip = (c: Chip) => { setChip(c); setFrozen(c === "all" ? null : new Set(groups[c].map((d) => rowId(d.key)))); };

  const rows = React.useMemo(() => {
    const qq = q.trim().toLowerCase();
    const at = new Map(recent.map((k, i) => [k, i]));
    const list = all.filter((d) => (!frozen || frozen.has(rowId(d.key))) && (!qq || [d.domain, d.key, d.x?.Registrar, d.category, d.notes].some((v) => (v || "").toLowerCase().includes(qq))));
    // domains added just now stay at the bottom, where they were typed
    list.sort((a, b) => (at.get(a.key) ?? -1) - (at.get(b.key) ?? -1));
    return [...list.map(toRow), ...drafts];
  }, [all, drafts, frozen, q, recent, ws.version]);

  const onDataChange = (next: Row[]) => {
    const prev = new Map(rows.map((r) => [r.id, r]));
    const changes: Change[] = [], keep: Row[] = [], added: string[] = [], bad: string[] = [], dup: string[] = [];
    const taken = new Set(ws.domains.keys());
    let edited = 0;
    for (const r of next) {
      const p = prev.get(r.id);
      prev.delete(r.id);
      if (p === r) { if (isDraft(r)) keep.push(r); continue; }
      const typed = String(r.domain ?? "").trim();
      const key = domainKey(typed);
      if (isDraft(r)) {
        if (!typed) { keep.push(r); continue; }
        if (!key || taken.has(key)) { (key ? dup : bad).push(typed); keep.push({ ...r, domain: "" }); continue; }
        taken.add(key); added.push(key); rowIds.set(key, r.id);
        changes.push({ key, after: fromRow({ ...r, domain: typed }, {}, key) });
      } else {
        const base = ws.domains.get(r.key);
        if (!base) continue;
        if (!key) { bad.push(typed || "(empty)"); continue; }
        if (key !== r.key) {
          if (taken.has(key)) { dup.push(typed); continue; }
          rowIds.set(key, r.id);
          changes.push({ key: r.key, after: null });
        }
        edited++;
        changes.push({ key, after: fromRow({ ...r, domain: typed }, base, key) });
      }
    }
    for (const r of prev.values()) if (!isDraft(r)) changes.push({ key: r.key, after: null });
    setDrafts(keep);
    if (added.length) setRecent((o) => [...o, ...added]);
    if (added.length && frozen) setFrozen(new Set([...frozen, ...added.map(rowId)]));
    if (bad.length) toast.error(`Not a domain name: ${bad.slice(0, 4).join(", ")}${bad.length > 4 ? "…" : ""}`);
    if (dup.length) toast.error(`Already in your list: ${dup.slice(0, 4).join(", ")}${dup.length > 4 ? "…" : ""}`);
    const label = added.length ? (added.length === 1 ? `adding ${ws.domains.get(added[0])?.domain ?? added[0]}` : `adding ${added.length} domains`) : `edit of ${edited} domain${edited === 1 ? "" : "s"}`;
    void ws.commit(changes, label);
  };

  // on a phone the name stays put and the prices come first
  const phone = narrow ? { columnOrder: ["select", "domain", "price", "min", "check", "status"], columnSizing: { domain: 188, price: 112, min: 112 } } : {};
  const { table, ...grid } = useDataGrid<Row>({
    data: rows, columns: COLUMNS, getRowId: (r) => r.id, onDataChange, enablePaste: true, enableUndoRedo: false, enableRowDeletion: false,
    createRow: () => newDraft(),
    initialState: { rowHeight: "medium", columnPinning: { start: ["select", "domain"], end: [] }, ...phone } as any,
  });
  const keysOf = (sel: Record<string, boolean>) => rows.filter((r) => sel[r.id] && !isDraft(r)).map((r) => r.key);
  const addDraft = () => {
    if (chip !== "all") pickChip("all");
    setQ("");
    const blank = drafts.find((r) => !r.domain);
    const r = blank ?? newDraft();
    if (!blank) setDrafts((o) => [...o, r]);
    setTimeout(() => { table.scrollToCell(r.id, "domain"); setTimeout(() => box.current?.querySelector<HTMLElement>(`[data-row-id="${r.id}"][data-column-id="domain"]`)?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })), 60); }, 60);
  };
  const removeRows = async (keys: string[]) => {
    const n = keys.length;
    if (!(await ask(`Delete ${n === 1 ? ws.domains.get(keys[0])?.domain : `${n} domains`} from this list?`, "Delete", { danger: true, detail: "This changes only this app's list, not any marketplace. You can undo it." }))) return;
    table.resetRowSelection(true);
    if (await ws.commit(keys.map((key) => ({ key, after: null })), `delete of ${n}`)) ws.undoToast(`Deleted ${n} domain${n === 1 ? "" : "s"}`);
  };
  const download = async () => {
    try {
      const { header, rows: r } = masterTable(ws.list(), ws.profiles);
      await zipReady();
      const bytes = await (writeSimpleXlsx as any)([{ name: "Domains", header, rows: r }]);
      if ((await (saveFile as any)(`Domain list ${localDate()}.xlsx`, bytes)) === "saved") toast.success("Domain list saved");
    } catch (e) { toast.error(message(e)); }
  };
  const last = ws.undoStack.at(-1);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4 md:p-6">
      <PageHead
        title="Domains"
        help={<ul className="flex list-disc flex-col gap-1.5 ps-4"><li>Double-click a cell, or press Enter, to edit it. Changes save by themselves.</li><li>Copy cells from Excel or Google Sheets and paste them here with Ctrl+V. Pasting past the last row adds domains.</li><li>Ctrl+Z undoes the last change.</li><li>Tick rows to edit many at once.</li></ul>}
      >
        {last ? <Tip text={`Undo ${last.label}`}><Button size="lg" variant="ghost" onClick={() => void ws.undo()}><Undo2 /><span className="max-sm:sr-only">Undo</span></Button></Tip> : null}
        <Button size="lg" variant="outline" onClick={download} disabled={!all.length}><Download /><span className="max-sm:sr-only">Download list</span></Button>
        <Button size="lg" variant="outline" onClick={() => setImporting(true)}>Import list</Button>
        <Button size="lg" onClick={addDraft}><Plus />Add domain</Button>
      </PageHead>
      <div className="flex flex-wrap items-center gap-2">
        <Chips<Chip> label="Show" value={chip} onChange={pickChip} items={[
          { id: "all", label: "All", n: all.length }, { id: "ready", label: "Ready", n: groups.ready.length, tone: TONE.good }, { id: "look", label: "Needs a look", n: groups.look.length, tone: TONE.warn },
          { id: "nomin", label: "No min offer", n: groups.nomin.length, tone: TONE.warn }, { id: "noprice", label: "No buy now", n: groups.noprice.length }, { id: "off", label: "Not for sale", n: groups.off.length },
        ]} />
        <div className="ms-auto flex w-full items-center gap-2 sm:w-auto">
          <InputGroup className="h-9 flex-1 bg-background sm:w-60">
            <InputGroupAddon><Search /></InputGroupAddon>
            <InputGroupInput type="search" enterKeyHint="search" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="[&::-webkit-search-cancel-button]:hidden" placeholder="Search" aria-label="Search domains" value={q} onChange={(e) => setQ(e.target.value)} />
          </InputGroup>
          <table.Subscribe selector={(s: any) => ({ v: s.columnVisibility, f: s.columnFilters })}>
            {({ v, f }: any) => (
              <>
                {f.length ? <Button size="lg" variant="outline" onClick={() => table.resetColumnFilters(true)}><X />Clear {f.length} filter{f.length === 1 ? "" : "s"}</Button> : null}
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button size="lg" variant="outline"><Columns3 />Columns</Button>} />
                  <DropdownMenuContent align="end" className="w-48">
                    {COLUMNS.slice(2).map((c) => (
                      <DropdownMenuCheckboxItem key={c.id} closeOnClick={false} checked={v[c.id] !== false} onCheckedChange={(on) => table.getColumn(c.id)?.toggleVisibility(!!on)}>{c.meta.label}</DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </table.Subscribe>
        </div>
      </div>
      <div ref={box} className="relative min-h-64 flex-1">
        <Open.Provider value={setOpenKey}>
          <DataGrid table={table} {...grid} height={height} stretchColumns aria-label="Domains" className={cn("[&_[role=grid]]:rounded-lg [&_[role=grid]]:bg-background", rows.length > 0 && "[&_[role=grid]]:min-h-(--grid-min-h) [&_[role=grid]]:content-start", rows.length < 8 && "[&_[data-slot=data-grid-footer]]:z-1")} style={{ "--grid-min-h": `${Math.min(440, height)}px` } as React.CSSProperties} />
        </Open.Provider>
        {!rows.length ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-base font-medium">{all.length ? "No domain matches" : "No domains yet"}</p>
            <p className="max-w-sm text-sm text-muted-foreground">{all.length ? "Try another search or filter." : "Type one, paste a list, or bring in the sheet you already keep."}</p>
            {!all.length ? <div className="pointer-events-auto flex gap-2"><Button size="lg" onClick={addDraft}><Plus />Add domain</Button><Button size="lg" variant="outline" onClick={() => setImporting(true)}>Import list</Button></div> : null}
          </div>
        ) : null}
        <table.Subscribe selector={(s: any) => s.rowSelection}>
          {(sel: any) => {
            const keys = keysOf(sel);
            if (!keys.length) return null;
            return (
              <div role="toolbar" aria-label="Selected domains" data-grid-popover="" className="absolute inset-x-0 bottom-14 z-40 mx-auto flex w-fit items-center gap-1 rounded-xl border bg-popover p-1.5 ps-4 text-sm shadow-lg">
                <span className="me-2 font-medium tabular-nums">{keys.length} selected</span>
                <Button size="lg" onClick={() => setBulk(keys)}><SquarePen />Edit</Button>
                <Button size="lg" variant="ghost" className="text-destructive" onClick={() => void removeRows(keys)}><Trash2 />Delete</Button>
                <Tip text="Clear the selection"><Button size="icon" variant="ghost" aria-label="Clear the selection" onClick={() => table.resetRowSelection(true)}><X /></Button></Tip>
              </div>
            );
          }}
        </table.Subscribe>
      </div>
      {all.length ? <table.Subscribe selector={(s: any) => s.columnFilters}>{() => <Totals rows={table.getRowModel().rows.map((r: any) => r.original)} of={all.length} />}</table.Subscribe> : null}
      <DomainSheet domainKeyOpen={openKey} onClose={() => setOpenKey(null)} onRenamed={(from, to) => rowIds.set(to, rowId(from))} />
      <ImportDialog open={importing} onClose={() => setImporting(false)} />
      <BulkDialog keys={bulk} onClose={() => setBulk(null)} />
    </div>
  );
}

/** What the rows on screen add up to. Follows the search and every filter; a missing price is counted, not taken as zero. */
function Totals({ rows, of }: { rows: Row[]; of: number }) {
  const shown = rows.filter((r) => !isDraft(r));
  const sale = shown.map((r) => store.domains.get(r.key)!).filter((d) => d && isForSale(d));
  const sums = new Map<string, number>();
  let none = 0;
  for (const d of sale) {
    if (d.price == null) { none++; continue; }
    const cur = (d.currency || store.settings.currency || "USD").toUpperCase();
    sums.set(cur, (sums.get(cur) || 0) + d.price);
  }
  return (
    <p role="status" className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground tabular-nums">
      <span>{shown.length === of ? `${of} domain${of === 1 ? "" : "s"}` : `${shown.length} of ${of} domains`}</span>
      <span>{sale.length} for sale</span>
      {sums.size ? <span>Buy now total <b className="font-medium text-foreground">{[...sums].map(([c, n]) => `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${c}`).join(" + ")}</b></span> : null}
      {none ? <span>{none} without a buy now price</span> : null}
    </p>
  );
}

/* ---------- edit many ---------- */
const SAME = "same";
function BulkDialog({ keys, onClose }: { keys: string[] | null; onClose: () => void }) {
  return <Dialog open={!!keys} onOpenChange={(o) => { if (!o) onClose(); }}><DialogContent className="sm:max-w-lg">{keys ? <BulkForm keys={keys} onClose={onClose} /> : null}</DialogContent></Dialog>;
}
function BulkForm({ keys, onClose }: { keys: string[]; onClose: () => void }) {
  const ws = useWorkspace();
  const [f, setF] = React.useState({ status: SAME, sale_type: SAME, min: "", price: "", pct: "", registrar: "", mk: "", inc: "" });
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const save = async () => {
    const nums = { min: num(f.min), price: num(f.price), pct: num(f.pct) };
    for (const k of ["min", "price", "pct"] as const) if (f[k].trim() && nums[k] == null) return toast.error(`“${f[k]}” isn't a number.`);
    const changes = keys.map((key) => {
      const d = structuredClone(ws.domains.get(key)!);
      if (f.status !== SAME) d.status = f.status;
      if (f.sale_type !== SAME) d.sale_type = f.sale_type;
      if (nums.min != null) d.min = nums.min;
      if (nums.price != null) d.price = nums.price;
      if (nums.pct && d.price != null) d.price = Math.round(d.price * (1 + nums.pct / 100));
      if (f.registrar.trim()) d.x = { ...(d.x || {}), Registrar: f.registrar.trim() };
      if (f.mk) d.mk = { ...(d.mk || {}), [f.mk]: { ...(d.mk?.[f.mk] || {}), inc: f.inc } };
      return { key, after: d };
    });
    onClose();
    if (await ws.commit(changes, `edit of ${keys.length} domains`)) ws.undoToast(`Changed ${keys.length} domain${keys.length === 1 ? "" : "s"}`);
  };
  const same: [string, string] = [SAME, "No change"];
  const nothing = f.status === SAME && f.sale_type === SAME && ![f.min, f.price, f.pct, f.registrar].some((v) => v.trim()) && !f.mk;
  return (
    <>
      <DialogHeader><DialogTitle>Edit {keys.length} domain{keys.length === 1 ? "" : "s"}</DialogTitle><DialogDescription>Only what you fill in changes. You can undo it in one step.</DialogDescription></DialogHeader>
      <div className="grid grid-cols-2 gap-4">
        <Labeled label="Status"><Pick value={f.status} onChange={set("status")} options={[same, ...STATUS_OPTIONS.map((o) => o.value)]} /></Labeled>
        <Labeled label="Sale type"><Pick value={f.sale_type} onChange={set("sale_type")} options={[same, ["", "Auto"], ...SALE_OPTIONS.slice(1).map((o) => o.value)]} /></Labeled>
        <Labeled label="Min offer"><Input inputMode="decimal" placeholder="No change" value={f.min} onChange={(e) => set("min")(e.target.value)} /></Labeled>
        <Labeled label="Buy now price"><Input inputMode="decimal" placeholder="No change" value={f.price} onChange={(e) => set("price")(e.target.value)} /></Labeled>
        <Labeled label="Change buy now by %"><Input inputMode="decimal" placeholder="For example -10" value={f.pct} onChange={(e) => set("pct")(e.target.value)} /></Labeled>
        <Labeled label="Registrar"><Input placeholder="No change" value={f.registrar} onChange={(e) => set("registrar")(e.target.value)} /></Labeled>
        <Labeled label="Marketplace"><Pick value={f.mk} onChange={set("mk")} options={[["", "No change"], ...ws.profiles.map((p): [string, string] => [p.id, p.name])]} /></Labeled>
        <Labeled label="Include there"><Pick value={f.inc} onChange={set("inc")} options={[["", "As usual"], ["Yes", "Always"], ["No", "Never"]]} /></Labeled>
      </div>
      <DialogFooter><Button size="lg" variant="outline" onClick={onClose}>Cancel</Button><Button size="lg" disabled={nothing} onClick={save}>Change {keys.length} domain{keys.length === 1 ? "" : "s"}</Button></DialogFooter>
    </>
  );
}
