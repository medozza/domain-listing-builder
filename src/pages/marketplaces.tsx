// Marketplaces: compact cards, adding one from the ready-made list or its own template, and the editor.
import { Copy, MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { newProfile as newProfileJs } from "../../js/core/build.js";
import { PRESETS as PRESETS_JS, presetProfile as presetProfileJs } from "../../js/core/presets.js";
import { analyzeTemplate as analyzeJs } from "../../js/core/template.js";
import { clone } from "../../js/core/util.js";
import { readFileBytes } from "../../js/io.js";
import { ask, Help, MarketBadge, PageHead } from "@/components/bits";
import { FileDrop } from "@/components/import-dialog";
import { MarketEditor } from "@/components/market-editor";
import { Pill, TONE } from "@/components/option-pill";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Switch } from "@/components/ui/switch";
import { FMT_LABEL, formatOf } from "@/lib/exporting";
import { cn } from "@/lib/utils";
import { message, type Profile, useWorkspace } from "@/lib/workspace";
import { Steps } from "@/pages/export";

const PRESETS = PRESETS_JS as unknown as { id: string; name: string; blurb: string; notes?: string }[];
const presetProfile = presetProfileJs as (id: string) => { profile: Profile };
export type Editing = { p: Profile; bytes: Uint8Array | null; isNew: boolean; preview?: any[][] };

export function MarketplacesPage() {
  const ws = useWorkspace();
  const [editing, setEditing] = React.useState<Editing | null>(null);
  const [adding, setAdding] = React.useState(false);
  const [q, setQ] = React.useState("");
  if (editing) return <MarketEditor key={editing.p.id} start={editing} onClose={() => setEditing(null)} />;

  const skip = new Set<string>(ws.settings.skipZip || []);
  const list = ws.list();
  const shown = ws.profiles.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const edit = (p: Profile) => setEditing({ p: clone(p) as Profile, bytes: null, isNew: false });
  const copy = async (src: Profile) => {
    const p = clone(src) as Profile;
    p.id = "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    p.name = src.name + " copy";
    delete p.created; delete p.tplParts; delete p.preset;
    if (await ws.saveProfile(p, await ws.templateBytes(src).catch(() => null))) toast.success(`Made ${p.name}`);
  };
  const remove = async (p: Profile) => {
    if (await ask(`Remove ${p.name}?`, "Remove", { danger: true, detail: "This deletes its column setup and template. Your domains and history stay." })) await ws.deleteProfile(p.id);
  };
  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <PageHead title="Marketplaces" help={<p>Each marketplace has its own file format. The switch decides whether its file goes into the .zip on Export. Click a card to change its columns and rules.</p>}>
        {ws.profiles.length > 8 ? <InputGroup className="h-9 w-52 bg-background"><InputGroupAddon><Search /></InputGroupAddon><InputGroupInput aria-label="Search marketplaces" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></InputGroup> : null}
        <Button size="lg" onClick={() => setAdding(true)}><Plus />Add marketplace</Button>
      </PageHead>
      {ws.profiles.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {shown.map((p) => {
            const n = list.filter((d) => ws.goesTo(d, p)).length, on = !skip.has(p.id);
            return (
              <li key={p.id} className={cn("relative flex items-center gap-3 rounded-lg border bg-background p-3 transition-colors hover:border-primary/50", !on && "opacity-65")}>
                <MarketBadge name={p.name} />
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => edit(p)} className="block max-w-full truncate rounded-sm text-start font-medium outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring">{p.name}</button>
                  <p className="text-sm text-muted-foreground tabular-nums">{n} domain{n === 1 ? "" : "s"}, {FMT_LABEL[formatOf(p)]}</p>
                </div>
                <div className="relative z-10 flex items-center gap-0.5">
                  <Help label={`About ${p.name}`} className="w-96"><Steps text={p.notes} /></Help>
                  <Switch aria-label={`Include ${p.name} in the .zip`} checked={on} onCheckedChange={(c) => void ws.saveSettings({ skipZip: c ? [...skip].filter((x) => x !== p.id) : [...skip, p.id] })} className="mx-1" />
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button size="icon" variant="ghost" aria-label={`More for ${p.name}`}><MoreHorizontal /></Button>} />
                    <DropdownMenuContent align="end" className="w-44"><DropdownMenuItem onClick={() => edit(p)}><Pencil />Edit</DropdownMenuItem><DropdownMenuItem onClick={() => void copy(p)}><Copy />Duplicate</DropdownMenuItem><DropdownMenuItem variant="destructive" onClick={() => void remove(p)}><Trash2 />Remove</DropdownMenuItem></DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed bg-background p-16 text-center"><p className="font-medium">No marketplaces yet</p><p className="max-w-sm text-sm text-muted-foreground">Pick the ones you sell on. {PRESETS.length} are ready to use, and any other works from its own template file.</p><Button size="lg" onClick={() => setAdding(true)}><Plus />Add marketplace</Button></div>
      )}
      <Dialog open={adding} onOpenChange={setAdding}><DialogContent className="flex max-h-[88svh] flex-col sm:max-w-2xl">{adding ? <AddDialog onTemplate={(e) => { setAdding(false); setEditing(e); }} /> : null}</DialogContent></Dialog>
    </div>
  );
}

function AddDialog({ onTemplate }: { onTemplate: (e: Editing) => void }) {
  const ws = useWorkspace();
  const [q, setQ] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const have = new Set(ws.profiles.map((p) => p.preset).filter(Boolean));
  const left = PRESETS.filter((x) => !have.has(x.id));
  const add = async (ids: string[]) => {
    setBusy(true);
    for (const id of ids) await ws.saveProfile(presetProfile(id).profile);
    setBusy(false);
    toast.success(ids.length === 1 ? `${PRESETS.find((x) => x.id === ids[0])!.name} added` : `${ids.length} marketplaces added`);
  };
  const fromFile = async (file: File) => {
    try {
      const bytes = await (readFileBytes as any)(file);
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
            <Help label={`About ${x.name}`} className="w-96"><p className="font-medium">{x.blurb}</p><Steps text={x.notes} /></Help>
            {have.has(x.id) ? <Pill className={TONE.good}>Added</Pill> : <Button variant="outline" aria-label={`Add ${x.name}`} disabled={busy} onClick={() => void add([x.id])}><Plus />Add</Button>}
          </li>
        ))}
      </ul>
      <FileDrop onFile={fromFile} title="Another site? Drop its upload template here" note="CSV or Excel, exactly as the site gives it" />
    </>
  );
}
