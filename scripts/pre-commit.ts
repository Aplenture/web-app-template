/** Formats and lints the files of a commit. Git starts it through .githooks/pre-commit. */
import { execFileSync, spawnSync } from "node:child_process";

const staged = changedFiles("--cached");
const unstaged = new Set(changedFiles());
// Formatting a partly staged file would add its other changes to the commit, so it is only checked.
const complete = staged.filter((file) => !unstaged.has(file));
const partial = staged.filter((file) => unstaged.has(file));

const passed =
  run("prettier", ["--write", "--log-level", "warn"], complete) &&
  run("git", ["add"], complete) &&
  run("prettier", ["--check", "--log-level", "warn"], partial) &&
  run(
    "oxlint",
    ["--quiet"],
    staged.filter((file) => file.endsWith(".ts")),
  );
if (!passed) process.exitCode = 1;

function changedFiles(...options: string[]): string[] {
  const args = ["diff", ...options, "--name-only", "--diff-filter=ACMR", "-z"];
  return execFileSync("git", args, { encoding: "utf8" })
    .split("\0")
    .filter((file) => file !== "");
}

function run(command: string, options: string[], files: string[]): boolean {
  if (files.length === 0) return true;
  const ignoreUnknown = command === "prettier" ? ["--ignore-unknown"] : [];
  const args = [...options, ...ignoreUnknown, "--", ...files];
  return spawnSync(command, args, { stdio: "inherit" }).status === 0;
}
