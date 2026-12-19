import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],

      /**
       * Twice now a component has crashed on every render because a const was
       * named in a hook's dependency array above the line that declares it.
       * The array is evaluated during render, so the binding is still in its
       * temporal dead zone and throws — "Something went wrong", with nothing
       * in the build or in no-undef to warn you, because the variable does
       * exist, just later.
       *
       * Functions are exempt: hoisted declarations are fine, and forbidding
       * them would mean reordering every helper at the foot of a file.
       */
      'no-use-before-define': ['error', {
        functions: false,
        classes: true,
        variables: true,
        allowNamedExports: false,
      }],
    },
  },
])
