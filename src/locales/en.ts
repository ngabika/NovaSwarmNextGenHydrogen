import type { LocaleBundle } from './types';
import type { PhraseKey } from './phraseKeys';
import { core } from './en/core';
import { phrasesPart1 } from './en/phrasesPart1';
import { phrasesPart2 } from './en/phrasesPart2';
import { phrasesPart3 } from './en/phrasesPart3';
import { phrasesPart4 } from './en/phrasesPart4';
import { phrasesPart5 } from './en/phrasesPart5';
import { phrasesPart6 } from './en/phrasesPart6';
import { phrasesPart7 } from './en/phrasesPart7';
import { phrasesPart8 } from './en/phrasesPart8';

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
