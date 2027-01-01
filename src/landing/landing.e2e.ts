import { appConfig } from "../../app.config.ts";
import { expect, test } from "../../config/browser-test.ts";

test("shows the project name", async ({ page, landingUrl }) => {
  await page.goto(landingUrl);

  await expect(page).toHaveTitle(appConfig.name);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    appConfig.name,
  );
});

test("may be listed by search engines", async ({ page, landingUrl }) => {
  await page.goto(landingUrl);

  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});
