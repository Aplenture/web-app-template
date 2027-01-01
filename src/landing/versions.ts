import { byNumber } from "../core/build.ts";

/** The content of versions.json in the top folder of the website. The deploy writes this file. */
export interface Versions {
  /** The version that main shows, such as "1.3.0+431". */
  readonly main: string;
  /** The name of every branch with the version it shows: { "1.3.1-login": "1.3.1+428" } */
  readonly branches: Readonly<Record<string, string>>;
  /** The versions of all releases, in any order. */
  readonly releases: readonly string[];
}

/** One build of the app that the visitor can start. */
export interface Build {
  /** Such as "main", "1.3.1-login" or "1.3.0". */
  readonly name: string;
  readonly version: string;
  /** Relative to the landing page. */
  readonly address: string;
}

export interface Builds {
  readonly main: Build;
  /** Newest first. */
  readonly branches: readonly Build[];
  /** Newest first. */
  readonly releases: readonly Build[];
  /** What the Play button starts: the newest release, or main until there is one. */
  readonly newest: Build;
}

export async function loadVersions(): Promise<Versions> {
  // The browser may keep the file, but it has to ask the server whether it is still current.
  const response = await fetch("versions.json", { cache: "no-cache" });
  if (!response.ok)
    throw new Error(`versions.json answers with ${response.status}.`);
  return response.json();
}

export function listBuilds({ main, branches, releases }: Versions): Builds {
  const mainBuild = { name: "main", version: main, address: "main/?dev" };
  const releaseBuilds = releases
    .toSorted((a, b) => byNumber.compare(b, a))
    .map((version) => ({
      name: version,
      version,
      address: `releases/${version}/`,
    }));
  return {
    main: mainBuild,
    branches: Object.entries(branches)
      .toSorted(([a], [b]) => byNumber.compare(b, a))
      .map(([name, version]) => ({
        name,
        version,
        address: `branches/${name}/?dev`,
      })),
    releases: releaseBuilds,
    newest: releaseBuilds[0] ?? mainBuild,
  };
}
