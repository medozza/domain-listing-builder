// The choices used in the grid, the side panel and bulk edit, with how each one looks.
import { BadgeCheck, CircleCheck, CirclePause, CircleX, Tag, TriangleAlert } from "lucide-react";

import type { ColumnSelectOption } from "@/lib/data-grid-types";
import { TONE } from "@/components/option-pill";

export const STATUS_OPTIONS: ColumnSelectOption[] = [
  { value: "For sale", label: "For sale", icon: Tag, plain: true, tone: "text-emerald-600 dark:text-emerald-400" },
  { value: "Paused", label: "Paused", icon: CirclePause, plain: true, tone: "text-muted-foreground" },
  { value: "Sold", label: "Sold", icon: BadgeCheck, plain: true, tone: "text-violet-600 dark:text-violet-400" },
  { value: "Dropped", label: "Dropped", icon: CircleX, plain: true, tone: "text-red-600 dark:text-red-400" },
];
export const SALE_OPTIONS: ColumnSelectOption[] = [
  { value: "Auto", label: "Auto", plain: true },
  { value: "Buy now", label: "Buy now", tone: "border-blue-300 text-blue-700 dark:border-blue-500/50 dark:text-blue-300" },
  { value: "Make offer", label: "Make offer", tone: "border-amber-300 text-amber-800 dark:border-amber-500/50 dark:text-amber-300" },
  { value: "Buy now or offer", label: "Buy now or offer", tone: "border-emerald-300 text-emerald-700 dark:border-emerald-500/50 dark:text-emerald-300" },
];
export const LTO_OPTIONS: ColumnSelectOption[] = [
  { value: "Not set", label: "Not set", plain: true },
  { value: "Yes", label: "Yes", tone: "border-emerald-300 text-emerald-700 dark:border-emerald-500/50 dark:text-emerald-300" },
  { value: "No", label: "No", tone: "border-border text-muted-foreground" },
];
export const CHECK_OPTIONS: ColumnSelectOption[] = [
  { value: "Ready", label: "Ready", icon: CircleCheck, plain: true, tone: "text-emerald-600 dark:text-emerald-400" },
  { value: "Needs a look", label: "Needs a look", icon: TriangleAlert, tone: TONE.warn },
  { value: "Not for sale", label: "Not for sale", plain: true },
];
