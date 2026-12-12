import express from 'express';
import {
  acknowledgeRiskPostActionAlert,
  advanceOrResumeTaskCheckpoint,
  analyzeAndSuggestHabitRules,
  analyzeCostEfficiencyAutopilot,
  applyCostEfficiencyAdvice,
  applySelfHealingProposal,
  approveActionPlanPreview,
  createActionPlanPreview,
  createTaskCheckpoint,
  evaluateResourceAwareSchedule,
  evaluateRiskBasedOperation,
  generateDailyLessonsLearnedDigest,
  resolveHabitRuleSuggestion,
  runAndSummarizeWeeklyTrend,
  runAutonomyExperimentAB,
  scanSelfHealingRuleProposals,
} from '../agents/advancedAutonomyLearningSuite';
import {
  bindToneProfileToAgent,
  createAgentHandoffProtocol,
  createCustomRoleTemplate,
  createToneProfile,
  exportAgentSanitizedBundle,
  getAgentPerformanceCards,
  importAgentSanitizedBundle,
  importCommunityAgentTemplate,
  instantiateAgentFromRoleTemplate,
  listRoleTemplates,
  listTeamTemplates,
  listToneProfiles,
  resolveAgentHandoffProtocol,
  runAgentDebateSession,
  runAgentSandboxTest,
  spawnTeamFromTemplate,
  updateAgentResponsibilityMatrix,
} from '../agents/agentRolesCollabSuite';
import type { AgentResponsibilityPermissions, ProviderId } from '../../shared/types';
import {
  applyPrivacyRetentionRules,
  buildOutboundDataAudit,
  buildPersonalDataInventory,
  createVaultEncryptedFolder,
  decryptPasswordProtectedPrivacyBundle,
  detectAndMaskInboundPii,
  exportPasswordProtectedPrivacyBundle,
  getPrivacyImpactSummaryNotes,
  guardSensitiveTaskCloudDispatch,
  listPrivacyAccessLogs,
  listPrivacyRetentionRules,
  runRightToBeForgottenWizard,
  unlockVaultEncryptedFolder,
  upsertPrivacyRetentionRule,
} from '../security/privacyComplianceSuite';
import { getState } from '../state/store';

