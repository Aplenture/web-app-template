import { expect, test } from "../../config/browser-test.ts";

test("counts clicks", async ({ page, appUrl }) => {
  await page.goto(appUrl);
  await page.getByRole("button").click();
  await page.getByRole("button").click();

  await expect(page.locator("#count")).toHaveText("2");
});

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
