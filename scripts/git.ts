import { execFileSync } from "node:child_process";

/** Options for a commit. GitHub shows commits with this address as made by its own bot. */
export const botAuthor = [
  "-c",
  "user.name=github-actions[bot]",
  "-c",
  "user.email=41898282+github-actions[bot]@users.noreply.github.com",
];

/** Runs Git without a shell, so a name from outside cannot start a command. */
export function git(...args: string[]): string {
  return execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 100_000_000,
  });
}

export function gitWithInput(input: string, ...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", input });
}

export function gitLines(...args: string[]): string[] {
  return git(...args)
    .split("\n")
    .filter((line) => line !== "");
}
