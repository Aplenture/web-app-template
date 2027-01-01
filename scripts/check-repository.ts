import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import {
  findForeignLetters,
  findProductionDependencies,
  findWorkflowProblems,
} from "./repository-rules.ts";

const listFiles = [
  "ls-files",
  "-z",
  "--cached",
  "--others",
  "--exclude-standard",
];
const files = execFileSync("git", listFiles, { encoding: "utf8" })
  .split("\0")
  .filter(
    (file) =>
      file !== "" && statSync(file, { throwIfNoEntry: false })?.isFile(),
  );

const packageJson: Record<string, unknown> = JSON.parse(
  readFileSync("package.json", "utf8"),
);
const problems = findProductionDependencies(packageJson);

for (const file of files) {
  const content = readFileSync(file);
  // Binary files such as images contain a zero byte and have no readable text.
  const text = content.includes(0) ? "" : content.toString("utf8");
  problems.push(...findForeignLetters(file, text));
  if (/^\.github\/.*\.ya?ml$/u.test(file))
    problems.push(...findWorkflowProblems(file, text));
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
}
