import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev: proxy API + terminal WebSocket to the NovaSwarm backend (default :3000,
// override with NS_BACKEND). Production build is static; the backend serves it
// same-origin, so all fetches use relative /api/... paths.
const backend = process.env.NS_BACKEND || "http://127.0.0.1:3000";
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": { target: backend, changeOrigin: true, ws: true },
    },
  },
  preview: {
    proxy: {
      "/api": { target: backend, changeOrigin: true, ws: true },
    },
  },
  build: {
    // xterm is lazy-loaded (own chunk); keep the warning honest, not silenced
    // for the main bundle.
    chunkSizeWarningLimit: 600,
    outDir: "dist",
    emptyOutDir: false,
  },
});
