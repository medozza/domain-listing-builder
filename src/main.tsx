import { ThemeProvider } from "next-themes";
import { createRoot } from "react-dom/client";

import { App } from "@/app";
import { loadTheRest, loadThisPage, reloadWhenOutdated } from "@/lib/lazy";
import "./index.css";

reloadWhenOutdated();
loadThisPage();
createRoot(document.getElementById("root")!).render(
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange scriptProps={{ type: "application/json" }}>
    <App />
  </ThemeProvider>,
);
loadTheRest();
