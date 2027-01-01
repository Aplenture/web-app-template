import { expect, test } from "vitest";
import { pullRequestLink } from "./pull-request-rules.ts";

const remote = "https://github.com/owner/my.app";

test("fills in title and description", () => {
  const link = pullRequestLink(
    remote,
    "1.3.1-login",
    "Add login & logout\n\n- **New:** login (#1)\n",
  );
  const url = new URL(link);

  expect(url.origin + url.pathname).toBe(
    "https://github.com/owner/my.app/compare/main...1.3.1-login",
  );
  expect(url.searchParams.get("title")).toBe("Add login & logout");
  expect(url.searchParams.get("body")).toBe("- **New:** login (#1)");
  expect(link).not.toMatch(/[()*\s]/u);
});

test.each([
  "git@github.com:owner/my.app.git",
  "ssh://git@github.com/owner/my.app.git",
  "ssh://git@ssh.github.com:443/owner/my.app.git",
  "https://github.com/owner/my.app/",
])("understands the address %s", (address) => {
  expect(pullRequestLink(address, "a", "Title\n\nText")).toContain(
    "https://github.com/owner/my.app/compare/",
  );
});

test.each([
  ["another website", "https://example.com/owner/app", "Title\n\nText"],
  ["a similar name", "https://notgithub.com/owner/app", "Title\n\nText"],
  ["a missing description", remote, "Title\n"],
  ["a text that is too long", remote, `Title\n\n${"a".repeat(8000)}`],
])("refuses %s", (_name, address, text) => {
  expect(() => pullRequestLink(address, "a", text)).toThrow(/./u);
});
