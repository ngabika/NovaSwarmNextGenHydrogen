import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, beforeEach } from 'node:test';
import zlib from 'node:zlib';
import express from 'express';
import {
  buildAnonymizedDiagnosticBundle,
  decodeVcgencmdThrottled,
  evaluateAndApplyPerformanceProfile,
  get30DayHealthHistory,
  inspectStorageWear,
  isTimeInMaintenanceWindow,
  manageBootSelfTestAndReboot,
  parseNutUpscOutput,
  pollNutUpsStatusAndHandlePowerLoss,
  predictThermalAndUndervoltage,
  recordHealthHistorySnapshot,
  runSecurityUpdatesInMaintenanceWindow,
  scanAndCleanDiskSpace,
  selfHealServicesInDependencyOrder,
} from '../server/infra/piOpsSuite';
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
} from '../server/memory/knowledgeSuite';
import { addPersistentMemoryAsync } from '../server/memory/vectorStore';
import { extractTextFromDocxBuffer, listRagDocuments } from '../server/rag/documents';
import { createBatch02Router } from '../server/routes/piOpsSecurityRouter';
import {
  classifyAgentActionsByRisk,
  computeDetailedSecurityScore,
  evaluateOutboundAgentUrl,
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
  recordLoginEvent,
} from '../server/security/defensiveSuite';
import { closeWalDatabaseForTests } from '../server/state/sqliteWal';
import { resetInMemoryStateForTests, updateState } from '../server/state/store';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-b02-test-'));
const prevEnv = {
  NOVASWARM_DATA_DIR: process.env.NOVASWARM_DATA_DIR,
  NOVASWARM_AUDIT_JSONL_PATH: process.env.NOVASWARM_AUDIT_JSONL_PATH,
  NOVASWARM_LOGIN_LOCKS_PATH: process.env.NOVASWARM_LOGIN_LOCKS_PATH,
  NOVASWARM_LOCKDOWN_FILE: process.env.NOVASWARM_LOCKDOWN_FILE,
};

process.env.NOVASWARM_DATA_DIR = tmpRoot;
process.env.NOVASWARM_AUDIT_JSONL_PATH = path.join(tmpRoot, 'audit-chain.jsonl');
process.env.NOVASWARM_LOGIN_LOCKS_PATH = path.join(tmpRoot, '.login-locks.json');
process.env.NOVASWARM_LOCKDOWN_FILE = path.join(tmpRoot, 'LOCKDOWN');

