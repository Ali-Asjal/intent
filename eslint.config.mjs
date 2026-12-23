import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier/flat';
import tseslint from 'typescript-eslint';

const prisma = {
  regex: '^(@prisma/|prisma(/|$))|generated/prisma',
  message: 'Only src/server may use Prisma.',
};
const serverCode = {
  regex: '^(@/|\\.{1,2}/)(.*/)?server(/|$)',
  message: 'Server code cannot be imported here.',
};
const framework = {
  regex: '^(react|react-dom|next)(/|$)',
  message: 'This layer must stay framework-free.',
};
const uiCode = {
  regex: '^(@/|\\.{1,2}/)(.*/)?(app|components|features)(/|$)',
  message: 'This layer cannot depend on the UI.',
};

const restrictImports = (...patterns) => ({
  'no-restricted-imports': ['error', { patterns }],
});

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    files: ['**/*.{ts,tsx,mts}'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-nocheck': true, 'ts-expect-error': 'allow-with-description' },
      ],
    },
  },

  // Architecture boundaries. These file groups must not overlap, because a later
  // `no-restricted-imports` entry replaces an earlier one instead of adding to it.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/server/**', 'src/domain/**', 'src/media/**'],
    rules: restrictImports(prisma),
  },
  {
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: {
      ...restrictImports(prisma, framework, serverCode, uiCode, {
        regex: '^(@/|\\.{1,2}/)(.*/)?media(/|$)|^idb(/|$)',
        message: 'Domain code must stay pure.',
      }),
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'navigator',
        'location',
        'self',
        'localStorage',
        'sessionStorage',
        'indexedDB',
        'fetch',
      ],
    },
  },
  {
    files: ['src/media/**/*.{ts,tsx}'],
    rules: restrictImports(prisma, framework, serverCode, uiCode),
  },

  prettier,
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'coverage/**',
    'next-env.d.ts',
    'playwright-report/**',
    'test-results/**',
    'src/server/db/generated/**',
  ]),
]);
