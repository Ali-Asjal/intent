# Privacy

## What is kept

| What                                             | Where        | For how long                        |
| ------------------------------------------------ | ------------ | ----------------------------------- |
| Goals, milestones, calendar blocks, sessions     | The database | Until deleted, or with the account  |
| Name, email address and picture from GitHub      | The database | Until the account is deleted        |
| Sign-ins, with IP address and browser            | The database | Until they expire or are signed out |
| IP addresses counted to limit sign-in attempts   | The database | About a day                         |
| Display choices, and changes waiting to be saved | The browser  | Until cleared                       |

Guest accounts are deleted with everything in them once they are a day old. The clean-up runs once
a day, so this can take up to two days.

## What is not done

- No analytics, advertising or third-party requests from the pages.
- No microphone access. The browser is told to refuse it.
- Errors are logged by kind only, never with what was typed.

## Recording

The camera is off until you turn it on for a session, and a red dot shows while it records. It
goes off when the session is paused or ends. The microphone is never asked for.

About one picture a second is saved in the browser, and fewer as a session gets long. Footage is
never uploaded. The server is only told that a session was recorded.

Discarding or deleting a session in this browser deletes its footage, and so does deleting the
account. Signing out asks whether to delete it. Footage of a session deleted on another device, or
of a guest account that has expired, stays until the browser’s data for the site is cleared.

## Your choices

Settings offers a file of everything kept about an account, and deletes the account at once.
