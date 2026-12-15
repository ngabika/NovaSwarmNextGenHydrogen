import type { FeatureManifestEntry } from './definitions';
import { FEATURE_MANIFEST_PART_1 } from './entriesPart1';
import { FEATURE_MANIFEST_PART_2 } from './entriesPart2';
import { FEATURE_MANIFEST_PART_3 } from './entriesPart3';
import { FEATURE_MANIFEST_PART_4 } from './entriesPart4';
import { FEATURE_MANIFEST_PART_5 } from './entriesPart5';
import { FEATURE_MANIFEST_PART_6 } from './entriesPart6';
import { FEATURE_MANIFEST_PART_7 } from './entriesPart7';
import { FEATURE_MANIFEST_PART_8 } from './entriesPart8';
import { FEATURE_MANIFEST_PART_9 } from './entriesPart9';

export const FEATURE_MANIFEST: FeatureManifestEntry[] = [
  ...FEATURE_MANIFEST_PART_1,
  ...FEATURE_MANIFEST_PART_2,
  ...FEATURE_MANIFEST_PART_3,
  ...FEATURE_MANIFEST_PART_4,
  ...FEATURE_MANIFEST_PART_5,
  ...FEATURE_MANIFEST_PART_6,
  ...FEATURE_MANIFEST_PART_7,
  ...FEATURE_MANIFEST_PART_8,
  ...FEATURE_MANIFEST_PART_9,
];
