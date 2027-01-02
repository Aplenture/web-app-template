/** Runs every check and prints the output only if one fails, so that a green run stays short. */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

/** The checks of one group run at the same time. A failed group ends the run. */
const groups = [
  {
    "Types of the website": "tsc --project config/tsconfig.website.json",
    "Types of the tools": "tsc --project config/tsconfig.tools.json",
    Linter: "oxlint",
    Formatting: "prettier --check .",
    "Unused code": "knip",
    "Repository rules": "node scripts/check-repository.ts",
    "Unit tests": "npm run --silent test -- --coverage",
  },
  {
    "Landing page build": "npm run --silent build:landing",
    "App build": "npm run --silent build:app",
  },
  { "Build rules": "node scripts/check-build.ts" },
  { "Browser tests": "npm run --silent test:browser" },
];

const nodeVersion = readFileSync(".nvmrc", "utf8").trim();
if (process.versions.node.split(".")[0] !== nodeVersion) {
  console.error(
    `The checks need Node ${nodeVersion}, but this is ${process.version}.\n` +
      `In a Claude cloud thread: PATH=/opt/node${nodeVersion}/bin:$PATH npm run check`,
  );
  process.exit(1);
}

for (const group of groups) {
  const runs = Object.entries(group).map(([name, command]) =>
    run(name, command),
  );
  // oxlint-disable-next-line no-await-in-loop -- a group needs the result of the one before
  const results = await Promise.all(runs);
  if (results.includes(false)) process.exit(1);
}

function run(name: string, command: string): Promise<boolean> {
  return new Promise((resolve) => {
    const start = performance.now();
    const child = spawn(command, { shell: true });
    let output = "";
    child.stdout.on("data", (data: Buffer) => (output += data.toString()));
    child.stderr.on("data", (data: Buffer) => (output += data.toString()));
    child.on("close", (code) => {
      const seconds = ((performance.now() - start) / 1000).toFixed(1);
      console.log(
        code === 0
          ? `ok     ${name} (${seconds} s)`
          : `FAILED ${name}\n${output}`,
      );
      resolve(code === 0);
    });
  });
}