export function createBatch09Router(
  broadcastEvent: (event: string, data?: unknown) => void
): express.Router {
  const router = express.Router();

  const handleErr = (res: express.Response, err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    const status =
      msg.includes('Biztonsági hiba') ||
      msg.includes('SSRF') ||
      msg.includes('Blokkolva') ||
      msg.includes('megbízható')
        ? 403
        : 400;
    res.status(status).json({ ok: false, error: msg });
  };

  // ============================================================================
  // Overview Snapshot
  // ============================================================================
  router.get('/overview', (_req, res) => {
    const st = getState();
    res.json({
      ok: true,
      agentRoleTemplates: listRoleTemplates(),
      agentTeamTemplates: listTeamTemplates(),
      agentDebateSessions: st.agentDebateSessions || [],
      agentToneProfiles: listToneProfiles(),
      agentPerformanceCards: getAgentPerformanceCards(),
      agentHandoffProtocols: st.agentHandoffProtocols || [],
      agentSandboxTestRuns: st.agentSandboxTestRuns || [],
      communityAgentTemplateSources: st.communityAgentTemplateSources || [],
      dataInventory: buildPersonalDataInventory(),
      privacyRetentionRules: listPrivacyRetentionRules(),
      privacyAccessLogs: listPrivacyAccessLogs(),
      privacyForgetRuns: st.privacyForgetRuns || [],
      outboundDataAudit: buildOutboundDataAudit(),
      vaultEncryptedFolders: st.vaultEncryptedFolders || [],
      encryptedExportRecords: st.encryptedExportRecords || [],
      privacyImpactNotes: getPrivacyImpactSummaryNotes(),
      habitRuleSuggestions: st.habitRuleSuggestions || [],
      selfHealingProposals: st.selfHealingProposals || [],
      autonomyExperiments: st.autonomyExperiments || [],
      actionPlanPreviews: st.actionPlanPreviews || [],
      riskPostActionAlerts: st.riskPostActionAlerts || [],
      dailyLessonsLearned: st.dailyLessonsLearned || [],
      taskCheckpoints: st.taskCheckpoints || [],
      resourceScheduleDecisions: st.resourceScheduleDecisions || [],
      costEfficiencyAdvices: st.costEfficiencyAdvices || [],
      weeklyEvaluations: (st.weeklyEvaluations || []).slice(0, 8),
    });
  });

  // ============================================================================
  // X) Ágens-szerepkörök és együttműködés (F231–F240)
  // ============================================================================
  router.post('/agents/role-templates', (req, res) => {
    try {
      const body = req.body as {
        key?: string;
        name?: string;
        roleTitle?: string;
        description?: string;
        defaultSystemPrompt?: string;
        recommendedProvider?: ProviderId;
        toneProfileId?: string;
        permissions?: Partial<AgentResponsibilityPermissions>;
      };
      const template = createCustomRoleTemplate({
        key: body.key,
        name: body.name || '',
        roleTitle: body.roleTitle || '',
        description: body.description,
        defaultSystemPrompt: body.defaultSystemPrompt || '',
        recommendedProvider: body.recommendedProvider,
        toneProfileId: body.toneProfileId,
        permissions: body.permissions,
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, template });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/agents/instantiate-role', (req, res) => {
    try {
      const body = req.body as {
        templateIdOrKey?: string;
        customName?: string;
        parentAgentId?: string | null;
      };
      const agent = instantiateAgentFromRoleTemplate({
        templateIdOrKey: body.templateIdOrKey || '',
        customName: body.customName,
        parentAgentId: body.parentAgentId,
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, agent });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/agents/spawn-team', (req, res) => {
    try {
      const { templateId } = req.body as { templateId?: string };
      const out = spawnTeamFromTemplate(templateId || '');
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/agents/debate', async (req, res) => {
    try {
      const body = req.body as {
        topic?: string;
        proAgentId?: string;
        contraAgentId?: string;
        judgeAgentId?: string;
        useAi?: boolean;
      };
      const session = await runAgentDebateSession({
        topic: body.topic || '',
        proAgentId: body.proAgentId,
        contraAgentId: body.contraAgentId,
        judgeAgentId: body.judgeAgentId,
        useAi: body.useAi,
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, session });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/agents/tone-profiles', (req, res) => {
    try {
      const body = req.body as {
        name?: string;
        formality?: 'casual' | 'balanced' | 'formal';
        conciseness?: 'brief' | 'standard' | 'detailed';
        styleGuidance?: string;
      };
      const profile = createToneProfile({
        name: body.name || '',
        formality: body.formality || 'balanced',
        conciseness: body.conciseness || 'standard',
        styleGuidance: body.styleGuidance || '',
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, profile });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/agents/:id/bind-tone', (req, res) => {
    try {
      const { toneProfileId } = req.body as { toneProfileId?: string };
      const agent = bindToneProfileToAgent(req.params.id, toneProfileId || '');
      broadcastEvent('state:updated');
      res.json({ ok: true, agent });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/agents/performance', (_req, res) => {
    res.json({ ok: true, cards: getAgentPerformanceCards() });
  });

  router.patch('/agents/:id/matrix', (req, res) => {
    try {
      const agent = updateAgentResponsibilityMatrix(
        req.params.id,
        (req.body || {}) as Partial<AgentResponsibilityPermissions>
      );
      broadcastEvent('state:updated');
      res.json({ ok: true, agent });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/agents/handoffs', (req, res) => {
    try {
      const body = req.body as {
        fromAgentId?: string;
        toAgentId?: string;
        taskTitle?: string;
        objective?: string;
        inputsSummary?: string;
        expectedOutputs?: string[];
        constraints?: string[];
      };
      const handoff = createAgentHandoffProtocol({
        fromAgentId: body.fromAgentId || '',
        toAgentId: body.toAgentId || '',
        taskTitle: body.taskTitle || '',
        objective: body.objective || '',
        inputsSummary: body.inputsSummary || '',
        expectedOutputs: body.expectedOutputs,
        constraints: body.constraints,
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, handoff });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/agents/handoffs/:id/resolve', (req, res) => {
    try {
      const { status } = req.body as { status?: 'acknowledged' | 'completed' };
      const handoff = resolveAgentHandoffProtocol(
        req.params.id,
        status === 'completed' ? 'completed' : 'acknowledged'
      );
      broadcastEvent('state:updated');
      res.json({ ok: true, handoff });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/agents/:id/sandbox-test', (req, res) => {
    try {
      const { scenarioPrompt } = req.body as { scenarioPrompt?: string };
      const run = runAgentSandboxTest({
        agentId: req.params.id,
        scenarioPrompt: scenarioPrompt || '',
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, run });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/agents/:id/export', (req, res) => {
    try {
      const bundle = exportAgentSanitizedBundle(req.params.id);
      res.json({ ok: true, bundle });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/agents/import', (req, res) => {
    try {
      const body = req.body as { bundle?: string | Record<string, unknown> };
      const agent = importAgentSanitizedBundle(
        body.bundle ?? (req.body as Record<string, unknown>)
      );
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, agent });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/agents/community-import', async (req, res) => {
    try {
      const { sourceUrl } = req.body as { sourceUrl?: string };
      const out = await importCommunityAgentTemplate(sourceUrl || '');
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // ============================================================================
  // Y) Adatvédelem és megfelelés (F241–F250)
  // ============================================================================
  router.get('/privacy/inventory', (_req, res) => {
    res.json({ ok: true, ...buildPersonalDataInventory() });
  });

  router.post('/privacy/forget', (req, res) => {
    try {
      const body = req.body as { subjectQuery?: string; dryRun?: boolean };
      const run = runRightToBeForgottenWizard({
        subjectQuery: body.subjectQuery || '',
        dryRun: body.dryRun !== false,
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, run });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/privacy/scan-pii', (req, res) => {
    try {
      const { text } = req.body as { text?: string };
      const result = detectAndMaskInboundPii(text || '');
      broadcastEvent('state:updated');
      res.json({ ok: true, result });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/privacy/retention/:id', (req, res) => {
    try {
      const body = req.body as { maxAgeDays?: number; enabled?: boolean };
      const rule = upsertPrivacyRetentionRule({
        id: req.params.id,
        maxAgeDays: body.maxAgeDays,
        enabled: body.enabled,
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, rule });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/privacy/retention/apply', (req, res) => {
    try {
      const { dryRun } = (req.body || {}) as { dryRun?: boolean };
      const out = applyPrivacyRetentionRules({ dryRun: dryRun !== false });
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/privacy/access-logs', (_req, res) => {
    res.json({ ok: true, logs: listPrivacyAccessLogs() });
  });

  router.get('/privacy/outbound-audit', (_req, res) => {
    res.json({ ok: true, items: buildOutboundDataAudit() });
  });

  router.post('/privacy/local-gate-check', (req, res) => {
    try {
      const { text, providerId } = req.body as { text?: string; providerId?: ProviderId };
      const check = guardSensitiveTaskCloudDispatch(text || '', providerId || 'gemini');
      broadcastEvent('state:updated');
      res.json({ ok: true, ...check });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/privacy/vault-folders', (req, res) => {
    try {
      const body = req.body as {
        name?: string;
        description?: string;
        contentText?: string;
        password?: string;
      };
      const folder = createVaultEncryptedFolder({
        name: body.name || '',
        description: body.description,
        contentText: body.contentText || '',
        password: body.password || '',
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, folder });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/privacy/vault-folders/:id/unlock', (req, res) => {
    try {
      const { password } = req.body as { password?: string };
      const out = unlockVaultEncryptedFolder(req.params.id, password || '');
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/privacy/encrypted-export', (req, res) => {
    try {
      const body = req.body as {
        label?: string;
        password?: string;
        scopes?: Array<'memories' | 'factVault' | 'archivedDocuments' | 'vaultFolders'>;
      };
      const out = exportPasswordProtectedPrivacyBundle({
        label: body.label,
        password: body.password || '',
        scopes: body.scopes,
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/privacy/encrypted-export/decrypt', (req, res) => {
    try {
      const { bundleJson, password } = req.body as { bundleJson?: string; password?: string };
      const decrypted = decryptPasswordProtectedPrivacyBundle(bundleJson || '', password || '');
      res.json({ ok: true, decrypted });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // ============================================================================
  // Z) Haladó autonómia és tanulás (F251–F260)
  // ============================================================================
  router.post('/autonomy/habit-suggestions/analyze', (_req, res) => {
    try {
      const suggestions = analyzeAndSuggestHabitRules();
      broadcastEvent('state:updated');
      res.json({ ok: true, suggestions });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/habit-suggestions/:id/resolve', (req, res) => {
    try {
      const { decision } = req.body as { decision?: 'accepted' | 'dismissed' };
      const out = resolveHabitRuleSuggestion(
        req.params.id,
        decision === 'dismissed' ? 'dismissed' : 'accepted'
      );
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/self-heal/scan', (_req, res) => {
    try {
      const proposals = scanSelfHealingRuleProposals();
      broadcastEvent('state:updated');
      res.json({ ok: true, proposals });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/self-heal/:id/resolve', (req, res) => {
    try {
      const { decision } = req.body as { decision?: 'applied' | 'dismissed' };
      const proposal = applySelfHealingProposal(
        req.params.id,
        decision === 'dismissed' ? 'dismissed' : 'applied'
      );
      broadcastEvent('state:updated');
      res.json({ ok: true, proposal });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/experiments', async (req, res) => {
    try {
      const body = req.body as {
        name?: string;
        taskPrompt?: string;
        variantALabel?: string;
        variantAModelOrPrompt?: string;
        variantBLabel?: string;
        variantBModelOrPrompt?: string;
        useAi?: boolean;
      };
      const experiment = await runAutonomyExperimentAB({
        name: body.name || 'A/B Kísérlet',
        taskPrompt: body.taskPrompt || '',
        variantALabel: body.variantALabel,
        variantAModelOrPrompt: body.variantAModelOrPrompt || '',
        variantBLabel: body.variantBLabel,
        variantBModelOrPrompt: body.variantBModelOrPrompt || '',
        useAi: body.useAi,
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, experiment });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/action-plans', (req, res) => {
    try {
      const body = req.body as { operationTitle?: string; scope?: string; stepsText?: string[] };
      const plan = createActionPlanPreview({
        operationTitle: body.operationTitle || '',
        scope: body.scope,
        stepsText: body.stepsText,
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, plan });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/action-plans/:id/approve', (req, res) => {
    try {
      const plan = approveActionPlanPreview(req.params.id);
      broadcastEvent('state:updated');
      res.json({ ok: true, plan });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/risk-evaluate', (req, res) => {
    try {
      const body = req.body as {
        actionSummary?: string;
        riskLevel?: 'medium' | 'high' | 'critical';
      };
      const alert = evaluateRiskBasedOperation({
        actionSummary: body.actionSummary || '',
        riskLevel: body.riskLevel || 'high',
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, alert });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/risk-alerts/:id/ack', (req, res) => {
    try {
      const alert = acknowledgeRiskPostActionAlert(req.params.id);
      broadcastEvent('state:updated');
      res.json({ ok: true, alert });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/daily-lessons', (_req, res) => {
    try {
      const digest = generateDailyLessonsLearnedDigest();
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, digest });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/checkpoints', (req, res) => {
    try {
      const body = req.body as { taskName?: string; steps?: string[]; statePayloadJson?: string };
      const checkpoint = createTaskCheckpoint({
        taskName: body.taskName || '',
        steps: body.steps || [],
        statePayloadJson: body.statePayloadJson,
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, checkpoint });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/checkpoints/:id/resume', (req, res) => {
    try {
      const { statePayloadJson } = (req.body || {}) as { statePayloadJson?: string };
      const checkpoint = advanceOrResumeTaskCheckpoint(req.params.id, statePayloadJson);
      broadcastEvent('state:updated');
      res.json({ ok: true, checkpoint });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/resource-schedule', (req, res) => {
    try {
      const body = req.body as {
        jobName?: string;
        estimatedRamMb?: number;
        cpuLoadOverridePct?: number;
        freeRamOverrideMb?: number;
        temperatureOverrideC?: number | null;
      };
      const decision = evaluateResourceAwareSchedule({
        jobName: body.jobName || '',
        estimatedRamMb: body.estimatedRamMb ?? 256,
        cpuLoadOverridePct: body.cpuLoadOverridePct,
        freeRamOverrideMb: body.freeRamOverrideMb,
        temperatureOverrideC: body.temperatureOverrideC,
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, decision });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/cost-efficiency/analyze', (_req, res) => {
    try {
      const advices = analyzeCostEfficiencyAutopilot();
      broadcastEvent('state:updated');
      res.json({ ok: true, advices });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/cost-efficiency/:id/resolve', (req, res) => {
    try {
      const { decision } = req.body as { decision?: 'applied' | 'dismissed' };
      const advice = applyCostEfficiencyAdvice(
        req.params.id,
        decision === 'dismissed' ? 'dismissed' : 'applied'
      );
      broadcastEvent('state:updated');
      res.json({ ok: true, advice });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/autonomy/weekly-trend', async (req, res) => {
    try {
      const { force } = (req.body || {}) as { force?: boolean };
      const out = await runAndSummarizeWeeklyTrend(force !== false);
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  return router;
}
