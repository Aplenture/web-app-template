/** The rules for what the deploy uploads and deletes. All file names are relative to the website. */
import path from "node:path";
import type { Versions } from "../src/landing/versions.ts";

/** One build on the website. */
interface DeployedBuild {
  /** The commit it was built from. */
  commit: string;
  version: string;
  /** An upload stopped halfway or the build failed, so files could be missing. */
  incomplete?: true;
}

/**
 * The builds of the website by folder: "main", "branches/<name>" or "releases/<version>". The landing
 * page is "landing", although its files are in the top folder.
 */
export type Builds = Record<string, DeployedBuild>;

/** The checksum of every file. It is empty if nobody knows whether the file is complete. */
export type Files = Record<string, string>;

/** What the deploy remembers about the website, because it never reads the server. */
export interface State {
  /** The number of the run on GitHub that wrote it. */
  run: number;
  builds: Builds;
  /** Every file that could be on the server. */
  files: Files;
}

/** The parts of an FTPS address that curl needs. */
export interface FtpsAddress {
  /** With a slash at the end. */
  url: string;
  /** The folder of the website, either empty or with a slash at the end. */
  folder: string;
}

interface Changes {
  /** In the order in which they have to arrive. */
  uploads: string[];
  deletions: string[];
  /** Folders that are empty after the deletions, the innermost first. */
  emptyFolders: string[];
}

export const landing = "landing";
export const versionsFile = "versions.json";

/** Returns the newest commit that may be published. The history starts with the newest one. */
export function findNewest(
  history: readonly string[],
  allowed: readonly string[],
): string | undefined {
  const commits = new Set(allowed);
  return history.find((commit) => commits.has(commit));
}

/** The folders that have to be built, because the website does not contain their commit yet. */
export function findMissingBuilds(builds: Builds, state: State): string[] {
  return Object.keys(builds).filter((folder) => !isDeployed(folder));

  function isDeployed(folder: string): boolean {
    const old = state.builds[folder];
    return old?.commit === builds[folder]?.commit && !old?.incomplete;
  }
}

/** The name on the website of a file in a build. No build may write into the folder of another. */
export function websiteName(folder: string, file: string): string {
  const name = folder === landing ? file : `${folder}/${file}`;
  if (folderOf(name) !== folder || name === versionsFile) {
    throw new Error(`${folder} must not contain ${file}.`);
  }
  return name;
}

function folderOf(name: string): string {
  const pattern = /^(main|(?:branches|releases)\/\d[\w.-]*)\//u;
  return pattern.exec(name)?.[1] ?? landing;
}

/** All files the website should have: the new ones, and those of every build that stays as it is. */
export function wantedFiles(
  builds: Builds,
  state: State,
  newFiles: ReadonlyMap<string, Files>,
): Files {
  const missing = findMissingBuilds(builds, state).filter(
    (folder) => !newFiles.has(folder) && !builds[folder]?.incomplete,
  );
  if (missing.length > 0) {
    throw new Error(
      `These builds are missing: ${missing.join(", ")}. Start the deploy again with "Run workflow".`,
    );
  }
  const kept = Object.entries(state.files).filter(([name, checksum]) => {
    const folder = folderOf(name);
    const build = builds[folder];
    // In a complete build, a file without a checksum is one that could not be deleted yet.
    return build && !newFiles.has(folder) && (checksum || build.incomplete);
  });
  return Object.assign(Object.fromEntries(kept), ...newFiles.values());
}

export function findChanges(before: Files, after: Files): Changes {
  const uploads = Object.keys(after)
    .filter((name) => before[name] !== after[name])
    .toSorted((a, b) => uploadGroup(a) - uploadGroup(b));
  const deletions = Object.keys(before).filter((name) => !(name in after));
  const remaining = new Set(Object.keys(after).flatMap(parentFolders));
  const emptyFolders = [...new Set(deletions.flatMap(parentFolders))]
    .filter((folder) => !remaining.has(folder))
    .toSorted((a, b) => b.length - a.length);
  return { uploads, deletions, emptyFolders };
}

/** A page may only arrive after the files it loads, and the list of builds after all builds. */
function uploadGroup(name: string): number {
  if (name === versionsFile) return 2;
  return name.endsWith(".html") ? 1 : 0;
}

/** For "a/b/c.js", these are "a/b" and "a". */
function parentFolders(name: string): string[] {
  const parent = path.posix.dirname(name);
  return parent === "." ? [] : [parent, ...parentFolders(parent)];
}

/**
 * The state while the deploy uploads files. If it stops halfway, the next one therefore repairs every
 * file that could be incomplete. All builds stay in the state, because the landing page deletes the
 * data of a branch that is missing in the list.
 */
export function stateDuring(before: State, after: State): State {
  const { uploads, deletions } = findChanges(before.files, after.files);
  const changed = new Set(
    uploads.filter((name) => name !== versionsFile).map(folderOf),
  );
  const builds = Object.entries(after.builds).map(
    ([folder, build]): [string, DeployedBuild] => [
      folder,
      changed.has(folder) ? { ...build, incomplete: true } : build,
    ],
  );
  const files = { ...after.files, ...withoutChecksum(uploads) };
  return stateWith(
    { ...after, builds: Object.fromEntries(builds), files },
    deletions,
  );
}

/** The state while these files still have to be deleted. */
export function stateWith(state: State, deletions: readonly string[]): State {
  return { ...state, files: { ...state.files, ...withoutChecksum(deletions) } };
}

function withoutChecksum(names: readonly string[]): Files {
  return Object.fromEntries(names.map((name) => [name, ""]));
}

/** The list of builds that the landing page reads. */
export function listVersions(builds: Builds): Versions {
  const inFolder = (folder: string) =>
    Object.entries(builds)
      .filter(([name]) => name.startsWith(folder))
      .map(([name, { version }]) => [name.slice(folder.length), version]);
  return {
    main: builds["main"]?.version ?? "",
    branches: Object.fromEntries(inFolder("branches/")),
    releases: inFolder("releases/").map(([name = ""]) => name),
  };
}

/** Port 990 is the only one where the encryption starts without a command. */
export function parseAddress(address: string): FtpsAddress {
  const pattern = /^([a-z\d][a-z\d.-]*)(:\d+)?((?:\/[^/]+)*)\/?$/iu;
  const [, host, port = "", folders = ""] = pattern.exec(address) ?? [];
  if (host === undefined) {
    throw new Error(
      "FTPS_SERVER must look like ftp.example.com or ftp.example.com/folder, without ftp:// in front.",
    );
  }
  const folder = folders === "" ? "" : `${folders.slice(1)}/`;
  const protocol = port === ":990" ? "ftps" : "ftp";
  return { url: `${protocol}://${host}${port}/${encodePath(folder)}`, folder };
}

export function encodePath(name: string): string {
  return name.split("/").map(encodeURIComponent).join("/");
}

/** One line of a curl configuration. A line break in a value could add a command. */
export function curlOption(name: string, value: string): string {
  if (/\p{Cc}/u.test(value)) {
    throw new Error(`The value for "${name}" contains a control character.`);
  }
  return `${name} = "${value.replaceAll(/["\\]/gu, String.raw`\$&`)}"`;
}
