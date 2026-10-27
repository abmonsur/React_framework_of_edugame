import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
    plugins: [react()],
    server: { port: 5173, proxy: { "/api": "http://localhost:8000", "/socket.io": { target: "http://localhost:8000", ws: true } } },
    build: { outDir: "dist", emptyOutDir: true },
    test: { environment: "jsdom" },
});
