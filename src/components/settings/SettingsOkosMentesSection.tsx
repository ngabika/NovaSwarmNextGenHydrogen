import React from 'react';
import type { Settings } from '../../../shared/types';
import { CollapsibleSection } from '../ui/SharedPrimitives';
import { getBrowserMediaAvailability } from './mediaAvailability';
import type { SettingsSectionProps } from './settingsTypes';

interface Props extends SettingsSectionProps {
  extBackupPassword: string;
  setExtBackupPassword: (value: string) => void;
  extBackupS3Token: string;
  setExtBackupS3Token: (value: string) => void;
  extBackupBusy: boolean;
  setExtBackupBusy: (value: boolean) => void;
  extBackupMsg: string | null;
  setExtBackupMsg: (value: string | null) => void;
  confirmReset: boolean;
  setConfirmReset: (value: boolean) => void;
  resetMsg: string | null;
  setResetMsg: (value: string | null) => void;
  onRefreshState: () => Promise<void>;
}

/** Mentés, okos funkciók és MCP csoport. */
export const SettingsOkosMentesSection: React.FC<Props> = ({
  form,
  setForm,
  tx,
  defaultOpen,
  forceOpen,
  extBackupPassword,
  setExtBackupPassword,
  extBackupS3Token,
  setExtBackupS3Token,
  extBackupBusy,
  setExtBackupBusy,
  extBackupMsg,
  setExtBackupMsg,
  confirmReset,
  setConfirmReset,
  resetMsg,
  setResetMsg,
  onRefreshState,
}) => {
  const media = getBrowserMediaAvailability();
  return (
    <CollapsibleSection
      id="settings-group-mentes"
      title="Mentés, okos funkciók és MCP"
      subtitle={tx(
        'MCP parancs/HTTP fehérlisták, TDP/áramár, AES-256-GCM külső mentés és adattörlés'
      )}
      defaultOpen={defaultOpen}
      forceOpen={forceOpen}
    >
      {/* A2-B11 Okos Funkciók, Külső Titkosított Mentés & Energia */}
      <div className="space-y-4">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {tx('Okos funkciók, biztonsági mentés és szenzorok')}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.skillAutoImproveEnabled !== false}
              onChange={(e) => setForm({ ...form, skillAutoImproveEnabled: e.target.checked })}
            />
            <span>{tx('Önfejlesztő Skill Store (vázlatok + hibakövetés + keresés)')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.weeklyBenchmarkEnabled !== false}
              onChange={(e) => setForm({ ...form, weeklyBenchmarkEnabled: e.target.checked })}
            />
            <span>{tx('Heti Önértékelő Benchmark & routing javaslatok')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.mcpAutoDiscoverEnabled !== false}
              onChange={(e) => setForm({ ...form, mcpAutoDiscoverEnabled: e.target.checked })}
            />
            <span>{tx('Autonóm MCP képesség-felderítés és ROI értékelés')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.morningNightReportEnabled !== false}
              onChange={(e) => setForm({ ...form, morningNightReportEnabled: e.target.checked })}
            />
            <span>{tx('Reggeli „Mit csinált az éjjel” jelentés és Telegram brief')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.ruleAutomationsEnabled !== false}
              onChange={(e) => setForm({ ...form, ruleAutomationsEnabled: e.target.checked })}
            />
            <span>{tx('Természetes nyelvű „ha ... akkor” szabálymotor')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.externalEncryptedBackupEnabled)}
              onChange={(e) =>
                setForm({ ...form, externalEncryptedBackupEnabled: e.target.checked })
              }
            />
            <span>{tx('Külső titkosított biztonsági mentés (AES-256-GCM)')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.costEnergyMonitorEnabled !== false}
              onChange={(e) => setForm({ ...form, costEnergyMonitorEnabled: e.target.checked })}
            />
            <span>{tx('Költség & Energia Monitor (CPU TDP / okoskonnektor)')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.calendarEmailIntegrationEnabled !== false}
              onChange={(e) =>
                setForm({ ...form, calendarEmailIntegrationEnabled: e.target.checked })
              }
            />
            <span>{tx('Naptár & E-mail tudatosság integráció')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.emailCalendarWriteEnabled)}
              onChange={(e) => setForm({ ...form, emailCalendarWriteEnabled: e.target.checked })}
            />
            <span className="text-amber-800 dark:text-amber-300 font-medium">
              {tx('Naptár/E-mail írás engedélyezése (alapból csak olvasható!)')}
            </span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.smartHomeHabitLearningEnabled !== false}
              onChange={(e) =>
                setForm({ ...form, smartHomeHabitLearningEnabled: e.target.checked })
              }
            />
            <span>{tx('Okosotthon szobatérkép & szokástanulás')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.webPushEnabled !== false}
              onChange={(e) => setForm({ ...form, webPushEnabled: e.target.checked })}
            />
            <span>{tx('Mobil Web Push értesítések (VAPID)')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.voiceControlEnabled !== false}
              disabled={!media.browserTts && !media.speechRecognition}
              onChange={(e) => setForm({ ...form, voiceControlEnabled: e.target.checked })}
            />
            <span>
              {tx('Hangvezérlés (mikrofon diktálás és TTS)')}
              {!media.browserTts && !media.speechRecognition
                ? ' — ebben a böngészőben nem elérhető'
                : ''}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {tx('Helyi MCP katalógus fájl útvonala')}
            </label>
            <input
              type="text"
              value={form.mcpCatalogPath || ''}
              onChange={(e) => setForm({ ...form, mcpCatalogPath: e.target.value })}
              placeholder="config/mcp-catalog.json"
              className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {tx('Külső MCP katalógus URL (opc.)')}
            </label>
            <input
              type="url"
              value={form.mcpCatalogUrl || ''}
              onChange={(e) => setForm({ ...form, mcpCatalogUrl: e.target.value })}
              placeholder="https://.../mcp-catalog.json"
              className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {tx('Engedélyezett (whitelist) katalógus források (vesszővel)')}
            </label>
            <input
              type="text"
              value={(form.mcpWhitelistedCatalogSources || []).join(', ')}
              onChange={(e) =>
                setForm({
                  ...form,
                  mcpWhitelistedCatalogSources: e.target.value
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean),
                })
              }
              className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label
              htmlFor="mcp-whitelisted-stdio-commands"
              className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Engedélyezett MCP stdio parancsok (vesszővel)')}
            </label>
            <input
              id="mcp-whitelisted-stdio-commands"
              type="text"
              value={(form.mcpWhitelistedStdioCommands || []).join(', ')}
              onChange={(e) =>
                setForm({
                  ...form,
                  mcpWhitelistedStdioCommands: e.target.value
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean),
                })
              }
              placeholder="uvx, mcp-server-sqlite"
              className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
            />
          </div>
          <div>
            <label
              htmlFor="mcp-whitelisted-http-hosts"
              className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Engedélyezett MCP HTTP hostok (vesszővel)')}
            </label>
            <input
              id="mcp-whitelisted-http-hosts"
              type="text"
              value={(form.mcpWhitelistedHttpHosts || []).join(', ')}
              onChange={(e) =>
                setForm({
                  ...form,
                  mcpWhitelistedHttpHosts: e.target.value
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean),
                })
              }
              placeholder="192.168.1.50, mcp.internal"
              className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {tx('Gép névleges TDP (Watt)')}
            </label>
            <input
              type="number"
              min="5"
              value={form.hostTdpWatts ?? 15}
              onChange={(e) => setForm({ ...form, hostTdpWatts: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {tx('Áramár (kWh)')}
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              value={form.electricityPricePerKwh ?? 70}
              onChange={(e) => setForm({ ...form, electricityPricePerKwh: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {tx('Áram pénzneme')}
            </label>
            <input
              type="text"
              value={form.electricityCurrency || 'HUF'}
              onChange={(e) => setForm({ ...form, electricityCurrency: e.target.value })}
              className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
            />
          </div>
        </div>

        {/* Batch 02: Security Defense, Pi Maintenance & Memory Retention */}
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {tx('Védelem, Pi Karbantartás & Tudásmegőrzés (Batch 02)')}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('Kulcs rotációs figyelmeztetés (nap)')}
              </label>
              <input
                type="number"
                min={7}
                max={365}
                value={form.secretRotationMaxAgeDays ?? 90}
                onChange={(e) =>
                  setForm({ ...form, secretRotationMaxAgeDays: Number(e.target.value) || 90 })
                }
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('Támadásszimuláció ütemezés (óra)')}
              </label>
              <input
                type="number"
                min={1}
                max={168}
                value={form.attackSimScheduleHours ?? 24}
                onChange={(e) =>
                  setForm({ ...form, attackSimScheduleHours: Number(e.target.value) || 24 })
                }
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('Memória elévülési határ (nap)')}
              </label>
              <input
                type="number"
                min={7}
                max={365}
                value={form.memoryStaleAfterDays ?? 60}
                onChange={(e) =>
                  setForm({ ...form, memoryStaleAfterDays: Number(e.target.value) || 60 })
                }
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('Karbantartási ablak (HH:MM-HH:MM)')}
              </label>
              <input
                type="text"
                value={form.maintenanceWindow || '03:00-04:00'}
                onChange={(e) => setForm({ ...form, maintenanceWindow: e.target.value })}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('Pi CPU Governor Profil')}
              </label>
              <select
                value={form.performanceProfileMode || 'auto'}
                onChange={(e) =>
                  setForm({
                    ...form,
                    performanceProfileMode: e.target.value as Settings['performanceProfileMode'],
                  })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              >
                <option value="auto">auto</option>
                <option value="ondemand">ondemand</option>
                <option value="powersave">powersave</option>
                <option value="performance">performance</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('ZRAM célméret (MB)')}
              </label>
              <input
                type="number"
                min={128}
                max={4096}
                value={form.zramTargetMb ?? 512}
                onChange={(e) => setForm({ ...form, zramTargetMb: Number(e.target.value) || 512 })}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.outboundToolAllowlistEnabled)}
                onChange={(e) =>
                  setForm({ ...form, outboundToolAllowlistEnabled: e.target.checked })
                }
              />
              <span>{tx('Kimenő eszközforgalmi allowlist aktív')}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.autoSecurityUpdatesEnabled)}
                onChange={(e) => setForm({ ...form, autoSecurityUpdatesEnabled: e.target.checked })}
              />
              <span>{tx('Automatikus biztonsági frissítés a karbantartási ablakban')}</span>
            </label>
          </div>
        </div>

        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('Külső mentés cél típusa')}
              </label>
              <select
                value={form.externalBackupType || 'none'}
                onChange={(e) =>
                  setForm({
                    ...form,
                    externalBackupType: e.target.value as Settings['externalBackupType'],
                  })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              >
                <option value="none">{tx('Nincs (kikapcsolva)')}</option>
                <option value="usb_mount">{tx('USB / Helyi mappa')}</option>
                <option value="ssh_rsync">{tx('Távoli SSH / Rsync')}</option>
                <option value="s3_compatible">{tx('S3-kompatibilis tároló')}</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('Mentési cél útvonal / SSH cél')}
              </label>
              <input
                type="text"
                value={form.externalBackupTarget || ''}
                onChange={(e) => setForm({ ...form, externalBackupTarget: e.target.value })}
                placeholder="/mnt/usb/novaswarm vagy user@nas:/backups"
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('S3 Endpoint URL (opc.)')}
              </label>
              <input
                type="url"
                value={form.externalBackupS3Endpoint || ''}
                onChange={(e) => setForm({ ...form, externalBackupS3Endpoint: e.target.value })}
                placeholder="https://s3.example.com/bucket"
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('Titkosítási jelszó (Vaultban tárolva)')}
              </label>
              <input
                type="password"
                value={extBackupPassword}
                onChange={(e) => setExtBackupPassword(e.target.value)}
                placeholder={form.hasExternalBackupPassword ? tx('(mentve)') : 'AES-256-GCM...'}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('S3 hozzáférési token (opc.)')}
              </label>
              <input
                type="password"
                value={extBackupS3Token}
                onChange={(e) => setExtBackupS3Token(e.target.value)}
                placeholder="Bearer..."
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                disabled={extBackupBusy}
                onClick={async () => {
                  setExtBackupBusy(true);
                  setExtBackupMsg(null);
                  try {
                    const r = await fetch('/api/system/external-backup/run', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        password: extBackupPassword.trim() || undefined,
                        targetType:
                          form.externalBackupType && form.externalBackupType !== 'none'
                            ? form.externalBackupType
                            : 'usb_mount',
                        destination: form.externalBackupTarget || undefined,
                      }),
                    });
                    const d = (await r.json().catch(() => ({}))) as {
                      ok?: boolean;
                      record?: { fileName?: string; error?: string };
                      error?: string;
                    };
                    if (r.ok && d.ok) {
                      setExtBackupMsg(
                        tx('Titkosított mentés elkészült: {0}', d.record?.fileName || 'OK')
                      );
                      await onRefreshState();
                    } else {
                      setExtBackupMsg(
                        tx('Mentési hiba: {0}', d.record?.error || d.error || 'HTTP ' + r.status)
                      );
                    }
                  } finally {
                    setExtBackupBusy(false);
                  }
                }}
                className="w-full px-3 py-1.5 bg-slate-900 text-white rounded font-medium hover:bg-slate-800 disabled:opacity-50"
              >
                {extBackupBusy ? tx('Mentés fut...') : tx('Azonnali titkosított mentés')}
              </button>
            </div>
          </div>
          {form.lastExternalBackupStatus && (
            <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
              {tx('Utolsó:')} {form.lastExternalBackupStatus}{' '}
              {form.lastExternalBackupAt ? `(${form.lastExternalBackupAt})` : ''}
            </div>
          )}
          {extBackupMsg && (
            <div className="font-mono text-[11px] text-slate-800">{extBackupMsg}</div>
          )}
        </div>

        {/* Batch 03: Routing Preset, Budget Guard, Solar & Agent Clarification */}
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {tx('Modell-intelligencia, Napkelte/Napnyugta & Kérdezési Küszöb (Batch 03)')}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('Router profil (Batch 03)')}
              </label>
              <select
                value={form.routingPreset || 'balanced'}
                onChange={(e) =>
                  setForm({
                    ...form,
                    routingPreset: e.target.value as Settings['routingPreset'],
                  })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              >
                <option value="eco">{tx('Takarékos (eco)')}</option>
                <option value="balanced">{tx('Kiegyensúlyozott (balanced)')}</option>
                <option value="max_quality">{tx('Max minőség (max_quality)')}</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('Hívásonkénti költségőr ($)')}
              </label>
              <input
                type="number"
                step="0.01"
                min={0.01}
                max={50}
                value={form.promptBudgetGuardUsd ?? 0.25}
                onChange={(e) =>
                  setForm({ ...form, promptBudgetGuardUsd: Number(e.target.value) || 0.25 })
                }
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('Alapértelmezett szélesség (Lat)')}
              </label>
              <input
                type="number"
                step="0.0001"
                min={-90}
                max={90}
                value={form.defaultSolarLat ?? 47.4979}
                onChange={(e) => setForm({ ...form, defaultSolarLat: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx('Alapértelmezett hosszúság (Lon)')}
              </label>
              <input
                type="number"
                step="0.0001"
                min={-180}
                max={180}
                value={form.defaultSolarLon ?? 19.0402}
                onChange={(e) => setForm({ ...form, defaultSolarLon: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.agentAskWhenUncertain ?? true}
              onChange={(e) => setForm({ ...form, agentAskWhenUncertain: e.target.checked })}
            />
            <span>
              {tx(
                'Kérdezzen vissza az ágens, ha kritikus információ hiányzik („Kérdezz, ha kell”)'
              )}
            </span>
          </label>
        </div>

        <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-[11px]">
          {tx(
            'Sima HTTP LAN megjegyzés: A böngészők biztonsági okból a Web Push és a mikrofon engedélyt csak HTTPS vagy localhost alatt adják meg. A rendszer teljes mértékben használható sima HTTP LAN-on is (a Telegram értesítések és hangfájl feltöltés működnek); távoli mobil Push/mikrofonhoz Tailscale HTTPS vagy SSH port-forward ajánlott.'
          )}
        </div>
      </div>

      <div className="pt-2 flex flex-wrap items-center gap-3">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => {
              setConfirmReset(true);
              setResetMsg(null);
            }}
            className="px-3.5 py-2 text-xs font-medium border border-amber-300 text-amber-800 bg-amber-50 rounded-lg hover:bg-amber-100"
          >
            {tx('Adatok Törlése (Beállítások & Titkok Megtartásával)')}
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const r = await fetch('/api/v7/system/reset-data', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ keepSecretsAndSettings: true }),
                });
                setConfirmReset(false);
                if (r.ok) {
                  setResetMsg(
                    tx(
                      'Futásidejű adatok törölve; az API kulcsok, Telegram token és beállítások megmaradtak.'
                    )
                  );
                  await onRefreshState();
                }
              }}
              className="px-3.5 py-2 text-xs font-medium bg-red-700 text-white rounded-lg hover:bg-red-800"
            >
              {tx('Megerősítem: Adatok Visszaállítása')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              {tx('Mégse')}
            </button>
          </div>
        )}
        {resetMsg && <span className="text-xs font-mono text-emerald-700">{resetMsg}</span>}
      </div>
    </CollapsibleSection>
  );
};
