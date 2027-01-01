/**
 * Permanent storage for an app. All builds of an app share the storage of one website, so every
 * build gets a database of its own, and no build can change the data of another.
 */

/** Changes stored data from one version to the next. It gets all values by key. */
export type Migration = (data: Map<string, unknown>) => void;

export interface AppStorage<Data> {
  get<Key extends keyof Data & string>(
    key: Key,
  ): Promise<Data[Key] | undefined>;
  set<Key extends keyof Data & string>(
    key: Key,
    value: Data[Key],
  ): Promise<void>;
  delete(key: keyof Data & string): Promise<void>;
}

interface StoredData {
  /** The version of the data is the number of migrations plus one. */
  readonly version: number;
  readonly values: Map<string, unknown>;
}

const storeName = "values";
const releases = "releases/";
const byNumber = new Intl.Collator("en", { numeric: true });

/**
 * Opens the storage of the running build. On its first start, a build gets a copy of the data of
 * the newest release, and a release that of the newest earlier one.
 */
export async function openStorage<Data>(
  appId: string,
  migrations: readonly Migration[],
): Promise<AppStorage<Data>> {
  const build = findBuild(location.pathname);
  const name = databaseName(appId, build);
  const version = migrations.length + 1;
  const databases = await listDatabases();

  let isNew = !databases.has(name);
  if ((databases.get(name) ?? 0) > version) {
    if (build.startsWith(releases))
      throw new Error("The stored data is newer than this release.");
    // It happens after a migration was taken back, and these builds contain only test data.
    console.warn("The stored data is newer than this build, so it starts new.");
    await finished(indexedDB.deleteDatabase(name));
    isNew = true;
  }

  const source = isNew
    ? findNewestRelease(appId, build, version, databases)
    : undefined;
  const copy =
    source === undefined ? undefined : await readDatabase(source.name);
  const database = await openDatabase(name, migrations, copy);
  // Otherwise this page would block a newer build, or overwrite the data it has migrated.
  database.addEventListener("versionchange", () => {
    database.close();
    console.warn("The storage was closed by a newer build. Reload the page.");
  });
  return createStorage<Data>(database);
}

/** Deletes the data of all branches except the given ones. */
export async function deleteOtherBranches(
  appId: string,
  branches: readonly string[],
): Promise<void> {
  const kept = new Set(
    branches.map((branch) => databaseName(appId, `branches/${branch}`)),
  );
  const names = [...(await listDatabases()).keys()].filter(
    (name) =>
      name.startsWith(databaseName(appId, "branches/")) && !kept.has(name),
  );
  await Promise.all(
    names.map((name) => finished(indexedDB.deleteDatabase(name))),
  );
}

/** Returns "main", "branches/<name>" or "releases/<version>". Any other folder counts as a build. */
function findBuild(pathname: string): string {
  const folder = pathname.slice(0, pathname.lastIndexOf("/") + 1);
  const build = /\/(main|(?:branches|releases)\/[^/]+)\/$/u.exec(folder)?.[1];
  return build ?? folder;
}

function databaseName(appId: string, build: string): string {
  return `${appId}:${build}`;
}

async function listDatabases(): Promise<Map<string, number>> {
  const databases = await indexedDB.databases();
  return new Map(
    databases.map(({ name = "", version = 0 }) => [name, version]),
  );
}

function findNewestRelease(
  appId: string,
  build: string,
  version: number,
  databases: ReadonlyMap<string, number>,
) {
  const prefix = databaseName(appId, releases);
  const own = databaseName(appId, build);
  return (
    [...databases]
      .map(([name, dataVersion]) => ({ name, dataVersion }))
      .filter(({ name }) => name.startsWith(prefix))
      .filter(
        ({ name }) =>
          !own.startsWith(prefix) || byNumber.compare(name, own) < 0,
      )
      // A branch can be older than the newest release, and it cannot read data from the future.
      .filter(({ dataVersion }) => dataVersion <= version)
      .toSorted((a, b) => byNumber.compare(a.name, b.name))
      .at(-1)
  );
}

async function readDatabase(name: string): Promise<StoredData> {
  const request = indexedDB.open(name);
  // The database was deleted in the meantime. Without this, the browser would create an empty one.
  request.addEventListener("upgradeneeded", () => request.transaction?.abort());
  const database = await finished(request);
  const store = database.transaction(storeName).objectStore(storeName);
  const values = await readValues(store);
  const { version } = database;
  database.close();
  return { version, values };
}

/** Creates or migrates the database if needed. The browser undoes everything if a step fails. */
async function openDatabase(
  name: string,
  migrations: readonly Migration[],
  copy: StoredData | undefined,
): Promise<IDBDatabase> {
  const request = indexedDB.open(name, migrations.length + 1);
  let failure: unknown;
  request.addEventListener("upgradeneeded", ({ oldVersion }) => {
    const { transaction } = request;
    if (!transaction) return;
    const store =
      oldVersion === 0
        ? request.result.createObjectStore(storeName)
        : transaction.objectStore(storeName);
    const change = async () => {
      const old =
        oldVersion === 0
          ? copy
          : { version: oldVersion, values: await readValues(store) };
      if (old) replaceValues(store, migrate(old, migrations));
    };
    change().catch((error: unknown) => {
      failure = error;
      transaction.abort();
    });
  });
  return finished(request).catch((error: unknown) => {
    throw failure ?? error;
  });
}

function migrate(
  { version, values }: StoredData,
  migrations: readonly Migration[],
): Map<string, unknown> {
  for (const migration of migrations.slice(version - 1)) migration(values);
  return values;
}

async function readValues(
  store: IDBObjectStore,
): Promise<Map<string, unknown>> {
  const [keys, values] = await Promise.all([
    finished(store.getAllKeys()),
    finished<unknown[]>(store.getAll()),
  ]);
  return new Map(
    keys.flatMap((key, index) =>
      typeof key === "string" ? [[key, values[index]]] : [],
    ),
  );
}

function replaceValues(
  store: IDBObjectStore,
  values: ReadonlyMap<string, unknown>,
): void {
  store.clear();
  for (const [key, value] of values) store.put(value, key);
}

function createStorage<Data>(database: IDBDatabase): AppStorage<Data> {
  const change = (action: (store: IDBObjectStore) => void) =>
    new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, "readwrite");
      // Only now the value is stored. A full disk, for example, is reported after the request.
      transaction.addEventListener("complete", () => resolve());
      transaction.addEventListener("abort", () => reject(transaction.error));
      action(transaction.objectStore(storeName));
    });
  return {
    get: async (key) =>
      finished(database.transaction(storeName).objectStore(storeName).get(key)),
    set: (key, value) => change((store) => store.put(value, key)),
    delete: (key) => change((store) => store.delete(key)),
  };
}

function finished<Result>(request: IDBRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => reject(request.error));
  });
}