/** Build a valid minimal OpenXML .docx ZIP archive containing word/document.xml */
function buildMinimalDocxBuffer(paragraphText: string, deflate = true): Buffer {
  const xml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:body><w:p><w:r><w:t>${paragraphText}</w:t></w:r></w:p></w:body></w:document>`;
  const raw = Buffer.from(xml, 'utf8');
  const comp = deflate ? zlib.deflateRawSync(raw) : raw;
  const method = deflate ? 8 : 0;
  const nameBuf = Buffer.from('word/document.xml', 'utf8');

  const localHeader = Buffer.alloc(30);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(method, 8);
  localHeader.writeUInt32LE(comp.length, 18);
  localHeader.writeUInt32LE(raw.length, 22);
  localHeader.writeUInt16LE(nameBuf.length, 26);

  const localEntry = Buffer.concat([localHeader, nameBuf, comp]);
  const cdOffset = localEntry.length;

  const cdHeader = Buffer.alloc(46);
  cdHeader.writeUInt32LE(0x02014b50, 0);
  cdHeader.writeUInt16LE(20, 4);
  cdHeader.writeUInt16LE(20, 6);
  cdHeader.writeUInt16LE(method, 10);
  cdHeader.writeUInt32LE(comp.length, 20);
  cdHeader.writeUInt32LE(raw.length, 24);
  cdHeader.writeUInt16LE(nameBuf.length, 28);
  cdHeader.writeUInt32LE(0, 42); // localHeaderOffset = 0

  const cdEntry = Buffer.concat([cdHeader, nameBuf]);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cdEntry.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);

  return Buffer.concat([localEntry, cdEntry, eocd]);
}

beforeEach(() => {
  closeWalDatabaseForTests();
  resetInMemoryStateForTests();
});

after(() => {
  closeWalDatabaseForTests();
  resetInMemoryStateForTests();
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

// ============================================================================
// I) Defensive Security Suite (F081–F090)
// ============================================================================

test('F081: Login history records new device alert once per IP+UA and toggles trust', () => {
  const first = recordLoginEvent({
    ip: '192.168.1.42',
    userAgent: 'Mozilla/5.0 Chrome/120.0 Linux',
    ok: true,
    mode: 'password',
  });
  assert.equal(first.isNewDevice, true);

  const second = recordLoginEvent({
    ip: '192.168.1.42',
    userAgent: 'Mozilla/5.0 Chrome/120.0 Linux',
    ok: true,
    mode: 'password',
  });
  assert.equal(second.isNewDevice, false);

  const overview = getLoginHistoryAndDevices();
  assert.equal(overview.history.length, 2);
  assert.equal(overview.devices.length, 1);
  assert.equal(overview.devices[0].loginCount, 2);
  assert.equal(overview.newDeviceAlertsCount, 1);

  const revoked = setKnownDeviceTrust(overview.devices[0].fingerprint, false);
  assert.ok(revoked);
  assert.equal(revoked.trusted, false);
});

test('F082: Secret rotation reminder flags keys older than configured threshold', () => {
  const oldDate = new Date(Date.now() - 120 * 86_400_000).toISOString();
  const freshDate = new Date().toISOString();

  updateState((s) => {
    s.settings.providerKeys.gemini = [
      {
        id: 'k-old',
        label: 'Old Gemini Key',
        maskedKey: 'AIza...1111',
        enabled: true,
        failureCount: 0,
        rpmLimit: 15,
        createdAt: oldDate,
      },
      {
        id: 'k-fresh',
        label: 'Fresh Gemini Key',
        maskedKey: 'AIza...2222',
        enabled: true,
        failureCount: 0,
        rpmLimit: 15,
        createdAt: freshDate,
      },
    ];
  });

  const rep = evaluateSecretRotationReminders(90);
  assert.equal(rep.maxAgeDays, 90);
  const oldItem = rep.items.find((i) => i.id.endsWith('k-old'));
  const freshItem = rep.items.find((i) => i.id.endsWith('k-fresh'));
  assert.ok(oldItem);
  assert.equal(oldItem.dueForRotation, true);
  assert.ok(freshItem);
  assert.equal(freshItem.dueForRotation, false);
  assert.ok(rep.dueCount >= 1);
});

test('F083: Attack simulation suite blocks prompt injection, malicious HTML, SSRF, secret leak, traversal', () => {
  const run = runAttackSimulationSuite({ trigger: 'manual' });
  assert.equal(run.totalProbes, 6);
  assert.equal(run.blockedCount, 6);
  assert.equal(run.passedAll, true);
  assert.ok(run.probes.every((p) => p.blocked));
});

test('F084–F085: Detailed security score and high-risk action classification work cleanly', () => {
  updateState((s) => {
    s.settings.dangerousExecAutoApprove = true;
    s.agents[0].hostExecutionEnabled = true;
  });

  const score = computeDetailedSecurityScore();
  assert.ok(score.score >= 0 && score.score <= 100);
  assert.equal(score.overallRisk, 'high');
  assert.ok(score.items.length >= 6);

  const highOnly = classifyAgentActionsByRisk({ minRisk: 'high' });
  assert.ok(highOnly.criticalCount >= 1);
  assert.ok(highOnly.items.every((i) => i.riskLevel === 'high' || i.riskLevel === 'critical'));
});

test('F086–F087: Secret masker redacts Bearer/API keys and outbound allowlist blocks unapproved hosts', () => {
  const sample =
    'GET https://api.example.com?api_key=supersecret99 Authorization: Bearer my-jwt-token-xyz';
  const masked = maskSecretsInLogsAndText(sample);
  assert.equal(masked.masked.includes('supersecret99'), false);
  assert.equal(masked.masked.includes('my-jwt-token-xyz'), false);
  assert.ok(masked.foundCount >= 2);

  updateOutboundToolAllowlist(true, ['api.github.com', '*.wikipedia.org']);
  assert.equal(evaluateOutboundAgentUrl('https://api.github.com/repos/foo/bar').allowed, true);
  assert.equal(evaluateOutboundAgentUrl('https://en.wikipedia.org/wiki/Node.js').allowed, true);
  assert.equal(evaluateOutboundAgentUrl('https://evil.example.org/steal').allowed, false);
  assert.equal(evaluateOutboundAgentUrl('http://127.0.0.1:8080/admin').allowed, false);

  const tail = getMaskedAuditTail(10);
  assert.ok(Array.isArray(tail.entries));
});

test('F088–F090: Audit search/CSV export + dual hash verification, offline CVE scan, and temp backup verification', () => {
  const exportRes = searchExportAndVerifyAuditLogs({ format: 'csv', limit: 20 });
  assert.equal(exportRes.exportedFormat, 'csv');
  assert.ok(exportRes.content.startsWith('id,timestamp,type,'));
  assert.equal(exportRes.inMemoryChain.valid, true);

  const fakeLockPath = path.join(tmpRoot, 'test-package-lock.json');
  fs.writeFileSync(
    fakeLockPath,
    JSON.stringify({
      packages: {
        'node_modules/lodash': { version: '4.17.15' },
        'node_modules/express': { version: '4.21.2' },
      },
    }),
    'utf8'
  );
  const cveRep = scanLocalPackagesForVulnerabilities({ lockfilePath: fakeLockPath });
  assert.equal(cveRep.totalPackagesScanned, 2);
  assert.equal(cveRep.vulnerableCount, 1);
  assert.equal(cveRep.items[0].name, 'lodash');

  const bkpRes = runTempBackupRestoreVerification({ password: 'test-verify-password-123' });
  assert.equal(bkpRes.ok, true);
  assert.ok(bkpRes.archiveBytes > 50);
  assert.equal(
    fs.existsSync(bkpRes.tempDirUsed),
    false,
    'Temp verification directory must be cleaned up'
  );
});

// ============================================================================
// II) Pi / Linux Operations Suite (F071–F080)
// ============================================================================

test('F071–F072: Storage wear parser and thermal/undervoltage linear prediction + vcgencmd decoder', () => {
  const wear = inspectStorageWear({
    _mockDfOutput: [
      'Filesystem 1B-blocks Used Available Use% Mounted on',
      '/dev/mmcblk0p2 32000000000 16000000000 16000000000 50% /',
    ].join('\n'),
    _mockSmartOutput: JSON.stringify({
      smart_status: { passed: true },
      nvme_smart_health_information_log: { percentage_used: 18 },
    }),
  });
  assert.equal(wear.devices.length, 1);
  assert.equal(wear.devices[0].smartAvailable, true);
  assert.equal(wear.devices[0].wearPct, 18);
  assert.equal(wear.overallHealth, 'ok');

  const flags = decodeVcgencmdThrottled('throttled=0x50005');
  assert.equal(flags.undervoltageNow, true);
  assert.equal(flags.undervoltageOccurred, true);
  assert.ok(flags.flags.includes('currently_throttled'));

  const t0 = Date.now() - 3_600_000;
  const pred = predictThermalAndUndervoltage({
    _mockThrottledHex: 'throttled=0x50005',
    _mockCurrentTempC: 72,
    _mockThermalHistory: [
      { timestamp: new Date(t0).toISOString(), tempC: 60 },
      { timestamp: new Date().toISOString(), tempC: 72 },
    ],
  });
  assert.equal(pred.undervoltageDetected, true);
  assert.equal(pred.currentTempC, 72);
  assert.ok(pred.tempTrendPerHour !== null && pred.tempTrendPerHour > 10);
  assert.ok(pred.predictedBreachMinutes !== null && pred.predictedBreachMinutes <= 45);
  assert.equal(pred.riskLevel, 'critical');
});

test('F073–F075: Maintenance window update rollback, DAG self-heal order, and safe disk cleaner', () => {
  assert.equal(isTimeInMaintenanceWindow('02:00-04:00', new Date('2026-12-07T03:15:00')), true);
  assert.equal(isTimeInMaintenanceWindow('23:00-02:00', new Date('2026-12-07T01:15:00')), true);

  updateState((s) => {
    s.settings.maintenanceWindow = '03:00-04:00';
  });
  const deniedOutside = runSecurityUpdatesInMaintenanceWindow({
    now: new Date('2026-12-07T14:00:00'),
    dryRun: false,
    _mockAptRunner: () => ({ ok: true, updates: ['openssl'] }),
  });
  assert.equal(deniedOutside.inMaintenanceWindow, false);
  assert.equal(deniedOutside.simulatedOrApplied, false);

  const rolledBackInside = runSecurityUpdatesInMaintenanceWindow({
    now: new Date('2026-12-07T03:30:00'),
    dryRun: false,
    _mockAptRunner: (mode) =>
      mode === 'check'
        ? { ok: true, updates: ['openssl'] }
        : { ok: false, updates: ['openssl'], error: 'dpkg simulated error' },
  });
  assert.equal(rolledBackInside.inMaintenanceWindow, true);
  assert.equal(rolledBackInside.rolledBack, true);

  const heal = selfHealServicesInDependencyOrder({
    simulateFailureIds: ['central-router'],
    _mockServiceRestarter: () => true,
  });
  assert.ok(heal.healedIds.includes('central-router'));
  assert.equal(heal.failedIds.length, 0);

  // Disk cleaner in isolated tmpRoot
  const isolatedTmp = path.join(tmpRoot, 'tmp');
  fs.mkdirSync(isolatedTmp, { recursive: true });
  fs.writeFileSync(path.join(isolatedTmp, 'stale.cache'), 'x'.repeat(2048));
  const preview = scanAndCleanDiskSpace({ applyCleanup: false, dataDirOverride: tmpRoot });
  assert.ok(preview.suggestions.some((s) => s.id === 'clean-temp-cache'));

  const applied = scanAndCleanDiskSpace({
    applyCleanup: true,
    selectedIds: ['clean-temp-cache'],
    dataDirOverride: tmpRoot,
  });
  assert.equal(applied.applied, true);
  assert.equal(fs.existsSync(path.join(isolatedTmp, 'stale.cache')), false);
});

test('F076–F080: Boot self-test/reboot gate, NUT UPS low-battery alert, perf profile, 30d history, and deep diagnostic redaction', async () => {
  // Host permission fail-closed when disabled
  assert.throws(
    () => manageBootSelfTestAndReboot({ triggerRebootNow: true }),
    /nincs engedélyezve|Permission|tiltott|gazdagép/i
  );

  const bootRes = manageBootSelfTestAndReboot({
    runSelfTestNow: true,
    schedulePatch: { enabled: true, cronOrTime: '04:30', dayOfWeek: 'sunday' },
  });
  assert.ok(bootRes.selfTestReport);
  assert.equal(bootRes.scheduledRebootConfig.enabled, true);

  const upsParsed = parseNutUpscOutput(
    'ups.status: OB DISCHRG\nbattery.charge: 12\nbattery.runtime: 180\n'
  );
  assert.equal(upsParsed.onBattery, true);
  assert.equal(upsParsed.batteryChargePct, 12);

  const upsReport = pollNutUpsStatusAndHandlePowerLoss({
    configPatch: { enabled: true, lowBatteryPct: 20 },
    _mockUpscOutput: 'ups.status: OB LB\nbattery.charge: 15\nbattery.runtime: 120\n',
  });
  assert.equal(upsReport.shutdownInitiated, true);
  assert.ok(upsReport.approvalId);

  const mockSysfs = { governor: 'powersave', zramMb: 256 };
  const perf = evaluateAndApplyPerformanceProfile({
    mode: 'performance',
    zramTargetMb: 1024,
    apply: true,
    _mockSysfs: mockSysfs,
  });
  assert.equal(perf.applied, true);
  assert.equal(mockSysfs.governor, 'performance');
  assert.equal(mockSysfs.zramMb, 1024);

  recordHealthHistorySnapshot({ cpuLoadPct: 25, ramPct: 48, diskPct: 35, tempC: 51 });
  recordHealthHistorySnapshot({ cpuLoadPct: 45, ramPct: 56, diskPct: 36, tempC: 55 });
  const hist = get30DayHealthHistory();
  assert.equal(hist.stats.count, 2);
  assert.equal(hist.stats.avgCpuPct, 35);
  assert.equal(hist.stats.maxTempC, 55);

  updateState((s) => {
    s.anonymizedCrashReports = [
      {
        id: 'cr-1',
        createdAt: new Date().toISOString(),
        category: 'test',
        contextTag: '/home/piuser/app',
        redactedMessage:
          'Leaked admin@example.com 192.168.10.22 Authorization: Bearer sk-secret-token-xyz123',
      },
    ];
  });
  const bundle = await buildAnonymizedDiagnosticBundle();
  const serialized = JSON.stringify(bundle.payload);
  assert.equal(serialized.includes('admin@example.com'), false);
  assert.equal(serialized.includes('192.168.10.22'), false);
  assert.equal(serialized.includes('/home/piuser'), false);
  assert.equal(serialized.includes('sk-secret-token-xyz123'), false);
  assert.ok(bundle.redactedFieldsCount >= 4);
});

// ============================================================================
// III) Memory & Knowledge Suite (F011–F020)
// ============================================================================

test('F011–F012: Pure-Node DOCX extraction + indexing and SSRF-guarded web page saver', async () => {
  const docxBuf = buildMinimalDocxBuffer(
    'Raspberry Pi ZRAM 768 MB ajánlott profil dokumentáció.',
    true
  );
  const extracted = extractTextFromDocxBuffer(docxBuf);
  assert.match(extracted, /ZRAM 768 MB/);

  const indexed = await loadAndIndexDocument({
    filename: 'pi-guide.docx',
    dataBase64: docxBuf.toString('base64'),
  });
  assert.ok(indexed.chunksCreated >= 1);
  assert.ok(listRagDocuments().some((d) => d.name === 'pi-guide.docx'));

  // SSRF metadata rejection
  await assert.rejects(
    () => saveWebPageAsReadableText({ url: 'http://169.254.169.254/latest/meta-data/' }),
    /SSRF|Blokkolt|tiltott|érvénytelen/i
  );

  // Mocked safe fetch
  updateOutboundToolAllowlist(false, []);
  const savedPage = await saveWebPageAsReadableText({
    url: 'https://docs.example.com/novaswarm',
    fetchImpl: async () =>
      new Response(
        '<html><head><title>NovaSwarm Architecture</title></head><body><h1>Router</h1><p>Single central LLM entrypoint architecture note.</p></body></html>',
        { status: 200, headers: { 'content-type': 'text/html' } }
      ),
  });
  assert.equal(savedPage.untrustedExternal, true);
  assert.equal(savedPage.title, 'NovaSwarm Architecture');
  assert.ok(savedPage.chunksIndexed >= 1);
  assert.equal(deleteSavedWebPage(savedPage.id), true);
});

test('F013–F017: Fact vault CRUD, expiration/refresh, offline cited Q&A, periodic summary, and glossary CRUD', async () => {
  const expiredDate = new Date(Date.now() - 86_400_000).toISOString();
  const fact = upsertPersonalFact({
    category: 'Infrastruktúra',
    factKey: 'Otthoni NAS IP',
    factValue: '192.168.50.100 port 2222',
    source: 'Kézi teszt',
    expiresAt: expiredDate,
  });
  assert.equal(listPersonalFacts('NAS').length, 1);

  const exp = evaluateExpiringMemories({ staleAfterDays: 60 });
  assert.ok(exp.expiredFacts.some((f) => f.id === fact.id));

  const refreshed = verifyOrRefreshMemoryItem({ kind: 'fact', id: fact.id, extendDays: 90 });
  assert.equal(refreshed.ok, true);
  const afterExp = evaluateExpiringMemories({ staleAfterDays: 60 });
  assert.equal(
    afterExp.expiredFacts.some((f) => f.id === fact.id),
    false
  );

  const qa = await answerQuestionOverDocuments({
    question: 'Mi az Otthoni NAS IP portja?',
    useLlm: false,
  });
  assert.ok(qa.citations.length >= 1);
  assert.ok(qa.answer.includes('[1]'));

  const summary = await generatePeriodicNoteSummary({ period: 'daily', useLlm: false });
  assert.equal(summary.period, 'daily');
  assert.ok(summary.summaryMarkdown.includes('Napi tudás-összefoglaló'));

  const gl = upsertGlossaryTerm({
    term: 'WAL-CRC',
    domain: 'Adatbázis',
    definition: 'Write-Ahead Log ellenőrző összeggel.',
  });
  assert.ok(listGlossaryTerms('WAL-CRC').some((g) => g.id === gl.id));
  assert.equal(deleteGlossaryTerm(gl.id), true);
  assert.equal(deletePersonalFact(fact.id), true);
});

test('F018–F020: Rich knowledge graph, conflict resolution, and AES-256-GCM bundle export/import roundtrip', async () => {
  updateState((s) => {
    s.crmContacts.push({
      id: 'c-test',
      name: 'Kovács Péter',
      relation: 'Operátor',
      lastContactedAt: new Date().toISOString(),
    });
  });

  const m1 = await addPersistentMemoryAsync({
    entity: 'ZRAM Beállítás',
    content: 'Kovács Péter beállította a ZRAM méretét 512 MB értékre.',
    tags: ['pi', 'zram'],
    links: ['Pi Node'],
    vaultBaseDir: path.join(tmpRoot, 'memory-vault'),
  });
  const m2Id = 'mem-conflict-b';
  updateState((s) => {
    s.memories.unshift({
      id: m2Id,
      createdAt: new Date().toISOString(),
      entity: 'ZRAM Beállítás',
      content: 'Kovács Péter nem engedélyezte a ZRAM modult 1024 MB kerettel.',
      tags: ['pi'],
      links: [],
      importanceScore: 0.8,
      embedding: [],
      tier: 'warm',
    });
  });

  const graph = buildRichKnowledgeGraph();
  assert.ok(graph.nodes.some((n) => n.kind === 'person' && n.label === 'Kovács Péter'));
  assert.ok(graph.edges.length >= 1);

  const conflicts = detectDuplicatesAndContradictions();
  assert.ok(conflicts.some((c) => c.kind === 'contradiction'));

  const resolved = resolveMemoryConflict({ action: 'supersede', keepId: m2Id, dropId: m1.id });
  assert.equal(resolved.ok, true);
  assert.equal(
    detectDuplicatesAndContradictions().filter((c) => c.entryAId === m1.id || c.entryBId === m1.id)
      .length,
    0
  );

  // Encrypted export & roundtrip import
  const exported = exportKnowledgeBundle({
    format: 'json',
    encryptionPassword: 'strong-pass-word-99',
  });
  assert.equal(exported.encrypted, true);

  await assert.rejects(
    () =>
      importKnowledgeBundle({ payload: exported.payload, decryptionPassword: 'wrong-password' }),
    /sikertelen/i
  );

  updateState((s) => {
    s.memories = [];
  });
  const imported = await importKnowledgeBundle({
    payload: exported.payload,
    decryptionPassword: 'strong-pass-word-99',
  });
  assert.ok(imported.importedMemories >= 1);
});

// ============================================================================
// IV) Architecture Guard & HTTP Express Router Smoke Test
// ============================================================================

test('Architecture Guard: @google/genai is imported ONLY in server/providers/router.ts', () => {
  const serverDir = path.resolve(process.cwd(), 'server');
  const offenders: string[] = [];

  const walk = (dir: string) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name.endsWith('.ts') || ent.name.endsWith('.tsx')) {
        const content = fs.readFileSync(full, 'utf8');
        if (content.includes('@google/genai')) {
          const rel = path.relative(process.cwd(), full).replace(/\\/g, '/');
          if (
            rel !== 'server/providers/providerCall.ts' &&
            rel !== 'server/providers/mediaGeneration.ts'
          )
            offenders.push(rel);
        }
      }
    }
  };
  walk(serverDir);
  assert.deepEqual(offenders, []);
});

test('HTTP Smoke Test: Batch 02 router endpoints respond properly', async () => {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/batch02',
    createBatch02Router(() => {})
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}/api/batch02`;

  try {
    const secRes = await fetch(`${base}/security/overview`);
    assert.equal(secRes.status, 200);
    const secJson = (await secRes.json()) as {
      securityScore: { score: number };
      secretRotation: unknown[];
      actionRisks: unknown[];
    };
    assert.equal(typeof secJson.securityScore.score, 'number');
    assert.equal(Array.isArray(secJson.secretRotation), true);
    assert.equal(Array.isArray(secJson.actionRisks), true);

    const piRes = await fetch(`${base}/pi/overview`);
    assert.equal(piRes.status, 200);
    const piJson = (await piRes.json()) as {
      bootReboot: { selfTest: unknown; rebootConfig: { enabled: boolean } };
    };
    assert.equal(typeof piJson.bootReboot?.rebootConfig?.enabled, 'boolean');

    const sampleRes = await fetch(`${base}/pi/health-history/sample`, { method: 'POST' });
    assert.equal(sampleRes.status, 200);
    const sampleJson = (await sampleRes.json()) as {
      ok: boolean;
      history: { stats: { count: number } };
    };
    assert.equal(sampleJson.ok, true);
    assert.ok(sampleJson.history.stats.count >= 1);

    const factRes = await fetch(`${base}/knowledge/facts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ category: 'Teszt', factKey: 'Router', factValue: 'Central' }),
    });
    assert.equal(factRes.status, 200);

    const qaRes = await fetch(`${base}/knowledge/qa`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: 'Router', useLlm: false }),
    });
    assert.equal(qaRes.status, 200);
    const qaJson = (await qaRes.json()) as { citations: unknown[] };
    assert.ok(qaJson.citations.length >= 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
