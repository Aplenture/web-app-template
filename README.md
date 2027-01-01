# Web App Template

This file is for the owner of a project that was created from this template. The template gives a new
web app a finished base: a landing page, a sample app, and checks that run on every push.

## Start

You need Node 24.

```sh
npm ci
npm run dev
```

Your app is in `src/app/`, its texts are in `src/texts/app/`, and its name is in `app.config.ts`. The landing page in `src/landing/` is a
separate website with its own build.

[docs/setup.md](docs/setup.md) lists what you set up once on GitHub, and
[docs/architecture.md](docs/architecture.md) explains how everything fits together and why.

## Working with Claude

Claude reads `CLAUDE.md` and the rules in `.claude/rules/` by itself. Write facts about your app into
`CLAUDE.md`. Two skills cover the work around a change:

- `/new-project` turns a fresh copy of the template into your project. You start it once.
- `/finish-branch` runs the checks, gets a review if the change needs one, and gives you a link that
  opens the pull request. Claude starts it at the end of its work.

## Commands

| Command                | Does                                                                 |
| ---------------------- | -------------------------------------------------------------------- |
| `npm run dev`          | Starts the app for development                                       |
| `npm run dev:landing`  | Starts the landing page for development                              |
| `npm run build`        | Builds both into `dist/`                                             |
| `npm run branch`       | Creates a branch with the next version, see below                    |
| `npm run check`        | Runs every check, the same as on GitHub. Only failures print details |
| `npm test`             | Runs the unit tests                                                  |
| `npm run test:browser` | Runs the browser tests on the last build                             |
| `npm run format`       | Formats all files                                                    |
| `npm run review:scope` | Tells whether a branch needs a review                                |

The browser tests need Chromium once: `npx playwright install chromium`.

## Branches and versions

The name of a branch contains its version, and the number of commits is the build number. Create every
branch with this command, so that it gets the next free version:

```sh
npm run branch -- login
```

After release 1.3.0, this creates `1.3.1-login`. A build of it shows a version such as `1.3.1+428`. To
build on another open branch instead of `main`, add `--from 1.3.1-other`.

`package.json` contains the version of the last release. Only a release changes it. GitHub checks both
rules on every push. If two branches got the same version, the later one fails and the output shows how
to rename it.

Merge pull requests only with "Create a merge commit" and keep the title that GitHub proposes for it.
The next version depends on the branch names in these titles.

## Releases

Only you publish releases:

1. Open **Actions** in your repository on GitHub, and choose **Release** on the left.
2. Click **Run workflow**, keep the branch `main`, and enter the new version. After 1.3.0, this is 1.4.0
   or 2.0.0. Every other number is refused.

The workflow runs all checks, writes the version to `package.json`, and publishes a release with the tag
`v1.4.0`, the finished app as `app.zip` and a list of the merged pull requests. If a check fails,
nothing is published. If only the job "publish" fails, choose **Re-run failed jobs** within a day. If the
message says that `main` has new commits, start a new release instead.

Open branches keep their names and become part of the next release. New branches start again at 1.4.1.

## What a build may load

Third-party code is allowed only as a dev dependency. A build that contains any fails.

Every build of the landing page and the app also contains a content security policy. With it, the
browser blocks everything that does not come from your own website. The build adds it, so it is not in
your `index.html`. This means for your app:

- **Servers:** if the app needs an API, add its address to `servers` in `app.config.ts`, for example
  `"https://api.example.com"`.
- **Scripts and styles:** put them into files. `<script>` and `<style>` blocks, `onclick` and `style`
  attributes in the HTML page, and `eval` are blocked. Setting `element.style` in code works.
- **Pictures, sound and video:** files of the website and content created by the app itself work.

The policy does not cover code in web workers. It is also not active in `npm run dev`. The browser tests run against the real builds and fail if
the browser blocks something.

Every build of the app also asks search engines not to list it. The landing page does not, so that
people can find it.

## Texts and languages

The website appears in the language of the visitor's browser, or in English if that language is
missing. Every visible text belongs into `src/texts/`, with one file per language.

To add a language, add its code to `languages` in `app.config.ts` and a file such as `fr.ts` to each
folder in `src/texts/`. Start with a copy of `de.ts`. The checks name every missing text and file.

For a text with a number, use `plural`, as in `clicks` in the sample texts.

## Stored data

All builds of your app run on one website and share the storage of the browser. Use the storage from
`src/core/storage.ts`, as in `src/app/main.ts`. The linter refuses `localStorage` and similar. This
storage keeps the builds apart:

- Every release, every branch and `main` has its own data.
- On its first start, a build copies the data of the newest release that this visitor has used. A
  release copies only from earlier releases. After that, the two no longer affect each other.
- When the format of your data changes, add a migration in `src/app/stored-data.ts`. It converts the
  old data on the next start. A migration that fails changes nothing.
- Until a migration is in a release, you may still change it. Give it a new name each time. `main` and
  branches then replace their data by a new copy.
- The storage can fail, for example if a visitor has blocked it. Show that in your app, as the sample
  app does.

Set `id` in `app.config.ts` once, before the first release. A different `id` means empty storage.

## Screen sizes

The browser tests run in every language on a desktop, a phone in portrait and a phone in landscape.
They fail if a page is wider than the screen.
