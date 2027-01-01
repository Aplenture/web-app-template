---
name: new-project
description: Turns a fresh copy of the web app template into a project. The project owner starts it once.
argument-hint: "[name of the project]"
disable-model-invocation: true
---

# Set up a new project

Name given by the project owner: $ARGUMENTS

1. **Ask.** Collect the answers in one message, and suggest a value for each:
   - The name of the project, in English letters.
   - Every other setting in `app.config.ts`. `src/core/settings.ts` explains them.
   - What the app does, in one or two sentences, and who uses it.
   - Special terms that the code and the texts should use.
2. **Run the script.** Create the branch with `git switch -c 0.0.1-setup`, only this once without
   `npm run branch`. That would take the version of the template, and then the first branch after a
   release of the project could start at 2 instead of 1. Run `npm ci`, then
   `npm run setup -- "<name>"`. It sets the name, resets the version to 0.0.0, renames the license of
   the template, writes `.template.json`, and removes the files that only the template needs,
   including this skill.
3. **Set the rest.** Enter the other answers in `app.config.ts`.
4. **Replace `CLAUDE.md`.** The current content describes the template. Write only facts about this
   project, in fewer than 60 lines:
   - First line after the title: "For Claude, in every session: the facts about this project. The rules
     are in `.claude/rules/`."
   - What the app does and who uses it, special terms, and exceptions from the rules.
5. **Adjust `README.md`.** Describe the project in the first paragraph, and remove `/new-project`.
   Keep the rest.
6. **Ask about the license.** `LICENSE-TEMPLATE` covers only the code of the template and has to stay.
   The project owner decides whether the app gets a license of its own, in the file `LICENSE`. Without
   one, nobody else may use the code.
7. **Finish.** Use `/finish-branch`.
8. **Hand over the settings.** Give the project owner the list of GitHub settings in `docs/setup.md`,
   with direct links to the settings pages of this repository. You cannot change them yourself. Also give
   them the sentence from the section about branch names there, for the instructions of their project in
   Claude.
