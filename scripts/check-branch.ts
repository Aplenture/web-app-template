/** Checks the version of the current branch. It needs all branches and the whole history. */
import {
  mergedBranches,
  openBranches,
  pushTime,
  releaseVersion,
  requireWholeHistory,
} from "./branches.ts";
import { git, gitLines } from "./git.ts";
import {
  findEarlierBranch,
  findFormProblem,
  findSameNumber,
  needsVersion,
  nextBranch,
  topicOf,
} from "./version-rules.ts";

requireWholeHistory();
const merged = mergedBranches();
const open = openBranches();
// The name is empty for a pull request from a fork, which never gets a version.
const name = git("branch", "--show-current").trim();
// The package.json of the branch itself could contain a wrong version.
const start = git("merge-base", "HEAD", "refs/remotes/origin/main").trim();
const lastRelease = releaseVersion(start);
const nameProblem =
  name !== "" && needsVersion(name)
    ? (findFormProblem(name) ?? (await findNumberProblem()))
    : undefined;
const problems = [
  ...(nameProblem === undefined ? [] : [`${nameProblem} ${renameHelp()}`]),
  ...findVersionChange(),
];

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
}

async function findNumberProblem(): Promise<string | undefined> {
  const rivals = findSameNumber(name, [...merged, ...open]);
  if (rivals.length === 0) return undefined;
  const mergedRival = rivals.find((rival) => merged.includes(rival));
  const earlier = merged.includes(name)
    ? undefined
    : (mergedRival ?? (await findEarlierOpenBranch(rivals)));
  return earlier && `The branch ${earlier} already has this number.`;
}

/** Without a known time, this branch counts as the later one, so that never both pass. */
async function findEarlierOpenBranch(rivals: string[]) {
  const own = { name, since: (await pushTime(name)) ?? Infinity };
  const others = rivals.map(async (rival) => ({
    name: rival,
    since: (await pushTime(rival)) ?? 0,
  }));
  return findEarlierBranch(own, await Promise.all(others));
}

function renameHelp(): string {
  const used = [...merged, ...open];
  const free = nextBranch(topicOf(name), lastRelease, used);
  // The name could contain characters that start a command in a shell.
  const old = `'${name.replaceAll("'", String.raw`'\''`)}'`;
  return (
    "Rename it:\n" +
    `  git branch -m ${old} ${free} && git push -u origin ${free}\n` +
    "Then delete the old branch on GitHub."
  );
}

function findVersionChange(): string[] {
  const after = releaseVersion("HEAD");
  // A new project starts at 0.0.0 instead of the version of the template.
  const isNewProject =
    after === "0.0.0" && gitLines("tag", "-l", "v*").length === 0;
  return after === lastRelease || isNewProject
    ? []
    : [
        `package.json: the version must stay ${lastRelease}, because only a release changes it`,
      ];
}
