import express from 'express';
import {
  buildDownloadableReportBundle,
  createExpiringShareLink,
  downloadUrlToWorkspace,
  evaluateFolderWatchEvent,
  processUploadedImage,
  pushClipboardSyncItem,
  resolveExpiringShareLink,
  revokeExpiringShareLink,
  scanDuplicateWorkspaceFiles,
  searchWorkspaceFiles,
  syncSyncthingFolders,
  upsertFolderWatchRule,
} from '../fileshare/fileShareSuite';
import {
  analyzeChangeImpact,
  generateMockProviderResponse,
  getFeatureTestRegistry,
  getMockProviderPackStatus,
  runChaosTestSuite,
  runInstallerTestMatrix,
  runPiLoadBenchmark,
  runSecurityCiSuite,
  runUiRegressionSnapshotCheck,
  runUpgradeSimulationTest,
  setMockProviderPackEnabled,
  verifyDocumentationCommands,
} from '../qa/testingQualitySuite';
import { getState, updateState } from '../state/store';
import {
  buildSpokenDailySummary,
  detectWakeWordTrigger,
  dispatchTelegramVoiceReply,
  emitVoiceActionFeedback,
  executeSmartHomeVoiceCommand,
  getBrowserConversationMicGuide,
  getVoiceSpeechProfile,
  isVoiceNightQuietActive,
  runBrowserVoiceConversationTurn,
  speakHungarianLocal,
  transcribeOfflineVoice,
  updateVoiceSpeechProfile,
} from '../voice/voiceSpeechSuite';

