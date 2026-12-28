import globals from "globals";
import tseslint from "typescript-eslint";
import tsParser from "@typescript-eslint/parser";
import tsPlugin from "@typescript-eslint/eslint-plugin";
import reactHooks from "eslint-plugin-react-hooks";

// Explicit fájllista: a repóban maradt régi (0.8 előtti) fájlok nem részei
// az aktuális suite-nak (törlésük connector-korlát, lásd README).
// Őszinte, de nem formázási lint: szintaxis/hatókör hibák és néhány
// valós hibaminta. A 0.9.4-ből átemelt modulok stílusát nem írjuk át.
export default [
  { ignores: ["dist/**", "node_modules/**"] },
  {
    files: ["server/**/*.ts"],
    languageOptions: {
      parser: tseslint.parser,
      globals: { ...globals.node },
    },
    rules: {
      "no-dupe-keys": "error",
      "no-dupe-args": "error",
      "no-unreachable": "error",
      "no-constant-condition": ["error", { checkLoops: false }],
      "no-fallthrough": "error",
      "no-self-assign": "error",
      "no-unsafe-negation": "error",
      "use-isnan": "error",
      "valid-typeof": "error",
    },
  },
  {
    files: ["test/*.test.js", "scripts/*.mjs"],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      "no-dupe-keys": "error",
      "no-unreachable": "error",
      "no-constant-condition": ["error", { checkLoops: false }],
      "no-fallthrough": "error",
      "use-isnan": "error",
      "valid-typeof": "error",
    },
  },
  {
    files: ["src/**/*.tsx", "src/**/*.ts"],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaVersion: 2022, sourceType: "module" },
    },
    plugins: { "@typescript-eslint": tsPlugin, "react-hooks": reactHooks },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
];
