/** The changes that turn a copy of the template into a project. */
import { findForeignLetters } from "./repository-rules.ts";

/** Files that only the template repository needs. */
export const templateOnlyFiles = [
  "scripts/template-test.ts",
  ".claude/rules/maintainer.md",
  ".claude/skills/new-project",
  ".github/dependabot.yml",
  ".github/workflows/template-test.yml",
  "scripts/deploy-plan.test.ts",
  "scripts/deploy-upload.test.ts",
  "scripts/ftps-test-server.ts",
];

/** Returns a reason if the name cannot be used. */
export function findNameProblem(name: string): string | undefined {
  if (!/[a-z\d]/iu.test(name))
    return "The name needs at least one letter or digit";
  if (/\p{Cc}/u.test(name)) return "The name must be a single line";
  return findForeignLetters("The name", name)[0];
}

/** Sets the name in app.config.ts and leaves everything else as it is. */
export function renameApp(config: string, name: string): string {
  const pattern = /^(\s*name:\s*)(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/mu;
  if (!pattern.test(config)) throw new Error("app.config.ts has no name");
  return config.replace(
    pattern,
    (_match, start: string) => start + JSON.stringify(name),
  );
}

/** The title is the only line of the README.md that names the template. */
export function renameReadme(readme: string, name: string): string {
  return readme.replace(/^# .*/u, () => `# ${name}`);
}

/**
 * Package.json and package-lock.json get the name of the project and start at version 0.0.0. The
 * license of the template does not apply to the app, so the project owner has to choose one.
 */
export function resetPackage(json: string, name: string): string {
  const content: Record<string, unknown> = JSON.parse(json);
  reset(content, name);
  const packages = content["packages"];
  if (isRecord(packages) && isRecord(packages[""])) reset(packages[""], name);
  return `${JSON.stringify(content, null, 2)}\n`;
}

function reset(content: Record<string, unknown>, name: string): void {
  content["name"] = packageName(name);
  content["version"] = "0.0.0";
  delete content["license"];
}

function packageName(name: string): string {
  return name
    .toLowerCase()
    .replaceAll(/[^a-z\d]+/gu, "-")
    .replaceAll(/^-|-$/gu, "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
