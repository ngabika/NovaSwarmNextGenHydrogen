import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  OctagonAlert,
  ShieldCheck,
  Sliders,
  Zap,
} from 'lucide-react';
import type { Settings } from '../../shared/types';
import { useLocale } from '../locales/translations';

export type AutonomyPresetMode = 'safe' | 'autonomous' | 'full' | 'custom';

export function deriveAutonomyMode(settings: Partial<Settings> | undefined): AutonomyPresetMode {
  if (!settings) return 'safe';
  const host = Boolean(settings.hostPermissionsGranted);
  const auto = Boolean(settings.fullAutonomousMode);
  const dangerous = Boolean(settings.dangerousExecAutoApprove);
  const fullProf = Boolean(settings.fullAutonomyProfileEnabled);
  const total = Boolean(settings.totalAutonomyEnabled);

  if (!host && !auto && !dangerous && !fullProf && !total) {
    return 'safe';
  }
  if (host && auto && !dangerous && !fullProf && !total) {
    return 'autonomous';
  }
  if (host && auto && dangerous && (fullProf || total)) {
    return 'full';
  }
  return 'custom';
}

interface Props {
  settings: Settings;
  onRefreshState: () => Promise<void>;
  onOpenAdvancedSettings?: () => void;
  compact?: boolean;
}

