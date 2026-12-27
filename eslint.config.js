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
    files: [
      "server/agents/index.ts",
      "server/agents/phase4a.ts",
      "server/dreaming/index.ts",
      "server/i18n.ts",
      "server/index.ts",
      "server/mcp/index.ts",
      "server/memory/index.ts",
      "server/memory/phase4c.ts",
      "server/providers/index.ts",
      "server/providers/ollama.ts",
      "server/providers/phase4b.ts",
      "server/routes/frontend.ts",
      "server/routes/index.ts",
      "server/routes/legacyUi.ts",
      "server/selfmod/index.ts",
      "server/skills/index.ts",
      "server/skills/phase2.ts",
      "server/state/index.ts",
      "server/system/index.ts",
      "server/system/phase3.ts",
      "server/system/phase5b.ts",
      "server/system/action.ts",
      "server/system/browser.ts",
      "server/system/features.ts",
      "server/system/plus.ts",
      "server/system/round50.ts",
      "server/system/round51.ts",
      "server/system/sandbox.ts",
      "server/telegram/index.ts",
      "server/terminal/index.ts",
    ],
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
    files: [
      "test/backend.test.js",
      "test/phase2.test.js",
      "test/phase3.test.js",
      "test/phase4a.test.js",
      "test/phase4b.test.js",
      "test/phase4c.test.js",
      "test/phase5a.test.js",
      "test/phase5b.test.js",
      "test/server.test.js",
      "test/v0921.test.js",
      "test/v0922.test.js",
      "test/v0924.test.js",
      "test/v0925.test.js",
      "test/v0925a.test.js",
      "test/v0925b.test.js",
      "test/v0925c.test.js",
      "test/v0925d.test.js",
      "test/v0925e.test.js",
    ],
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
    files: [
      "src/App.tsx",
      "src/components/BrowserPanel.tsx",
      "src/components/DocsPanel.tsx",
      "src/components/FilesPanel.tsx",
      "src/components/OverviewPanel.tsx",
      "src/components/SettingsPanel.tsx",
      "src/components/TerminalPanel.tsx",
      "src/components/WizardPanel.tsx",
      "src/lib/api.ts",
      "src/lib/i18n.tsx",
      "src/lib/tts.ts",
      "src/lib/ui.tsx",
      "src/main.tsx",
    ],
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
