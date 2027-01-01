/** The rules for versions and branch names, such as "1.3.1-login" after release 1.3.0. */

interface BranchVersion {
  /** Major and minor version of the release that the branch is based on, for example "1.3". */
  line: string;
  number: number;
  topic: string;
}

/** A branch that uses a number. Times are in seconds, and 0 stands for a merged branch. */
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

/** Returns what is wrong with the name of a branch. Of two equal numbers, the later one is wrong. */
export function findNameProblem(
  branch: BranchUse,
  others: readonly BranchUse[],
): string | undefined {
  const version = parseBranch(branch.name);
  if (!version)
    return "The name of the branch must look like 1.3.1-login, in lower case.";
  // A branch that is already merged and continues keeps its number.
  const since = Math.min(
    branch.since,
    ...others
      .filter(({ name }) => name === branch.name)
      .map((own) => own.since),
  );
  const earlier = others.find((other) => {
    const used = parseBranch(other.name);
    return (
      used?.line === version.line &&
      used.number === version.number &&
      other.name !== branch.name &&
      (other.since < since ||
        (other.since === since && other.name < branch.name))
    );
  });
  return (
    earlier &&
    `The number ${version.line}.${version.number} already belongs to the branch ${earlier.name}.`
  );
}

function toSlug(text: string): string {
  return text
    .normalize("NFKD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z\d]+/gu, "-")
    .replaceAll(/^-|-$/gu, "");
}
