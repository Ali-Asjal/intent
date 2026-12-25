# 14. Confirming addresses and forgotten passwords

Status: accepted, 24 December 2026

## Context

Anyone could make an account with an address that wasn't theirs, and a forgotten password lost the
account for good. Both need mail. There is no domain to send it from yet, and mail services only
deliver to other people from a domain whose owner has set it up.

## Decision

- **Resend sends the mail,** with one `fetch` from the server and no new dependency. It sits behind
  the `Mailer` interface in `src/server/mail`.
- **No mail, no passwords.** Without `RESEND_API_KEY` and `MAIL_FROM`, the start page offers only
  Google, GitHub and guests, the server refuses passwords, and the pages below don't exist. An
  account whose password can't be recovered is worse than none.
- **Local work writes messages to a folder,** `MAIL_OUTBOX`, and sends nothing. It comes before
  Resend, and is ignored unless the app is on localhost.
- **An address has to be confirmed before signing in.** Signing in too early sends a new link.
- **Links open a page with a button.** Mail scanners open every link, and would otherwise confirm
  accounts by themselves. The token comes after the `#`, so opening a link never puts it in a
  server's log.
- **Confirming doesn't sign in.** Someone who confirms an account they didn't make still can't use it
  without choosing a password of their own.
- **A new password** proves who owns the address, ends every sign-in and cancels the other links.
  Links work once, for an hour. Those that confirm an address last a day.
- **The same answer for every address,** when signing up, asking for a link or asking again. Only the
  owner is told, by mail. Messages go out after the answer, so that neither a slow mail service nor
  a failing one gives anything away.
- **Nothing a person typed goes in a message,** since anyone can enter someone else's address.
- **Limits by IP address, every 10 minutes:** 5 requests for each kind of message and 10 new
  passwords.

## Consequences

- `requireLocalEmailVerified` stays on. Google and GitHub now open an account made with a password,
  but only once its address is confirmed.
- **Accounts made with a password before this can't be opened where mail isn't set up.** They keep
  everything, and need to confirm their address once it is.
- Previews offer guest access only, unless they are given a key.
- Someone who joined with Google or GitHub can add a password through "Forgot password?".
- If a message can't be sent, the person isn't told. Only the kind of failure is logged.
- The limits don't stop many computers from sending messages to one address.
- Someone who confirms an account they didn't make, against what the page says, and then uses Google
  shares it with whoever chose the password, until they choose a new one.
