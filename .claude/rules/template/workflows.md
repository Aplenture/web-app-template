---
paths:
  - ".github/**"
---

# GitHub Actions

`npm run check` enforces most of these rules in `scripts/repository-rules.ts`.

- Only `deploy.yml` may use secrets. The job with the password installs nothing, runs no code of the
  project, and treats a finished build only as files.
- Use only actions made by GitHub, pinned to a full commit SHA with the version as a comment.
- Never use `pull_request_target`, self-hosted runners or containers.
- Reading is the default permission. Give write access only to the single job that needs it.
- Branch names, titles and other texts from outside reach a script only through `env`, never through
  `${{ }}` inside `run`. Check them before use.
- Never print a secret or pass it as a command line argument, and never store it in a build.
- Never deploy code from a fork, and never let comments or issues start Claude.
- Keep the number of jobs small. GitHub rounds every job up to a full minute, and private projects
  have a limited number of free minutes.
- GitHub starts `workflow_run` and `workflow_dispatch` only for files on `main`, and a commit made with
  the built-in token starts no workflow.
