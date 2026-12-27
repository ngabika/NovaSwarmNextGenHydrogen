import { ApiError, errorKey } from "./api";
import { useI18n } from "./i18n";
import type { MessageKey } from "./i18n";

/** Hiba -> felület nyelvű üzenet (+ HTTP státusz, ha van). */
export function useErrorText() {
  const { t } = useI18n();
  return (e: unknown): string => {
    // Helyi validációs hiba már a felület nyelvén készült.
    if (e instanceof Error && !(e instanceof ApiError) && e.message) return e.message;
    const { key, status } = errorKey(e);
    const base = t(key as MessageKey);
    return status ? `${base} (${t("errors.httpStatus")}: ${status})` : base;
  };
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex items-center gap-3 my-3 text-sm text-slate-200 cursor-pointer min-h-[44px]">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative shrink-0 w-12 h-7 rounded-full transition ${
          checked ? "bg-gradient-to-r from-accent to-accent2" : "bg-panel2 border border-line"
        }`}
      >
        <span
          className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${
            checked ? "start-[22px]" : "start-0.5"
          }`}
        />
      </button>
      <span>{label}</span>
    </label>
  );
}

export const fmtBytes = (b: number) => {
  if (!Number.isFinite(b) || b < 0) return "—";
  if (b >= 2 ** 30) return `${(b / 2 ** 30).toFixed(1)} GB`;
  if (b >= 2 ** 20) return `${(b / 2 ** 20).toFixed(0)} MB`;
  if (b >= 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${Math.round(b)} B`;
};
