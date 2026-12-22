import type { ColumnSelectOption } from "@/lib/data-grid-types";
import { cn } from "@/lib/utils";

type Icon = React.ComponentType<React.ComponentProps<"svg">>;

/** How one choice looks everywhere: a coloured pill, or icon and text when the option is `plain`. */
export function OptionPill({ option, label }: { option?: ColumnSelectOption; label: string }) {
  const Icon = option?.icon;
  if (option?.plain)
    return (
      <span className="inline-flex min-w-0 items-center gap-2 text-sm">
        {Icon ? <Icon className={cn("size-4 shrink-0", option.tone)} /> : null}
        <span className={cn("truncate", !Icon && "text-muted-foreground")}>{label}</span>
      </span>
    );
  return <Pill icon={Icon} className={option?.tone}>{label}</Pill>;
}

export function Pill({ icon: Icon, className, children }: { icon?: Icon; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap", className ?? "border-border text-muted-foreground")}>
      {Icon ? <Icon className="size-3.5 shrink-0" /> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

/** The app's status colours. Always used with an icon or words, never alone. */
export const TONE = {
  good: "border-transparent bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300",
  warn: "border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300",
  bad: "border-transparent bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300",
  off: "border-transparent bg-muted text-muted-foreground",
  info: "border-transparent bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300",
} as const;
