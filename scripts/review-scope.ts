/**
 * Prints which review the commits of this branch need. A branch that builds on another one passes
 * it, so that only its own changes count: npm run review:scope -- origin/1.3.1-login
 */
import { execFileSync } from "node:child_process";
import {
  findSensitiveFiles,
  parseChanges,
  reviewLevel,
} from "./review-rules.ts";

const base = process.argv[2] ?? "origin/main";

if (git("status", "--porcelain") !== "") {
  console.error("Commit all changes first, because only commits are reviewed.");
  process.exit(1);
}

const range = `${base}...HEAD`;
const changes = parseChanges(
  git("diff", "--numstat", "-z", "--no-renames", range),
);
const level = reviewLevel(changes);
const sensitive = findSensitiveFiles(changes);

if (sensitive.length > 0) {
  console.log(`Sensitive files:\n  ${sensitive.join("\n  ")}`);
}
console.log(
  level === "none"
    ? "No review needed"
    : `Review needed: /code-review ${level} ${range}`,
);

function git(...args: string[]): string {
  return execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 100_000_000,
  });
}
