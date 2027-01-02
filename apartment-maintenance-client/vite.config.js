import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Applied to production builds only: the dev server needs inline scripts for hot reload.
const csp = (apiOrigin) =>
  [
    "default-src 'self'",
    "script-src 'self' https://*.paypal.com https://*.paypalobjects.com",
    "style-src 'self' 'unsafe-inline'",
    `connect-src 'self' ${apiOrigin} https://*.paypal.com https://*.paypalobjects.com`,
    "frame-src https://*.paypal.com",
    "img-src 'self' data: blob: https://*.paypal.com https://*.paypalobjects.com",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
  ].join("; ");

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const apiOrigin = /^https?:/.test(env.VITE_API_URL || "") ? new URL(env.VITE_API_URL).origin : "";
  const proxy = { "/api": { target: env.VITE_PROXY_TARGET || "http://localhost:5500", changeOrigin: false } };

  return {
    plugins: [
      react(),
      {
        name: "csp",
        apply: "build",
        transformIndexHtml: () => [
          { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: csp(apiOrigin) }, injectTo: "head-prepend" },
        ],
      },
    ],
    server: { port: 5173, proxy },
    preview: { port: 4173, proxy },
    test: { environment: "jsdom", globals: true, setupFiles: "./src/tests/setup.js", include: ["src/**/*.test.{js,jsx}"] },
  };
});
