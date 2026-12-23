// Code the first screen doesn't need. It loads right after the page is up, so it is ready (and works offline) before anyone clicks.
import * as React from "react";

const later = <K extends string>(load: () => Promise<Record<K, React.ComponentType<any>>>, name: K) => {
  const get = () => load().then((m) => ({ default: m[name] }));
  return Object.assign(React.lazy(get), { load });
};
export const MarketplacesPage = later(() => import("@/pages/marketplaces"), "MarketplacesPage");
export const ExportPage = later(() => import("@/pages/export"), "ExportPage");
export const SettingsPage = later(() => import("@/pages/settings"), "SettingsPage");

/** The .zip library, which Excel files and the download of all files need. Call this before using js/core/xlsx.js or zipFiles. */
export async function zipReady() {
  const g = globalThis as any;
  if (!g.JSZip) g.JSZip = (await import("jszip")).default;
}
/** When the address already names another page, fetch it while the app itself is starting. */
export function loadThisPage() {
  const page = ({ "#/export": ExportPage, "#/marketplaces": MarketplacesPage, "#/settings": SettingsPage } as Record<string, { load: () => Promise<unknown> }>)[location.hash];
  void page?.load().catch(() => { /* asked for again when it is shown */ });
}
export function loadTheRest() {
  const go = () => { for (const load of [ExportPage.load, MarketplacesPage.load, SettingsPage.load, zipReady, () => import("../../js/core/presets.js")]) void load().catch(() => { /* asked for again when it is needed */ }); };
  if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 3000 }); else setTimeout(go, 600);
}
/** After a new version is published, a tab left open can ask for code that is gone. Reload it once; everything typed is already saved. */
export function reloadWhenOutdated() {
  addEventListener("vite:preloadError", (e) => {
    let last = 0;
    try { last = Number(sessionStorage.getItem("reloaded")) || 0; } catch { /* no storage: don't risk reloading for ever */ return; }
    if (Date.now() - last < 60000) return;
    e.preventDefault();
    sessionStorage.setItem("reloaded", String(Date.now()));
    location.reload();
  });
}
