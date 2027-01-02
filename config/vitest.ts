import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: path.resolve(import.meta.dirname, ".."),
  test: {
    include: ["{config,scripts,src}/**/*.test.ts"],
    coverage: {
      // Only "npm run check" switches it on, because a single test file cannot reach the limits.
      // Files that only start something are covered by the browser tests or by running them.
      include: ["src/**/*.ts", "config/vite-plugins.ts", "scripts/*-rules.ts"],
      exclude: ["**/*.{test,e2e}.ts", "src/*/main.ts", "src/texts/**"],
      reporter: ["text"],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
