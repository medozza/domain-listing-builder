// Vite serves the app as-is (plain ES modules, no framework) and builds it into dist/.
import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 3000, host: "0.0.0.0", allowedHosts: true },
  preview: { port: 3000, host: "0.0.0.0", allowedHosts: true },
  build: { outDir: "dist", target: "es2022" },
});
