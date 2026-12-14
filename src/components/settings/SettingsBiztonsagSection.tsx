import React from 'react';
import { OctagonAlert, ShieldAlert } from 'lucide-react';
import type {
  PhoenixAutonomyStatus,
  SandboxCapabilities,
  Settings,
  SudoCheckStatus,
} from '../../../shared/types';
import { InfoHint } from '../InfoHint';
import { CollapsibleSection } from '../ui/SharedPrimitives';
import type { SettingsSectionProps } from './settingsTypes';

interface Props extends SettingsSectionProps {
  sandboxCapabilities?: SandboxCapabilities | null;
  sudoStatus?: SudoCheckStatus | null;
  phoenixAutonomy?: PhoenixAutonomyStatus | null;
  autonomyBusy: boolean;
  autonomyMsg: string | null;
  totalBusy: boolean;
  totalMsg: string | null;
  onOpenAutonomyModal: () => void;
  onCloseAutonomyProfile: () => void;
  onOpenTotalModal: () => void;
  onCloseTotalAutonomy: () => void;
}

/** Biztonság és autonómia csoport. */
export const SettingsBiztonsagSection: React.FC<Props> = ({
  form,
  setForm,
  settings,
  tx,
  defaultOpen,
  forceOpen,
  sandboxCapabilities,
  sudoStatus,
  phoenixAutonomy,
  autonomyBusy,
  autonomyMsg,
  totalBusy,
  totalMsg,
  onOpenAutonomyModal,
  onCloseAutonomyProfile,
  onOpenTotalModal,
  onCloseTotalAutonomy,
}) => {
  // A gombok a szülőben lévő megerősítő ablakokat nyitják / zárják.
  const setAutonomyModalOpen = (open: boolean) => {
    if (open) onOpenAutonomyModal();
  };
  const setAutonomyPassword = (_value: string) => {};
  const setAutonomyErr = (_value: string | null) => {};
  const setTotalModalOpen = (open: boolean) => {
    if (open) onOpenTotalModal();
  };
  const setTotalPassword = (_value: string) => {};
  const setTotalErr = (_value: string | null) => {};
  const handleToggleAutonomyProfile = async (_enable: boolean) => {
    onCloseAutonomyProfile();
  };
  const handleToggleTotalAutonomy = async (_enable: boolean) => {
    onCloseTotalAutonomy();
  };
  return (
    <CollapsibleSection
      id="settings-group-biztonsag"
      title="Biztonság és autonómia"
      subtitle={tx(
        'Egyéni autonómia kapcsolók, Totális Autonómia, Docker/bwrap Sandbox és Audit Horgony'
      )}
      defaultOpen={defaultOpen}
      forceOpen={forceOpen}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {tx('Önállóság, Felügyelet & Biztonsági Finomhangolás')}
          </h3>
          <InfoHint
            label={tx('Önállóság és megjelenés')}
            text={tx(
              'Itt finomhangolhatod egyenként, hogy az asszisztens mennyire önállóan cselekedjen jóváhagyás nélkül.'
            )}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="set-sup-strict"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              <span>{tx('Felügyelő Szigorúság')}</span>
              <InfoHint
                label={tx('Felügyelő szigorúság')}
                text={tx('Mennyire szigorúan ellenőrizze a rendszer a kockázatos műveleteket.')}
              />
            </label>
            <select
              id="set-sup-strict"
              value={form.supervisorStrictness || 'balanced'}
              onChange={(e) =>
                setForm({
                  ...form,
                  supervisorStrictness: e.target.value as Settings['supervisorStrictness'],
                })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              <option value="permissive">{tx('Megengedő')}</option>
              <option value="balanced">{tx('Kiegyensúlyozott (Ajánlott)')}</option>
              <option value="paranoid">{tx('Szigorú')}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="set-currency"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Alapértelmezett Pénznem')}
            </label>
            <select
              id="set-currency"
              value={form.defaultCurrency || 'HUF'}
              onChange={(e) =>
                setForm({
                  ...form,
                  defaultCurrency: e.target.value as Settings['defaultCurrency'],
                })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              <option value="HUF">HUF</option>
              <option value="EUR">EUR</option>
              <option value="USD">USD</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="set-ns-int"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Éjszakai Műszak Gyakorisága (perc)')}
            </label>
            <input
              id="set-ns-int"
              type="number"
              min="15"
              value={form.nightShiftIntervalMinutes ?? 30}
              onChange={(e) =>
                setForm({ ...form, nightShiftIntervalMinutes: Number(e.target.value) })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>
          <div>
            <label
              htmlFor="set-retention"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {tx('Napló & Vágólap Megőrzés (nap)')}
            </label>
            <input
              id="set-retention"
              type="number"
              min="1"
              value={form.retentionDays ?? 90}
              onChange={(e) => setForm({ ...form, retentionDays: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
            />
          </div>
        </div>

        {/* Crimson Total Autonomy Card */}
        <div className="p-4 rounded-xl border-2 border-red-400 dark:border-red-700 bg-red-50/80 dark:bg-red-950/35 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <OctagonAlert className="h-4 w-4 text-red-700 dark:text-red-400" />
                <h4 className="text-sm font-bold text-red-950 dark:text-red-100">
                  {tx('Totális autonómia')}
                </h4>
                <span
                  className={`text-[11px] font-mono px-2 py-0.5 rounded font-semibold ${
                    settings.totalAutonomyEnabled
                      ? 'bg-red-700 text-white'
                      : 'bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800 text-red-800 dark:text-red-300'
                  }`}
                >
                  {settings.totalAutonomyEnabled ? tx('AKTÍV') : tx('Inaktív')}
                </span>
              </div>
              <p className="text-xs text-red-950/90 dark:text-red-200 max-w-2xl">
                {tx(
                  'Önálló célvégrehajtás, beállítás-adminisztráció, helyi hálózati felderítés/eszközvezérlés és öngyógyító Security Watchdog.'
                )}{' '}
                <strong>{tx('3 sérthetetlen garancia:')}</strong>{' '}
                {tx(
                  '(1) hamisításbiztos append-only audit + napi Telegram anchor, (2) többcsatornás'
                )}{' '}
                <span className="font-mono">/stop</span>{' '}
                {tx(
                  'LOCKDOWN csak tulajdonosi jelszóval oldható fel, (3) automatikus biztonsági visszaállítási pontok.'
                )}
              </p>
            </div>
            {settings.totalAutonomyEnabled ? (
              <button
                type="button"
                disabled={totalBusy}
                onClick={() => void handleToggleTotalAutonomy(false)}
                className="px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {tx('Totális autonómia Kikapcsolása')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTotalErr(null);
                  setTotalPassword('');
                  setTotalModalOpen(true);
                }}
                className="px-3.5 py-2 text-xs font-semibold bg-red-700 text-white rounded-lg hover:bg-red-800 whitespace-nowrap shrink-0"
              >
                {tx('Totális autonómia Bekapcsolása...')}
              </button>
            )}
          </div>
          {totalMsg && (
            <div className="p-2.5 rounded-lg bg-white/90 dark:bg-slate-900/70 border border-red-300 text-xs text-slate-900 dark:text-slate-100">
              {totalMsg}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 items-end">
            <div>
              <label
                htmlFor="set-wd-timeout"
                className="block text-xs font-medium text-red-950 dark:text-red-200 mb-1"
              >
                {tx('Watchdog Próba Időablak (mp)')}
              </label>
              <input
                id="set-wd-timeout"
                type="number"
                min={15}
                max={600}
                value={form.watchdogTimeoutSeconds ?? 120}
                onChange={(e) =>
                  setForm({ ...form, watchdogTimeoutSeconds: Number(e.target.value) })
                }
                className="w-full px-3 py-1.5 text-sm font-mono border border-red-300 dark:border-red-800 rounded-lg bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label
                htmlFor="set-cb-max"
                className="block text-xs font-medium text-red-950 dark:text-red-200 mb-1"
              >
                {tx('Circuit Breaker Limit (hiba)')}
              </label>
              <input
                id="set-cb-max"
                type="number"
                min={2}
                max={10}
                value={form.circuitBreakerMaxFailures ?? 3}
                onChange={(e) =>
                  setForm({ ...form, circuitBreakerMaxFailures: Number(e.target.value) })
                }
                className="w-full px-3 py-1.5 text-sm font-mono border border-red-300 dark:border-red-800 rounded-lg bg-white dark:bg-slate-900"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-red-950 dark:text-red-200 cursor-pointer pb-1.5">
              <input
                type="checkbox"
                checked={form.autoWatchdogRollbackEnabled !== false}
                onChange={(e) =>
                  setForm({ ...form, autoWatchdogRollbackEnabled: e.target.checked })
                }
              />
              <span>{tx('Watchdog automata rollback')}</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-red-950 dark:text-red-200 cursor-pointer pb-1.5">
              <input
                type="checkbox"
                checked={form.dailyCloudCostFallbackToOllama !== false}
                onChange={(e) =>
                  setForm({ ...form, dailyCloudCostFallbackToOllama: e.target.checked })
                }
              />
              <span>{tx('Felhő keret után Ollama váltás')}</span>
            </label>
          </div>
        </div>

        <div className="p-4 rounded-xl border-2 border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-800 dark:text-amber-300" />
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {tx('„Teljes autonómia” Profil (1-kattintásos csomag)')}
                </h4>
                <span
                  className={`text-[11px] font-mono px-2 py-0.5 rounded font-semibold ${
                    settings.fullAutonomyProfileEnabled
                      ? 'bg-red-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {settings.fullAutonomyProfileEnabled ? tx('AKTÍV') : tx('Inaktív')}
                </span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 max-w-2xl">
                {tx('Bekapcsolja együtt a')} <strong>{tx('Host jogosultságot')}</strong>, a{' '}
                <strong>{tx('Teljes autonóm módot')}</strong> {tx('és a')}{' '}
                <strong>{tx('Veszélyes Zónát')}</strong>{' '}
                {tx(
                  '(exec jóváhagyás nélkül). Kikapcsoláskor visszaállítja a korábbi egyéni értékeket. A Telegram engedélylista, a Web operátori jelszó és a'
                )}{' '}
                <span className="font-mono">/stop</span>{' '}
                {tx('vészleállító ezalatt is aktív marad.')}
              </p>
            </div>
            {settings.fullAutonomyProfileEnabled ? (
              <button
                type="button"
                disabled={autonomyBusy}
                onClick={() => void handleToggleAutonomyProfile(false)}
                className="px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                {tx('Teljes autonómia Kikapcsolása')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAutonomyErr(null);
                  setAutonomyPassword('');
                  setAutonomyModalOpen(true);
                }}
                className="px-3.5 py-2 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 whitespace-nowrap"
              >
                {tx('Teljes autonómia Bekapcsolása...')}
              </button>
            )}
          </div>
          {autonomyMsg && (
            <div className="p-2.5 rounded-lg bg-white/90 dark:bg-slate-900/70 border border-amber-300 text-xs text-slate-900 dark:text-slate-100">
              {autonomyMsg}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 items-end">
            <div>
              <label
                htmlFor="set-exec-timeout"
                className="block text-xs font-medium text-slate-800 dark:text-slate-200 mb-1"
              >
                {tx('Exec Parancs Időkorlát (mp, 5–3600)')}
              </label>
              <input
                id="set-exec-timeout"
                type="number"
                min={5}
                max={3600}
                value={form.execTimeoutSeconds ?? 12}
                onChange={(e) => setForm({ ...form, execTimeoutSeconds: Number(e.target.value) })}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label
                htmlFor="set-long-exec-timeout"
                className="block text-xs font-medium text-slate-800 dark:text-slate-200 mb-1"
              >
                {tx('Hosszú Parancs (apt/npm/build) Időkorlát (mp, 30–7200)')}
              </label>
              <input
                id="set-long-exec-timeout"
                type="number"
                min={30}
                max={7200}
                value={form.longExecTimeoutSeconds ?? 600}
                onChange={(e) =>
                  setForm({ ...form, longExecTimeoutSeconds: Number(e.target.value) })
                }
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
              />
            </div>
            <div className="flex flex-col justify-end text-[11px] font-mono text-slate-600 dark:text-slate-300 space-y-0.5">
              <span>
                Sudo NOPASSWD:{' '}
                <strong
                  className={
                    sudoStatus?.hasNopasswd
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }
                >
                  {sudoStatus ? (sudoStatus.hasNopasswd ? tx('AKTÍV') : tx('HIÁNYZIK')) : '—'}
                </strong>
              </span>
              <span>
                {tx('Phoenix mentés:')}{' '}
                <strong
                  className={
                    phoenixAutonomy?.staleWarning
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }
                >
                  {phoenixAutonomy?.lastSnapshotAt
                    ? tx('{0} órája', phoenixAutonomy.ageHours ?? 0)
                    : tx('még nincs')}
                </strong>
              </span>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={form.autoPhoenixSnapshotInFullAutonomy !== false}
              onChange={(e) =>
                setForm({ ...form, autoPhoenixSnapshotInFullAutonomy: e.target.checked })
              }
            />
            <span>
              {tx(
                'Napi automatikus Phoenix pillanatkép készítése Teljes autonómia alatt (24 óránként figyelmeztet, ha hiányzik)'
              )}
            </span>
          </label>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.fullAutonomousMode)}
                onChange={(e) => setForm({ ...form, fullAutonomousMode: e.target.checked })}
              />
              <span>
                {tx(
                  'Teljesen Önálló Mód — jóváhagyás kérése nélkül hajtsa végre a feladatokat (haladó, alapból KI)'
                )}
              </span>
            </label>
            <InfoHint
              label={tx('Teljesen önálló mód')}
              text={tx(
                'Alapértelmezés szerint kikapcsolva van a biztonságod érdekében. A parancssori (shell) futtatások ettől függetlenül továbbra is jóváhagyást kérnek — azt csak a lenti Veszélyes Zóna kapcsolóval lehet feloldani.'
              )}
            />
          </div>
          <div className="p-3 rounded-lg border border-red-200 bg-red-50/70 dark:bg-red-950/30 dark:border-red-900 space-y-1.5">
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2.5 text-sm font-semibold text-red-900 dark:text-red-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.dangerousExecAutoApprove)}
                  onChange={(e) => setForm({ ...form, dangerousExecAutoApprove: e.target.checked })}
                />
                <span>
                  {tx(
                    'Veszélyes Zóna: Parancssor jóváhagyás nélküli futtatása (alapból KI — szigorúan naplózva)'
                  )}
                </span>
              </label>
              <InfoHint
                label={tx('Veszélyes Zóna (exec jóváhagyás nélkül)')}
                text={tx(
                  'Figyelem: ha bekapcsolod, az engedélylistán (ls, cat, df, uptime) kívüli rendszerparancsok is Telegram/UI jóváhagyás nélkül futhatnak, teljes biztonsági naplózás mellett. Éles gépen hagyd kikapcsolva!'
                )}
              />
            </div>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Sandbox Izolációs Állapot (')}
                  <code>sandbox_js</code> &amp; Supervisor)
                </span>
                <InfoHint
                  label={tx('JS Sandbox izoláció')}
                  text={tx(
                    'A megbízhatatlan dinamikus JS eszközök (sandbox_js) kizárólag Docker (--network=none) vagy Bubblewrap (bwrap --tmpfs / --unshare-all) konténerben futhatnak. Ha egyik sincs telepítve, a sandbox_js biztonsági okból letiltva marad (nem esik vissza unshare-re).'
                  )}
                />
              </div>
              <span
                className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                  sandboxCapabilities?.jsSandboxAvailable
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                }`}
              >
                {sandboxCapabilities
                  ? sandboxCapabilities.jsSandboxAvailable
                    ? `sandbox_js: ${sandboxCapabilities.jsSandboxBackend}`
                    : tx('sandbox_js: letiltva (nincs Docker/bwrap)')
                  : tx('sandbox_js: ellenőrzés...')}
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
              <span>
                Supervisor dry-run: <strong>{sandboxCapabilities?.supervisorBackend || '—'}</strong>
              </span>
              <span>
                Node --permission:{' '}
                <strong>
                  {sandboxCapabilities
                    ? sandboxCapabilities.nodePermissionSupported
                      ? `${sandboxCapabilities.nodePermissionFlag} (Node ${sandboxCapabilities.nodeVersion})`
                      : tx('nem támogatott ({0})', sandboxCapabilities.nodeVersion)
                    : '—'}
                </strong>
              </span>
            </div>
            {sandboxCapabilities && !sandboxCapabilities.jsSandboxAvailable && (
              <div className="text-[11px] text-amber-900 dark:text-amber-200">
                {tx('Telepítés Raspberry Pi / Debian rendszeren:')}{' '}
                <code>sudo apt update &amp;&amp; sudo apt install -y bubblewrap</code>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.sendAuditAnchorToTelegram)}
                onChange={(e) => setForm({ ...form, sendAuditAnchorToTelegram: e.target.checked })}
              />
              <span>{tx('Napi Audit Fej-Hash küldése Telegramra (külső hamisítás-horgony)')}</span>
            </label>
            <InfoHint
              label={tx('Külső audit horgony')}
              text={tx(
                'Naponta egyszer elküldi az audit napló HMAC-SHA256 zárólenyomatát Telegramra, így utólag sem módosíthatók észrevétlenül a helyi naplók.'
              )}
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.nightShiftEnabled)}
                onChange={(e) => setForm({ ...form, nightShiftEnabled: e.target.checked })}
              />
              <span>{tx('Éjszakai Automata Műszak engedélyezve (alapból KI)')}</span>
            </label>
            <InfoHint
              label={tx('Éjszakai műszak')}
              text={tx(
                'Ha bekapcsolod, az asszisztens éjszaka automatikusan átnézi a várólistát és jelentést készít.'
              )}
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.softDowngradeOnBudget !== false}
              onChange={(e) => setForm({ ...form, softDowngradeOnBudget: e.target.checked })}
            />
            <span>
              {tx(
                'Költséglimitnél automatikus váltás ingyenes helyi Ollama modellre leállás helyett'
              )}
            </span>
          </label>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.guardrailsEnabled !== false}
                onChange={(e) =>
                  setForm({
                    ...form,
                    guardrailsEnabled: e.target.checked,
                    guardrailBlockPii: e.target.checked,
                    guardrailBlockSecrets: e.target.checked,
                    guardrailBlockPromptInjection: e.target.checked,
                  })
                }
              />
              <span>
                {tx(
                  'Biztonsági Védőkorlátok (személyes adatok, jelszavak és injekciók szűrése — ajánlott: BE)'
                )}
              </span>
            </label>
            <InfoHint
              label={tx('Biztonsági védőkorlátok')}
              text={tx(
                'Megakadályozza, hogy véletlenül jelszavak vagy titkos kulcsok szivárogjanak ki az AI válaszokban, és szűri a gyanús utasításokat.'
              )}
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.telegramInlineButtons !== false}
              onChange={(e) => setForm({ ...form, telegramInlineButtons: e.target.checked })}
            />
            <span>{tx('Telegram gyorsgombok megjelenítése a válaszokban')}</span>
          </label>
        </div>
      </div>
    </CollapsibleSection>
  );
};
