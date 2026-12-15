import type { LocaleBundle } from './types';
import type { PhraseKey } from './phraseKeys';
import { core } from './ar/core';
import { phrasesPart1 } from './ar/phrasesPart1';
import { phrasesPart2 } from './ar/phrasesPart2';
import { phrasesPart3 } from './ar/phrasesPart3';
import { phrasesPart4 } from './ar/phrasesPart4';
import { phrasesPart5 } from './ar/phrasesPart5';
import { phrasesPart6 } from './ar/phrasesPart6';
import { phrasesPart7 } from './ar/phrasesPart7';
import { phrasesPart8 } from './ar/phrasesPart8';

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
