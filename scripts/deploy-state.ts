/** Stores what is on the website in the branch deploy-state, which contains only this one file. */
import type { State } from "./deploy-rules.ts";
import { botAuthor, git, gitLines, gitWithInput } from "./git.ts";

const branch = "deploy-state";
const file = "state.json";

/** Without the branch, the website counts as empty, so the deploy uploads everything. */
export function readState(): State {
  const ref = `refs/remotes/origin/${branch}`;
  return gitLines("for-each-ref", ref).length === 0
    ? { run: 0, builds: {}, files: {} }
    : JSON.parse(git("show", `${ref}:${file}`));
}

/** Replaces the branch by a single new commit, because nobody needs its history. */
export function writeState(state: State): void {
  const content = `${JSON.stringify(state, null, 2)}\n`;
  const blob = gitWithInput(content, "hash-object", "-w", "--stdin").trim();
  const entry = `100644 blob ${blob}\t${file}\n`;
  const tree = gitWithInput(entry, "mktree").trim();
  const message = "Remember what is on the website";
  const commit = git(...botAuthor, "commit-tree", tree, "-m", message).trim();
  git("push", "--quiet", "--force", "origin", `${commit}:refs/heads/${branch}`);
}
