import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

const script = path.resolve("scripts/deploy-plan.ts");
const folder = mkdtempSync(path.join(tmpdir(), "plan-test-"));
const repository = path.join(folder, "repository");
const programs = path.join(folder, "programs");
const answers = path.join(folder, "answers");
const commits: Record<string, string> = {};

beforeAll(() => {
  const origin = path.join(folder, "origin.git");
  execFileSync("git", ["init", "--quiet", "--bare", origin]);
  execFileSync("git", ["init", "--quiet", "-b", "main", repository]);
  git("remote", "add", "origin", origin);

  writeFileSync(path.join(repository, "package.json"), '{"version":"0.0.0"}');
  git("add", ".");
  commit("passed");
  writeFileSync(path.join(repository, "package.json"), '{"version":"0.1.0"}');
  git("add", ".");
  commit("release");
  git("tag", "v0.1.0");
  branch("0.1.1-login");
  commit("login");
  commit("failed");
  branch("0.1.2-never-passed");
  branch("dependabot/npm/vite");
  git("push", "--quiet", "origin", "--all");

  // It stands in for GitHub: every answer is a file with the name of the branch.
  mkdirSync(programs);
  mkdirSync(answers);
  const gh = `#!/bin/sh
case "$*" in
  "release download v0.1.0 "*) cp "${answers}/app.zip" "$9" ;;
  *"/releases?"*) printf 'v0.1.0\\nother\\n' ;;
  *) name="\${2#*branch=}"; cat "${answers}/\${name%%&*}" 2>/dev/null || true ;;
esac
`;
  writeFileSync(path.join(programs, "gh"), gh, { mode: 0o755 });
  writeFileSync(path.join(answers, "index.html"), "the release");
  execFileSync("zip", ["-q", "app.zip", "index.html"], { cwd: answers });
  writeFileSync(path.join(answers, "main"), `${commits["passed"]}\n`);
});

afterAll(() => rmSync(folder, { recursive: true, force: true }));

test("plans only commits that have passed the checks", () => {
  writeFileSync(path.join(answers, "0.1.1-login"), `${commits["login"]}\n`);

  const { builds, target } = plan();

  const release = { commit: commits["release"], version: "0.1.0" };
  const main = { commit: commits["release"], version: "0.1.0+2" };
  expect(builds).toEqual({
    landing: main,
    main,
    "branches/0.1.1-login": { commit: commits["login"], version: "0.1.1+3" },
    "releases/0.1.0": release,
  });
  expect(readdirSync(target).toSorted()).toEqual(["plan.json", "releases"]);
  const page = path.join(target, "releases", "0.1.0", "index.html");
  expect(readFileSync(page, "utf8")).toBe("the release");
});

test("knows the commit that has just passed, even if the list does not", () => {
  rmSync(path.join(answers, "0.1.1-login"));

  const { builds } = plan({
    CI_BRANCH: "0.1.1-login",
    CI_COMMIT: commits["failed"] ?? "",
  });

  expect(builds["branches/0.1.1-login"]).toEqual({
    commit: commits["failed"],
    version: "0.1.1+4",
  });
});

test("never goes back to an older commit, for example while CI runs again", () => {
  const builds = {
    main: { commit: commits["passed"], version: "0.0.0+1" },
    "branches/0.1.1-login": {
      commit: commits["login"],
      version: "0.1.1+3",
      incomplete: true,
    },
  };
  const state = { run: 1, builds, files: {} };
  writeFileSync(path.join(answers, "0.1.1-login"), `${commits["passed"]}\n`);
  git("switch", "--quiet", "--orphan", "deploy-state");
  writeFileSync(path.join(repository, "state.json"), JSON.stringify(state));
  git("add", "state.json");
  commit("state");
  git("push", "--quiet", "origin", "deploy-state");

  const planned = plan().builds;

  expect(planned["branches/0.1.1-login"]).toEqual({
    commit: commits["login"],
    version: "0.1.1+3",
  });
});

function plan(env: Record<string, string> = {}) {
  const target = mkdtempSync(path.join(folder, "website-"));
  execFileSync(process.execPath, [script, target], {
    cwd: repository,
    env: {
      ...process.env,
      PATH: `${programs}:${process.env["PATH"]}`,
      GITHUB_REPOSITORY: "owner/project",
      ...env,
    },
  });
  const content = readFileSync(path.join(target, "plan.json"), "utf8");
  const builds: Record<string, unknown> = JSON.parse(content);
  return { builds, target };
}

function branch(name: string): void {
  git("switch", "--quiet", "-c", name);
}

function commit(name: string): void {
  const author = ["-c", "user.name=Test", "-c", "user.email=test@localhost"];
  git(...author, "commit", "--quiet", "--allow-empty", "-m", name);
  commits[name] = git("rev-parse", "HEAD").trim();
}

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: repository, encoding: "utf8" });
}
