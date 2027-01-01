/**
 * Brings a project to a newer version of the template: npm run update:template -- [1.4.0]
 * It only loads that version and starts its apply-template.ts. So an old project always gets the
 * newest updater, and only this file has to work with every later version.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { git, gitLines } from "./git.ts";

const { values, positionals } = parseArgs({
  options: {
    template: {
      type: "string",
      default: "https://github.com/Aplenture/web-app-template.git",
    },
  },
  allowPositionals: true,
});

// The template and the project use the same tags, so those of the template get a place of their own.
git(
  "fetch",
  "--quiet",
  "--no-tags",
  "--prune",
  values.template,
  "+refs/tags/v*:refs/template/v*",
);
const versions = gitLines(
  "for-each-ref",
  "--sort=-version:refname",
  "--format=%(refname:lstrip=2)",
  "refs/template/",
).map((tag) => tag.slice(1));
const version = positionals[0] ?? versions[0];

if (version === undefined || !versions.includes(version)) {
  console.error(
    `The template has no version ${version ?? "yet"}. Available: ${versions.join(", ")}`,
  );
  process.exitCode = 1;
} else {
  process.exitCode = runUpdaterOf(version);
}

function runUpdaterOf(newVersion: string): number {
  const folder = mkdtempSync(path.join(tmpdir(), "template-"));
  const template = path.join(folder, newVersion);
  const tag = `refs/template/v${newVersion}`;
  git("worktree", "add", "--quiet", "--detach", template, tag);
  try {
    const updater = path.join(template, "scripts", "apply-template.ts");
    const options = { stdio: "inherit" } as const;
    return (
      spawnSync(process.execPath, [updater, newVersion], options).status ?? 1
    );
  } finally {
    git("worktree", "remove", "--force", template);
    rmSync(folder, { recursive: true, force: true });
  }
}
