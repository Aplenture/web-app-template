/** Reads from Git which versions are in use. GitHub is the remote "origin". */
import { git, gitLines } from "./git.ts";
import { findMergedBranches } from "./version-rules.ts";

const main = "refs/remotes/origin/main";
const remoteBranches = "refs/remotes/origin/";

/** The version in package.json, which is the one of the last release that the commit contains. */
export function releaseVersion(commit: string): string {
  const { version }: { version: string } = JSON.parse(
    git("show", `${commit}:package.json`),
  );
  return version;
}

/** The names of all branches merged into main. */
export function mergedBranches(): string[] {
  return findMergedBranches(gitLines("log", "--merges", "--format=%s", main));
}

/** The names of all branches on GitHub. */
export function openBranches(): string[] {
  return gitLines("for-each-ref", "--format=%(refname)", remoteBranches).map(
    (ref) => ref.slice(remoteBranches.length),
  );
}

/** The time when a branch came to GitHub. Commits do not show it, because they can be older. */
export async function pushTime(name: string): Promise<number> {
  if (!openBranches().includes(name)) return Infinity;
  const { GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_TOKEN } = process.env;
  if (GITHUB_TOKEN === undefined) {
    throw new Error(
      `Another branch has the number of ${name}. The check on GitHub shows which one came later.`,
    );
  }
  const query = new URLSearchParams({
    activity_type: "branch_creation",
    ref: `refs/heads/${name}`,
    per_page: "1",
  });
  const response = await fetch(
    `${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/activity?${query}`,
    { headers: { Authorization: `Bearer ${GITHUB_TOKEN}` } },
  );
  if (!response.ok)
    throw new Error(`GitHub answers with the status ${response.status}.`);
  const activities: { timestamp: string }[] = JSON.parse(await response.text());
  // A branch that GitHub does not list yet has just been pushed.
  return activities[0] ? Date.parse(activities[0].timestamp) : Infinity;
}

/** Without the whole history, the build number and the merged branches would be wrong. */
export function requireWholeHistory(): void {
  if (git("rev-parse", "--is-shallow-repository").trim() === "true") {
    throw new Error(
      "The history is incomplete. Run: git fetch --unshallow origin",
    );
  }
}
