import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { findDeadReferences } from "./doc-rules.ts";
import {
  findForeignLetters,
  findProductionDependencies,
  findWorkflowProblems,
} from "./repository-rules.ts";
import { isTemplateDoc } from "./template-rules.ts";

const listFiles = [
  "ls-files",
  "-z",
  "--cached",
  "--others",
  "--exclude-standard",
];
const listed = execFileSync("git", listFiles, { encoding: "utf8" })
  .split("\0")
  .filter((file) => file !== "");
const files = listed.filter((file) =>
  statSync(file, { throwIfNoEntry: false })?.isFile(),
);

const packageJson: Record<string, unknown> = JSON.parse(
  readFileSync("package.json", "utf8"),
);
const repository = {
  files,
  // A project with its own server can have a second package.json.
  scripts: files
    .filter((file) => path.basename(file) === "package.json")
    .flatMap((file) =>
      Object.keys(JSON.parse(readFileSync(file, "utf8")).scripts ?? {}),
    ),
  read: (file: string) => readFileSync(file, "utf8"),
  // Git recognizes a folder that does not exist only by the slash at the end.
  isIgnored: (file: string) =>
    spawnSync("git", ["check-ignore", "--", file, `${file}/`]).status === 0,
};
// The template has checked its own docs. A project may have deleted files that they name.
const isProject = existsSync(".template.json");
const problems = findProductionDependencies(packageJson);

for (const file of listed) {
  const isLink =
    lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() === true;
  if (isLink && file.startsWith(".github/")) {
    problems.push(`${file}: a link could hide an unchecked action`);
  }
}

for (const file of files) {
  const content = readFileSync(file);
  // Binary files such as images contain a zero byte and have no readable text.
  const text = content.includes(0) ? "" : content.toString("utf8");
  problems.push(...findForeignLetters(file, text));
  if (file.endsWith(".md") && !(isProject && isTemplateDoc(file)))
    problems.push(...findDeadReferences(file, repository));
  if (/^\.github\/.*\.ya?ml$/u.test(file))
    problems.push(...findWorkflowProblems(file, text));
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
}
