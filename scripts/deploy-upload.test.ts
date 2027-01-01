import { execFile, execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { FtpsTestServer } from "./ftps-test-server.ts";

const script = path.resolve("scripts/deploy-upload.ts");
const folder = mkdtempSync(path.join(tmpdir(), "deploy-test-"));
const repository = path.join(folder, "repository");
const certificate = path.join(folder, "certificate.pem");
/** These characters have a meaning in the configuration of curl. */
const password = String.raw`a"b\c #d`;

let server: FtpsTestServer;
let port: number;

beforeAll(() => {
  const key = path.join(folder, "key.pem");
  execFileSync(
    "openssl",
    "req -x509 -nodes -newkey rsa:2048 -days 1 -subj /CN=localhost"
      .concat(" -addext subjectAltName=DNS:localhost")
      .split(" ")
      .concat("-keyout", key, "-out", certificate),
    { stdio: "ignore" },
  );
});

beforeEach(async () => {
  rmSync(repository, { recursive: true, force: true });
  const origin = path.join(folder, "origin.git");
  rmSync(origin, { recursive: true, force: true });
  execFileSync("git", ["init", "--quiet", "--bare", origin]);
  execFileSync("git", ["init", "--quiet", repository]);
  git("remote", "add", "origin", origin);

  server = new FtpsTestServer({
    key: readFileSync(path.join(folder, "key.pem"), "utf8"),
    certificate: readFileSync(certificate, "utf8"),
    user: "web",
    password,
  });
  port = await server.start();
  return () => server.stop();
});

afterAll(() => rmSync(folder, { recursive: true, force: true }));

const first = {
  landing: { "index.html": "landing 1", "assets/a-1.js": "a" },
  main: { "index.html": "main 1", "assets/my file@2x-1.png": "b" },
  "branches/1.3.1-login": { "index.html": "login", "assets/c-1.js": "c" },
};

test("uploads every build, and the list of builds last", async () => {
  const { output, code } = await deploy(1, first);

  expect(output).toContain("The website is up to date.");
  expect(code).toBe(0);
  expect(website()).toEqual({
    "index.html": "landing 1",
    "assets/a-1.js": "a",
    "main/index.html": "main 1",
    "main/assets/my file@2x-1.png": "b",
    "branches/1.3.1-login/index.html": "login",
    "branches/1.3.1-login/assets/c-1.js": "c",
    "versions.json": expect.any(String),
  });
  expect(JSON.parse(website()["versions.json"] ?? "")).toEqual({
    main: "main of run 1",
    branches: { "1.3.1-login": "branches/1.3.1-login of run 1" },
    releases: [],
  });
  const uploads = uploadedNames();
  expect(uploads.slice(0, 3).toSorted()).toEqual([
    "a-1.js",
    "c-1.js",
    "my file@2x-1.png",
  ]);
  expect(uploads.slice(3)).toEqual([
    "index.html",
    "index.html",
    "index.html",
    "versions.json",
  ]);
});

test("neither reads the server nor shows the password", async () => {
  const { output } = await deploy(1, first);
  await deploy(2, { main: { "index.html": "main 2" } }, ["landing"]);

  const used = new Set(server.commands.map((line) => line.split(" ")[0]));
  const harmless = "AUTH USER PASS PBSZ PROT PWD CWD MKD TYPE EPSV QUIT";
  const writing = "STOR DELE RMD";
  const known = new Set(`${harmless} ${writing}`.split(" "));
  expect([...used].filter((command) => !known.has(command ?? ""))).toEqual([]);
  expect(output).not.toContain(password);
  expect(git("show", "origin/deploy-state:state.json")).not.toContain(password);
});

test("uploads only what has changed, and deletes what is gone", async () => {
  await deploy(1, first);
  server.files.set("/httpdocs/main/foreign.txt", "not from the deploy");
  server.commands.length = 0;

  const { code } = await deploy(
    2,
    { main: { "index.html": "main 2", "assets/b-2.js": "b2" } },
    ["landing"],
  );

  expect(code).toBe(0);
  expect(website()).toEqual({
    "index.html": "landing 1",
    "assets/a-1.js": "a",
    "main/index.html": "main 2",
    "main/assets/b-2.js": "b2",
    "main/foreign.txt": "not from the deploy",
    "versions.json": expect.any(String),
  });
  expect(uploadedNames()).toEqual(["b-2.js", "index.html", "versions.json"]);
  expect([...server.folders].toSorted()).toEqual([
    "/",
    "/httpdocs",
    "/httpdocs/assets",
    "/httpdocs/main",
    "/httpdocs/main/assets",
  ]);
  const lastUpload = server.commands.indexOf("STOR versions.json");
  const firstDeletion = server.commands.findIndex((c) => c.startsWith("DELE"));
  expect(firstDeletion).toBeGreaterThan(lastUpload);
});

test("repairs the website after a deploy that stopped halfway", async () => {
  await deploy(1, first);
  const second = { main: { "index.html": "main 2", "assets/b-2.js": "b2" } };
  server.brokenEnding = "b-2.js";

  const failed = await deploy(2, second, ["landing"]);

  expect(failed.code).toBe(1);
  expect(website()["main/index.html"]).toBe("main 1");
  expect(website()["main/assets/b-2.js"]).toBe("incomplete");
  expect(website()["branches/1.3.1-login/index.html"]).toBe("login");

  server.brokenEnding = undefined;
  const repeated = await deploy(2, second, ["landing"]);

  expect(repeated.code).toBe(0);
  expect(website()["main/index.html"]).toBe("main 2");
  expect(website()["main/assets/b-2.js"]).toBe("b2");
  expect(Object.keys(website())).not.toContain(
    "branches/1.3.1-login/index.html",
  );
});

test("finishes the deletions of a deploy that stopped before them", async () => {
  await deploy(1, first);
  server.brokenEnding = "versions.json";
  await deploy(2, {}, ["landing", "main"]);
  expect(website()["branches/1.3.1-login/index.html"]).toBe("login");

  server.brokenEnding = undefined;
  await deploy(3, {}, ["landing", "main"]);

  expect(Object.keys(website()).toSorted()).toEqual([
    "assets/a-1.js",
    "index.html",
    "main/assets/my file@2x-1.png",
    "main/index.html",
    "versions.json",
  ]);
});

test("tries a deletion again that the server could not do yet", async () => {
  await deploy(1, first);
  server.busyEnding = "login/index.html";

  const { output, code } = await deploy(2, {}, ["landing", "main"]);

  expect(code).toBe(0);
  expect(output).toContain("450 Busy");

  server.busyEnding = undefined;
  await deploy(3, {}, ["landing", "main"]);

  expect(Object.keys(website()).join(" ")).not.toContain("login");
});

test("fails at the end if a build is still incomplete", async () => {
  const builds = { ...first, "branches/1.3.2-menu": {} };
  const { output, code } = await deploy(1, builds, [], {
    incomplete: "branches/1.3.2-menu",
  });

  expect(code).toBe(1);
  expect(output).toContain("branches/1.3.2-menu");
  expect(website()["main/index.html"]).toBe("main 1");
  // The landing page would delete the data of a branch that is missing here.
  expect(website()["versions.json"]).toContain("1.3.2-menu");
});

test("does not upload again what has arrived before a failure", async () => {
  const files = Array.from({ length: 150 }, (_, index) => `${index}.txt`);
  const main = Object.fromEntries(files.map((name) => [name, name]));
  const builds = { ...first, main };
  server.brokenEnding = "/index.html";
  await deploy(1, builds);
  server.brokenEnding = undefined;
  server.commands.length = 0;

  const { code } = await deploy(2, builds);

  expect(code).toBe(0);
  expect(uploadedNames().length).toBeLessThan(100);
  expect(Object.keys(website())).toHaveLength(150 + 5);
});

test("sends no password to a server without a valid certificate", async () => {
  const { output, code } = await deploy(1, first, [], { trusted: "" });

  expect(code).toBe(1);
  expect(output).toContain("certificate");
  expect(server.commands).toEqual(["AUTH SSL"]);
});

test("never goes back to the state of an older run", async () => {
  await deploy(2, first);
  const { output, code } = await deploy(1, { main: { "index.html": "old" } }, [
    "landing",
  ]);

  expect(code).toBe(1);
  expect(output).toContain("A newer deploy has already run");
  expect(website()["main/index.html"]).toBe("main 1");
});

/** Runs the script the way deploy.yml does, with new builds and with folders that stay the same. */
async function deploy(
  run: number,
  newBuilds: Record<string, Record<string, string>>,
  unchanged: string[] = [],
  { trusted = certificate, incomplete = "" } = {},
): Promise<{ code: number; output: string }> {
  const target = mkdtempSync(path.join(folder, "website-"));
  const plan: Record<string, object> = {};
  for (const [name, files] of Object.entries(newBuilds)) {
    const build = { commit: `${run}`, version: `${name} of run ${run}` };
    plan[name] = name === incomplete ? { ...build, incomplete: true } : build;
    for (const [file, content] of Object.entries(files)) {
      const destination = path.join(target, name, file);
      mkdirSync(path.dirname(destination), { recursive: true });
      writeFileSync(destination, content);
    }
  }
  for (const name of unchanged) plan[name] = { commit: "1", version: "old" };
  writeFileSync(path.join(target, "plan.json"), JSON.stringify(plan));
  git("fetch", "--quiet", "origin");

  return new Promise((resolve) => {
    const env = {
      ...process.env,
      FTPS_SERVER: `localhost:${port}/httpdocs`,
      FTPS_USER: "web",
      FTPS_PASSWORD: password,
      GITHUB_RUN_ID: `${run}`,
      CURL_CA_BUNDLE: trusted,
    };
    execFile(
      process.execPath,
      [script, target],
      { cwd: repository, env },
      (error, output, problem) =>
        resolve({ code: error ? 1 : 0, output: output + problem }),
    );
  });
}

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: repository, encoding: "utf8" });
}

/** The files in the folder of the website. */
function website(): Record<string, string> {
  return Object.fromEntries(
    [...server.files].map(([name, content]) => [
      name.replace("/httpdocs/", ""),
      content,
    ]),
  );
}

function uploadedNames(): string[] {
  return server.commands
    .filter((line) => line.startsWith("STOR "))
    .map((line) => line.slice("STOR ".length));
}
