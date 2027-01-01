import type { Page } from "@playwright/test";
import { appConfig } from "../../app.config.ts";
import { expect, test } from "../../config/browser-test.ts";
import type en from "../texts/landing/en.ts";
import type { Versions } from "./versions.ts";

const versions: Versions = {
  main: "1.3.0+431",
  branches: { "1.3.1-login": "1.3.1+428" },
  releases: ["1.2.0", "1.3.0"],
};
const list = "**/versions.json";

test.beforeEach(async ({ page, landingUrl }) => {
  await page.route(list, (route) => route.fulfill({ json: versions }));
  // Every project has another app, so these tests must not depend on what it shows.
  await page.route(
    (url) =>
      url.href.startsWith(landingUrl) &&
      /^\/(main|branches|releases)\//u.test(url.pathname),
    (route) =>
      route.fulfill({ contentType: "text/html", body: "<h1>Started</h1>" }),
  );
});

test("shows the project name", async ({ page, landingUrl }) => {
  await page.goto(landingUrl);

  await expect(page).toHaveTitle(appConfig.name);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    appConfig.name,
  );
});

test("the background picture loads", async ({ page, landingUrl }) => {
  const picture = page.waitForResponse(
    (response) => response.request().resourceType() === "image",
  );
  await page.goto(landingUrl);

  expect((await picture).ok()).toBe(true);
});

test("Play starts the newest release", async ({ page, landingUrl }) => {
  await page.goto(landingUrl);
  await expect(page.locator("#version")).toHaveText("1.3.0");
  await page.locator("#play").click();

  await expect(page).toHaveURL(`${landingUrl}releases/1.3.0/`);
  await expect(page.getByRole("heading")).toHaveText("Started");
});

test("Play starts main until there is a release", async ({
  page,
  landingUrl,
}) => {
  await page.route(list, (route) =>
    route.fulfill({ json: { ...versions, releases: [] } }),
  );
  await page.goto(landingUrl);
  await expect(page.locator("#version")).toHaveText("1.3.0+431");
  await page.locator("#play").click();

  await expect(page).toHaveURL(`${landingUrl}main/?dev`);
  await expect(page.getByRole("heading")).toHaveText("Started");
});

test("the menu starts any build", async ({ page, landingUrl }) => {
  await page.goto(landingUrl);
  await page.locator("#open-menu").click();
  const links = page.getByRole("dialog").getByRole("link");
  await expect(links).toHaveText([
    "main 1.3.0+431",
    "1.3.1-login 1.3.1+428",
    "1.3.0",
    "1.2.0",
  ]);
  await links.nth(1).click();

  await expect(page).toHaveURL(`${landingUrl}branches/1.3.1-login/?dev`);
  await expect(page.getByRole("heading")).toHaveText("Started");
});

for (const [way, close] of [
  ["its button", (page: Page) => page.locator("#close-menu").click()],
  ["Escape", (page: Page) => page.keyboard.press("Escape")],
  ["a click next to it", (page: Page) => page.mouse.click(3, 3)],
] as const) {
  test(`the menu closes with ${way}`, async ({ page, landingUrl }) => {
    await page.goto(landingUrl);
    await page.locator("#open-menu").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await close(page);

    await expect(page.getByRole("dialog")).toBeHidden();
  });
}

test("a long menu scrolls and can still be closed", async ({
  page,
  landingUrl,
}) => {
  const releases = Array.from({ length: 50 }, (_, index) => `1.${index}.0`);
  await page.route(list, (route) =>
    route.fulfill({ json: { ...versions, releases } }),
  );
  await page.goto(landingUrl);
  await page.locator("#open-menu").click();
  const last = page.getByRole("dialog").getByRole("link").last();
  await last.scrollIntoViewIfNeeded();

  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#close-menu")).toBeInViewport({ ratio: 1 });
});

test("everything is visible without scrolling", async ({
  page,
  landingUrl,
}) => {
  await page.goto(landingUrl);

  await expect(page.locator("h1")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#play")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#open-menu")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#version")).toBeInViewport({ ratio: 1 });
});

test("says so when the list of versions is missing", async ({
  page,
  landingUrl,
}) => {
  // Some servers answer with a page instead of an error.
  await page.route(list, (route) => route.fulfill({ body: "<html></html>" }));
  await page.goto(landingUrl);

  await expect(page.getByRole("alert")).not.toBeEmpty();
  await expect(page.locator("#play")).toBeHidden();
  await expect(page.locator("#open-menu")).toBeHidden();
});

for (const language of appConfig.languages) {
  test.describe(`a visitor with the language ${language}`, () => {
    test.use({ locale: language });

    test("gets the texts in this language", async ({ page, landingUrl }) => {
      const { default: texts }: { default: typeof en } = await import(
        `../texts/landing/${language}.ts`
      );
      await page.goto(landingUrl);

      await expect(page.locator("#play")).toHaveText(texts.play);
      await expect(page.locator("#open-menu")).toHaveText(texts.versions);
    });
  });
}

test("may be listed by search engines", async ({ page, landingUrl }) => {
  await page.goto(landingUrl);

  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});
