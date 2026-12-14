import React from 'react';
import { AlertTriangle, KeyRound, OctagonAlert } from 'lucide-react';
import type { Settings } from '../../../shared/types';
import { InfoHint } from '../InfoHint';
import type { SettingsSectionProps } from './settingsTypes';

interface Props {
  settings: Settings;
  tx: SettingsSectionProps['tx'];
  t: SettingsSectionProps['t'];
  operatorPassword: string;
  setOperatorPassword: (value: string) => void;
  setupCode: string;
  setSetupCode: (value: string) => void;
  authMsg: string | null;
  onSaveOperatorAuth: (enableFlag: boolean) => Promise<void>;
  onToggleKillSwitch: () => Promise<void>;
  autonomyModalOpen: boolean;
  setAutonomyModalOpen: (open: boolean) => void;
  autonomyPassword: string;
  setAutonomyPassword: (value: string) => void;
  autonomyBusy: boolean;
  autonomyErr: string | null;
  onToggleAutonomyProfile: (enable: boolean) => Promise<void>;
  totalModalOpen: boolean;
  setTotalModalOpen: (open: boolean) => void;
  totalPassword: string;
  setTotalPassword: (value: string) => void;
  totalBusy: boolean;
  totalErr: string | null;
  onToggleTotalAutonomy: (enable: boolean) => Promise<void>;
}

