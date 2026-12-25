# 16. Limits on each account

Status: accepted, 25 December 2026

## Context

Sign-in was rate limited, but a signed-in account, a guest included, could call `/api/v1` as often
as it liked and save any amount. One script could fill the database.

## Decision

- An account can ask for 120 changes a minute through `/api/v1`. Reading isn't counted. Past that
  the answer is 429 with `Retry-After`.
- The count is kept in the database, in the table the auth library uses for its own limits, because
  serverless instances don't share memory. One statement adds to it, so requests arriving together
  are all counted.
- Each kind of record has a maximum per account, far above what a person makes by hand. They are in
  `src/domain/account/limits.ts`. A change past one is refused with 409 and says which.

## Consequences

- Every change costs one more database query.
- The maximums are checked before saving, so requests arriving at once can pass one by a few.
- One person with many accounts is slowed only by the limits on making accounts.
- Reading, including the data export, isn't limited.
