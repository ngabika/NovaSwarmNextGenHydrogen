import type { LocaleBundle } from './types';
import type { PhraseKey } from './phraseKeys';
import { core } from './es/core';
import { phrasesPart1 } from './es/phrasesPart1';
import { phrasesPart2 } from './es/phrasesPart2';
import { phrasesPart3 } from './es/phrasesPart3';
import { phrasesPart4 } from './es/phrasesPart4';
import { phrasesPart5 } from './es/phrasesPart5';
import { phrasesPart6 } from './es/phrasesPart6';
import { phrasesPart7 } from './es/phrasesPart7';
import { phrasesPart8 } from './es/phrasesPart8';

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
