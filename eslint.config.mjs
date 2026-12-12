import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';

/**
 * NOTE: typescript-eslint currently does not support TypeScript 7.0
 * (see https://github.com/typescript-eslint/typescript-eslint/issues/10940).
 * Type checking for .ts/.tsx files runs via `npm run lint` (tsc -p tsconfig.app.json / tsconfig.server.json with strict: true).
 * Once typescript-eslint supports TS >=7.1 (or a side-by-side TS 6 API package is added),
 * re-enable tseslint.configs.recommended + react-hooks rules here for TS/TSX files.
 */
export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      '.playwright-cli/**',
      'public/assets/**',
      '**/*.d.ts',
    ],
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    ...js.configs.recommended,
  },
  prettierConfig,
];
