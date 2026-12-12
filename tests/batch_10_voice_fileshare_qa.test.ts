import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, beforeEach } from 'node:test';
import { promisify } from 'node:util';
import express from 'express';
import {
  buildDownloadableReportBundle,
  createExpiringShareLink,
  downloadUrlToWorkspace,
  evaluateFolderWatchEvent,
  processUploadedImage,
  pushClipboardSyncItem,
  resolveExpiringShareLink,
  resolveWorkspaceSafePath,
  revokeExpiringShareLink,
  scanDuplicateWorkspaceFiles,
  searchWorkspaceFiles,
  syncSyncthingFolders,
  upsertFolderWatchRule,
} from '../server/fileshare/fileShareSuite';
import { listFeatureFlags } from '../server/platform/pluginManager';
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
} from '../server/qa/testingQualitySuite';
import { createApiRouter } from '../server/routes/api';
import { createBatch10Router } from '../server/routes/voiceFilesIntegrationsRouter';
import { closeWalDatabaseForTests, getWalDatabase } from '../server/state/sqliteWal';
import {
  appendAuditLog,
  createInitialState,
  getState,
  resetInMemoryStateForTests,
  updateState,
} from '../server/state/store';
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
} from '../server/voice/voiceSpeechSuite';

const execFileAsync = promisify(execFile);

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-b10-test-'));
const workspaceRoot = path.join(tmpRoot, 'workspace');
fs.mkdirSync(workspaceRoot, { recursive: true });

const prevEnv = {
  NOVASWARM_DATA_DIR: process.env.NOVASWARM_DATA_DIR,
  NOVASWARM_WORKSPACE_DIR: process.env.NOVASWARM_WORKSPACE_DIR,
  NOVASWARM_AUDIT_JSONL_PATH: process.env.NOVASWARM_AUDIT_JSONL_PATH,
  NOVASWARM_LOGIN_LOCKS_PATH: process.env.NOVASWARM_LOGIN_LOCKS_PATH,
  NOVASWARM_LOCKDOWN_FILE: process.env.NOVASWARM_LOCKDOWN_FILE,
};

process.env.NOVASWARM_DATA_DIR = tmpRoot;
process.env.NOVASWARM_WORKSPACE_DIR = workspaceRoot;
process.env.NOVASWARM_AUDIT_JSONL_PATH = path.join(tmpRoot, 'audit-chain.jsonl');
process.env.NOVASWARM_LOGIN_LOCKS_PATH = path.join(tmpRoot, '.login-locks.json');
process.env.NOVASWARM_LOCKDOWN_FILE = path.join(tmpRoot, 'LOCKDOWN');

beforeEach(() => {
  closeWalDatabaseForTests();
  for (const name of fs.readdirSync(tmpRoot)) {
    fs.rmSync(path.join(tmpRoot, name), { recursive: true, force: true });
  }
  fs.mkdirSync(workspaceRoot, { recursive: true });
  resetInMemoryStateForTests(createInitialState());
  getWalDatabase();
});

