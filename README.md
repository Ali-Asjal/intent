# Intent

A web-first focus hub: time blocking, goals with milestones, and private webcam timelapses.

> Early development. There is no live demo yet.

## Local setup

Needs Node.js 26 (24 or newer works) and npm. Docker isn't needed: the local database is
[`prisma dev`](https://www.prisma.io/docs/postgres/database/local-development).

```sh
npm ci
npm run db:start   # prints the database URL
```

Copy `.env.example` to `.env` and fill it in, then:

```sh
npm run db:deploy
npm run dev
```

Keep `DATABASE_POOL_MAX=1` with `prisma dev`. It returns the wrong rows to parallel connections.

To create a migration (`npm run db:migrate`), also set `SHADOW_DATABASE_URL` as `.env.example`
describes.

`npm ci` also downloads the Satoshi typeface, which its licence keeps out of the repository. If that
fails, the app uses the system's font, and `npm run fonts` tries again.

Guest and email sign-in work with no further setup. Mail is written to the `.mail` folder instead of
being sent, so that is where to find the links for confirming an address or choosing a new password.
Email sign-in is hidden if `MAIL_OUTBOX` is empty. The Google and GitHub buttons show once their ID
and secret are in `.env`:

- **Google:** create an OAuth client for a web application with the redirect URI
  `http://localhost:3000/api/auth/callback/google`.
- **GitHub:** create an OAuth app with the callback URL
  `http://localhost:3000/api/auth/callback/github`.

## Deployment and privacy

See [`docs/deployment.md`](docs/deployment.md) and [`docs/privacy.md`](docs/privacy.md).

## Checks

| Command                    | What it does                                      |
| -------------------------- | ------------------------------------------------- |
| `npm run format:check`     | Formatting                                        |
| `npm run lint`             | Lint rules, including the architecture boundaries |
| `npm run typecheck`        | Strict TypeScript                                 |
| `npm test`                 | Unit tests                                        |
| `npm run test:integration` | API and user isolation tests, against Postgres    |
| `npm run test:e2e`         | Browser tests, using an installed Google Chrome   |

The last two need a running, migrated database.
