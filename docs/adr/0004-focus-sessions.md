# 4. Focus sessions

Status: accepted, 23 December 2026

## Context

A session must time work accurately across pauses, reloads and lost replies, and keep its history
when the things it is linked to change.

## Decision

- The state machine and time arithmetic are pure functions in `src/domain/sessions`.
- Time is the sum of the active segments, stamped by the server. The browser corrects its timer by
  the difference between the two clocks.
- The browser makes the session ID, so a repeated start returns the same session. Repeating a
  pause, resume, finish or discard changes nothing.
- Two partial unique indexes allow one running or paused session per user and one open segment per
  session, so two tabs cannot race each other.
- Starting on an unchanged day of a repeat saves that day as a block. A later edit to the series
  keeps a saved day that has sessions.
- The calendar works out its session entries from the segments in the browser, which knows the
  time zone. No block is stored for them.

## Consequences

- Starting, pausing and finishing need a connection. The offline outbox comes with recording.
- A forgotten session keeps counting until it is finished or discarded.
- The partial indexes are written by hand in the migration, because the Prisma schema cannot state
  them.
