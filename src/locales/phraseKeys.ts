// Auto-extracted UI phrase catalog (source language: hu), részekre bontva.
import { HU_PHRASE_LIST_PART_1 } from './phraseKeys/phraseListPart1';
import { HU_PHRASE_LIST_PART_2 } from './phraseKeys/phraseListPart2';
import { HU_PHRASE_LIST_PART_3 } from './phraseKeys/phraseListPart3';
import { HU_PHRASE_LIST_PART_4 } from './phraseKeys/phraseListPart4';
import { HU_PHRASE_LIST_PART_5 } from './phraseKeys/phraseListPart5';
import { HU_PHRASE_LIST_PART_6 } from './phraseKeys/phraseListPart6';
import { HU_PHRASE_LIST_PART_7 } from './phraseKeys/phraseListPart7';

export const HU_PHRASE_LIST = [
  ...HU_PHRASE_LIST_PART_1,
  ...HU_PHRASE_LIST_PART_2,
  ...HU_PHRASE_LIST_PART_3,
  ...HU_PHRASE_LIST_PART_4,
  ...HU_PHRASE_LIST_PART_5,
  ...HU_PHRASE_LIST_PART_6,
  ...HU_PHRASE_LIST_PART_7,
] as const;

export type PhraseKey = (typeof HU_PHRASE_LIST)[number];
