import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // listen on 0.0.0.0 — use http://<LAN-IP>:5173 when VPN breaks localhost
    port: 5173,
    proxy: {
      // REST calls: /api/* → FastAPI :8000
      "/api": "http://localhost:8000",
      // WebSocket: /ws/*  → FastAPI :8000
      "/ws": {
        target: "ws://localhost:8000",
        ws: true,
        changeOrigin: true,
        configure(proxy) {
          proxy.on("error", (err) => {
            if (err.code === "ECONNABORTED" || err.code === "ECONNRESET") return;
            console.error(err);
          });
        },
      },
    },
  },
});
