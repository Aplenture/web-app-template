/** Runs the scripts for versions in a real repository with a remote, as on GitHub. */
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

// Every test starts Git many times, which is slow on Windows.
vi.setConfig({ testTimeout: 30_000 });

let folder = "";
let variables: Record<string, string> = {};
let clock = 1_800_000_000;

beforeEach(() => {
  variables = {};
  folder = mkdtempSync(path.join(tmpdir(), "versions-"));
  git("init", "--quiet", "--bare", "-b", "main", "origin.git");
  git("init", "--quiet", "-b", "main");
  git("remote", "add", "origin", "./origin.git");
  commitVersion("1.3.0");
  git("push", "--quiet", "origin", "main");
});

afterEach(() => rmSync(folder, { recursive: true }));

test("counts open, local and merged branches", async () => {
  expect((await run("branch", "login")).output).toContain("1.3.1-login");
  expect((await run("branch", "menu")).output).toContain("1.3.2-menu");
  commit("Menu");
  git("switch", "--quiet", "main");
  git("merge", "--quiet", "--no-ff", "1.3.2-menu");
  git("push", "--quiet", "origin", "main");
  git("branch", "--quiet", "-D", "1.3.1-login", "1.3.2-menu");

  expect((await run("branch", "play", "button")).output).toContain(
    "1.3.3-play-button",
  );
  expect((await run("check-branch")).ok).toBe(true);
  expect((await run("version")).output).toBe("1.3.3+3\n");
});

test("builds on another branch", async () => {
  await run("branch", "login");
  commit("Login");
  git("push", "--quiet", "origin", "1.3.1-login");
  await run("branch", "menu", "--from", "1.3.1-login");

  expect((await run("version")).output).toBe("1.3.2+2\n");
});

test("fails the branch that came to GitHub later, even if its commits are older", async () => {
  for (const name of ["1.3.1-menu", "1.3.1-login"]) {
    git("switch", "--quiet", "-c", name, "main");
    commit(name);
    git("push", "--quiet", "origin", name);
  }
  let isListed = true;
  const server = createServer((request, response) => {
    const isLogin = request.url?.includes("1.3.1-login");
    const timestamp = isLogin ? "2027-01-01T10:00:00Z" : "2027-01-01T11:00:00Z";
    response.end(JSON.stringify(isListed ? [{ timestamp }] : []));
  });
  await once(server.listen(0, "127.0.0.1"), "listening");
  const address = server.address();
  const port = typeof address === "object" ? address?.port : undefined;
  variables = {
    GITHUB_API_URL: `http://127.0.0.1:${port}`,
    GITHUB_REPOSITORY: "owner/project",
    GITHUB_TOKEN: "token",
  };

  expect((await run("check-branch")).ok).toBe(true);
  git("switch", "--quiet", "1.3.1-menu");
  expect((await run("check-branch")).output).toContain(
    "git branch -m '1.3.1-menu' 1.3.2-menu",
  );
  isListed = false;
  expect((await run("check-branch")).ok).toBe(false);
  variables = {};
  expect((await run("check-branch")).output).toContain("The check on GitHub");
  server.close();
});

test("fails a number that a merged branch has used", async () => {
  await run("branch", "login");
  commit("Login");
  git("switch", "--quiet", "main");
  git("merge", "--quiet", "--no-ff", "1.3.1-login");
  git("push", "--quiet", "origin", "main");
  git("switch", "--quiet", "-c", "1.3.1-menu");
  commitVersion("1.4.0");
  git("push", "--quiet", "origin", "1.3.1-menu");

  const { output } = await run("check-branch");
  expect(output).toContain("1.3.1-login already");
  expect(output).toContain("git branch -m '1.3.1-menu' 1.3.2-menu");
  expect(output).toContain("must stay 1.3.0");
});

test("a branch on top of an older one keeps its release", async () => {
  await run("branch", "login");
  git("push", "--quiet", "origin", "1.3.1-login");
  git("switch", "--quiet", "main");
  commitVersion("1.4.0");
  git("push", "--quiet", "origin", "main");

  const { output } = await run("branch", "menu", "--from", "1.3.1-login");
  expect(output).toContain("1.3.2-menu");
});

test("allows a new version only for a new project", async () => {
  await run("branch", "setup");
  commitVersion("1.4.0");
  expect((await run("check-branch")).output).toContain("must stay 1.3.0");
  commitVersion("0.0.0");
  expect((await run("check-branch")).ok).toBe(true);
  git("tag", "v1.3.0");
  expect((await run("check-branch")).ok).toBe(false);
});

test("refuses an incomplete history, and a new branch completes it", async () => {
  commit("Second");
  git("push", "--quiet", "origin", "main");
  git("clone", "--quiet", "--depth=1", `file://${folder}/origin.git`, "clone");
  folder = path.join(folder, "clone");

  expect((await run("version")).ok).toBe(false);
  await run("branch", "login");
  expect((await run("version")).output).toBe("1.3.1+2\n");
  folder = path.dirname(folder);
});

async function run(script: string, ...args: string[]) {
  const file = path.join(import.meta.dirname, `${script}.ts`);
  const child = spawn(process.execPath, [file, ...args], {
    cwd: folder,
    env: { ...environment(), ...variables },
  });
  let output = "";
  child.stdout.on("data", (data: Buffer) => (output += data.toString()));
  child.stderr.on("data", (data: Buffer) => (output += data.toString()));
  const [code] = await once(child, "close");
  return { ok: code === 0, output };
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
