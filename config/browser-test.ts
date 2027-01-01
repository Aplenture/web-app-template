import { test as base, expect } from "@playwright/test";
import { appConfig } from "../app.config.ts";
import { appUrl, landingUrl } from "./playwright.ts";

interface Fixtures {
  landingUrl: string;
  appUrl: string;
  /** Makes the app available as another build, such as "releases/1.3.0", and returns its address. */
  serveBuild: (build: string) => Promise<string>;
  /** Fails a test when the page reports an error or contacts another website. */
  cleanPage: undefined;
}

export const test = base.extend<Fixtures>({
  landingUrl,
  appUrl,
  serveBuild: async ({ context }, use) => {
    await use(async (build) => {
      const url = new URL(`/${build}/`, appUrl).href;
      await context.route(`${url}**`, async (route) => {
        const original = route.request().url().replace(url, appUrl);
        await route.fulfill({
          response: await route.fetch({ url: original }),
        });
      });
      return url;
    });
  },
  cleanPage: [
    async ({ context }, use) => {
      const problems: string[] = [];
      const allowedOrigins = new Set(
        [landingUrl, appUrl, ...appConfig.servers].map(
          (url) => new URL(url).origin,
        ),
      );

      context.on("request", (request) => {
        const { origin, protocol } = new URL(request.url());
        if (protocol.startsWith("http") && !allowedOrigins.has(origin)) {
          problems.push(`Request to another website: ${request.url()}`);
        }
      });
      context.on("weberror", (error) =>
        problems.push(`Uncaught error: ${error.error().message}`),
      );
      context.on("console", (message) => {
        if (message.type() === "error")
          problems.push(`Console error: ${message.text()}`);
      });

      await use(undefined);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
