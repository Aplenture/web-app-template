# Web App Template

This file is for the owner of a project that was created from this template. The template gives a new
web app a finished base: a landing page, a sample app, and checks that run on every push.

## Start

You need Node 24.

```sh
npm ci
npm run dev
```

Your app is in `src/app/`, and its name is in `app.config.ts`. The landing page in `src/landing/` is a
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
| `npm run check`        | Runs every check, the same as on GitHub. Only failures print details |
| `npm test`             | Runs the unit tests                                                  |
| `npm run test:browser` | Runs the browser tests on the last build                             |
| `npm run format`       | Formats all files                                                    |
| `npm run review:scope` | Tells whether a branch needs a review                                |

The browser tests need Chromium once: `npx playwright install chromium`.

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