export function createBatch10Router(
  broadcastEvent: (event: string, data?: unknown) => void
): express.Router {
  const router = express.Router();

  const handleErr = (res: express.Response, err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    const status =
      msg.includes('Biztonsági hiba') ||
      msg.includes('SSRF') ||
      msg.includes('Blokkolva') ||
      msg.includes('tiltva')
        ? 403
        : 400;
    res.status(status).json({ ok: false, error: msg });
  };

  // ============================================================================
  // Overview Snapshot
  // ============================================================================
  router.get('/overview', (req, res) => {
    const st = getState();
    const requestOrigin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const registry = getFeatureTestRegistry();
    res.json({
      ok: true,
      voice: {
        profile: getVoiceSpeechProfile(),
        quietHoursActiveNow: isVoiceNightQuietActive(),
        micGuide: getBrowserConversationMicGuide(requestOrigin),
        commands: st.voiceCommandRecords || [],
        dailySummaries: st.voiceDailySummaries || [],
        conversationTurns: st.voiceConversationTurns || [],
        feedbackEvents: st.voiceFeedbackEvents || [],
      },
      fileshare: {
        clipboardHistory: (st.clipboardHistory || []).slice(0, 30),
        expiringShareLinks: st.expiringShareLinks || [],
        syncthingFolders: st.syncthingFolders || [],
        downloadJobs: st.downloadJobs || [],
        folderWatchRules: st.folderWatchRules || [],
        imageProcessResults: st.imageProcessResults || [],
        reportBundles: st.reportBundles || [],
      },
      qa: {
        registryTotal: registry.totalCount,
        registryReady: registry.readyCount,
        registryCoveragePct: registry.coveragePct,
        registryCategories: registry.categories,
        mockPack: getMockProviderPackStatus(),
        chaosTestRuns: st.chaosTestRuns || [],
        piBenchmarkRuns: st.piBenchmarkRuns || [],
        uiSnapshotChecks: st.uiSnapshotChecks || [],
        securityCiReports: st.securityCiReports || [],
        upgradeSimRuns: st.upgradeSimRuns || [],
        installerMatrixRuns: st.installerMatrixRuns || [],
        docVerifyRuns: st.docVerifyRuns || [],
        changeImpactRuns: st.changeImpactRuns || [],
      },
    });
  });

  // ============================================================================
  // AA) Hang és beszéd (F261–F270)
  // ============================================================================
  router.post('/voice/profile', (req, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.smartHomeWriteEnabled === 'boolean' && req.headers['x-novaswarm-tool']) {
        return res.status(403).json({
          ok: false,
          error: 'Biztonsági hiba: ágens nem módosíthatja az okosotthon hangvezérlési írásjogát.',
        });
      }
      if (typeof body.smartHomeWriteEnabled === 'boolean') {
        const allowWrite = body.smartHomeWriteEnabled;
        updateState((s) => {
          s.settings.voiceSmartHomeWriteEnabled = allowWrite;
        });
      }
      const profile = updateVoiceSpeechProfile(body);
      broadcastEvent('state:updated');
      res.json({ ok: true, profile, quietHoursActiveNow: isVoiceNightQuietActive() });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/voice/wake-check', (req, res) => {
    try {
      const { transcript, phrase } = (req.body || {}) as { transcript?: string; phrase?: string };
      if (!transcript?.trim())
        return res.status(400).json({ ok: false, error: 'transcript kötelező.' });
      const result = detectWakeWordTrigger(transcript, phrase);
      res.json({ ok: true, ...result });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/voice/transcribe', async (req, res) => {
    try {
      const { dataBase64, mimeType, simulatedTranscript } = (req.body || {}) as {
        dataBase64?: string;
        mimeType?: string;
        simulatedTranscript?: string;
      };
      const out = await transcribeOfflineVoice({ dataBase64, mimeType, simulatedTranscript });
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/voice/speak', (req, res) => {
    try {
      const { text, emergency, overrideQuiet } = (req.body || {}) as {
        text?: string;
        emergency?: boolean;
        overrideQuiet?: boolean;
      };
      const result = speakHungarianLocal({ text: text || '', emergency, overrideQuiet });
      res.json({ ok: true, ...result });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/voice/smart-home-command', (req, res) => {
    try {
      const { transcript, dryRun } = (req.body || {}) as { transcript?: string; dryRun?: boolean };
      if (dryRun === false && req.headers['x-novaswarm-tool']) {
        return res.status(403).json({
          ok: false,
          error:
            'Biztonsági hiba: ágens csak dry-run módban indíthat hangparancs szimulációt ezen a végponton.',
        });
      }
      const record = executeSmartHomeVoiceCommand({ transcript: transcript || '', dryRun });
      broadcastEvent('state:updated');
      res.json({ ok: true, record });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/voice/daily-summary', (req, res) => {
    try {
      const { playHostSpeaker } = (req.body || {}) as { playHostSpeaker?: boolean };
      const summary = buildSpokenDailySummary({ playHostSpeaker: playHostSpeaker !== false });
      broadcastEvent('state:updated');
      res.json({ ok: true, summary });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/voice/conversation', async (req, res) => {
    try {
      const { transcript, source } = (req.body || {}) as {
        transcript?: string;
        source?: 'browser_mic' | 'text_fallback' | 'offline_whisper';
      };
      const turn = await runBrowserVoiceConversationTurn({ transcript: transcript || '', source });
      broadcastEvent('state:updated');
      res.json({ ok: true, turn });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/voice/telegram-reply', async (req, res) => {
    try {
      const { text, chatId, dryRun } = (req.body || {}) as {
        text?: string;
        chatId?: string;
        dryRun?: boolean;
      };
      const result = await dispatchTelegramVoiceReply({ text: text || '', chatId, dryRun });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/voice/feedback', (req, res) => {
    try {
      const { actionLabel, cueKind, spokenText } = (req.body || {}) as {
        actionLabel?: string;
        cueKind?: 'confirm' | 'warning' | 'complete' | 'emergency';
        spokenText?: string;
      };
      if (!actionLabel?.trim())
        return res.status(400).json({ ok: false, error: 'actionLabel kötelező.' });
      const event = emitVoiceActionFeedback({
        actionLabel,
        cueKind: cueKind || 'confirm',
        spokenText,
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, event });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // ============================================================================
  // AB) Fájl- és adatmegosztás (F271–F280)
  // ============================================================================
  router.post('/fileshare/link', (req, res) => {
    try {
      const baseUrl = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
      const body = (req.body || {}) as {
        kind?: 'workspace_file' | 'text_snippet' | 'report_bundle';
        label?: string;
        relativePath?: string;
        textContent?: string;
        ttlMinutes?: number;
        maxDownloads?: number;
        password?: string;
      };
      const link = createExpiringShareLink({
        kind: body.kind || 'text_snippet',
        label: body.label || '',
        relativePath: body.relativePath,
        textContent: body.textContent,
        ttlMinutes: body.ttlMinutes,
        maxDownloads: body.maxDownloads,
        password: body.password,
        baseUrl,
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, link });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/share/:token', (req, res) => {
    try {
      const pw =
        (typeof req.headers['x-share-password'] === 'string'
          ? req.headers['x-share-password']
          : undefined) || (typeof req.query.password === 'string' ? req.query.password : undefined);
      const resolved = resolveExpiringShareLink(req.params.token, pw);
      if (!resolved.ok || !resolved.contentBuffer) {
        return res.status(resolved.statusCode).json({ ok: false, error: resolved.error });
      }
      broadcastEvent('state:updated');
      res.setHeader('Content-Type', resolved.mimeType || 'application/octet-stream');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${resolved.fileName || 'share.bin'}"`
      );
      res.send(resolved.contentBuffer);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/fileshare/link/:id/revoke', (req, res) => {
    const revoked = revokeExpiringShareLink(req.params.id);
    if (!revoked) return res.status(404).json({ ok: false, error: 'Link nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/fileshare/clipboard', (req, res) => {
    try {
      const { text, sourceDevice, ttlMinutes } = (req.body || {}) as {
        text?: string;
        sourceDevice?: string;
        ttlMinutes?: number;
      };
      const item = pushClipboardSyncItem({ text: text || '', sourceDevice, ttlMinutes });
      broadcastEvent('state:updated');
      res.json({ ok: true, item });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/fileshare/syncthing/sync', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        syncthingUrl?: string;
        apiKey?: string;
        rescanFolderId?: string;
      };
      if ((body.syncthingUrl !== undefined || body.apiKey) && req.headers['x-novaswarm-tool']) {
        return res.status(403).json({
          ok: false,
          error: 'Biztonsági hiba: ágens nem írhatja át a Syncthing végpontot vagy kulcsot.',
        });
      }
      const out = await syncSyncthingFolders(body);
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/fileshare/download', async (req, res) => {
    try {
      const { url, targetRelativeDir, fileName, dryRun } = (req.body || {}) as {
        url?: string;
        targetRelativeDir?: string;
        fileName?: string;
        dryRun?: boolean;
      };
      const job = await downloadUrlToWorkspace({
        url: url || '',
        targetRelativeDir,
        fileName,
        dryRun,
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, job });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/fileshare/search', (req, res) => {
    try {
      const { query, searchContent, relativeDir, maxResults } = (req.body || {}) as {
        query?: string;
        searchContent?: boolean;
        relativeDir?: string;
        maxResults?: number;
      };
      const out = searchWorkspaceFiles({
        query: query || '',
        searchContent,
        relativeDir,
        maxResults,
      });
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/fileshare/dedupe', (req, res) => {
    try {
      const { relativeDir, dryRun } = (req.body || {}) as {
        relativeDir?: string;
        dryRun?: boolean;
      };
      const out = scanDuplicateWorkspaceFiles({ relativeDir, dryRun });
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/fileshare/watch-rules', (req, res) => {
    try {
      const { name, watchRelativeDir, filenameGlob, actionKind } = (req.body || {}) as {
        name?: string;
        watchRelativeDir?: string;
        filenameGlob?: string;
        actionKind?: 'notify' | 'tag_memory' | 'auto_summarize' | 'quarantine_check';
      };
      const rule = upsertFolderWatchRule({
        name: name || '',
        watchRelativeDir: watchRelativeDir || 'data',
        filenameGlob: filenameGlob || '*',
        actionKind: actionKind || 'notify',
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, rule });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/fileshare/watch-rules/evaluate', (req, res) => {
    try {
      const { relativeFilePath } = (req.body || {}) as { relativeFilePath?: string };
      if (!relativeFilePath?.trim()) {
        return res.status(400).json({ ok: false, error: 'relativeFilePath kötelező.' });
      }
      const out = evaluateFolderWatchEvent({ relativeFilePath });
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/fileshare/image/process', (req, res) => {
    try {
      const { fileName, dataBase64, captionHint, saveToWorkspace } = (req.body || {}) as {
        fileName?: string;
        dataBase64?: string;
        captionHint?: string;
        saveToWorkspace?: boolean;
      };
      const result = processUploadedImage({
        fileName: fileName || 'image.png',
        dataBase64: dataBase64 || '',
        captionHint,
        saveToWorkspace,
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, result });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/fileshare/report-bundle', (req, res) => {
    try {
      const { title, format, sections, maskPii } = (req.body || {}) as {
        title?: string;
        format?: 'markdown' | 'json' | 'html';
        sections?: string[];
        maskPii?: boolean;
      };
      const bundle = buildDownloadableReportBundle({
        title: title || 'NovaSwarm Rendszer-jelentés',
        format: format || 'markdown',
        sections,
        maskPii,
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, bundle });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // ============================================================================
  // AD) Tesztelés és minőség (F291–F300)
  // ============================================================================
  router.get('/qa/registry', (req, res) => {
    try {
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const status =
        req.query.status === 'kesz' ||
        req.query.status === 'reszleges' ||
        req.query.status === 'nincs'
          ? req.query.status
          : undefined;
      const query = typeof req.query.q === 'string' ? req.query.q : undefined;
      const registry = getFeatureTestRegistry({ category, status, query });
      res.json({ ok: true, ...registry });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/qa/chaos', (req, res) => {
    try {
      const { faultKind } = (req.body || {}) as {
        faultKind?: 'network_outage' | 'api_key_exhaustion' | 'model_failover' | 'all';
      };
      const run = runChaosTestSuite(faultKind || 'all');
      broadcastEvent('state:updated');
      res.json({ ok: true, run });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/qa/benchmark', (req, res) => {
    try {
      const { iterations } = (req.body || {}) as { iterations?: number };
      const run = runPiLoadBenchmark({ iterations });
      broadcastEvent('state:updated');
      res.json({ ok: true, run });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/qa/ui-snapshot', (_req, res) => {
    try {
      const run = runUiRegressionSnapshotCheck();
      broadcastEvent('state:updated');
      res.json({ ok: true, run });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/qa/security-ci', (_req, res) => {
    try {
      const report = runSecurityCiSuite();
      broadcastEvent('state:updated');
      res.json({ ok: true, report });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/qa/mock-pack', (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool']) {
        return res.status(403).json({
          ok: false,
          error: 'Biztonsági hiba: ágens nem kapcsolhatja át a globális mock szolgáltató módot.',
        });
      }
      const { enabled } = (req.body || {}) as { enabled?: boolean };
      const status = setMockProviderPackEnabled(Boolean(enabled));
      broadcastEvent('state:updated');
      res.json({ ok: true, ...status });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/qa/mock-pack/respond', (req, res) => {
    try {
      const { provider, prompt } = (req.body || {}) as { provider?: string; prompt?: string };
      if (!prompt?.trim()) return res.status(400).json({ ok: false, error: 'prompt kötelező.' });
      const response = generateMockProviderResponse(provider || 'gemini', prompt);
      res.json({ ok: true, response });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/qa/upgrade-sim', (_req, res) => {
    try {
      const run = runUpgradeSimulationTest();
      broadcastEvent('state:updated');
      res.json({ ok: true, run });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/qa/installer-matrix', (_req, res) => {
    try {
      const run = runInstallerTestMatrix();
      broadcastEvent('state:updated');
      res.json({ ok: true, run });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/qa/docs-verify', (_req, res) => {
    try {
      const run = verifyDocumentationCommands();
      broadcastEvent('state:updated');
      res.json({ ok: true, run });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/qa/change-impact', (req, res) => {
    try {
      const { changedFiles } = (req.body || {}) as { changedFiles?: string[] };
      const run = analyzeChangeImpact(Array.isArray(changedFiles) ? changedFiles : []);
      broadcastEvent('state:updated');
      res.json({ ok: true, run });
    } catch (err) {
      handleErr(res, err);
    }
  });

  return router;
}
