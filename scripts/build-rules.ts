/** Rules for the finished builds. A build is a map from relative file names to contents. */
import path from "node:path";
import { gzipSync } from "node:zlib";

export type Build = ReadonlyMap<string, Buffer>;

const address = String.raw`(?:https?:|wss?:)?\/\/[^\s"'\x60)>]+`;
const justALink = String.raw`a\b|area\b|link\b[^>]*\brel=["']?(?:canonical|alternate|author|license)\b`;
const loadsFromElsewhere = [
  // HTML: a link for visitors or search engines is fine, a file that the page loads is not.
  String.raw`<(?!${justALink})[a-z][^>]*\s(?:src|srcset|href|data|poster)=["']?${address}`,
  // CSS.
  String.raw`(?:url\(\s*["']?|@import\s*["'])${address}`,
  // JavaScript.
  String.raw`\b(?:import|fetch|importScripts|Worker|WebSocket|EventSource|sendBeacon|Audio)\(\s*["'\x60]${address}`,
  String.raw`\.open\(\s*["'\x60][A-Z]+["'\x60],\s*["'\x60]${address}`,
  String.raw`(?<!@)\b(?:from|import)\s*["']${address}`,
  String.raw`\.(?:src|srcset)\s*=\s*["'\x60]${address}`,
].map((pattern) => new RegExp(pattern, "giu"));

/** The browser tests watch all requests as well, which covers addresses composed at run time. */
export function findForeignRequests(build: Build): string[] {
  return [...build]
    .filter(([file]) => /\.(html|css|js|svg)$/u.test(file))
    .flatMap(([file, content]) =>
      loadsFromElsewhere.flatMap((pattern) =>
        [...content.toString("utf8").matchAll(pattern)].map(
          ([match]) =>
            `${file} loads from another website: ${match.slice(0, 200)}`,
        ),
      ),
    );
}

/** The compressed size of index.html and everything the browser loads because of it, in bytes. */
export function firstLoadSize(build: Build): number {
  const pending = ["index.html"];
  const loaded = new Set<string>();
  let size = 0;
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    const content = build.get(file);
    if (!content || loaded.has(file)) continue;
    loaded.add(file);
    size += gzipSync(content).length;
    pending.push(...referencedFiles(file, content.toString("utf8")));
  }
  return size;
}

function referencedFiles(file: string, text: string): string[] {
  const patterns: Record<string, RegExp> = {
    ".html": /\s(?:src|href)=["']([^"']+)/gu,
    ".css": /url\(\s*["']?([^"')]+)/gu,
    // Static imports only. Files that load on demand are not part of the first load.
    ".js": /\b(?:from|import)\s*["']([^"']+)/gu,
  };
  const pattern = patterns[path.extname(file)];
  if (!pattern) return [];
  return [...text.matchAll(pattern)].map(([, reference = ""]) =>
    path.posix.join(path.posix.dirname(file), reference),
  );
}
