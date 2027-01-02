# Architecture

This document is for everyone who develops the template or a project created from it. It explains how
the parts fit together and the reason for each decision. It describes only what already exists.

## Two products

The landing page and the app are separate products in one repository, each with its own build.

|            | Landing page                                     | App                                                |
| ---------- | ------------------------------------------------ | -------------------------------------------------- |
| Purpose    | Starts a build of the app                        | The project itself                                 |
| Source     | `src/landing/`                                   | `src/app/`                                         |
| Comes from | The template, the same in every project          | The project                                        |
| Build      | `dist/landing/`, for the top folder of a website | `dist/app/`, for any subfolder of the same website |

- **Why separate:** a change to the landing page needs no new version of the app, and the other way
  around. The linter forbids imports between the two.
- **Shared code** is in `src/core/`. It belongs to the template and knows neither of the two products.
- **Relative paths:** several builds of the app can be next to each other on one website, each in its
  own folder. An absolute path would lead out of that folder, so the browser tests run the app in a
  subfolder.

## Landing page

The landing page finds the builds of the app in `versions.json`, a file in the top folder of the
website. The deploy writes it, so it is not part of a build. `src/landing/versions.ts` defines its content:

```json
{
  "main": "1.3.0+431",
  "branches": { "1.3.1-login": "1.3.1+428" },
  "releases": ["1.2.0", "1.3.0"]
}
```

- **Addresses:** the builds are in `main/`, `branches/<name>/` and `releases/<version>/`, relative to the
  landing page.
- **Play** starts the newest release, compared by number, or `main` until there is one.
- **The version** in the corner is the one that Play starts, and also the button that opens the menu with
  all builds.
- **Without the file**, the page shows a message and no Play button. Starting `main` instead could send
  visitors of a released app to a test build.
- **Cleanup:** the page deletes the stored data of branches that are not in the file, but only after it
  has loaded. A branch that is missing there by mistake loses its data in the browser.
- **Always current:** the browser asks the server on every visit whether the file has changed.
- **Example:** the development server and the browser tests get an example from `config/vite.landing.ts`.

## Development functions

`main` and branches run with `?dev` in the address. The menu links contain it, and the build adds
`src/core/dev-mode.ts` to the page of the app, which completes an address without it. It is a file of
its own, so that it runs before all code of the app, and it does not load the page again. The app needs
no code for this, and the folder on the website decides, so the same build behaves correctly as a branch
and as a release.

## Settings

`app.config.ts` contains everything a project sets, and `src/core/settings.ts` explains each value. The
build replaces `%PROJECT_NAME%` in the HTML pages with the name, and `url("background")` in style sheets
of the landing page with the background picture.

## Versions

The name of a branch is its version, and the number of commits is the build number. Git already knows
both, so nobody maintains them by hand. The [README](../README.md) explains how to create a branch.

| Commit on             | Shown version |
| --------------------- | ------------- |
| Release, tag `v1.3.0` | `1.3.0`       |
| `main`                | `1.3.0+431`   |
| Branch `1.3.1-login`  | `1.3.1+428`   |

- **Why `package.json` keeps the last release:** if every branch wrote its version there, two open
  branches would always end in a merge conflict.
- **Next number:** the highest one since the last release plus one. It comes from the open branches and
  from the titles of the merge commits. Two branches created at the same moment can get the same number.
  GitHub then refuses the one that was pushed later.

## Stored data

A browser treats all builds on one website as the same origin, so they would share their data. Every
build therefore gets an IndexedDB database of its own, named after the `id` in `app.config.ts` and the
folder of the build. The linter forbids direct access to the browser storage outside `src/core/`.

- **First start:** a release copies the data of the newest earlier release, so visitors keep their data.
  `main` and branches copy from the newest release, which gives realistic data for tests.
- **Old data is never changed**, so an older release still works after an update.
- **Migrations** convert copied data to a new format. The database remembers which ones it has gone
  through. If one fails, the browser undoes everything.
