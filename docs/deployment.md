# Deployment

Intent runs on Vercel with a Neon Postgres database. `vercel.json` holds the build command, which
applies database migrations before building, and a daily clean-up.

## First deployment

1. **Vercel:** import the GitHub repository. Leave the build settings as they are.
2. **Neon:** add it to the project through Vercel's integration, for Production and Preview, with a
   database branch for each preview. It sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`. Put the
   database and the functions in the same region.
3. **Environment variables**, for the environments shown:

   | Name                                       | Environment         | Value                                  |
   | ------------------------------------------ | ------------------- | -------------------------------------- |
   | `BETTER_AUTH_SECRET`                       | Production, Preview | A long random value, different in each |
   | `BETTER_AUTH_URL`                          | Production          | The address, such as `https://…`       |
   | `CRON_SECRET`                              | Production          | A long random value                    |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Production          | From the Google OAuth client           |
   | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Production          | From the GitHub OAuth app              |
   | `RESEND_API_KEY`, `MAIL_FROM`              | Production          | Optional. See **Mail** below           |

   Leave `DATABASE_POOL_MAX`, `AUTH_GUEST_LIMIT`, `AUTH_EMAIL_LIMIT`, `API_CHANGE_LIMIT` and `MAIL_OUTBOX` unset. They are
   for local work.

4. **Google sign-in:** in the Google Cloud console, set up the consent screen and create an OAuth
   client for a web application, with the redirect URI `<BETTER_AUTH_URL>/api/auth/callback/google`.
   It needs no scopes beyond the email address and profile. On the Branding page, give the site's
   address as the home page, `<BETTER_AUTH_URL>/privacy` as the privacy policy, and the site's domain
   as the authorised domain. Then publish the app, because until then only listed test users can sign
   in.
5. **GitHub sign-in:** create an OAuth app with the callback
   `<BETTER_AUTH_URL>/api/auth/callback/github`.
6. Deploy, then check the list below.

`.env.example` shows how to make a random value.

## Mail

Signing in with an email address and password needs mail, to confirm addresses and replace forgotten
passwords. Until it is set up, the start page offers only Google, GitHub and guests. An account made
with a password before then can't be opened, but keeps everything.

It needs a domain of your own. A `vercel.app` address can't send mail.

1. Make a Resend account, add the domain and create the DNS records it lists.
2. Make an API key that can only send, and put it in `RESEND_API_KEY`.
3. Set `MAIL_FROM` to a sender on that domain, such as `Intent <hello@example.com>`.
4. Keep click and open tracking off for the domain, so that links go straight to the site.
5. Change the date on the privacy page, which names Resend by itself once mail is set up.
6. Deploy again, then check the last lines of the list below.

## Previews

Every preview needs a database of its own. The build applies migrations to whichever database it is
given, so **never give previews the production address**. Previews offer guest access only, because
Google and GitHub return to one fixed address and mail is set up for production.

## Checks after a deployment

- Enter as a guest. The calendar shows a sample week on the right days.
- Create a goal, plan a repeating week and finish a session on it.
- Sign in with Google and with GitHub, and out again.
- Run the clean-up from the Cron Jobs page in Vercel. It answers 200.
- Enter as a guest, keep the account with Google from Settings, and check that the goals are still
  there. Then connect GitHub, remove it again, and check that the last way can't be removed.
- Delete a test account from Settings.
- With mail: create an account with an email address, confirm it, and sign in on another device. Then
  choose a new password through "Forgot password?", which signs both out.
- Without mail: the start page has no email or password field.

## Going back

Use Vercel's Instant Rollback. It doesn't undo migrations, so a change that removes a column goes
out after the code that stopped using it.

## Finding errors

Each server error is one line of JSON in Vercel's runtime logs. Search for `"event"` to see them
all. `event` says what failed (`api`, `request`, `auth`, `mail` or `clean-up`), with the route, the
kind of error and where in the code it was. There are no error messages, which can quote what people
typed. Next.js also prints errors that no handler caught, with their messages.

Nothing sends an alert, so look at the logs after a release and when someone reports a problem.
How long they are kept depends on the Vercel plan.
