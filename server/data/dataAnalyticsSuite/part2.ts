import crypto from 'node:crypto';
import type {
  DataChartPreset,
  DataColumnProfile,
  DataConnectorConfig,
  DataDatasetRecord,
  DataKpiCard,
  ScheduledDataReport,
  SqlQueryHistoryItem,
} from '../../../shared/types';
import { evaluateOutboundAgentUrl } from '../../security/defensiveSuite';
import { validateSafeOutboundUrlAsync } from '../../security/egressAndCrypto';
import {
  appendAuditLog,
  getNamedSecret,
  getState,
  hasNamedSecret,
  setNamedSecret,
  updateState,
} from '../../state/store';
import {
  escapeHtml,
  escapeXml,
  executeSqlQuerySafe,
  ingestAndProfileDataset,
  rowsFromDataset,
  sanitizeCsvFormulaCell,
  serializeToCsv,
} from './part1';

// ============================================================================
// F185: Ütemezett riport-generátor
// ============================================================================
export function generateScheduledDataReport(input: {
  title: string;
  sourceKind: ScheduledDataReport['sourceKind'];
  sourceRef: string;
  format: ScheduledDataReport['format'];
  cadence?: ScheduledDataReport['cadence'];
}): ScheduledDataReport {
  const state = getState();
  const title = (input.title || 'Adatriport').trim();
  const now = new Date().toISOString();
  let rows: Array<Record<string, string>> = [];
  let columns: string[] = [];

  if (input.sourceKind === 'dataset') {
    const ds =
      (state.dataDatasets || []).find(
        (d) => d.id === input.sourceRef || d.name === input.sourceRef
      ) || state.dataDatasets?.[0];
    if (ds) {
      const parsed = rowsFromDataset(ds);
      columns = parsed.columns;
      rows = parsed.rows.slice(0, 30);
    }
  } else if (input.sourceKind === 'sql') {
    const sqlRes = executeSqlQuerySafe(
      input.sourceRef || 'SELECT COUNT(*) AS audit_count FROM audit_logs'
    );
    columns = sqlRes.columns;
    rows = sqlRes.previewRows.map((r) => {
      const obj: Record<string, string> = {};
      for (const c of columns) obj[c] = String(r[c] ?? '');
      return obj;
    });
  } else {
    columns = ['Mutató', 'Érték', 'Trend', 'Forrás'];
    rows = (state.dataKpiCards || []).map((k) => ({
      Mutató: k.title,
      Érték: k.valueText,
      Trend: k.trend,
      Forrás: k.sourceLabel,
    }));
  }

  let output = '';
  if (input.format === 'csv') {
    output = serializeToCsv(columns, rows);
  } else if (input.format === 'html') {
    const th = columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('');
    const tr = rows
      .map((r) => `<tr>${columns.map((c) => `<td>${escapeHtml(r[c] ?? '')}</td>`).join('')}</tr>`)
      .join('');
    output = `<!doctype html><html lang="hu"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body><h1>${escapeHtml(title)}</h1><p>${escapeHtml(now)}</p><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></body></html>`;
  } else {
    const header =
      columns.length > 0
        ? `| ${columns.join(' | ')} |\n| ${columns.map(() => '---').join(' | ')} |`
        : '_Nincs adat_';
    const body = rows
      .map((r) => `| ${columns.map((c) => (r[c] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`)
      .join('\n');
    output = `# ${title}\nGenerálva: ${now}\n\n${header}\n${body}`;
  }

  const rec: ScheduledDataReport = {
    id: `rep-${crypto.randomUUID().slice(0, 8)}`,
    title,
    sourceKind: input.sourceKind,
    sourceRef: input.sourceRef || 'default',
    format: input.format,
    cadence: input.cadence || 'manual',
    lastOutput: output,
    lastRunAt: now,
    createdAt: now,
  };
  updateState((st) => {
    st.scheduledDataReports = [rec, ...(st.scheduledDataReports || [])].slice(0, 30);
  });
  return rec;
}

