// Everything about one domain, in a panel on the right.
import { CircleCheck, Plus, Trash2, TriangleAlert } from "lucide-react";
import * as React from "react";

import { domainDisplay, domainKey, num, str } from "../../js/core/util.js";
import { ask, MarketBadge } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { SALE_OPTIONS, STATUS_OPTIONS } from "@/lib/options";
import { type Domain, type Issue, rowIssues, useWorkspace } from "@/lib/workspace";

export function Labeled({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return <label className={`flex min-w-0 flex-col gap-1.5 text-sm ${className}`}><span className="font-medium">{label}</span>{children}</label>;
}
export function Pick({ value, onChange, options, className = "w-full", ...rest }: { value: string; onChange: (v: string) => void; options: (string | [string, string])[]; className?: string; "aria-label"?: string }) {
  return (
    <NativeSelect className={className} value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      {options.map((o) => { const [v, l] = typeof o === "string" ? [o, o] : o; return <NativeSelectOption key={v} value={v}>{l}</NativeSelectOption>; })}
    </NativeSelect>
  );
}

type Form = Record<string, string>;
const text = (v: unknown) => (v == null ? "" : String(v));

export function DomainSheet({ domainKeyOpen, onClose, onRenamed }: { domainKeyOpen: string | null; onClose: () => void; onRenamed: (from: string, to: string) => void }) {
  const ws = useWorkspace();
  const d = domainKeyOpen ? ws.domains.get(domainKeyOpen) : undefined;
  const leave = React.useRef<() => void>(onClose);
  return (
    <Sheet open={!!d} onOpenChange={(o) => { if (!o) leave.current(); }}>
      <SheetContent className="w-full! gap-0 sm:max-w-xl!">{d ? <Editor key={d.key} d={d} leave={leave} onClose={onClose} onRenamed={onRenamed} /> : null}</SheetContent>
    </Sheet>
  );
}

function Editor({ d, leave, onClose, onRenamed }: { d: Domain; leave: React.RefObject<() => void>; onClose: () => void; onRenamed: (from: string, to: string) => void }) {
  const ws = useWorkspace();
  const [f, setF] = React.useState<Form>(() => ({
    domain: d.domain || d.key, status: d.status || "For sale", price: text(d.price), min: text(d.min), floor: text(d.floor), currency: text(d.currency),
    sale_type: text(d.sale_type), lto: text(d.lto), lto_months: text(d.lto_months), category: text(d.category), description: text(d.description), notes: text(d.notes),
  }));
  const [x, setX] = React.useState<[string, string][]>(() => {
    const names = new Set(["Registrar", ...ws.customNames()]);
    return [...names].map((n) => [n, text(d.x?.[n])]);
  });
  const [known] = React.useState(x.length);
  const [mk, setMk] = React.useState<Record<string, Form>>(() => Object.fromEntries(ws.profiles.map((p) => { const m = d.mk?.[p.id] || {}; return [p.id, { inc: text(m.inc), price: text(m.price), min: text(m.min), url: text(m.url) }]; })));
  const now = JSON.stringify([f, x, mk]);
  const [before] = React.useState(now);
  const dirty = now !== before;
  // closing the panel (Escape, the X, a click outside, Cancel) asks first when something was changed
  // the checks follow what is typed, before it is saved
  const issues: Issue[] = rowIssues({ ...d, status: f.status, price: num(f.price), min: num(f.min), currency: f.currency.trim(), sale_type: f.sale_type, lto: f.lto, lto_months: num(f.lto_months) }, ws.settings);
  const close = async () => {
    if (dirty && !(await ask("Close without saving?", "Discard changes", { danger: true, cancel: "Keep editing", detail: `Your changes to ${d.domain || d.key} will be lost.` }))) return;
    onClose();
  };
  React.useEffect(() => { leave.current = () => void close(); });
  React.useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);
  const [tab, setTab] = React.useState("details");
  const [err, setErr] = React.useState<{ id: string; msg: string } | null>(null);
  const fail = (id: string, msg: string) => {
    setErr({ id, msg });
    setTab(id.startsWith("mk:") ? "markets" : "details");
    setTimeout(() => document.getElementById("sheet-" + id)?.focus(), 50);
  };
  const clear = (id: string) => setErr((e) => (e?.id === id ? null : e));
  const mark = (id: string) => ({ id: "sheet-" + id, "aria-invalid": err?.id === id || undefined, "aria-describedby": err?.id === id ? "sheet-error" : undefined });
  const problem = (id: string) => (err?.id === id ? <span id="sheet-error" role="alert" className="flex items-start gap-1.5 text-sm text-destructive"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{err.msg}</span> : null);
  const set = (k: string) => (v: string) => { clear(k); setF((o) => ({ ...o, [k]: v })); };
  const field = (k: string, props: React.ComponentProps<typeof Input> = {}) => <><Input value={f[k]} onChange={(e) => set(k)(e.target.value)} {...mark(k)} {...props} />{problem(k)}</>;
  const setM = (id: string, k: string, v: string) => { clear(`mk:${id}:${k}`); setMk((o) => ({ ...o, [id]: { ...o[id], [k]: v } })); };

  const save = async () => {
    const key = domainKey(f.domain);
    if (!key) return fail("domain", f.domain.trim() ? `“${f.domain}” isn't a domain name. Use a form like example.com.` : "Type a domain name.");
    if (key !== d.key && ws.domains.has(key)) return fail("domain", `${f.domain} is already in your list.`);
    const bad = ["price", "min", "floor", "lto_months"].find((k) => f[k].trim() && num(f[k]) == null);
    if (bad) return fail(bad, `“${f[bad]}” isn't a number. Use digits, like 2500.`);
    for (const p of ws.profiles) for (const k of ["price", "min"]) {
      const v = mk[p.id]?.[k] ?? "";
      if (v.trim() && num(v) == null) return fail(`mk:${p.id}:${k}`, `“${v}” isn't a number. Use digits, like 2500.`);
    }
    const after: Domain = {
      ...structuredClone(d), key, domain: domainDisplay(f.domain), status: f.status, price: num(f.price), min: num(f.min), floor: num(f.floor),
      currency: f.currency.trim().toUpperCase(), sale_type: f.sale_type, lto: f.lto, lto_months: num(f.lto_months), category: f.category.trim(),
      description: f.description.trim(), notes: f.notes.trim(), x: {}, mk: { ...(d.mk || {}) },
    };
    for (const [n, v] of x) if (str(n) && str(v)) after.x![str(n)] = str(v);
    for (const [id, m] of Object.entries(mk)) {
      const r = { inc: m.inc, price: num(m.price), min: num(m.min), url: m.url.trim() };
      if (!r.inc && r.price == null && r.min == null && !r.url) delete after.mk![id];
      else after.mk![id] = r;
    }
    if (key !== d.key) onRenamed(d.key, key);
    onClose();
    if (await ws.commit(key === d.key ? [{ key, after }] : [{ key: d.key, after: null }, { key, after }], `edit of ${after.domain}`)) ws.undoToast(`Saved ${after.domain}`);
  };
  const remove = async () => {
    if (!(await ask(`Delete ${d.domain} from this list?`, "Delete", { danger: true, detail: "This changes only this app's list, not any marketplace." }))) return;
    onClose();
    if (await ws.commit([{ key: d.key, after: null }], `delete of ${d.domain}`)) ws.undoToast(`Deleted ${d.domain}`);
  };

  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle className="text-lg">{d.domain || d.key}</SheetTitle>
        <SheetDescription>{ws.profiles.filter((p) => ws.goesTo(d, p)).length} of {ws.profiles.length} marketplaces get this domain</SheetDescription>
        <div role="status" className="text-sm">
          {issues.length
            ? <ul className="flex flex-col gap-1 rounded-md bg-amber-100 px-3 py-2 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">{issues.map((i) => <li key={i.msg} className="flex gap-2"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{i.msg}</li>)}</ul>
            : <p className="flex items-center gap-2 text-muted-foreground">{f.status === "For sale" ? <><CircleCheck className="size-4 text-emerald-600 dark:text-emerald-400" />Ready: no problems found</> : `${f.status}: left out of the for-sale files`}</p>}
        </div>
      </SheetHeader>
      <Tabs value={tab} onValueChange={(v) => setTab(String(v))} className="min-h-0 flex-1 gap-0">
        <TabsList className="mx-4 mt-3"><TabsTrigger value="details">Prices and details</TabsTrigger><TabsTrigger value="markets">Per marketplace</TabsTrigger></TabsList>
        <TabsContent value="details" className="min-h-0 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-4">
            <Labeled label="Domain">{field("domain", { autoCapitalize: "none", autoCorrect: "off", spellCheck: false, inputMode: "url" })}</Labeled>
            <Labeled label="Status"><Pick value={f.status} onChange={set("status")} options={STATUS_OPTIONS.map((o) => o.value)} /></Labeled>
            <Labeled label="Min offer">{field("min", { inputMode: "decimal" })}</Labeled>
            <Labeled label="Buy now price">{field("price", { inputMode: "decimal" })}</Labeled>
            <Labeled label="Floor price">{field("floor", { inputMode: "decimal" })}</Labeled>
            <Labeled label="Currency">{field("currency", { maxLength: 3, placeholder: ws.settings.currency })}</Labeled>
            <Labeled label="Sale type" className="col-span-2"><Pick value={f.sale_type} onChange={set("sale_type")} options={[["", "Auto (from the prices)"], ...SALE_OPTIONS.slice(1).map((o) => o.value)]} /></Labeled>
            <Labeled label="Lease to own"><Pick value={f.lto} onChange={set("lto")} options={[["", "Not set"], "Yes", "No"]} /></Labeled>
            <Labeled label="Lease-to-own months">{field("lto_months", { inputMode: "numeric", disabled: f.lto !== "Yes" })}</Labeled>
            <Labeled label="Category" className="col-span-2">{field("category")}</Labeled>
            <Labeled label="Description" className="col-span-2"><Textarea value={f.description} onChange={(e) => set("description")(e.target.value)} placeholder="Shown to buyers. {domain} becomes the name." /></Labeled>
            <Labeled label="Notes (only for you)" className="col-span-2"><Textarea value={f.notes} onChange={(e) => set("notes")(e.target.value)} /></Labeled>
          </div>
          <h3 className="mt-6 mb-3 text-sm font-semibold">Extra fields</h3>
          <div className="flex flex-col gap-2">
            {x.map(([n, v], i) => (
              <div key={i} className="grid grid-cols-[10rem_1fr] items-center gap-2 text-sm">
                {i < known
                  ? <span className="truncate text-muted-foreground">{n}</span>
                  : <Input aria-label="Field name" placeholder="Field name" value={n} onChange={(e) => setX((o) => o.map((r, j) => (j === i ? [e.target.value, r[1]] : r)))} />}
                <Input aria-label={n || "Value"} value={v} onChange={(e) => setX((o) => o.map((r, j) => (j === i ? [r[0], e.target.value] : r)))} />
              </div>
            ))}
            <Button variant="ghost" size="sm" className="self-start" onClick={() => setX((o) => [...o, ["", ""]])}><Plus />Add a field</Button>
          </div>
        </TabsContent>
        <TabsContent value="markets" className="min-h-0 overflow-y-auto p-4">
          {ws.profiles.length === 0 ? <p className="text-sm text-muted-foreground">Add a marketplace first.</p> : null}
          <div className="flex flex-col divide-y">
            {ws.profiles.map((p) => (
              <div key={p.id} className="grid grid-cols-2 gap-2 py-3 sm:grid-cols-[1fr_7rem_6rem_6rem]">
                <div className="flex min-w-0 items-center gap-2 text-sm font-medium"><MarketBadge name={p.name} className="size-7 text-[10px]" /><span className="truncate">{p.name}</span></div>
                <Pick aria-label={`${p.name}: include`} value={mk[p.id]?.inc ?? ""} onChange={(v) => setM(p.id, "inc", v)} options={[["", "As usual"], ["Yes", "Always"], ["No", "Never"]]} />
                <Input aria-label={`${p.name}: buy now price`} inputMode="decimal" placeholder="Buy now" value={mk[p.id]?.price ?? ""} onChange={(e) => setM(p.id, "price", e.target.value)} {...mark(`mk:${p.id}:price`)} />
                <Input aria-label={`${p.name}: min offer`} inputMode="decimal" placeholder="Min offer" value={mk[p.id]?.min ?? ""} onChange={(e) => setM(p.id, "min", e.target.value)} {...mark(`mk:${p.id}:min`)} />
                {err?.id.startsWith(`mk:${p.id}:`) ? <div className="col-span-full">{problem(err.id)}</div> : null}
                <Input aria-label={`${p.name}: listing link`} className="col-span-full" placeholder="Listing link (optional)" value={mk[p.id]?.url ?? ""} onChange={(e) => setM(p.id, "url", e.target.value)} />
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>
      <SheetFooter className="flex-row border-t">
        <Button size="lg" onClick={save}>Save changes</Button>
        <Button size="lg" variant="outline" onClick={() => void close()}>Cancel</Button>
        <Button size="lg" variant="ghost" className="ms-auto text-destructive" onClick={remove}><Trash2 />Delete</Button>
      </SheetFooter>
    </>
  );
}
