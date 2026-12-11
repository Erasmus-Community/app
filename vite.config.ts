import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// Dev: open http://localhost:5173 — API calls are proxied to the Rust server on :3000.
// Prod: `vite build` writes web/dist, which the Rust server serves.
export default defineConfig({
  root: "web",
  plugins: [react(), tailwindcss()],
  build: { outDir: "dist", emptyOutDir: true },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3000",
      "/up": "http://localhost:3000",
    },
  },
});
