/**
 * Writes files to a web server through FTPS, without ever reading from it. It uses curl, which is part
 * of the machines of GitHub.
 */
import { execFile } from "node:child_process";
import { curlOption, encodePath, type FtpsAddress } from "./deploy-rules.ts";

export interface Server extends FtpsAddress {
  user: string;
  password: string;
}

/** Uploads the files one after the other and stops at the first failure. */
export async function uploadFiles(
  server: Server,
  files: { source: string; name: string }[],
): Promise<void> {
  if (files.length === 0) return;
  await curl(server, [
    "ftp-create-dirs",
    "fail-early",
    // Only after problems that pass, never after a wrong password.
    "retry = 3",
    ...files.flatMap(({ source, name }) => [
      curlOption("upload-file", source),
      curlOption("url", server.url + encodePath(name)),
    ]),
  ]);
}

/** Returns what the server refused for good, for example because a file was already gone. */
export async function deleteFiles(
  server: Server,
  files: string[],
  folders: string[],
): Promise<string[]> {
  if (files.length === 0) return [];
  const commands = [
    ...files.map((name) => `DELE ${server.folder}${name}`),
    ...folders.map((name) => `RMD ${server.folder}${name}`),
  ];
  const answers = await curl(server, [
    // Without it, curl would read the list of files.
    "head",
    curlOption("dump-header", "-"),
    curlOption("url", new URL("/", server.url).href),
    // The star lets curl go on after a refused command.
    ...commands.map((command) => curlOption("quote", `*${command}`)),
  ]);
  const refused = answers.split(/\r?\n/u);
  const later = refused.find((line) => /^4\d\d /u.test(line));
  if (later !== undefined) {
    throw new Error(`The server cannot delete a file at the moment: ${later}`);
  }
  return refused.filter((line) => /^5\d\d /u.test(line));
}

/** The password goes through the standard input, because other programs can see a command line. */
function curl(server: Server, options: string[]): Promise<string> {
  const config = [
    "silent",
    "show-error",
    // Never send anything without encryption.
    "ssl-reqd",
    "globoff",
    "connect-timeout = 30",
    // Stop if nothing moves for a minute.
    "speed-limit = 1",
    "speed-time = 60",
    curlOption("user", `${server.user}:${server.password}`),
    ...options,
  ];
  return new Promise((resolve, reject) => {
    const child = execFile(
      "curl",
      ["--disable", "--config", "-"],
      { maxBuffer: 100_000_000 },
      (error, output, problem) =>
        error
          ? // The error of Node would only repeat the command.
            reject(new Error(problem.trim() || "curl could not be started."))
          : resolve(output),
    );
    child.stdin?.on("error", () => undefined);
    child.stdin?.end(config.join("\n"));
  });
}
