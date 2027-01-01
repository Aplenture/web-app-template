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
