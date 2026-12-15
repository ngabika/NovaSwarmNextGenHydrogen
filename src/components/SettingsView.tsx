import React, { useEffect, useState } from 'react';
import { Save, Search, Shield, X } from 'lucide-react';
import type {
  LanguageCode,
  PhoenixAutonomyStatus,
  SandboxCapabilities,
  Settings,
  SudoCheckStatus,
} from '../../shared/types';
import { useLocale } from '../locales/translations';
import { deriveAutonomyMode } from './AutonomyModeSelector';
import type { UiComplexityMode } from '../utils/uiPrefs';
import { SettingsAuthModals } from './settings/SettingsAuthModals';
import { SettingsBasicSection } from './settings/SettingsBasicSection';
import { SettingsBiztonsagSection } from './settings/SettingsBiztonsagSection';
import { SettingsHangTelegramSection } from './settings/SettingsHangTelegramSection';
import { SettingsHardverSection } from './settings/SettingsHardverSection';
import { SettingsOkosMentesSection } from './settings/SettingsOkosMentesSection';
import { buildSettingsPatchPayload, isSettingsDirty } from './settings/settingsPayload';

interface Props {
  language?: LanguageCode;
  settings: Settings;
  sandboxCapabilities?: SandboxCapabilities | null;
  sudoStatus?: SudoCheckStatus | null;
  phoenixAutonomy?: PhoenixAutonomyStatus | null;
  requestedSubTab?: { id: string; nonce: number } | null;
  uiComplexityMode?: UiComplexityMode;
  onOpenAutonomyCenter?: () => void;
  onRefreshState: () => Promise<void>;
}

/**
 * Beállítások: beszédes csoportok (Hang, Telegram, Biztonság, Mentés,
 * Költségkeret, Megjelenés), szekciónként külön fájlban. Minden kapcsoló
 * magyar feliratú, a mentés állapota a ragadós sávban mindig látható.
 */