// ============================================================================
// F186: Anomália-észlelés idősorokon (Z-score + gördülő átlag)
// ============================================================================
export function detectTimeSeriesAnomalies(input: {
  values: number[];
  labels?: string[];
  zThreshold?: number;
  windowSize?: number;
}): {
  mean: number;
  stdDev: number;
  anomalies: Array<{
    index: number;
    label: string;
    value: number;
    zScore: number;
    rollingMean: number;
    direction: 'spike' | 'drop';
  }>;
} {
  const vals = (input.values || []).map(Number).filter(Number.isFinite);
  if (vals.length < 3)
    throw new Error('Legalább 3 numerikus idősor-pont szükséges az anomália-észleléshez.');

  const zThreshold = Math.max(1.0, Number(input.zThreshold ?? 2.0));
  const win = Math.max(2, Math.min(12, Number(input.windowSize ?? 3)));
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const variance = vals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / vals.length;
  const stdDev = Math.sqrt(variance);

  const anomalies: Array<{
    index: number;
    label: string;
    value: number;
    zScore: number;
    rollingMean: number;
    direction: 'spike' | 'drop';
  }> = [];

  vals.forEach((v, idx) => {
    const start = Math.max(0, idx - win);
    const prevSlice = vals.slice(start, idx);
    const rollingMean =
      prevSlice.length > 0 ? prevSlice.reduce((a, b) => a + b, 0) / prevSlice.length : mean;
    const zScore = stdDev > 1e-9 ? (v - mean) / stdDev : 0;
    const rollingRatio =
      Math.abs(rollingMean) > 1e-9 ? Math.abs(v - rollingMean) / Math.abs(rollingMean) : 0;

    if (
      Math.abs(zScore) >= zThreshold ||
      (prevSlice.length >= 2 && rollingRatio >= 0.65 && Math.abs(zScore) >= 1.4)
    ) {
      anomalies.push({
        index: idx,
        label: input.labels?.[idx] || `#${idx + 1}`,
        value: v,
        zScore: Number(zScore.toFixed(3)),
        rollingMean: Number(rollingMean.toFixed(3)),
        direction: v >= rollingMean ? 'spike' : 'drop',
      });
    }
  });

  return {
    mean: Number(mean.toFixed(4)),
    stdDev: Number(stdDev.toFixed(4)),
    anomalies,
  };
}

// ============================================================================
// F187: KPI-kártyák a „Ma” oldalra
// ============================================================================
export function upsertDataKpiCard(input: {
  id?: string;
  title: string;
  valueText: string;
  numericValue?: number;
  unit?: string;
  deltaText?: string;
  trend?: DataKpiCard['trend'];
  status?: DataKpiCard['status'];
  sourceLabel?: string;
  pinnedToToday?: boolean;
}): DataKpiCard {
  const title = (input.title || '').trim();
  const valueText = (input.valueText || '').trim();
  if (!title || !valueText) throw new Error('KPI címe és értéke kötelező.');

  const card: DataKpiCard = {
    id: input.id || `kpi-${crypto.randomUUID().slice(0, 8)}`,
    title,
    valueText,
    numericValue: Number.isFinite(input.numericValue) ? Number(input.numericValue) : undefined,
    unit: input.unit?.trim() || undefined,
    deltaText: input.deltaText?.trim() || undefined,
    trend: input.trend || 'flat',
    status: input.status || 'nominal',
    sourceLabel: (input.sourceLabel || 'Adat & Elemzés').trim(),
    pinnedToToday: input.pinnedToToday !== false,
    updatedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.dataKpiCards = [card, ...(st.dataKpiCards || []).filter((k) => k.id !== card.id)].slice(
      0,
      24
    );
  });
  return card;
}

export function deleteDataKpiCard(id: string): boolean {
  let removed = false;
  updateState((st) => {
    const before = (st.dataKpiCards || []).length;
    st.dataKpiCards = (st.dataKpiCards || []).filter((k) => k.id !== id);
    removed = st.dataKpiCards.length < before;
  });
  return removed;
}

