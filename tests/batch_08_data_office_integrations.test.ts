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
  askQuestionAboutDataset,
  cleanDatasetRows,
  deleteDataKpiCard,
  detectTimeSeriesAnomalies,
  executeSqlQuerySafe,
  exportDatasetToFormat,
  forecastTimeSeriesTrend,
  generateSafeChartSvg,
  generateScheduledDataReport,
  ingestAndProfileDataset,
  sanitizeCsvFormulaCell,
  syncDataConnector,
  upsertDataConnector,
  upsertDataKpiCard,
} from '../server/data/dataAnalyticsSuite';
import {
  callHomeAssistantServiceGuarded,
  fetchDnsFilterStats,
  ingestMqttTopicMessage,
  listHomeAssistantEntities,
  listMediaServerSessions,
  listWebdavFiles,
  matchMqttTopicPattern,
  parseIcsEvents,
  parsePrometheusExposition,
  parseWebdavPropfindXml,
  pauseDnsFilterBlocking,
  requestZigbeePermitJoin,
  scrapeMonitoringTarget,
  searchImmichAssets,
  searchPaperlessDocuments,
  syncCaldavOrIcsFeed,
  syncOrListZigbeeDevices,
  triggerMediaLibraryScan,
  upsertIntegrationEndpoint,
  upsertMqttTriggerBinding,
} from '../server/integrations/externalIntegrationsSuite';
import {
  archiveLocalDocument,
  buildPdfFromText,
  compareDocumentsDiff,
  computeEan13CheckDigit,
  createNoteFromTemplate,
  decodeBarcodeOrQrPayload,
  fillDocumentTemplate,
  generateBarcodeOrQr,
  maskPersonalDataForExport,
  mergePdfBase64List,
  preparePdfForSignature,
  rewriteLetterStyle,
  runOrPreviewFolderRule,
  searchArchivedDocuments,
  splitPdfByPageRange,
  summarizeLongDocument,
  upsertDocumentTemplate,
} from '../server/office/documentOfficeSuite';
import { listFeatureFlags } from '../server/platform/pluginManager';
import { createApiRouter } from '../server/routes/api';
import { createBatch08Router } from '../server/routes/dataDocsTestingRouter';
import { closeWalDatabaseForTests, getWalDatabase } from '../server/state/sqliteWal';
import {
  createInitialState,
  getState,
  resetInMemoryStateForTests,
  updateState,
} from '../server/state/store';

const execFileAsync = promisify(execFile);

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-b08-test-'));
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

