/** Prints the link that opens the pull request: npm run pull-request -- <file with title and text> */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pullRequestLink } from "./pull-request-rules.ts";

const file = process.argv[2];
if (file === undefined) {
  console.error("Name a file with the title in the first line, then the text.");
  process.exit(1);
}

const remote = git("remote", "get-url", "origin");
const branch = git("branch", "--show-current");
console.log(pullRequestLink(remote, branch, readFileSync(file, "utf8")));

function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}
