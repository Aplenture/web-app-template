import { randomBytes } from "node:crypto";
import { expect, test } from "vitest";
import { findForeignRequests, firstLoadSize } from "./build-rules.ts";

function build(files: Record<string, string | Buffer>) {
  return new Map(
    Object.entries(files).map(([name, content]) => [
      name,
      Buffer.from(content),
    ]),
  );
}

test.each([
  ["index.html", '<script src="https://cdn.example/x.js"></script>'],
  ["index.html", '<link rel="stylesheet" href="https://cdn.example/x.css">'],
  ["index.html", "<img alt='' src=//cdn.example/x.png>"],
  ["style.css", "body{background:url(https://cdn.example/x.png)}"],
  ["style.css", '@import"https://cdn.example/x.css";'],
  ["main.js", "fetch(`https://api.example/x`)"],
  ["main.js", 'request.open("GET","https://api.example/x")'],
  ["main.js", 'import"https://cdn.example/x.js"'],
  ["main.js", 'import("https://cdn.example/x.js")'],
  ["main.js", "image.src=`https://cdn.example/x.png`"],
])("finds a request to another website in %s: %s", (file, content) => {
  expect(findForeignRequests(build({ [file]: content }))).toHaveLength(1);
});

test("allows links and namespaces", () => {
  const files = build({
    "index.html":
      '<link rel="canonical" href="https://example.com"><a href="https://example.com">Link</a><script src="./assets/x.js"></script>',
    "image.svg": '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    "main.js":
      'document.createElementNS("http://www.w3.org/2000/svg","svg");open("https://example.com")',
  });

  expect(findForeignRequests(files)).toEqual([]);
});

test("the first load includes everything except files that load on demand", () => {
  const size = firstLoadSize(
    build({
      "index.html":
        '<script src="./assets/main.js"></script><link href="./assets/style.css">',
      "assets/main.js": 'import"./shared.js";import("./later.js")',
      "assets/shared.js": randomBytes(1000),
      "assets/later.js": randomBytes(1000),
      "assets/style.css": "body{background:url(./image.png)}",
      "assets/image.png": randomBytes(1000),
      "LICENSE-TEMPLATE.txt": randomBytes(1000),
    }),
  );

  expect(size).toBeGreaterThan(2000);
  expect(size).toBeLessThan(3000);
});