// ============================================================================
// F188: Adat-export többféle formátumba (CSV injection-safe, JSON, MD, HTML)
// ============================================================================
export function exportDatasetToFormat(input: {
  datasetId: string;
  format: 'csv' | 'json' | 'markdown' | 'html_table' | 'spreadsheetml';
}): { mimeType: string; fileName: string; content: string } {
  const ds = (getState().dataDatasets || []).find((d) => d.id === input.datasetId);
  if (!ds) throw new Error('Exportálandó adathalmaz nem található.');
  const { columns, rows } = rowsFromDataset(ds);
  const safeBase = ds.name.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40) || 'dataset';

  if (input.format === 'json') {
    return {
      mimeType: 'application/json; charset=utf-8',
      fileName: `${safeBase}.json`,
      content: JSON.stringify(rows, null, 2),
    };
  }
  if (input.format === 'markdown') {
    const head = `| ${columns.join(' | ')} |\n| ${columns.map(() => '---').join(' | ')} |`;
    const body = rows
      .map(
        (r) =>
          `| ${columns.map((c) => sanitizeCsvFormulaCell(r[c] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`
      )
      .join('\n');
    return {
      mimeType: 'text/markdown; charset=utf-8',
      fileName: `${safeBase}.md`,
      content: `${head}\n${body}`,
    };
  }
  if (input.format === 'html_table') {
    const th = columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('');
    const tr = rows
      .map((r) => `<tr>${columns.map((c) => `<td>${escapeHtml(r[c] ?? '')}</td>`).join('')}</tr>`)
      .join('');
    return {
      mimeType: 'text/html; charset=utf-8',
      fileName: `${safeBase}.html`,
      content: `<table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table>`,
    };
  }
  if (input.format === 'spreadsheetml') {
    const headerCells = columns
      .map(
        (c) => `<Cell><Data ss:Type="String">${escapeXml(sanitizeCsvFormulaCell(c))}</Data></Cell>`
      )
      .join('');
    const rowXml = rows
      .map((r) => {
        const cells = columns
          .map(
            (c) =>
              `<Cell><Data ss:Type="String">${escapeXml(sanitizeCsvFormulaCell(r[c] ?? ''))}</Data></Cell>`
          )
          .join('');
        return `<Row>${cells}</Row>`;
      })
      .join('');
    return {
      mimeType: 'application/xml; charset=utf-8',
      fileName: `${safeBase}.xml`,
      content: `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Adat"><Table><Row>${headerCells}</Row>${rowXml}</Table></Worksheet></Workbook>`,
    };
  }

  return {
    mimeType: 'text/csv; charset=utf-8',
    fileName: `${safeBase}.csv`,
    content: serializeToCsv(columns, rows),
  };
}

// ============================================================================
// F189: Egyszerű trend-előrejelzés (lineáris regresszió + EMA)
// ============================================================================
export function forecastTimeSeriesTrend(input: {
  values: number[];
  horizon?: number;
  labels?: string[];
}): {
  slope: number;
  intercept: number;
  rSquared: number;
  emaLast: number;
  trendDirection: 'up' | 'down' | 'flat';
  forecast: Array<{ step: number; label: string; linearValue: number; emaBlendValue: number }>;
} {
  const vals = (input.values || []).map(Number).filter(Number.isFinite);
  if (vals.length < 2) throw new Error('Legalább 2 idősor-pont szükséges a trend-előrejelzéshez.');
  const horizon = Math.max(1, Math.min(24, Number(input.horizon ?? 3)));
  const n = vals.length;

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += vals[i];
    sumXY += i * vals[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;

  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + slope * i;
    ssTot += (vals[i] - meanY) ** 2;
    ssRes += (vals[i] - pred) ** 2;
  }
  const rSquared = ssTot < 1e-12 ? 1 : Math.max(0, 1 - ssRes / ssTot);

  const alpha = 0.4;
  let ema = vals[0];
  for (let i = 1; i < n; i++) {
    ema = alpha * vals[i] + (1 - alpha) * ema;
  }

  const forecast = Array.from({ length: horizon }, (_, hIdx) => {
    const x = n + hIdx;
    const linearValue = intercept + slope * x;
    const emaBlendValue = 0.65 * linearValue + 0.35 * (ema + slope * (hIdx + 1));
    return {
      step: hIdx + 1,
      label: input.labels?.[x] || `T+${hIdx + 1}`,
      linearValue: Number(linearValue.toFixed(3)),
      emaBlendValue: Number(emaBlendValue.toFixed(3)),
    };
  });

  return {
    slope: Number(slope.toFixed(4)),
    intercept: Number(intercept.toFixed(4)),
    rSquared: Number(rSquared.toFixed(4)),
    emaLast: Number(ema.toFixed(4)),
    trendDirection: Math.abs(slope) < 0.01 ? 'flat' : slope > 0 ? 'up' : 'down',
    forecast,
  };
}