export const AutonomyModeSelector: React.FC<Props> = ({
  settings,
  onRefreshState,
  onOpenAdvancedSettings,
  compact = false,
}) => {
  const { tx } = useLocale();
  const activeMode = deriveAutonomyMode(settings);
  const [busyMode, setBusyMode] = useState<AutonomyPresetMode | null>(null);
  const [modalMode, setModalMode] = useState<'autonomous' | 'full' | null>(null);
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const applySafePreset = async () => {
    setBusyMode('safe');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      if (settings.totalAutonomyEnabled) {
        const resTotal = await fetch('/api/total-autonomy/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: false }),
        });
        if (!resTotal.ok) {
          const err = (await resTotal.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || `HTTP ${resTotal.status}`);
        }
      }
      if (settings.fullAutonomyProfileEnabled) {
        const resProf = await fetch('/api/autonomy-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: false }),
        });
        if (!resProf.ok) {
          const err = (await resProf.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || `HTTP ${resProf.status}`);
        }
      }
      const resPatch = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostPermissionsGranted: false,
          fullAutonomousMode: false,
          dangerousExecAutoApprove: false,
        }),
      });
      if (!resPatch.ok) {
        const err = (await resPatch.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || `HTTP ${resPatch.status}`);
      }
      setStatusMsg(tx('Biztonságos mód aktiválva: jóváhagyás szükséges a kockázatos lépésekhez.'));
      await onRefreshState();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : tx('Hálózati hiba'));
    } finally {
      setBusyMode(null);
    }
  };

  const applyAutonomousPreset = async () => {
    setBusyMode('autonomous');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      if (settings.totalAutonomyEnabled) {
        await fetch('/api/total-autonomy/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: false }),
        });
      }
      if (settings.fullAutonomyProfileEnabled) {
        await fetch('/api/autonomy-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: false }),
        });
      }
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostPermissionsGranted: true,
          fullAutonomousMode: true,
          dangerousExecAutoApprove: false,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      setModalMode(null);
      setStatusMsg(
        tx(
          'Önálló mód aktiválva: feladatok önállóan futnak, de veszélyes parancsokhoz jóváhagyás kell.'
        )
      );
      await onRefreshState();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : tx('Hálózati hiba'));
    } finally {
      setBusyMode(null);
    }
  };

  const applyFullPreset = async () => {
    setBusyMode('full');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      if (!settings.fullAutonomyProfileEnabled) {
        const resProf = await fetch('/api/autonomy-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: true, password }),
        });
        const dProf = (await resProf.json().catch(() => ({}))) as { error?: string };
        if (!resProf.ok) {
          throw new Error(dProf.error || `HTTP ${resProf.status}`);
        }
      }
      if (!settings.totalAutonomyEnabled) {
        const resTotal = await fetch('/api/total-autonomy/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: true, password }),
        });
        const dTotal = (await resTotal.json().catch(() => ({}))) as { error?: string };
        if (!resTotal.ok) {
          throw new Error(dTotal.error || `HTTP ${resTotal.status}`);
        }
      }
      setModalMode(null);
      setPassword('');
      setStatusMsg(tx('Teljes autonómia aktiválva a 3 sérthetetlen garanciával.'));
      await onRefreshState();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : tx('Jelszó vagy engedélyezési hiba.'));
    } finally {
      setBusyMode(null);
    }
  };

  const options: Array<{
    id: 'safe' | 'autonomous' | 'full';
    title: string;
    subtitle: string;
    badge: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'safe',
      title: tx('Biztonságos'),
      subtitle: tx(
        'Alapértelmezett védelem: minden parancs és gazdagép-hozzáférés emberi jóváhagyáshoz kötött.'
      ),
      badge: tx('Ajánlott'),
      icon: <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />,
    },
    {
      id: 'autonomous',
      title: tx('Önálló'),
      subtitle: tx(
        'Gazdagép-hozzáférés és feladatok önálló futása engedélyezve, de veszélyes shell parancsokhoz jóváhagyás kell.'
      ),
      badge: tx('Kiegyensúlyozott'),
      icon: <Zap className="h-4 w-4 text-amber-700 dark:text-amber-400" />,
    },
    {
      id: 'full',
      title: tx('Teljes'),
      subtitle: tx(
        'Totális autonómia profil és önálló célciklus — a 3 sérthetetlen garancia (/stop, audit lánc, rollback) aktív marad.'
      ),
      badge: tx('Jelszavas'),
      icon: <OctagonAlert className="h-4 w-4 text-red-700 dark:text-red-400" />,
    },
  ];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sliders className="h-4 w-4 text-slate-600 dark:text-slate-400" />
            <span>{tx('Autonómia-mód Választó')}</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {tx(
              'Egyetlen választóval állíthatod az önállóság szintjét. Egyéni kapcsolók a Haladó beállításokban finomhangolhatók.'
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {activeMode === 'custom' && (
            <span className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800">
              {tx('Aktív mód: Egyéni')}
            </span>
          )}
          {onOpenAdvancedSettings && (
            <button
              type="button"
              onClick={onOpenAdvancedSettings}
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {tx('Finomhangolás (Haladó)')}
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && !modalMode && (
        <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-900 dark:text-red-200 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div
        role="radiogroup"
        aria-label={tx('Autonómia-mód Választó')}
        className={`grid gap-3 ${compact ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 lg:grid-cols-3'}`}
      >
        {options.map((opt) => {
          const isSelected = activeMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={busyMode !== null}
              onClick={() => {
                setErrorMsg(null);
                setStatusMsg(null);
                if (opt.id === 'safe') {
                  void applySafePreset();
                } else if (opt.id === 'autonomous') {
                  setModalMode('autonomous');
                } else {
                  setModalMode('full');
                }
              }}
              className={`min-h-[44px] text-start p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-2 ${
                isSelected
                  ? 'border-slate-900 dark:border-slate-100 bg-slate-900/5 dark:bg-slate-100/10 ring-1 ring-slate-900 dark:ring-slate-100'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 bg-slate-50/50 dark:bg-slate-950/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                  {opt.icon}
                  {opt.title}
                </span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  {isSelected ? tx('Aktív') : opt.badge}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {opt.subtitle}
              </p>
            </button>
          );
        })}
      </div>

      {modalMode && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
              {modalMode === 'full' ? (
                <OctagonAlert className="h-5 w-5 text-red-600 shrink-0" />
              ) : (
                <Zap className="h-5 w-5 text-amber-600 shrink-0" />
              )}
              <h4 className="text-base font-bold">
                {modalMode === 'full'
                  ? tx('Teljes autonómia bekapcsolásának megerősítése')
                  : tx('Önálló mód bekapcsolása')}
              </h4>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {modalMode === 'full'
                ? tx(
                    'A Teljes mód engedélyezi a gazdagép-hozzáférést, a jóváhagyás nélküli parancsfuttatást és a LAN vezérlést. A 3 sérthetetlen garancia (/stop LOCKDOWN, audit lánc, automatikus visszaállítás) aktív marad.'
                  )
                : tx(
                    'Az Önálló mód engedélyezi a gazdagép-hozzáférést és a feladatok önálló futtatását, miközben a veszélyes rendszerparancsok továbbra is jóváhagyáshoz kötöttek.'
                  )}
            </p>

            {modalMode === 'full' && !settings.webAuthHasPassword && (
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <Lock className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  {tx('Teljes autonómia profilhoz állíts be operátori jelszót a Beállításokban!')}
                </span>
              </div>
            )}

            {modalMode === 'full' && settings.webAuthHasPassword && (
              <div>
                <label
                  htmlFor="unified-autonomy-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  {tx('Operátori jelszó megerősítése')}
                </label>
                <input
                  id="unified-autonomy-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tx('Add meg az operátori jelszót...')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
            )}

            {errorMsg && (
              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-900 dark:text-red-200">
                {errorMsg}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setModalMode(null);
                  setPassword('');
                  setErrorMsg(null);
                }}
                className="px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {tx('Mégse')}
              </button>
              <button
                type="button"
                disabled={
                  busyMode !== null ||
                  (modalMode === 'full' && (!settings.webAuthHasPassword || !password.trim()))
                }
                onClick={() =>
                  void (modalMode === 'full' ? applyFullPreset() : applyAutonomousPreset())
                }
                className={`px-4 py-2 text-xs font-semibold text-white rounded-lg disabled:opacity-50 ${
                  modalMode === 'full'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-slate-900 dark:bg-slate-100 dark:text-slate-900 hover:bg-slate-800'
                }`}
              >
                {busyMode ? tx('Aktiválás...') : tx('Megerősítés és Bekapcsolás')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
