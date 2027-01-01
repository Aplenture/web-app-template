import { expect, test } from "vitest";
import {
  findMergedBranches,
  findNameProblem,
  needsVersion,
  nextBranch,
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
  expect(findNameProblem({ name, since: 1 }, [])).toContain("must look like");
});

test("rejects only the later of two branches with the same number", () => {
  const first = { name: "1.3.1-menu", since: 10 };
  const second = { name: "1.3.1-login", since: 20 };
  const both = [first, second, { name: "1.4.1-other", since: 1 }];

  expect(findNameProblem(first, both)).toBeUndefined();
  expect(findNameProblem(second, both)).toContain("1.3.1-menu");
});

test("a branch that is merged and continues keeps its number", () => {
  const merged = { name: "1.3.1-login", since: 0 };
  const other = { name: "1.3.1-menu", since: 10 };

  expect(
    findNameProblem({ ...merged, since: 20 }, [merged, other]),
  ).toBeUndefined();
  expect(findNameProblem(other, [merged, other])).toContain("1.3.1-login");
});

test("rejects exactly one of two branches that started in the same second", () => {
  const branches = ["1.3.1-menu", "1.3.1-login"].map((name) => ({
    name,
    since: Infinity,
  }));

  expect(
    branches.filter((branch) => findNameProblem(branch, branches)),
  ).toHaveLength(1);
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
