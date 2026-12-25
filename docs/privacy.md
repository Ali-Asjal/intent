# Privacy

What Intent keeps, where it is and how to delete it is on
[the site's privacy page](https://intent-eta-steel.vercel.app/privacy). Its words are in
`src/app/privacy/page.tsx`.

Change that page, and the date on it, in the same pull request as anything that changes:

- what the database or the browser keeps, or for how long
- what Google or GitHub is asked for
- which services handle the data
- what is logged

A guest account is deleted once it is a day old. The clean-up runs once a day, so it can take up to
two days. The same clean-up deletes expired sign-ins and old rate limits.