export const SettingsView: React.FC<Props> = ({
  settings,
  sandboxCapabilities,
  sudoStatus,
  phoenixAutonomy,
  requestedSubTab,
  uiComplexityMode = 'simple',
  onOpenAutonomyCenter,
  onRefreshState,
}) => {
  const { t, tx, setLang } = useLocale();
  const [settingsQuery, setSettingsQuery] = useState('');
  const [form, setForm] = useState<Settings>(settings);
  const [telegramToken, setTelegramToken] = useState('');
  const [braveSearchKey, setBraveSearchKey] = useState('');
  const [homeAssistantToken, setHomeAssistantToken] = useState('');
  const [routerPassword, setRouterPassword] = useState('');
  const [operatorPassword, setOperatorPassword] = useState('');
  const [setupCode, setSetupCode] = useState('');
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [extBackupPassword, setExtBackupPassword] = useState('');
  const [extBackupS3Token, setExtBackupS3Token] = useState('');
  const [extBackupBusy, setExtBackupBusy] = useState(false);
  const [extBackupMsg, setExtBackupMsg] = useState<string | null>(null);
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  // Full Autonomy profile activation modal state
  const [autonomyModalOpen, setAutonomyModalOpen] = useState(false);
  const [autonomyPassword, setAutonomyPassword] = useState('');
  const [autonomyBusy, setAutonomyBusy] = useState(false);
  const [autonomyMsg, setAutonomyMsg] = useState<string | null>(null);
  const [autonomyErr, setAutonomyErr] = useState<string | null>(null);

  // Total Autonomy mode activation modal state
  const [totalModalOpen, setTotalModalOpen] = useState(false);
  const [totalPassword, setTotalPassword] = useState('');
  const [totalBusy, setTotalBusy] = useState(false);
  const [totalMsg, setTotalMsg] = useState<string | null>(null);
  const [totalErr, setTotalErr] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setSaveError(null);
    try {
      const payload = buildSettingsPatchPayload(form, {
        telegramToken,
        braveSearchKey,
        homeAssistantToken,
        routerPassword,
        externalBackupPassword: extBackupPassword,
        externalBackupS3Token: extBackupS3Token,
      });
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setTelegramToken('');
        setBraveSearchKey('');
        setHomeAssistantToken('');
        setRouterPassword('');
        setExtBackupPassword('');
        setExtBackupS3Token('');
        setLang(form.language);
        setSavedMsg(tx('Mentve') + ' — ' + tx('Beállítások mentve és azonnal érvényesítve.'));
        await onRefreshState();
      } else {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        setSaveError(errBody.error || tx('Mentési hiba (HTTP {0})', res.status));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAutonomyProfile = async (enableTarget: boolean) => {
    setAutonomyBusy(true);
    setAutonomyErr(null);
    setAutonomyMsg(null);
    try {
      const res = await fetch('/api/autonomy-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: enableTarget,
          password: enableTarget ? autonomyPassword : undefined,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setAutonomyErr(body.error || tx('Hiba a profil váltásakor (HTTP {0}).', res.status));
        return;
      }
      setAutonomyPassword('');
      setAutonomyModalOpen(false);
      setAutonomyMsg(
        enableTarget
          ? tx('Teljes autonómia profil BEKAPCSOLVA (Host + Autonóm + Veszélyes Zóna aktív).')
          : tx('Teljes autonómia profil KIKAPCSOLVA, az előző jogosultságok visszaállítva.')
      );
      await onRefreshState();
    } catch (err) {
      setAutonomyErr(err instanceof Error ? err.message : tx('Hálózati hiba'));
    } finally {
      setAutonomyBusy(false);
    }
  };

  const handleToggleTotalAutonomy = async (enableTarget: boolean) => {
    setTotalBusy(true);
    setTotalErr(null);
    setTotalMsg(null);
    try {
      const res = await fetch('/api/total-autonomy/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: enableTarget,
          password: enableTarget ? totalPassword : undefined,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setTotalErr(
          body.error || tx('Hiba a Totális autonómia váltásakor (HTTP {0}).', res.status)
        );
        return;
      }
      setTotalPassword('');
      setTotalModalOpen(false);
      setTotalMsg(
        enableTarget
          ? tx(
              'Totális autonómia BEKAPCSOLVA. A 3 sérthetetlen garancia (append-only audit + napi anchor, LOCKDOWN, visszaállítási pontok) aktív.'
            )
          : tx('Totális autonómia KIKAPCSOLVA.')
      );
      await onRefreshState();
    } catch (err) {
      setTotalErr(err instanceof Error ? err.message : tx('Hálózati hiba'));
    } finally {
      setTotalBusy(false);
    }
  };

  const handleToggleKillSwitch = async () => {
    await fetch('/api/kill-switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !settings.killSwitchActive }),
    });
    await onRefreshState();
  };

  const handleSaveOperatorAuth = async (enableFlag: boolean) => {
    setAuthMsg(null);
    const res = await fetch('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: operatorPassword.trim() || undefined,
        setupCode: setupCode.trim() || undefined,
        enable: enableFlag,
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      webAuthEnabled?: boolean;
      webAuthHasPassword?: boolean;
    };
    if (!res.ok) {
      setAuthMsg(data.error || tx('Hiba a LAN zár beállításakor'));
      return;
    }
    setOperatorPassword('');
    setSetupCode('');
    setForm((prev) => ({
      ...prev,
      webAuthEnabled: Boolean(data.webAuthEnabled),
      webAuthHasPassword: Boolean(data.webAuthHasPassword),
    }));
    setAuthMsg(
      data.webAuthEnabled
        ? tx('Operátori jelszó mentve és LAN jelszózár BEKAPCSOLVA.')
        : tx('Operátori jelszó mentve (LAN jelszózár jelenleg KIKAPCSOLVA).')
    );
    await onRefreshState();
  };

  const sq = settingsQuery.trim().toLowerCase();
  const isAdvancedDefault = uiComplexityMode === 'advanced' || requestedSubTab?.id === 'advanced';
  const matchesHangTelegram = Boolean(
    sq &&
    'backup ütemezés preset eszközlánc react havi költség álmodás termikus akkumulátor ollama ctx keep alive weather időjárás piper tts ébresztőszó wake telegram engedélylista kereső searxng brave home assistant mqtt rsync caldav föderáció heartbeat kanban wip ota github embedding n-gram gazdagép host gateway hang hangvezérlés'.includes(
      sq
    )
  );
  const matchesBiztonsag = Boolean(
    sq &&
    'önállóság felügyelő strictness pénznem currency éjszakai műszak napló megőrzés totális autonómia teljes profil önálló mód veszélyes zóna exec shell sandbox docker bubblewrap bwrap audit anchor költséglimit ollama guardrail védőkorlát telegram gyorsgomb'.includes(
      sq
    )
  );
  const matchesHardver = Boolean(
    sq &&
    'hardver raspberry pi ram oom őrszem reggeli brief esti gpio ventilátor sd kímélő hibrid routing walkie-talkie öngyógyító lan őszen speedtest sebességmérés docker watchtower swarm mesh üzemmód kompakt ui prompt stream személyre szabás válaszstílus tone ténybank fact vault'.includes(
      sq
    )
  );
  const matchesMentes = Boolean(
    sq &&
    'okos funkciók skill benchmark mcp auto discover reggeli jelentés szabálymotor külső titkosított mentés aes-256-gcm költség energia monitor naptár email hangvezérlés katalógus whitelist stdio http host tdp watt áramár usb ssh rsync s3 adattörlés reset rotáció zram karbantartási ablak támadásszimuláció lejárat allowlist'.includes(
      sq
    )
  );
  const autonomyPreset = deriveAutonomyMode(settings);
  const autonomyPresetLabel =
    autonomyPreset === 'full'
      ? tx('Teljes')
      : autonomyPreset === 'autonomous'
        ? tx('Önálló')
        : autonomyPreset === 'custom'
          ? tx('Egyéni')
          : tx('Biztonságos');

  const dirty =
    isSettingsDirty(form, settings) ||
    Boolean(
      telegramToken.trim() ||
      braveSearchKey.trim() ||
      homeAssistantToken.trim() ||
      routerPassword.trim() ||
      extBackupPassword.trim() ||
      extBackupS3Token.trim()
    );
  const openSettingsGroup = (groupId: string) => {
    setOpenGroup(groupId);
    requestAnimationFrame(() => {
      document
        .getElementById(`settings-group-${groupId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };
  const settingsGroups: Array<{ id: string; label: string }> = [
    { id: 'hang-telegram', label: tx('Hang') },
    { id: 'hang-telegram', label: 'Telegram' },
    { id: 'biztonsag', label: tx('Biztonság') },
    { id: 'mentes', label: tx('Mentés') },
    { id: 'alap', label: tx('Költségkeret') },
    { id: 'megjelenes', label: tx('Megjelenés') },
  ];

  return (
    <div className="max-w-4xl space-y-6">
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t('navSettings')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {
                'Minden beállítás pontosan egy csoportban szerepel: Hang, Telegram, Biztonság, Mentés, Költségkeret, Megjelenés.'
              }
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-200 whitespace-nowrap shrink-0"
          >
            <Save className="h-4 w-4" />
            {t('saveSettings')}
          </button>
        </div>

        <nav aria-label={tx('Beállítási csoportok')} className="flex flex-wrap gap-1.5">
          {settingsGroups.map((group) => (
            <button
              key={group.label}
              type="button"
              data-testid={`settings-group-chip-${group.label}`}
              onClick={() => openSettingsGroup(group.id)}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-full border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              {group.label}
            </button>
          ))}
        </nav>

        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={settingsQuery}
            onChange={(e) => setSettingsQuery(e.target.value)}
            placeholder={tx(
              'Keresés a beállításokban (pl. sandbox, telegram, piper, ollama, mqtt, mentés)...'
            )}
            aria-label={tx('Keresés a beállításokban')}
            className="w-full ps-9 pe-9 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-900"
          />
          {settingsQuery && (
            <button
              type="button"
              aria-label={tx('Keresőmező törlése')}
              onClick={() => setSettingsQuery('')}
              className="p-1 text-slate-400 hover:text-slate-700 absolute end-2 top-1/2 -translate-y-1/2"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {sq && (
          <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2">
            {matchesHangTelegram || matchesBiztonsag || matchesHardver || matchesMentes
              ? 'Keresési találat: az érintett beállítási csoportok automatikusan megnyíltak.'
              : tx(
                  'Ellenőrizd az Alap mezőket fent, vagy próbálj más kulcsszót (pl. ollama, telegram, sandbox, tdp, mcp).'
                )}
          </div>
        )}

        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="h-4 w-4 text-slate-700 dark:text-slate-300 shrink-0" />
            <div className="text-xs">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {tx('Autonómia-mód: {0}', autonomyPresetLabel)}
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                {tx(
                  'A Biztonságos / Önálló / Teljes üzemmódok az Autonómia és Védelem képernyőn egyetlen választóval kapcsolhatók.'
                )}
              </div>
            </div>
          </div>
          {onOpenAutonomyCenter && (
            <button
              type="button"
              onClick={onOpenAutonomyCenter}
              className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {tx('Autonómia-választó megnyitása')}
            </button>
          )}
        </div>

        {savedMsg && !dirty && (
          <div
            role="status"
            className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg text-xs text-emerald-900 dark:text-emerald-200"
          >
            {savedMsg}
          </div>
        )}
        {saveError && (
          <div
            role="alert"
            className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-900 dark:text-red-200"
          >
            {saveError}
          </div>
        )}

        <SettingsBasicSection
          form={form}
          setForm={setForm}
          settings={settings}
          tx={tx}
          t={t}
          telegramToken={telegramToken}
          setTelegramToken={setTelegramToken}
        />
        <SettingsHangTelegramSection
          form={form}
          setForm={setForm}
          settings={settings}
          tx={tx}
          t={t}
          defaultOpen={isAdvancedDefault}
          forceOpen={isAdvancedDefault || matchesHangTelegram || openGroup === 'hang-telegram'}
          braveSearchKey={braveSearchKey}
          setBraveSearchKey={setBraveSearchKey}
          homeAssistantToken={homeAssistantToken}
          setHomeAssistantToken={setHomeAssistantToken}
          routerPassword={routerPassword}
          setRouterPassword={setRouterPassword}
        />
        <SettingsBiztonsagSection
          form={form}
          setForm={setForm}
          settings={settings}
          tx={tx}
          t={t}
          defaultOpen={isAdvancedDefault}
          forceOpen={isAdvancedDefault || matchesBiztonsag || openGroup === 'biztonsag'}
          sandboxCapabilities={sandboxCapabilities}
          sudoStatus={sudoStatus}
          phoenixAutonomy={phoenixAutonomy}
          autonomyBusy={autonomyBusy}
          autonomyMsg={autonomyMsg}
          totalBusy={totalBusy}
          totalMsg={totalMsg}
          onOpenAutonomyModal={() => {
            setAutonomyPassword('');
            setAutonomyModalOpen(true);
          }}
          onCloseAutonomyProfile={() => void handleToggleAutonomyProfile(false)}
          onOpenTotalModal={() => {
            setTotalPassword('');
            setTotalModalOpen(true);
          }}
          onCloseTotalAutonomy={() => void handleToggleTotalAutonomy(false)}
        />
        <SettingsHardverSection
          form={form}
          setForm={setForm}
          settings={settings}
          tx={tx}
          t={t}
          defaultOpen={isAdvancedDefault}
          forceOpen={isAdvancedDefault || matchesHardver || openGroup === 'hardver'}
        />
        <SettingsOkosMentesSection
          form={form}
          setForm={setForm}
          settings={settings}
          tx={tx}
          t={t}
          defaultOpen={isAdvancedDefault}
          forceOpen={isAdvancedDefault || matchesMentes || openGroup === 'mentes'}
          extBackupPassword={extBackupPassword}
          setExtBackupPassword={setExtBackupPassword}
          extBackupS3Token={extBackupS3Token}
          setExtBackupS3Token={setExtBackupS3Token}
          extBackupBusy={extBackupBusy}
          setExtBackupBusy={setExtBackupBusy}
          extBackupMsg={extBackupMsg}
          setExtBackupMsg={setExtBackupMsg}
          confirmReset={confirmReset}
          setConfirmReset={setConfirmReset}
          resetMsg={resetMsg}
          setResetMsg={setResetMsg}
          onRefreshState={onRefreshState}
        />

        <div
          data-testid="settings-save-bar"
          className="sticky bottom-16 lg:bottom-4 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-3.5 py-2.5 shadow-lg"
        >
          <span
            role="status"
            aria-live="polite"
            className={`text-xs font-medium ${
              saveError
                ? 'text-red-700 dark:text-red-400'
                : dirty
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {saving
              ? tx('Mentés folyamatban...')
              : saveError
                ? saveError
                : dirty
                  ? tx('Nem mentett módosítások')
                  : savedMsg || tx('Mentve')}
          </span>
          <button
            type="submit"
            disabled={saving || !dirty}
            className="inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 text-sm font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="h-4 w-4" />
            {t('saveSettings')}
          </button>
        </div>
      </form>

      <SettingsAuthModals
        settings={settings}
        tx={tx}
        t={t}
        operatorPassword={operatorPassword}
        setOperatorPassword={setOperatorPassword}
        setupCode={setupCode}
        setSetupCode={setSetupCode}
        authMsg={authMsg}
        onSaveOperatorAuth={handleSaveOperatorAuth}
        onToggleKillSwitch={handleToggleKillSwitch}
        autonomyModalOpen={autonomyModalOpen}
        setAutonomyModalOpen={setAutonomyModalOpen}
        autonomyPassword={autonomyPassword}
        setAutonomyPassword={setAutonomyPassword}
        autonomyBusy={autonomyBusy}
        autonomyErr={autonomyErr}
        onToggleAutonomyProfile={handleToggleAutonomyProfile}
        totalModalOpen={totalModalOpen}
        setTotalModalOpen={setTotalModalOpen}
        totalPassword={totalPassword}
        setTotalPassword={setTotalPassword}
        totalBusy={totalBusy}
        totalErr={totalErr}
        onToggleTotalAutonomy={handleToggleTotalAutonomy}
      />
    </div>
  );
};
