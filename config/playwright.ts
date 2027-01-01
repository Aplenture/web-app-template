import { existsSync } from "node:fs";
import { defineConfig, type ViewportSize } from "@playwright/test";
import { appConfig } from "../app.config.ts";

const landingPort = 4173;
const appPort = 4174;

export const landingUrl = `http://localhost:${landingPort}/`;
/** A subfolder, as on the website, so that an absolute path in the app fails the tests. */
export const appUrl = `http://localhost:${appPort}/main/`;

/** Claude's cloud threads cannot download a browser, but they come with this one. */
const preinstalledChromium = "/opt/pw-browsers/chromium";

const phone = { hasTouch: true, isMobile: true, deviceScaleFactor: 3 };

function server(product: "landing" | "app", port: number, url: string) {
  const base = new URL(url).pathname;
  return {
    command: `npx vite preview --config config/vite.${product}.ts --port ${port} --strictPort --base ${base}`,
    cwd: "..",
    url,
  };
}

/** Every screen size in every language, because a longer text can break a layout. */
function screen(name: string, viewport: ViewportSize, device = {}) {
  return appConfig.languages.map((locale) => ({
    name: `${name}-${locale}`,
    use: { viewport, locale, ...device },
  }));
}

export default defineConfig({
  testDir: "../src",
  testMatch: "**/*.e2e.ts",
  outputDir: "../test-results",
  forbidOnly: Boolean(process.env["CI"]),
  reporter: "line",
  use: {
    browserName: "chromium",
    launchOptions: existsSync(preinstalledChromium)
      ? { executablePath: preinstalledChromium }
      : {},
  },
  projects: [
    ...screen("desktop", { width: 1280, height: 720 }),
    ...screen("phone-portrait", { width: 390, height: 844 }, phone),
    ...screen("phone-landscape", { width: 844, height: 390 }, phone),
  ],
  webServer: [
    server("landing", landingPort, landingUrl),
    server("app", appPort, appUrl),
  ],
});
