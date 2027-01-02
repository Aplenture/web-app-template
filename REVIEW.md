# Review instructions

For the reviewer of a branch. Report problems that the automatic checks cannot find.

## Important

Report a finding as important only if it would cause one of these:

- The app or the website does not work for a visitor, in any of the three screen sizes.
- Stored data of a visitor is lost, overwritten or read by another build.
- A password or other secret can be read, or code from a stranger can run with access to it.
- A wrong version is released, or wrong files are uploaded or deleted.
- Third-party code or assets reach a build in a way the checks do not notice.
- An existing project breaks through a template update, and `TEMPLATE_CHANGES.md` has no step for it.
- The change does not do what its commit messages say, or docs describe something that does not exist or
  still describe the behaviour from before the change.

Everything else is a nit at most. Report at most five nits.

## Do not report

- Anything `npm run check` covers: types, formatting, lint rules, unused code, test coverage.
- Matters of taste, such as names or another structure that works equally well.
- Missing features that the change does not claim to have.
- Problems that were there before and that the change does not make worse.

## Always check

- Every finding names the file and line, and a concrete case in which it goes wrong.
- No rule is switched off and no test is weakened to make the checks pass.
- New behaviour has a test that would fail without it.
