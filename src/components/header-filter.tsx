// The funnel in every column header, and the arrow that shows the sort.
import { Subscribe } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Funnel } from "lucide-react";
import * as React from "react";

import { OptionPill } from "@/components/option-pill";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ColumnSelectOption, FilterValue } from "@/lib/data-grid-types";
import { cn } from "@/lib/utils";

// TanStack columns are invariant in their row type, so one shared type cannot be given here
type Col = any;
type SetFilter = (v?: FilterValue) => void;

export function SortMark({ column }: { column: Col }) {
  return (
    <Subscribe source={column.table.atoms.sorting}>
      {(sorting: any) => {
        const s = sorting.find((x: any) => x.id === column.id);
        if (!s) return null;
        const Icon = s.desc ? ArrowDown : ArrowUp;
        return <Icon className="size-3.5 shrink-0 text-primary" />;
      }}
    </Subscribe>
  );
}

export function HeaderFilter({ column }: { column: Col }) {
  return (
    <Subscribe source={column.table.atoms.columnFilters}>
      {(filters: any) => <FilterPopover column={column} value={filters.find((f: any) => f.id === column.id)?.value} />}
    </Subscribe>
  );
}

function FilterPopover({ column, value }: { column: Col; value?: FilterValue }) {
  const meta = column.columnDef.meta!;
  const label = meta.label ?? column.id;
  const on = value !== undefined;
  const set: SetFilter = (v) => column.setFilterValue(v);
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={`Filter ${label}${on ? " (on)" : ""}`}
            className={cn(
              "absolute inset-e-1.5 top-1/2 z-20 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
              on && "bg-primary/10 text-primary",
            )}
          />
        }
      >
        <Funnel className={cn("size-4", on && "fill-current")} />
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-64 flex-col gap-3 p-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Filter by {label.toLowerCase()}</span>
          <Button variant="ghost" size="sm" disabled={!on} onClick={() => set(undefined)}>Clear</Button>
        </div>
        {meta.filter === "select" ? (
          <SelectFilter options={meta.filterOptions ?? []} value={value} set={set} />
        ) : meta.filter === "number" ? (
          <NumberFilter key={on ? "on" : "off"} value={value} set={set} />
        ) : (
          <Input autoFocus placeholder="Contains…" aria-label="Contains" value={String(value?.value ?? "")} onChange={(e) => set(e.target.value ? { operator: "contains", value: e.target.value } : undefined)} />
        )}
      </PopoverContent>
    </Popover>
  );
}

function SelectFilter({ options, value, set }: { options: ColumnSelectOption[]; value?: FilterValue; set: SetFilter }) {
  const picked = new Set<string>(Array.isArray(value?.value) ? value.value : []);
  return (
    <div className="flex flex-col gap-1">
      {options.map((o) => (
        <label key={o.value} className="flex cursor-pointer items-center gap-2.5 rounded-md px-1.5 py-1 hover:bg-accent">
          <Checkbox
            checked={picked.has(o.value)}
            onCheckedChange={(c) => {
              const next = new Set(picked);
              if (c) next.add(o.value);
              else next.delete(o.value);
              set(next.size ? { operator: "isAnyOf", value: [...next] } : undefined);
            }}
          />
          <OptionPill option={o} label={o.label} />
        </label>
      ))}
    </div>
  );
}

function NumberFilter({ value, set }: { value?: FilterValue; set: SetFilter }) {
  const op = value?.operator;
  const [lo, setLo] = React.useState(op === "isBetween" || op === "greaterThanOrEqual" ? String(value?.value ?? "") : "");
  const [hi, setHi] = React.useState(op === "isBetween" ? String(value?.endValue ?? "") : op === "lessThanOrEqual" ? String(value?.value ?? "") : "");
  const apply = () => {
    if (lo && hi) set({ operator: "isBetween", value: Number(lo), endValue: Number(hi) });
    else if (lo) set({ operator: "greaterThanOrEqual", value: Number(lo) });
    else if (hi) set({ operator: "lessThanOrEqual", value: Number(hi) });
    else set(undefined);
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); apply(); }}>
      <div className="flex items-center gap-2">
        <Input type="number" placeholder="From" aria-label="From" value={lo} onChange={(e) => setLo(e.target.value)} />
        <Input type="number" placeholder="To" aria-label="To" value={hi} onChange={(e) => setHi(e.target.value)} />
      </div>
      <Button type="submit" size="sm">Apply</Button>
      <label className="flex cursor-pointer items-center gap-2.5 text-sm">
        <Checkbox checked={op === "isEmpty"} onCheckedChange={(c) => set(c ? { operator: "isEmpty" } : undefined)} />
        Only empty ones
      </label>
    </form>
  );
}
