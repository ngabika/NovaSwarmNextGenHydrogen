import type { LocaleBundle } from './types';
import type { PhraseKey } from './phraseKeys';
import { core } from './ru/core';
import { phrasesPart1 } from './ru/phrasesPart1';
import { phrasesPart2 } from './ru/phrasesPart2';
import { phrasesPart3 } from './ru/phrasesPart3';
import { phrasesPart4 } from './ru/phrasesPart4';
import { phrasesPart5 } from './ru/phrasesPart5';
import { phrasesPart6 } from './ru/phrasesPart6';
import { phrasesPart7 } from './ru/phrasesPart7';
import { phrasesPart8 } from './ru/phrasesPart8';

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
