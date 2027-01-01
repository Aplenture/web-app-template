/** Reads from Git which versions are in use. GitHub is the remote "origin". */
import { git, gitLines } from "./git.ts";
import { type BranchUse, findMergedBranches } from "./version-rules.ts";

const main = "refs/remotes/origin/main";
const remoteBranches = "refs/remotes/origin/";

/** The version in package.json, which is always the one of the last release. */
export function releaseVersion(commit = main): string {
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

/** Every branch that uses a number, with the time of its first own commit. */
export function branchUses(): BranchUse[] {
  return [
    ...mergedBranches().map((name) => ({ name, since: 0 })),
    ...openBranches().map((name) => ({
      name,
      since: firstCommitTime(remoteBranches + name),
    })),
  ];
}

/** The author date, because amending and rebasing keep it. */
export function firstCommitTime(commit: string): number {
  const times = gitLines("log", "--format=%at", commit, `^${main}`, "--");
  return Math.min(...times.map(Number));
}

/** Without the whole history, the build number and the merged branches would be wrong. */
export function requireWholeHistory(): void {
  if (git("rev-parse", "--is-shallow-repository").trim() === "true") {
    throw new Error(
      "The history is incomplete. Run: git fetch --unshallow origin",
    );
  }
}
