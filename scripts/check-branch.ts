/** Checks the version of the current branch. It needs all branches and the whole history. */
import {
  branchUses,
  firstCommitTime,
  releaseVersion,
  requireWholeHistory,
} from "./branches.ts";
import { git, gitLines } from "./git.ts";
import {
  findNameProblem,
  needsVersion,
  nextBranch,
  topicOf,
} from "./version-rules.ts";

requireWholeHistory();
const problems: string[] = [];

// Empty for a pull request from a fork, which never gets a version.
const name = git("branch", "--show-current").trim();
if (name !== "" && needsVersion(name)) {
  const uses = branchUses();
  const problem = findNameProblem(
    { name, since: firstCommitTime("HEAD") },
    uses,
  );
  if (problem !== undefined) {
    const usedNames = uses.map((use) => use.name);
    const free = nextBranch(topicOf(name), releaseVersion(), usedNames);
    problems.push(
      `${problem} Rename it:\n` +
        `  git branch -m ${free} && git push -u origin ${free}\n` +
        "Then delete the old branch on GitHub.",
    );
  }
}

const start = git("merge-base", "HEAD", "refs/remotes/origin/main").trim();
const before = releaseVersion(start);
const after = releaseVersion("HEAD");
// A new project starts at 0.0.0 instead of the version of the template.
const isNewProject =
  after === "0.0.0" && gitLines("tag", "-l", "v*").length === 0;
if (after !== before && !isNewProject) {
  problems.push(
    `package.json: the version must stay ${before}, because only a release changes it`,
  );
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
}
