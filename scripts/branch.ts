/** Creates a branch with the next free version: npm run branch -- login [--from 1.3.1-other] */
import { parseArgs } from "node:util";
import { mergedBranches, openBranches, releaseVersion } from "./branches.ts";
import { git, gitLines } from "./git.ts";
import { nextBranch } from "./version-rules.ts";

const { values, positionals } = parseArgs({
  options: { from: { type: "string", default: "main" } },
  allowPositionals: true,
});
const topic = positionals.join(" ");
if (topic === "") {
  console.error("Name the topic of the branch: npm run branch -- login");
  process.exit(1);
}

const isShallow = git("rev-parse", "--is-shallow-repository").trim() === "true";
git(
  "fetch",
  "--quiet",
  "--prune",
  ...(isShallow ? ["--unshallow"] : []),
  "origin",
  "+refs/heads/*:refs/remotes/origin/*",
);

const localBranches = gitLines(
  "for-each-ref",
  "--format=%(refname:lstrip=2)",
  "refs/heads/",
);
const start = `refs/remotes/origin/${values.from}`;
const name = nextBranch(topic, releaseVersion(start), [
  ...mergedBranches(),
  ...openBranches(),
  ...localBranches,
]);
git("switch", "--quiet", "--no-track", "-c", name, start);
console.log(`Created ${name} from ${values.from}.`);
