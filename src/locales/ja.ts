import type { LocaleBundle } from './types';
import type { PhraseKey } from './phraseKeys';
import { core } from './ja/core';
import { phrasesPart1 } from './ja/phrasesPart1';
import { phrasesPart2 } from './ja/phrasesPart2';
import { phrasesPart3 } from './ja/phrasesPart3';
import { phrasesPart4 } from './ja/phrasesPart4';
import { phrasesPart5 } from './ja/phrasesPart5';
import { phrasesPart6 } from './ja/phrasesPart6';
import { phrasesPart7 } from './ja/phrasesPart7';
import { phrasesPart8 } from './ja/phrasesPart8';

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
