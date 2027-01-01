/** Every build of the app has a folder of its own on the website, and the folder tells which one it is. */

/** Compares versions, and names that start with one, so that 1.10.0 comes after 1.9.0. */
export const byNumber = new Intl.Collator("en", { numeric: true });

/** Returns "main", "branches/<name>" or "releases/<version>". Any other folder counts as a build. */
export function findBuild(pathname: string): string {
  const folder = pathname.slice(0, pathname.lastIndexOf("/") + 1);
  const build = /\/(main|(?:branches|releases)\/[^/]+)\/$/u.exec(folder)?.[1];
  return build ?? folder;
}

/** Returns the address with ?dev if it belongs to main or a branch. All others stay as they are. */
export function withDevMode(address: string): string {
  const url = new URL(address);
  const isTest = /^(main$|branches\/)/u.test(findBuild(url.pathname));
  if (isTest && !url.searchParams.has("dev"))
    url.search = url.search === "" ? "?dev" : `${url.search}&dev`;
  return url.href;
}
