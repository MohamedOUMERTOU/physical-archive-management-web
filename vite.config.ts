import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The front end calls /api/...; Vite forwards it to the archive API, so the browser never needs CORS.
const API_URL = process.env.API_URL ?? "http://localhost:3000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": { target: API_URL, changeOrigin: true, rewrite: (path) => path.replace(/^\/api/, "") },
    },
  },
});