after(() => {
  closeWalDatabaseForTests();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

// ============================================================================
// AA) HANG ÉS BESZÉD (F261–F270)
// ============================================================================
test('F261-F270 Voice & Speech: wake word, offline STT, Hungarian TTS & night quiet mode, smart home voice cmd, spoken summary, browser mic guide, Telegram voice reply, profile & feedback', async () => {
  // F268: Voice profile (speed, pitch, voiceName, quiet hours)
  const updatedProfile = updateVoiceSpeechProfile({
    wakeWordEnabled: true,
    wakeWordPhrase: 'Nóva',
    ttsEnabled: true,
    ttsHostSpeakerEnabled: false,
    speed: 1.25,
    pitch: 1.1,
    voiceName: 'hu-HU-bertalan',
    nightQuietEnabled: true,
    nightQuietStart: '22:30',
    nightQuietEnd: '07:00',
    actionFeedbackEnabled: true,
  });
  assert.equal(updatedProfile.wakeWordPhrase, 'nóva');
  assert.equal(updatedProfile.speed, 1.25);
  assert.equal(updatedProfile.pitch, 1.1);
  assert.equal(getVoiceSpeechProfile().voiceName, 'hu-HU-bertalan');

  // F261: Wake word detection handling Hungarian diacritics
  const wakeHit = detectWakeWordTrigger('Szia Nova, kapcsold fel a nappali lámpát!');
  assert.equal(wakeHit.matched, true);
  assert.ok(wakeHit.confidence >= 0.9);
  assert.equal(wakeHit.strippedCommand, 'kapcsold fel a nappali lámpát!');
  const wakeMiss = detectWakeWordTrigger('Teljesen más mondat hangparancs nélkül');
  assert.equal(wakeMiss.matched, false);

  // F262: Offline-first speech recognition wrapper
  const stt = await transcribeOfflineVoice({
    simulatedTranscript: 'Nova nyiss egy napi összefoglalót',
  });
  assert.equal(stt.offlineCapable, true);
  assert.equal(stt.wakeWordCheck.matched, true);

  // F263 & F269: Local Hungarian TTS + night quiet hours vs emergency override
  const quietNight = new Date('2026-12-11T23:30:00');
  const dayNoon = new Date('2026-12-11T12:00:00');
  assert.equal(isVoiceNightQuietActive(quietNight), true);
  assert.equal(isVoiceNightQuietActive(dayNoon), false);

  const mutedAtNight = speakHungarianLocal({
    text: 'Normál értesítés este',
    emergency: false,
    nowDate: quietNight,
  });
  assert.equal(mutedAtNight.suppressedByQuietHours, true);
  assert.equal(mutedAtNight.engine, 'quiet-hours-muted');

  const emergencyAtNight = speakHungarianLocal({
    text: 'Vészhelyzeti riasztás: vízszivárgás a kazánházban!',
    emergency: true,
    nowDate: quietNight,
  });
  assert.equal(emergencyAtNight.suppressedByQuietHours, false);
  assert.equal(emergencyAtNight.browserSynthesisPayload.rate, 1.25);
  assert.equal(emergencyAtNight.browserSynthesisPayload.pitch, 1.1);

  // F264: Voice commands for smart home (safe dryRun by default)
  const toggleCmd = executeSmartHomeVoiceCommand({
    transcript: 'Szia Nóva, kapcsold fel a nappali lámpát',
    dryRun: true,
    nowDate: dayNoon,
  });
  assert.equal(toggleCmd.intent, 'smart_home_toggle');
  assert.equal(toggleCmd.dryRun, true);
  assert.match(toggleCmd.actionTaken, /\[DRY-RUN\]/);

  const sceneCmd = executeSmartHomeVoiceCommand({
    transcript: 'Indítsd el a reggeli jelenetet',
    dryRun: true,
    nowDate: dayNoon,
  });
  assert.equal(sceneCmd.intent, 'smart_home_scene');

  // F265: Spoken daily summary
  const summary = buildSpokenDailySummary({ playHostSpeaker: false, nowDate: dayNoon });
  assert.match(summary.headline, /Hangos napi összefoglaló/);
  assert.ok(summary.durationEstimateSec >= 3);
  assert.match(summary.spokenText, /Jó napot!/);

  // F266: Browser conversation LAN/HTTP mic guide + text conversation turn
  const lanGuide = getBrowserConversationMicGuide('http://192.168.1.50:3000');
  assert.equal(lanGuide.microphoneAllowedByBrowserPolicy, false);
  assert.ok(lanGuide.workarounds.length >= 4);
  const localGuide = getBrowserConversationMicGuide('http://localhost:3000');
  assert.equal(localGuide.microphoneAllowedByBrowserPolicy, true);

  setMockProviderPackEnabled(true);
  const turn = await runBrowserVoiceConversationTurn({
    transcript: 'Mi a rendszer állapota?',
    source: 'text_fallback',
  });
  assert.equal(turn.source, 'text_fallback');
  assert.ok(turn.assistantReply.length > 5);

  // F267: Telegram OGG voice message reply (dryRun queues to outbox)
  const tgVoice = await dispatchTelegramVoiceReply({
    text: 'Rendszer jelentés: minden helyi szolgáltatás zöld.',
    dryRun: true,
  });
  assert.equal(tgVoice.ok, true);
  assert.ok(tgVoice.oggBytes > 0);
  assert.ok((getState().telegramOutbox || []).some((m) => m.text.includes('HANGÜZENET OGG')));

  // F270: Voice action feedback cue
  const fbQuiet = emitVoiceActionFeedback({
    actionLabel: 'Biztonsági mentés kész',
    cueKind: 'complete',
    nowDate: quietNight,
  });
  assert.equal(fbQuiet.suppressedByQuietMode, true);
  const fbEmergency = emitVoiceActionFeedback({
    actionLabel: 'Kritikus LOCKDOWN aktív',
    cueKind: 'emergency',
    nowDate: quietNight,
  });
  assert.equal(fbEmergency.suppressedByQuietMode, false);
});

// ============================================================================
// AB) FÁJL- ÉS ADATMEGOSZTÁS (F271–F280)
// ============================================================================
test('F271-F280 File & Data Sharing: QR expiring links, password/maxDownloads/revoke, traversal guard, clipboard, Syncthing fallback, SSRF downloads, search, SHA-256 dedupe, watch rules, image strip, reports', async () => {
  // Prepare isolated workspace files (plus secret file that MUST stay blocked)
  const docA = path.join(workspaceRoot, 'notes-alpha.md');
  const docB = path.join(workspaceRoot, 'notes-copy.md');
  const uniqueDoc = path.join(workspaceRoot, 'todo-local.txt');
  const secretFile = path.join(workspaceRoot, '.secrets.vault.json');
  fs.writeFileSync(docA, '# NovaSwarm Munkaterület\nEgyedi kulcsszó: HYDROGEN_BATCH10\n', 'utf8');
  fs.writeFileSync(docB, '# NovaSwarm Munkaterület\nEgyedi kulcsszó: HYDROGEN_BATCH10\n', 'utf8');
  fs.writeFileSync(uniqueDoc, 'Egyedi tartalom duplikáció nélkül.', 'utf8');
  fs.writeFileSync(secretFile, '{"top":"secret"}', 'utf8');

  // Strict path traversal & sensitive file blocking
  assert.throws(() => resolveWorkspaceSafePath('../../etc/passwd'), /Biztonsági hiba/);
  assert.throws(() => resolveWorkspaceSafePath('.secrets.vault.json'), /Biztonsági hiba/);

  // F271 & F278: Expiring link + QR SVG + optional password + maxDownloads + revoke
  const shareLink = createExpiringShareLink({
    kind: 'workspace_file',
    label: 'Titkosított Munkafájl',
    relativePath: 'notes-alpha.md',
    ttlMinutes: 30,
    maxDownloads: 1,
    password: 'SharePass#42',
    baseUrl: 'http://192.168.1.50:3000',
  });
  assert.ok(shareLink.hasPassword);
  assert.match(shareLink.qrSvgDataUri, /^data:image\/svg\+xml/);
  assert.equal(shareLink.qrSvgDataUri.includes('%3Cscript'), false);

  const wrongPw = resolveExpiringShareLink(shareLink.token, 'BadPass');
  assert.equal(wrongPw.ok, false);
  assert.equal(wrongPw.statusCode, 403);

  const okDl = resolveExpiringShareLink(shareLink.token, 'SharePass#42');
  assert.equal(okDl.ok, true);
  assert.equal(okDl.statusCode, 200);
  assert.match(okDl.contentBuffer?.toString('utf8') || '', /HYDROGEN_BATCH10/);

  const overLimit = resolveExpiringShareLink(shareLink.token, 'SharePass#42');
  assert.equal(overLimit.ok, false);
  assert.equal(overLimit.statusCode, 429);

  const secondLink = createExpiringShareLink({
    kind: 'text_snippet',
    label: 'Gyors Vágólap',
    textContent: 'Ideiglenes jegyzet szöveg',
    ttlMinutes: 15,
    maxDownloads: 5,
  });
  assert.equal(revokeExpiringShareLink(secondLink.id), true);
  const afterRevoke = resolveExpiringShareLink(secondLink.token);
  assert.equal(afterRevoke.ok, false);
  assert.equal(afterRevoke.statusCode, 410);

  // F272: Cross-device clipboard sync
  const clip = pushClipboardSyncItem({
    text: 'ssh pi@192.168.1.50',
    sourceDevice: 'laptop',
    ttlMinutes: 120,
  });
  assert.equal(clip.sourceDevice, 'laptop');
  assert.ok((getState().clipboardHistory || []).some((c) => c.id === clip.id));

  // F273: Syncthing integration fallback & SSRF rejection
  const syncRes = await syncSyncthingFolders({});
  assert.equal(syncRes.mode, 'offline_fallback');
  assert.ok(syncRes.folders.length >= 1);
  await assert.rejects(
    () => syncSyncthingFolders({ syncthingUrl: 'http://169.254.169.254/latest/meta-data/' }),
    /Biztonsági hiba/
  );

  // F274: Download manager SSRF protection & dryRun approval
  await assert.rejects(
    () => downloadUrlToWorkspace({ url: 'http://127.0.0.1:8080/internal.bin' }),
    /SSRF|Biztonsági hiba|Blokkolva/
  );
  await assert.rejects(
    () => downloadUrlToWorkspace({ url: 'http://169.254.169.254/latest/meta-data' }),
    /SSRF|Biztonsági hiba|Blokkolva/
  );
  const dlDry = await downloadUrlToWorkspace({
    url: 'https://example.com/archive/readme.md',
    targetRelativeDir: 'data/downloads',
    dryRun: true,
  });
  assert.equal(dlDry.status, 'completed');
  assert.equal(dlDry.savedRelativePath, 'data/downloads/readme.md');

  // F275: Workspace file search (excludes sensitive files)
  const search = searchWorkspaceFiles({ query: 'HYDROGEN_BATCH10', searchContent: true });
  assert.ok(search.hits.some((h) => h.relativePath === 'notes-alpha.md'));
  assert.equal(
    search.hits.some((h) => h.relativePath.includes('.secrets')),
    false
  );

  // F276: SHA-256 duplicate file finder
  const dedupe = scanDuplicateWorkspaceFiles({ relativeDir: '.', dryRun: true });
  assert.equal(dedupe.dryRun, true);
  assert.equal(dedupe.duplicateGroups.length, 1);
  assert.equal(dedupe.duplicateGroups[0].files.length, 2);

  // F277: Folder watcher rules + match evaluation
  const rule = upsertFolderWatchRule({
    name: 'Markdown Szabály',
    watchRelativeDir: '.',
    filenameGlob: '*.md',
    actionKind: 'tag_memory',
  });
  assert.equal(rule.enabled, true);
  const watchEval = evaluateFolderWatchEvent({ relativeFilePath: 'notes-alpha.md' });
  assert.equal(watchEval.matchedRules.length, 1);
  assert.equal(watchEval.matchedRules[0].matchesCount, 1);

  // F279: Local image processing (SVG script strip + minimal PNG dimensions)
  const svgInput =
    '<svg width="120" height="80" xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="10" height="10"/></svg>';
  const imgSvg = processUploadedImage({
    fileName: 'diagram.svg',
    dataBase64: Buffer.from(svgInput, 'utf8').toString('base64'),
    captionHint: 'Hálózati séma',
    saveToWorkspace: true,
  });
  assert.equal(imgSvg.format, 'svg');
  assert.equal(imgSvg.width, 120);
  assert.equal(imgSvg.height, 80);
  assert.equal(imgSvg.exifMetadataStripped, true);
  assert.ok(imgSvg.savedRelativePath);
  const savedSvg = fs.readFileSync(path.join(workspaceRoot, imgSvg.savedRelativePath), 'utf8');
  assert.equal(savedSvg.includes('<script>'), false);

  // Minimal valid PNG header (24 bytes with 64x32 dimensions)
  const pngBuf = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).copy(pngBuf, 0);
  pngBuf.write('IHDR', 12, 'ascii');
  pngBuf.writeUInt32BE(64, 16);
  pngBuf.writeUInt32BE(32, 20);
  const imgPng = processUploadedImage({
    fileName: 'icon.png',
    dataBase64: pngBuf.toString('base64'),
    saveToWorkspace: false,
  });
  assert.equal(imgPng.format, 'png');
  assert.equal(imgPng.width, 64);
  assert.equal(imgPng.height, 32);

  // F280: Downloadable report bundles (Markdown, JSON, XSS-escaped HTML with PII mask)
  appendAuditLog({
    type: 'system',
    sourceAgentId: 'rep-test',
    sourceAgentName: 'Jelentés Próba',
    message: 'Ügyfél kapcsolat: titkos.ember@ceg.hu',
    verifiedExecution: true,
  });
  const htmlRep = buildDownloadableReportBundle({
    title: '<script>alert("xss")</script> Heti Jelentés',
    format: 'html',
    maskPii: true,
  });
  assert.equal(htmlRep.previewContent.includes('<script>alert'), false);
  assert.match(htmlRep.previewContent, /&lt;script&gt;/);
  assert.equal(htmlRep.previewContent.includes('titkos.ember@ceg.hu'), false);

  const mdRep = buildDownloadableReportBundle({
    title: 'Markdown Jelentés',
    format: 'markdown',
  });
  assert.match(mdRep.previewContent, /^# Markdown Jelentés/);
  const jsonRep = buildDownloadableReportBundle({
    title: 'JSON Jelentés',
    format: 'json',
  });
  const parsedJson = JSON.parse(jsonRep.previewContent) as { title: string };
  assert.equal(parsedJson.title, 'JSON Jelentés');
});

// ============================================================================
// AD) TESZTELÉS ÉS MINŐSÉG (F291–F300)
// ============================================================================
test('F291-F300 Testing & Quality: 300/300 Feature Test Registry, Chaos tests, Pi benchmark, UI snapshot, Security CI, Mock Pack, Upgrade sim, Installer matrix, Docs verifier & Change impact', () => {
  // F291: 300/300 Feature Self-Test Registry
  const reg = getFeatureTestRegistry();
  assert.equal(reg.totalCount, 300);
  assert.equal(reg.readyCount, 300);
  assert.equal(reg.coveragePct, 100);
  assert.equal(reg.items[0].featureId, 'F001');
  assert.equal(reg.items[0].testId, 'TEST-F001');
  assert.equal(reg.items[299].featureId, 'F300');
  assert.equal(reg.items[299].testId, 'TEST-F300');

  // F292: Chaos Test Suite
  const chaos = runChaosTestSuite('all');
  assert.equal(chaos.totalScenarios, 3);
  assert.equal(chaos.passedScenarios, 3);

  // F293: Pi & Host Load Benchmark
  const bench = runPiLoadBenchmark({ iterations: 500 });
  assert.equal(bench.passedBudgetGate, true);
  assert.ok(bench.cpuOpsPerSec > 0);
  assert.ok(bench.sha256ThroughputMbSec > 0);

  // F294: UI Regression Snapshot Check
  const snap = runUiRegressionSnapshotCheck();
  assert.equal(snap.passed, true);
  assert.deepEqual(snap.unregisteredComponents, []);
  assert.deepEqual(snap.xssUnsafeMatches, []);
  assert.ok(snap.maxClickDepth <= 3);

  // F295: Security CI Suite
  const secCi = runSecurityCiSuite();
  assert.equal(secCi.passedChecks, secCi.totalChecks);
  assert.equal(secCi.auditChainValid, true);

  // F296: Offline Mock Provider Pack
  setMockProviderPackEnabled(true);
  assert.equal(getMockProviderPackStatus().enabled, true);
  const mockA = generateMockProviderResponse('gemini', 'Teszt prompt');
  const mockB = generateMockProviderResponse('gemini', 'Teszt prompt');
  assert.equal(mockA.deterministicHash, mockB.deterministicHash);
  assert.match(mockA.text, /OFFLINE-MOCK:gemini/);

  // F297: Non-destructive Upgrade Simulation (does not clobber active state)
  const beforeAgentCount = getState().agents.length;
  const upg = runUpgradeSimulationTest();
  assert.equal(upg.ok, true);
  assert.ok(upg.preservedEntitiesCount >= 2);
  assert.equal(getState().agents.length, beforeAgentCount);

  // F298: Installer Test Matrix (2 auth modes x 2 arch profiles)
  const matrix = runInstallerTestMatrix();
  assert.equal(matrix.totalCells, 4);
  assert.equal(matrix.passedCells, 4);

  // F299: Documentation Command Verifier
  const docsCheck = verifyDocumentationCommands();
  assert.equal(
    docsCheck.passed,
    true,
    `Hiányzó vagy hibás README parancsok: ${docsCheck.missingCommands.join(', ')}`
  );
  assert.ok(docsCheck.checkedCommandsCount >= 10);

  // F300: Change-Impact Analyzer
  const impact = analyzeChangeImpact(['server/voice/voiceSpeechSuite.ts', 'src/locales/en.ts']);
  assert.ok(impact.impactedTests.includes('tests/batch_10_voice_fileshare_qa.test.ts'));
  assert.ok(impact.impactedTests.includes('tests/i18n.test.ts'));
  assert.ok(impact.impactedFeatureIds.includes('F261'));
});

// ============================================================================
// FEATURE FLAGS, HTTP ROUTES, SECURITY TAMPER GUARDS & CLI PARITY
// ============================================================================
test('Batch 10 Feature Flags, HTTP API routes, x-novaswarm-tool tamper guards & CLI subcommands', async () => {
  const flags = listFeatureFlags();
  assert.ok(flags.some((f) => f.id === 'voice.localSpeechSuite'));
  assert.ok(flags.some((f) => f.id === 'fileshare.workspaceHub'));
  assert.ok(flags.some((f) => f.id === 'qa.testingQualitySuite'));

  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createApiRouter(() => {})
  );
  app.use(
    '/api/batch10',
    createBatch10Router(() => {})
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Agent tool call MUST NOT enable smartHomeWriteEnabled, dryRun:false smart-home, Syncthing overrides, or mock pack
    const tamperSettings = await fetch(`${base}/api/settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-novaswarm-tool': 'agent-runtime',
      },
      body: JSON.stringify({ voiceSmartHomeWriteEnabled: true, qaMockProvidersEnabled: true }),
    });
    assert.equal(tamperSettings.status, 403);

    const tamperVoiceWrite = await fetch(`${base}/api/batch10/voice/profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-novaswarm-tool': 'agent-runtime',
      },
      body: JSON.stringify({ smartHomeWriteEnabled: true }),
    });
    assert.equal(tamperVoiceWrite.status, 403);

    const tamperVoiceCmd = await fetch(`${base}/api/batch10/voice/smart-home-command`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-novaswarm-tool': 'agent-runtime',
      },
      body: JSON.stringify({ transcript: 'kapcsold le a lámpát', dryRun: false }),
    });
    assert.equal(tamperVoiceCmd.status, 403);

    const tamperMock = await fetch(`${base}/api/batch10/qa/mock-pack`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-novaswarm-tool': 'agent-runtime',
      },
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(tamperMock.status, 403);

    // 2. SSRF block on download endpoint returns 403
    const dlBlocked = await fetch(`${base}/api/batch10/fileshare/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'http://127.0.0.1:9000/secret.txt' }),
    });
    assert.equal(dlBlocked.status, 403);

    // 3. Share link create -> fetch via HTTP GET /share/:token -> revoke
    const shareCreate = await fetch(`${base}/api/batch10/fileshare/link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'text_snippet',
        label: 'HTTP Megosztás',
        textContent: 'Hello Batch 10',
        password: 'pw123',
        maxDownloads: 2,
      }),
    });
    assert.equal(shareCreate.status, 200);
    const shareJson = (await shareCreate.json()) as {
      ok: boolean;
      link: { id: string; token: string };
    };
    assert.equal(shareJson.ok, true);

    const badPwGet = await fetch(`${base}/api/batch10/share/${shareJson.link.token}`, {
      headers: { 'x-share-password': 'wrong' },
    });
    assert.equal(badPwGet.status, 403);

    const okPwGet = await fetch(`${base}/api/batch10/share/${shareJson.link.token}`, {
      headers: { 'x-share-password': 'pw123' },
    });
    assert.equal(okPwGet.status, 200);
    assert.equal(await okPwGet.text(), 'Hello Batch 10');

    // 4. QA Registry + Overview endpoints
    const regRes = await fetch(`${base}/api/batch10/qa/registry?q=F300`);
    assert.equal(regRes.status, 200);
    const regJson = (await regRes.json()) as {
      ok: boolean;
      totalCount: number;
      items: Array<{ featureId: string }>;
    };
    assert.equal(regJson.totalCount, 300);
    assert.ok(regJson.items.some((i) => i.featureId === 'F300'));

    const ovRes = await fetch(`${base}/api/batch10/overview`);
    assert.equal(ovRes.status, 200);
    const ovJson = (await ovRes.json()) as {
      ok: boolean;
      qa: { registryTotal: number; registryCoveragePct: number };
      fileshare: { expiringShareLinks: unknown[] };
    };
    assert.equal(ovJson.qa.registryTotal, 300);
    assert.equal(ovJson.qa.registryCoveragePct, 100);
    assert.ok(ovJson.fileshare.expiringShareLinks.length >= 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // 5. CLI subcommands parity check (voice-brief, share-file, qa-registry, qa-impact, qa-matrix)
  const cliSampleFile = path.join(workspaceRoot, 'cli-share.txt');
  fs.writeFileSync(cliSampleFile, 'CLI test content', 'utf8');
  const tsxBin = path.resolve(process.cwd(), 'node_modules/.bin/tsx');
  const cliScript = path.resolve(process.cwd(), 'scripts/novaswarm-cli.ts');
  const cliEnv = {
    ...process.env,
    NOVASWARM_DATA_DIR: tmpRoot,
    NOVASWARM_WORKSPACE_DIR: workspaceRoot,
    NOVASWARM_AUDIT_JSONL_PATH: path.join(tmpRoot, 'audit-chain.jsonl'),
  };

  const voiceCli = await execFileAsync(tsxBin, [cliScript, 'voice-brief'], {
    env: cliEnv,
    cwd: process.cwd(),
  });
  assert.match(voiceCli.stdout, /Hangos napi összefoglaló/);

  const shareCli = await execFileAsync(tsxBin, [cliScript, 'share-file', 'cli-share.txt'], {
    env: cliEnv,
    cwd: process.cwd(),
  });
  assert.match(shareCli.stdout, /Ideiglenes link létrehozva:/);

  const regCli = await execFileAsync(tsxBin, [cliScript, 'qa-registry'], {
    env: cliEnv,
    cwd: process.cwd(),
  });
  assert.match(regCli.stdout, /300\/300 kész \(100%\)/);

  const impactCli = await execFileAsync(
    tsxBin,
    [cliScript, 'qa-impact', 'server/voice/voiceSpeechSuite.ts'],
    { env: cliEnv, cwd: process.cwd() }
  );
  assert.match(impactCli.stdout, /tests\/batch_10_voice_fileshare_qa\.test\.ts/);

  const matrixCli = await execFileAsync(tsxBin, [cliScript, 'qa-matrix'], {
    env: cliEnv,
    cwd: process.cwd(),
  });
  assert.match(matrixCli.stdout, /4\/4 sikeres/);
});
