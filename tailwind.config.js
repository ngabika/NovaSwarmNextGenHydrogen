/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/App.tsx", "./src/components/DocsPanel.tsx", "./src/components/OverviewPanel.tsx", "./src/components/SettingsPanel.tsx", "./src/components/TerminalPanel.tsx", "./src/components/WizardPanel.tsx", "./src/lib/i18n.tsx", "./src/lib/ui.tsx", "./src/main.tsx"],
  theme: {
    extend: {
      colors: {
        ink: "#0b0f17",
        panel: "#121826",
        panel2: "#182032",
        line: "#26314a",
        muted: "#94a3b8",
        accent: "#4da3ff",
        accent2: "#7c5cff",
        ok: "#34d399",
        warn: "#fbbf24",
        danger: "#f87171",
      },
      boxShadow: { card: "0 18px 50px rgba(0,0,0,.45)" },
      fontFamily: {
        sans: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
};
