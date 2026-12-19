import parser from '@typescript-eslint/parser'
import globals from 'globals'

export default [
  { ignores: ['dist/**', 'public/**', 'src/data/**', 'coverage/**'] },
  {
    files: ['**/*.{js,jsx,mjs,ts,tsx}'],
    languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: {
      'no-debugger': 'error',
      'no-duplicate-imports': 'error',
      'no-unreachable': 'error',
      'no-constant-condition': ['error', { checkLoops: false }],
      'no-fallthrough': 'error',
      'no-dupe-keys': 'error',
      'no-dupe-else-if': 'error',
      'no-unsafe-finally': 'error',
      'no-async-promise-executor': 'error',
      'no-self-assign': 'error',
      'no-cond-assign': 'error',
      'no-sparse-arrays': 'error',
      'use-isnan': 'error',
      'valid-typeof': 'error',
    },
  },
  {
    files: ['server/**/*.mjs', 'test/**/*.mjs', '*.mjs'],
    languageOptions: { globals: globals.node },
    rules: { 'no-undef': 'error', 'no-unused-vars': ['error', { caughtErrors: 'none' }] },
  },
  {
    files: ['src/**/*.{jsx,js,mjs}', 'agents/**/*.{jsx,js,mjs}'],
    languageOptions: { globals: globals.browser },
    rules: { 'no-undef': 'error', 'no-console': ['error', { allow: ['warn', 'error'] }] },
  },
]
