import { expect, test } from "vitest";
import {
  findMergedBranches,
  findEarlierBranch,
  findFormProblem,
  findReleaseProblem,
  findSameNumber,
  needsVersion,
  nextBranch,
  setVersion,
  shownVersion,
  topicOf,
} from "./version-rules.ts";

test.each([
  ["v1.3.0", "1.3.0"],
  ["main", "1.3.0+428"],
  ["1.3.1-login", "1.3.1+428"],
  ["dependabot/npm/vite", undefined],
  ["v1.3", undefined],
])("shows the version of %s", (ref, version) => {
  expect(shownVersion(ref, "1.3.0", 428)).toBe(version);
});

test("takes the highest number since the last release and adds one", () => {
  const used = ["1.3.9-old", "1.4.2-login", "1.4.10-menu", "claude/1.4.50-x"];

  expect(nextBranch("New menu", "1.4.0", used)).toBe("1.4.11-new-menu");
  expect(nextBranch("login", "1.5.0", used)).toBe("1.5.1-login");
  expect(nextBranch("login", "1.0.0", ["11.0.7-login"])).toBe("1.0.1-login");
});

test("turns every topic into a valid name", () => {
  expect(nextBranch(" Men\u00fc: \u00d6ffnen! ", "0.0.0", [])).toBe(
    "0.0.1-menu-offnen",
  );
  expect(() => nextBranch("!?", "0.0.0", [])).toThrow("letters or digits");
});

test("finds the names of merged branches", () => {
  expect(
    findMergedBranches([
      "Merge pull request #12 from Owner/1.3.1-login",
      "Merge branch '1.3.2-menu' into 1.3.3-play",
      "Merge pull request #1 from Owner/claude/thread",
      "Undo 1.3.7-other",
    ]),
  ).toEqual(["1.3.1-login", "1.3.2-menu", "1.3.3-play"]);
});

test.each([
  "login",
  "1.3-login",
  "1.3.0-login",
  "1.03.1-login",
  "1.3.1",
  "1.3.1-Login",
  "1.3.1-login-",
  "claude/1.3.1-login",
])("rejects the name %s", (name) => {
  expect(findFormProblem(name)).toContain("must look like");
});

test("finds branches with the same number", () => {
  const others = ["1.3.1-login", "1.3.1-menu", "1.3.11-x", "1.4.1-x", "1.3.1"];

  expect(findFormProblem("1.3.1-login")).toBeUndefined();
  expect(findSameNumber("1.3.1-login", others)).toEqual(["1.3.1-menu"]);
});

test("only the first of several branches may keep the number", () => {
  const menu = { name: "1.3.1-menu", since: 10 };
  const login = { name: "1.3.1-login", since: 20 };
  const play = { name: "1.3.1-play", since: 20 };

  expect(findEarlierBranch(menu, [login, play])).toBeUndefined();
  expect(findEarlierBranch(login, [play, menu])).toBe("1.3.1-menu");
  expect(findEarlierBranch(login, [play])).toBeUndefined();
  expect(findEarlierBranch(play, [login])).toBe("1.3.1-login");
});

test("skips branches that have no version", () => {
  const names = ["main", "deploy-state", "dependabot/npm/vite", "claude/x"];

  expect(names.filter(needsVersion)).toEqual(["claude/x"]);
});

test("keeps the topic when a branch gets a new name", () => {
  expect(topicOf("1.3.1-login")).toBe("login");
  expect(topicOf("claude/Project-thread")).toBe("project-thread");
  expect(topicOf("3d-view")).toBe("3d-view");
  expect(topicOf("1.3.1")).toBe("branch");
});

test("a release raises the minor or the major version by one", () => {
  expect(findReleaseProblem("1.4.0", "1.3.0")).toBeUndefined();
  expect(findReleaseProblem("2.0.0", "1.3.0")).toBeUndefined();
  expect(findReleaseProblem("0.10.0", "0.9.0")).toBeUndefined();
});

test.each(["", "1.3.0", "1.3.1", "1.5.0", "2.1.0", "3.0.0", "v1.4.0", "1.4"])(
  "refuses the release %j after 1.3.0",
  (version) => {
    expect(findReleaseProblem(version, "1.3.0")).toContain("1.4.0 or 2.0.0");
  },
);

test("changes only the version of the project itself", () => {
  const before = { name: "app", version: "1.3.0" };
  const after = { name: "app", version: "1.4.0" };
  const packages = { "": before, "node_modules/a": before };

  expect(JSON.parse(setVersion(JSON.stringify(before), "1.4.0"))).toEqual(
    after,
  );
  expect(
    JSON.parse(setVersion(JSON.stringify({ ...before, packages }), "1.4.0")),
  ).toEqual({ ...after, packages: { ...packages, "": after } });
});

test.each(["  ", "    ", "\t"])("keeps the indentation %j", (indentation) => {
  const text = (version: string) =>
    `${JSON.stringify({ name: "app", version }, null, indentation)}\n`;

  // Otherwise the check of the formatting would stop every release of such a project.
  expect(setVersion(text("1.3.0"), "1.4.0")).toBe(text("1.4.0"));
});
