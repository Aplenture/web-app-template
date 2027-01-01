/**
 * Last step of the deploy: node scripts/deploy-upload.ts <folder>
 * Brings the website in line with plan.json. It is the only script that knows the password, so it
 * uses no packages and treats the builds only as files.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  type Builds,
  type Files,
  findChanges,
  listVersions,
  parseAddress,
  type State,
  stateDuring,
  stateWith,
  versionsFile,
  wantedFiles,
  websiteName,
} from "./deploy-rules.ts";
import { readState, writeState } from "./deploy-state.ts";
import { deleteFiles, type Server, uploadFiles } from "./ftps.ts";

const [target = ""] = process.argv.slice(2);
/** After every batch, the state is saved, so a large upload that stops can go on from there. */
const batchSize = 100;

try {
  await deploy(readServer());
} catch (error) {
  // Only the message, because GitHub shows the log of a public project to everyone.
  console.error(
    `::error::${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}

function readServer(): Server {
  const { FTPS_SERVER, FTPS_USER, FTPS_PASSWORD } = process.env;
  if (!FTPS_SERVER || !FTPS_USER || !FTPS_PASSWORD) {
    throw new Error(
      "The deploy is switched on, but FTPS_SERVER, FTPS_USER or FTPS_PASSWORD is missing in the secrets.",
    );
  }
  const address = parseAddress(FTPS_SERVER);
  return { ...address, user: FTPS_USER, password: FTPS_PASSWORD };
}

async function deploy(server: Server): Promise<void> {
  const run = Number(process.env["GITHUB_RUN_ID"]);
  const before = readState();
  if (before.run > run) {
    throw new Error(
      'A newer deploy has already run. Start a new one with "Run workflow".',
    );
  }
  const builds: Builds = JSON.parse(
    readFileSync(inTarget("plan.json"), "utf8"),
  );
  const sources = new Map<string, string>();
  const newFiles = new Map(
    Object.keys(builds)
      .filter((folder) => existsSync(inTarget(folder)))
      .map((folder) => [folder, readBuild(folder, sources)]),
  );
  const files = wantedFiles(builds, before, newFiles);
  const list = inTarget(versionsFile);
  writeFileSync(list, `${JSON.stringify(listVersions(builds), null, 2)}\n`);
  files[versionsFile] = checksum(list);
  sources.set(versionsFile, list);

  const after: State = { run, builds, files };
  const { uploads, deletions, emptyFolders } = findChanges(before.files, files);
  console.log(
    `${uploads.length} files to upload, ${deletions.length} to delete.`,
  );
  await upload(server, uploads, sources, stateDuring(before, after));
  if (deletions.length > 0) writeState(stateWith(after, deletions));
  const refused = await deleteFiles(server, deletions, emptyFolders);
  if (refused.length > 0) {
    console.log(
      `::warning::The server refused to delete something, perhaps because it was already gone. Check it if this was a deleted branch or release: ${refused.join(", ")}`,
    );
  }
  // After an answer with a 4, the next deploy tries it again. All others are final.
  if (!refused.some((answer) => answer.startsWith("4"))) writeState(after);

  const incomplete = Object.keys(builds).filter(
    (folder) => builds[folder]?.incomplete,
  );
  if (incomplete.length > 0) {
    throw new Error(
      `These builds are incomplete, because they could not be built: ${incomplete.join(", ")}`,
    );
  }
  console.log("The website is up to date.");
}

/** Uploads the files and saves after every batch which ones have arrived. */
async function upload(
  server: Server,
  names: string[],
  sources: ReadonlyMap<string, string>,
  state: State,
): Promise<void> {
  writeState(state);
  for (let start = 0; start < names.length; start += batchSize) {
    const batch = names.slice(start, start + batchSize).map((name) => ({
      name,
      source: sources.get(name) ?? "",
    }));
    // oxlint-disable-next-line no-await-in-loop -- the order of the files matters
    await uploadFiles(server, batch);
    for (const { name, source } of batch) state.files[name] = checksum(source);
    if (start + batchSize < names.length) writeState(state);
  }
}

/** Returns the files of a build and remembers where they are on this machine. */
function readBuild(folder: string, sources: Map<string, string>): Files {
  const files: Files = {};
  const entries = readdirSync(inTarget(folder), {
    recursive: true,
    withFileTypes: true,
  });
  for (const entry of entries.filter((item) => item.isFile())) {
    const source = path.join(entry.parentPath, entry.name);
    const file = path.relative(inTarget(folder), source);
    const name = websiteName(folder, file.replaceAll(path.sep, "/"));
    files[name] = checksum(source);
    sources.set(name, source);
  }
  return files;
}

function inTarget(name: string): string {
  return path.resolve(target, name);
}

function checksum(file: string): string {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}
