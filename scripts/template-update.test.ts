/** Updates a small project in a real repository. The template has the same version tags as the project. */
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
  vi,
} from "vitest";

// Every test starts Git many times, which is slow on Windows.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const lines = "one\ntwo\nthree\nfour\nfive\nsix\nseven\n";
const branch = "0.1.1-template-1-4-0";
let prepared = "";
let folder = "";

/** Version 1.3.0, a commit without a version from which the project is created, and version 1.4.0. */
beforeAll(() => {
  prepared = mkdtempSync(path.join(tmpdir(), "template-update-"));
  folder = prepared;
  git("template", "init", "--quiet", "-b", "main", ".");
  cpSync(import.meta.dirname, path.join(folder, "template/scripts"), {
    recursive: true,
  });
  write("template", {
    "package.json": packageFile("template", "1.3.0", { prettier: "1.0.0" }),
    "package-lock.json": "lock 1.3.0",
    "TEMPLATE_CHANGES.md": "<!-- -->\n",
    "CLAUDE.md": "Template\n",
    LICENSE: "MIT 2026\n",
    "docs/setup.md": "See `src/app/old.ts`.\n",
    "src/core/code.ts": lines,
    "src/core/removed.ts": "removed\n",
    "src/app/main.ts": "sample\n",
    ".github/dependabot.yml": "monthly\n",
  });
  commit("template", "Version 1.3.0");
  git("template", "tag", "v1.3.0");
  write("template", {
    "src/core/code.ts": lines.replace("one", "one, later"),
    "TEMPLATE_CHANGES.md": "<!-- -->\n\n- Already done\n",
  });
  commit("template", "Later");
  createProject();

  write("template", {
    "package.json": packageFile("template", "1.4.0", { prettier: "2.0.0" }),
    "package-lock.json": "lock 1.4.0",
    "TEMPLATE_CHANGES.md": "<!-- -->\n\n- Do it\n- Already done\n",
    "CLAUDE.md": "New template\n",
    LICENSE: "MIT 2027\n",
    "src/core/code.ts": lines.replace("one", "one, last"),
    "src/core/new.ts": "new\n",
    "src/app/main.ts": "new sample\n",
    ".github/dependabot.yml": "weekly\n",
  });
  rmSync(path.join(folder, "template/src/core/removed.ts"));
  commit("template", "Version 1.4.0");
  git("template", "tag", "v1.4.0");
});

afterAll(() => rmSync(prepared, { recursive: true }));

// Copying the repositories is much faster than creating them for every test.
beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "template-update-"));
  cpSync(prepared, folder, { recursive: true });
});

afterEach(() => rmSync(folder, { recursive: true }));

test("applies only the changes of the template and keeps the project", () => {
  write("project", { "src/core/code.ts": read("src/core/code.ts") + "own\n" });
  commit("project", "Change a file of the template");
  git("project", "push", "--quiet", "origin", "main");
  const { ok, output } = update();

  expect(ok).toBe(true);
  expect(output).toContain("Conflicts:\nnone");
  expect(output).toMatch(/oldest first:\n- Do it\n$/u);
  expect(git("project", "branch", "--show-current")).toBe(`${branch}\n`);
  expect(read("src/core/code.ts")).toBe(
    `${lines.replace("one", "one, last")}own\n`,
  );
  expect(read("src/core/new.ts")).toBe("new\n");
  expect(exists("src/core/removed.ts")).toBe(false);
  expect(read("LICENSE-TEMPLATE")).toBe("MIT 2027\n");
  expect(read("LICENSE")).toBe("Own license\n");
  expect(read("CLAUDE.md")).toBe("Project\n");
  expect(read("src/app/main.ts")).toBe("game\n");
  expect(exists(".github/dependabot.yml")).toBe(false);
  expect(read("package-lock.json")).toBe("lock 1.4.0");
  expect(JSON.parse(read(".template.json"))).toEqual({ version: "1.4.0" });
  expect(read("package.json")).toBe(
    packageFile("game", "0.1.0", { pngjs: "1.0.0", prettier: "2.0.0" }),
  );
  // Nothing of the update stays behind, and the tags of the project are still its own.
  expect(git("project", "worktree", "list").trim().split("\n")).toHaveLength(1);
  expect(git("project", "tag")).toBe("v1.3.0\n");
});

test("names the files that both sides have changed", () => {
  write("project", {
    "src/core/code.ts": lines.replace("one", "own"),
    "src/core/removed.ts": "own\n",
  });
  commit("project", "Change files of the template");
  git("project", "push", "--quiet", "origin", "main");
  const { ok, output } = update("1.4.0");

  expect(ok).toBe(true);
  expect(output).toContain(
    "Conflicts:\nsrc/core/code.ts\nsrc/core/removed.ts\n",
  );
  expect(read("src/core/code.ts")).toContain("<<<<<<<");
});

test("never follows a file that the project has moved", () => {
  git("project", "mv", "src/core/code.ts", "src/app/code.ts");
  commit("project", "Move a file of the template");
  git("project", "push", "--quiet", "origin", "main");
  const moved = read("src/app/code.ts");

  expect(update().output).toContain("Conflicts:\nsrc/core/code.ts\n");
  expect(read("src/app/code.ts")).toBe(moved);
});

test("names the new place of a file that the template has moved", () => {
  git("template", "mv", "src/core/code.ts", "src/core/moved.ts");
  commit("template", "Version 1.5.0");
  git("template", "tag", "v1.5.0");
  write("project", { "src/core/code.ts": `${read("src/core/code.ts")}own\n` });
  commit("project", "Change a file of the template");
  git("project", "push", "--quiet", "origin", "main");

  expect(update().output).toContain(
    "Conflicts:\nsrc/core/code.ts (the template has moved it to src/core/moved.ts)\n",
  );
});

