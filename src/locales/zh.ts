import type { LocaleBundle } from './types';
import type { PhraseKey } from './phraseKeys';
import { core } from './zh/core';
import { phrasesPart1 } from './zh/phrasesPart1';
import { phrasesPart2 } from './zh/phrasesPart2';
import { phrasesPart3 } from './zh/phrasesPart3';
import { phrasesPart4 } from './zh/phrasesPart4';
import { phrasesPart5 } from './zh/phrasesPart5';
import { phrasesPart6 } from './zh/phrasesPart6';
import { phrasesPart7 } from './zh/phrasesPart7';

const phrases = {
  ...phrasesPart1,
  ...phrasesPart2,
  ...phrasesPart3,
  ...phrasesPart4,
  ...phrasesPart5,
  ...phrasesPart6,
  ...phrasesPart7,
} as Record<PhraseKey, string>;

const bundle: LocaleBundle<PhraseKey> = { core, phrases };
export default bundle;