beforeEach(() => {
  closeWalDatabaseForTests();
  for (const name of fs.readdirSync(tmpRoot)) {
    fs.rmSync(path.join(tmpRoot, name), { recursive: true, force: true });
  }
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
// S) ADAT & ELEMZÉS (F181–F190)
// ============================================================================
test('F181-F190 Data & Analytics: CSV/XML parse, safe SVG, read-only SQLite, cleaner, reports, anomalies, KPIs, injection-safe export, forecast, Vault connectors', async () => {
  // F181: CSV + SpreadsheetML XML parse + offline Q&A
  const csvDs = ingestAndProfileDataset({
    name: 'Havi Bevétel',
    content: 'honap,bevetel,koltseg\nJan,1200,400\nFeb,1500,500\nMar,1800,450\nFeb,1500,500',
    format: 'csv',
  });
  assert.equal(csvDs.rowCount, 4);
  assert.deepEqual(csvDs.columns, ['honap', 'bevetel', 'koltseg']);
  const revCol = csvDs.profiles.find((p) => p.name === 'bevetel');
  assert.equal(revCol?.inferredType, 'number');
  assert.equal(revCol?.sum, 6000);

  const xmlDs = ingestAndProfileDataset({
    name: 'XML Tábla',
    format: 'spreadsheetml',
    content:
      '<Workbook><Worksheet><Table><Row><Cell><Data>Nev</Data></Cell><Cell><Data>Ertek</Data></Cell></Row><Row><Cell><Data>Alpha</Data></Cell><Cell><Data>42</Data></Cell></Row></Table></Worksheet></Workbook>',
  });
  assert.equal(xmlDs.rowCount, 1);
  assert.equal(xmlDs.columns[0], 'Nev');

  const qa = await askQuestionAboutDataset({
    datasetId: csvDs.id,
    question: 'Mi az atlagos bevetel?',
    useAi: true, // dataCloudAiAllowed alapból false -> deterministic offline elemzés
  });
  assert.equal(qa.usedAi, false);
  assert.match(qa.answer, /1500|4 sor/);

  // F182: Biztonságos SVG grafikon (XSS escape + nincs <script>)
  for (const chartType of ['bar', 'line', 'area', 'scatter'] as const) {
    const { preset, svgXml } = generateSafeChartSvg({
      title: 'Teszt <script>alert(1)</script> Grafikon',
      chartType,
      points: [
        { label: 'Hét 1 <x>', value: 10 },
        { label: 'Hét 2', value: 25 },
        { label: 'Hét 3', value: 18 },
      ],
      datasetId: csvDs.id,
    });
    assert.ok(preset);
    assert.equal(preset.chartType, chartType);
    assert.equal(/<script/i.test(svgXml), false);
    assert.match(svgXml, /&lt;script&gt;/);
    const decodedSvg = Buffer.from(preset.svgBase64, 'base64').toString('utf8');
    assert.equal(/<script/i.test(decodedSvg), false);
  }

  // F183: SQLite csak olvasható védelem (DROP/INSERT/ATTACH tiltva, SELECT/WITH/PRAGMA engedve)
  const blockedDrop = executeSqlQuerySafe('DROP TABLE audit_log;');
  assert.equal(blockedDrop.blocked, true);
  assert.match(blockedDrop.error || '', /csak olvasható/i);

  const blockedAttach = executeSqlQuerySafe('SELECT 1; ATTACH DATABASE "/tmp/x.db" AS x;');
  assert.equal(blockedAttach.blocked, true);

  const okSelect = executeSqlQuerySafe("SELECT name FROM sqlite_master WHERE type='table' LIMIT 5");
  assert.equal(okSelect.blocked, false);
  assert.ok(okSelect.rowCount >= 1);

  const okWith = executeSqlQuerySafe(
    'WITH nums AS (SELECT 1 AS n UNION ALL SELECT 2) SELECT n FROM nums'
  );
  assert.equal(okWith.blocked, false);
  assert.equal(okWith.rowCount, 2);

  // F184: Adattisztítás + duplikátum-szűrés + szám/dátum normalizálás
  const dirtyDs = ingestAndProfileDataset({
    name: 'Piszkos Adat',
    format: 'csv',
    content: 'datum,osszeg\n2026.05.01., 1 250 Ft \n2026.05.01.,1 250 Ft\n,\n2026/05/02,2500',
  });
  const cleaned = cleanDatasetRows({
    datasetId: dirtyDs.id,
    trimWhitespace: true,
    dropEmptyRows: true,
    deduplicate: true,
    normalizeNumbers: true,
    normalizeDates: true,
    applyToDataset: true,
  });
  assert.equal(cleaned.beforeRowCount, 3);
  assert.equal(cleaned.afterRowCount, 2);
  assert.equal(cleaned.removedDuplicates, 1);
  assert.ok(cleaned.normalizedCells >= 2);

  // F185: Ütemezett riport generátor
  const repMd = generateScheduledDataReport({
    title: 'Heti Riport',
    sourceKind: 'dataset',
    sourceRef: csvDs.id,
    format: 'markdown',
    cadence: 'weekly',
  });
  assert.match(repMd.lastOutput, /# Heti Riport/);

  const repHtml = generateScheduledDataReport({
    title: 'HTML Riport <img onerror=x>',
    sourceKind: 'kpi',
    sourceRef: 'default',
    format: 'html',
  });
  assert.match(repHtml.lastOutput, /&lt;img onerror=x&gt;/);

  // F186: Idősor anomália-észlelés (Z-score + gördülő átlag)
  const anom = detectTimeSeriesAnomalies({
    values: [100, 102, 99, 101, 103, 98, 290, 100],
    labels: ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7', 'H8'],
    zThreshold: 1.9,
  });
  assert.equal(anom.anomalies.length, 1);
  assert.equal(anom.anomalies[0].label, 'H7');
  assert.equal(anom.anomalies[0].direction, 'spike');

  // F187: KPI kártya kezelése + törlése
  const kpi = upsertDataKpiCard({
    title: 'Havi Árbevétel',
    valueText: '2 450 000 Ft',
    deltaText: '+18%',
    trend: 'up',
    pinnedToToday: true,
  });
  assert.ok(getState().dataKpiCards?.some((k) => k.id === kpi.id));
  assert.equal(deleteDataKpiCard(kpi.id), true);

  // F188: CSV formula-injekció elleni export védelem
  assert.equal(sanitizeCsvFormulaCell('=CMD("calc")'), '\'=CMD("calc")');
  assert.equal(sanitizeCsvFormulaCell('+1+1'), "'+1+1");
  assert.equal(sanitizeCsvFormulaCell('-2+3'), "'-2+3");
  assert.equal(sanitizeCsvFormulaCell('@SUM(A1)'), "'@SUM(A1)");

  const injDs = ingestAndProfileDataset({
    name: 'Formula Teszt',
    format: 'csv',
    content: 'nev,keplet\nTeszt,"=HYPERLINK(""http://evil"")"',
  });
  const exportedCsv = exportDatasetToFormat({ datasetId: injDs.id, format: 'csv' });
  assert.match(exportedCsv.content, /'=HYPERLINK/);
  const exportedJson = exportDatasetToFormat({ datasetId: injDs.id, format: 'json' });
  assert.equal(JSON.parse(exportedJson.content).length, 1);

  // F189: Trend-előrejelzés (lineáris regresszió + EMA)
  const fc = forecastTimeSeriesTrend({ values: [10, 20, 30, 40, 50], horizon: 2 });
  assert.equal(fc.trendDirection, 'up');
  assert.ok(fc.rSquared > 0.99);
  assert.equal(fc.forecast.length, 2);
  assert.ok(Math.abs(fc.forecast[0].linearValue - 60) < 0.01);

  // F190: Vault-védett adatcsatlakozó + SSRF + allowlist + plaintext szivárgás tiltás
  const ssrfConn = upsertDataConnector({
    name: 'Metadata SSRF',
    kind: 'rest_json',
    endpointUrl: 'http://169.254.169.254/latest/meta-data/',
    secretToken: 'top-secret-token-xyz-1234',
  });
  assert.equal(ssrfConn.hasSecret, true);
  assert.equal(ssrfConn.untrustedExternal, true);
  // Plaintext token NEM szerepelhet az állapotfájlban!
  const persistedJson = JSON.stringify(getState());
  assert.equal(persistedJson.includes('top-secret-token-xyz-1234'), false);

  const ssrfResult = await syncDataConnector(ssrfConn.id);
  assert.equal(ssrfResult.connector.lastStatus, 'ssrf_blocked');

  // Allowlist-engedett csatlakozó mockolt fetch-csel
  updateState((st) => {
    st.settings.outboundToolAllowlistEnabled = true;
    st.settings.outboundToolAllowlist = ['api.example.com'];
  });
  const okConn = upsertDataConnector({
    name: 'Allowlist CSV',
    kind: 'csv_url',
    endpointUrl: 'https://api.example.com/metrics.csv',
    secretToken: 'vault-only-csv-bearer-9999',
  });
  let capturedAuth = '';
  const syncOk = await syncDataConnector(okConn.id, async (_url, init) => {
    const headers = (init?.headers || {}) as Record<string, string>;
    capturedAuth = headers.Authorization || '';
    return new Response('id,val\n1,10\n2,20', { status: 200 });
  });
  assert.equal(capturedAuth, 'Bearer vault-only-csv-bearer-9999');
  assert.equal(syncOk.connector.lastStatus, 'ok');
  assert.equal(syncOk.dataset?.rowCount, 2);
});

// ============================================================================
// T) DOKUMENTUMOK & IRODAI MŰHELY (F191–F200)
// ============================================================================
test('F191-F200 Documents & Office: %PDF-1.4 build/merge/split/sign, templates, letters, summarizer, LCS diff, HU PII redaction, workspace folder organizer, SHA-256 archive, QR/EAN-13, notes', async () => {
  // F191: Tiszta Node %PDF-1.4 építés, összefűzés, vágás és aláírás-előkészítés
  const longLines = Array.from(
    { length: 45 },
    (_, i) => `Sor ${i + 1}: Hitelesitett irodai tartalom`
  ).join('\n');
  const pdf1 = buildPdfFromText('Szerződés 1', longLines);
  assert.equal(pdf1.pageCount, 2);
  assert.equal(Buffer.from(pdf1.pdfBase64, 'base64').subarray(0, 8).toString('utf8'), '%PDF-1.4');

  const pdf2 = buildPdfFromText('Melléklet 2', 'Masodik dokumentum elso oldala.');
  const merged = mergePdfBase64List('Egyesített PDF', [pdf1.pdfBase64, pdf2.pdfBase64]);
  assert.equal(merged.pageCount, 3);

  const split = splitPdfByPageRange({
    title: 'Kivágott',
    pdfBase64: merged.pdfBase64,
    fromPage: 2,
    toPage: 3,
  });
  assert.equal(split.pageCount, 2);

  const signed = preparePdfForSignature({
    title: 'Megállapodás',
    pdfBase64: pdf2.pdfBase64,
    signerName: 'Kovács János',
    signatureRole: 'Ügyvezető',
  });
  assert.equal(signed.pageCount, 2);
  assert.equal(signed.operation, 'sign_prep');

  // F192: Dokumentum-sablon kitöltés + CRM autofill + PDF export
  const tpl = upsertDocumentTemplate({
    name: 'Meghatalmazás teszt',
    category: 'contract',
    bodyMarkdown: 'Alulírott {{clientName}} ({{company}}) adószám: {{taxId}}, e-mail: {{email}}.',
  });
  updateState((st) => {
    st.crmContacts = [
      {
        id: 'crm-1',
        name: 'Nagy Éva',
        company: 'Alfa Kft.',
        taxId: '12345678-2-42',
        email: 'eva@alfa.hu',
        relation: 'Ügyfél',
        lastContactedAt: new Date().toISOString(),
      },
    ];
  });
  const filled = fillDocumentTemplate({
    templateId: tpl.id,
    values: {},
    clientId: 'crm-1',
    outputFormat: 'pdf',
  });
  assert.match(filled.renderedText, /Nagy Éva \(Alfa Kft\.\) adószám: 12345678-2-42/);
  assert.ok(filled.pdfJob);
  assert.equal(
    Buffer.from(filled.pdfJob!.pdfBase64, 'base64').subarray(0, 8).toString('utf8'),
    '%PDF-1.4'
  );

  // F193: Levél-stílus átfogalmazó
  const draft = await rewriteLetterStyle({
    recipient: 'Ügyfél Kft.',
    subject: 'Árajánlat',
    tone: 'formal',
    originalText: 'Küldöm a friss árajánlatot a szoftverre.',
    useAi: false,
  });
  assert.match(draft.rewrittenText, /Tisztelt Ügyfél Kft\.!/);

  // F194: Dokumentum összefoglaló
  const sum = await summarizeLongDocument({
    title: 'Szabályzat',
    text: 'Első fontos bekezdés a 2026-os üzemeltetési szabályokról és határidőkről.\nMásodik részletes pont az adatvédelmi követelményekről és a Vault titkosításról.\nHarmadik pont a mentési ütemezésről.',
    maxBullets: 2,
    useAi: false,
  });
  assert.match(sum.summaryText, /^- /m);

  // F195: LCS dokumentum diff
  const diff = compareDocumentsDiff({
    title: 'Változás',
    textA: 'Első sor\nRégi második sor\nHarmadik sor',
    textB: 'Első sor\nÚj második sor\nHarmadik sor\nNegyedik sor',
  });
  assert.equal(diff.addedLines, 2);
  assert.equal(diff.removedLines, 1);
  assert.equal(diff.unchangedLines, 2);

  // F196: Magyar PII (TAJ, Adóazonosító, IBAN, Email, Telefon, IPv4, Titkok) maszkolás
  const piiRes = maskPersonalDataForExport(
    'TAJ: 123 456 789, Adóazonosító: 8345678901, IBAN: HU42117730161111000000000000, Email: teszt@ceg.hu, Tel: +36 30 555 4433, IP: 192.168.10.22, Kulcs: sk-secretapikey9876543210abcdef'
  );
  assert.ok(piiRes.counts.taj >= 1);
  assert.ok(piiRes.counts.adoazonosito >= 1);
  assert.ok(piiRes.counts.iban >= 1);
  assert.ok(piiRes.counts.email >= 1);
  assert.ok(piiRes.counts.phone >= 1);
  assert.ok(piiRes.counts.ipv4 >= 1);
  assert.ok(piiRes.counts.secrets >= 1);
  assert.equal(piiRes.maskedText.includes('8345678901'), false);
  assert.equal(piiRes.maskedText.includes('teszt@ceg.hu'), false);

  // F197: Munkaterületre korlátozott mappa-rendező (.. traversal blokkolva + dryRun alapból true)
  assert.throws(
    () =>
      runOrPreviewFolderRule({
        name: 'Traversal Kísérlet',
        relativeTargetDir: '../../etc',
        extensions: ['.conf'],
        destinationSubdir: 'out',
        workspaceRoot: tmpRoot,
      }),
    /Biztonsági hiba/
  );
  assert.throws(
    () =>
      runOrPreviewFolderRule({
        name: 'Dest Traversal',
        relativeTargetDir: '.',
        extensions: ['.txt'],
        destinationSubdir: '../outside',
        workspaceRoot: tmpRoot,
      }),
    /Biztonsági hiba/
  );

  const inboxDir = path.join(tmpRoot, 'inbox');
  fs.mkdirSync(inboxDir, { recursive: true });
  fs.writeFileSync(path.join(inboxDir, 'szamla_2026.pdf'), 'dummy pdf');
  fs.writeFileSync(path.join(inboxDir, 'jegyzet.txt'), 'dummy txt');

  const dryPreview = runOrPreviewFolderRule({
    name: 'Számla Dry-Run',
    relativeTargetDir: 'inbox',
    extensions: ['.pdf'],
    keywordFilter: 'szamla',
    destinationSubdir: 'szamlak',
    dryRun: true,
    workspaceRoot: tmpRoot,
  });
  assert.equal(dryPreview.dryRun, true);
  assert.equal(dryPreview.plannedMoves.length, 1);
  assert.equal(dryPreview.movedCount, 0);
  assert.equal(fs.existsSync(path.join(inboxDir, 'szamla_2026.pdf')), true);

  const realMove = runOrPreviewFolderRule({
    name: 'Számla Áthelyezés',
    relativeTargetDir: 'inbox',
    extensions: ['.pdf'],
    keywordFilter: 'szamla',
    destinationSubdir: 'szamlak',
    dryRun: false,
    workspaceRoot: tmpRoot,
  });
  assert.equal(realMove.movedCount, 1);
  assert.equal(fs.existsSync(path.join(inboxDir, 'szamlak', 'szamla_2026.pdf')), true);

  // F198: SHA-256 helyi archívum + snippet keresés
  const arch = archiveLocalDocument({
    title: 'Szerver Garancia 2026',
    category: 'Garancia',
    tags: ['garancia', 'szerver'],
    contentText: 'A Raspberry Pi csomópont garanciális dokumentuma, ügyfél: teszt@pelda.hu.',
  });
  assert.equal(arch.sha256.length, 64);
  assert.match(arch.redactedPreview || '', /\[MASK_EMAIL\]/);
  const hits = searchArchivedDocuments('garanciális', 'garancia');
  assert.equal(hits.length, 1);
  assert.match(hits[0].snippet, /garanciális/);

  // F199: QR / EAN-13 / Code128 SVG + EAN-13 mod-10 & WIFI/VCARD dekóder (zero <script>)
  assert.equal(computeEan13CheckDigit('599123456789'), '4');
  const qr = generateBarcodeOrQr({
    kind: 'qr',
    payload: 'WIFI:T:WPA;S:Otthon<script>;P:Titok123;;',
  });
  const qrSvg = Buffer.from(qr.svgBase64, 'base64').toString('utf8');
  assert.equal(/<script/i.test(qrSvg), false);
  assert.equal(qr.parsedKind, 'wifi');

  const ean = generateBarcodeOrQr({ kind: 'ean13', payload: '599123456789' });
  assert.equal(ean.payload, '5991234567894');
  assert.equal(ean.checksumValid, true);
  assert.equal(decodeBarcodeOrQrPayload('5991234567899').checksumValid, false);

  const vc = decodeBarcodeOrQrPayload(
    'BEGIN:VCARD\nFN:Teszt Elek\nTEL:+36201112233\nEMAIL:elek@hu.hu\nEND:VCARD'
  );
  assert.equal(vc.parsedKind, 'vcard');
  assert.equal(vc.parsedFields.fn, 'Teszt Elek');

  // F200: Jegyzet-sablonok + napi napló fűzés
  const note = createNoteFromTemplate({
    kind: 'meeting',
    title: 'Sprint Tervező',
    participants: 'Anna, Béla',
    saveToDailyJournal: true,
  });
  assert.match(note.renderedMarkdown, /# Megbeszélés: Sprint Tervező/);
  assert.equal((getState().dailyJournals || []).length, 1);
});

// ============================================================================
// W) KÜLSŐ INTEGRÁCIÓK HUB (F221–F230)
// ============================================================================
test('F221-F230 Integrations Hub: Vault secrets, SSRF guard, HA approval guard, MQTT +/# matcher, Zigbee 1..254s limit, ICS, WebDAV .. block, Immich, Paperless PII, Media, DNS, Prometheus', async () => {
  // SSRF tiltás végpont regisztrációnál
  await assert.rejects(
    () =>
      upsertIntegrationEndpoint({
        kind: 'home_assistant',
        name: 'Tiltott Metadata',
        baseUrl: 'http://169.254.169.254/',
        secret: 'ha-token-never-plaintext-7777',
      }),
    /SSRF|Tiltott|privát|metaadat|lokális/i
  );

  // Allowlist + Vault titokmentés
  updateState((st) => {
    st.settings.outboundToolAllowlistEnabled = true;
    st.settings.outboundToolAllowlist = [
      'ha.example.com',
      'webdav.example.com',
      'prom.example.com',
    ];
  });
  const haEp = await upsertIntegrationEndpoint({
    kind: 'home_assistant',
    name: 'Otthon HA',
    baseUrl: 'https://ha.example.com',
    secret: 'ha-long-lived-vault-token-8888',
    readOnlyDefault: true,
  });
  assert.equal(haEp.hasSecret, true);
  assert.equal(haEp.vaultSecretKey, `integ_home_assistant_${haEp.id}`);
  assert.equal(JSON.stringify(getState()).includes('ha-long-lived-vault-token-8888'), false);

  // F221: Home Assistant lekérés + dry-run / írásvédelem jóváhagyási kérelem
  const haEntities = await listHomeAssistantEntities(
    { endpointId: haEp.id, domainFilter: 'light' },
    async () =>
      new Response(
        JSON.stringify([
          {
            entity_id: 'light.nappali',
            state: 'on',
            attributes: { friendly_name: 'Nappali lámpa' },
          },
          { entity_id: 'sensor.temp', state: '22.4', attributes: { friendly_name: 'Hőmérő' } },
        ]),
        { status: 200 }
      )
  );
  assert.equal(haEntities.entities.length, 1);
  assert.equal(haEntities.entities[0].entity_id, 'light.nappali');

  const haDry = await callHomeAssistantServiceGuarded({
    endpointId: haEp.id,
    domain: 'light',
    service: 'toggle',
    entityId: 'light.nappali',
    dryRun: true,
  });
  assert.equal(haDry.dryRun, true);
  assert.equal(haDry.executed, false);

  const haBlockedWrite = await callHomeAssistantServiceGuarded({
    endpointId: haEp.id,
    domain: 'light',
    service: 'toggle',
    entityId: 'light.nappali',
    dryRun: false,
  });
  assert.equal(haBlockedWrite.executed, false);
  assert.equal(haBlockedWrite.approvalRequired, true);
  assert.ok((getState().approvals || []).length >= 1);

  // F222: MQTT +/# wildcard matcher + trigger + untrustedExternal jelzés
  assert.equal(matchMqttTopicPattern('home/+/temp', 'home/nappali/temp'), true);
  assert.equal(matchMqttTopicPattern('home/+/temp', 'home/nappali/humidity'), false);
  assert.equal(matchMqttTopicPattern('home/#', 'home/gephaz/pi/cpu/temp'), true);
  assert.equal(matchMqttTopicPattern('garage/#', 'home/gephaz/temp'), false);

  upsertMqttTriggerBinding({
    name: 'Pi Hőriasztás',
    topicPattern: 'home/+/temp',
    payloadContains: '82',
    targetRuleName: 'Telegram Hőmérséklet Riasztás',
  });
  const mqttIn = ingestMqttTopicMessage({ topic: 'home/nappali/temp', payload: '{"temp":82.5}' });
  assert.equal(mqttIn.message.untrustedExternal, true);
  assert.equal(mqttIn.triggeredBindings.length, 1);

  // F223: Zigbee2MQTT lista + 1..254s permit_join korlát
  await assert.rejects(() => requestZigbeePermitJoin({ seconds: 300, dryRun: true }), /1–254/);
  const zbOk = await requestZigbeePermitJoin({ seconds: 60, dryRun: true });
  assert.equal(zbOk.allowed, true);
  assert.equal(zbOk.dryRun, true);
  const zbList = await syncOrListZigbeeDevices(
    undefined,
    async () => new Response('[]', { status: 503 })
  );
  assert.equal(zbList.offlineFallback, true);

  // F224: CalDAV / ICS parser (OAuth nélkül)
  const parsedIcs = parseIcsEvents(
    'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:ev-1\r\nSUMMARY:Csapat egyeztetes\r\nDTSTART:20260515T090000Z\r\nLOCATION:Budapest\r\nEND:VEVENT\r\nEND:VCALENDAR'
  );
  assert.equal(parsedIcs.length, 1);
  assert.equal(parsedIcs[0].untrustedExternal, true);
  const syncedIcs = await syncCaldavOrIcsFeed({
    icsText:
      'BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Szerviz\nDTSTART:20260601T100000Z\nEND:VEVENT\nEND:VCALENDAR',
  });
  assert.equal(syncedIcs.events.length, 1);

  // F225: Nextcloud / WebDAV PROPFIND XML + `..` traversal tiltás
  await assert.rejects(
    () => listWebdavFiles({ remotePath: '/remote.php/../etc/passwd' }),
    /Biztonsági hiba/
  );
  const wdItems = parseWebdavPropfindXml(
    '<d:multistatus xmlns:d="DAV:"><d:response><d:href>/files/riport.pdf</d:href><d:propstat><d:prop><d:displayname>riport.pdf</d:displayname><d:getcontentlength>4096</d:getcontentlength></d:prop></d:propstat></d:response></d:multistatus>'
  );
  assert.equal(wdItems.length, 1);
  assert.equal(wdItems[0].sizeBytes, 4096);

  // F226: Immich / Photoprism kereső (offline cache fallback)
  updateState((st) => {
    st.immichAssets = [
      {
        id: 'img-1',
        fileName: 'balaton_2026.jpg',
        albumName: 'Nyár',
        smartTags: ['tó', 'naplemente'],
        takenAt: '2026-07-01',
        assetType: 'image',
      },
    ];
  });
  const imm = await searchImmichAssets({ query: 'balaton' });
  assert.equal(imm.offlineFallback, true);
  assert.equal(imm.assets.length, 1);

  // F227: Paperless-ngx OCR kereső automatikus HU PII maszkolással
  const plRes = await searchPaperlessDocuments({
    sampleDocs: [
      {
        title: 'Bérleti szerződés',
        correspondent: 'Bérlő Kft.',
        tags: ['szerződés'],
        content: 'Ügyfél TAJ: 111 222 333, e-mail: berlo@ceg.hu, adóazonosító: 8112233445.',
      },
    ],
  });
  assert.equal(plRes.documents.length, 1);
  assert.equal(plRes.documents[0].untrustedExternal, true);
  assert.equal(plRes.documents[0].piiRedactedExcerpt.includes('berlo@ceg.hu'), false);
  assert.match(plRes.documents[0].piiRedactedExcerpt, /\[MASK_EMAIL\]/);

  // F228: Plex / Jellyfin sessions + dry-run könyvtár frissítés
  const mediaScan = await triggerMediaLibraryScan({ libraryName: 'Filmek', dryRun: true });
  assert.equal(mediaScan.dryRun, true);
  const mediaSess = await listMediaServerSessions();
  assert.equal(mediaSess.offlineFallback, true);

  // F229: Pi-hole / AdGuard DNS statisztika + timed pause (dryRun)
  const dnsStats = await fetchDnsFilterStats();
  assert.equal(dnsStats.offlineFallback, true);
  const dnsPause = await pauseDnsFilterBlocking({ minutes: 5, dryRun: true });
  assert.match(dnsPause.message, /Dry-run/);

  // F230: Prometheus / Uptime Kuma / Grafana exposition parser + SSRF védett scrape
  const metrics = parsePrometheusExposition(
    '# HELP up Target health\nup{job="pi"} 1\nhttp_requests_total{code="200"} 1234\nup{job="worker"} 0\n'
  );
  assert.equal(metrics.length, 3);
  await assert.rejects(
    () =>
      scrapeMonitoringTarget({
        kind: 'prometheus',
        name: 'Bad Target',
        endpointUrl: 'http://169.254.169.254/metrics',
      }),
    /SSRF|Tiltott|privát|lokális/i
  );
  const monOk = await scrapeMonitoringTarget({
    kind: 'prometheus',
    name: 'Helyi Node',
    endpointUrl: 'https://prom.example.com/metrics',
    sampleMetricsText: 'up{job="node"} 1\nup{job="db"} 0\n',
  });
  assert.equal(monOk.status, 'degraded');
  assert.equal(monOk.activeAlerts, 1);
});

// ============================================================================
// HTTP ROUTER, TAMPER GUARDS, FEATURE FLAGS & CLI PARITY
// ============================================================================
test('Batch 08 Feature Flags, HTTP API routes, settings tamper guards & CLI subcommands', async () => {
  const flags = listFeatureFlags();
  assert.ok(flags.some((f) => f.id === 'data.analyticsSuite'));
  assert.ok(flags.some((f) => f.id === 'office.documentsSuite'));
  assert.ok(flags.some((f) => f.id === 'integrations.externalHub'));

  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createApiRouter(() => {})
  );
  app.use(
    '/api/batch08',
    createBatch08Router(() => {})
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Agent tool hívás NEM kapcsolhatja ki a read-only védelmeket és NEM nyithatja meg az írást
    const tamperRes = await fetch(`${base}/api/settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-novaswarm-tool': 'agent-runtime',
      },
      body: JSON.stringify({
        dataCloudAiAllowed: true,
        sqlReadOnlyEnforced: false,
        integrationsWriteEnabled: true,
      }),
    });
    // Agent tamper attempt is a visible 403, never a silent 200 (90-round audit).
    assert.equal(tamperRes.status, 403);
    assert.equal(getState().settings.dataCloudAiAllowed, false);
    assert.equal(getState().settings.sqlReadOnlyEnforced, true);
    assert.equal(getState().settings.integrationsWriteEnabled, false);

    // 2. /api/batch08/data/datasets + /sql read-only HTTP teszt
    const dsRes = await fetch(`${base}/api/batch08/data/datasets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'HTTP CSV', format: 'csv', content: 'a,b\n1,2\n3,4' }),
    });
    assert.equal(dsRes.status, 201);

    const badSqlRes = await fetch(`${base}/api/batch08/data/sql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql: 'DELETE FROM audit_log;' }),
    });
    assert.equal(badSqlRes.status, 200);
    const badSqlJson = (await badSqlRes.json()) as { ok: boolean; result: { blocked: boolean } };
    assert.equal(badSqlJson.ok, false);
    assert.equal(badSqlJson.result.blocked, true);

    // 3. /api/batch08/office/pdf/build + letöltés (%PDF-1.4) + /barcode
    const pdfRes = await fetch(`${base}/api/batch08/office/pdf/build`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'HTTP PDF Teszt', text: 'Elso sor a PDF-ben.' }),
    });
    assert.equal(pdfRes.status, 201);
    const pdfJson = (await pdfRes.json()) as { job: { id: string } };

    const dlRes = await fetch(`${base}/api/batch08/office/pdf/${pdfJson.job.id}/download`);
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.headers.get('content-type')?.includes('application/pdf'), true);
    const pdfBytes = Buffer.from(await dlRes.arrayBuffer());
    assert.equal(pdfBytes.subarray(0, 8).toString('utf8'), '%PDF-1.4');

    // 4. /api/batch08/integrations/mqtt/message + overview
    const mqttRes = await fetch(`${base}/api/batch08/integrations/mqtt/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'home/kitchen/temp', payload: '21.5' }),
    });
    assert.equal(mqttRes.status, 201);

    const ovRes = await fetch(`${base}/api/batch08/overview`);
    assert.equal(ovRes.status, 200);
    const ovJson = (await ovRes.json()) as {
      ok: boolean;
      dataDatasets: unknown[];
      pdfJobs: unknown[];
      mqttMessages: unknown[];
    };
    assert.equal(ovJson.ok, true);
    assert.equal(ovJson.dataDatasets.length, 1);
    assert.equal(ovJson.pdfJobs.length, 1);
    assert.equal(ovJson.mqttMessages.length, 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // CLI parancsok ellenőrzése (data-query, office-tools, integrations-status)
  const tsxBin = path.resolve(process.cwd(), 'node_modules/.bin/tsx');
  const cliScript = path.resolve(process.cwd(), 'scripts/novaswarm-cli.ts');
  const cliEnv = {
    ...process.env,
    NOVASWARM_DATA_DIR: tmpRoot,
    NOVASWARM_AUDIT_JSONL_PATH: path.join(tmpRoot, 'audit-chain.jsonl'),
  };

  const dataCli = await execFileAsync(
    tsxBin,
    [cliScript, 'data-query', 'SELECT name FROM sqlite_master LIMIT 3'],
    {
      env: cliEnv,
      cwd: process.cwd(),
    }
  );
  assert.match(dataCli.stdout, /SQL eredmény/i);

  const officeCli = await execFileAsync(tsxBin, [cliScript, 'office-tools'], {
    env: cliEnv,
    cwd: process.cwd(),
  });
  assert.match(officeCli.stdout, /Irodai Suite/i);

  const integCli = await execFileAsync(tsxBin, [cliScript, 'integrations-status'], {
    env: cliEnv,
    cwd: process.cwd(),
  });
  assert.match(integCli.stdout, /Integrációk Hub/i);
});
