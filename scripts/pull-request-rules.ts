/** Builds the link that opens a pull request with title and description filled in. */

/** GitHub refuses longer addresses. */
const maxLength = 8000;

/** The first line of the text is the title, the rest is the description. */
export function pullRequestLink(
  remote: string,
  branch: string,
  text: string,
): string {
  const repository = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/u.exec(
    remote,
  )?.[1];
  if (repository === undefined)
    throw new Error(`"${remote}" is not a repository on GitHub`);

  const [title = "", ...description] = text.trim().split("\n");
  const body = description.join("\n").trim();
  if (title.trim() === "" || body === "")
    throw new Error("The file needs a title in the first line and a text");

  const query = `quick_pull=1&title=${encodeURIComponent(title.trim())}&body=${encodeURIComponent(body)}`;
  // Chat programs end a link at a parenthesis, and encodeURIComponent keeps those.
  const link =
    `https://github.com/${repository}/compare/main...${encodeURIComponent(branch)}?${query}`
      .replaceAll("(", "%28")
      .replaceAll(")", "%29")
      .replaceAll("*", "%2A");
  if (link.length > maxLength)
    throw new Error(
      `The link has ${link.length} characters, the limit is ${maxLength}. Shorten the text.`,
    );
  return link;
}
