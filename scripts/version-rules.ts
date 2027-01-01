/** The rules for versions and branch names, such as "1.3.1-login" after release 1.3.0. */

interface BranchVersion {
  /** Major and minor version of the release that the branch is based on, for example "1.3". */
  line: string;
  number: number;
  topic: string;
}

/** A branch with the time when it came to GitHub. A merged branch has the time 0. */
export interface BranchUse {
  name: string;
  since: number;
}

const number = String.raw`(?:0|[1-9]\d*)`;
const branchName = String.raw`(${number}\.${number})\.([1-9]\d*)-([a-z\d]+(?:-[a-z\d]+)*)`;
const wholeBranchName = new RegExp(`^${branchName}$`, "u");
const releaseTag = new RegExp(
  String.raw`^v(${number}(?:\.${number}){2})$`,
  "u",
);
/** In "Merge pull request #1 from owner/1.3.1-login" and "Merge branch '1.3.1-login'". */
const mergedBranchName = new RegExp(
  String.raw`(?<=[\s/'])${branchName}(?=['\s]|$)`,
  "gu",
);

function parseBranch(name: string): BranchVersion | undefined {
  const [, line, digits, topic] = wholeBranchName.exec(name) ?? [];
  if (line === undefined || digits === undefined || topic === undefined)
    return undefined;
  return { line, number: Number(digits), topic };
}

/** These branches belong to GitHub or to the deploy and have no version of their own. */
export function needsVersion(branch: string): boolean {
  return (
    branch !== "main" &&
    branch !== "deploy-state" &&
    !branch.startsWith("dependabot/")
  );
}

/** Returns the version that a build shows, or nothing if the branch or tag has none. */
export function shownVersion(
  ref: string,
  lastRelease: string,
  buildNumber: number,
): string | undefined {
  const release = releaseTag.exec(ref)?.[1];
  if (release !== undefined) return release;
  if (ref === "main") return `${lastRelease}+${buildNumber}`;
  const branch = parseBranch(ref);
  return branch && `${branch.line}.${branch.number}+${buildNumber}`;
}

export function findMergedBranches(subjects: readonly string[]): string[] {
  return subjects
    .filter((subject) => subject.startsWith("Merge "))
    .flatMap((subject) =>
      [...subject.matchAll(mergedBranchName)].map(([name]) => name),
    );
}

/** Names the next branch after all that were used since the last release. */
export function nextBranch(
  topic: string,
  lastRelease: string,
  usedNames: readonly string[],
): string {
  const slug = toSlug(topic);
  if (slug === "")
    throw new Error("The topic of a branch needs letters or digits.");
  const line = lastRelease.split(".").slice(0, 2).join(".");
  const numbers = usedNames
    .map(parseBranch)
    .filter((branch) => branch?.line === line)
    .map((branch) => branch?.number ?? 0);
  return `${line}.${Math.max(0, ...numbers) + 1}-${slug}`;
}

/** The topic of any branch name, without a version or a folder such as "claude/". */
export function topicOf(name: string): string {
  const withoutFolder = name.slice(name.lastIndexOf("/") + 1);
  const topic = toSlug(withoutFolder.replace(/^v?\d+(\.\d+)+/u, ""));
  return topic === "" ? "branch" : topic;
}

/** Returns what is wrong with the form of the name of a branch. */
export function findFormProblem(name: string): string | undefined {
  return parseBranch(name)
    ? undefined
    : "The name of the branch must look like 1.3.1-login, in lower case.";
}

export function findSameNumber(
  name: string,
  others: readonly string[],
): string[] {
  return others.filter(
    (other) =>
      other !== name &&
      parseBranch(other) !== undefined &&
      numberOf(other) === numberOf(name),
  );
}

/** Of several branches with the same number, only the first one may keep it. */
export function findEarlierBranch(
  branch: BranchUse,
  others: readonly BranchUse[],
): string | undefined {
  return others.find(
    (other) =>
      other.since < branch.since ||
      (other.since === branch.since && other.name < branch.name),
  )?.name;
}

/** For example "1.3.1" of "1.3.1-login". */
function numberOf(branch: string): string {
  return branch.slice(0, branch.indexOf("-"));
}

function toSlug(text: string): string {
  return text
    .normalize("NFKD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z\d]+/gu, "-")
    .replaceAll(/^-|-$/gu, "");
}
