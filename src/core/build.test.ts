import { expect, test } from "vitest";
import { withDevMode } from "./build.ts";

const website = "https://example.com/folder";

test.each([
  ["/main/", "/main/?dev"],
  ["/main/index.html", "/main/index.html?dev"],
  ["/branches/1.3.1-login/", "/branches/1.3.1-login/?dev"],
  ["/main/?level=2#top", "/main/?level=2&dev#top"],
])("%s starts as %s", (address, expected) => {
  expect(withDevMode(website + address)).toBe(website + expected);
});

test.each([
  "/main/?dev",
  "/main/?dev&level=2",
  "/main/?level=a%20b&dev",
  "/releases/1.3.0/",
  "/releases/1.3.0/?level=2",
  "/",
])("%s stays as it is", (address) => {
  expect(withDevMode(website + address)).toBe(website + address);
});
