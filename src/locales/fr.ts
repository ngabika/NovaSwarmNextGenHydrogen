import type { LocaleBundle } from './types';
import type { PhraseKey } from './phraseKeys';
import { core } from './fr/core';
import { phrasesPart1 } from './fr/phrasesPart1';
import { phrasesPart2 } from './fr/phrasesPart2';
import { phrasesPart3 } from './fr/phrasesPart3';
import { phrasesPart4 } from './fr/phrasesPart4';
import { phrasesPart5 } from './fr/phrasesPart5';
import { phrasesPart6 } from './fr/phrasesPart6';
import { phrasesPart7 } from './fr/phrasesPart7';
import { phrasesPart8 } from './fr/phrasesPart8';

const phrases = {
  ...phrasesPart1,
  ...phrasesPart2,
  ...phrasesPart3,
  ...phrasesPart4,
  ...phrasesPart5,
  ...phrasesPart6,
  ...phrasesPart7,
  ...phrasesPart8,
} as Record<PhraseKey, string>;

const bundle: LocaleBundle<PhraseKey> = { core, phrases };
export default bundle;
