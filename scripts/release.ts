/**
 * Writes the version of the next release into the files: node scripts/release.ts 1.4.0
 * With --publish, it also commits them and pushes the commit and its tag to GitHub. Only the
 * workflow release.yml does that. It installs no packages before, so this script needs none.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { releaseVersion } from "./branches.ts";
import { git } from "./git.ts";
import { findReleaseProblem, setVersion } from "./version-rules.ts";

const files = ["package.json", "package-lock.json"];
/** GitHub shows commits with this address as made by its own bot. */
const author = [
  "-c",
  "user.name=github-actions[bot]",
  "-c",
  "user.email=41898282+github-actions[bot]@users.noreply.github.com",
];

const { values, positionals } = parseArgs({
  options: { publish: { type: "boolean", default: false } },
  allowPositionals: true,
});
const version = positionals.join(" ");
const problem =
  findReleaseProblem(version, releaseVersion("HEAD")) ?? release();
if (problem !== undefined) {
  console.error(problem);
  process.exitCode = 1;
}

function release(): string | undefined {
  for (const file of files) {
    writeFileSync(file, setVersion(readFileSync(file, "utf8"), version));
  }
  return values.publish ? publish(`refs/tags/v${version}`) : undefined;
}

/** Returns what went wrong. Running it again after a later step has failed does no harm. */
function publish(tag: string): string | undefined {
  git(...author, "commit", "--quiet", "-m", `Release ${version}`, ...files);
  if (git("ls-remote", "origin", tag) !== "") {
    git("fetch", "--quiet", "--depth=2", "origin", tag);
    return contentAndParent("FETCH_HEAD") === contentAndParent("HEAD")
      ? undefined
      : `The tag v${version} already belongs to another commit.`;
  }
  try {
    // Either both arrive or none, and only if main has not changed since the checks.
    const targets = [`HEAD:refs/heads/main`, `HEAD:${tag}`];
    git("push", "--quiet", "--atomic", "origin", ...targets);
    return undefined;
  } catch {
    return "GitHub refused the release. If main has new commits, start the release again.";
  }
}

/** Two attempts at the same release differ only in the time of their commits. */
function contentAndParent(commit: string): string {
  return git("log", "-1", "--format=%T %P", commit);
}
