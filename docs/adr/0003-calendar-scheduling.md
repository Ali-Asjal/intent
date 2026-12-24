# 3. Calendar scheduling

Status: accepted, 22 December 2026

## Context

The calendar needs weekly repeats that can be changed for one day or from a day onwards, and a
day and week grid that works with a pointer and a keyboard.

## Decision

- Repeats are expanded when read. A changed or skipped day is a `TimeBlock` that names its series
  and the date it replaces, so it keeps hiding that date after it moves.
- Changing a day and those after it ends the series and starts a new one. Later single-day changes
  move to the new series.
- Changing every day leaves a day that has sessions at the time it was planned for, so planned and
  actual time can still be compared. Its title and links do change.
- A repeat on several weekdays can move only one day at a time. Moving Monday to Tuesday would
  otherwise turn Monday to Friday into Tuesday to Saturday.
- A finished repeating task leaves the days after the one it was finished on. The browser decides,
  because the server doesn't know the visitor's local day.
- The grid is our own. Overlap layout, snapping and horizon grouping are pure functions in
  `src/domain/schedule`.
- dnd-kit handles pointer drags only. Arrow keys on a focused block or empty time do the same jobs,
  with a preview that Enter saves and Escape discards.

## Consequences

- Skipped days are stored as rows, and every query for blocks has to leave them out.
- An edit that also adds a milestone happens in one transaction, so neither is left without the
  other.
- "All future days" gives the series a new ID, which the browser chooses.
- Times are local, so a repeat keeps its clock time across daylight saving changes.
