// Commit messages and pull request text carry no co-author or tool credit lines.
export const creditLine = /^\W*(co-authored-by\s*:|generated (with|by)\b)/imu;

const config = {
  extends: ['@commitlint/config-conventional'],
  plugins: [
    {
      rules: {
        'no-credit-lines': ({ raw }) => [
          !creditLine.test(raw ?? ''),
          'remove co-author trailers and "generated with" notes',
        ],
      },
    },
  ],
  rules: {
    'no-credit-lines': [2, 'always'],
    // Pull request descriptions are checked with these rules too, and often hold long links.
    'body-max-line-length': [0],
    'footer-max-line-length': [0],
  },
};

export default config;
