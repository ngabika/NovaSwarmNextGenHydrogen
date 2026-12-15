import type { LocaleBundle } from './types';
import type { PhraseKey } from './phraseKeys';
import { core } from './it/core';
import { phrasesPart1 } from './it/phrasesPart1';
import { phrasesPart2 } from './it/phrasesPart2';
import { phrasesPart3 } from './it/phrasesPart3';
import { phrasesPart4 } from './it/phrasesPart4';
import { phrasesPart5 } from './it/phrasesPart5';
import { phrasesPart6 } from './it/phrasesPart6';
import { phrasesPart7 } from './it/phrasesPart7';
import { phrasesPart8 } from './it/phrasesPart8';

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