/** Biztonság: operátori jelszózár, vészleállítás és autonómia-megerősítések. */
export const SettingsAuthModals: React.FC<Props> = ({
  settings,
  tx,
  t,
  operatorPassword,
  setOperatorPassword,
  setupCode,
  setSetupCode,
  authMsg,
  onSaveOperatorAuth,
  onToggleKillSwitch,
  autonomyModalOpen,
  setAutonomyModalOpen,
  autonomyPassword,
  setAutonomyPassword,
  autonomyBusy,
  autonomyErr,
  onToggleAutonomyProfile,
  totalModalOpen,
  setTotalModalOpen,
  totalPassword,
  setTotalPassword,
  totalBusy,
  totalErr,
  onToggleTotalAutonomy,
}) => {
  const handleSaveOperatorAuth = onSaveOperatorAuth;
  const handleToggleKillSwitch = onToggleKillSwitch;
  const handleToggleAutonomyProfile = onToggleAutonomyProfile;
  const handleToggleTotalAutonomy = onToggleTotalAutonomy;
  return (
    <>
      {/* LAN Operator Auth Lock Section */}
      <div
        id="lan-operator-password-section"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-slate-700" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {tx('Hálózati Operátori Jelszó Zár')}
            </h3>
            <InfoHint
              theme="light"
              label={tx('Operátori jelszó zár')}
              description={tx(
                'Ha helyi hálózaton (LAN) vagy internetről is elérhető a gép, ez a jelszó védi meg a teljes vezérlőpultot idegenektől.'
              )}
            />
          </div>
          <span
            className={`text-xs font-mono font-semibold ${
              settings.webAuthEnabled ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {settings.webAuthEnabled ? tx('VÉDELEM AKTÍV') : tx('Nyitott (Jelszó nélküli LAN mód)')}
          </span>
        </div>
        <p className="text-xs text-slate-600">
          {tx(
            'Titkosított munkamenet-sütivel védi a felületet és minden API-hívást (min. 8 karakteres, erős jelszó javasolt).'
          )}
        </p>
        {authMsg && (
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800">
            {authMsg}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {!settings.webAuthHasPassword && settings.webAuthEnabled && (
            <input
              type="text"
              value={setupCode}
              onChange={(e) => setSetupCode(e.target.value)}
              placeholder={tx('Egyszeri Setup-Kód (konzol / .novaswarm-setup.log)')}
              aria-label={tx('Egyszeri Setup-Kód (konzol / .novaswarm-setup.log)')}
              className="w-60 px-3 py-2 text-sm font-mono uppercase border border-amber-300 bg-amber-50 rounded-lg"
            />
          )}
          <input
            id="operator-password-input"
            type="password"
            value={operatorPassword}
            onChange={(e) => setOperatorPassword(e.target.value)}
            placeholder={
              settings.webAuthHasPassword
                ? tx('Új operátori jelszó (vagy hagyd üresen a kapcsoláshoz)...')
                : tx('Új operátori jelszó (min. 8 karakter)...')
            }
            aria-label={tx('Új operátori jelszó')}
            className="flex-1 min-w-[220px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <button
            type="button"
            onClick={() => void handleSaveOperatorAuth(true)}
            className="px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            {tx('Jelszó mentése és Zár BE')}
          </button>
          {settings.webAuthEnabled && (
            <button
              type="button"
              onClick={() => void handleSaveOperatorAuth(false)}
              className="px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              {tx('LAN Zár KI')}
            </button>
          )}
        </div>
      </div>

      {/* Emergency Kill Switch */}
      <div className="border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-2 bg-slate-50">
        <div className="text-xs text-slate-600 flex items-center gap-2">
          <span>
            <span className="font-semibold text-slate-800">{t('killSwitchTitle')}</span>{' '}
            {tx('— vészhelyzetben minden AI folyamat azonnali leállítása (Telegramról:')}{' '}
            <span className="font-mono">/stop</span>).
          </span>
          <InfoHint
            theme="light"
            label={tx('Vészleállító')}
            description={tx(
              'Egyetlen gombnyomással megállítja az összes háttérben futó ágenst és automatikus műveletet.'
            )}
          />
        </div>
        <button
          type="button"
          onClick={() => void handleToggleKillSwitch()}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${
            settings.killSwitchActive
              ? 'bg-emerald-700 text-white border-emerald-700'
              : 'bg-white text-red-700 border-red-300 hover:bg-red-50'
          }`}
        >
          <OctagonAlert className="h-3.5 w-3.5" />
          {settings.killSwitchActive ? t('killSwitchDeactivate') : t('killSwitchActivate')}
        </button>
      </div>

      {autonomyModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="autonomy-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h3 id="autonomy-modal-title" className="text-base font-bold">
                {tx('Teljes autonómia profil megerősítése')}
              </h3>
            </div>
            <div className="text-xs text-slate-700 dark:text-slate-300 space-y-2 leading-relaxed">
              <p>
                {tx(
                  'A profil bekapcsolása egyszerre engedélyezi a géphez való hozzáférést, a jóváhagyás nélküli önálló feladatvégrehajtást és a parancssori'
                )}{' '}
                <strong>{tx('Veszélyes Zónát')}</strong>.
              </p>
              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-900 dark:text-red-200">
                <strong>{tx('Kockázati figyelmeztetés:')}</strong>{' '}
                {tx(
                  'külső weboldalból, e-mailből vagy üzenetből származó prompt injection esetén az ágensek jóváhagyás nélkül futtathatnak rendszerparancsokat!'
                )}
              </div>
              <p>
                {tx(
                  'A Telegram chat-ID engedélylista, a webes jelszózár, a napi Phoenix mentés és a'
                )}{' '}
                <span className="font-mono">/stop</span>{' '}
                {tx('vészleállító ezalatt is aktív marad.')}
              </p>
            </div>
            {!settings.webAuthHasPassword && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900">
                {tx(
                  'Előbb állíts be egy operátori jelszót lent a „Hálózati Operátori Jelszó Zár” szekcióban!'
                )}
              </div>
            )}
            {autonomyErr && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-300 text-xs text-red-900">
                {autonomyErr}
              </div>
            )}
            <div>
              <label
                htmlFor="autonomy-confirm-pw"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {tx('Operátori jelszó megerősítése')}
              </label>
              <input
                id="autonomy-confirm-pw"
                type="password"
                value={autonomyPassword}
                onChange={(e) => setAutonomyPassword(e.target.value)}
                placeholder={tx('Add meg az operátori jelszót...')}
                autoFocus
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAutonomyModalOpen(false)}
                className="px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {tx('Mégse')}
              </button>
              <button
                type="button"
                disabled={autonomyBusy || !settings.webAuthHasPassword || !autonomyPassword.trim()}
                onClick={() => void handleToggleAutonomyProfile(true)}
                className="px-4 py-2 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {autonomyBusy ? tx('Aktiválás...') : tx('Értem a kockázatot, Bekapcsolás')}
              </button>
            </div>
          </div>
        </div>
      )}
      {totalModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="total-autonomy-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800 rounded-xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
              <OctagonAlert className="h-5 w-5 shrink-0" />
              <h3 id="total-autonomy-modal-title" className="text-base font-bold">
                {tx('Totális autonómia bekapcsolása')}
              </h3>
            </div>
            <div className="text-xs text-slate-700 dark:text-slate-300 space-y-2 leading-relaxed">
              <p>
                {tx(
                  'A Totális autonómia engedélyezi az ágenseknek az önálló célciklust, a LAN felderítést/eszközvezérlést, a'
                )}{' '}
                <span className="font-mono">settings_admin</span>{' '}
                {tx('módosításokat és a teljes gazdagép-parancsok futtatását.')}
              </p>
              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-900 dark:text-red-200">
                <strong>{tx('Sérthetetlen garanciák:')}</strong>{' '}
                {tx(
                  'az ágens sem tudja kikapcsolni az append-only auditot, a napi Telegram hash-horgonyt, a'
                )}{' '}
                <span className="font-mono">/stop</span>{' '}
                {tx('LOCKDOWN vészleállítót és az automatikus biztonsági visszaállítási pontokat.')}
              </div>
            </div>
            {totalErr && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-300 text-xs text-red-900">
                {totalErr}
              </div>
            )}
            {settings.webAuthHasPassword && (
              <div>
                <label
                  htmlFor="total-confirm-pw"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  {tx('Operátori jelszó megerősítése')}
                </label>
                <input
                  id="total-confirm-pw"
                  type="password"
                  value={totalPassword}
                  onChange={(e) => setTotalPassword(e.target.value)}
                  placeholder={tx('Add meg az operátori jelszót...')}
                  autoFocus
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTotalModalOpen(false)}
                className="px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {tx('Mégse')}
              </button>
              <button
                type="button"
                disabled={totalBusy || (settings.webAuthHasPassword && !totalPassword.trim())}
                onClick={() => void handleToggleTotalAutonomy(true)}
                className="px-4 py-2 text-xs font-semibold bg-red-700 text-white rounded-lg hover:bg-red-800 disabled:opacity-50"
              >
                {totalBusy ? tx('Aktiválás...') : tx('Saját felelősségre Bekapcsolom')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