- **Data that does not fit** stops a release, because it belongs to a visitor. `main` and branches start
  again with a new copy, because they contain only test data.

## Languages

The code for languages exists once in `src/core/language.ts`. The texts are in
`src/texts/landing/` and `src/texts/app/`, with one file per language. The type check finds missing
texts, and a visitor downloads only the language that is shown. Without a language that fits, it is
English. The browser itself knows the rules for numbers and plurals, so no package is needed.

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

| Tool                          | Checks                                                                                 |
| ----------------------------- | -------------------------------------------------------------------------------------- |
| TypeScript                    | Types                                                                                  |
| Oxlint                        | Likely bugs, forbidden browser functions and imports, size and complexity              |
| Prettier                      | Formatting                                                                             |
| Knip                          | Unused files, exports and packages                                                     |
| `scripts/repository-rules.ts` | English letters, no production dependencies, safe workflows                            |
| `scripts/doc-rules.ts`        | Commands, files and links in the docs that do not exist                                |
| Vitest                        | Unit tests and test coverage                                                           |
| `scripts/build-rules.ts`      | The finished builds                                                                    |
| Playwright                    | Browser tests on a desktop and on a phone in portrait and landscape, in every language |
| actionlint, only on GitHub    | Mistakes in workflow files                                                             |

- **Git hooks** format and lint a commit and refuse a push to `main`. They can be bypassed on purpose,
  so they prevent mistakes, not attacks.
- **A GitHub ruleset for `main` is optional**, because private repositories need a paid plan for it. It
  would not protect the FTPS password, which a workflow in any branch can read.
  [Setup](setup.md) names the rules that fit and those that would block a release.
- **Docs:** the check finds only references that lead nowhere. Whether a text is still right needs
  judgement, so `/finish-branch` and the review look at that. No check demands a change of the docs in
  every branch, because it could not tell whether that change is right.
- **Docs of the template** are checked only in the template. A project may have deleted files that they
  name.
- **Claude Code hooks** are not used, because Claude's cloud threads do not run them. A rule that relied
  on them would silently not apply there.

## GitHub Actions

`ci.yml` runs all checks on every push and for pull requests from forks. `release.yml` publishes a
release. `deploy.yml` brings the website in line with GitHub.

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
- **Why no pull request:** everyone who can start a release could also merge its pull request, so it
  would add a step but no protection. The release would also need a second workflow after the merge,
  and GitHub would not start CI for the pull request by itself.
- **Only the next minor or major version** is accepted, so a typing error cannot create a wrong release.
- **The checks run here again**, because GitHub starts no CI for a commit made with the built-in token.
- **Commit and tag arrive together or not at all**, and only if `main` has not changed since the release
  was started. So every released commit has passed the checks.
- **Repeating the second job is safe.** It skips what an earlier attempt has already done.
- **The deploy** starts only if the repository contains a `deploy.yml`.

### Deploy

`deploy.yml` runs after a successful CI run, after a release, when a branch is deleted, or by hand. It
always comes from `main`, so a branch cannot change it. The template itself and projects without the
variable `DEPLOY` skip it, which costs no computing time.

| Step                       | Does                                                                | Job      |
| -------------------------- | ------------------------------------------------------------------- | -------- |
| `scripts/deploy-plan.ts`   | Asks GitHub which builds the website should have                    | `build`  |
| `scripts/deploy-build.ts`  | Builds those that are missing on the website                        | `build`  |
| `scripts/deploy-upload.ts` | Uploads and deletes the difference. Only this step has the password | `upload` |

- **Which commit:** the newest one of a branch that has passed CI. For `main`, the commit of a release
  counts too. A release is not built again, its `app.zip` is used.
- **Why two jobs:** the first one runs code of the branches and packages, so it has no password and may
  not change anything. The second one installs nothing and treats the builds only as files.
- **All builds share the first job**, because more jobs would cost more. So code in one branch could
  change the build of another. Only people with write access can push such code, and they can reach the
  password anyway. A harmful package in a branch is a risk even before the merge.
