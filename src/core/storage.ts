/**
 * Permanent storage for an app. All builds of an app share the storage of one website, so every
 * build gets a database of its own, and no build can change the data of another.
 */

/** Changes stored data from one format to the next. */
export interface Migration {
  /** The database remembers the names of the migrations that its data has gone through. */
  readonly name: string;
  /** Gets all values by key. It cannot wait for anything, which "undefined" makes sure of. */
  readonly change: (data: Map<string, unknown>) => undefined;
}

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
  readonly applied: readonly string[];
  readonly values: Map<string, unknown>;
}

const valueStore = "values";
/** Contains a single list with the names of all applied migrations. */
const migrationStore = "migrations";
/** How long the browser may take to open a database, in milliseconds. */
const patience = 5000;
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
  const names = await listDatabases();

  let database = names.includes(name) ? await connect(name) : undefined;
  let copy: StoredData | undefined;
  if (database && !fits(await readApplied(database), migrations)) {
    database.close();
    if (build.startsWith(releases))
      throw new Error("The stored data does not fit this release.");
    // It happens after a migration was changed, and these builds contain only test data.
    console.warn("The stored data does not fit this build, so it starts new.");
    await unblocked(indexedDB.deleteDatabase(name));
    database = undefined;
  }
  if (!database)
    copy = await readNewestRelease(appId, build, migrations, names);
  if (database?.version !== migrations.length + 1) {
    database?.close();
    database = await upgrade(name, migrations, copy);
  }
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
  const names = (await listDatabases()).filter(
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

async function listDatabases(): Promise<string[]> {
  const databases = await indexedDB.databases();
  return databases.map(({ name = "" }) => name);
}

/** The data fits if it has gone through the first migrations of this build, and no others. */
function fits(
  applied: readonly string[],
  migrations: readonly Migration[],
): boolean {
  return applied.every((name, index) => migrations[index]?.name === name);
}

async function readNewestRelease(
  appId: string,
  build: string,
  migrations: readonly Migration[],
  names: readonly string[],
): Promise<StoredData | undefined> {
  const prefix = databaseName(appId, releases);
  const own = databaseName(appId, build);
  const isRelease = own.startsWith(prefix);
  const candidates = names
    .filter((name) => name.startsWith(prefix))
    .filter((name) => !isRelease || byNumber.compare(name, own) < 0)
    .toSorted((a, b) => byNumber.compare(b, a));
  for (const name of candidates) {
    // oxlint-disable-next-line no-await-in-loop -- older releases are needed only if this one does not fit
    const data = await readDatabase(name);
    if (fits(data.applied, migrations)) return data;
    // A branch can be older than the newest release, so only a release has to know all data.
    if (isRelease)
      throw new Error(`The data of ${name} does not fit this release.`);
  }
  return undefined;
}

async function readDatabase(name: string): Promise<StoredData> {
  const database = await connect(name);
  try {
    const store = database.transaction(valueStore).objectStore(valueStore);
    const values = await readValues(store);
    return { applied: await readApplied(database), values };
  } finally {
    database.close();
  }
}

/** Opens a database that exists. */
async function connect(name: string): Promise<IDBDatabase> {
  const request = indexedDB.open(name);
  // The database was deleted in the meantime. Without this, the browser would create an empty one.
  request.addEventListener("upgradeneeded", () => request.transaction?.abort());
  return closeForOthers(await unblocked(request));
}

/** Otherwise this page would block a newer build, or overwrite the data it has migrated. */
function closeForOthers(database: IDBDatabase): IDBDatabase {
  database.addEventListener("versionchange", () => database.close());
  return database;
}

/** Creates or migrates a database. The browser undoes everything if a step fails. */
async function upgrade(
  name: string,
  migrations: readonly Migration[],
  copy: StoredData | undefined,
): Promise<IDBDatabase> {
  const request = indexedDB.open(name, migrations.length + 1);
  let failure: unknown;
  request.addEventListener("upgradeneeded", ({ oldVersion }) => {
    const { transaction } = request;
    if (!transaction) return;
    if (oldVersion === 0) {
      request.result.createObjectStore(valueStore);
      request.result.createObjectStore(migrationStore);
    }
    // Another tab may have created the database in the meantime. Then its data stays.
    const start = oldVersion === 0 ? copy : undefined;
    changeData(transaction, migrations, start).catch((error: unknown) => {
      failure = error;
      transaction.abort();
    });
  });
  const database = await unblocked(request).catch((error: unknown) => {
    throw failure ?? error;
  });
  return closeForOthers(database);
}

async function changeData(
  transaction: IDBTransaction,
  migrations: readonly Migration[],
  copy: StoredData | undefined,
): Promise<void> {
  const store = transaction.objectStore(valueStore);
  const applied =
    copy?.applied ?? (await readApplied(transaction.db, transaction));
  const values = copy?.values ?? (await readValues(store));
  // Migrations expect old data, and a new visitor has none.
  if (values.size > 0) {
    for (const { change } of migrations.slice(applied.length)) change(values);
  }
  store.clear();
  for (const [key, value] of values) store.put(value, key);
  transaction.objectStore(migrationStore).put(
    migrations.map(({ name }) => name),
    migrationStore,
  );
}

async function readApplied(
  database: IDBDatabase,
  transaction = database.transaction(migrationStore),
): Promise<string[]> {
  const store = transaction.objectStore(migrationStore);
  return (
    (await finished<string[] | undefined>(store.get(migrationStore))) ?? []
  );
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

function createStorage<Data>(database: IDBDatabase): AppStorage<Data> {
  const change = (action: (store: IDBObjectStore) => void) =>
    new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(valueStore, "readwrite");
      // Only now the value is stored. A full disk, for example, is reported after the request.
      transaction.addEventListener("complete", () => resolve());
      transaction.addEventListener("abort", () => reject(transaction.error));
      action(transaction.objectStore(valueStore));
    });
  return {
    get: async (key) =>
      finished(
        database.transaction(valueStore).objectStore(valueStore).get(key),
      ),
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

/** Like finished, but it gives up if another tab does not close its connection. */
function unblocked(request: IDBOpenDBRequest): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // The browser does not report every case of waiting, so the time counts from the start.
    const timer = setTimeout(() => {
      reject(new Error("Another tab with this app blocks the storage."));
      // Nobody would use or close a connection that opens later.
      request.addEventListener("success", () => request.result?.close());
    }, patience);
    // The waiting is over, and migrating a lot of data may take longer.
    request.addEventListener("upgradeneeded", () => clearTimeout(timer));
    finished(request)
      .finally(() => clearTimeout(timer))
      .then(resolve, reject);
  });
}
