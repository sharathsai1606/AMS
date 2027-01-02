import { defineConfig } from "@playwright/test";

const password = "Passw0rd-e2e";
process.env.E2E_PASSWORD = password;

export default defineConfig({
  testDir: "./e2e",
  timeout: 90000,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://localhost:4173",
    // Uses the browser already installed on the machine.
    channel: process.env.PW_CHANNEL || "msedge",
    viewport: { width: 1366, height: 860 },
    trace: "retain-on-failure",
  },
  webServer: [
    { command: "node e2e/server.cjs", url: "http://127.0.0.1:5599/api/health", timeout: 120000, env: { E2E_PASSWORD: password } },
    { command: "npx vite preview --port 4173 --strictPort", url: "http://localhost:4173", env: { VITE_PROXY_TARGET: "http://127.0.0.1:5599" } },
  ],
});
