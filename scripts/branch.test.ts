/** Runs the scripts for versions in a real repository with a remote, as on GitHub. */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

// Every test starts Git many times, which is slow on Windows.
vi.setConfig({ testTimeout: 30_000 });

let folder = "";
let clock = 1_800_000_000;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "versions-"));
  git("init", "--quiet", "--bare", "-b", "main", "origin.git");
  git("init", "--quiet", "-b", "main");
  git("remote", "add", "origin", "./origin.git");
  commitVersion("1.3.0");
  git("push", "--quiet", "origin", "main");
});

afterEach(() => rmSync(folder, { recursive: true }));

test("counts open, local and merged branches", () => {
  expect(run("branch", "login").output).toContain("1.3.1-login");
  expect(run("branch", "menu").output).toContain("1.3.2-menu");
  commit("Menu");
  git("switch", "--quiet", "main");
  git("merge", "--quiet", "--no-ff", "1.3.2-menu");
  git("push", "--quiet", "origin", "main");
  git("branch", "--quiet", "-D", "1.3.1-login", "1.3.2-menu");

  expect(run("branch", "play", "button").output).toContain("1.3.3-play-button");
  expect(run("check-branch").ok).toBe(true);
  expect(run("version").output).toBe("1.3.3+3\n");
});

test("builds on another branch", () => {
  run("branch", "login");
  commit("Login");
  git("push", "--quiet", "origin", "1.3.1-login");
  run("branch", "menu", "--from", "1.3.1-login");

  expect(run("version").output).toBe("1.3.2+2\n");
});

test("fails the later of two branches with the same number", () => {
  for (const name of ["1.3.1-menu", "1.3.1-login"]) {
    git("switch", "--quiet", "-c", name, "main");
    commit(name);
    git("push", "--quiet", "origin", name);
  }

  expect(run("check-branch").output).toContain("git branch -m 1.3.2-login");
  git("switch", "--quiet", "1.3.1-menu");
  expect(run("check-branch").ok).toBe(true);
});

test("allows a new version only for a new project", () => {
  run("branch", "setup");
  commitVersion("1.4.0");
  expect(run("check-branch").output).toContain("must stay 1.3.0");
  commitVersion("0.0.0");
  expect(run("check-branch").ok).toBe(true);
  git("tag", "v1.3.0");
  expect(run("check-branch").ok).toBe(false);
});

test("refuses an incomplete history, and a new branch completes it", () => {
  commit("Second");
  git("push", "--quiet", "origin", "main");
  git("clone", "--quiet", "--depth=1", `file://${folder}/origin.git`, "clone");
  folder = path.join(folder, "clone");

  expect(run("version").ok).toBe(false);
  run("branch", "login");
  expect(run("version").output).toBe("1.3.1+2\n");
  folder = path.dirname(folder);
});

function run(script: string, ...args: string[]) {
  const file = path.join(import.meta.dirname, `${script}.ts`);
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [file, ...args],
    { cwd: folder, encoding: "utf8", env: environment() },
  );
  return { ok: status === 0, output: stdout + stderr };
}

function git(...args: string[]) {
  execFileSync("git", args, { cwd: folder, env: environment() });
}

function commit(message: string) {
  clock += 60;
  git("commit", "--quiet", "--allow-empty", "-m", message);
}

function commitVersion(version: string) {
  writeFileSync(path.join(folder, "package.json"), JSON.stringify({ version }));
  git("add", "package.json");
  commit(version);
}

/** Keeps the settings of this computer out of the test, for example signed commits. */
function environment() {
  return {
    PATH: process.env["PATH"],
    HOME: folder,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.com",
    GIT_AUTHOR_DATE: `${clock} +0000`,
  };
}
