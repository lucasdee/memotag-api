import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';

export default defineConfig(
  // Build output, generated code (Prisma client, API types) and coverage reports.
  globalIgnores(['dist', 'coverage', 'generated', 'src/generated']),
  js.configs.recommended,
  // With type information, so the rules can see what an expression is: a promise nobody
  // awaits, an `any` spreading through the code, an async function where a callback must
  // return nothing.
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        // Each file is checked with the tsconfig.json nearest to it: the root one for src/,
        // src/__test__/tsconfig.json for the tests. The config files in the root are in
        // neither, so they get a default project.
        projectService: { allowDefaultProject: ['vitest.config.mts', 'prisma.config.ts'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // Off in the tests, where they only flag what tests do on purpose: supertest types every
    // response body as `any`, as are the fakes' arguments; `expect(mock.method)` passes a
    // Vitest mock without its object; and fakes of async APIs are async without awaiting.
    // The rules that catch real test bugs stay on, such as no-floating-promises for an
    // `expect(...).rejects` nobody awaits.
    files: ['src/__test__/**'],
    rules: {
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/unbound-method': 'off',
      '@typescript-eslint/require-await': 'off',
    },
  },
  {
    // Plain JavaScript has no types to check.
    files: ['**/*.{js,mjs}'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    // The Passenger entry point loads the compiled CommonJS server.
    files: ['app.js'],
    languageOptions: { sourceType: 'commonjs' },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  {
    // Local Node scripts, run as ES modules.
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
  prettier,
);
