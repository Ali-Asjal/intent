# 11. Tags and focus stats

Status: accepted, 24 December 2026

## Context

Stats should show what kind of work the time went on, over any stretch, and let someone look back
to a day or a session. Goals alone are too narrow for that: several goals can be one kind of work,
and some sessions have no goal.

## Decision

- A **tag** is a short piece of text on a goal, or on a session without one. There is no table of
  tags. Five are suggested, anyone can write their own, and capitals don't make a new one.
- A session with a goal always counts under the goal's tag, so changing the goal's tag changes its
  history too. A session's own tag waits underneath and shows if the goal is taken off.
- Deleting a goal copies its tag to its sessions, because the history outlives the goal.
- **Stats are worked out in the browser** from the list of sessions it already has. Each session is
  cut at every full hour, in the time zone it was done in, and every total, bar and calendar day
  adds up those same pieces. Nothing is stored.
- Tags have fixed chart colours: the suggested ones first, then the person's own in the order they
  were first used. Past eight they share a grey.
- The graph is plain HTML, so no chart library is added.

## Consequences

- Renaming a tag means changing each goal and session that has it.
- The whole history is loaded to show stats. That is small text, but an account with many thousands
  of sessions would need totals from the server.
- A daily average counts only days with focus. A streak doesn't end until a day is over.
