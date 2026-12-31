import { fixupConfigRules } from '@eslint/compat';
import { FlatCompat } from '@eslint/eslintrc';
import js from '@eslint/js';
import prettier from 'eslint-plugin-prettier';
import { defineConfig } from 'eslint/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const compat = new FlatCompat({
  baseDirectory: path.dirname(fileURLToPath(import.meta.url)),
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

export default defineConfig([
  {
    extends: fixupConfigRules(compat.extends('@react-native', 'prettier')),
    plugins: { prettier },
    languageOptions: { globals: { BigInt: 'readonly' } },
    rules: {
      'react/react-in-jsx-scope': 'off',
      'prettier/prettier': 'error',
    },
  },
  {
    // These run in Node.js, not in React Native.
    files: ['scripts/**/*.js'],
    languageOptions: {
      globals: { AbortSignal: 'readonly', Buffer: 'readonly' },
    },
    rules: { 'no-bitwise': 'off' },
  },
  {
    ignores: [
      'eslint.config.mjs',
      'node_modules/',
      'lib/',
      'example/dist/',
      '**/build/',
      '**/Pods/',
      '.yarn/',
      'ios/python-mobile/',
      'ios/python-packages/',
      '.python-mobile/',
    ],
  },
]);
