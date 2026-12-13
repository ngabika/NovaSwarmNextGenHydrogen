import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import {
  buildTrustTimelineFromAudit,
  DEFAULT_TIER_POLICY,
  evaluatePermissionTier,
  loadValidatedConfig,
  SAFE_DEFAULT_CONFIG,
  validateApiPayload,
} from '../server/core';
import {
  checkProviderBudget,
  listProviderBudgetStatuses,
  recordProviderSpend,
  resetProviderBudgetsForTests,
  setProviderBudget,
} from '../server/providers';

test('Phase 1 core config enforces secure defaults (password required, LAN-only, no NOPASSWD sudo, sandbox required)', () => {
  assert.equal(SAFE_DEFAULT_CONFIG.passwordRequired, true);
  assert.equal(SAFE_DEFAULT_CONFIG.lanOnly, true);
  assert.equal(SAFE_DEFAULT_CONFIG.allowNopasswdSudo, false);
  assert.equal(SAFE_DEFAULT_CONFIG.sandboxRequired, true);
  assert.equal(SAFE_DEFAULT_CONFIG.remoteAccessEnabled, false);
  assert.equal(SAFE_DEFAULT_CONFIG.awsBedrockRegion, 'us-east-1');

  const cfg = loadValidatedConfig({ port: 4000 }, { AWS_BEDROCK_REGION: 'eu-central-1' });
  assert.equal(cfg.port, 4000);
  assert.equal(cfg.awsBedrockRegion, 'eu-central-1');

  assert.throws(() => loadValidatedConfig({ awsBedrockRegion: 'evil.example.com' }));

  const schema = z.object({ name: z.string().min(2) });
  assert.deepEqual(validateApiPayload(schema, { name: 'Nova' }), { name: 'Nova' });
  assert.throws(() => validateApiPayload(schema, { name: '' }), /Érvénytelen API kérés/);
});

test('Phase 1 4-tier permission model enforces approval rules and LOCKDOWN override', () => {
  assert.equal(DEFAULT_TIER_POLICY.read, 'auto');
  assert.equal(DEFAULT_TIER_POLICY.system, 'require_approval');
  assert.equal(DEFAULT_TIER_POLICY.dangerous, 'require_approval');

  const rRead = evaluatePermissionTier({ tier: 'read', action: 'list_files' });
  assert.equal(rRead.allowedImmediately, true);

  const rDanger = evaluatePermissionTier({ tier: 'dangerous', action: 'run_shell' });
  assert.equal(rDanger.allowedImmediately, false);
  assert.equal(rDanger.requiresOwnerApproval, true);

  const rLocked = evaluatePermissionTier({
    tier: 'write',
    action: 'edit_note',
    lockdownActive: true,
  });
  assert.equal(rLocked.rule, 'blocked');
  assert.equal(rLocked.allowedImmediately, false);

  const rRecovery = evaluatePermissionTier({
    tier: 'dangerous',
    action: 'unlock_lockdown',
    lockdownActive: true,
    isEmergencyRecovery: true,
  });
  assert.equal(rRecovery.requiresOwnerApproval, true);
});

test('Phase 1 per-provider budget warns at 80% and soft-blocks at 100%', () => {
  resetProviderBudgetsForTests();
  const now = new Date('2026-12-13T12:00:00Z');
  setProviderBudget({
    provider: 'bedrock',
    dailyLimitUsd: 10,
    monthlyLimitUsd: 100,
    hardStop: true,
  });

  recordProviderSpend('bedrock', 5, now);
  const ok = checkProviderBudget('bedrock', now);
  assert.equal(ok.level, 'ok');
  assert.equal(ok.allowed, true);

  recordProviderSpend('bedrock', 3.5, now);
  const warn = checkProviderBudget('bedrock', now);
  assert.equal(warn.level, 'warning');
  assert.equal(warn.allowed, true);

  recordProviderSpend('bedrock', 2, now);
  const exceeded = checkProviderBudget('bedrock', now);
  assert.equal(exceeded.level, 'exceeded');
  assert.equal(exceeded.allowed, false);

  const all = listProviderBudgetStatuses(undefined, now);
  assert.ok(all.some((b) => b.provider === 'bedrock'));
});

test('Phase 1 Trust timeline builds owner-readable what/why/cost/rollback items from audit log', () => {
  const items = buildTrustTimelineFromAudit([
    {
      id: 'a-1',
      timestamp: '2026-12-13T12:00:00Z',
      type: 'security',
      sourceAgentId: 'sentinel',
      sourceAgentName: 'Sentinel',
      message: 'Biztonsági beállítás frissítve',
      verifiedExecution: true,
      metadata: { reason: 'Tulajdonosi jóváhagyás', costUsd: 0.02 },
    },
  ]);
  assert.equal(items.length, 1);
  assert.equal(items[0].why, 'Tulajdonosi jóváhagyás');
  assert.equal(items[0].costUsd, 0.02);
  assert.equal(items[0].reversible, true);
  assert.equal(items[0].rollbackHint, 'novaswarm restore-security');
});
