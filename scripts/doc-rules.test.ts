import { expect, test } from "vitest";
import { findDeadReferences } from "./doc-rules.ts";

const guide = "# Guide\n\n## 2. Use `npm`, then wait\n\n## Notes\n\n## Notes\n";

function check(text: string, doc = "docs/start.md"): string[] {
  const contents: Record<string, string> = {
    "docs/guide.md": guide,
    "src/app/main.ts": "",
    "README.md": "",
    "server/src/index.ts": "",
    [doc]: text,
  };
  return findDeadReferences(doc, {
    files: Object.keys(contents),
    scripts: ["check", "build:app"],
    read: (file) => contents[file] ?? "",
    isIgnored: (file) => file === "server/.env",
  });
}

test.each([
  ["a command", "Run `npm run check -- --fast` or `npm run build:app`."],
  ["a command with a placeholder", "Run `npm run build:<name>`."],
  ["the words npm run outside of code", "You can start npm run scripts."],
  ["a file and a folder", "See `src/app/main.ts` in `src/app/`."],
  ["a file that Git ignores", "Put the key into `server/.env`."],
  ["a path on the website", "The build is in `branches/login/`."],
  ["a file name alone", "Add a file such as `fr.ts`."],
  ["a path with a placeholder", "See `src/<product>/main.ts`."],
  ["a link to a file", "[Guide](guide.md), [code](../src/app/main.ts)"],
  ["a link to a folder", "[App](../src/app), [all](..)"],
  ["a link from the top folder", "[Guide](/docs/guide.md)"],
  ["a link to a heading", "[Use](guide.md#2-use-npm-then-wait)"],
  ["a link to the second of two equal headings", "[N](guide.md#notes-1)"],
  ["a link in the same file", "# Top\n\n[Up](#top)"],
  [
    "a link to a website",
    "[Site](https://example.com/x), [Mail](mailto:a@b.c)",
  ],
  ["a link to another page of GitHub", "[Releases](../../releases)"],
  ["a link inside code", "Write `[text](missing.md)`."],
])("accepts %s", (_name, text) => {
  expect(check(text)).toEqual([]);
});

test.each([
  ["a command", "Run `npm run old`.", '"npm run old" is not in package.json'],
  [
    "a command in a code block",
    "```sh\nnpm run old -- x\n```",
    '"npm run old" is not in package.json',
  ],
  ["a file", "See `src/app/old.ts`.", '"src/app/old.ts" does not exist'],
  ["a folder", "See `src/old/`.", '"src/old/" does not exist'],
  [
    "a link with a single %",
    "[Old](100%.md)",
    'the link "100%.md" leads nowhere',
  ],
  ["a link", "[Old](old.md)", 'the link "old.md" leads nowhere'],
  [
    "a link to a heading",
    "[Old](guide.md#old)",
    'the link "guide.md#old" leads nowhere',
  ],
  ["a link in the same file", "[Old](#old)", 'the link "#old" leads nowhere'],
])("finds %s that does not exist", (_name, text, problem) => {
  expect(check(text)).toEqual([`docs/start.md: ${problem}`]);
});

test("accepts a path from the folder of the doc", () => {
  expect(check("See `src/index.ts`.", "server/README.md")).toEqual([]);
  expect(check("See `src/index.ts`.")).toHaveLength(1);
});

test("leaves out lists of changes", () => {
  const text = "`npm run old`";

  expect(check(text, "TEMPLATE_CHANGES.md")).toEqual([]);
  expect(check(text, "docs/CHANGELOG.md")).toEqual([]);
});
