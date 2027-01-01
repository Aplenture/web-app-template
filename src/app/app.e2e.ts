import { expect, test } from "../../config/browser-test.ts";
import de from "../texts/app/de.ts";
import en from "../texts/app/en.ts";

test("counts clicks and remembers them", async ({ page, appUrl }) => {
  await page.goto(appUrl);
  await page.getByRole("button").click();
  await page.getByRole("button").click();
  await expect(page.locator("#count")).toContainText("2");

  await page.reload();
  await expect(page.locator("#count")).toContainText("2");
});

test("a build starts with the data of the newest release and then keeps its own", async ({
  page,
  serveBuild,
}) => {
  const count = page.locator("#count");
  const release = await serveBuild("releases/1.3.0");
  const branch = await serveBuild("branches/1.3.1-login");

  await page.goto(release);
  await page.getByRole("button").click();
  await expect(count).toContainText("1");

  await page.goto(branch);
  await expect(count).toContainText("1");
  await page.getByRole("button").click();
  await expect(count).toContainText("2");

  await page.goto(release);
  await expect(count).toContainText("1");
  await page.goto(branch);
  await expect(count).toContainText("2");
});

for (const [build, search] of [
  ["main", "?dev"],
  ["branches/1.3.1-login", "?dev"],
  ["releases/1.3.0", ""],
] as const) {
  test(`${build} starts with "${search}"`, async ({ page, serveBuild }) => {
    const url = await serveBuild(build);
    await page.goto(url);
    await expect(page.locator("#count")).not.toBeEmpty();

    expect(page.url()).toBe(url + search);
  });
}

test("works without storage, but says so", async ({ page, appUrl }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.addInitScript(() => {
    IDBFactory.prototype.databases = () =>
      Promise.reject(new Error("No storage"));
  });
  await page.goto(appUrl);
  await expect(page.getByRole("alert")).not.toBeEmpty();

  await page.getByRole("button").click();
  await expect(page.locator("#count")).toContainText("1");
  expect(problems).toEqual([]);
});

test("everything is visible without scrolling", async ({ page, appUrl }) => {
  await page.goto(appUrl);

  await expect(page.getByRole("heading")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#count")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button")).toBeInViewport({ ratio: 1 });
});

for (const [locale, language, texts] of [
  ["de-AT", "de", de],
  ["en-GB", "en", en],
  // A language that no project is likely to add.
  ["eo", "en", en],
] as const) {
  test.describe(`a visitor with the language ${locale}`, () => {
    test.use({ locale });

    test(`gets the texts in ${language}`, async ({ page, appUrl }) => {
      await page.goto(appUrl);

      await expect(page.getByRole("button")).toHaveText(texts.add);
      await expect(page.locator("#count")).toHaveText(texts.clicks(0));
      await expect(page.locator("html")).toHaveAttribute("lang", language);
    });
  });
}

test("asks search engines not to list an app build", async ({
  page,
  appUrl,
}) => {
  await page.goto(appUrl);

  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex",
  );
});
