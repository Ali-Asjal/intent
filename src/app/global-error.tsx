'use client';

import './globals.css';
import ErrorPage from './error';

/** For when even the frame around the pages breaks, so it brings its own. */
export default function GlobalError(props: Readonly<{ error: unknown; retry: () => void }>) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong · Intent</title>
        <ErrorPage {...props} />
      </body>
    </html>
  );
}
