// What Marketplaces and Export share: the search box, the row that opens, links, fees and upload steps.
import { ChevronRight, Copy, ExternalLink, Search, TriangleAlert, X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import * as factsJs from "../../js/core/facts.js";
import { MarketBadge } from "@/components/bits";
import { Button, buttonVariants } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { TableCell, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { Profile } from "@/lib/workspace";

export type Fee = { label: string; lo: number; hi: number; own: boolean };
export type Facts = { site: string; status: "ok" | "check" | "none"; min?: number; fees: Fee[]; source?: string; sourceName?: string; warn?: string; steps: string[]; rules: string[]; ns?: string[] };
export type Commission = { lo: number | null; hi: number | null; min: number; status: "ok" | "check" | "none" | "mine"; text: string };
export const factsFor = factsJs.factsFor as (p: Profile) => Facts | null;
export const commission = factsJs.commission as (p: Profile) => Commission;
export const youKeep = factsJs.youKeep as (price: number, c: Commission) => [number, number] | null;
export const webUrl = factsJs.webUrl as (v?: string) => string;
const ownSteps = factsJs.ownSteps as (p: Profile) => boolean;
export const CHECKED = new Date(factsJs.CHECKED + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const siteOf = (p: Profile): string => factsFor(p)?.site || p.mine?.site || "";

export const Out = ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={cn("inline-flex min-h-6 max-w-full items-center gap-1 rounded-sm text-blue-700 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring dark:text-blue-300", className)}><span className="truncate">{children}</span><ExternalLink aria-hidden className="size-3.5 shrink-0" /><span className="sr-only"> (opens in a new tab)</span></a>
);

/** For names, codes and addresses: a phone shouldn't capitalise or "correct" them. */
export const PLAIN = { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;
/** Tells a screen reader how many rows the search or filter leaves. */
export const Found = ({ n, of }: { n: number; of: number }) => <p role="status" className="sr-only">{n === of ? "" : `${n} of ${of} marketplaces shown`}</p>;
/** The cell that names its row. */
export const RowHead = ({ className, ...props }: React.ComponentProps<"th">) => <th scope="row" data-slot="table-cell" className={cn("p-2 text-left align-middle font-normal whitespace-nowrap", className)} {...props} />;

export function SearchBox({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (v: string) => void }) {
  return (
    <InputGroup className="h-9 w-full bg-background sm:w-72">
      <InputGroupAddon><Search /></InputGroupAddon>
      <InputGroupInput type="search" enterKeyHint="search" {...PLAIN} className="[&::-webkit-search-cancel-button]:hidden" aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape" && value) { e.preventDefault(); onChange(""); } }} />
      {value ? <InputGroupAddon align="inline-end"><InputGroupButton size="icon-xs" aria-label="Clear the search" onClick={() => onChange("")}><X /></InputGroupButton></InputGroupAddon> : null}
    </InputGroup>
  );
}
export const NoMatch = ({ span, onClear, children }: { span: number; onClear: () => void; children: React.ReactNode }) => (
  <TableRow className="hover:bg-transparent"><TableCell colSpan={span} className="h-40 text-center whitespace-normal"><p role="status">{children}</p><Button variant="outline" className="mt-3" onClick={onClear}>Show all marketplaces</Button></TableCell></TableRow>
);

/** The name cell: badge, name and website. The name opens the row. */
export function NameCell({ p, open, onToggle, note, children }: { p: Profile; open: boolean; onToggle: () => void; note?: React.ReactNode; children?: React.ReactNode }) {
  const site = siteOf(p), url = webUrl(site);
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <MarketBadge name={p.name} className="max-sm:hidden" />
      <div className="min-w-0">
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-6 max-w-full items-center gap-1 rounded-sm text-start font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="max-sm:[overflow-wrap:anywhere] sm:truncate">{p.name}</span><ChevronRight aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-90")} /></button>
        {url ? <div className="max-sm:hidden"><Out href={url}>{site.replace(/^https?:\/\/(www\.)?|\/$/g, "")}</Out></div> : null}
        {note}{children}
      </div>
    </div>
  );
}
/** Clicking anywhere on a row opens it, except on something that has its own job. */
export const rowClick = (toggle: () => void) => (e: React.MouseEvent) => {
  if ((e.target as HTMLElement).closest("a,button,input,select,label,[role=switch],[role=checkbox],[role=menu]") || !(e.currentTarget as HTMLElement).contains(e.target as Node) || window.getSelection()?.toString()) return;
  toggle();
};
export const DetailRow = ({ span, label, children }: { span: number; label: string; children: React.ReactNode }) => (
  <TableRow className="bg-muted/40 hover:bg-muted/40"><TableCell colSpan={span} className="p-0 whitespace-normal"><div role="group" aria-label={label} className="grid gap-x-10 gap-y-6 p-4 text-sm leading-relaxed sm:px-6 lg:grid-cols-3">{children}</div></TableCell></TableRow>
);
export const Part = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="flex min-w-0 flex-col gap-2.5"><h2 className="font-semibold">{title}</h2>{children}</section>;
export const Warn = ({ children }: { children: React.ReactNode }) => <p className="flex gap-2 rounded-md bg-amber-100 p-2.5 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"><TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /><span>{children}</span></p>;

/** The upload steps, with the one mistake to avoid on top. Notes the user changed are shown as they wrote them. */
export function UploadSteps({ p }: { p: Profile }) {
  const f = factsFor(p), page = webUrl(p.mine?.upload), site = webUrl(siteOf(p));
  const list = f && ownSteps(p) ? f.steps : String(p.notes || "").split(/(?<=[.!?])\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean);
  return (
    <>
      {f?.warn && ownSteps(p) ? <Warn>{f.warn}</Warn> : null}
      {list.length ? <ol className="flex list-decimal flex-col gap-1.5 ps-5 marker:text-muted-foreground">{list.map((s, i) => <li key={i} className="ps-1">{s}</li>)}</ol> : <p className="text-muted-foreground">No upload steps yet. Add them with Edit columns, under Upload steps.</p>}
      {page || site ? <a href={page || site} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "outline" }), "self-start")}><ExternalLink aria-hidden />{page ? "Open the upload page" : `Open ${p.name}`}<span className="sr-only"> (opens in a new tab)</span></a> : null}
    </>
  );
}
export function GoodToKnow({ p }: { p: Profile }) {
  const f = factsFor(p);
  const rules = [...(p.currency ? [`Prices in ${p.currency} only`] : []), ...(f && ownSteps(p) ? f.rules : []), ...(p.removal?.enabled ? ["The file can take listings off sale. Pick them on Export"] : [])];
  return (
    <>
      {rules.length ? <ul className="flex list-disc flex-col gap-1.5 ps-5 marker:text-muted-foreground">{rules.map((r) => <li key={r}>{r}</li>)}</ul> : null}
      {f?.ns ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="text-muted-foreground">Nameservers</span><span className="font-mono text-[13px]">{f.ns.join(", ")}</span>
          <Button size="sm" variant="outline" aria-label={`Copy ${p.name}'s nameservers`} onClick={async () => { try { await navigator.clipboard.writeText(f.ns!.join("\n")); toast.success("Nameservers copied"); } catch { toast.error("Couldn't copy. Select the text and press Ctrl+C."); } }}><Copy />Copy</Button></div>
      ) : null}
      {!rules.length && !f?.ns ? <p className="text-muted-foreground">Nothing special for this one.</p> : null}
    </>
  );
}
