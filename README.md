# Intent

A web-first focus hub: time blocking, goals with milestones, and private webcam timelapses.

> Early development. There is no live demo yet.

## Local setup

Needs Node.js 26 (24 or newer works) and npm.

```sh
npm ci
npm run dev
```

## Checks

| Command                | What it does                                      |
| ---------------------- | ------------------------------------------------- |
| `npm run format:check` | Formatting                                        |
| `npm run lint`         | Lint rules, including the architecture boundaries |
| `npm run typecheck`    | Strict TypeScript                                 |
| `npm test`             | Unit tests                                        |
| `npm run test:e2e`     | Browser tests, using an installed Google Chrome   |
