/** Turns a fresh copy of the template into a project: npm run setup -- "My App" */
import { execFileSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { format, resolveConfig } from "prettier";
import {
  findNameProblem,
  renameApp,
  renameReadme,
  resetPackage,
  templateOnlyFiles,
} from "./setup-rules.ts";

const name = (process.argv[2] ?? "").trim();
const problem = findProblem();
if (problem !== undefined) {
  console.error(problem);
  process.exit(1);
}

// An update needs to know from which version the project comes, and the reset below removes it.
const { version }: { version: string } = JSON.parse(
  readFileSync("package.json", "utf8"),
);

await change("app.config.ts", renameApp);
await change("README.md", renameReadme);
await change("package.json", resetPackage);
await change("package-lock.json", resetPackage);
// The license covers only the code of the template. The project may get one of its own.
renameSync("LICENSE", "LICENSE-TEMPLATE");
for (const file of templateOnlyFiles) {
  rmSync(file, { recursive: true, force: true });
}
writeFileSync(".template.json", `${JSON.stringify({ version }, null, 2)}\n`);
console.log(`"${name}" is set up from template version ${version}.`);

function findProblem(): string | undefined {
  if (existsSync(".template.json")) return "This project is already set up.";
  if (/[:/]aplenture\/web-app-template(\.git)?\/?$/iu.test(originUrl()))
    return "This is the template itself. Create a repository from it first.";
  if (git("status", "--porcelain") !== "")
    return "Commit or undo all changes first, so that the setup can be undone.";
  return findNameProblem(name);
}

/** A name with quotes, for example, needs another format than the one before. */
async function change(
  file: string,
  edit: (text: string, name: string) => string,
): Promise<void> {
  const text = edit(readFileSync(file, "utf8"), name);
  const options = { ...(await resolveConfig(file)), filepath: file };
  writeFileSync(file, await format(text, options));
}

/** A folder without a remote repository is not the template. */
function originUrl(): string {
  return git("config", "--default", "", "--get", "remote.origin.url").trim();
}

function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8" });
}
