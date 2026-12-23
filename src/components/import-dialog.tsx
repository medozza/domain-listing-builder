// Add or import domains: paste a list or choose a file, match its columns, see what will change, import.
import { FileUp } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { parseCSV as parseCSVJs } from "../../js/core/csv.js";
import { FIELDS, isCustom } from "../../js/core/fields.js";
import * as master from "../../js/core/master.js";
import { str } from "../../js/core/util.js";
import * as xlsx from "../../js/core/xlsx.js";
import { readFileBytes } from "../../js/io.js";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Pick } from "@/components/domain-sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { zipReady } from "@/lib/lazy";
import { cn } from "@/lib/utils";
import { message, useWorkspace } from "@/lib/workspace";

const planImport = master.planImport as any, mergeImport = master.mergeImport as any, gridFromPaste = master.gridFromPaste as any;
const parseCSV = parseCSVJs as any;
type Src = { name: string; grid: any[][]; wb?: any; sheet?: string; plan: any };

/** A drop area that is also a file button. */
export function FileDrop({ onFile, title, note, accept = ".csv,.txt,.xlsx,.xltx" }: { onFile: (f: File) => void; title: string; note: string; accept?: string }) {
  const [over, setOver] = React.useState(false);
  return (
    <label
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}
      className={cn("flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-input p-6 text-center text-sm hover:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring", over && "border-primary bg-primary/10")}
    >
      <FileUp className="mb-1 size-6 text-primary" />
      <span className="font-medium">{title}</span>
      <span className="text-muted-foreground">{note}</span>
      <input type="file" className="sr-only" accept={accept} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }} />
    </label>
  );
}

export function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl">{open ? <Body onClose={onClose} /> : null}</DialogContent>
    </Dialog>
  );
}

