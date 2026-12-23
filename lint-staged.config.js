const config = {
  '*.{ts,tsx,mts,js,mjs}': ['eslint --max-warnings=0 --no-warn-ignored', 'prettier --write'],
  '*.{json,md,css,yml,yaml}': 'prettier --write',
};

export default config;
