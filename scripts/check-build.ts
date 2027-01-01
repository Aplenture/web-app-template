import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { appConfig } from "../app.config.ts";
import {
  findForeignRequests,
  findMissingFiles,
  firstLoadSize,
} from "./build-rules.ts";

/** Compressed size of the first load in kB. */
const limits = { landing: 50, app: 200 };

const problems = Object.entries(limits).flatMap(([product, limit]) => {
  const build = readBuild(path.join("dist", product));
  const size = firstLoadSize(build) / 1000;
  const tooLarge = `The first load has ${size.toFixed(1)} kB, the limit is ${limit} kB`;
  return [
    ...findForeignRequests(build, product === "app" ? appConfig.servers : []),
    ...findMissingFiles(build),
    ...(size > limit ? [tooLarge] : []),
  ].map((problem) => `${product}: ${problem}`);
});

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
}

function readBuild(folder: string) {
  const entries = readdirSync(folder, { recursive: true, withFileTypes: true });
  return new Map(
    entries
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .map((file) => [
        path.relative(folder, file).replaceAll(path.sep, "/"),
        readFileSync(file),
      ]),
  );
}