function Body({ onClose }: { onClose: () => void }) {
  const ws = useWorkspace();
  const [src, setSrc] = React.useState<Src | null>(null);
  const [paste, setPaste] = React.useState("");
  const [blank, setBlank] = React.useState(false);
  const start = (s: Omit<Src, "plan">) => setSrc({ ...s, plan: planImport(s.grid, ws.profiles, ws.customNames()) });

  const readFile = async (file: File) => {
    try {
      const bytes = await (readFileBytes as any)(file);
      const ext = file.name.split(".").pop()!.toLowerCase();
      if (ext === "xls") throw new Error("Save the file as .xlsx or .csv first.");
      if (ext === "xlsx" || ext === "xltx") {
        await zipReady();
        const wb: any = await (xlsx.readXlsx as any)(bytes);
        const sh = wb.sheets.find((s: any) => s.state === "visible") || wb.sheets[0];
        start({ name: file.name, wb, sheet: sh.name, grid: (xlsx.sheetGrid as any)(sh, 50000) });
      } else {
        const t = new TextDecoder("utf-8").decode(bytes);
        const first = t.split(/\r?\n/)[0] || "";
        const delim = [";", "\t", "|"].find((d) => first.split(d).length > first.split(",").length) || ",";
        start({ name: file.name, grid: parseCSV(t, delim) });
      }
    } catch (e) { toast.error("Couldn't read that file: " + message(e), { duration: Infinity }); }
  };

  if (!src)
    return (
      <>
        <DialogHeader><DialogTitle>Add domains</DialogTitle><DialogDescription>Paste a list, or choose a file. Nothing is ever deleted by an import.</DialogDescription></DialogHeader>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">One domain per line, with its buy now price if you like</span>
          <Textarea autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} className="min-h-32 font-mono" placeholder={"example.com, 2500\nanother.io, 900"} value={paste} onChange={(e) => setPaste(e.target.value)} />
        </label>
        <Button size="lg" className="self-start" disabled={!paste.trim()} onClick={() => start({ name: "pasted text", grid: gridFromPaste(paste) })}>Check the columns</Button>
        <FileDrop onFile={readFile} title="Drop a CSV or Excel file, or click to choose" note="Your own sheet, or an export from Deqo, Above.com or a registrar" />
      </>
    );

  let res: any = null, err = "";
  try { res = mergeImport(src.grid, src.plan, ws.domains, { blankClears: blank }); } catch (e) { err = message(e); }
  const sample = src.grid.slice(src.plan.headerRow, src.plan.headerRow + 3);
  const custom = new Set<string>([...ws.customNames(), ...src.plan.cols.filter((c: any) => (isCustom as any)(c.target)).map((c: any) => c.target.slice(2))]);
  const targets: [string, string][] = [
    ["", "Ignore this column"], ...(FIELDS as any[]).map((f): [string, string] => [f.id, f.label]), ...[...custom].map((c): [string, string] => ["x:" + c, `Extra field: ${c}`]),
    ...ws.profiles.flatMap((p) => [["inc", "include"], ["price", "price"], ["min", "min offer"], ["url", "listing link"]].map(([k, l]): [string, string] => [`mk:${p.id}:${k}`, `${p.name}: ${l}`])),
  ];
  const n = res ? res.added + res.updated : 0;
  const go = async () => {
    onClose();
    if (await ws.commit(res.records.map((r: any) => ({ key: r.key, after: r })), `import of ${res.records.length}`)) ws.undoToast(`${res.added} added, ${res.updated} updated`);
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>Match the columns of {src.name}</DialogTitle>
        <DialogDescription>{src.plan.headerRow ? `Column names are on row ${src.plan.headerRow}.` : "This list has no header row."} Check where each column goes.</DialogDescription>
      </DialogHeader>
      {src.wb?.sheets.length > 1 ? (
        <Pick aria-label="Sheet" className="w-60" value={src.sheet!} options={src.wb.sheets.map((s: any) => s.name)} onChange={(v) => { const sh = src.wb.sheets.find((s: any) => s.name === v); start({ ...src, sheet: v, grid: (xlsx.sheetGrid as any)(sh, 50000) }); }} />
      ) : null}
      <div className="max-h-[45svh] overflow-auto rounded-lg border">
        <Table>
          <TableHeader className="bg-muted/60"><TableRow><TableHead>In your file</TableHead><TableHead>Example</TableHead><TableHead className="w-64">Goes to</TableHead></TableRow></TableHeader>
          <TableBody>
            {src.plan.cols.map((c: any) => (
              <TableRow key={c.i}>
                <TableCell className="font-medium">{c.header}</TableCell>
                <TableCell className="max-w-52 truncate text-muted-foreground">{sample.map((r) => r[c.i]).filter((v) => str(v)).slice(0, 2).join(", ")}</TableCell>
                <TableCell><Pick aria-label={`${c.header} goes to`} value={c.target} options={targets} onChange={(v) => setSrc({ ...src, plan: { ...src.plan, cols: src.plan.cols.map((o: any) => (o.i === c.i ? { ...o, target: v } : o)) } })} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <label className="flex items-center gap-2.5 text-sm"><Checkbox checked={blank} onCheckedChange={(c) => setBlank(!!c)} />Blank cells clear the saved value</label>
      {err ? <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800 dark:bg-red-500/20 dark:text-red-300">{err}</p> : (
        <div className="rounded-lg bg-muted p-3 text-sm">
          <p><b>{res.added}</b> new, <b>{res.updated}</b> updated, {res.unchanged} unchanged. Domains that aren't in this list stay as they are.</p>
          {res.invalid.length ? <p className="mt-1 text-red-700 dark:text-red-300">{res.invalid.length} skipped, not a domain name: {res.invalid.slice(0, 8).map((x: any) => x.text || `row ${x.row} (empty)`).join(", ")}{res.invalid.length > 8 ? "…" : ""}</p> : null}
          {res.repeated.length ? <p className="mt-1">{new Set(res.repeated).size === 1 ? "1 domain appears" : `${new Set(res.repeated).size} domains appear`} more than once; the last line wins.</p> : null}
        </div>
      )}
      <DialogFooter>
        <Button size="lg" variant="outline" onClick={() => setSrc(null)}>Back</Button>
        <Button size="lg" disabled={!!err || !n} onClick={go}>Import {n} domain{n === 1 ? "" : "s"}</Button>
      </DialogFooter>
    </>
  );
}
