import { expect, test } from "../../config/browser-test.ts";

for (const product of ["landing page", "app"]) {
  test(`the ${product} is not wider than the screen`, async ({
    page,
    landingUrl,
    appUrl,
  }) => {
    await page.goto(product === "app" ? appUrl : landingUrl);
    await page.waitForLoadState("networkidle");
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );

    expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  });
}
