/**
 * Prints the version of the checked-out commit, for example 1.3.1+428. A workflow that checks out a
 * single commit passes the name of its branch or tag: npm run --silent build:version -- v1.3.0
 */
import { releaseVersion, requireWholeHistory } from "./branches.ts";
import { git } from "./git.ts";
import { shownVersion } from "./version-rules.ts";

requireWholeHistory();
const ref = process.argv[2] ?? git("branch", "--show-current").trim();
const buildNumber = Number(git("rev-list", "--count", "HEAD"));
const version = shownVersion(ref, releaseVersion("HEAD"), buildNumber);
if (version === undefined) {
  console.error(`"${ref}" is not main, a branch with a version or a release.`);
  process.exitCode = 1;
} else {
  console.log(version);
}
