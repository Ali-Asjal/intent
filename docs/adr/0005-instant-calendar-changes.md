# 5. Instant calendar changes

Status: accepted, 23 December 2026

## Context

Every calendar change waited for a save and then a fetch before it showed. A dropped block jumped
back first, and two quick changes could undo each other. A hosted database makes the wait longer.

## Decision

- Each change is shown at once, as a prediction laid over the fetched blocks. Changes are sent one
  after another, and a prediction is dropped once its change is saved or refused. Predictions are
  pure functions with unit tests, in `src/features/schedule/predict.ts`.
- The browser makes the IDs of new blocks, series and task milestones, so something new can be
  changed again before the server replies. An ID already in use by someone else is not found.
- Blocks are fetched by month, in whole weeks. The day, week and month views share them, and the
  months either side are fetched ahead.
- A removal is sent only once it can no longer be undone: when its message goes away, or the page
  is hidden or closed.
- The tab keeps a list of changes the server hasn't confirmed. If the page is reloaded first, the
  next one shows and sends them again. Every request is safe to repeat.

## Consequences

- A repeat changed from one day onwards, or on every day, can't be undone from its message.
- A wrong guess, such as moving a day that has sessions, corrects itself when the blocks are
  fetched.
- Another tab sees a removal a few seconds late.
- Closing the tab, rather than reloading it, can lose changes still waiting behind a slow one.
- Sessions don't use this. They show the server's reply, because the server keeps the time.
