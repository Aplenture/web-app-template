import { realpathSync } from "node:fs";
import path from "node:path";
import type { Plugin, UserConfig } from "vite";
import { appConfig } from "../app.config.ts";
import { ownCodeOnly, ownPreloadHelper, projectName } from "./vite-plugins.ts";

export const repository = realpathSync(path.resolve(import.meta.dirname, ".."));

if (!/^[a-z\d-]+$/u.test(appConfig.id)) {
  throw new Error(
    "app.config.ts: id may contain only small letters, digits and hyphens",
  );
}

/** The landing page and the app are built separately, but with the same rules. */
export function productConfig(
  product: "landing" | "app",
  plugins: Plugin[],
): UserConfig {
  return {
    root: path.join(repository, "src", product),
    // Every build has its own subfolder on the website, so all paths are relative.
    base: "./",
    publicDir: false,
    server: { fs: { allow: [repository] } },
    build: {
      outDir: path.join(repository, "dist", product),
      emptyOutDir: true,
      // One style sheet per product, because ownPreloadHelper does not load styles on demand.
      cssCodeSplit: false,
      // Inlined files would escape the check for third-party code.
      assetsInlineLimit: 0,
      modulePreload: { polyfill: false },
    },
    worker: {
      format: "es",
      plugins: () => [ownPreloadHelper(), ownCodeOnly(repository)],
    },
    plugins: [
      projectName(appConfig.name),
      ownPreloadHelper(),
      ownCodeOnly(repository),
      ...plugins,
    ],
  };
}
