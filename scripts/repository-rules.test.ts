import { expect, test } from "vitest";
import {
  findForeignLetters,
  findProductionDependencies,
  findWorkflowProblems,
} from "./repository-rules.ts";

const umlaut = "\u00e4";
const sha = "a".repeat(40);
const workflow = ".github/workflows/ci.yml";

test("allows foreign letters only in texts", () => {
  expect(findForeignLetters("src/app/main.ts", `ok\nl${umlaut}ut`)).toEqual([
    `src/app/main.ts:2: "${umlaut}" is not an English letter`,
  ]);
  expect(findForeignLetters(`docs/${umlaut}.md`, "")).toHaveLength(1);
  expect(findForeignLetters("src/texts/app/de.ts", umlaut)).toEqual([]);
  expect(
    findForeignLetters("README.md", "Plain text, 100 % \u2713 \u2026"),
  ).toEqual([]);
});

test("allows only dev dependencies", () => {
  expect(
    findProductionDependencies({
      dependencies: {},
      devDependencies: { vite: "1" },
    }),
  ).toEqual([]);
  expect(
    findProductionDependencies({ dependencies: { left: "1" } }),
  ).toHaveLength(1);
  expect(
    findProductionDependencies({ bundleDependencies: ["left"] }),
  ).toHaveLength(1);
});

test("accepts a workflow with pinned GitHub actions", () => {
  const text = `permissions: {}\nsteps:\n  - uses: actions/checkout@${sha} # v1\n  # No secrets here\n`;

  expect(findWorkflowProblems(workflow, text)).toEqual([]);
});

test.each([
  ["a tag instead of a commit", "uses: actions/checkout@v7"],
  ["a third-party action", `uses: "someone/deploy@${sha}"`],
  [
    "a third-party action in an inline map",
    `- { uses: someone/deploy@${sha} }`,
  ],
  ["a secret", `run: echo \${{ secrets.FTPS_PASSWORD }}`],
  ["a secret in a comment", "run: |\n  # ${{ secrets.FTPS_PASSWORD }}"],
  [
    "an action behind a # in quotes",
    `- { name: "Deploy #1", uses: someone/deploy@${sha} }`,
  ],
  ["a local action in an unchecked folder", "uses: ./scripts/deploy"],
  ["a path that leaves the folder", 'uses: "./.github/a b/../../scripts/x"'],
  ["a container", "container: someone/tools"],
  ["every permission", "jobs: { a: { permissions: write-all } }"],
  [
    "a write permission",
    "jobs:\n  a:\n    permissions:\n      contents: write",
  ],
  ["the trigger pull_request_target", "on: pull_request_target"],
  ["a self-hosted runner", "runs-on: [self-hosted]"],
])("rejects %s", (_name, line) => {
  expect(
    findWorkflowProblems(workflow, `permissions: {}\n${line}\n`),
  ).toHaveLength(1);
});

test("requires permissions in workflows, and secrets are allowed in deploy.yml", () => {
  const text = "env:\n  PASSWORD: ${{ secrets.FTPS_PASSWORD }}\n";

  expect(findWorkflowProblems(".github/workflows/deploy.yml", text)).toEqual([
    ".github/workflows/deploy.yml: permissions are missing at the top level",
  ]);
});

test("allows write permissions only in single jobs", () => {
  const file = ".github/workflows/release.yml";
  const job = "jobs:\n  a:\n    permissions:\n      contents: write\n";

  expect(findWorkflowProblems(file, `permissions: {}\n${job}`)).toEqual([]);
  expect(
    findWorkflowProblems(file, `permissions:\n  contents: write\n`),
  ).toHaveLength(1);
  const commented = "permissions:\n  # Comment\n\n  contents: write\n";
  expect(findWorkflowProblems(file, commented)).toHaveLength(1);
});
