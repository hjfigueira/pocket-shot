// Lint rules: typescript-eslint's strict, type-aware set (the TypeScript counterpart of PHPStan's strict levels),
// with formatting left to Prettier.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['dist/', 'coverage/', 'playwright-report/', 'test-results/', 'client/src/content/'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      // numbers and booleans in template strings are fine and common in this code
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true, allowBoolean: true }],
      // `() => doSomething()` as a callback is a readable shorthand; only flag void used as a value elsewhere
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
    },
  },
  { files: ['server/**', 'test/**', 'e2e/**', '*.config.*'], languageOptions: { globals: globals.node } },
  { files: ['client/**'], languageOptions: { globals: globals.browser } },
  { files: ['client/public/sw.js'], languageOptions: { globals: globals.serviceworker } },
  { files: ['**/*.js'], ...tseslint.configs.disableTypeChecked },
  prettier,
);
