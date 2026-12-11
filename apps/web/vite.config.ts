import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  server: {
    host: true, // reachable from outside the container (docker compose)
    port: 5173,
    // The browser only ever talks to :5173, so session cookies are same-origin.
    // API_PROXY_TARGET is http://api:3000 inside compose, localhost:3000 on your Mac.
    proxy: { "/api": process.env.API_PROXY_TARGET ?? "http://localhost:3000" },
  },
});
