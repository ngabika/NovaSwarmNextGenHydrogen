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
  syncDataConnector,
  upsertDataConnector,
  upsertDataKpiCard,
} from '../data/dataAnalyticsSuite';
import {
  archiveLocalDocument,
  buildPdfFromText,
  compareDocumentsDiff,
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
} from '../office/documentOfficeSuite';
import {
  callHomeAssistantServiceGuarded,
  fetchDnsFilterStats,
  ingestMqttTopicMessage,
  listHomeAssistantEntities,
  listMediaServerSessions,
  listWebdavFiles,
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
} from '../integrations/externalIntegrationsSuite';
import { extensionNotInstalledAnswer, isExtensionEnabled } from '../core/extensions';
import { getState } from '../state/store';

export function createBatch08Router(
  broadcastEvent: (event: string, data?: unknown) => void
): express.Router {
  const router = express.Router();

  const handleErr = (res: express.Response, err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    const status =
      msg.includes('Biztonsági hiba') || msg.includes('SSRF') || msg.includes('Blokkolva')
        ? 403
        : 400;
    res.status(status).json({ ok: false, error: msg });
  };

  // ============================================================================
  // Overview & State Snapshot
  // ============================================================================
  router.get('/overview', (_req, res) => {
    const st = getState();
    res.json({
      ok: true,
      dataDatasets: st.dataDatasets || [],
      dataChartPresets: st.dataChartPresets || [],
      sqlQueryHistory: st.sqlQueryHistory || [],
      scheduledDataReports: st.scheduledDataReports || [],
      dataKpiCards: st.dataKpiCards || [],
      dataConnectors: st.dataConnectors || [],
      pdfJobs: st.pdfJobs || [],
      documentTemplates: st.documentTemplates || [],
      letterDrafts: st.letterDrafts || [],
      docSummaryDiffs: st.docSummaryDiffs || [],
      archivedDocuments: st.archivedDocuments || [],
      barcodeQrRecords: st.barcodeQrRecords || [],
      noteTemplates: st.noteTemplates || [],
      folderOrgRules: st.folderOrgRules || [],
      integrationEndpoints: st.integrationEndpoints || [],
      mqttMessages: st.mqttMessages || [],
      mqttTriggerBindings: st.mqttTriggerBindings || [],
      zigbeeDevices: st.zigbeeDevices || [],
      caldavEvents: st.caldavEvents || [],
      webdavFiles: st.webdavFiles || [],
      immichAssets: st.immichAssets || [],
      paperlessDocs: st.paperlessDocs || [],
      mediaServerSessions: st.mediaServerSessions || [],
      dnsFilterStats: st.dnsFilterStats,
      monitoringTargets: st.monitoringTargets || [],
    });
  });

  // ============================================================================
  // S) Data & Analytics (F181–F190)
  // ============================================================================
  router.post('/data/datasets', (req, res) => {
    try {
      const body = req.body as {
        name?: string;
        content?: string;
        format?: 'csv' | 'tsv' | 'spreadsheetml' | 'json';
      };
      const dataset = ingestAndProfileDataset({
        name: body.name || 'Adathalmaz',
        content: body.content || '',
        format: body.format,
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, dataset });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/data/datasets/:id/ask', async (req, res) => {
    try {
      const { question, useAi } = req.body as { question?: string; useAi?: boolean };
      const out = await askQuestionAboutDataset({
        datasetId: req.params.id,
        question: question || '',
        useAi,
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/data/charts', (req, res) => {
    try {
      const body = req.body as {
        title?: string;
        chartType?: 'bar' | 'line' | 'area' | 'scatter';
        xLabel?: string;
        yLabel?: string;
        points?: Array<{ label: string; value: number }>;
        datasetId?: string;
      };
      const out = generateSafeChartSvg({
        title: body.title || 'Grafikon',
        chartType: body.chartType || 'bar',
        xLabel: body.xLabel,
        yLabel: body.yLabel,
        points: body.points || [],
        datasetId: body.datasetId,
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/data/sql', (req, res) => {
    try {
      const { sql, allowWrite } = req.body as { sql?: string; allowWrite?: boolean };
      const result = executeSqlQuerySafe(sql || '', { allowWrite });
      broadcastEvent('state:updated');
      res.json({ ok: !result.blocked && !result.error, result });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/data/datasets/:id/clean', (req, res) => {
    try {
      const body = req.body as {
        trimWhitespace?: boolean;
        dropEmptyRows?: boolean;
        deduplicate?: boolean;
        normalizeNumbers?: boolean;
        normalizeDates?: boolean;
        applyToDataset?: boolean;
      };
      const out = cleanDatasetRows({ datasetId: req.params.id, ...body });
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/data/reports', (req, res) => {
    try {
      const body = req.body as {
        title?: string;
        sourceKind?: 'dataset' | 'sql' | 'kpi';
        sourceRef?: string;
        format?: 'markdown' | 'csv' | 'html';
        cadence?: 'daily' | 'weekly' | 'manual';
      };
      const report = generateScheduledDataReport({
        title: body.title || 'Adatriport',
        sourceKind: body.sourceKind || 'kpi',
        sourceRef: body.sourceRef || 'default',
        format: body.format || 'markdown',
        cadence: body.cadence,
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, report });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/data/anomalies', (req, res) => {
    try {
      const body = req.body as {
        values?: number[];
        labels?: string[];
        zThreshold?: number;
        windowSize?: number;
      };
      const analysis = detectTimeSeriesAnomalies({
        values: body.values || [],
        labels: body.labels,
        zThreshold: body.zThreshold,
        windowSize: body.windowSize,
      });
      res.json({ ok: true, analysis });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/data/kpis', (req, res) => {
    try {
      const card = upsertDataKpiCard(req.body || {});
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, kpi: card });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/data/kpis/:id', (req, res) => {
    const removed = deleteDataKpiCard(req.params.id);
    if (removed) broadcastEvent('state:updated');
    res.json({ ok: true, removed });
  });

  router.post('/data/datasets/:id/export', (req, res) => {
    try {
      const { format } = (req.body || {}) as {
        format?: 'csv' | 'json' | 'markdown' | 'html_table' | 'spreadsheetml';
      };
      const out = exportDatasetToFormat({
        datasetId: req.params.id,
        format: format || 'csv',
      });
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/data/forecast', (req, res) => {
    try {
      const { values, horizon, labels } = (req.body || {}) as {
        values?: number[];
        horizon?: number;
        labels?: string[];
      };
      const forecast = forecastTimeSeriesTrend({ values: values || [], horizon, labels });
      res.json({ ok: true, forecast });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/data/connectors', (req, res) => {
    try {
      const connector = upsertDataConnector(req.body || {});
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, connector });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/data/connectors/:id/sync', async (req, res) => {
    try {
      const out = await syncDataConnector(req.params.id);
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // ============================================================================
  // T) Documents & Office (F191–F200)
  // ============================================================================
  router.post('/office/pdf/build', (req, res) => {
    try {
      const { title, text } = (req.body || {}) as { title?: string; text?: string };
      const job = buildPdfFromText(title || 'Dokumentum', text || '');
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, job });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/office/pdf/merge', (req, res) => {
    try {
      const { title, base64Pdfs } = (req.body || {}) as { title?: string; base64Pdfs?: string[] };
      const job = mergePdfBase64List(title || 'Összefűzött PDF', base64Pdfs || []);
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, job });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/office/pdf/split', (req, res) => {
    try {
      const { title, pdfBase64, fromPage, toPage } = (req.body || {}) as {
        title?: string;
        pdfBase64?: string;
        fromPage?: number;
        toPage?: number;
      };
      const job = splitPdfByPageRange({
        title: title || 'Szétvágott PDF',
        pdfBase64: pdfBase64 || '',
        fromPage: fromPage || 1,
        toPage: toPage || 1,
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, job });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/office/pdf/sign-prep', (req, res) => {
    try {
      const job = preparePdfForSignature(req.body || {});
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, job });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/office/pdf/:id/download', (req, res) => {
    const job = (getState().pdfJobs || []).find((p) => p.id === req.params.id);
    if (!job) return res.status(404).json({ ok: false, error: 'PDF munka nem található.' });
    const buf = Buffer.from(job.pdfBase64, 'base64');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${job.id}.pdf"`);
    res.send(buf);
  });

  router.post('/office/templates', (req, res) => {
    try {
      const template = upsertDocumentTemplate(req.body || {});
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, template });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/office/templates/:id/fill', (req, res) => {
    try {
      const body = (req.body || {}) as {
        values?: Record<string, string>;
        clientId?: string;
        outputFormat?: 'markdown' | 'html' | 'pdf';
      };
      const out = fillDocumentTemplate({
        templateId: req.params.id,
        values: body.values || {},
        clientId: body.clientId,
        outputFormat: body.outputFormat,
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/office/letter-rewrite', async (req, res) => {
    try {
      const draft = await rewriteLetterStyle(req.body || {});
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, draft });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/office/summarize', async (req, res) => {
    try {
      const record = await summarizeLongDocument(req.body || {});
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, record });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/office/diff', (req, res) => {
    try {
      const record = compareDocumentsDiff(req.body || {});
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, record });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/office/pii-mask', (req, res) => {
    try {
      const { text } = (req.body || {}) as { text?: string };
      const result = maskPersonalDataForExport(text || '');
      res.json({ ok: true, ...result });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/office/folder-organize', (req, res) => {
    try {
      const result = runOrPreviewFolderRule(req.body || {});
      broadcastEvent('state:updated');
      res.json({ ok: true, ...result });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/office/archive', (req, res) => {
    try {
      const item = archiveLocalDocument(req.body || {});
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, item });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/office/archive/search', (req, res) => {
    const q = String(req.query.q || '');
    const tag = String(req.query.tag || '');
    res.json({ ok: true, items: searchArchivedDocuments(q, tag) });
  });

  router.post('/office/barcode', (req, res) => {
    try {
      const { kind, payload } = (req.body || {}) as {
        kind?: 'qr' | 'ean13' | 'code128';
        payload?: string;
      };
      const record = generateBarcodeOrQr({ kind: kind || 'qr', payload: payload || '' });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, record });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/office/barcode/decode', (req, res) => {
    const { payload } = (req.body || {}) as { payload?: string };
    res.json({ ok: true, ...decodeBarcodeOrQrPayload(payload || '') });
  });

  router.post('/office/note-templates', (req, res) => {
    try {
      const item = createNoteFromTemplate(req.body || {});
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, item });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // ============================================================================
  // W) External Integrations Hub (F221–F230)
  // ============================================================================
  router.post('/integrations/endpoints', async (req, res) => {
    try {
      const endpoint = await upsertIntegrationEndpoint(req.body || {});
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, endpoint });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/integrations/ha/entities', async (req, res) => {
    if (!isExtensionEnabled(getState().settings, 'home-assistant')) {
      return res.status(403).json({
        error: extensionNotInstalledAnswer('home-assistant'),
        code: 'EXTENSION_NOT_INSTALLED',
      });
    }
    try {
      const out = await listHomeAssistantEntities({
        endpointId: req.query.endpointId ? String(req.query.endpointId) : undefined,
        domainFilter: req.query.domain ? String(req.query.domain) : undefined,
        search: req.query.q ? String(req.query.q) : undefined,
      });
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/integrations/ha/service', async (req, res) => {
    if (!isExtensionEnabled(getState().settings, 'home-assistant')) {
      return res.status(403).json({
        error: extensionNotInstalledAnswer('home-assistant'),
        code: 'EXTENSION_NOT_INSTALLED',
      });
    }
    try {
      const out = await callHomeAssistantServiceGuarded(req.body || {});
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/integrations/mqtt/message', (req, res) => {
    try {
      const out = ingestMqttTopicMessage(req.body || {});
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/integrations/mqtt/bindings', (req, res) => {
    try {
      const binding = upsertMqttTriggerBinding(req.body || {});
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, binding });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/integrations/zigbee/devices', async (req, res) => {
    try {
      const out = await syncOrListZigbeeDevices(
        req.query.endpointId ? String(req.query.endpointId) : undefined
      );
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/integrations/zigbee/permit-join', async (req, res) => {
    try {
      const out = await requestZigbeePermitJoin(req.body || {});
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/integrations/caldav/sync', async (req, res) => {
    try {
      const out = await syncCaldavOrIcsFeed(req.body || {});
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/integrations/webdav/list', async (req, res) => {
    try {
      const out = await listWebdavFiles(req.body || {});
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/integrations/immich/search', async (req, res) => {
    try {
      const out = await searchImmichAssets(req.body || {});
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/integrations/paperless/search', async (req, res) => {
    try {
      const out = await searchPaperlessDocuments(req.body || {});
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/integrations/media/sessions', async (req, res) => {
    try {
      const out = await listMediaServerSessions(
        req.query.endpointId ? String(req.query.endpointId) : undefined
      );
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/integrations/media/scan', async (req, res) => {
    try {
      const out = await triggerMediaLibraryScan(req.body || {});
      res.json({ ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/integrations/dns/stats', async (req, res) => {
    try {
      const out = await fetchDnsFilterStats(
        req.query.endpointId ? String(req.query.endpointId) : undefined
      );
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/integrations/dns/pause', async (req, res) => {
    try {
      const out = await pauseDnsFilterBlocking(req.body || {});
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/integrations/monitoring/scrape', async (req, res) => {
    try {
      const target = await scrapeMonitoringTarget(req.body || {});
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, target });
    } catch (err) {
      handleErr(res, err);
    }
  });

  return router;
}