// ============================================================================
// F190: Adatforrás-csatlakozók (REST, CSV URL) Vault-védett kulcsokkal
// ============================================================================
export function upsertDataConnector(input: {
  id?: string;
  name: string;
  kind: DataConnectorConfig['kind'];
  endpointUrl: string;
  authHeaderName?: string;
  secretToken?: string;
}): DataConnectorConfig {
  const name = (input.name || '').trim();
  const endpointUrl = (input.endpointUrl || '').trim();
  if (!name || !endpointUrl) throw new Error('Csatlakozó neve és URL címe kötelező.');

  const id = input.id || `conn-${crypto.randomUUID().slice(0, 8)}`;
  const vaultSecretKey = `data_conn_${id}`;
  if (input.secretToken && input.secretToken.trim()) {
    setNamedSecret(vaultSecretKey, input.secretToken.trim());
  }

  const cfg: DataConnectorConfig = {
    id,
    name,
    kind: input.kind,
    endpointUrl,
    authHeaderName: (input.authHeaderName || 'Authorization').trim(),
    vaultSecretKey,
    hasSecret: hasNamedSecret(vaultSecretKey),
    untrustedExternal: true,
    lastStatus: 'pending',
    lastRowCount: 0,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.dataConnectors = [cfg, ...(st.dataConnectors || []).filter((c) => c.id !== id)].slice(0, 30);
  });
  return cfg;
}

export async function syncDataConnector(
  connectorId: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ connector: DataConnectorConfig; dataset?: DataDatasetRecord }> {
  const conn = (getState().dataConnectors || []).find((c) => c.id === connectorId);
  if (!conn) throw new Error('Adatforrás-csatlakozó nem található.');

  const ssrf = await validateSafeOutboundUrlAsync(conn.endpointUrl);
  if (!ssrf.ok) {
    let updated = conn;
    updateState((st) => {
      const target = (st.dataConnectors || []).find((c) => c.id === conn.id);
      if (target) {
        target.lastStatus = 'ssrf_blocked';
        target.lastExcerpt = ssrf.reason;
        target.lastSyncedAt = new Date().toISOString();
        updated = target;
      }
    });
    return { connector: updated };
  }

  const allowCheck = evaluateOutboundAgentUrl(conn.endpointUrl);
  if (!allowCheck.allowed) {
    let updated = conn;
    updateState((st) => {
      const target = (st.dataConnectors || []).find((c) => c.id === conn.id);
      if (target) {
        target.lastStatus = 'allowlist_blocked';
        target.lastExcerpt = allowCheck.reason;
        target.lastSyncedAt = new Date().toISOString();
        updated = target;
      }
    });
    return { connector: updated };
  }

  const secret = getNamedSecret(conn.vaultSecretKey);
  const headers: Record<string, string> = {
    Accept: conn.kind === 'csv_url' ? 'text/csv, text/plain' : 'application/json',
  };
  if (secret) {
    const headerKey = conn.authHeaderName || 'Authorization';
    headers[headerKey] =
      headerKey.toLowerCase() === 'authorization' && !/^bearer\s+/i.test(secret)
        ? `Bearer ${secret}`
        : secret;
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    getState().settings.integrationsDefaultTimeoutMs || 4500
  );
  try {
    const res = await fetchImpl(conn.endpointUrl, { headers, signal: controller.signal });
    const bodyText = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const ds = ingestAndProfileDataset({
      name: `${conn.name} (szinkron)`,
      content: bodyText,
      format: conn.kind === 'csv_url' ? 'csv' : 'json',
    });

    let updated = conn;
    updateState((st) => {
      const target = (st.dataConnectors || []).find((c) => c.id === conn.id);
      if (target) {
        target.lastStatus = 'ok';
        target.lastRowCount = ds.rowCount;
        target.hasSecret = hasNamedSecret(conn.vaultSecretKey);
        target.lastExcerpt = `[untrustedExternal:true] ${ds.rowCount} sor (${ds.columns.join(', ')})`;
        target.lastSyncedAt = new Date().toISOString();
        updated = target;
      }
    });
    return { connector: updated, dataset: ds };
  } catch (err) {
    let updated = conn;
    updateState((st) => {
      const target = (st.dataConnectors || []).find((c) => c.id === conn.id);
      if (target) {
        target.lastStatus = 'offline_or_error';
        target.lastExcerpt = err instanceof Error ? err.message : String(err);
        target.lastSyncedAt = new Date().toISOString();
        updated = target;
      }
    });
    return { connector: updated };
  } finally {
    clearTimeout(timeout);
  }
}
