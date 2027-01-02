# Rules for the template repository

For Claude, only in the template repository. `/new-project` removes this file from projects.

- Everything you change here reaches existing projects with their next template update. Do not rename
  or move files without need, and prefer a change that needs no work in the projects.
- Add a note to `TEMPLATE_CHANGES.md` if a project has to do something by hand after the update. This
  is the case when a setting, a file of the project or stored data has to change, or when a rule
  becomes stricter and existing code may break it. No note is needed for anything else. The workflow
  `template-test.yml` fails if the checks of an updated project fail without a new note.
- Old projects start the updater with their own `scripts/update-template.ts`. So the new
  `scripts/apply-template.ts` must keep its place and its argument, and may use only Node and Git.
- `src/app/`, `src/texts/app/`, `app.config.ts`, `CLAUDE.md` and `README.md` belong to the project, and an
  update never touches them. Put nothing into them that has to reach existing projects later.
- `src/texts/landing/`, `package.json` and the short config files in the top folder belong to both and
  are merged line by line, so keep changes there small. Everything else belongs to the template.
- If a file is needed only in this repository, add it to `templateOnlyFiles` in
  `scripts/setup-rules.ts`.
- Nothing may depend on a public repository or a paid GitHub plan, because projects can be private.
- Docs for the project owner describe a project, not this repository.
- The checks of a project fail if a doc names a path that is missing there. So docs that an update brings
  never name a path of a file that only this repository has, or of a single file in `src/app/`.
