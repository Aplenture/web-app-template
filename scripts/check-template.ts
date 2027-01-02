/**
 * Warns on GitHub if the project has changed files of the template since its setup or its last
 * update. It is only a warning, because a project may have to fix something before the template does.
 */
import { gitLines } from "./git.ts";
import { templateFileFinder } from "./template-files.ts";

const [lastUpdate] = gitLines("log", "--format=%H", "--", ".template.json");
if (lastUpdate !== undefined) {
  const isFromTemplate = templateFileFinder();
  const options = ["--no-renames", "--name-only", "--diff-filter=MD"];
  for (const file of gitLines("diff", ...options, lastUpdate, "HEAD")) {
    if (isFromTemplate(file))
      console.log(
        `::warning file=${file}::This file belongs to the template. Make the change there, so that the next update causes no conflict.`,
      );
  }
}
