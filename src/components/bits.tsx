// Small shared pieces: hover help, marketplace badges, and "are you sure?" questions.
import { CircleHelp } from "lucide-react";
import * as React from "react";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** Details that show on hover, like a tooltip, and also on tap or click (phones have no hover). */
export function HoverInfo({ trigger, children, className, side = "bottom", align = "start" }: { trigger: React.ReactElement; children: React.ReactNode; className?: string; side?: "top" | "bottom" | "left" | "right"; align?: "start" | "center" | "end" }) {
  return (
    <Popover>
      <PopoverTrigger openOnHover delay={150} closeDelay={80} render={trigger} />
      <PopoverContent side={side} align={align} className={cn("max-h-80 w-80 gap-2 overflow-y-auto p-3 text-sm leading-relaxed", className)}>{children}</PopoverContent>
    </Popover>
  );
}

/** A question-mark button with help text behind it. */
export function Help({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <HoverInfo
      className={className}
      trigger={<button type="button" aria-label={label} className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"><CircleHelp className="size-4" /></button>}
    >
      {children}
    </HoverInfo>
  );
}

/** A plain one-line tooltip, for icon buttons. */
export function Tip({ text, children }: { text: string; children: React.ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  );
}

const HUES = [
  "bg-blue-100 text-blue-800 dark:bg-blue-500/25 dark:text-blue-200",
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/25 dark:text-emerald-200",
  "bg-amber-100 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200",
  "bg-rose-100 text-rose-800 dark:bg-rose-500/25 dark:text-rose-200",
  "bg-violet-100 text-violet-800 dark:bg-violet-500/25 dark:text-violet-200",
  "bg-cyan-100 text-cyan-900 dark:bg-cyan-500/25 dark:text-cyan-200",
  "bg-orange-100 text-orange-900 dark:bg-orange-500/25 dark:text-orange-200",
];
export function MarketBadge({ name, className }: { name: string; className?: string }) {
  const words = name.replace(/\.(com|cn|co)\b/i, "").split(/[\s.]+/).filter(Boolean);
  const caps = name.replace(/[^A-Z0-9]/g, "");
  const text = (words.length > 1 ? words[0][0] + words[1][0] : caps.length > 1 ? caps.slice(0, 2) : (words[0] || name).slice(0, 2)).toUpperCase();
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return <span aria-hidden className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold", HUES[h % HUES.length], className)}>{text}</span>;
}

/* ---------- questions ---------- */
type Ask = { title: string; detail?: string; ok: string; danger?: boolean; cancel?: string; done: (v: boolean) => void };
let show: ((a: Ask) => void) | null = null;
export function ask(title: string, ok: string, opts: { detail?: string; danger?: boolean; cancel?: string } = {}): Promise<boolean> {
  return new Promise((done) => (show ? show({ title, ok, ...opts, done }) : done(false)));
}
export function AskHost() {
  const [q, setQ] = React.useState<Ask | null>(null);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => { show = (a) => { setQ(a); setOpen(true); }; return () => { show = null; }; }, []);
  const answer = (v: boolean) => { setOpen(false); q?.done(v); };
  return (
    <AlertDialog open={open} onOpenChange={(o) => { if (!o) answer(false); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{q?.title}</AlertDialogTitle>
          <AlertDialogDescription>{q?.detail}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{q?.cancel ?? "Cancel"}</AlertDialogCancel>
          <AlertDialogAction variant={q?.danger ? "destructive" : "default"} onClick={() => answer(true)}>{q?.ok}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Page title row: name, optional help, and actions on the right. */
export function PageHead({ title, help, children }: { title: string; help?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      {help ? <Help label={`About ${title}`}>{help}</Help> : null}
      <div className="ms-auto flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/** Filter buttons with counts. */
export function Chips<T extends string>({ items, value, onChange, label }: { items: { id: T; label: string; n: number; tone?: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5 max-sm:-mx-4 max-sm:w-[calc(100%+2rem)] max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1">
      {items.map((i) => (
        <button
          key={i.id}
          type="button"
          aria-pressed={value === i.id}
          onClick={() => onChange(i.id)}
          className={cn("inline-flex h-8 shrink-0 items-center gap-2 rounded-full border bg-background px-3 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring", value === i.id && "border-primary bg-primary/10 font-medium text-blue-800 dark:text-blue-300")}
        >
          {i.label}
          <span className={cn("rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums", i.n > 0 && i.tone)}>{i.n}</span>
        </button>
      ))}
    </div>
  );
}
