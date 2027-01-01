# Template changes

For Claude, during a template update: the steps a project has to do by hand. Work through every
version between the old and the new one, oldest first. A version without an entry needs no steps.

<!--
Add new entries below this comment, newest first. Replace "Next version" when the version is released.

## Next version

- **What changed:** one sentence.
  **Do this:** the exact steps in the project.
-->

## Next version

- **What changed:** the landing page has a background picture, which is a new required setting.
  **Do this:** add `background: "src/landing/background.svg"` to `app.config.ts`, or the path of a
  picture of the project.
- **What changed:** the landing page has texts of its own in `src/texts/landing/`.
  **Do this:** for every language in `app.config.ts` besides English and German, add a file there, such
  as `fr.ts`. Start with a copy of `de.ts`. Delete `de.ts` if the project has no German.
