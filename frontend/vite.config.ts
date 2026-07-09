import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// QuánPay frontend build config.
// - `global: globalThis` + the Buffer polyfill in main.tsx keep @stellar/stellar-sdk
//   happy in the browser.
export default defineConfig({
  plugins: [react()],
  define: {
    global: "globalThis",
  },
  server: {
    port: 5173,
    host: true,
  },
  preview: {
    port: 4173,
    host: true,
  },
});
