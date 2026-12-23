import { defineConfig } from "vite";

// NOTE: The cross-origin isolation lets ONNX Runtime use several threads
// (SharedArrayBuffer); without it, it runs on one, slower, but it still runs.
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  base: "./",
  // NOTE: Listen on all interfaces and allow the publishing proxy host, so the app can be served behind a shared link.
  server: { host: "0.0.0.0", allowedHosts: true, headers: isolation },
  preview: { host: "0.0.0.0", allowedHosts: true, headers: isolation },
  worker: { format: "es" },
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  build: { target: "es2022", chunkSizeWarningLimit: 2000 },
  test: { testTimeout: 120000 },
} as any);
