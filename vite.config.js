import { defineConfig, loadEnv } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react-swc";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxyTarget = env.VITE_DEV_API_PROXY_TARGET || "http://localhost:8000";

  return {
    plugins: [react()],
    server: {
      proxy: {
        // Only API sub-paths: "/forecast" itself is a client-side route.
        "^/forecast/": { target: proxyTarget, changeOrigin: true },
        "^/health": { target: proxyTarget, changeOrigin: true },
        // Read-only observed history (API >= 1.3); not a client-side route.
        "^/history$": { target: proxyTarget, changeOrigin: true },
      },
    },
    test: {
      environment: "jsdom",
      setupFiles: "./src/test/setup.js",
      // Playwright end-to-end specs run with `npm run test:e2e`.
      exclude: [...configDefaults.exclude, "e2e/**"],
      css: false,
    },
  };
});
