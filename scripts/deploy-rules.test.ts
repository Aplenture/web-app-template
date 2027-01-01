import { expect, test } from "vitest";
import {
  curlOption,
  findChanges,
  findMissingBuilds,
  findNewest,
  landing,
  listVersions,
  parseAddress,
  type State,
  stateDuring,
  wantedFiles,
  websiteName,
} from "./deploy-rules.ts";

const login = "branches/1.3.1-login";
const withoutLogin = {
  [landing]: { commit: "a", version: "1.3.0+4" },
  main: { commit: "a", version: "1.3.0+4" },
};
const state: State = {
  run: 1,
  builds: {
    ...withoutLogin,
    [login]: { commit: "b", version: "1.3.1+5" },
  },
  files: {
    "index.html": "1",
    "versions.json": "2",
    "main/index.html": "3",
    [`${login}/index.html`]: "4",
  },
};

test("finds the newest commit that may be published", () => {
  expect(findNewest(["c", "b", "a"], ["a", "b", "other"])).toBe("b");
  expect(findNewest(["c"], ["a"])).toBeUndefined();
});

test("builds only what the website does not have yet", () => {
  const main = { commit: "c", version: "1.3.0+6" };
  const release = { commit: "a", version: "1.3.0" };
  const builds = { ...state.builds, main, "releases/1.3.0": release };

  expect(findMissingBuilds(builds, state)).toEqual(["main", "releases/1.3.0"]);
});

test("keeps the files of builds that stay, and replaces the others", () => {
  const builds = {
    ...withoutLogin,
    main: { commit: "c", version: "1.3.0+6" },
  };
  const newFiles = new Map([["main", { "main/new.html": "5" }]]);

  expect(wantedFiles(builds, state, newFiles)).toEqual({
    "index.html": "1",
    "versions.json": "2",
    "main/new.html": "5",
  });
  expect(() => wantedFiles(builds, state, new Map())).toThrow("missing: main");
});

test.each([
  [landing, "main/index.html"],
  [landing, "versions.json"],
  ["../other", "index.html"],
  ["branches/..", "index.html"],
  ["releases", "index.html"],
])("keeps %s away from the files of others: %s", (folder, file) => {
  expect(() => websiteName(folder, file)).toThrow("must not contain");
});

test("deletes only folders that are empty afterwards", () => {
  const before = { "a/b/1.js": "1", "a/c/2.js": "2", "d/3.js": "3" };

  expect(findChanges(before, { "a/c/2.js": "2" })).toEqual({
    uploads: [],
    deletions: ["a/b/1.js", "d/3.js"],
    emptyFolders: ["a/b", "d"],
  });
});

test("counts a build as incomplete until all of its files have arrived", () => {
  const release = { commit: "a", version: "1.3.0" };
  const builds = {
    ...withoutLogin,
    main: { commit: "c", version: "1.3.0+6" },
    "releases/1.3.0": release,
  };
  const files = {
    "index.html": "1",
    "versions.json": "9",
    "main/index.html": "8",
    "releases/1.3.0/index.html": "7",
  };

  const during = stateDuring(state, { run: 2, builds, files });

  // All stay in the list of builds, because visitors could lose the data of a missing branch.
  expect(during.builds).toEqual({
    [landing]: withoutLogin[landing],
    main: { commit: "c", version: "1.3.0+6", incomplete: true },
    "releases/1.3.0": { commit: "a", version: "1.3.0", incomplete: true },
  });
  expect(findMissingBuilds(builds, { ...during })).toEqual([
    "main",
    "releases/1.3.0",
  ]);
  expect(during.files).toEqual({
    "index.html": "1",
    "versions.json": "",
    "main/index.html": "",
    "releases/1.3.0/index.html": "",
    [`${login}/index.html`]: "",
  });
});

test("deletes what an earlier deploy could not delete", () => {
  const before = { ...state, files: { ...state.files, "main/old.txt": "" } };

  const files = wantedFiles(before.builds, before, new Map());

  expect(findChanges(before.files, files).deletions).toEqual(["main/old.txt"]);
});

test("leaves an incomplete build as it is when it cannot be built again", () => {
  const builds = {
    ...state.builds,
    [login]: { commit: "b", version: "1.3.1+5", incomplete: true as const },
  };
  const before = {
    run: 1,
    builds,
    files: { ...state.files, [`${login}/index.html`]: "" },
  };

  expect(wantedFiles(builds, before, new Map())).toEqual(before.files);
});

test("lists the builds for the landing page", () => {
  const release = { commit: "a", version: "1.3.0" };

  expect(listVersions({ ...state.builds, "releases/1.3.0": release })).toEqual({
    main: "1.3.0+4",
    branches: { "1.3.1-login": "1.3.1+5" },
    releases: ["1.3.0"],
  });
});

test.each([
  ["ftp.example.com", "ftp://ftp.example.com/", ""],
  ["ftp.example.com/", "ftp://ftp.example.com/", ""],
  ["example.com:2121/web/my site", "ftp://example.com:2121/web/my%20site/"],
  ["ftp.example.com:990/web/", "ftps://ftp.example.com:990/web/", "web/"],
])("understands the address %s", (address, url, folder = "web/my site/") => {
  expect(parseAddress(address)).toEqual({ url, folder });
});

test.each(["ftps://ftp.example.com", "", "ftp.example.com//", "a@example.com"])(
  "refuses the address %j",
  (address) => {
    expect(() => parseAddress(address)).toThrow("must look like");
  },
);

test("refuses a line break, which would add an option for curl", () => {
  expect(curlOption("user", String.raw`a"\b`)).toBe(
    String.raw`user = "a\"\\b"`,
  );
  expect(() => curlOption("user", "a\ninsecure")).toThrow("control character");
});
