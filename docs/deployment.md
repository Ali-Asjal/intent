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

   Leave `DATABASE_POOL_MAX`, `AUTH_GUEST_LIMIT` and `AUTH_EMAIL_LIMIT` unset. They are for local work.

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

## Previews

Every preview needs a database of its own. The build applies migrations to whichever database it is
given, so **never give previews the production address**. Previews offer email and guest access
only, because Google and GitHub return to one fixed address.

## Checks after a deployment

- Enter as a guest. The calendar shows a sample week on the right days.
- Create a goal, plan a repeating week and finish a session on it.
- Create an account with an email address, sign out, and sign in on another device.
- Sign in with Google and with GitHub, and out again.
- Run the clean-up from the Cron Jobs page in Vercel. It answers 200.
- Delete a test account from Settings.

## Going back

Use Vercel's Instant Rollback. It doesn't undo migrations, so a change that removes a column goes
out after the code that stopped using it.
