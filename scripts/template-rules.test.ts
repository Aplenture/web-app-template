import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  belongsToTemplate,
  findNewSteps,
  isNewer,
  mergePackage,
  projectPath,
} from "./template-rules.ts";

test.each([
  "src/app/main.ts",
  "src/texts/app/de.ts",
  "app.config.ts",
  "CLAUDE.md",
  "README.md",
  "package-lock.json",
  ".github/dependabot.yml",
  ".claude/skills/new-project/SKILL.md",
])("never updates %s", (file) => {
  expect(projectPath(file)).toBeUndefined();
});

test.each([
  "src/core/storage.ts",
  "src/texts/landing/de.ts",
  "docs/README.md",
  "knip.json",
])("updates %s", (file) => {
  expect(projectPath(file)).toBe(file);
});

test("updates the license of the template under its name in a project", () => {
  expect(projectPath("LICENSE")).toBe("LICENSE-TEMPLATE");
});

test("knows the files that a project should not change", () => {
  expect(belongsToTemplate("scripts/check.ts")).toBe(true);
  expect(belongsToTemplate("REVIEW.md")).toBe(true);
  expect(belongsToTemplate("src/texts/landing/de.ts")).toBe(false);
  expect(belongsToTemplate("src/app/main.ts")).toBe(false);
  expect(belongsToTemplate("knip.json")).toBe(false);
});

test("merges neighboring lines of package.json without a conflict", () => {
  const base = {
    name: "template",
    version: "1.3.0",
    license: "MIT",
    scripts: { dev: "vite", old: "old" },
    devDependencies: { prettier: "1.0.0", vite: "1.0.0" },
  };
  const project = {
    name: "my-app",
    version: "0.2.0",
    scripts: { dev: "vite", old: "old", levels: "node levels.ts" },
    devDependencies: { pngjs: "3.0.0", prettier: "1.0.0", vite: "1.0.0" },
  };
  const template = {
    ...base,
    version: "1.4.0",
    scripts: { dev: "vite --open", lint: "oxlint" },
    devDependencies: { knip: "1.0.0", prettier: "2.0.0", vite: "1.0.0" },
  };
  const { before, after } = merge(base, project, template);

  expect(before).toBe(text(project));
  expect(after).toBe(
    text({
      name: "my-app",
      version: "0.2.0",
      scripts: {
        dev: "vite --open",
        lint: "oxlint",
        levels: "node levels.ts",
      },
      devDependencies: {
        knip: "1.0.0",
        pngjs: "3.0.0",
        prettier: "2.0.0",
        vite: "1.0.0",
      },
    }),
  );
});

test("leaves a value that both sides have changed to Git", () => {
  const { before, after } = merge(
    { scripts: { test: "a", gone: "a" }, license: "MIT" },
    { scripts: { test: "b" }, license: "GPL-3.0" },
    { scripts: { test: "c", gone: "c" }, license: "MIT" },
  );

  expect(JSON.parse(before)).toEqual({
    scripts: { test: "a", gone: "a" },
    license: "GPL-3.0",
  });
  expect(JSON.parse(after)).toEqual({
    scripts: { test: "c", gone: "c" },
    license: "GPL-3.0",
  });
});

test("lists new steps, oldest first, without the example", () => {
  const file = (...names: string[]) =>
    `# Changes\n\n<!--\n${entry("example")}-->\n\n${names.map(entry).join("")}`;

  expect(findNewSteps(file("old"), file("newest", "new", "old"))).toEqual([
    entry("new").trim(),
    entry("newest").trim(),
  ]);
  expect(findNewSteps(file(), file())).toEqual([]);
});

test("reads the real TEMPLATE_CHANGES.md", () => {
  const steps = findNewSteps("", readFileSync("TEMPLATE_CHANGES.md", "utf8"));

  expect(steps).not.toHaveLength(0);
  for (const step of steps) {
    expect(step).toMatch(/^- \*\*What changed:\*\*[^]*\*\*Do this:\*\*/u);
  }
});

test("compares versions by number", () => {
  expect(isNewer("1.10.0", "1.9.0")).toBe(true);
  expect(isNewer("1.9.0", "1.10.0")).toBe(false);
  expect(isNewer("1.9.0", "1.9.0")).toBe(false);
});

function entry(name: string): string {
  return `- **What changed:** ${name}.\n  **Do this:** change it.\n`;
}

function merge(base: object, project: object, template: object) {
  return mergePackage(text(base), text(project), text(template));
}

function text(content: object): string {
  return `${JSON.stringify(content, null, 2)}\n`;
}
