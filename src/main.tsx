import JSZip from "jszip";
(globalThis as any).JSZip = JSZip; // js/core/xlsx.js and js/io.js read it from here
import { ThemeProvider } from "next-themes";
import { createRoot } from "react-dom/client";

import { App } from "@/app";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange scriptProps={{ type: "application/json" }}>
    <App />
  </ThemeProvider>,
);
