/** Tells which files of a project came from the template. */
import { existsSync } from "node:fs";
import { gitLines } from "./git.ts";
import { belongsToTemplate } from "./template-rules.ts";

/** In the template itself, which has no .template.json, no file counts. */
export function templateFileFinder(): (file: string) => boolean {
  if (!existsSync(".template.json")) return () => false;
  // Files that the project has added in other commits are its own.
  const sources = new Set([
    ...gitLines("log", "--format=%H", "--", ".template.json"),
    ...gitLines("log", "--max-parents=0", "--format=%H"),
  ]);
  return (file) =>
    belongsToTemplate(file) &&
    gitLines("log", "--diff-filter=A", "--format=%H", "--", file).some(
      (commit) => sources.has(commit),
    );
}
