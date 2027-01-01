/** Formats and lints the files of a commit. Git starts it through .githooks/pre-commit. */
import { execFileSync, spawnSync } from "node:child_process";
import { lstatSync, writeFileSync } from "node:fs";
import path from "node:path";
import { format, getFileInfo, resolveConfig } from "prettier";

const staged = changedFiles("--cached").filter((file) =>
  lstatSync(file).isFile(),
);
const unstaged = new Set(changedFiles());
// "git commit <file>" uses a temporary index, so a formatted file would be staged only there.
const isTemporaryIndex = path
  .basename(process.env["GIT_INDEX_FILE"] ?? "")
  .startsWith("next-");

const formatted = await Promise.all(
  staged.map(async (file) => ({ file, text: await findFormattedText(file) })),
);
const unformatted = formatted.filter(({ text }) => text !== undefined);
// Formatting a partly staged file would add its other changes to the commit, so it is only checked.
const refused = unformatted.filter(
  ({ file }) => isTemporaryIndex || unstaged.has(file),
);

if (refused.length > 0) {
  const list = refused.map(({ file }) => file).join("\n  ");
  console.error(`Run "npm run format" and stage these files again:\n  ${list}`);
  process.exit(1);
}
for (const { file, text } of unformatted) {
  if (text !== undefined) writeFileSync(file, text);
  git("add", "--", file);
}

const scripts = staged.filter((file) => file.endsWith(".ts"));
if (scripts.length > 0) {
  const oxlint = path.join("node_modules", "oxlint", "bin", "oxlint");
  const { status } = spawnSync(process.execPath, [oxlint, ...scripts], {
    stdio: "inherit",
  });
  process.exitCode = status ?? 1;
}

/** Returns nothing if the staged content is already formatted or is not a file for Prettier. */
async function findFormattedText(file: string): Promise<string | undefined> {
  const info = await getFileInfo(file, { ignorePath: ".prettierignore" });
  if (info.ignored || info.inferredParser === null) return undefined;
  const content = git("show", `:${file}`);
  const text = await format(content, {
    ...(await resolveConfig(file)),
    filepath: file,
  });
  return text === content ? undefined : text;
}

function changedFiles(...options: string[]): string[] {
  const output = git(
    "diff",
    ...options,
    "--name-only",
    "--diff-filter=ACMR",
    "-z",
  );
  return output.split("\0").filter((file) => file !== "");
}

function git(...args: string[]): string {
  return execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 100_000_000,
  });
}
