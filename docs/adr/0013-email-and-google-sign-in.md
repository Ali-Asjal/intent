# 13. Email and Google sign-in

Status: accepted, 24 December 2026. Confirming addresses and new passwords came later, and changed
what is marked below: see `0014-email-confirmation-and-reset.md`.

## Context

Only people with a GitHub account could keep their work and open it on another device. Everyone else
had a guest account, which is deleted after a day.

## Decision

- **Email with a password, and Google**, beside GitHub and guests, all through Better Auth. The
  tables it already had are enough, so there is no migration.
- **Google and GitHub show only where they are set up.** Previews have neither, because both return
  to one fixed address. Email works in previews. _(Changed: only with mail.)_
- **Google and GitHub accounts with the same address are one account,** as long as each site has
  confirmed the address.
- **An account made with a password is never joined to one of theirs.** _(Changed: it is, once its
  address is confirmed.)_ The app doesn't send mail, so nothing proves that whoever chose the
  password owns the address. Otherwise someone could sign up with another person's address, wait for
  them to use Google, and share their account.
- **Passwords have 8 to 128 characters,** with no rules about which. Better Auth stores a scrypt hash.
- **Limits by address, every 10 minutes:** 10 sign-ins with a password and 5 new accounts.
- **One set of rules.** The form and the server both use the schemas in `src/contracts/sign-in.ts`.
- A wrong password and an unknown address get the same answer.

## Consequences

All but the last of these have changed.

- **A forgotten password can't be reset,** and an address isn't confirmed. Both need a service that
  sends mail.
- Someone can sign up with an address that isn't theirs, which stops its owner from using it here.
  They get no further than that.
- Creating an account says when an address is taken. Hiding that also needs mail.
- Someone who joined with Google or GitHub can't add a password.
- Guests still can't keep what they made when they create an account. _(Changed: see
  `0015-connected-accounts-and-guest-upgrade.md`.)_
