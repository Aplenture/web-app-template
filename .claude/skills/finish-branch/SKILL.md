---
name: finish-branch
description: Finishes a branch with all checks, a review if one is needed, and a link that opens the pull request. Use it when the work on a branch is done and before you hand it over.
argument-hint: "[branch below, if this one is stacked]"
---

# Finish a branch

The base is `origin/main`. If this branch builds on another open branch, the base is that branch, for
example `origin/1.3.1-login`: $ARGUMENTS

1. **Update.** Run `git fetch origin`. If the base has new commits, merge it into this branch. Never
   rebase a pushed branch.
2. **Look over the change.** Read `git diff <base>...HEAD`. Remove leftovers, and check that tests
   match the new behaviour. Search all docs for what you changed, and correct every text that describes
   the old behaviour.
3. **Check and push.** Run `npm run check`, fix the causes of failures, commit, and push the branch.
4. **Review.** Run `npm run review:scope -- <base>`. If it prints a command, start exactly that review.
   You may raise the level, but never lower it. Do not explain your reasoning to the reviewer.
5. **Handle the findings.** Check every finding in the code and weigh it by `REVIEW.md`, because a
   review in a thread of a Claude project does not read that file itself. Fix real errors, starting with a test that
   fails where possible. Skip matters of taste. Run `npm run check` again and push. Start a second
   review only if your fixes changed files that `npm run review:scope` lists as sensitive, and limit
   it to the fixes: `/code-review high <last reviewed commit>..HEAD`.
6. **Wait for GitHub.** Check that the CI run of the last commit is green.
7. **Write the pull request.** Save a file outside the repository. Its first line is the title, and the
   description follows after an empty line. Write in English:
   - Title: what the change does, as an instruction, such as "Add a login page".
   - Description: what is new and why, what is not included, and how it was checked.
   - Docs: which docs changed, or in one sentence why none had to.
   - If another branch has to be merged first, start with "Merge after <branch>".
   - Name settings that somebody has to change by hand.
8. **Hand over.** Run `npm run pull-request -- <file>`, and give the person the link, the title and
   the description. Name the findings you did not fix, with the reason. Do not open the pull request
   yourself.
