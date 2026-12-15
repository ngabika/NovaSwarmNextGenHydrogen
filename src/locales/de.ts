import type { LocaleBundle } from './types';
import type { PhraseKey } from './phraseKeys';
import { core } from './de/core';
import { phrasesPart1 } from './de/phrasesPart1';
import { phrasesPart2 } from './de/phrasesPart2';
import { phrasesPart3 } from './de/phrasesPart3';
import { phrasesPart4 } from './de/phrasesPart4';
import { phrasesPart5 } from './de/phrasesPart5';
import { phrasesPart6 } from './de/phrasesPart6';
import { phrasesPart7 } from './de/phrasesPart7';
import { phrasesPart8 } from './de/phrasesPart8';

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