- **Without reading the server:** the branch `deploy-state` contains every file the deploy has uploaded,
  with its checksum, and the commit of every build. It has a single commit, which is replaced every time.
- **Every deploy is complete.** It compares everything with GitHub, so the next one repairs a failed one.
  Before the first upload, the deploy marks all files it is going to change as incomplete. While a large
  upload runs, it saves which ones have arrived.
- **Order:** first the files that a page loads, then the pages, then `versions.json`, and deletions last.
  A new page therefore never arrives before its files. A page of `main` or a branch that is open during
  a deploy can miss a file that it loads later, until the visitor loads it again. Releases never change.
- **A build that fails** or takes too long does not stop the others. The website keeps the old one, and the
  run shows a warning. If there is no complete old one, the run fails at the end. The branch stays in
  `versions.json` in any case, so that visitors keep its data. After ten minutes, the job starts no more
  builds and leaves the rest to the next deploy.
- **curl** does the upload, because every machine of GitHub has it. It refuses a server without encryption
  or with a wrong certificate, and gets the password through its standard input.
- **Tests:** the template repository tests the upload against a small FTPS server in
  `scripts/ftps-test-server.ts`, which refuses every command for reading.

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

| Level    | When                                                                                                                         |
| -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| None     | Only texts, docs, styles, tests or package updates, or fewer than 50 other changed lines                                     |
| `medium` | Any other change                                                                                                             |
| `high`   | Workflows, Git hooks, scripts, the storage code and the settings of the checks and builds, no matter how small the change is |

## Who owns which file

| Owner    | Files                                                                                                                 |
| -------- | --------------------------------------------------------------------------------------------------------------------- |
| Project  | `src/app/`, `src/texts/app/`, `app.config.ts`, `CLAUDE.md`, `README.md`, and every doc, rule and skill it adds        |
| Both     | `src/texts/landing/`, `package.json` and the short config files in the top folder                                     |
| Template | Everything else, such as `scripts/`, `config/`, `src/core/`, `src/landing/`, `.github/` and `.claude/rules/template/` |

If a project needs a change in a file of the template, the change belongs in the template. All other
projects then benefit too, and a later template update causes no conflict.

CI shows a warning if a project changes a file of the template after its setup or its last update.

## Template updates

`.template.json` stores the template version a project comes from. Only projects have this file.
`npm run update:template` applies the difference between that version and a newer one, and the skill
`/update-template` does what needs judgement: conflicts and the steps in `TEMPLATE_CHANGES.md`.

- **Why not `git merge`:** GitHub creates a project without the history of the template, so every file
  changed on either side would be a conflict. The script gives Git the missing common version.
- **The new version updates itself:** `update-template.ts` only loads the new version and starts the
  `apply-template.ts` in it. A mistake in an old updater can therefore be fixed in the template.
- **Left out** are the files of the project and the files that only the template needs. `LICENSE` of the
  template is `LICENSE-TEMPLATE` in a project.
- **`package.json`** is merged value by value, because Git alone reports a conflict if both sides change
  neighboring lines. Name, version and license always stay those of the project.
- **`package-lock.json`** comes from the template, and `npm install` adds the packages of the project.
- **Projects between two versions:** GitHub copies the newest commit, which is often newer than the last
  release. The script finds that commit by the content of the first commit of the project.
- **Steps by hand:** the script prints the entries of `TEMPLATE_CHANGES.md` that are new for the project.
- **Reviews:** files that are the same in the template need no second review, so `npm run review:scope`
  leaves them out. It also leaves out the files that the setup removes from a new project.

`template-test.yml` exists only in the template. On every push, it creates a project from the last
release, updates it and runs its checks. If they fail, `TEMPLATE_CHANGES.md` needs a new entry, or the change has to
stay compatible.

Dependabot runs only in the template. Once a month, it opens at most two pull requests, one for the dev
tools and one for the actions. Projects get the new versions with their next update, so nobody does the
same work twice.
