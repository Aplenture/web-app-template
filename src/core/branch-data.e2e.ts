import { appConfig } from "../../app.config.ts";
import { expect, test } from "../../config/browser-test.ts";

test("the landing page deletes only the data of branches that no longer exist", async ({
  page,
  landingUrl,
}) => {
  const versions = { main: "1.3.0+4", branches: { "1.3.1-login": "1.3.1+5" } };
  let isListed = false;
  await page.route("**/versions.json", (route) =>
    isListed
      ? route.fulfill({ json: { ...versions, releases: ["1.3.0"] } })
      : route.fulfill({ body: "<html></html>" }),
  );
  const kept = ["main", "releases/1.3.0", "branches/1.3.1-login"];
  const names = [...kept, "branches/1.2.1-old"].map(
    (build) => `${appConfig.id}:${build}`,
  );
  const databases = () =>
    page.evaluate(async () =>
      (await indexedDB.databases()).map(({ name }) => name),
    );

  await page.goto(landingUrl);
  await page.evaluate(
    (all) =>
      Promise.all(
        all.map(
          (name) =>
            new Promise((resolve) => {
              const request = indexedDB.open(name);
              request.addEventListener("success", () =>
                resolve(request.result.close()),
              );
            }),
        ),
      ),
    names,
  );

  // Without the list, the page knows no branches and must not delete anything.
  await page.reload();
  await expect(page.getByRole("alert")).not.toBeEmpty();
  expect(new Set(await databases())).toEqual(new Set(names));

  isListed = true;
  await page.reload();
  await expect
    .poll(async () => new Set(await databases()))
    .toEqual(new Set(names.slice(0, kept.length)));
});
