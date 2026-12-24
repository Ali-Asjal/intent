# Privacy

## What is kept

| What                                             | Where        | For how long                        |
| ------------------------------------------------ | ------------ | ----------------------------------- |
| Goals, milestones, calendar blocks, sessions     | The database | Until deleted, or with the account  |
| Name and email address                           | The database | Until the account is deleted        |
| Picture and sign-in tokens from Google or GitHub | The database | Until the account is deleted        |
| Password, only as a hash that can't be read back | The database | Until the account is deleted        |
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

Timelapse clips are made, edited and kept in the browser too. The account keeps only details of each
clip: its shape, length, size and a random name for the browser holding it. Your edits stay in the
browser. Nothing is written on a clip unless you add it.

Discarding or deleting a session deletes its frames, clip and edits, and so does deleting the account.
Signing out asks whether to delete them. After a session is deleted on another device, they go the
next time the app is opened here. Those of a guest account that has expired, or of an account
deleted on another device, stay until the browser’s data for the site is cleared.

## Your choices

Settings offers a file of everything kept about an account, and deletes the account at once.
