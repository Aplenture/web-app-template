# Template changes

For Claude, during a template update: the steps a project has to do by hand. The update prints every
entry that is new for the project, so nobody has to compare versions.

<!--
Add new entries directly below this comment, newest first. Every entry is one item of the list:

- **What changed:** one sentence.
  **Do this:** the exact steps in the project.
-->

- **What changed:** `npm run check` fails if a doc names an npm script, a path or a link that does not
  exist.
  **Do this:** run `npm run check`, and correct every place it names in the docs of the project.
- **What changed:** the landing page has a background picture, which is a new required setting.
  **Do this:** add `background: "src/landing/background.svg"` to `app.config.ts`, or the path of a
  picture of the project.
- **What changed:** the landing page has texts of its own in `src/texts/landing/`.
  **Do this:** for every language in `app.config.ts` besides English and German, add a file there, such
  as `fr.ts`. Start with a copy of `de.ts`. Delete `de.ts` if the project has no German.
