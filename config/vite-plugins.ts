import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { normalizePath, type Plugin, type PreviewServer } from "vite";
import type { Versions } from "../src/landing/versions.ts";

const preloadHelperId = "\0vite/preload-helper.js";
/** Vite calls the second function when the build moves the first use of a file into the import. */
const preloadHelper = `
export const __vitePreload = (load) => load();
export const __vitePreloadThunk = (load) => load().then((use) => use());
`;

/** Replaces %PROJECT_NAME% in the HTML pages. */
export function projectName(name: string): Plugin {
  const escaped = name
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
  return {
    name: "template:project-name",
    transformIndexHtml: (html) =>
      html.replaceAll("%PROJECT_NAME%", () => escaped),
  };
}

/** Makes the background picture of the project available in style sheets as url("background"). */
export function background(repository: string, file: string): Plugin {
  const picture = normalizePath(path.join(repository, file));
  if (!existsSync(picture))
    throw new Error(`app.config.ts: the background "${file}" does not exist`);
  return {
    name: "template:background",
    config: () => ({
      resolve: { alias: [{ find: /^background$/u, replacement: picture }] },
    }),
  };
}

/**
 * Adds src/core/dev-mode.ts to the page. The development server has no builds and does not need it.
 * It has to come before contentSecurityPolicy, whose line must be the first in the page.
 */
export function devMode(repository: string): Plugin {
  // Vite writes paths with "/" on every system.
  const file = normalizePath(path.join(repository, "src/core/dev-mode.ts"));
  return {
    name: "template:dev-mode",
    apply: "build",
    // As a script in the HTML page, it would become part of the code of the app. Files that the app
    // shares with code it loads on demand would then run first.
    buildStart() {
      this.emitFile({ type: "chunk", id: file, name: "dev-mode" });
    },
    transformIndexHtml(_html, { bundle = {} }) {
      const script = Object.values(bundle).find(
        (output) => output.type === "chunk" && output.facadeModuleId === file,
      );
      if (!script) throw new Error("The build has no file for dev-mode.ts.");
      return [
        {
          tag: "script",
          attrs: { type: "module", src: `./${script.fileName}` },
          injectTo: "head-prepend",
        },
      ];
    },
  };
}

/** Asks search engines not to list an app build. Only the landing page may appear there. */
export function noIndex(): Plugin {
  return {
    name: "template:no-index",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { name: "robots", content: "noindex" },
        injectTo: "head",
      },
    ],
  };
}

/**
 * Lets the browser block everything that does not come from the own website, and code inside the
 * page. It is only in the builds, because the development server of Vite needs such code.
 */
