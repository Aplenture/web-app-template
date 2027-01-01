/**
 * Creates a project from the last version of the template, updates it to the current commit and runs
 * its checks. Only the template repository has this test. It works in a temporary folder.
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { git, gitLines } from "./git.ts";
import { findNewSteps } from "./template-rules.ts";

/** Higher than every real version. */
const newVersion = "99999.0.0";

const folder = mkdtempSync(path.join(tmpdir(), "template-test-"));
const template = path.join(folder, "template.git");
const project = path.join(folder, "project");
const start = findStart();
try {
  console.log(`Creating a project from ${start}`);
  createProject();
  console.log("Updating it to the current commit");
  updateProject();
  checkProject();
} finally {
  rmSync(folder, { recursive: true, force: true });
}

/** The last release, or the commit from which this branch started as long as there is none. */
function findStart(): string {
  const [lastRelease] = gitLines(
    "tag",
    "--list",
    "v*",
    "--merged",
    "HEAD",
    "--sort=-version:refname",
  );
  // On main itself, this is the state before the last merge.
  return (
    lastRelease ??
    git("merge-base", "HEAD^1", "refs/remotes/origin/main").trim()
  );
}

/** GitHub copies the files into a new repository with a single commit. */
function createProject(): void {
  git("clone", "--quiet", "--bare", ".", template);
  git(
    "--git-dir",
    template,
    "tag",
    `v${newVersion}`,
    git("rev-parse", "HEAD").trim(),
  );
  const origin = path.join(folder, "origin.git");
  git("init", "--quiet", "--bare", "-b", "main", origin);
  git("init", "--quiet", "-b", "main", project);
  run("git", "config", "user.name", "Test");
  run("git", "config", "user.email", "test@example.com");
  run("git", "remote", "add", "origin", origin);
  run(
    "git",
    "fetch",
    "--quiet",
    "--no-tags",
    template,
    git("rev-parse", `${start}^{commit}`).trim(),
  );
  run("git", "read-tree", "-u", "--reset", "FETCH_HEAD");
  run("git", "commit", "--quiet", "-m", "Initial commit");

  run("npm", "ci", "--ignore-scripts");
  run("npm", "run", "setup", "--", "Test project");
  changeProject();
  run("git", "add", "--all");
  run("git", "commit", "--quiet", "-m", "Set up the project");
  run("git", "push", "--quiet", "origin", "main");
}

/** Typical changes of a project that no update may lose. */
function changeProject(): void {
  const file = path.join(project, "package.json");
  const content = JSON.parse(readFileSync(file, "utf8"));
  content.scripts.levels = "node scripts/levels.ts";
  writeFileSync(file, `${JSON.stringify(content, null, 2)}\n`);
  writeFileSync(
    path.join(project, "scripts/levels.ts"),
    'console.log("Levels");\n',
  );
  writeFileSync(path.join(project, "CLAUDE.md"), "# Test project\n");
}

function updateProject(): void {
  const updater = "scripts/update-template.ts";
  // A project that started before the first updater existed uses the one of this commit.
  const ownUpdater = path.join(project, updater);
  const file = existsSync(ownUpdater) ? ownUpdater : path.resolve(updater);
  run(process.execPath, file, "--template", template);
  const conflicts = git(
    "-C",
    project,
    "diff",
    "--name-only",
    "--diff-filter=U",
  );
  if (conflicts !== "") throw new Error(`Conflicts in:\n${conflicts}`);
  run("npm", "install", "--ignore-scripts");
  run("git", "add", "--all");
  run("git", "commit", "--quiet", "-m", "Update the template");

  const own = ["src/app", "src/texts/app", "app.config.ts", "CLAUDE.md"];
  own.push("README.md", "scripts/levels.ts");
  const lost = git("-C", project, "diff", "--name-only", "HEAD^", "--", ...own);
  if (lost !== "")
    throw new Error(`The update changed files of the project:\n${lost}`);
  const { scripts } = JSON.parse(
    readFileSync(path.join(project, "package.json"), "utf8"),
  );
  if (scripts.levels === undefined)
    throw new Error("The update removed a script of the project.");
}

/** The checks may fail only if TEMPLATE_CHANGES.md tells the projects what to do. */
function checkProject(): void {
  run("npm", "run", "check:branch");
  const { status } = spawnSync("npm", ["run", "check"], {
    cwd: project,
    stdio: "inherit",
  });
  if (status === 0) return;
  const steps = findNewSteps(
    git("show", `${start}:TEMPLATE_CHANGES.md`),
    readFileSync("TEMPLATE_CHANGES.md", "utf8"),
  );
  if (steps.length === 0)
    throw new Error(
      "The checks of an updated project fail. Keep the change compatible, or describe the steps in TEMPLATE_CHANGES.md.",
    );
  console.log(
    `::warning::The checks of an updated project fail. Make sure that these steps fix it: ${steps.join(" ").replaceAll(/\s+/gu, " ")}`,
  );
}

function run(command: string, ...args: string[]): void {
  execFileSync(command, args, { cwd: project, stdio: "inherit" });
}
