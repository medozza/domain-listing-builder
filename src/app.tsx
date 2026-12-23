// The app frame: sidebar, page switch, messages.
import { Globe, HardDrive, Moon, PackageOpen, Settings as Gear, Store, Sun, TriangleAlert } from "lucide-react";
import { useTheme } from "next-themes";
import * as React from "react";

import { AskHost, HoverInfo } from "@/components/bits";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ExportPage, MarketplacesPage, SettingsPage } from "@/lib/lazy";
import { useWorkspace } from "@/lib/workspace";
import { DomainsPage } from "@/pages/domains";

const PAGES = [
  { id: "domains", label: "Domains", icon: Globe, view: DomainsPage },
  { id: "marketplaces", label: "Marketplaces", icon: Store, view: MarketplacesPage },
  { id: "export", label: "Export", icon: PackageOpen, view: ExportPage },
  { id: "settings", label: "Settings", icon: Gear, view: SettingsPage },
] as const;
type PageId = (typeof PAGES)[number]["id"];

/** A page can ask before it is left (unsaved marketplace edits). */
let guard: (() => Promise<boolean>) | null = null;
export const setLeaveGuard = (g: (() => Promise<boolean>) | null) => { guard = g; };
const fromHash = (): PageId => PAGES.find((p) => location.hash === "#/" + p.id)?.id ?? "domains";
let go: (p: PageId) => void = () => {};
export const goTo = (p: PageId) => go(p);

export function App() {
  const ws = useWorkspace();
  const [page, setPage] = React.useState<PageId>(fromHash);
  React.useEffect(() => { void ws.start(); }, [ws]);
  React.useEffect(() => {
    go = async (p) => { if (guard && !(await guard())) return; guard = null; history.pushState(null, "", "#/" + p); setPage(p); };
    const back = async () => { const p = fromHash(); if (guard && !(await guard())) { history.pushState(null, "", "#/marketplaces"); return; } guard = null; setPage(p); };
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, []);
  const label = PAGES.find((p) => p.id === page)!.label;
  React.useEffect(() => { document.title = `${label} - Domain Listing Builder`; }, [label]);
  // the menu answers at once; the page itself follows as soon as it is ready
  const showing = React.useDeferredValue(page);
  const Page = PAGES.find((p) => p.id === showing)!.view;
  return (
    <TooltipProvider delay={200}>
      <button type="button" onClick={() => document.getElementById("content")?.focus()} className="sr-only rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50">Skip to content</button>
      <SidebarProvider className="h-svh">
        <Nav page={page} />
        <SidebarInset className="min-w-0 overflow-hidden bg-canvas">
          <div className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-3 md:hidden"><SidebarTrigger /><span className="font-semibold">Listing builder</span></div>
          {ws.stale ? <p role="alert" className="flex items-center gap-2 bg-red-100 px-4 py-2 text-sm text-red-800 dark:bg-red-500/20 dark:text-red-200"><TriangleAlert className="size-4" />Your saved data didn't load. Changes are paused: reload the page.</p> : null}
          <div id="content" tabIndex={-1} className="min-h-0 flex-1 overflow-auto outline-none">{ws.loading ? <Loading /> : <React.Suspense fallback={<Loading />}><Page /></React.Suspense>}</div>
        </SidebarInset>
      </SidebarProvider>
      <AskHost />
      <Toaster position="bottom-right" visibleToasts={3} closeButton toastOptions={{ actionButtonStyle: { background: "var(--primary)", color: "var(--primary-foreground)" } }} />
    </TooltipProvider>
  );
}

function Loading() {
  return <div role="status" aria-label="Loading" className="flex flex-col gap-4 p-6"><Skeleton className="h-8 w-48" /><Skeleton className="h-9 w-full max-w-xl" /><Skeleton className="h-96 w-full" /></div>;
}

function Nav({ page }: { page: PageId }) {
  const ws = useWorkspace();
  const { setOpenMobile } = useSidebar();
  const { resolvedTheme, setTheme } = useTheme();
  const n: Partial<Record<PageId, number>> = { domains: ws.domains.size, marketplaces: ws.profiles.length };
  const dark = resolvedTheme === "dark";
  const saved = { db: "Saved to your account", local: "Saved in this browser", memory: "Not being saved" }[ws.mode as "db"] ?? "Loading…";
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="flex-row items-center gap-2 p-3 group-data-[collapsible=icon]:p-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Globe className="size-4.5" /></span>
        <span className="flex-1 truncate font-semibold group-data-[collapsible=icon]:hidden">Listing builder</span>
        <SidebarTrigger className="group-data-[collapsible=icon]:hidden" />
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Pages"><SidebarGroup><SidebarGroupContent><SidebarMenu className="gap-1">
          <SidebarMenuItem className="hidden group-data-[collapsible=icon]:block"><SidebarTrigger className="size-8" /></SidebarMenuItem>
          {PAGES.map((p) => (
            <SidebarMenuItem key={p.id}>
              <SidebarMenuButton size="default" className="h-9 text-[15px]" tooltip={p.label} isActive={page === p.id} aria-current={page === p.id ? "page" : undefined} onClick={() => { goTo(p.id); setOpenMobile(false); }}><p.icon /><span>{p.label}</span></SidebarMenuButton>
              {n[p.id] ? <SidebarMenuBadge>{n[p.id]}</SidebarMenuBadge> : null}
            </SidebarMenuItem>
          ))}
        </SidebarMenu></SidebarGroupContent></SidebarGroup></nav>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu className="gap-1">
          <SidebarMenuItem>
            <HoverInfo side="right" align="end" trigger={<SidebarMenuButton><HardDrive className={ws.mode === "memory" ? "text-red-600" : "text-emerald-600 dark:text-emerald-400"} /><span>{saved}</span></SidebarMenuButton>}>
              {ws.mode === "local" ? <p>Your domains and marketplaces are kept on this device, in this browser. Another browser won't see them, and clearing site data deletes them. Download a backup in Settings now and then.</p>
                : ws.mode === "memory" ? <p>This browser blocks storage, so everything is gone when you close the page. Download a backup in Settings first.</p>
                : <p>Your domains and marketplaces are kept in this app's own database. Only you can open it.</p>}
            </HoverInfo>
          </SidebarMenuItem>
          <SidebarMenuItem><SidebarMenuButton tooltip={dark ? "Light mode" : "Dark mode"} onClick={() => setTheme(dark ? "light" : "dark")}>{dark ? <Sun /> : <Moon />}<span>{dark ? "Light mode" : "Dark mode"}</span></SidebarMenuButton></SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
