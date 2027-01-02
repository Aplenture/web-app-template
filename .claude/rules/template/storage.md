---
paths:
  - "src/core/storage*"
  - "src/core/build.ts"
  - "src/app/**/*.ts"
---

# Stored data

All builds of the app share the browser storage of one website. `src/core/storage.ts` gives every build
a database of its own, and a new build starts with a copy of the data of the newest release.

- Store data only through `openStorage`, and declare every value in `StoredData` in
  `stored-data.ts` of the app.
- When the name, type or meaning of a stored value changes, add a migration at the end of `migrations`.
  A new value needs none, but the code must accept that it is missing.
- Never change, remove or reorder a migration that is in a release. Before that, give it a new name
  whenever you change it. Releases are the tags that start with `v`.
- A migration must work with everything older releases may have stored, and cannot wait for anything.
  Test it with such data.
- Storage can fail, for example if the visitor has blocked it. Show that, and keep the app usable. Store
  nothing after a failed read, because that would replace the real data.
- Never change `id` in `app.config.ts` after the first release, or visitors lose their data.
- To test several builds next to each other, use `serveBuild` in a browser test.
- A change to `src/core/storage.ts` must still read the databases of all earlier releases, and old
  releases keep running with their old code.
