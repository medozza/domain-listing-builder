import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  server: { port: 3000, host: "0.0.0.0", allowedHosts: true },
  preview: { port: 3000, host: "0.0.0.0", allowedHosts: true },
  build: { outDir: "dist", target: "es2022", chunkSizeWarningLimit: 2500 },
});
