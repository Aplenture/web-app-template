import { expect, test } from "vitest";
import {
  findSensitiveFiles,
  parseChanges,
  reviewLevel,
} from "./review-rules.ts";

test.each([
  ["nothing", [], "none"],
  ["a small change", [{ file: "src/app/main.ts", lines: 49 }], "none"],
  ["a larger change", [{ file: "src/app/main.ts", lines: 50 }], "medium"],
  [
    "many small changes",
    [
      { file: "src/app/main.ts", lines: 25 },
      { file: "src/core/settings.ts", lines: 25 },
    ],
    "medium",
  ],
  [
    "only texts, docs, styles, tests and dependencies",
    [
      { file: "src/texts/app/de.ts", lines: 500 },
      { file: "docs/setup.md", lines: 500 },
      { file: "src/app/style.css", lines: 500 },
      { file: "src/app/app.e2e.ts", lines: 500 },
      { file: "scripts/build-rules.test.ts", lines: 500 },
      { file: "package-lock.json", lines: 500 },
    ],
    "none",
  ],
  ["one line in a workflow", [{ file: ".github/a.yml", lines: 1 }], "high"],
  ["one line in a script", [{ file: "scripts/check.ts", lines: 1 }], "high"],
  ["one line in a Git hook", [{ file: ".githooks/a", lines: 1 }], "high"],
  ["the policy", [{ file: "config/vite-plugins.ts", lines: 1 }], "high"],
  ["the coverage limits", [{ file: "config/vitest.ts", lines: 1 }], "high"],
  ["the unused code", [{ file: "knip.json", lines: 1 }], "high"],
  ["the linter", [{ file: ".oxlintrc.json", lines: 1 }], "high"],
  ["stored data", [{ file: "src/core/storage.ts", lines: 1 }], "high"],
  ["the name of a build", [{ file: "src/core/build.ts", lines: 1 }], "high"],
])("finds the level for %s", (_name, changes, level) => {
  expect(reviewLevel(changes)).toBe(level);
});

test("names the sensitive files", () => {
  const changes = [
    { file: "src/app/main.ts", lines: 9 },
    { file: "scripts/check.ts", lines: 1 },
  ];

  expect(findSensitiveFiles(changes)).toEqual(["scripts/check.ts"]);
});

test("reads the output of Git", () => {
  expect(parseChanges("3\t4\tsrc/a b.ts\0-\t-\tsrc/image.png\0")).toEqual([
    { file: "src/a b.ts", lines: 7 },
    { file: "src/image.png", lines: 0 },
  ]);
});
