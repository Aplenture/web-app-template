import { execFileSync } from "node:child_process";

/** Runs Git without a shell, so a name from outside cannot start a command. */
export function git(...args: string[]): string {
  return execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 100_000_000,
  });
}

export function gitLines(...args: string[]): string[] {
  return git(...args)
    .split("\n")
    .filter((line) => line !== "");
}
