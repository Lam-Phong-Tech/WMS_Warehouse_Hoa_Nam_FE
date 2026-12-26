import { defineConfig, mergeConfig } from "vite";
import appConfig from "../../vite.config.ts";

export default defineConfig(async (env) =>
  mergeConfig(await appConfig(env), {
    cacheDir: "test-results/report-screens/vite-cache",
    optimizeDeps: { entries: ["e2e/fixtures/report-screens/index.html"] },
  }),
);
