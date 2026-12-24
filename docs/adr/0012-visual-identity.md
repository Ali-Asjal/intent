# 12. Visual identity

Status: accepted, 24 December 2026

## Context

The first look used blue-grey surfaces, an orange accent that didn't match the gold logo, and
whichever serif the system had. It needed an identity of its own, and a dark theme that is black
rather than grey, without changing what the app does or where things are.

## Decision

- **Gold is the only accent, and it comes from the logo.** It has two forms, because it is too pale
  to read on white: `primary` fills things that have dark words on them, and `highlight` is for gold
  words, icons and thin lines. Red is kept for a camera that is on, the current time, what can't
  be undone and what is wrong in a form.
- **Three themes:** dark on true black, light on warm white, and a neutral grey for those who prefer
  it. Without a choice the system decides between light and dark. Grey is only ever chosen.
- **All colours are in `src/app/themes.css`.** Type, corners, shadows and motion are in
  `src/app/globals.css`. Components use the names given there, not colours of their own.
- **Satoshi** is the typeface, and **Instrument Serif** is used for a few titles through the
  `editorial` class. Times and totals are never in the serif: its 1 looks like an l, and its
  figures differ in width, which makes a timer shake.
- **Both fonts are served by the app.** Instrument Serif is open source and is in the repository.
  Satoshi's licence allows an app to serve it but not a repository to share it, or anyone to cut it
  down. So `scripts/fonts.ts` downloads it on install, checks it against a known checksum, and Git
  ignores it.
- **Motion answers something:** a press, a change of state, a window coming or going, or a new theme.
  Nothing moves for people who ask for less motion.
- Lists to choose from keep the browser's own `select`, styled with `appearance: base-select` where
  that exists.

## Consequences

- An install without a connection still works. The app then shows the system's font, and
  `npm run fonts` tries again.
- A new version of Satoshi needs its address and checksum changed by hand.
- Browsers without `base-select` show their own list when a menu opens.
- The stickers on a timelapse are built from the logo's letter, the diamond that dots it and the same
  two fonts, each laid out in its own way. They use the page's fonts, so a worker loads them before it exports one. Its
  timers stay in the system's font, because a canvas can't ask Satoshi for figures of equal width.
- Clips exported before this keep the look they were made with.
