/** The rules that no ready-made tool checks. Every function returns the problems it found. */

/** Only a file for one language may contain letters such as umlauts. */
export function findForeignLetters(file: string, text: string): string[] {
  if (file.startsWith("src/texts/")) return [];
  return `${file}\n${text}`.split("\n").flatMap((line, index) => {
    const letter = /(?![a-z])\p{L}/iu.exec(line)?.[0];
    return letter
      ? [`${file}:${index}: "${letter}" is not an English letter`]
      : [];
  });
}

const productionFields = [
  "dependencies",
  "optionalDependencies",
  "peerDependencies",
  "bundleDependencies",
  "bundledDependencies",
];

/** Third-party code is allowed only as a dev dependency. */
export function findProductionDependencies(
  packageJson: Record<string, unknown>,
): string[] {
  return productionFields
    .filter((field) => Object.keys(packageJson[field] ?? {}).length > 0)
    .map(
      (field) =>
        `package.json: "${field}" must be empty, use "devDependencies"`,
    );
}

const forbiddenInWorkflows: [RegExp, string][] = [
  [
    /\bpull_request_target\b/u,
    "pull_request_target gives code from strangers access to secrets",
  ],
  [/\bself-hosted\b/u, "self-hosted runners would run code from strangers"],
  [
    /(^|[\s{,])["']?(container|services|image)["']?\s*:/mu,
    "container images are third-party code",
  ],
  [/\bwrite-all\b/u, "write-all gives every permission, name the needed ones"],
  [
    /^permissions:.*(\n([ \t]+.*)?)*?\n[ \t]+.*\bwrite\b|^permissions:.*\bwrite\b/mu,
    "only single jobs may have write permissions",
  ],
];

/** The only workflows with jobs that change something. */
const writingWorkflows = [
  ".github/workflows/deploy.yml",
  ".github/workflows/release.yml",
];

/** Local actions must be in .github, because only that folder is checked. */
const allowedAction =
  /^(\.\/\.github\/(?!.*\.\.)[\w./-]+|(actions|github)\/[\w./-]+@[\da-f]{40})$/u;

/** Checks a file of GitHub Actions for everything that could expose the FTPS password. */
export function findWorkflowProblems(file: string, text: string): string[] {
  // Comments at the end of a line stay, because a "#" can also be part of a quoted text.
  const code = text.replaceAll(/^\s*#.*$/gmu, "");
  const problems = forbiddenInWorkflows
    .filter(([pattern]) => pattern.test(code))
    .map(([, reason]) => reason);

  // GitHub fills in an expression even if it stands in a comment of a shell script.
  const usesSecrets =
    /\bsecrets\b/iu.test(code) || /\$\{\{[^}]*\bsecrets\b/iu.test(text);
  if (file !== ".github/workflows/deploy.yml" && usesSecrets) {
    problems.push("only deploy.yml may use secrets");
  }
  if (!writingWorkflows.includes(file) && /:\s*["']?write\b(?!-)/u.test(code)) {
    problems.push("only deploy.yml and release.yml may have write permissions");
  }
  if (file.startsWith(".github/workflows/") && !/^permissions:/mu.test(code)) {
    problems.push("permissions are missing at the top level");
  }
  problems.push(...findForbiddenActions(code));
  return problems.map((problem) => `${file}: ${problem}`);
}

function findForbiddenActions(code: string): string[] {
  return [...code.matchAll(/\buses["']?\s*:\s*("[^"]*"|'[^']*'|[^#,}\n]+)/gu)]
    .map(([, action = ""]) => action.replaceAll(/["']/gu, "").trim())
    .filter((action) => !allowedAction.test(action))
    .map(
      (action) =>
        `${action} must be an action made by GitHub and pinned to a full commit SHA`,
    );
}
