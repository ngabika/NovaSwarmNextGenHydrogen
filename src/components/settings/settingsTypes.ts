import type React from 'react';
import type { Settings } from '../../../shared/types';
import type { LocaleContextValue } from '../../locales/translations';

/** Minden beállítási szekció közös propsa: egy űrlapállapot, egy mentés. */
export interface SettingsSectionProps {
  form: Settings;
  setForm: React.Dispatch<React.SetStateAction<Settings>>;
  settings: Settings;
  tx: LocaleContextValue['tx'];
  t: LocaleContextValue['t'];
  defaultOpen?: boolean;
  forceOpen?: boolean;
}
