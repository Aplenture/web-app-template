/** Prints the link that opens the pull request: npm run pull-request -- <file with title and text> */
import { readFileSync } from "node:fs";
import { git } from "./git.ts";
import { pullRequestLink } from "./pull-request-rules.ts";

const file = process.argv[2];
if (file === undefined) {
  console.error("Name a file with the title in the first line, then the text.");
  process.exit(1);
}

const remote = git("remote", "get-url", "origin").trim();
const branch = git("branch", "--show-current").trim();
console.log(pullRequestLink(remote, branch, readFileSync(file, "utf8")));
