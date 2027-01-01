/**
 * First step of the deploy: node scripts/deploy-plan.ts <folder>
 * Asks GitHub which builds the website should have, writes them to plan.json in the folder, and
 * downloads the releases that are missing on the website.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  openBranches,
  releaseVersion,
  requireWholeHistory,
} from "./branches.ts";
import {
  type Builds,
  findMissingBuilds,
  findNewest,
  landing,
} from "./deploy-rules.ts";
import { readState } from "./deploy-state.ts";
import { git, gitLines } from "./git.ts";
import { shownVersion } from "./version-rules.ts";

const [target = ""] = process.argv.slice(2);
const { GITHUB_REPOSITORY = "", CI_BRANCH, CI_COMMIT } = process.env;

requireWholeHistory();
const state = readState();
const releases = listReleases();
const branches = Object.fromEntries(
  openBranches()
    .filter((name) => name !== "main")
    .flatMap((name) => buildOf(name, `branches/${name}`)),
);
// CI does not run for the commit of a release, because release.yml has already checked it.
const releaseCommits = Object.values(releases).map(({ commit }) => commit);
const main = Object.fromEntries(buildOf("main", "main", releaseCommits));
if (!main["main"]) {
  throw new Error("No commit of main has passed CI yet, so nothing is ready.");
}
const builds: Builds = {
  [landing]: main["main"],
  ...main,
  ...branches,
  ...releases,
};

mkdirSync(target, { recursive: true });
for (const folder of findMissingBuilds(releases, state)) download(folder);
writeFileSync(path.join(target, "plan.json"), JSON.stringify(builds, null, 2));
console.log(
  Object.entries(builds)
    .map(([folder, { version, commit }]) => `${folder}: ${version}, ${commit}`)
    .join("\n"),
);

/** The newest commit of a branch that has passed CI, as an entry for the list of builds. */
function buildOf(
  name: string,
  folder: string,
  alsoAllowed: string[] = [],
): [string, Builds[string]][] {
  // Branches without a version, such as those of Dependabot, do not belong on the website.
  if (shownVersion(name, "0.0.0", 0) === undefined) return [];
  const history = gitLines(
    "rev-list",
    "--topo-order",
    `refs/remotes/origin/${name}`,
  );
  const kept = state.builds[folder];
  const commit = findNewest(history, [
    ...passedCommits(name),
    ...alsoAllowed,
    // It has passed CI before. While somebody repeats that run, the list does not contain it.
    ...(kept ? [kept.commit] : []),
  ]);
  if (commit === undefined) {
    if (!kept) return [];
    return [[folder, { commit: kept.commit, version: kept.version }]];
  }
  const buildNumber = Number(git("rev-list", "--count", commit));
  const version = shownVersion(name, releaseVersion(commit), buildNumber);
  return version === undefined ? [] : [[folder, { commit, version }]];
}

function passedCommits(branch: string): string[] {
  const query = new URLSearchParams({
    branch,
    event: "push",
    status: "success",
    per_page: "100",
  });
  const commits = gh(
    "api",
    `repos/${GITHUB_REPOSITORY}/actions/workflows/ci.yml/runs?${query}`,
    "--jq",
    ".workflow_runs[].head_sha",
  );
  // The list can be a few seconds behind the run that has started this deploy.
  return branch === CI_BRANCH && CI_COMMIT ? [CI_COMMIT, ...commits] : commits;
}

function listReleases(): Builds {
  const tags = gh(
    "api",
    "--paginate",
    `repos/${GITHUB_REPOSITORY}/releases?per_page=100`,
    "--jq",
    '.[] | select(.draft | not) | select(any(.assets[]; .name == "app.zip")) | .tag_name',
  );
  const entries = tags
    .filter((tag) => tag.startsWith("v"))
    .flatMap((tag) => {
      const version = shownVersion(tag, "0.0.0", 0);
      if (version === undefined) return [];
      const commit = git("rev-list", "-1", `refs/tags/${tag}`).trim();
      return [[`releases/${version}`, { commit, version }] as const];
    });
  return Object.fromEntries(entries);
}

/** A release is never built again, so the website gets exactly the files that were tested. */
function download(folder: string): void {
  const archive = path.join(target, "app.zip");
  const tag = `v${path.basename(folder)}`;
  const pattern = ["--pattern", "app.zip", "--output", archive];
  gh("release", "download", tag, "--repo", GITHUB_REPOSITORY, ...pattern);
  const destination = path.join(target, folder);
  mkdirSync(destination, { recursive: true });
  execFileSync("unzip", ["-q", archive, "-d", destination]);
  rmSync(archive);
}

function gh(...args: string[]): string[] {
  return execFileSync("gh", args, { encoding: "utf8" })
    .split("\n")
    .filter((line) => line !== "");
}
