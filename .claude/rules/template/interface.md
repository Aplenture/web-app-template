---
paths:
  - "src/**/*.html"
  - "src/**/*.css"
  - "src/landing/**"
  - "src/app/**"
---

# Interface

- Every screen must work on a desktop, a phone in portrait and a phone in landscape. The browser tests
  run in these three sizes, so add one for every new screen.
- Landscape phones are only about 390 pixels high. Check that nothing important is cut off or needs
  scrolling to be found.
- Support touch, mouse and keyboard. Make touch targets at least 44 pixels high and wide, and show
  nothing only on hover.
- Use `dvh` instead of `vh`, because the address bar of a phone changes the height.
- Use real `<button>` and `<a>` elements, and give pictures and icon buttons a text for screen readers.
- Write scripts and styles into files. The content security policy blocks them inside the HTML page,
  also in `onclick` and `style` attributes. It is not active in `npm run dev`, so run the browser tests.
- An address the app contacts belongs in `servers` in `app.config.ts`.
