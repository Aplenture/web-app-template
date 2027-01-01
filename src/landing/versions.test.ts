import { afterEach, expect, test, vi } from "vitest";
import { listBuilds, loadVersions } from "./versions.ts";

const versions = {
  main: "1.10.0+431",
  branches: { "1.10.2-menu": "1.10.2+433", "1.10.10-login": "1.10.10+440" },
  releases: ["1.9.0", "1.10.0", "1.2.0"],
};

afterEach(() => vi.unstubAllGlobals());

test("lists the newest builds first, compared by number", () => {
  const builds = listBuilds(versions);

  expect(builds.releases.map(({ name }) => name)).toEqual([
    "1.10.0",
    "1.9.0",
    "1.2.0",
  ]);
  expect(builds.branches.map(({ name }) => name)).toEqual([
    "1.10.10-login",
    "1.10.2-menu",
  ]);
});

test("starts main and branches with ?dev, but not releases", () => {
  const builds = listBuilds(versions);

  expect(builds.main.address).toBe("main/?dev");
  expect(builds.branches[1]?.address).toBe("branches/1.10.2-menu/?dev");
  expect(builds.releases[0]?.address).toBe("releases/1.10.0/");
});

test("the newest build is a release, or main until there is one", () => {
  expect(listBuilds(versions).newest.version).toBe("1.10.0");
  expect(listBuilds({ ...versions, releases: [] }).newest).toEqual({
    name: "main",
    version: "1.10.0+431",
    address: "main/?dev",
  });
});

test("loads the list and reports a missing one", async () => {
  vi.stubGlobal("fetch", async () => Response.json(versions));
  await expect(loadVersions()).resolves.toEqual(versions);

  vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
  await expect(loadVersions()).rejects.toThrow("404");
});
