# Rules for the template repository

For Claude, only in the template repository. `/new-project` removes this file from projects.

- Everything you change here reaches existing projects with their next template update. Do not rename
  or move files without need, and prefer a change that needs no work in the projects.
- Add a note to `TEMPLATE_CHANGES.md` if a project has to do something by hand after the update. This
  is the case when a setting, a file of the project or stored data has to change, or when a rule
  becomes stricter and existing code may break it. No note is needed for anything else.
- The template owns everything except `src/app/`, `src/texts/app/`, `app.config.ts`, `CLAUDE.md` and
  `README.md`. Put nothing into those files that has to reach existing projects later.
- If a file is needed only in this repository, add it to `templateOnlyFiles` in
  `scripts/setup-rules.ts`.
- Nothing may depend on a public repository or a paid GitHub plan, because projects can be private.
- Docs for the project owner describe a project, not this repository.
