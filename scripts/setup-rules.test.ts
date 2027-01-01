import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  findNameProblem,
  renameApp,
  renameReadme,
  resetPackage,
} from "./setup-rules.ts";

test("accepts names with English letters", () => {
  expect(findNameProblem('Tom & Jerry\'s "Game" 2')).toBeUndefined();
});

test.each(["", "!?", "Two\nlines", "Caf\u{e9}"])(
  "refuses the name %j",
  (name) => {
    expect(findNameProblem(name)).toBeTypeOf("string");
  },
);

test("changes only the name in app.config.ts", () => {
  const config = '= {\n  name: "Old \\"app\\"",\n  servers: [],\n};\n';

  expect(renameApp(config, 'My "$&" App')).toBe(
    '= {\n  name: "My \\"$&\\" App",\n  servers: [],\n};\n',
  );
});

test("finds the name in the real app.config.ts", () => {
  const config = readFileSync("app.config.ts", "utf8");

  expect(renameApp(config, "My App")).toContain('name: "My App"');
});

test("refuses an app.config.ts without a name", () => {
  expect(() => renameApp("= {};", "My App")).toThrow("has no name");
});

test("changes only the title of the README.md", () => {
  expect(renameReadme("# Old\n\n# Other\n", "My $& App")).toBe(
    "# My $& App\n\n# Other\n",
  );
});

test("resets package.json and package-lock.json", () => {
  const before = { name: "old", version: "1.4.0", license: "MIT" };
  const after = { name: "my-app-2", version: "0.0.0" };

  expect(reset({ ...before, private: true })).toEqual({
    ...after,
    private: true,
  });
  expect(
    reset({ ...before, packages: { "": before, "node_modules/a": before } }),
  ).toEqual({ ...after, packages: { "": after, "node_modules/a": before } });
});

function reset(content: object): unknown {
  return JSON.parse(resetPackage(JSON.stringify(content), " My App: 2!"));
}
