import React from 'react';
import type { LanguageCode, Settings } from '../../../shared/types';
import { InfoHint } from '../InfoHint';
import { SUPPORTED_LANGUAGES } from '../../locales/translations';
import {
  applyAccessibilityToDocument,
  setAccessibilityPrefs,
  type UiFontScale,
} from '../../utils/uiPrefs';
import type { SettingsSectionProps } from './settingsTypes';

interface Props extends SettingsSectionProps {
  telegramToken: string;
  setTelegramToken: (value: string) => void;
}

/** Alap beállítások: Megjelenés, Költségkeret, Telegram és akadálymentesítés. */
export const SettingsBasicSection: React.FC<Props> = ({
  form,
  setForm,
  settings,
  tx,
  telegramToken,
  setTelegramToken,
}) => {
  return (
    <>
      <div id="settings-group-alap" className="space-y-4 scroll-mt-20">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {tx('Alap beállítások')}
          </h3>
          <span className="text-[11px] font-mono text-slate-500">
            {tx('Mindennapi használathoz')}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="set-lang"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              <span>{tx('Felület és Hangkimenet Nyelve')}</span>
              <InfoHint
                theme="light"
                label={tx('Nyelv')}
                description={tx(
                  'A felület gombjai, értesítései és a felolvasó hang is ezen a nyelven szólal meg.'
                )}
              />
            </label>
            <select
              id="set-lang"
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value as LanguageCode })}
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} ({l.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="set-theme-mode"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              <span>{tx('Megjelenési Téma')}</span>
              <InfoHint
                label={tx('Megjelenési téma')}
                text={tx('Világos, sötét vagy nagy kontrasztú megjelenés választása.')}
              />
            </label>
            <select
              id="set-theme-mode"
              value={form.themeMode || 'light'}
              onChange={(e) =>
                setForm({ ...form, themeMode: e.target.value as Settings['themeMode'] })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              <option value="light">{tx('Világos (Light)')}</option>
              <option value="dark">{tx('Sötét Mód (Dark)')}</option>
              <option value="high_contrast">{tx('Magas Kontraszt')}</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="set-budget"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              <span>{tx('Globális Napi Költséglimit (USD)')}</span>
              <InfoHint
                theme="light"
                label={tx('Napi költséglimit')}
                description={tx(
                  'Maximális napi dollárkeret fizetős AI modellekre. Ha eléri, automatikusan átvált ingyenes vagy helyi modellre.'
                )}
              />
            </label>
            <input
              id="set-budget"
              type="number"
              step="0.1"
              min="0"
              value={form.dailyCostLimitUsd}
              onChange={(e) => setForm({ ...form, dailyCostLimitUsd: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>

          <div>
            <label
              htmlFor="set-ollama-url"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Lokális Ollama URL')}
            </label>
            <input
              id="set-ollama-url"
              type="text"
              value={form.ollamaUrl}
              onChange={(e) => setForm({ ...form, ollamaUrl: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>

          <div>
            <label
              htmlFor="set-ollama-model"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Lokális Ollama Modell')}
            </label>
            <input
              id="set-ollama-model"
              type="text"
              value={form.ollamaModel}
              onChange={(e) => setForm({ ...form, ollamaModel: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>

          <div>
            <label
              htmlFor="set-tg-chat"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              <span>{tx('Fő Telegram Chat ID')}</span>
              <InfoHint
                theme="light"
                label="Telegram Chat ID"
                description={tx(
                  'A saját Telegram fiókod vagy csoportod azonosítója. Biztonsági okból csak az itt megadott azonosítók vezérelhetik a botot.'
                )}
              />
            </label>
            <input
              id="set-tg-chat"
              type="text"
              value={form.telegramChatId}
              onChange={(e) => setForm({ ...form, telegramChatId: e.target.value })}
              placeholder={tx('pl. 582910394')}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>

          <div>
            <label
              htmlFor="set-tg-token"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Telegram Bot Token {settings.telegramHasToken ? tx('(konfigurálva)') : ''}
            </label>
            <input
              id="set-tg-token"
              type="password"
              value={telegramToken}
              onChange={(e) => setTelegramToken(e.target.value)}
              placeholder={tx('Új token megadása...')}
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>

          <div className="flex flex-col justify-center gap-2 pt-2">
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.telegramEnabled}
                  onChange={(e) => setForm({ ...form, telegramEnabled: e.target.checked })}
                />
                <span>{tx('Kétirányú Telegram gateway aktív')}</span>
              </label>
              <InfoHint
                label="Telegram gateway"
                text={tx(
                  'Telefonról is tudsz parancsokat küldeni és értesítéseket kapni. Csak a fent megadott Telegram Chat ID-kről fogad el üzenetet.'
                )}
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.privacyMaskEnabled)}
                  onChange={(e) => setForm({ ...form, privacyMaskEnabled: e.target.checked })}
                />
                <span>{tx('Kávézó Mód (Privacy Mask) — összegek elrejtése')}</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Batch 01: Akadálymentesítés, Adatvédelem & Platform */}
      <div
        data-testid="settings-platform-accessibility-card"
        id="settings-group-megjelenes"
        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx('Akadálymentesítés, Hibajelentés és Külső API')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tx(
                'Betűméret skála, kontrasztos megjelenés, opcionális helyi hibajelentő és read-only külső token hozzáférés.'
              )}
            </p>
          </div>
          <a
            href="/api/platform/reliability/config/export"
            download="novaswarm-config-export.json"
            className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 whitespace-nowrap"
          >
            {tx('Konfig Export (JSON)')}
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="set-ui-font-scale"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Betűméret skála')}
            </label>
            <select
              id="set-ui-font-scale"
              value={form.uiFontScale || 'normal'}
              onChange={(e) => {
                const nextScale = e.target.value as UiFontScale;
                setForm({ ...form, uiFontScale: nextScale });
                const saved = setAccessibilityPrefs({
                  fontScale: nextScale,
                  highContrast: Boolean(form.highContrastMode),
                });
                applyAccessibilityToDocument(saved);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="normal">{tx('Normál (100%)')}</option>
              <option value="large">{tx('Nagy (112.5%)')}</option>
              <option value="xl">{tx('Extra nagy (125%)')}</option>
            </select>
          </div>

          <div className="flex flex-col justify-center gap-2 pt-1">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.highContrastMode)}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setForm({ ...form, highContrastMode: checked });
                  const saved = setAccessibilityPrefs({
                    fontScale: (form.uiFontScale as UiFontScale) || 'normal',
                    highContrast: checked,
                  });
                  applyAccessibilityToDocument(saved);
                }}
              />
              <span>{tx('Magas kontrasztú mód (WCAG fókusz)')}</span>
            </label>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.localErrorReporterEnabled)}
                onChange={(e) => setForm({ ...form, localErrorReporterEnabled: e.target.checked })}
              />
              <span>{tx('Helyi anonimizált hibajelentő (opt-in, csak helyben)')}</span>
            </label>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.scopedApiTokensEnabled)}
                onChange={(e) => setForm({ ...form, scopedApiTokensEnabled: e.target.checked })}
              />
              <span>{tx('Külső read-only Bearer API tokenek engedélyezése')}</span>
            </label>
          </div>
        </div>
      </div>
    </>
  );
};
