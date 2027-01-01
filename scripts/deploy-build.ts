/**
 * Second step of the deploy: node scripts/deploy-build.ts <folder>
 * Builds everything in plan.json that is missing on the website. Every commit builds itself with its
 * own tools, so this step runs code of the branches and must never know a password.
 */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { type Builds, findMissingBuilds, landing } from "./deploy-rules.ts";
import { readState } from "./deploy-state.ts";
import { git } from "./git.ts";

const [target = ""] = process.argv.slice(2);
const plan = path.join(target, "plan.json");
const builds: Builds = JSON.parse(readFileSync(plan, "utf8"));
const state = readState();
/** The job on GitHub ends after 30 minutes, and then even the finished builds would be lost. */
const lastStart = performance.now() + 10 * 60_000;
const longestCommand = 5 * 60_000;
const prepared = new Set<string>();
const temporary = mkdtempSync(path.join(tmpdir(), "deploy-"));

for (const folder of findMissingBuilds(builds, state)) {
  const commit = builds[folder]?.commit;
  if (commit === undefined || existsSync(path.join(target, folder))) continue;
  try {
    if (performance.now() > lastStart) throw new Error("The time is over.");
    build(folder, commit);
  } catch (error) {
    console.log(String(error));
    keepOldBuild(folder);
  }
}
writeFileSync(plan, JSON.stringify(builds, null, 2));

function build(folder: string, commit: string): void {
  const product = folder === landing ? "landing" : "app";
  // The source maps show the original code in the browser. Releases do not have them.
  const options = product === "app" ? ["--", "--sourcemap"] : [];
  const source = checkOut(commit);
  run(source, "npm", "run", `build:${product}`, ...options);
  cpSync(path.join(source, "dist", product), path.join(target, folder), {
    recursive: true,
  });
}

/** The landing page and main come from the same commit, so the second one finds it prepared. */
function checkOut(commit: string): string {
  const source = path.join(temporary, commit);
  if (!prepared.has(commit)) {
    git("worktree", "add", "--quiet", "--detach", source, commit);
    run(source, "npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund");
    prepared.add(commit);
  }
  return source;
}

function run(cwd: string, command: string, ...args: string[]): void {
  execFileSync(command, args, {
    cwd,
    stdio: "inherit",
    timeout: longestCommand,
    killSignal: "SIGKILL",
  });
}

/** One broken branch must not stop the deploy of all others. */
function keepOldBuild(folder: string): void {
  console.log(
    `::warning::${folder} could not be built, so it stays as it is until the next deploy.`,
  );
  rmSync(path.join(target, folder), { recursive: true, force: true });
  const old = state.builds[folder];
  const planned = builds[folder];
  if (old) {
    builds[folder] = old;
  } else if (folder === landing || folder === "main") {
    throw new Error("The website needs the landing page and main.");
  } else if (planned) {
    // It stays in the list, because it is on the website if only the branch deploy-state was lost.
    builds[folder] = { ...planned, incomplete: true };
  }
}
