import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "vite";
import { expect, test } from "vitest";
import {
  background,
  contentSecurityPolicy,
  devMode,
  noIndex,
  ownCodeOnly,
  ownPreloadHelper,
  projectName,
} from "./vite-plugins.ts";

/** Builds a small website from files in a temporary folder. */
async function buildSite(files: Record<string, string>) {
  const root = realpathSync(
    mkdtempSync(path.join(tmpdir(), "template-build-")),
  );
  const page =
    '<head></head><script type="module" src="./main.js"></script><link rel="stylesheet" href="./a.css">';
  const site = {
    "index.html": page,
    "main.js": "",
    "a.css": "",
    "src/core/dev-mode.ts": "",
    ...files,
  };
  for (const [name, content] of Object.entries(site)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), content);
  }
  const result = await build({
    root,
    base: "./",
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      assetsInlineLimit: 0,
      modulePreload: { polyfill: false },
      cssCodeSplit: false,
    },
    worker: { format: "es", plugins: () => [ownCodeOnly(root)] },
    plugins: [
      projectName('A & "B"'),
      noIndex(),
      devMode(root),
      contentSecurityPolicy(["https://api.example.com"]),
      ownPreloadHelper(),
      ownCodeOnly(root),
    ],
  });
  const content = (ending: string) =>
    [result]
      .flat()
      .flatMap((item) => ("output" in item ? item.output : []))
      .filter((file) => file.fileName.endsWith(ending))
      .map((file) =>
        file.type === "chunk" ? file.code : file.source.toString(),
      )
      .join("\n");
  return {
    html: content(".html"),
    css: content(".css"),
    javascript: content(".js"),
  };
}

const library = {
  "node_modules/library/package.json":
    '{ "name": "library", "main": "index.js" }',
  "node_modules/library/index.js": "export const value = 1;",
  "node_modules/library/style.css": "b{color:red}",
  "node_modules/library/image.svg": "<svg/>",
};

test("fills in the project name and the line for search engines", async () => {
  const { html } = await buildSite({
    "index.html": "<head><title>%PROJECT_NAME%</title></head>",
    "main.js": "",
  });

  expect(html).toContain("<title>A &amp; &quot;B&quot;</title>");
  expect(html).toContain('<meta name="robots" content="noindex">');
});

test("puts the content security policy before everything that it has to cover", async () => {
  const { html } = await buildSite({
    "index.html":
      '<head><script type="module" src="./main.js"></script></head>',
    "main.js": "console.log(1);",
  });

  expect(html).toContain("connect-src &#39;self&#39; https://api.example.com;");
  expect(html.indexOf("Content-Security-Policy")).toBeLessThan(
    html.indexOf("<script"),
  );
});

test("runs the code for ?dev before any file of the app", async () => {
  const { html } = await buildSite({
    "src/core/dev-mode.ts": "console.log(0);",
    "main.js": 'import "./shared.js"; import("./later.js");',
    "later.js": 'import "./shared.js"; console.log(2);',
    "shared.js": "console.log(1);",
  });
  const scripts = [...html.matchAll(/<script[^>]*src="([^"]*)"/gu)];

  expect(scripts.map(([, file]) => file)).toEqual([
    expect.stringMatching(/^\.\/assets\/dev-mode-/u),
    expect.stringMatching(/^\.\/assets\/index-/u),
  ]);
});

test("refuses a page without a head", async () => {
  await expect(
    buildSite({ "index.html": "<header>Hello</header>" }),
  ).rejects.toThrow("needs a <head>");
});

test.each([
  "https://api.example.com/path",
  "http://api.example.com",
  "https://*",
  "https://a.example; script-src *",
  "api.example.com",
])("refuses the server address %s", (server) => {
  expect(() => contentSecurityPolicy([server])).toThrow("must look like");
});

test("loads files on demand without code from Vite", async () => {
  const { html, css, javascript } = await buildSite({
    "main.js": 'import("./later.js").then((later) => console.log(later.text));',
    "later.js": 'import "./later.css"; export const text = "later";',
    "later.css": "b{color:red}",
  });

  expect(javascript).toContain("import(`./later");
  expect(javascript).not.toContain("modulepreload");
  // Styles of files that load on demand are in the one style sheet that the page links.
  expect(html).toContain('rel="stylesheet"');
  expect(css).toContain("color:red");
  expect(javascript.length).toBeLessThan(300);
});

test("accepts pictures of the repository", async () => {
  const { css } = await buildSite({
    "a.css": "b{background:url(./own.svg)}",
    "own.svg": "<svg/>",
  });

  expect(css).toMatch(/url\(\.?\/?own-.*\.svg\)/u);
});

test.each([
  [
    "a package",
    { "main.js": 'import { value } from "library"; console.log(value);' },
  ],
  [
    "a package in a worker",
    {
      "main.js":
        'new Worker(new URL("./worker.js", import.meta.url), { type: "module" });',
      "worker.js": 'import { value } from "library"; postMessage(value);',
    },
  ],
  ["a style sheet of a package", { "main.js": 'import "library/style.css";' }],
  ["an imported style sheet", { "a.css": '@import "library/style.css";' }],
  [
    "a picture of a package",
    { "a.css": "b{background:url(library/image.svg)}" },
  ],
  [
    "an inlined picture",
    { "a.css": "b{background:url(library/image.svg?inline)}" },
  ],
  [
    "a style sheet of another type",
    {
      "index.html": '<head></head><link rel="stylesheet" href="./a.pcss">',
      "a.pcss": "",
    },
  ],
  [
    "a picture in the page",
    {
      "index.html": '<head></head><img src="./node_modules/library/image.svg">',
    },
  ],
  [
    "a picture by address",
    {
      "main.js":
        'console.log(new URL("./node_modules/library/image.svg", import.meta.url).href);',
    },
  ],
  [
    "a picture by path",
    { "a.css": "b{background:url(./node_modules/library/image.svg)}" },
  ],
  [
    "an inlined picture with options",
    { "a.css": "b{background:url(library/image.svg?x&inline)}" },
  ],
  [
    "an inlined picture set",
    { "a.css": 'b{background:image-set("library/image.svg?inline" 1x)}' },
  ],
  [
    "an inlined picture in the page",
    {
      "index.html":
        '<head></head><img src="./node_modules/library/image.svg?inline">',
    },
  ],
  [
    "an inlined picture by address",
    {
      "main.js":
        'console.log(new URL("./node_modules/library/image.svg?inline", import.meta.url));',
    },
  ],
  [
    "an imported style value",
    {
      "main.js": 'import "./m.module.css";',
      "m.module.css": '@value x from "library/style.css";',
    },
  ],
  [
    "helper code of the bundler",
    {
      "main.js": 'import x from "./old.js"; console.log(x);',
      "old.js": "module.exports = 1;",
    },
  ],
])("refuses %s", async (_name, files) => {
  await expect(buildSite({ ...library, ...files })).rejects.toThrow(
    /not from this repository|checked for third-party/u,
  );
});

test("names a background picture that does not exist", () => {
  expect(() => background(".", "missing.svg")).toThrow(
    '"missing.svg" does not exist',
  );
});
