import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against the REAL backend and the production frontend build.
 *
 * Starts `python run.py` in the backend checkout (default: ../api-Forecast-PowerPulse)
 * and `vite preview` (which proxies /forecast/*, /health and /history to it).
 *
 *   E2E_BACKEND_DIR           backend checkout (default ../api-Forecast-PowerPulse)
 *   E2E_PYTHON                Python with the backend requirements (default "python")
 *   E2E_API_PORT / E2E_WEB_PORT  ports (default 8000 / 4173)
 *   E2E_BROWSER_CHANNEL       use an installed browser, e.g. "msedge" or "chrome"
 *   E2E_REQUIRE_ALL_MODELS=1  fail unless every model is loaded (set in CI)
 */
const BACKEND_DIR = process.env.E2E_BACKEND_DIR ?? path.resolve(import.meta.dirname, "../api-Forecast-PowerPulse");
const PYTHON = process.env.E2E_PYTHON ?? "python";
const API_PORT = process.env.E2E_API_PORT ?? "8000";
const WEB_PORT = process.env.E2E_WEB_PORT ?? "4173";
const API_URL = `http://127.0.0.1:${API_PORT}`;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: process.env.E2E_BROWSER_CHANNEL || undefined },
    },
  ],
  webServer: [
    {
      // Uvicorn opens the port only after startup (model loading) has finished.
      command: `"${PYTHON}" run.py`,
      cwd: BACKEND_DIR,
      url: `${API_URL}/health/live`,
      timeout: 300_000,
      reuseExistingServer: !process.env.CI,
      env: { POWERPULSE_HOST: "127.0.0.1", POWERPULSE_PORT: API_PORT },
    },
    {
      command: `npm run build && npx vite preview --host 127.0.0.1 --port ${WEB_PORT} --strictPort`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      timeout: 120_000,
      reuseExistingServer: !process.env.CI,
      env: { VITE_DEV_API_PROXY_TARGET: API_URL },
    },
  ],
});
