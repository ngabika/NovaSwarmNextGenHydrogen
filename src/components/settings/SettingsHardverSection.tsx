import React from 'react';
import type { Settings } from '../../../shared/types';
import { InfoHint } from '../InfoHint';
import { CollapsibleSection } from '../ui/SharedPrimitives';
import type { SettingsSectionProps } from './settingsTypes';

/** Rendszer, hardver és válaszstílus csoport. */
export const SettingsHardverSection: React.FC<SettingsSectionProps> = ({
  form,
  setForm,
  tx,
  t,
  defaultOpen,
  forceOpen,
}) => {
  return (
    <CollapsibleSection
      id="settings-group-hardver"
      title="Rendszer, hardver és válaszstílus"
      subtitle={tx('RAM/OOM őrszem, Pi SD-kímélő, brief időpontok, üzemmódok és személyre szabás')}
      defaultOpen={defaultOpen}
      forceOpen={forceOpen}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx('Hardver-Optimalizáló, Pi Védelem & Napi Összefoglalók')}
            </h3>
            <InfoHint
              label={tx('Hardver és napi összefoglalók')}
              text={tx(
                'Automatikusan figyeli a gép memóriáját (különösen Raspberry Pi-n), valamint reggeli és esti rövid áttekintést küld.'
              )}
            />
          </div>
          <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
            {tx('Profil:')} {form.detectedHardwareTier || 'auto'}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="set-ram-wd"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('RAM/OOM Őrszem Küszöb (%)')}
            </label>
            <input
              id="set-ram-wd"
              type="number"
              min="55"
              max="98"
              value={form.ramWatchdogThresholdPercent ?? 85}
              onChange={(e) =>
                setForm({ ...form, ramWatchdogThresholdPercent: Number(e.target.value) })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>
          <div>
            <label
              htmlFor="set-morning-brief"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Reggeli Brief Időpont (HH:MM)')}
            </label>
            <input
              id="set-morning-brief"
              type="text"
              value={form.morningBriefTime || '07:30'}
              onChange={(e) => setForm({ ...form, morningBriefTime: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>
          <div>
            <label
              htmlFor="set-evening-brief"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Esti Összefoglaló Időpont (HH:MM)')}
            </label>
            <input
              id="set-evening-brief"
              type="text"
              value={form.eveningBriefTime || '21:00'}
              onChange={(e) => setForm({ ...form, eveningBriefTime: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>
          <div>
            <label
              htmlFor="set-gpio-fan"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('GPIO Termikus Ventilátor Pin (opc.)')}
            </label>
            <input
              id="set-gpio-fan"
              type="number"
              min="0"
              max="53"
              value={form.gpioFanPin ?? ''}
              placeholder={tx('pl. 17')}
              onChange={(e) =>
                setForm({
                  ...form,
                  gpioFanPin: e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.hardwareAutoOptimize !== false}
              onChange={(e) => setForm({ ...form, hardwareAutoOptimize: e.target.checked })}
            />
            <span>
              {tx(
                'Hardver-Adaptív Auto-Optimalizáló aktív induláskor (CPU/RAM/GPU alapú finomhangolás)'
              )}
            </span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.sdCardSparingMode)}
              onChange={(e) => setForm({ ...form, sdCardSparingMode: e.target.checked })}
            />
            <span>
              {tx(
                'SD-kártya Kímélő Mód (gyors telemetria pufferelése memóriában íráscsökkentéssel)'
              )}
            </span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.hybridLocalFirst !== false}
              onChange={(e) => setForm({ ...form, hybridLocalFirst: e.target.checked })}
            />
            <span>
              {tx(
                'Hibrid Kontextus Routing (egyszerű feladatok helyi Ollama modellen, nehéz kódolás felhőben)'
              )}
            </span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.telegramVoiceReplyEnabled !== false}
              onChange={(e) => setForm({ ...form, telegramVoiceReplyEnabled: e.target.checked })}
            />
            <span>
              {tx('Telegram Walkie-Talkie (hangüzenetre automatikus Opus hangválasz küldése)')} —
              gazdagépi espeak-ng szükséges hozzá
            </span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.selfHealingDaemonEnabled !== false}
              onChange={(e) => setForm({ ...form, selfHealingDaemonEnabled: e.target.checked })}
            />
            <span>{tx('Eseményvezérelt Öngyógyító Démon + Automatikus Inbox Triage')}</span>
          </label>
        </div>
      </div>

      {/* LAN Sentinel, Docker Auto-Heal & Mesh Offload */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {tx('Hálózat-Őrszem, Konténer-újraindító & Gép-megosztás')}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="set-speed-int"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('LAN & Sebességmérés Intervallum (perc)')}
            </label>
            <input
              id="set-speed-int"
              type="number"
              min="10"
              max="1440"
              value={form.speedtestIntervalMinutes ?? 60}
              onChange={(e) =>
                setForm({ ...form, speedtestIntervalMinutes: Number(e.target.value) })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>
        </div>
        <div className="space-y-2">
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.lanSentinelAutoAlert !== false}
              onChange={(e) => setForm({ ...form, lanSentinelAutoAlert: e.target.checked })}
            />
            <span>
              {tx('LAN Őrszem azonnali Telegram riasztás ismeretlen MAC-cím csatlakozásakor')}
            </span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.dockerAutoHealEnabled !== false}
              onChange={(e) => setForm({ ...form, dockerAutoHealEnabled: e.target.checked })}
            />
            <span>{tx('Docker Watchtower automatikus leállt / hibás konténer újraindítás')}</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.meshOffloadEnabled !== false}
              onChange={(e) => setForm({ ...form, meshOffloadEnabled: e.target.checked })}
            />
            <span>
              {tx('Swarm Mesh automatikus GPU / workstation node feladat-kiosztás engedélyezve')}
            </span>
          </label>
        </div>
      </div>

      {/* Universal OS, Local LLM Tuning & UI Density */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {tx('Üzemmódok, Helyi AI Hangolás & Felület Sűrűsége')}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="set-op-mode"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Üzemmód Profil')}
            </label>
            <select
              id="set-op-mode"
              value={form.operatingMode || 'normal'}
              onChange={(e) =>
                setForm({ ...form, operatingMode: e.target.value as Settings['operatingMode'] })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              <option value="normal">{tx('Normál')}</option>
              <option value="focus">{tx('Mély Fókusz')}</option>
              <option value="travel">{tx('Utazás / Távoli')}</option>
              <option value="emergency">{tx('Vészhelyzeti')}</option>
              <option value="chill">{tx('Pihenő / Hétvége')}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="set-timezone"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Időzóna (IANA)')}
            </label>
            <input
              id="set-timezone"
              type="text"
              value={form.timezone || 'Europe/Budapest'}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>
          <div>
            <label
              htmlFor="set-fx-alert"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('EUR/HUF Riasztási Küszöb')}
            </label>
            <input
              id="set-fx-alert"
              type="number"
              step="0.5"
              min="0"
              value={form.currencyAlertThresholdHuf ?? 410}
              onChange={(e) =>
                setForm({ ...form, currencyAlertThresholdHuf: Number(e.target.value) })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>
          <div>
            <label
              htmlFor="set-tg-debounce"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Telegram Debounce (ms)
            </label>
            <input
              id="set-tg-debounce"
              type="number"
              min="0"
              max="10000"
              step="100"
              value={form.telegramMessageDebounceMs ?? 1200}
              onChange={(e) =>
                setForm({ ...form, telegramMessageDebounceMs: Number(e.target.value) })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.compactUiMode)}
              onChange={(e) => setForm({ ...form, compactUiMode: e.target.checked })}
            />
            <span>{tx('Kompakt UI sűrűség (kisebb margók laptopon és mobilon)')}</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.compactLocalPrompt)}
              onChange={(e) => setForm({ ...form, compactLocalPrompt: e.target.checked })}
            />
            <span>
              {tx(
                'Tömör helyi 1.5B–3B Ollama rendszerprompt (gyorsabb válasz kisebb kontextusban)'
              )}
            </span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.telegramStreamEdit !== false}
              onChange={(e) => setForm({ ...form, telegramStreamEdit: e.target.checked })}
            />
            <span>{tx('Telegram élő szerkesztett streaming (válasz fokozatos frissítése)')}</span>
          </label>
        </div>

        {/* Agent Personalization & Behavior */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {tx('Ágens Személyre Szabás & Válaszstílus')}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="set-default-tone"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {tx('Alapértelmezett Válaszstílus')}
              </label>
              <select
                id="set-default-tone"
                value={form.defaultResponseTone || 'balanced'}
                onChange={(e) =>
                  setForm({
                    ...form,
                    defaultResponseTone: e.target.value as Settings['defaultResponseTone'],
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
              >
                <option value="balanced">{tx('Kiegyensúlyozott (Balanced)')}</option>
                <option value="concise">{tx('Tömör, lényegre törő (Concise)')}</option>
                <option value="executive">{tx('Vezetői összefoglaló (Executive / BLUF)')}</option>
                <option value="technical">{tx('Mély technikai (Technical)')}</option>
                <option value="didactic">{tx('Tanító / magyarázó (Didactic)')}</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="set-adaptive-verbosity"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {tx('Válasz Részletessége (Adaptív Mélység)')}
              </label>
              <select
                id="set-adaptive-verbosity"
                value={form.adaptiveVerbosity || 'balanced'}
                onChange={(e) =>
                  setForm({
                    ...form,
                    adaptiveVerbosity: e.target.value as Settings['adaptiveVerbosity'],
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
              >
                <option value="concise">{tx('Tömör (Concise)')}</option>
                <option value="balanced">{tx('Kiegyensúlyozott (Balanced)')}</option>
                <option value="exhaustive">{tx('Kimerítő, mély (Exhaustive)')}</option>
              </select>
            </div>
            <div className="flex flex-col justify-end text-xs text-slate-500 dark:text-slate-400">
              <span>
                {tx('Aktív Persona ID:')}{' '}
                <span className="font-mono">{form.activePersonaId || '-'}</span>
              </span>
              <span>
                {tx('Aktív Kontextus ID:')}{' '}
                <span className="font-mono">{form.activeUserContextId || '-'}</span>
              </span>
            </div>
          </div>
          <div className="space-y-2">
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoInjectFactVault !== false}
                onChange={(e) => setForm({ ...form, autoInjectFactVault: e.target.checked })}
              />
              <span>
                {tx(
                  'Személyes Ténybank (Fact Vault) automatikus betöltése az ágensek rendszerpromptjába'
                )}
              </span>
            </label>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.agentSelfCritiquePass !== false}
                onChange={(e) => setForm({ ...form, agentSelfCritiquePass: e.target.checked })}
              />
              <span>
                {tx('Ágens önellenőrző kritikai menet válaszadás előtt (pontosság és biztonság)')}
              </span>
            </label>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.proactiveFollowUpSuggestions !== false}
                onChange={(e) =>
                  setForm({ ...form, proactiveFollowUpSuggestions: e.target.checked })
                }
              />
              <span>{tx('Proaktív következő lépési javaslatok felajánlása válaszok végén')}</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoExtractActionItems !== false}
                onChange={(e) => setForm({ ...form, autoExtractActionItems: e.target.checked })}
              />
              <span>
                {tx('Akciópontok automatikus felismerése megbeszélés- és chat-jegyzetekből')}
              </span>
            </label>
          </div>
        </div>
      </div>
    </CollapsibleSection>
  );
};
