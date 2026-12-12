import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FEATURE_MANIFEST } from '../src/featureManifest';

describe('UI copy cleanliness (no developer markers in user-visible manifest strings)', () => {
  it('ensures FEATURE_MANIFEST name and description fields contain no F001–F300, Batch, Singularity, or Apex markers', () => {
    const offenders: string[] = [];
    const forbidden = [
      { label: 'F-number', re: /\bF\d{3}\b/ },
      { label: 'Batch marker', re: /\bBatch\s*\d+\b/i },
      { label: 'Singularity', re: /\bSingularity\b/i },
      { label: 'Apex', re: /\bApex\b/i },
    ];
    for (const entry of FEATURE_MANIFEST) {
      for (const [field, value] of [
        ['name', entry.name],
        ['description', entry.description],
      ] as const) {
        for (const rule of forbidden) {
          if (rule.re.test(value)) {
            offenders.push(`${entry.id}.${field} (${rule.label}): "${value}"`);
          }
        }
      }
    }
    assert.deepEqual(
      offenders,
      [],
      `Found developer markers in user-visible manifest text:\n${offenders.join('\n')}`
    );
  });
});
