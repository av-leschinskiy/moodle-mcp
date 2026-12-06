// @ts-check
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**'] },

  ...tseslint.configs.recommended,

  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      // Promise rules require type information. Explicit void expressions in the
      // logger and login mark promises intentionally left unawaited and allow
      // the linter to catch accidental omissions elsewhere. The typecheck
      // configuration includes tests as well as production code.
      parserOptions: {
        project: ['./tsconfig.typecheck.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',

      // Enable the type-aware rules that catch asynchronous programming errors.
      // Moodle responses are typed as unknown, so no-unsafe-* would flag every
      // tool. The ToolDef contract requires async execute methods, including
      // test doubles, so require-await would flag valid implementations.
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/return-await': ['error', 'in-try-catch'],
    },
  },

  prettier,
);
