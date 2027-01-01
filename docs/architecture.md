# Architecture

This document is for everyone who develops the template or a project created from it. It explains how
the parts fit together and the reason for each decision. It describes only what already exists.

## Two products

The landing page and the app are separate products in one repository, each with its own build.

|            | Landing page                                     | App                                                |
| ---------- | ------------------------------------------------ | -------------------------------------------------- |
| Purpose    | Shows the name of the project                    | The project itself                                 |
| Source     | `src/landing/`                                   | `src/app/`                                         |
| Comes from | The template, the same in every project          | The project                                        |
| Build      | `dist/landing/`, for the top folder of a website | `dist/app/`, for any subfolder of the same website |

- **Why separate:** a change to the landing page needs no new version of the app, and the other way
  around. The linter forbids imports between the two.
- **Shared code** is in `src/core/`. It belongs to the template and knows neither of the two products.
- **Relative paths:** several builds of the app can be next to each other on one website, each in its
  own folder. An absolute path would lead out of that folder, so the browser tests run the app in a
  subfolder.
- **One origin:** a browser treats all builds on one website as the same origin, so they share its
  storage. The linter therefore forbids direct access to the browser storage outside `src/core/`.

## Settings

`app.config.ts` contains everything a project sets, and `src/core/settings.ts` explains each value. The
build replaces `%PROJECT_NAME%` in the HTML pages with the name.

## No third-party code

Delivered code comes only from the repository. Packages are dev dependencies and never reach a build.

- The build fails if it contains a file from a package or another folder (`config/vite-plugins.ts`).
- Vite normally adds about 2 kB of its own code for files that load on demand. Two lines of the template
  replace it.
- Files are never inlined, because Vite does not report where inlined files come from.
- The finished build is checked for addresses of other websites, missing files and its size
  (`scripts/build-rules.ts`). The first load may have 50 kB for the landing page and 200 kB for the app,
  compressed.

## Content security policy

Every build contains a policy that makes the browser block everything that does not come from the own
website. It also catches what the checks cannot see, such as addresses put together while the app runs.

- **Why a `<meta>` line:** it works on every web server and needs no configuration. In return, it cannot
  stop other websites from embedding the page, and it does not cover web workers.
- **Why only in builds:** the development server needs code inside the page.
- The policy does not separate the builds from each other, because they share one website.

## Search engines

Every build of the app asks search engines not to list it, so only the landing page appears there. This
is no access protection. Anyone with the link can open a build.

## Checks

`npm run check` is the only entry point. Claude, people and GitHub use the same command, so a result is
the same everywhere. Checks that do not depend on each other run at the same time.

| Tool                          | Checks                                                                    |
| ----------------------------- | ------------------------------------------------------------------------- |
| TypeScript                    | Types                                                                     |
| Oxlint                        | Likely bugs, forbidden browser functions and imports, size and complexity |
| Prettier                      | Formatting                                                                |
| Knip                          | Unused files, exports and packages                                        |
| `scripts/repository-rules.ts` | English letters, no production dependencies, safe workflows               |
| Vitest                        | Unit tests and test coverage                                              |
| `scripts/build-rules.ts`      | The finished builds                                                       |
| Playwright                    | Browser tests on a desktop and on a phone in portrait and landscape       |
| actionlint, only on GitHub    | Mistakes in workflow files                                                |

- **Git hooks** format and lint a commit and refuse a push to `main`. They can be bypassed on purpose,
  so they prevent mistakes, not attacks. A GitHub ruleset would need a paid plan for private
  repositories.
- **Claude Code hooks** are not used, because Claude's cloud threads do not run them. A rule that relied
  on them would silently not apply there.

## GitHub Actions

`ci.yml` runs all checks on every push and for pull requests from forks. `release.yml` publishes a
release.

- **One job**, because GitHub rounds every job up to a full minute and private repositories have a limited
  number of free minutes.
- **A new push cancels** the run of an older commit in the same branch.
- **No secrets and no write access** in `ci.yml`, because the job runs code from the branch and from packages.
- **Only actions made by GitHub**, pinned to a commit, because other code could change without notice.

### Releases

`release.yml` is started by hand with the new version and has two jobs:

| Job       | Does                                                                          | May write |
| --------- | ----------------------------------------------------------------------------- | --------- |
| `build`   | Checks the version, runs all checks on the new version, packs the app         | No        |
| `publish` | Pushes the version commit and its tag, creates the release, starts the deploy | Yes       |

- **Why two jobs:** the first one runs code from packages. The second one can change the repository, so
  it installs nothing and treats the app only as a file.
- **Only the next minor or major version** is accepted, so a typing error cannot create a wrong release.
- **The checks run here again**, because GitHub starts no CI for a commit made with the built-in token.
- **Commit and tag arrive together or not at all**, and only if `main` has not changed since the release
  was started. So every released commit has passed the checks.
- **Repeating the second job is safe.** It skips what an earlier attempt has already done.
- **The deploy** starts only if the repository contains a `deploy.yml`.

## Rules for Claude

A rule belongs in a tool whenever a tool can check it. Written rules cover only what needs judgement.

| File                                | Loaded                                                       |
| ----------------------------------- | ------------------------------------------------------------ |
| `CLAUDE.md`                         | Always. Only facts about this repository                     |
| `.claude/rules/template/general.md` | Always. The rules for all projects                           |
| Other files in that folder          | Only when Claude opens a matching file                       |
| `.claude/skills/`                   | The description always, the steps only on use                |
| `REVIEW.md`                         | Only for a review. The author also weighs the findings by it |

Text that is always loaded costs usage in every task, so it is kept short.

## Reviews

A fresh reviewer has not seen the reasoning behind a change and finds other mistakes than its author.
Because a review costs usage, `npm run review:scope` decides by the changed files whether one is needed:

| Level    | When                                                                                                       |
| -------- | ---------------------------------------------------------------------------------------------------------- |
| None     | Only texts, docs, styles, tests or package updates, or fewer than 50 other changed lines                   |
| `medium` | Any other change                                                                                           |
| `high`   | Workflows, Git hooks, scripts and the settings of the checks and builds, no matter how small the change is |

## Who owns which file

| Owner    | Files                                                                                                                 |
| -------- | --------------------------------------------------------------------------------------------------------------------- |
| Project  | `src/app/`, `app.config.ts`, `CLAUDE.md`, `README.md`, and every doc, rule and skill it adds                          |
| Both     | `package.json` and the short config files in the top folder                                                           |
| Template | Everything else, such as `scripts/`, `config/`, `src/core/`, `src/landing/`, `.github/` and `.claude/rules/template/` |

If a project needs a change in a file of the template, the change belongs in the template. All other
projects then benefit too, and a later template update causes no conflict.

`.template.json` stores the template version a project comes from. Only projects have this file.
