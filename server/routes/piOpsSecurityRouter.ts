import express from 'express';
import type {
  NutUpsConfig,
  PiPerformanceProfileMode,
  ScheduledRebootConfig,
} from '../../shared/types';
import {
  buildAnonymizedDiagnosticBundle,
  evaluateAndApplyPerformanceProfile,
  get30DayHealthHistory,
  inspectStorageWear,
  manageBootSelfTestAndReboot,
  pollNutUpsStatusAndHandlePowerLoss,
  predictThermalAndUndervoltage,
  recordHealthHistorySnapshot,
  runSecurityUpdatesInMaintenanceWindow,
  scanAndCleanDiskSpace,
  selfHealServicesInDependencyOrder,
} from '../infra/piOpsSuite';
import {
  answerQuestionOverDocuments,
  buildRichKnowledgeGraph,
  deleteGlossaryTerm,
  deletePersonalFact,
  deleteSavedWebPage,
  detectDuplicatesAndContradictions,
  evaluateExpiringMemories,
  exportKnowledgeBundle,
  generatePeriodicNoteSummary,
  importKnowledgeBundle,
  listGlossaryTerms,
  listPersonalFacts,
  loadAndIndexDocument,
  resolveMemoryConflict,
  saveWebPageAsReadableText,
  upsertGlossaryTerm,
  upsertPersonalFact,
  verifyOrRefreshMemoryItem,
} from '../memory/knowledgeSuite';
import { recordAnonymizedError } from '../platform/reliabilityAndDiagnostics';
import { listRagDocuments } from '../rag/documents';
import {
  classifyAgentActionsByRisk,
  computeDetailedSecurityScore,
  evaluateSecretRotationReminders,
  getLoginHistoryAndDevices,
  getMaskedAuditTail,
  maskSecretsInLogsAndText,
  runAttackSimulationSuite,
  runTempBackupRestoreVerification,
  scanLocalPackagesForVulnerabilities,
  searchExportAndVerifyAuditLogs,
  setKnownDeviceTrust,
  updateOutboundToolAllowlist,
} from '../security/defensiveSuite';
import { getState } from '../state/store';

