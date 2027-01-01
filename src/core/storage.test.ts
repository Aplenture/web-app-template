import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { deleteOtherBranches, type Migration, openStorage } from "./storage.ts";

interface Data {
  count: number;
  clicks: number;
}

const renameCount: Migration = (data) => {
  data.set("clicks", data.get("count"));
  data.delete("count");
};

const double: Migration = (data) =>
  data.set("clicks", Number(data.get("clicks")) * 2);

const fail: Migration = (data) => {
  data.clear();
  throw new Error("Broken migration");
};

beforeEach(() => vi.stubGlobal("indexedDB", new IDBFactory()));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Opens the storage as the build in this folder of the website. */
function open(folder: string, migrations: Migration[] = [], appId = "app") {
  vi.stubGlobal("location", { pathname: `/${folder}/index.html` });
  return openStorage<Data>(appId, migrations);
}

async function store(folder: string, count: number, migrations?: Migration[]) {
  const storage = await open(folder, migrations);
  await storage.set("count", count);
}

async function databaseNames() {
  const databases = await indexedDB.databases();
  return databases.map(({ name = "" }) => name).toSorted();
}

test("stores, replaces and deletes values", async () => {
  const storage = await open("main");
  await expect(storage.get("count")).resolves.toBeUndefined();

  await storage.set("count", 1);
  await storage.set("count", 2);
  await expect((await open("main")).get("count")).resolves.toBe(2);

  await storage.delete("count");
  await expect(storage.get("count")).resolves.toBeUndefined();
});

test("reports a value that the browser cannot store", async () => {
  vi.stubGlobal("location", { pathname: "/main/" });
  const storage = await openStorage<{ action: () => void }>("app", []);

  await expect(storage.set("action", vi.fn())).rejects.toThrow("cloned");
});

test("separates builds, apps and unknown folders", async () => {
  await store("main", 1);
  await store("branches/1.3.1-login", 2);
  await store("somewhere", 3);
  await store("", 4);

  expect(await (await open("main")).get("count")).toBe(1);
  expect(await (await open("branches/1.3.1-login")).get("count")).toBe(2);
  expect(await (await open("somewhere")).get("count")).toBe(3);
  expect(await (await open("main", [], "other")).get("count")).toBeUndefined();
});

test("a new build copies the newest release, compared by number", async () => {
  await store("main", 1);
  await store("releases/1.9.0", 9);
  await store("releases/1.10.0", 10);

  expect(await (await open("branches/1.10.1-login")).get("count")).toBe(10);
  expect(await (await open("releases/2.0.0")).get("count")).toBe(10);
});

test("a release never copies a newer one, and copies only on its first start", async () => {
  await store("releases/1.2.0", 2);
  await store("releases/1.4.0", 4);

  const release = await open("releases/1.3.0");
  expect(await release.get("count")).toBe(2);

  await store("releases/1.2.0", 5);
  expect(await (await open("releases/1.3.0")).get("count")).toBe(2);
});

test("migrates copied data and own data", async () => {
  await store("releases/1.2.0", 2);
  await store("branches/1.2.1-login", 3);

  const release = await open("releases/1.3.0", [renameCount]);
  expect(await release.get("clicks")).toBe(2);
  expect(await release.get("count")).toBeUndefined();
  const branch = await open("branches/1.2.1-login", [renameCount]);
  expect(await branch.get("clicks")).toBe(3);

  expect(await (await open("releases/1.2.0")).get("count")).toBe(2);
});

test("runs every migration only once", async () => {
  await store("main", 1);

  await open("main", [renameCount]);
  await open("main", [renameCount, double]);
  const storage = await open("main", [renameCount, double]);

  expect(await storage.get("clicks")).toBe(2);
});

test("a failed migration changes nothing", async () => {
  await store("main", 1);

  await expect(open("main", [fail])).rejects.toThrow("Broken migration");
  expect(await (await open("main")).get("count")).toBe(1);

  await store("releases/1.2.0", 2);
  await expect(open("releases/1.3.0", [fail])).rejects.toThrow("Broken");
  expect(await (await open("releases/1.3.0")).get("count")).toBe(2);
});

test("a branch skips releases with data it does not know yet", async () => {
  await store("releases/1.3.0", 3);
  await open("releases/1.4.0", [renameCount]);

  expect(await (await open("branches/1.3.1-login")).get("count")).toBe(3);
});

test("after a migration was taken back, only test data starts new", async () => {
  const warn = vi.spyOn(console, "warn").mockReturnValue();
  await store("releases/1.3.0", 3);
  await open("main", [renameCount]);
  await open("releases/1.4.0", [renameCount]);

  expect(await (await open("main")).get("count")).toBe(3);
  expect(warn).toHaveBeenCalled();
  await expect(open("releases/1.4.0")).rejects.toThrow("newer than");
});

test("an old page cannot write after a newer build has migrated the data", async () => {
  vi.spyOn(console, "warn").mockReturnValue();
  const old = await open("main");
  await open("main", [renameCount]);

  await expect(old.set("count", 1)).rejects.toThrow();
});

test("deletes only branches that no longer exist", async () => {
  await store("main", 1);
  await store("releases/1.3.0", 1);
  await store("branches/1.3.1-login", 1);
  await store("branches/1.3.2-menu", 1);
  await open("branches/1.3.1-login", [], "other");

  await deleteOtherBranches("app", ["1.3.2-menu"]);

  expect(await databaseNames()).toEqual([
    "app:branches/1.3.2-menu",
    "app:main",
    "app:releases/1.3.0",
    "other:branches/1.3.1-login",
  ]);
});
