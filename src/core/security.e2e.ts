import { expect, test } from "@playwright/test";
import { appUrl, landingUrl } from "../../config/playwright.ts";

// These tests cause errors on purpose, so they do not use the test function that refuses errors.
for (const [product, url] of Object.entries({
  "landing page": landingUrl,
  app: appUrl,
})) {
  test(`the browser blocks foreign content in the ${product}`, async ({
    page,
  }) => {
    await page.goto(url);
    const blocked = await page.evaluate(async () => {
      const directives: string[] = [];
      document.addEventListener("securitypolicyviolation", (event) =>
        directives.push(event.effectiveDirective),
      );
      const script = document.createElement("script");
      script.textContent = "document.title = 'changed'";
      const image = document.createElement("img");
      image.src = "https://foreign.example/image.png";
      document.body.append(script, image);
      await fetch("https://foreign.example/").catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 100));
      return directives.toSorted();
    });

    expect(blocked).toEqual(["connect-src", "img-src", "script-src-elem"]);
    await expect(page).not.toHaveTitle("changed");
  });
}
