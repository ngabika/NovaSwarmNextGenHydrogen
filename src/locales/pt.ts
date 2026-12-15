import type { LocaleBundle } from './types';
import type { PhraseKey } from './phraseKeys';
import { core } from './pt/core';
import { phrasesPart1 } from './pt/phrasesPart1';
import { phrasesPart2 } from './pt/phrasesPart2';
import { phrasesPart3 } from './pt/phrasesPart3';
import { phrasesPart4 } from './pt/phrasesPart4';
import { phrasesPart5 } from './pt/phrasesPart5';
import { phrasesPart6 } from './pt/phrasesPart6';
import { phrasesPart7 } from './pt/phrasesPart7';
import { phrasesPart8 } from './pt/phrasesPart8';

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
