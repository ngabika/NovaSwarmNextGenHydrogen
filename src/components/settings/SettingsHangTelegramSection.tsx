import React from 'react';
import type { ExecutionPreset, Settings } from '../../../shared/types';
import { InfoHint } from '../InfoHint';
import { CollapsibleSection } from '../ui/SharedPrimitives';
import { getBrowserMediaAvailability, getImageGenerationAvailability } from './mediaAvailability';
import type { SettingsSectionProps } from './settingsTypes';

interface Props extends SettingsSectionProps {
  braveSearchKey: string;
  setBraveSearchKey: (value: string) => void;
  homeAssistantToken: string;
  setHomeAssistantToken: (value: string) => void;
  routerPassword: string;
  setRouterPassword: (value: string) => void;
}

/** Hang, Telegram és integrációk csoport. */
export const SettingsHangTelegramSection: React.FC<Props> = ({
  form,
  setForm,
  settings,
  tx,
  t,
  defaultOpen,
  forceOpen,
  braveSearchKey,
  setBraveSearchKey,
  homeAssistantToken,
  setHomeAssistantToken,
  routerPassword,
  setRouterPassword,
}) => {
  const media = getBrowserMediaAvailability();
  const imageAvailability = getImageGenerationAvailability(settings);
  return (
    <CollapsibleSection
      id="settings-group-hang-telegram"
      title="Hang, Telegram és integrációk"
      subtitle={tx('Mentés ütemezése, SearXNG/Brave, Home Assistant, MQTT, CalDAV, Piper TTS')}
      defaultOpen={defaultOpen}
      forceOpen={forceOpen}
    >
      <div className="space-y-5">
        <div
          data-testid="media-availability-note"
          className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-300 space-y-1"
        >
          <p>
            {media.browserTts
              ? 'Böngészős szövegfelolvasás (TTS): elérhető ebben a böngészőben.'
              : 'Böngészős szövegfelolvasás (TTS): nem elérhető ebben a böngészőben, ezért a kapcsolója letiltva.'}
          </p>
          <p>
            {media.speechRecognition
              ? 'Mikrofonos hangfelismerés: elérhető ebben a böngészőben.'
              : 'Mikrofonos hangfelismerés: nem elérhető ebben a böngészőben, ezért az ébresztőszó és a folyamatos hangmód kapcsolója letiltva.'}
          </p>
          <p>
            Gazdagép hangszóró (Piper / espeak-ng): csak akkor működik, ha a szerveren telepítve van
            valamelyik; a felület ezt nem tudja ellenőrizni.
          </p>
          <p>
            {imageAvailability === 'configured'
              ? 'Képgenerálás: Gemini kulcs beállítva, a generálás a Gemini kvótától függ.'
              : 'Képgenerálás: nem elérhető, mert nincs Gemini kulcs beállítva a Szolgáltatók és költségek képernyőn.'}
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="set-backup"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Biztonsági Mentés Ütemezése')}
            </label>
            <select
              id="set-backup"
              value={form.backupSchedule}
              onChange={(e) =>
                setForm({
                  ...form,
                  backupSchedule: e.target.value as Settings['backupSchedule'],
                })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="manual">{tx('Manuális')}</option>
              <option value="daily">{tx('Napi')}</option>
              <option value="weekly">{tx('Heti')}</option>
              <option value="monthly">{tx('Havi')}</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="set-preset"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Alapértelmezett Végrehajtási Mód (Preset)')}
            </label>
            <select
              id="set-preset"
              value={form.defaultPreset || 'fast'}
              onChange={(e) =>
                setForm({ ...form, defaultPreset: e.target.value as ExecutionPreset })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="fast">{tx('Gyors (Fast)')}</option>
              <option value="deep">{tx('Mély kutatás (Deep)')}</option>
              <option value="precise">{tx('Precíziós (Precise)')}</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="set-tool-steps"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Maximális Eszközlánc Mélység (ReAct lépések)')}
            </label>
            <input
              id="set-tool-steps"
              type="number"
              min="1"
              max="12"
              value={form.maxToolSteps || 6}
              onChange={(e) => setForm({ ...form, maxToolSteps: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-monthly-alert"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Havi Várható Költség Riasztás (USD)')}
            </label>
            <input
              id="set-monthly-alert"
              type="number"
              step="1"
              min="0"
              value={form.monthlyBudgetAlertUsd || 25}
              onChange={(e) => setForm({ ...form, monthlyBudgetAlertUsd: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div className="sm:col-span-2">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              {tx('Alaprendszer bővítmények (skill/MCP)')}
            </p>
            <div className="flex flex-wrap gap-4">
              {(
                [
                  ['router', 'Router bővítmény'],
                  ['home-assistant', 'Home Assistant bővítmény'],
                  ['dreaming', 'Álmodozás bővítmény'],
                  ['tippmix', 'Tippmix bővítmény'],
                  ['email', 'Email bővítmény'],
                  ['calendar', 'Naptár bővítmény'],
                ] as const
              ).map(([id, label]) => (
                <label key={id} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    id={`set-extension-${id}`}
                    type="checkbox"
                    checked={(form.enabledExtensions || []).includes(id)}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        enabledExtensions: e.target.checked
                          ? [...new Set([...(form.enabledExtensions || []), id])]
                          : (form.enabledExtensions || []).filter((x) => x !== id),
                      })
                    }
                  />
                  <span>{tx(label)}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                id="set-auto-extension-creation"
                type="checkbox"
                checked={form.autoExtensionCreationEnabled !== false}
                onChange={(e) =>
                  setForm({ ...form, autoExtensionCreationEnabled: e.target.checked })
                }
              />
              <span>{tx('Automatikus skill/MCP létrehozás')}</span>
            </label>
            <p className="text-xs text-slate-500 mt-1">
              {tx(
                'Ismétlődő feladatból skill, bekötési kérésből MCP készül automatikusan, sandbox teszttel és audit naplóval.'
              )}
            </p>
          </div>

          <div className="flex items-center">
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                id="set-dream-enabled"
                type="checkbox"
                checked={form.dreamingEnabled ?? true}
                onChange={(e) => setForm({ ...form, dreamingEnabled: e.target.checked })}
              />
              <span>{tx('Éjszakai álmodás engedélyezése')}</span>
            </label>
          </div>

          <div>
            <label
              htmlFor="set-dream-time"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Álmodás ütemezett időpontja')}
            </label>
            <input
              id="set-dream-time"
              type="time"
              value={form.dreamingScheduleTime || '03:00'}
              disabled={!(form.dreamingEnabled ?? true)}
              onChange={(e) => setForm({ ...form, dreamingScheduleTime: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="set-dream-idle"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Álmodás Indulási Inaktivitás (perc)')}
            </label>
            <input
              id="set-dream-idle"
              type="number"
              min="1"
              value={form.dreamingIdleMinutes}
              onChange={(e) => setForm({ ...form, dreamingIdleMinutes: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-dream-timezone"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Álmodás időzónája (pl. Europe/Budapest)')}
            </label>
            <input
              id="set-dream-timezone"
              type="text"
              value={form.dreamingTimezone || 'Europe/Budapest'}
              disabled={!(form.dreamingEnabled ?? true)}
              onChange={(e) => setForm({ ...form, dreamingTimezone: e.target.value })}
              placeholder="Europe/Budapest"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="set-dream-cost-limit"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Álmodás költségplafonja futásonként (USD)')}
            </label>
            <input
              id="set-dream-cost-limit"
              type="number"
              step="0.01"
              min="0"
              value={form.dreamingCostLimitUsd ?? 0.5}
              disabled={!(form.dreamingEnabled ?? true)}
              onChange={(e) => setForm({ ...form, dreamingCostLimitUsd: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="set-dream-token-limit"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Álmodás tokenplafonja futásonként')}
            </label>
            <input
              id="set-dream-token-limit"
              type="number"
              step="100"
              min="0"
              value={form.dreamingTokenLimit ?? 4000}
              disabled={!(form.dreamingEnabled ?? true)}
              onChange={(e) => setForm({ ...form, dreamingTokenLimit: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:opacity-50"
            />
          </div>

          <p className="sm:col-span-2 -mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            {tx(
              'Az álmodás a megadott időpontban, az időzóna szerint fut; a költség- és tokenplafon egyetlen futásra vonatkozik.'
            )}
          </p>

          <div>
            <label
              htmlFor="set-temp"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Termikus Lassítási Küszöb (°C)')}
            </label>
            <input
              id="set-temp"
              type="number"
              value={form.thermalThrottleCelsius}
              onChange={(e) => setForm({ ...form, thermalThrottleCelsius: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-bat"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Akkumulátor Kímélő Küszöb (%)')}
            </label>
            <input
              id="set-bat"
              type="number"
              value={form.batteryThrottlePercent}
              onChange={(e) => setForm({ ...form, batteryThrottlePercent: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-ollama-ctx"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Ollama Kontextus Méret (num_ctx)')}
            </label>
            <input
              id="set-ollama-ctx"
              type="number"
              step="256"
              min="512"
              value={form.ollamaNumCtx || 2048}
              onChange={(e) => setForm({ ...form, ollamaNumCtx: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-ollama-ka"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Ollama Keep Alive (pl. 10m, 0)')}
            </label>
            <input
              id="set-ollama-ka"
              type="text"
              value={form.ollamaKeepAlive || '10m'}
              onChange={(e) => setForm({ ...form, ollamaKeepAlive: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-ollama-unload"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Ollama Automatikus RAM Kiürítés (perc, 0 = ki)')}
            </label>
            <input
              id="set-ollama-unload"
              type="number"
              min="0"
              max="240"
              value={form.ollamaAutoUnloadMinutes ?? 15}
              onChange={(e) =>
                setForm({ ...form, ollamaAutoUnloadMinutes: Number(e.target.value) })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-weather-loc"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Időjárás Település (Open-Meteo, kulcs nélküli)')}
            </label>
            <input
              id="set-weather-loc"
              type="text"
              value={form.weatherLocation || 'Budapest'}
              onChange={(e) => setForm({ ...form, weatherLocation: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-piper-bin"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Piper Neurális TTS Parancs / Útvonal (opcionális)')}
            </label>
            <input
              id="set-piper-bin"
              type="text"
              value={form.piperTtsBinary || 'piper'}
              onChange={(e) => setForm({ ...form, piperTtsBinary: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-wake-phrase"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              <span>{tx('Ébresztőszó (Hangvezérléshez)')}</span>
              <InfoHint
                theme="light"
                label={tx('Ébresztőszó')}
                description={tx(
                  'Ha bekapcsolod a folyamatos figyelést, erre a szóra indul el a hangfelismerés.'
                )}
              />
            </label>
            <input
              id="set-wake-phrase"
              type="text"
              value={form.wakeWordPhrase || 'szia nova'}
              onChange={(e) => setForm({ ...form, wakeWordPhrase: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-tg-allowed"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              <span>{tx('Engedélyezett Telegram Chat ID-k (vesszővel)')}</span>
              <InfoHint
                theme="light"
                label={tx('Telegram Engedélylista')}
                description={tx(
                  'Ha több embernek vagy csoportnak is engedélyeznéd a bot használatát, írd be ide az azonosítóikat vesszővel elválasztva. Üres listánál a bot minden idegent elutasít.'
                )}
              />
            </label>
            <input
              id="set-tg-allowed"
              type="text"
              value={(form.telegramAllowedChatIds || []).join(', ')}
              onChange={(e) =>
                setForm({
                  ...form,
                  telegramAllowedChatIds: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder={tx('pl. 582910394, -1001234567')}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-search-prov"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Web Keresőmotor')}
            </label>
            <select
              id="set-search-prov"
              value={form.searchProvider || 'duckduckgo'}
              onChange={(e) =>
                setForm({
                  ...form,
                  searchProvider: e.target.value as Settings['searchProvider'],
                })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="duckduckgo">{tx('DuckDuckGo (Kulcs nélküli)')}</option>
              <option value="searxng">{tx('Lokális SearXNG')}</option>
              <option value="brave">Brave Search API</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="set-searx"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('SearXNG URL / Brave Search Kulcs')}{' '}
              {settings.braveHasKey ? tx('(Brave mentve)') : ''}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                id="set-searx"
                type="text"
                value={form.searxngUrl || ''}
                onChange={(e) => setForm({ ...form, searxngUrl: e.target.value })}
                placeholder="http://localhost:8080"
                className="px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="password"
                value={braveSearchKey}
                onChange={(e) => setBraveSearchKey(e.target.value)}
                placeholder="Brave API Key..."
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="set-ha-url"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Home Assistant URL &amp; Token {settings.homeAssistantHasToken ? tx('(mentve)') : ''}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                id="set-ha-url"
                type="text"
                value={form.homeAssistantUrl || ''}
                onChange={(e) => setForm({ ...form, homeAssistantUrl: e.target.value })}
                placeholder="http://homeassistant.local:8123"
                className="px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="password"
                value={homeAssistantToken}
                onChange={(e) => setHomeAssistantToken(e.target.value)}
                placeholder="Long-lived Token"
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="set-router-kind"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Router-adapter (csak LAN)')}{' '}
              {settings.routerHasPassword ? tx('(jelszó beállítva)') : ''}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <select
                id="set-router-kind"
                value={form.routerAdapterKind || ''}
                onChange={(e) => setForm({ ...form, routerAdapterKind: e.target.value })}
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
              >
                <option value="">{tx('Nincs beállítva')}</option>
                <option value="sagemcom">{tx('Telekom Sagemcom')}</option>
                <option value="openwrt">OpenWrt</option>
                <option value="unifi">UniFi</option>
                <option value="mikrotik">MikroTik</option>
                <option value="auto">{tx('Általános (típusfelismerés)')}</option>
              </select>
              <input
                type="text"
                value={form.routerBaseUrl || ''}
                onChange={(e) => setForm({ ...form, routerBaseUrl: e.target.value })}
                placeholder="http://192.168.1.1"
                className="px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={form.routerUsername || ''}
                onChange={(e) => setForm({ ...form, routerUsername: e.target.value })}
                placeholder={tx('Felhasználónév')}
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="password"
                value={routerPassword}
                onChange={(e) => setRouterPassword(e.target.value)}
                placeholder={tx('Jelszó (csak vaultba)')}
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <label className="mt-2 flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                id="set-router-write"
                type="checkbox"
                checked={Boolean(form.routerWriteEnabled)}
                onChange={(e) => setForm({ ...form, routerWriteEnabled: e.target.checked })}
              />
              {tx('Router-beállítás módosítás engedélyezése (autonóm, audit naplóval)')}
            </label>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {tx(
                'A jelszó csak a titkosított vaultba kerül, vissza nem jelenik meg. Telekom Sagemcomnál a felhasználónév jellemzően admin, a LAN-cím pl. http://192.168.1.1. Bekapcsolt írási engedéllyel a NovaSwarm autonóm módon módosítja a router-beállításokat (audit naplóval, visszaolvasással, hiba esetén visszaállítással), engedélykérés nélkül; veszélyes műveletet (firmware, gyári visszaállítás, WAN/PPPoE, távoli elérés) soha nem végez automatikusan.'
              )}
            </p>
          </div>

          <div>
            <label
              htmlFor="set-mqtt"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              MQTT Broker Host &amp; Port
            </label>
            <div className="grid grid-cols-3 gap-2">
              <input
                id="set-mqtt"
                type="text"
                value={form.mqttBrokerHost || ''}
                onChange={(e) => setForm({ ...form, mqttBrokerHost: e.target.value })}
                placeholder="192.168.1.10"
                className="col-span-2 px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={form.mqttBrokerPort || 1883}
                onChange={(e) => setForm({ ...form, mqttBrokerPort: Number(e.target.value) })}
                className="px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="set-rsync"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Külső Rsync / NAS Mentési Célmappa')}
            </label>
            <input
              id="set-rsync"
              type="text"
              value={form.backupRsyncTarget || ''}
              onChange={(e) => setForm({ ...form, backupRsyncTarget: e.target.value })}
              placeholder="/mnt/usb/novaswarm-backup"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-caldav"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('CalDAV Naptár URL (opcionális)')}
            </label>
            <input
              id="set-caldav"
              type="text"
              value={form.caldavUrl || ''}
              onChange={(e) => setForm({ ...form, caldavUrl: e.target.value })}
              placeholder="https://nextcloud.local/remote.php/dav"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-instance-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Föderációs Csomópont Neve')}
            </label>
            <input
              id="set-instance-name"
              type="text"
              value={form.instanceName}
              onChange={(e) => setForm({ ...form, instanceName: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-heartbeat-int"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Autonóm Heartbeat Intervallum (perc)')}
            </label>
            <input
              id="set-heartbeat-int"
              type="number"
              min="1"
              value={form.heartbeatIntervalMinutes}
              onChange={(e) =>
                setForm({ ...form, heartbeatIntervalMinutes: Number(e.target.value) })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-kanban-wip"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Kanban Folyamatban WIP Limit')}
            </label>
            <input
              id="set-kanban-wip"
              type="number"
              min="1"
              value={form.kanbanWipLimit}
              onChange={(e) => setForm({ ...form, kanbanWipLimit: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-kanban-aging"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Kanban Elakadás (Aging) Küszöb (óra)')}
            </label>
            <input
              id="set-kanban-aging"
              type="number"
              min="1"
              value={form.kanbanAgingHours}
              onChange={(e) => setForm({ ...form, kanbanAgingHours: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-ota-repo"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              GitHub OTA Repository (owner/repo)
            </label>
            <input
              id="set-ota-repo"
              type="text"
              value={form.otaRepoSlug || 'ngabika/NovaSwarmNextGenHydrogen'}
              onChange={(e) => setForm({ ...form, otaRepoSlug: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-ota-hours"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('OTA Automatikus Ellenőrzés (óra)')}
            </label>
            <input
              id="set-ota-hours"
              type="number"
              min="1"
              max="168"
              value={form.autoUpdateCheckHours || 6}
              onChange={(e) => setForm({ ...form, autoUpdateCheckHours: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="set-emb-mode"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Memória Embedding Mód')}
            </label>
            <select
              id="set-emb-mode"
              value={form.embeddingMode || 'local_ngram'}
              onChange={(e) =>
                setForm({ ...form, embeddingMode: e.target.value as Settings['embeddingMode'] })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="local_ngram">{tx('Helyi n-gram + BM25 (Offline gyors)')}</option>
              <option value="ollama">{tx('Ollama Neurális Embedding')}</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="set-emb-model"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Ollama Embedding Modell')}
            </label>
            <input
              id="set-emb-model"
              type="text"
              value={form.ollamaEmbeddingModel || 'nomic-embed-text'}
              onChange={(e) => setForm({ ...form, ollamaEmbeddingModel: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="space-y-2.5 pt-2 border-t border-slate-200">
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.hostPermissionsGranted}
                onChange={(e) => setForm({ ...form, hostPermissionsGranted: e.target.checked })}
              />
              <span>
                {tx('Géphez való hozzáférés engedélyezése (fájlok, parancsok, terminál)')}
              </span>
            </label>
            <InfoHint
              label={tx('Géphez való hozzáférés')}
              text={tx(
                'Ha bekapcsolod, az asszisztens képes fájlokat olvasni/írni és parancsokat futtatni ezen a gépen. Alapból biztonsági okból ki van kapcsolva.'
              )}
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.dailyCostLimitEnabled}
              onChange={(e) => setForm({ ...form, dailyCostLimitEnabled: e.target.checked })}
            />
            <span>{tx('Globális napi költséglimit aktív')}</span>
          </label>

          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.heartbeatEnabled}
              onChange={(e) => setForm({ ...form, heartbeatEnabled: e.target.checked })}
            />
            <span>
              {tx(
                'Automatikus állapotfigyelés (elakadt feladatok és szerver elérhetőség figyelése)'
              )}
            </span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.autonomousKanbanWorkerEnabled)}
              onChange={(e) =>
                setForm({ ...form, autonomousKanbanWorkerEnabled: e.target.checked })
              }
            />
            <span>
              {tx(
                'Önálló feladat-végrehajtó (üresjáratban automatikusan dolgozik a várólistás kártyákon)'
              )}
            </span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.autoUpdateEnabled)}
              onChange={(e) => setForm({ ...form, autoUpdateEnabled: e.target.checked })}
            />
            <span>
              {tx(
                'GitHub Automatikus Frissítés engedélyezve (biztonsági mentéssel és visszaállítással)'
              )}
            </span>
          </label>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.channelPairingRequired}
                onChange={(e) => setForm({ ...form, channelPairingRequired: e.target.checked })}
              />
              <span>{tx('Csatorna Párosítási Kapu (6 jegyű kód ismeretlen feladóknak)')}</span>
            </label>
            <InfoHint
              label={tx('Csatorna párosítási kapu')}
              text={tx(
                'Idegen feladó nem tudja használni a botot, amíg a hatjegyű párosító kódot jóvá nem hagyod.'
              )}
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.federationEnabled}
              onChange={(e) => setForm({ ...form, federationEnabled: e.target.checked })}
            />
            <span>{tx('Több gépes összekapcsolás (P2P Föderáció) engedélyezve')}</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.ttsEnabled}
              disabled={!media.browserTts}
              onChange={(e) => setForm({ ...form, ttsEnabled: e.target.checked })}
            />
            <span>{tx('Böngészőoldali szövegfelolvasás (WebSpeech TTS)')}</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.continuousVoiceMode)}
              disabled={!media.speechRecognition}
              onChange={(e) => setForm({ ...form, continuousVoiceMode: e.target.checked })}
            />
            <span>
              {tx(
                'Folyamatos kézmentes hangmód alapértelmezett (felolvasás után automatikus hallgatás)'
              )}
            </span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.ttsHostSpeakerEnabled}
              onChange={(e) => setForm({ ...form, ttsHostSpeakerEnabled: e.target.checked })}
            />
            <span>{tx('Gazdagép hangszóró felolvasás (Piper / espeak-ng)')}</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.wakeWordEnabled)}
              disabled={!media.speechRecognition}
              onChange={(e) => setForm({ ...form, wakeWordEnabled: e.target.checked })}
            />
            <span>{tx('Kézmentes ébresztőszó figyelés aktív a chatben')}</span>
          </label>
        </div>
      </div>
    </CollapsibleSection>
  );
};
