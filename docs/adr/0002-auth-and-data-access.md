# 2. Sign-in and data access

Status: accepted, 22 December 2026

## Context

Visitors need to try the app without an account, and every record has to stay private to its
owner. The development machine has no Docker.

## Decision

- Better Auth, with GitHub sign-in and its anonymous plugin for guests. Sessions and rate limits
  are stored in Postgres, so they hold across serverless instances. Email and Google came later: see
  `0013-email-and-google-sign-in.md`.
- Prisma 7 with the `pg` driver adapter, used only in `src/server`.
- Route handlers under `/api/v1` validate input with the schemas in `src/contracts`. Services take
  the signed-in user's ID and include it in every query.
- A milestone refers to its goal by both goal ID and user ID, so the database also refuses a link
  to another user's goal.
- A record that belongs to someone else gets the same 404 as one that doesn't exist.
- Local development uses `prisma dev`. CI uses a Postgres service container.

## Consequences

- `prisma dev` mixes up replies to parallel connections, so local setups limit the pool to one.
- A guest who later signs in another way doesn't keep their guest data. A guest can instead keep it
  from Settings: see `0015-connected-accounts-and-guest-upgrade.md`.
- Guests are deleted once they are a day old. See `0006-hosting-and-security.md`.