test("starts from the last version if the first commit is unknown", () => {
  write("project", { ".template.json": '{ "version": "1.3.0" }' });
  git("project", "switch", "--quiet", "--orphan", "other");
  git("project", "checkout", "main", "--", ".");
  commit("project", "Other history");
  git("project", "push", "--quiet", "--force", "origin", "other:main");
  const { output } = update();

  expect(output).toContain("- Already done\n- Do it\n");
  expect(output).toContain("src/core/code.ts");
});

test("refuses unknown and old versions and unfinished work", () => {
  expect(update("1.5.0").output).toContain("Available: 1.4.0, 1.3.0");
  expect(update("1.3.0").output).toContain("already has the template version");
  write("project", { "src/app/main.ts": "unfinished\n" });
  const { ok, output } = update();

  expect(ok).toBe(false);
  expect(output).toContain("Commit or undo");
  expect(git("project", "branch", "--show-current")).toBe("main\n");
});

test("needs no second review for what comes from the template", () => {
  update();
  commit("project", "Update the template");
  expect(run("review-scope").output).toContain("No review needed");

  write("project", { "scripts/check.ts": "own\n" });
  commit("project", "Change a script");
  expect(run("review-scope").output).toContain(
    "Sensitive files:\n  scripts/check.ts\n",
  );
});

test("needs no review for the files that the setup removes", () => {
  git("project", "switch", "--quiet", "--detach", "HEAD^");
  expect(git("project", "log", "-1", "--format=%s")).toBe("Setup\n");

  expect(run("review-scope", "HEAD^").output).toContain("No review needed");
});

test("reviews a deleted file of the project", () => {
  update();
  git("project", "rm", "--quiet", "--force", "scripts/game-levels.ts");
  commit("project", "Update the template and delete a script");

  expect(run("review-scope").output).toContain(
    "Sensitive files:\n  scripts/game-levels.ts\n",
  );
});

test("warns only about changed files of the template", () => {
  update();
  commit("project", "Update the template");
  expect(run("check-template").output).toBe("");

  write("project", {
    "src/core/new.ts": "changed\n",
    "src/core/code.ts": "changed\n",
    "src/app/main.ts": "changed\n",
    "scripts/game-levels.ts": "changed\n",
    "scripts/added.ts": "added\n",
  });
  commit("project", "Change files");
  const { ok, output } = run("check-template");

  expect(ok).toBe(true);
  expect(output.match(/(?<=file=)[^:]+/gu)).toEqual([
    "src/core/code.ts",
    "src/core/new.ts",
  ]);
});

test("checks only the docs that belong to the project", () => {
  write("project", {
    ".gitignore": "dist/\n",
    "docs/own.md": "See `src/app/old.ts` and `src/dist`.\n",
  });

  expect(run("check-repository").output).toBe(
    'docs/own.md: "src/app/old.ts" does not exist\n',
  );
});

/** As GitHub and /new-project do it. */
function createProject() {
  git("", "init", "--quiet", "--bare", "-b", "main", "origin.git");
  git("", "init", "--quiet", "-b", "main", "project");
  git("project", "remote", "add", "origin", "../origin.git");
  git("project", "fetch", "--quiet", "--no-tags", "../template", "main");
  git("project", "read-tree", "-u", "--reset", "FETCH_HEAD");
  commit("project", "Initial commit");
  git("project", "mv", "LICENSE", "LICENSE-TEMPLATE");
  git("project", "rm", "--quiet", ".github/dependabot.yml");
  write("project", {
    ".template.json": '{ "version": "1.3.0" }',
    "package.json": packageFile("game", "0.1.0", {
      pngjs: "1.0.0",
      prettier: "1.0.0",
    }),
    "CLAUDE.md": "Project\n",
    LICENSE: "Own license\n",
    "src/app/main.ts": "game\n",
  });
  commit("project", "Setup");
  write("project", { "scripts/game-levels.ts": "own\n" });
  commit("project", "Add a script");
  git("project", "tag", "v1.3.0");
  git("project", "push", "--quiet", "origin", "main");
}

function packageFile(
  name: string,
  version: string,
  devDependencies: Record<string, string>,
) {
  return `${JSON.stringify({ name, version, type: "module", devDependencies }, null, 2)}\n`;
}

function update(...version: string[]) {
  return run("update-template", "--template", "../template", ...version);
}

/** Runs the script that the project contains. */
function run(script: string, ...args: string[]) {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [`scripts/${script}.ts`, ...args],
    {
      cwd: path.join(folder, "project"),
      env: environment(),
      encoding: "utf8",
    },
  );
  return { ok: status === 0, output: stdout + stderr };
}

function git(repository: string, ...args: string[]): string {
  const cwd = path.join(folder, repository);
  mkdirSync(cwd, { recursive: true });
  return execFileSync("git", args, {
    cwd,
    env: environment(),
    encoding: "utf8",
  });
}

function commit(repository: string, message: string) {
  git(repository, "add", "--all");
  const author = ["-c", "user.name=Test", "-c", "user.email=test@example.com"];
  git(repository, ...author, "commit", "--quiet", "-m", message);
}

function write(repository: string, files: Record<string, string>) {
  for (const [file, text] of Object.entries(files)) {
    const target = path.join(folder, repository, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
}

function read(file: string): string {
  return readFileSync(path.join(folder, "project", file), "utf8");
}

function exists(file: string): boolean {
  return existsSync(path.join(folder, "project", file));
}

/** Without a name for commits, because the update must not need one. */
function environment() {
  return {
    PATH: process.env["PATH"],
    HOME: folder,
    GIT_CONFIG_NOSYSTEM: "1",
  };
}
