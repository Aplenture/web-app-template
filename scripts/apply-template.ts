/**
 * Applies the difference between two versions of the template to the project in the current folder.
 * Only update-template.ts starts it, always from the new version: node <new version>/scripts/apply-template.ts 1.4.0
 * It has loaded all versions as refs/template/v1.4.0 before. No packages are installed here.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { git, gitLines } from "./git.ts";
import {
  findNewSteps,
  isNewer,
  mergePackage,
  projectPath,
} from "./template-rules.ts";

const version = process.argv[2] ?? "";
const next = templateTag(version);
const problem = findProblem();
if (problem === undefined) {
  update();
} else {
  console.error(problem);
  process.exitCode = 1;
}

function findProblem(): string | undefined {
  if (git("status", "--porcelain") !== "")
    return "Commit or undo all changes first.";
  git(
    "fetch",
    "--quiet",
    "origin",
    "+refs/heads/main:refs/remotes/origin/main",
  );
  const settings = gitLines(
    "ls-tree",
    "--name-only",
    "refs/remotes/origin/main",
    ".template.json",
  );
  if (settings.length === 0)
    return "The branch main has no .template.json. Merge the setup by /new-project first.";
  const current = currentVersion("refs/remotes/origin/main");
  return isNewer(version, current)
    ? undefined
    : `The project already has the template version ${current}.`;
}

function update(): void {
  const branchScript = path.join(import.meta.dirname, "branch.ts");
  execFileSync(process.execPath, [branchScript, `template ${version}`], {
    stdio: "inherit",
  });
  const old = currentVersion("HEAD");
  const base = findBase(templateTag(old));
  const conflicts = applyDifference(base);

  writeFileSync("package-lock.json", git("show", `${next}:package-lock.json`));
  writeFileSync(".template.json", `${JSON.stringify({ version }, null, 2)}\n`);
  git("add", "--", "package-lock.json", ".template.json");

  const steps = findNewSteps(
    git("show", `${base}:TEMPLATE_CHANGES.md`),
    git("show", `${next}:TEMPLATE_CHANGES.md`),
  );
  console.log(
    `Applied the changes from template ${old} to ${version}. Base: ${base}`,
  );
  report("Conflicts", conflicts);
  report("Steps by hand, oldest first", steps);
}

function report(title: string, lines: string[]): void {
  console.log(`\n${title}:\n${lines.length > 0 ? lines.join("\n") : "none"}`);
}

/**
 * GitHub copies the newest commit of the template into a new project, and that is often newer than
 * the last version. Without this, changes the project already has would come a second time. The
 * first commit of the project has the same content as the commit it was copied from.
 */
function findBase(lastVersion: string): string {
  const firstContents = gitLines("log", "--max-parents=0", "--format=%T");
  const copied = gitLines("log", "--format=%H %T", next)
    .map((line) => line.split(" "))
    .find(([, content = ""]) => firstContents.includes(content))?.[0];
  const hasLastVersion = isSuccess(
    "rev-parse",
    "--quiet",
    "--verify",
    lastVersion,
  );
  if (copied === undefined) {
    if (hasLastVersion) return lastVersion;
    throw new Error("The template version of this project was never released.");
  }
  const isCopyNewer =
    !hasLastVersion ||
    isSuccess("merge-base", "--is-ancestor", lastVersion, copied);
  return isCopyNewer ? copied : lastVersion;
}

/** Returns the files with conflicts. Everything else is staged, but not committed. */
function applyDifference(base: string): string[] {
  const packages = mergePackage(
    git("show", `${base}:package.json`),
    git("show", "HEAD:package.json"),
    git("show", `${next}:package.json`),
  );
  const before = commitForProject(base, packages.before);
  const after = commitForProject(next, packages.after, before);
  const { status, stderr } = spawnSync(
    "git",
    [
      "cherry-pick",
      "--no-commit",
      // Git would otherwise look for moved files and could change a similar one of the project. The
      // default strategy ignores this option in older versions of Git, such as 2.43.
      "--strategy=recursive",
      "--strategy-option=no-renames",
      after,
    ],
    { encoding: "utf8" },
  );
  const conflicts = gitLines("diff", "--name-only", "--diff-filter=U");
  if (status !== 0 && conflicts.length === 0) throw new Error(stderr);
  const moved = findMovedFiles(before, after);
  return conflicts.map((file) => {
    const target = moved.get(file);
    return target ? `${file} (the template has moved it to ${target})` : file;
  });
}

/** Git does not carry a change of the project over to the new place, so the output has to name it. */
function findMovedFiles(before: string, after: string): Map<string, string> {
  const options = ["--find-renames", "--diff-filter=R", "--name-status"];
  return new Map(
    gitLines("diff", ...options, before, after).map((line) => {
      const [, from = "", to = ""] = line.split("\t");
      return [from, to];
    }),
  );
}

/** Commits a version of the template the way a project would contain it. No branch gets this commit. */
function commitForProject(
  source: string,
  packageJson: string,
  parent?: string,
): string {
  const folder = mkdtempSync(path.join(tmpdir(), "template-index-"));
  const env = { ...process.env, GIT_INDEX_FILE: path.join(folder, "index") };
  const run = (args: string[], input = "") =>
    execFileSync("git", args, { encoding: "utf8", env, input });
  try {
    const packageBlob = run(["hash-object", "-w", "--stdin"], packageJson);
    const files = git("ls-tree", "-r", "-z", source)
      .split("\0")
      .filter((entry) => entry !== "")
      .flatMap((entry) => {
        const [mode = "", file = ""] = entry.split("\t");
        const target = projectPath(file);
        return target === undefined ? [] : [`${mode}\t${target}\0`];
      });
    files.push(`100644 ${packageBlob.trim()}\tpackage.json\0`);
    run(["update-index", "-z", "--index-info"], files.join(""));
    return run([
      "-c",
      "user.name=Template",
      "-c",
      "user.email=template@localhost",
      "commit-tree",
      "--no-gpg-sign",
      ...(parent === undefined ? [] : ["-p", parent]),
      "-m",
      `Template ${version}`,
      run(["write-tree"]).trim(),
    ]).trim();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function templateTag(name: string): string {
  return `refs/template/v${name}`;
}

function currentVersion(commit: string): string {
  const settings: { version: string } = JSON.parse(
    git("show", `${commit}:.template.json`),
  );
  return settings.version;
}

function isSuccess(...args: string[]): boolean {
  return spawnSync("git", args).status === 0;
}
