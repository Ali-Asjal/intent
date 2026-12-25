# 15. Connected accounts and keeping a guest's work

Status: accepted, 24 December 2026

## Context

Someone could hold only the ways to sign in that happened to share an address, and a guest had no
way to keep what they made.

## Decision

- **A signed-in user can connect Google and GitHub from Settings, at any address**
  (`allowDifferentEmails`). The other site still has to have confirmed it.
- **Connecting needs a sign-in from the last day,** so that whoever finds a browser left signed in
  can't add a way in of their own. Guests are exempt, having no way to sign in again. A password
  needs no such rule, since its link goes to the owner's address.
- **Signing in joins accounts only by address,** as before: the other site has confirmed it, and so
  has Intent. This setting doesn't loosen that.
- **A password is added by mail,** through "Forgot password?", so no new way to set one is needed.
- **Removing a way to sign in goes through `/api/v1`,** not Better Auth's own address, which is
  switched off. Only methods that work on this site count towards the one that has to remain, so a
  password doesn't where there is no mail. The user's row is locked meanwhile, so two removals at
  once can't both succeed. It needs a sign-in from the last day.
- **A guest is upgraded in place,** keeping the same user. Better Auth's anonymous plugin would
  otherwise make a new user and delete the guest with everything in it. Nothing has to be moved, and
  recordings in the browser, which are filed under the user, stay with the account.
- **With Google or GitHub,** the guest connects it. It is refused if the address has an account
  already, since connecting would turn that account's sign-in into one for the guest's.
- **With an email address,** nothing changes until the link sent there is used. The guest's address
  isn't taken meanwhile, so nobody can hold someone else's address by asking. Only the newest link
  works, once, for a day.
- **A link confirmed in another browser ends the guest's sign-in.** Whoever started a guest account
  with someone else's address doesn't stay inside it once the owner confirms.

## Consequences

- A guest can't be merged into an account that already exists.
- Keeping a guest account with an email address needs mail. Without it, only Google and GitHub are
  offered.
- A new password doesn't disconnect Google or GitHub. Someone who got into a browser within a day of
  its sign-in could have connected their own, which Settings shows and can remove.
- Someone who confirms a link they didn't ask for, against what the page says, gets an account whose
  password someone else chose, until they choose a new one.
