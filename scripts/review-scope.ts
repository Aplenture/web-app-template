/**
 * Prints which review the commits of this branch need. A branch that builds on another one passes
 * it, so that only its own changes count: npm run review:scope -- origin/1.3.1-login
 */
import { existsSync, readFileSync } from "node:fs";
import { git, gitLines } from "./git.ts";
import {
  findSensitiveFiles,
  parseChanges,
  reviewLevel,
} from "./review-rules.ts";
import { isTemplateOnly } from "./template-rules.ts";

const base = process.argv[2] ?? "origin/main";

if (git("status", "--porcelain") !== "") {
  console.error("Commit all changes first, because only commits are reviewed.");
  process.exit(1);
}

const isReviewed = findReviewedFiles();
const range = `${base}...HEAD`;
const changes = parseChanges(
  git("diff", "--numstat", "-z", "--no-renames", range),
).filter(({ file }) => !isReviewed(file));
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

/**
 * The setup of a project removes files that only the template needs. A template update brings files
 * that were already reviewed in the template. The update has loaded that version of the template, and
 * everything that is the same there needs no second review.
 */
function findReviewedFiles(): (file: string) => boolean {
  if (!existsSync(".template.json")) return () => false;
  const settings: { version: string } = JSON.parse(
    readFileSync(".template.json", "utf8"),
  );
  const tag = `refs/template/v${settings.version}`;
  if (gitLines("for-each-ref", tag).length === 0) return isRemoved;
  const different = new Set(
    git("diff", "--name-only", "-z", "--no-renames", tag, "HEAD").split("\0"),
  );
  // A file of the project that this branch deletes is missing on both sides, too.
  const isFromTemplate = (file: string) =>
    gitLines("log", "-1", "--format=%H", tag, "--", file).length > 0;
  return (file) =>
    isRemoved(file) || (!different.has(file) && isFromTemplate(file));
}

function isRemoved(file: string): boolean {
  return isTemplateOnly(file) && !existsSync(file);
}
