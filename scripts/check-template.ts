/**
 * Warns on GitHub if the project has changed files of the template since its setup or its last
 * update. It is only a warning, because a project may have to fix something before the template does.
 */
import { gitLines } from "./git.ts";
import { belongsToTemplate } from "./template-rules.ts";

const updates = gitLines("log", "--format=%H", "--", ".template.json");
const [lastUpdate] = updates;
if (lastUpdate !== undefined) {
  // The template itself has no .template.json. Files that the project has added are its own.
  const sources = new Set([
    ...updates,
    ...gitLines("log", "--max-parents=0", "--format=%H"),
  ]);
  const options = ["--no-renames", "--name-only", "--diff-filter=MD"];
  for (const file of gitLines("diff", ...options, lastUpdate, "HEAD")) {
    const added = gitLines("log", "--diff-filter=A", "--format=%H", "--", file);
    if (belongsToTemplate(file) && added.some((commit) => sources.has(commit)))
      console.log(
        `::warning file=${file}::This file belongs to the template. Make the change there, so that the next update causes no conflict.`,
      );
  }
}
