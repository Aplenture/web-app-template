/** The rules for bringing a project to a newer version of the template. */
import { templateOnlyFiles } from "./setup-rules.ts";

type Json = Record<string, unknown>;

/** These values always belong to the project. */
const ownValues = ["name", "version", "license"];

/**
 * Returns where a project keeps a file of the template. Nothing means that an update leaves the file
 * alone, because it belongs to the project or only to the template repository.
 */
export function projectPath(file: string): string | undefined {
  const isProjectFile =
    /^(src\/app\/|src\/texts\/app\/|(app\.config\.ts|CLAUDE\.md|README\.md)$)/u;
  // npm creates this file again, because nobody can merge it.
  if (
    isProjectFile.test(file) ||
    isTemplateOnly(file) ||
    file === "package-lock.json"
  )
    return undefined;
  return file === "LICENSE" ? "LICENSE-TEMPLATE" : file;
}

/** The setup removes these files from every project. */
export function isTemplateOnly(file: string): boolean {
  return templateOnlyFiles.some(
    (only) => file === only || file.startsWith(`${only}/`),
  );
}

/** Projects may adapt the texts of the landing page and the short config files in the top folder. */
export function belongsToTemplate(file: string): boolean {
  if (/^src\/(app|texts)\//u.test(file)) return false;
  return (
    file.includes("/") || ["REVIEW.md", "TEMPLATE_CHANGES.md"].includes(file)
  );
}

/** Docs that every project gets from the template. Docs that a project adds are not in this list. */
export function isTemplateDoc(file: string): boolean {
  return /^(REVIEW\.md$|docs\/(architecture|setup)\.md$|\.claude\/(rules\/template|skills\/(finish-branch|update-template))\/)/u.test(
    file,
  );
}

/**
 * Prepares package.json for a merge by Git. Git alone reports a conflict as soon as both sides change
 * neighboring lines, such as two packages in the list. So this merges every value on its own. The
 * difference between "before" and "after" is what the project still needs, and Git finds a conflict
 * only where both sides have changed the same value.
 */
export function mergePackage(
  base: string,
  project: string,
  template: string,
): { before: string; after: string } {
  const old: Json = JSON.parse(base);
  const next: Json = JSON.parse(template);
  for (const key of ownValues) {
    delete next[key];
    if (key in old) next[key] = old[key];
  }
  const { before, after } = mergeValues(old, JSON.parse(project), next);
  const indentation = /^[ \t]+/mu.exec(project)?.[0];
  return {
    before: `${JSON.stringify(before, null, indentation)}\n`,
    after: `${JSON.stringify(after, null, indentation)}\n`,
  };
}

function mergeValues(base: Json, project: Json, template: Json) {
  const before: Json = {};
  const after: Json = {};
  for (const key of mergeKeys(Object.keys(project), Object.keys(template))) {
    const [old, own, next] = [base[key], project[key], template[key]];
    if (isJson(own) && isJson(next)) {
      const merged = mergeValues(isJson(old) ? old : {}, own, next);
      before[key] = merged.before;
      after[key] = merged.after;
    } else {
      const isUnchanged = isSame(next, old) || isSame(next, own);
      const isConflict = !isUnchanged && !isSame(own, old);
      // JSON leaves out values that are undefined.
      before[key] = isConflict ? old : own;
      after[key] = isUnchanged ? own : next;
    }
  }
  return { before, after };
}

/** Keeps the order of the project and puts every new key behind the one it follows in the template. */
function mergeKeys(project: string[], template: string[]): string[] {
  const keys = [...project];
  for (const [index, key] of template.entries()) {
    if (keys.includes(key)) continue;
    const previous = template[index - 1];
    keys.splice(
      previous === undefined ? 0 : keys.indexOf(previous) + 1,
      0,
      key,
    );
  }
  return keys;
}

function isSame(one: unknown, other: unknown): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

function isJson(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Returns the entries that are new in TEMPLATE_CHANGES.md, oldest first. */
export function findNewSteps(before: string, after: string): string[] {
  const known = new Set(listSteps(before));
  return listSteps(after)
    .filter((step) => !known.has(step))
    .toReversed();
}

/** Every entry is an item of a list. The comment before them contains only an example. */
function listSteps(text: string): string[] {
  return text
    .slice(text.indexOf("-->"))
    .split(/^(?=- )/mu)
    .slice(1)
    .map((step) => step.trim());
}

/** Compares two versions by number, so that 1.10.0 is newer than 1.9.0. */
export function isNewer(version: string, than: string): boolean {
  return version.localeCompare(than, "en", { numeric: true }) > 0;
}
