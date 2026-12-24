# 6. Hosting and security

Status: accepted, 23 December 2026

## Context

The app is about to be public. It has guests who never come back, and will later ask for the camera.

## Decision

- Vercel and Neon. The build applies migrations over a direct connection, because a pooled one
  can't hold the lock they need.
- A content security policy with a new nonce for each page, set in `src/proxy.ts`. Only scripts the
  server marked can run. The camera is limited to this site and the microphone is off.
- A daily request deletes guests older than a day, expired sign-ins and old rate limits. It needs a
  secret, and is refused when none is set.
- Accounts are deleted through `/api/v1/account`. The auth library's own way refuses anyone who
  signed in over a day ago.

## Consequences

- Every page is rendered for each request, since a stored page can't have a new nonce.
- Styles may be inline, because dialogs add some that carry no nonce.
- Zod can't write faster code in the browser, so it is told not to try. Schemas import it from
  `src/contracts/zod.ts`.
- Recording may need `'wasm-unsafe-eval'` in the policy.
- A guest can last up to two days, as the clean-up runs once a day.