export function createBatch02Router(broadcastEvent: (type: string, payload?: unknown) => void) {
  const router = express.Router();

  const handleErr = (res: express.Response, err: unknown, tag = 'batch02') => {
    const msg = err instanceof Error ? err.message : String(err);
    recordAnonymizedError(msg, 'batch02_api', tag);
    res.status(400).json({ error: msg });
  };

  // ========================================================================
  // Security Defense Routes (F081–F090)
  // ========================================================================

  router.get('/security/overview', (req, res) => {
    try {
      const s = getState();
      const minRisk = req.query.minRisk === 'high' ? 'high' : 'all';
      res.json({
        loginInfo: getLoginHistoryAndDevices(),
        secretRotation: evaluateSecretRotationReminders().items,
        latestAttackSim: (s.attackSimulations || [])[0] || null,
        attackSimHistory: (s.attackSimulations || []).slice(0, 8),
        securityScore: computeDetailedSecurityScore(),
        actionRisks: classifyAgentActionsByRisk({ minRisk }).items,
        outboundAllowlist: {
          enabled: Boolean(s.settings.outboundToolAllowlistEnabled),
          domains: s.settings.outboundToolAllowlist || [],
        },
        maskedAuditTail: getMaskedAuditTail(40),
        packageVulnerabilities: scanLocalPackagesForVulnerabilities(),
        lastBackupRestoreTest: s.lastBackupRestoreTest || null,
      });
    } catch (err) {
      handleErr(res, err, 'security_overview');
    }
  });

  router.post('/security/device-trust', (req, res) => {
    try {
      const { fingerprint, trusted } = req.body as { fingerprint?: string; trusted?: boolean };
      if (!fingerprint) return res.status(400).json({ error: 'Hiányzó eszköz-ujjlenyomat.' });
      const updated = setKnownDeviceTrust(fingerprint, Boolean(trusted));
      if (!updated) return res.status(404).json({ error: 'Eszköz nem található.' });
      broadcastEvent('state:updated');
      res.json({ ok: true, device: updated });
    } catch (err) {
      handleErr(res, err, 'device_trust');
    }
  });

  router.post('/security/attack-sim', (req, res) => {
    try {
      const trigger = req.body?.trigger === 'scheduled' ? 'scheduled' : 'manual';
      const run = runAttackSimulationSuite({ trigger });
      broadcastEvent('state:updated');
      res.json({ ok: true, run });
    } catch (err) {
      handleErr(res, err, 'attack_sim');
    }
  });

  router.get('/security/actions-risk', (req, res) => {
    try {
      const minRisk = req.query.minRisk === 'high' ? 'high' : 'all';
      res.json(classifyAgentActionsByRisk({ minRisk }));
    } catch (err) {
      handleErr(res, err, 'actions_risk');
    }
  });

  router.post('/security/mask-preview', (req, res) => {
    try {
      const text = String(req.body?.text ?? '');
      res.json(maskSecretsInLogsAndText(text));
    } catch (err) {
      handleErr(res, err, 'mask_preview');
    }
  });

  router.post('/security/outbound-allowlist', (req, res) => {
    try {
      const enabled = Boolean(req.body?.enabled);
      const domains = Array.isArray(req.body?.domains)
        ? req.body.domains.map(String)
        : String(req.body?.domainsText || '')
            .split(/[\n,]+/)
            .map((x) => x.trim())
            .filter(Boolean);
      const out = updateOutboundToolAllowlist(enabled, domains);
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err, 'outbound_allowlist');
    }
  });

  router.get('/security/audit/export', (req, res) => {
    try {
      const format = req.query.format === 'csv' ? 'csv' : 'json';
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const type = typeof req.query.type === 'string' ? req.query.type : '';
      const from = typeof req.query.from === 'string' ? req.query.from : '';
      const to = typeof req.query.to === 'string' ? req.query.to : '';
      const limit = req.query.limit ? Number(req.query.limit) : 250;
      res.json(searchExportAndVerifyAuditLogs({ q, type, from, to, limit, format }));
    } catch (err) {
      handleErr(res, err, 'audit_export');
    }
  });

  router.get('/security/packages/scan', (_req, res) => {
    try {
      res.json(scanLocalPackagesForVulnerabilities());
    } catch (err) {
      handleErr(res, err, 'packages_scan');
    }
  });

  router.post('/security/backup-restore-test', (req, res) => {
    try {
      const password = typeof req.body?.password === 'string' ? req.body.password : undefined;
      const result = runTempBackupRestoreVerification({ password });
      broadcastEvent('state:updated');
      res.json({ ok: result.ok, result });
    } catch (err) {
      handleErr(res, err, 'backup_restore_test');
    }
  });

  // ========================================================================
  // Pi Operations Routes (F071–F080)
  // ========================================================================

  router.get('/pi/overview', (_req, res) => {
    try {
      const s = getState();
      const boot = manageBootSelfTestAndReboot({ runSelfTestNow: false });
      res.json({
        storageWear: inspectStorageWear(),
        thermalVoltage: predictThermalAndUndervoltage(),
        maintenanceWindow: s.settings.maintenanceWindow || '03:00-04:00',
        autoSecurityUpdatesEnabled: Boolean(s.settings.autoSecurityUpdatesEnabled),
        diskCleanPreview: scanAndCleanDiskSpace({ applyCleanup: false }),
        bootReboot: {
          selfTest: boot.selfTestReport,
          rebootConfig: boot.scheduledRebootConfig,
        },
        nutUps: pollNutUpsStatusAndHandlePowerLoss(),
        performanceProfile: evaluateAndApplyPerformanceProfile({ apply: false }),
        healthHistory: get30DayHealthHistory(),
      });
    } catch (err) {
      handleErr(res, err, 'pi_overview');
    }
  });

  router.post('/pi/thermal/predict', (_req, res) => {
    try {
      res.json(predictThermalAndUndervoltage());
    } catch (err) {
      handleErr(res, err, 'pi_thermal');
    }
  });

  router.post('/pi/security-updates', (req, res) => {
    try {
      const dryRun = req.body?.dryRun !== false;
      const out = runSecurityUpdatesInMaintenanceWindow({ dryRun });
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'pi_security_updates');
    }
  });

  router.post('/pi/services/self-heal', (req, res) => {
    try {
      const simulateFailureIds = Array.isArray(req.body?.simulateFailureIds)
        ? req.body.simulateFailureIds.map(String)
        : undefined;
      const out = selfHealServicesInDependencyOrder({ simulateFailureIds });
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'pi_self_heal');
    }
  });

  router.post('/pi/disk-clean', (req, res) => {
    try {
      const applyCleanup = Boolean(req.body?.applyCleanup);
      const selectedIds = Array.isArray(req.body?.selectedIds)
        ? req.body.selectedIds.map(String)
        : undefined;
      const out = scanAndCleanDiskSpace({ applyCleanup, selectedIds });
      if (applyCleanup) broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'pi_disk_clean');
    }
  });

  router.post('/pi/boot-reboot', (req, res) => {
    try {
      const body = (req.body || {}) as {
        runSelfTestNow?: boolean;
        schedulePatch?: Partial<ScheduledRebootConfig>;
        triggerRebootNow?: boolean;
      };
      const out = manageBootSelfTestAndReboot(body);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'pi_boot_reboot');
    }
  });

  router.post('/pi/nut-ups', (req, res) => {
    try {
      const configPatch = req.body?.configPatch as Partial<NutUpsConfig> | undefined;
      const out = pollNutUpsStatusAndHandlePowerLoss({ configPatch });
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'pi_nut_ups');
    }
  });

  router.post('/pi/performance-profile', (req, res) => {
    try {
      const body = (req.body || {}) as {
        mode?: PiPerformanceProfileMode;
        zramTargetMb?: number;
        apply?: boolean;
      };
      const out = evaluateAndApplyPerformanceProfile(body);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'pi_perf_profile');
    }
  });

  router.post('/pi/health-history/sample', (_req, res) => {
    try {
      const point = recordHealthHistorySnapshot();
      broadcastEvent('state:updated');
      res.json({ ok: true, point, history: get30DayHealthHistory() });
    } catch (err) {
      handleErr(res, err, 'pi_health_sample');
    }
  });

  router.get('/pi/diagnostic-bundle', async (_req, res) => {
    try {
      res.json(await buildAnonymizedDiagnosticBundle());
    } catch (err) {
      handleErr(res, err, 'pi_diag_bundle');
    }
  });

  // ========================================================================
  // Memory & Knowledge Routes (F011–F020)
  // ========================================================================

  router.get('/knowledge/overview', (_req, res) => {
    try {
      const s = getState();
      res.json({
        ragDocuments: listRagDocuments(),
        savedWebPages: s.savedWebPages || [],
        personalFacts: listPersonalFacts(),
        expirationReport: evaluateExpiringMemories(),
        summaries: s.dailyWeeklyNoteSummaries || [],
        glossaryTerms: listGlossaryTerms(),
        knowledgeGraph: buildRichKnowledgeGraph(),
        conflicts: detectDuplicatesAndContradictions(),
      });
    } catch (err) {
      handleErr(res, err, 'knowledge_overview');
    }
  });

  router.post('/knowledge/documents/upload', async (req, res) => {
    try {
      const { filename, mimeType, dataBase64, tags } = req.body as {
        filename?: string;
        mimeType?: string;
        dataBase64?: string;
        tags?: string[];
      };
      if (!filename || !dataBase64) {
        return res.status(400).json({ error: 'A fájlnév és a tartalom (base64) kötelező.' });
      }
      const out = await loadAndIndexDocument({ filename, mimeType, dataBase64, tags });
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err, 'knowledge_doc_upload');
    }
  });

  router.post('/knowledge/web-save', async (req, res) => {
    try {
      const url = String(req.body?.url || '').trim();
      if (!url) return res.status(400).json({ error: 'Webcím megadása kötelező.' });
      const record = await saveWebPageAsReadableText({ url });
      broadcastEvent('state:updated');
      res.json({ ok: true, record });
    } catch (err) {
      handleErr(res, err, 'knowledge_web_save');
    }
  });

  router.delete('/knowledge/web-save/:id', (req, res) => {
    const ok = deleteSavedWebPage(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Mentett weboldal nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/knowledge/facts', (req, res) => {
    try {
      const fact = upsertPersonalFact(req.body || {});
      broadcastEvent('state:updated');
      res.json({ ok: true, fact });
    } catch (err) {
      handleErr(res, err, 'knowledge_fact_upsert');
    }
  });

  router.delete('/knowledge/facts/:id', (req, res) => {
    const ok = deletePersonalFact(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Személyes tény nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/knowledge/expiration/evaluate', (req, res) => {
    try {
      const staleAfterDays = req.body?.staleAfterDays ? Number(req.body.staleAfterDays) : undefined;
      const report = evaluateExpiringMemories({ staleAfterDays });
      broadcastEvent('state:updated');
      res.json(report);
    } catch (err) {
      handleErr(res, err, 'knowledge_expiration_eval');
    }
  });

  router.post('/knowledge/expiration/verify', (req, res) => {
    try {
      const { kind, id, extendDays } = req.body as {
        kind?: 'fact' | 'memory';
        id?: string;
        extendDays?: number;
      };
      if (!kind || !id) return res.status(400).json({ error: 'Hiányzó kind vagy id.' });
      const out = verifyOrRefreshMemoryItem({ kind, id, extendDays });
      if (!out.ok) return res.status(404).json({ error: out.message });
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'knowledge_expiration_verify');
    }
  });

  router.post('/knowledge/qa', async (req, res) => {
    try {
      const question = String(req.body?.question || '');
      const useLlm = Boolean(req.body?.useLlm);
      const out = await answerQuestionOverDocuments({ question, useLlm });
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'knowledge_qa');
    }
  });

  router.post('/knowledge/summaries/generate', async (req, res) => {
    try {
      const period = req.body?.period === 'weekly' ? 'weekly' : 'daily';
      const useLlm = Boolean(req.body?.useLlm);
      const summary = await generatePeriodicNoteSummary({ period, useLlm });
      broadcastEvent('state:updated');
      res.json({ ok: true, summary });
    } catch (err) {
      handleErr(res, err, 'knowledge_summary');
    }
  });

  router.post('/knowledge/glossary', (req, res) => {
    try {
      const item = upsertGlossaryTerm(req.body || {});
      broadcastEvent('state:updated');
      res.json({ ok: true, item });
    } catch (err) {
      handleErr(res, err, 'knowledge_glossary_upsert');
    }
  });

  router.delete('/knowledge/glossary/:id', (req, res) => {
    const ok = deleteGlossaryTerm(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Fogalom nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.get('/knowledge/graph', (_req, res) => {
    try {
      res.json(buildRichKnowledgeGraph());
    } catch (err) {
      handleErr(res, err, 'knowledge_graph');
    }
  });

  router.get('/knowledge/conflicts', (_req, res) => {
    try {
      res.json({ conflicts: detectDuplicatesAndContradictions() });
    } catch (err) {
      handleErr(res, err, 'knowledge_conflicts');
    }
  });

  router.post('/knowledge/conflicts/resolve', (req, res) => {
    try {
      const { action, keepId, dropId } = req.body as {
        action?: 'merge' | 'supersede' | 'keep_both';
        keepId?: string;
        dropId?: string;
      };
      if (!action || !keepId || !dropId) {
        return res.status(400).json({ error: 'Hiányzó paraméterek (action, keepId, dropId).' });
      }
      const out = resolveMemoryConflict({ action, keepId, dropId });
      if (!out.ok) return res.status(404).json({ error: out.message });
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'knowledge_conflict_resolve');
    }
  });

  router.post('/knowledge/export', (req, res) => {
    try {
      const format = req.body?.format === 'markdown' ? 'markdown' : 'json';
      const encryptionPassword =
        typeof req.body?.encryptionPassword === 'string' ? req.body.encryptionPassword : undefined;
      res.json(exportKnowledgeBundle({ format, encryptionPassword }));
    } catch (err) {
      handleErr(res, err, 'knowledge_export');
    }
  });

  router.post('/knowledge/import', async (req, res) => {
    try {
      const payload = String(req.body?.payload || '');
      const decryptionPassword =
        typeof req.body?.decryptionPassword === 'string' ? req.body.decryptionPassword : undefined;
      const out = await importKnowledgeBundle({ payload, decryptionPassword });
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err, 'knowledge_import');
    }
  });

  return router;
}
