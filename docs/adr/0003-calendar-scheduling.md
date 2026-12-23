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
- The grid is our own. Overlap layout, snapping and horizon grouping are pure functions in
  `src/domain/schedule`.
- dnd-kit handles pointer drags only. Arrow keys on a focused block or empty time do the same jobs,
  with a preview that Enter saves and Escape discards.

## Consequences

- Skipped days are stored as rows, and every query for blocks has to leave them out.
- "All future days" gives the series a new ID.
- Times are local, so a repeat keeps its clock time across daylight saving changes.
