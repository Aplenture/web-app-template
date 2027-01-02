/** Finds commands, files and links in the docs that do not exist. */
import path from "node:path";

export interface Repository {
  /** The path of every file, relative to the top folder. */
  readonly files: readonly string[];
  /** The names of all npm scripts. */
  readonly scripts: readonly string[];
  readonly read: (file: string) => string;
}

/** A list of changes names files of the past, which may be gone. */
const history = /(^|\/)[^/]*change(s|log)\.md$/iu;

const codeBlock = /^[ \t]*(```|~~~).*\n[\s\S]*?^[ \t]*\1.*$/gmu;
const codeSpan = /(`+)((?:[^`\n]|\n(?!\s*\n))+)\1/gu;

export function findDeadReferences(
  doc: string,
  repository: Repository,
): string[] {
  if (!doc.endsWith(".md") || history.test(doc)) return [];
  const text = repository.read(doc);
  const prose = text.replaceAll(codeBlock, "");
  const spans = [...prose.matchAll(codeSpan)].map(([, , code = ""]) => code);
  const code = [...(text.match(codeBlock) ?? []), ...spans].join("\n");

  return [
    ...findDeadCommands(code, repository),
    ...findDeadPaths(spans, repository),
    ...findDeadLinks(doc, prose.replaceAll(codeSpan, ""), repository),
  ].map((problem) => `${doc}: ${problem}`);
}

function findDeadCommands(code: string, { scripts }: Repository): string[] {
  // A name with a placeholder, such as "build:<name>", stands for several scripts.
  return [...code.matchAll(/\bnpm run ([\w:][\w:.-]*)(?![\w:.<{*-])/gu)]
    .map(([, script = ""]) => script)
    .filter((script) => !scripts.includes(script))
    .map((script) => `"npm run ${script}" is not in package.json`);
}

/**
 * Checks only paths that start with a folder of the repository. Others, such as "main/", can be a
 * place on the website, and a file name alone can be an example.
 */
function findDeadPaths(
  spans: readonly string[],
  { files }: Repository,
): string[] {
  return spans
    .filter((span) => /^[\w.-]+\/[\w./-]*$/u.test(span))
    .filter((span) => exists(`${span.split("/")[0]}/`, files))
    .filter((span) => !exists(span, files))
    .map((span) => `"${span}" does not exist`);
}

function findDeadLinks(
  doc: string,
  prose: string,
  { files, read }: Repository,
): string[] {
  return [...prose.matchAll(/\]\(\s*<?([^)\s>]+)/gu)]
    .map(([, link = ""]) => link)
    .filter((link) => !/^([a-z][a-z\d+.-]*:|\/\/)/iu.test(link))
    .filter((link) => {
      const [address = "", anchor] = link.split("#");
      const target = resolveLink(doc, decodeURI(address));
      // Such a link leads to another page of GitHub, for example "../../releases".
      if (target.startsWith("../")) return false;
      if (!exists(target, files)) return true;
      if (anchor === undefined || !target.endsWith(".md")) return false;
      return !hasHeading(read(target), decodeURI(anchor));
    })
    .map((link) => `the link "${link}" leads nowhere`);
}

function resolveLink(doc: string, address: string): string {
  if (address === "") return doc;
  return address.startsWith("/")
    ? path.posix.normalize(address.slice(1))
    : path.posix.join(path.posix.dirname(doc), address);
}

function exists(target: string, files: readonly string[]): boolean {
  const folder = target.endsWith("/") ? target : `${target}/`;
  return (
    target === "." ||
    files.some((file) => file === target || file.startsWith(folder))
  );
}

/** GitHub makes the anchor from the text of the heading, and numbers headings with the same text. */
function hasHeading(text: string, anchor: string): boolean {
  const anchors = [
    ...text.replaceAll(codeBlock, "").matchAll(/^#{1,6}\s+(.+)$/gmu),
  ].map(([, heading = ""]) =>
    heading
      .trim()
      .toLowerCase()
      .replaceAll(/\]\([^)]*\)/gu, "")
      .replaceAll(/[^\p{L}\p{N}\s_-]/gu, "")
      .replaceAll(/\s/gu, "-"),
  );
  return (
    anchors.includes(anchor) || anchors.includes(anchor.replace(/-\d+$/u, ""))
  );
}
