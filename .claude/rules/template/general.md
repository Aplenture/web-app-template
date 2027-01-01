# General rules

These rules come from the template. If a project needs another rule, write it into `CLAUDE.md` and
leave this file unchanged, because a template update replaces it.

## Code

- Look for existing code before you write new code. Build no abstraction for a single use.
- Production code contains no third-party code. Packages are dev dependencies only. Ask the person
  before any exception.
- Create pictures, sounds and fonts yourself. Never copy them from elsewhere.
- Write code, comments, docs and commit messages in English. Answer the person in their language.
- Never put a key or password into the repository, not even for a test. Every visitor can read the
  delivered code. An app that needs a secret key needs its own server.
- Put every visible text into `src/texts/`, in every language of the project.
- Use relative paths in the app, because every build is in a subfolder of the website.
- Code that the landing page and the app both need belongs in `src/core/`. Logic of the app stays in
  `src/app/`.

## Tests and checks

- Test behaviour, not the implementation. Start a bug fix with a test that fails.
- While you work, run only the tests you need: `npm test -- <file>`.
- Before you hand over, run `npm run check` once in full. It prints details only for failures.
- The checks need Node 24. In a Claude cloud thread, run `export PATH=/opt/node24/bin:$PATH` first.
- Fix the cause of a failed check. Never switch off a rule, weaken a test or skip a Git hook.
- If you make the same mistake twice, suggest a check that catches it.

## Docs

- Change the docs in the same branch as the behaviour they describe. Describe only what exists.
- Every doc has one reader and names that reader in its first sentence. "You" always means that reader.
- Keep `CLAUDE.md` and these rules short, because every session loads them.

## Branches

- Never push to `main`. The person opens and merges the pull requests.
- Create every branch with `npm run branch -- <topic>`, and push it under that name. It contains the
  version, so never invent or change a number yourself.
- Never change the version in `package.json`. Only a release does that.
- If GitHub reports that another branch has the same number, run the command that the check prints.
- Branch from `main`. Build on another open branch only if you need its code and it is green,
  reviewed and only waiting for the merge: `npm run branch -- <topic> --from <open branch>`. If it still changes, do independent work first.
- Do not stack a third branch on two open ones. Wait for a merge instead.
- Put two small changes that only make sense together into one branch.
- A change to `deploy.yml`, a template update or a change across many files is merged before other
  work starts.
- If the order matters, write it into the pull request description, for example "Merge after
  1.3.1-login".
- Never rewrite the history of a pushed branch.

## Finishing

- Finish every branch with the skill `/finish-branch`. It includes the review.
- `npm run review:scope` decides whether a review is needed. You may choose a higher level, but never
  a lower one.
