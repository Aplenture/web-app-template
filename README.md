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
| `npm run check`        | Runs every check, the same as on GitHub. Only failures print details |
| `npm test`             | Runs the unit tests                                                  |
| `npm run test:browser` | Runs the browser tests on the last build                             |
| `npm run format`       | Formats all files                                                    |

The browser tests need Chromium once: `npx playwright install chromium`.

Third-party code is allowed only as a dev dependency. A build that contains any fails.
