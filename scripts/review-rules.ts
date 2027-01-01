/** Decides how thoroughly a fresh reviewer has to look at a change. */

export interface Change {
  readonly file: string;
  /** Added and removed lines together. */
  readonly lines: number;
}

export type ReviewLevel = "none" | "medium" | "high";

/** A starting value. Adjust it once it is clear how often reviews find real errors. */
const smallChange = 50;

/** Texts, docs, styles, tests and the list of installed packages. */
const harmless =
  /\.(md|css)$|\.(test|e2e)\.ts$|^src\/texts\/|^LICENSE|^package-lock\.json$/u;

/**
 * A mistake in these files can expose the password, publish wrong files, destroy stored data, or
 * weaken a check without a notice.
 */
const sensitive =
  /^(\.github|\.githooks|scripts)\/|^config\/|^(\.oxlintrc|knip|tsconfig)\.json$|^src\/core\/(.*storage|build\.ts$)/u;

export function findSensitiveFiles(changes: readonly Change[]): string[] {
  return changes
    .map(({ file }) => file)
    .filter((file) => !harmless.test(file) && sensitive.test(file));
}

export function reviewLevel(changes: readonly Change[]): ReviewLevel {
  if (findSensitiveFiles(changes).length > 0) return "high";
  const lines = changes
    .filter(({ file }) => !harmless.test(file))
    .reduce((sum, change) => sum + change.lines, 0);
  return lines < smallChange ? "none" : "medium";
}

/** Reads the output of "git diff --numstat -z --no-renames". Binary files have no line numbers. */
export function parseChanges(output: string): Change[] {
  return output
    .split("\0")
    .filter((entry) => entry !== "")
    .map((entry) => {
      const [added = "", removed = "", ...file] = entry.split("\t");
      const lines = (Number(added) || 0) + (Number(removed) || 0);
      return { file: file.join("\t"), lines };
    });
}