export function contentSecurityPolicy(servers: readonly string[]): Plugin {
  const invalid = servers.find((server) => !isServerAddress(server));
  if (invalid !== undefined) {
    throw new Error(
      `app.config.ts: "${invalid}" must look like https://api.example.com, without a path`,
    );
  }
  const content = [
    "default-src 'self'",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    ["connect-src 'self'", ...servers].join(" "),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");
  return {
    name: "template:content-security-policy",
    apply: "build",
    // It applies only to what follows in the page, so it has to be first.
    transformIndexHtml(html) {
      // Without this tag, Vite may put the line into the body, where browsers ignore it.
      if (!/<head[\s>]/iu.test(html))
        throw new Error("The HTML page needs a <head> tag.");
      return [
        {
          tag: "meta",
          attrs: { "http-equiv": "Content-Security-Policy", content },
          injectTo: "head-prepend",
        },
      ];
    },
  };
}

function isServerAddress(server: string): boolean {
  return /^(https|wss):\/\/[a-z\d.-]+(:\d+)?$/u.test(server);
}

/**
 * Vite adds about 2 kB of its own code to a build that loads files on demand. Production code must
 * not contain third-party code, so two lines of the template take its place.
 */
export function ownPreloadHelper(): Plugin {
  return {
    name: "template:own-preload-helper",
    apply: "build",
    enforce: "pre",
    load: (id) => (id === preloadHelperId ? preloadHelper : undefined),
  };
}

/**
 * Fails the build if it contains a file that does not come from the repository. It needs the build
 * option "assetsInlineLimit: 0", because Vite does not report where inlined assets come from.
 */
export function ownCodeOnly(repository: string): Plugin {
  return {
    name: "template:own-code-only",
    apply: "build",
    enforce: "pre",
    // Style sheets that another one imports never become modules, so this must not happen.
    transform(code, id) {
      const problem = findStyleProblem(code, id);
      if (problem !== undefined) this.error(problem);
      if (/\bnew\s+URL\([^)]*[?&]inline\b/u.test(code))
        this.error(inlineProblem);
    },
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        if (/[?&]inline\b/u.test(html)) throw new Error(inlineProblem);
      },
    },
    generateBundle(_options, bundle) {
      const { root } = this.environment.config;
      // Only the finished files list assets and helper code of the bundler, but not unused modules.
      const finished = Object.values(bundle).flatMap((file) =>
        file.type === "chunk"
          ? file.moduleIds
          : file.originalFileNames.map((name) => path.resolve(root, name)),
      );
      const foreign = [
        ...new Set([...this.getModuleIds(), ...finished]),
      ].filter((id) => id !== preloadHelperId && !isOwnFile(id, repository));
      if (foreign.length > 0) {
        const list = foreign.map((id) => id.replace("\0", "")).join("\n  ");
        this.error(
          `The build contains code that is not from this repository:\n  ${list}`,
        );
      }
    },
  };
}

const inlineProblem =
  "An inlined file is not checked for third-party code. Remove the word inline from its address.";

function findStyleProblem(code: string, id: string): string | undefined {
  const ending =
    /\.(css|pcss|postcss|sss|scss|sass|less|styl|stylus)(\?|$)/u.exec(id)?.[1];
  if (ending === undefined) return undefined;
  if (ending !== "css")
    return `Only .css is checked for third-party code, not .${ending}`;
  const style = code.replaceAll(/\/\*.*?\*\//gsu, "");
  if (
    /@import\b|:import\b|(@value|\bcomposes\s*:)[^;}]*\bfrom\b/iu.test(style)
  ) {
    return "An imported style sheet is not checked for third-party code. Link it in the HTML page.";
  }
  return /[?&]inline\b/u.test(style) ? inlineProblem : undefined;
}

function isOwnFile(id: string, repository: string): boolean {
  const relative = path.relative(repository, id);
  const outside = relative.startsWith("..") || path.isAbsolute(relative);
  return (
    !id.startsWith("\0") &&
    !outside &&
    !relative.split(path.sep).includes("node_modules")
  );
}

/** Adds the license of the template to the website, because MIT requires it in every copy. */
export function templateLicense(repository: string): Plugin {
  return {
    name: "template:license",
    apply: "build",
    generateBundle() {
      // A project keeps the license of the template under this name, next to a license of its own.
      const renamed = path.join(repository, "LICENSE-TEMPLATE");
      const file = existsSync(renamed)
        ? renamed
        : path.join(repository, "LICENSE");
      const source = readFileSync(file, "utf8");
      this.emitFile({
        type: "asset",
        fileName: "LICENSE-TEMPLATE.txt",
        source,
      });
    },
  };
}

/**
 * Answers requests for versions.json with an example, because only the deploy writes the real file.
 * It works in the development server and in the browser tests, and never reaches a build.
 */
export function exampleVersions(versions: Versions): Plugin {
  const addTo = (server: Pick<PreviewServer, "middlewares">) => {
    server.middlewares.use("/versions.json", (_request, response) => {
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify(versions));
    });
  };
  return {
    name: "template:example-versions",
    configureServer: addTo,
    configurePreviewServer: addTo,
  };
}
