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
import { invokeWithFailover } from '../../providers/router';
import { getWalDatabase } from '../../state/sqliteWal';
import {
  appendAuditLog,
  getNamedSecret,
  getState,
  hasNamedSecret,
  setNamedSecret,
  updateState,
} from '../../state/store';

export function escapeXml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * F188: Neutralize spreadsheet CSV/formula injection payloads (=, +, -, @, tab, CR)
 */
export function sanitizeCsvFormulaCell(raw: string): string {
  const s = String(raw ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

function escapeCsvCell(raw: string): string {
  const safe = sanitizeCsvFormulaCell(raw);
  if (/[",\n\r;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function parseDelimitedText(text: string, delimiter: ',' | '\t' | ';'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const input = String(text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

function detectDelimiter(text: string): ',' | '\t' | ';' {
  const firstLine = (text || '').split(/\r?\n/)[0] || '';
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  if (tabCount > commaCount && tabCount >= semiCount) return '\t';
  if (semiCount > commaCount) return ';';
  return ',';
}

function parseSpreadsheetMlRows(xml: string): string[][] {
  const cleaned = String(xml ?? '').replace(/<script[\s\S]*?<\/script>/gi, '');
  const rows: string[][] = [];
  const rowRe = /<(?:\w+:)?Row\b[^>]*>([\s\S]*?)<\/(?:\w+:)?Row>/gi;
  let rMatch: RegExpExecArray | null;
  while ((rMatch = rowRe.exec(cleaned)) !== null) {
    const rowBlock = rMatch[1];
    const cells: string[] = [];
    const cellRe = /<(?:\w+:)?Cell\b[^>]*>([\s\S]*?)<\/(?:\w+:)?Cell>/gi;
    let cMatch: RegExpExecArray | null;
    while ((cMatch = cellRe.exec(rowBlock)) !== null) {
      const dataMatch = cMatch[1].match(/<(?:\w+:)?Data\b[^>]*>([\s\S]*?)<\/(?:\w+:)?Data>/i);
      const rawVal = dataMatch ? dataMatch[1] : cMatch[1].replace(/<[^>]+>/g, '');
      cells.push(
        rawVal
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .replace(/&amp;/g, '&')
          .trim()
      );
    }
    if (cells.some((c) => c.length > 0)) rows.push(cells);
  }
  return rows;
}

function parseNumericFlexible(raw: string): number | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/\s+/g, '').replace(/,/g, '.');
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function computeProfiles(
  columns: string[],
  rows: Array<Record<string, string>>
): DataColumnProfile[] {
  return columns.map((col) => {
    const values = rows.map((r) => (r[col] ?? '').trim());
    const nonEmpty = values.filter((v) => v.length > 0);
    const nums = nonEmpty.map(parseNumericFlexible).filter((n): n is number => n !== null);
    const dates = nonEmpty.filter((v) => /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(v));
    const bools = nonEmpty.filter((v) => /^(true|false|igen|nem|yes|no|0|1)$/i.test(v));

    let inferredType: DataColumnProfile['inferredType'] = 'string';
    if (nonEmpty.length > 0) {
      if (nums.length >= Math.ceil(nonEmpty.length * 0.7)) inferredType = 'number';
      else if (dates.length >= Math.ceil(nonEmpty.length * 0.7)) inferredType = 'date';
      else if (bools.length >= Math.ceil(nonEmpty.length * 0.8)) inferredType = 'boolean';
    }

    const sortedNums = [...nums].sort((a, b) => a - b);
    const sum = sortedNums.reduce((acc, n) => acc + n, 0);
    const mid = Math.floor(sortedNums.length / 2);
    const median =
      sortedNums.length === 0
        ? undefined
        : sortedNums.length % 2 === 1
          ? sortedNums[mid]
          : (sortedNums[mid - 1] + sortedNums[mid]) / 2;

    return {
      name: col,
      inferredType,
      nonEmptyCount: nonEmpty.length,
      nullCount: values.length - nonEmpty.length,
      uniqueCount: new Set(nonEmpty).size,
      min: sortedNums.length > 0 ? sortedNums[0] : undefined,
      max: sortedNums.length > 0 ? sortedNums[sortedNums.length - 1] : undefined,
      mean: sortedNums.length > 0 ? Number((sum / sortedNums.length).toFixed(4)) : undefined,
      median: median !== undefined ? Number(median.toFixed(4)) : undefined,
      sum: sortedNums.length > 0 ? Number(sum.toFixed(4)) : undefined,
      sampleValues: nonEmpty.slice(0, 4),
    };
  });
}

export function serializeToCsv(columns: string[], rows: Array<Record<string, string>>): string {
  const head = columns.map((c) => escapeCsvCell(c)).join(',');
  const body = rows.map((r) => columns.map((c) => escapeCsvCell(r[c] ?? '')).join(','));
  return [head, ...body].join('\n');
}

export function rowsFromDataset(ds: DataDatasetRecord): {
  columns: string[];
  rows: Array<Record<string, string>>;
} {
  const delim = detectDelimiter(ds.rawCsv);
  const grid = parseDelimitedText(ds.rawCsv, delim);
  if (grid.length === 0) return { columns: ds.columns, rows: ds.sampleRows };
  const headers = grid[0].map((h, idx) => h.trim() || `col_${idx + 1}`);
  const rows = grid.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = r[i] ?? '';
    });
    return obj;
  });
  return { columns: headers, rows };
}

// ============================================================================
// F181: CSV / TSV / SpreadsheetML XML Elemző + Kérdezz az adataidtól
// ============================================================================
export function ingestAndProfileDataset(input: {
  name: string;
  content: string;
  format?: 'csv' | 'tsv' | 'spreadsheetml' | 'json';
}): DataDatasetRecord {
  const raw = String(input.content ?? '').trim();
  if (!raw) throw new Error('Üres adathalmaz nem elemezhető.');

  const format: DataDatasetRecord['format'] =
    input.format ||
    (raw.startsWith('<')
      ? 'spreadsheetml'
      : raw.startsWith('[')
        ? 'json'
        : raw.includes('\t')
          ? 'tsv'
          : 'csv');

  let columns: string[] = [];
  let rows: Array<Record<string, string>> = [];

  if (format === 'spreadsheetml') {
    const grid = parseSpreadsheetMlRows(raw);
    if (grid.length < 1) throw new Error('Érvénytelen vagy üres SpreadsheetML XML.');
    columns = grid[0].map((c, idx) => c.trim() || `col_${idx + 1}`);
    rows = grid.slice(1).map((r) => {
      const obj: Record<string, string> = {};
      columns.forEach((c, idx) => {
        obj[c] = r[idx] ?? '';
      });
      return obj;
    });
  } else if (format === 'json') {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('JSON tömb formátumú objektumlista szükséges.');
    }
    const keySet = new Set<string>();
    for (const item of parsed) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        Object.keys(item as Record<string, unknown>).forEach((k) => keySet.add(k));
      }
    }
    columns = Array.from(keySet);
    rows = parsed.map((item) => {
      const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const out: Record<string, string> = {};
      for (const col of columns) {
        out[col] = rec[col] === undefined || rec[col] === null ? '' : String(rec[col]);
      }
      return out;
    });
  } else {
    const delim = format === 'tsv' ? '\t' : detectDelimiter(raw);
    const grid = parseDelimitedText(raw, delim);
    if (grid.length < 1) throw new Error('Nem található értelmezhető CSV/TSV sor.');
    columns = grid[0].map((c, idx) => c.trim() || `col_${idx + 1}`);
    rows = grid.slice(1).map((r) => {
      const obj: Record<string, string> = {};
      columns.forEach((c, idx) => {
        obj[c] = r[idx] ?? '';
      });
      return obj;
    });
  }

  const now = new Date().toISOString();
  const normalizedCsv = serializeToCsv(columns, rows.slice(0, 500));
  const record: DataDatasetRecord = {
    id: `ds-${crypto.randomUUID().slice(0, 8)}`,
    name: (input.name || 'Adathalmaz').trim(),
    format,
    rowCount: rows.length,
    columns,
    profiles: computeProfiles(columns, rows),
    sampleRows: rows.slice(0, 15),
    rawCsv: normalizedCsv,
    createdAt: now,
    updatedAt: now,
  };

  updateState((st) => {
    st.dataDatasets = [record, ...(st.dataDatasets || []).filter((d) => d.id !== record.id)].slice(
      0,
      40
    );
  });
  return record;
}

export async function askQuestionAboutDataset(input: {
  datasetId: string;
  question: string;
  useAi?: boolean;
}): Promise<{ answer: string; usedAi: boolean; dataset: DataDatasetRecord }> {
  const state = getState();
  const ds = (state.dataDatasets || []).find((d) => d.id === input.datasetId);
  if (!ds) throw new Error('A megadott adathalmaz nem található.');
  const q = (input.question || '').trim();
  if (!q) throw new Error('Kérdés megadása kötelező.');

  const summaryLines = ds.profiles.map((p) =>
    p.inferredType === 'number'
      ? `- ${p.name} (szám): min=${p.min}, max=${p.max}, átlag=${p.mean}, összeg=${p.sum}, üres=${p.nullCount}`
      : `- ${p.name} (${p.inferredType}): egyedi=${p.uniqueCount}, üres=${p.nullCount}, minta=${p.sampleValues.slice(0, 2).join(', ')}`
  );

  let answer = [
    `Adathalmaz: "${ds.name}" (${ds.rowCount} sor, ${ds.columns.length} oszlop)`,
    `Kérdés: ${q}`,
    'Oszlop-összegzés:',
    ...summaryLines,
  ].join('\n');

  const qLower = q.toLowerCase();
  const numCols = ds.profiles.filter((p) => p.inferredType === 'number');
  if (numCols.length > 0 && /összeg|sum|átlag|avg|mean|max|min|legnagyobb|legkisebb/.test(qLower)) {
    const primary = numCols.find((p) => qLower.includes(p.name.toLowerCase())) || numCols[0];
    answer += `\n\nGyors mutató (${primary.name}): Összeg=${primary.sum}, Átlag=${primary.mean}, Min=${primary.min}, Max=${primary.max}.`;
  }

  let usedAi = false;
  if (input.useAi && state.settings.dataCloudAiAllowed === true) {
    try {
      const llm = await invokeWithFailover({
        prompt: `Elemezd tömören, magyarul a következő adathalmaz profilját és válaszolj a kérdésre.\nAdathalmaz: ${ds.name} (${ds.rowCount} sor)\nProfil:\n${summaryLines.join('\n')}\nMinta (max 5 sor): ${JSON.stringify(ds.sampleRows.slice(0, 5))}\nKérdés: ${q}`,
        systemInstruction: 'Precíz adatelemző vagy. Csak a megadott adatokra támaszkodj.',
        taskType: 'simple_fast',
        complexity: 'simple',
      });
      if (llm?.text?.trim()) {
        answer = llm.text.trim();
        usedAi = true;
      }
    } catch {
      // Deterministic offline summary remains intact
    }
  }

  let updatedDs = ds;
  updateState((st) => {
    const target = (st.dataDatasets || []).find((d) => d.id === ds.id);
    if (target) {
      target.lastQuestion = q;
      target.lastAnswer = answer;
      target.updatedAt = new Date().toISOString();
      updatedDs = target;
    }
  });
  return { answer, usedAi, dataset: updatedDs };
}

// ============================================================================
// F182: Biztonságos SVG Grafikon-készítő (XML-escaped, script-mentes)
// ============================================================================
export function generateSafeChartSvg(input: {
  title: string;
  chartType: DataChartPreset['chartType'];
  xLabel?: string;
  yLabel?: string;
  points: Array<{ label: string; value: number }>;
  datasetId?: string;
  savePreset?: boolean;
}): { svgXml: string; svgBase64: string; preset?: DataChartPreset } {
  const pts = (input.points || []).filter((p) => Number.isFinite(Number(p.value))).slice(0, 40);
  if (pts.length === 0) throw new Error('Legalább egy érvényes adatpont szükséges a grafikonhoz.');

  const width = 680;
  const height = 300;
  const padL = 56;
  const padR = 24;
  const padT = 44;
  const padB = 46;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const vals = pts.map((p) => Number(p.value));
  const minVal = Math.min(0, ...vals);
  const maxVal = Math.max(1, ...vals);
  const span = maxVal - minVal || 1;

  const yFor = (v: number) => padT + plotH - ((v - minVal) / span) * plotH;
  const xFor = (idx: number) =>
    pts.length === 1 ? padL + plotW / 2 : padL + (idx / (pts.length - 1)) * plotW;

  const safeTitle = escapeXml(input.title || 'Grafikon');
  const safeX = escapeXml(input.xLabel || 'Kategória');
  const safeY = escapeXml(input.yLabel || 'Érték');

  let geometry = '';
  if (input.chartType === 'bar') {
    const slotW = plotW / pts.length;
    const barW = Math.max(8, Math.min(44, slotW * 0.68));
    const zeroY = yFor(0);
    geometry = pts
      .map((p, idx) => {
        const val = Number(p.value);
        const topY = val >= 0 ? yFor(val) : zeroY;
        const barH = Math.max(2, Math.abs(yFor(val) - zeroY));
        const x = padL + idx * slotW + (slotW - barW) / 2;
        const lbl = escapeXml(String(p.label).slice(0, 12));
        return `<rect x="${x.toFixed(1)}" y="${topY.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="3" fill="#0f172a" opacity="0.88" /><text x="${(x + barW / 2).toFixed(1)}" y="${height - 20}" text-anchor="middle" font-size="10" fill="#475569">${lbl}</text>`;
      })
      .join('');
  } else if (input.chartType === 'scatter') {
    geometry = pts
      .map((p, idx) => {
        const cx = xFor(idx);
        const cy = yFor(Number(p.value));
        const lbl = escapeXml(String(p.label).slice(0, 12));
        return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5" fill="#0284c7" stroke="#ffffff" stroke-width="1.5" /><text x="${cx.toFixed(1)}" y="${height - 20}" text-anchor="middle" font-size="10" fill="#475569">${lbl}</text>`;
      })
      .join('');
  } else {
    const coords = pts.map(
      (p, idx) => `${xFor(idx).toFixed(1)},${yFor(Number(p.value)).toFixed(1)}`
    );
    const linePts = coords.join(' ');
    const areaPath =
      input.chartType === 'area'
        ? `<polygon points="${padL.toFixed(1)},${yFor(minVal).toFixed(1)} ${linePts} ${xFor(pts.length - 1).toFixed(1)},${yFor(minVal).toFixed(1)}" fill="#0284c7" opacity="0.16" />`
        : '';
    const dots = pts
      .map((p, idx) => {
        const cx = xFor(idx).toFixed(1);
        const cy = yFor(Number(p.value)).toFixed(1);
        const lbl = escapeXml(String(p.label).slice(0, 10));
        return `<circle cx="${cx}" cy="${cy}" r="3.5" fill="#0f172a" /><text x="${cx}" y="${height - 20}" text-anchor="middle" font-size="10" fill="#475569">${lbl}</text>`;
      })
      .join('');
    geometry = `${areaPath}<polyline fill="none" stroke="#0f172a" stroke-width="2.5" points="${linePts}" />${dots}`;
  }

  const gridLines = [0, 0.5, 1]
    .map((ratio) => {
      const val = minVal + span * ratio;
      const y = yFor(val);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1" /><text x="${padL - 8}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="#64748b">${escapeXml(val.toFixed(1))}</text>`;
    })
    .join('');

  const svgXml = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${safeTitle}">
  <rect x="0" y="0" width="${width}" height="${height}" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" />
  <text x="${padL}" y="26" font-family="sans-serif" font-size="14" font-weight="600" fill="#0f172a">${safeTitle}</text>
  ${gridLines}
  <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${height - padB}" stroke="#94a3b8" stroke-width="1" />
  <line x1="${padL}" y1="${height - padB}" x2="${width - padR}" y2="${height - padB}" stroke="#94a3b8" stroke-width="1" />
  ${geometry}
  <text x="${width - padR}" y="${height - 6}" text-anchor="end" font-family="sans-serif" font-size="10" fill="#64748b">${safeX} / ${safeY}</text>
</svg>`.replace(/<script[\s\S]*?>/gi, '');

  const svgBase64 = Buffer.from(svgXml, 'utf8').toString('base64');

  let preset: DataChartPreset | undefined;
  if (input.savePreset !== false) {
    preset = {
      id: `chart-${crypto.randomUUID().slice(0, 8)}`,
      title: input.title || 'Grafikon',
      chartType: input.chartType,
      datasetId: input.datasetId,
      xLabel: input.xLabel || 'Kategória',
      yLabel: input.yLabel || 'Érték',
      points: pts.map((p) => ({ label: String(p.label), value: Number(p.value) })),
      svgBase64,
      createdAt: new Date().toISOString(),
    };
    updateState((st) => {
      st.dataChartPresets = [preset!, ...(st.dataChartPresets || [])].slice(0, 30);
    });
  }

  return { svgXml, svgBase64, preset };
}

// ============================================================================
// F183: Adatbázis-lekérdező (alapból szigorúan csak olvasható SQLite!)
// ============================================================================
const WRITE_OR_DANGEROUS_SQL_RE =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|ATTACH|DETACH|CREATE|REPLACE|VACUUM|REINDEX|ANALYZE|BEGIN|COMMIT|ROLLBACK|SAVEPOINT)\b/i;

export function executeSqlQuerySafe(
  rawSql: string,
  options?: { allowWrite?: boolean; customDbPath?: string }
): SqlQueryHistoryItem {
  const started = Date.now();
  const sql = String(rawSql ?? '').trim();
  const settings = getState().settings;
  const readOnlyEnforced = settings.sqlReadOnlyEnforced !== false && options?.allowWrite !== true;

  if (!sql) {
    throw new Error('SQL lekérdezés megadása kötelező.');
  }

  const normalized = sql.replace(/;+\s*$/, '');
  const hasMultiStatement = normalized.includes(';');
  const isReadPrefix = /^(SELECT|WITH|EXPLAIN|PRAGMA)\b/i.test(normalized);
  const containsDangerousKeyword = WRITE_OR_DANGEROUS_SQL_RE.test(normalized);
  const dangerousPragma =
    /\bPRAGMA\s+(writable_schema|journal_mode|locking_mode|temp_store)\s*=/i.test(normalized);

  if (
    readOnlyEnforced &&
    (hasMultiStatement || !isReadPrefix || containsDangerousKeyword || dangerousPragma)
  ) {
    const blockedRec: SqlQueryHistoryItem = {
      id: `sql-${crypto.randomUUID().slice(0, 8)}`,
      sql,
      readOnly: true,
      blocked: true,
      rowCount: 0,
      columns: [],
      previewRows: [],
      error:
        'Blokkolva: csak olvasható mód aktív (kizárólag egyetlen SELECT / WITH / olvasó PRAGMA engedélyezett).',
      durationMs: Date.now() - started,
      executedAt: new Date().toISOString(),
    };
    updateState((st) => {
      st.sqlQueryHistory = [blockedRec, ...(st.sqlQueryHistory || [])].slice(0, 40);
    });
    appendAuditLog({
      type: 'security',
      sourceAgentId: 'data-sql-guard',
      sourceAgentName: 'Adatbázis Őr',
      message: `Read-only SQL védelem blokkolt egy író/több-utasításos lekérdezést: ${sql.slice(0, 90)}`,
    });
    return blockedRec;
  }

  // Always block ATTACH / stacked statements for safety
  if (hasMultiStatement || /\bATTACH\b/i.test(normalized)) {
    const blockedRec: SqlQueryHistoryItem = {
      id: `sql-${crypto.randomUUID().slice(0, 8)}`,
      sql,
      readOnly: readOnlyEnforced,
      blocked: true,
      rowCount: 0,
      columns: [],
      previewRows: [],
      error: 'Blokkolva: több utasítás láncba fűzése (;) vagy ATTACH nem engedélyezett.',
      durationMs: Date.now() - started,
      executedAt: new Date().toISOString(),
    };
    updateState((st) => {
      st.sqlQueryHistory = [blockedRec, ...(st.sqlQueryHistory || [])].slice(0, 40);
    });
    return blockedRec;
  }

  try {
    const db = getWalDatabase(options?.customDbPath);
    const stmt = db.prepare(normalized);
    if (isReadPrefix && !containsDangerousKeyword) {
      const rows = (stmt.all() as Array<Record<string, unknown>>).slice(0, 200);
      const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
      const item: SqlQueryHistoryItem = {
        id: `sql-${crypto.randomUUID().slice(0, 8)}`,
        sql,
        readOnly: readOnlyEnforced,
        blocked: false,
        rowCount: rows.length,
        columns,
        previewRows: rows.slice(0, 50),
        durationMs: Date.now() - started,
        executedAt: new Date().toISOString(),
      };
      updateState((st) => {
        st.sqlQueryHistory = [item, ...(st.sqlQueryHistory || [])].slice(0, 40);
      });
      return item;
    }

    const res = stmt.run();
    const item: SqlQueryHistoryItem = {
      id: `sql-${crypto.randomUUID().slice(0, 8)}`,
      sql,
      readOnly: false,
      blocked: false,
      rowCount: Number(res.changes || 0),
      columns: ['changes'],
      previewRows: [
        { changes: Number(res.changes || 0), lastInsertRowid: Number(res.lastInsertRowid || 0) },
      ],
      durationMs: Date.now() - started,
      executedAt: new Date().toISOString(),
    };
    updateState((st) => {
      st.sqlQueryHistory = [item, ...(st.sqlQueryHistory || [])].slice(0, 40);
    });
    return item;
  } catch (err) {
    const item: SqlQueryHistoryItem = {
      id: `sql-${crypto.randomUUID().slice(0, 8)}`,
      sql,
      readOnly: readOnlyEnforced,
      blocked: false,
      rowCount: 0,
      columns: [],
      previewRows: [],
      error: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - started,
      executedAt: new Date().toISOString(),
    };
    updateState((st) => {
      st.sqlQueryHistory = [item, ...(st.sqlQueryHistory || [])].slice(0, 40);
    });
    return item;
  }
}

// ============================================================================
// F184: Adattisztító (trim, dedup, szám/dátum normalizálás, előtte-utána diff)
// ============================================================================
export function cleanDatasetRows(input: {
  datasetId: string;
  trimWhitespace?: boolean;
  dropEmptyRows?: boolean;
  deduplicate?: boolean;
  normalizeNumbers?: boolean;
  normalizeDates?: boolean;
  applyToDataset?: boolean;
}): {
  beforeRowCount: number;
  afterRowCount: number;
  removedEmptyRows: number;
  removedDuplicates: number;
  normalizedCells: number;
  cleanedCsv: string;
  sampleDiff: Array<{ before: string; after: string }>;
} {
  const ds = (getState().dataDatasets || []).find((d) => d.id === input.datasetId);
  if (!ds) throw new Error('Adathalmaz nem található a tisztításhoz.');

  const { columns, rows } = rowsFromDataset(ds);
  const beforeRowCount = rows.length;
  let removedEmptyRows = 0;
  let removedDuplicates = 0;
  let normalizedCells = 0;
  const sampleDiff: Array<{ before: string; after: string }> = [];

  const doTrim = input.trimWhitespace !== false;
  const doDropEmpty = input.dropEmptyRows !== false;
  const doDedup = input.deduplicate !== false;
  const doNormNum = input.normalizeNumbers !== false;
  const doNormDate = input.normalizeDates !== false;

  const seen = new Set<string>();
  const cleanedRows: Array<Record<string, string>> = [];

  for (const row of rows) {
    const out: Record<string, string> = {};
    let hasValue = false;

    for (const col of columns) {
      const orig = row[col] ?? '';
      let val = doTrim ? orig.replace(/\s+/g, ' ').trim() : orig;

      if (doNormDate && /^(\d{4})[./](\d{1,2})[./](\d{1,2})\.?$/.test(val)) {
        const m = val.match(/^(\d{4})[./](\d{1,2})[./](\d{1,2})\.?$/)!;
        val = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
      } else if (doNormNum && /^-?\d+(?:\s\d{3})*,\d+$/.test(val)) {
        val = val.replace(/\s+/g, '').replace(',', '.');
      }

      if (val !== orig) {
        normalizedCells += 1;
        if (sampleDiff.length < 6) {
          sampleDiff.push({ before: `${col}: "${orig}"`, after: `${col}: "${val}"` });
        }
      }
      if (val.length > 0) hasValue = true;
      out[col] = val;
    }

    if (doDropEmpty && !hasValue) {
      removedEmptyRows += 1;
      continue;
    }

    const sig = columns.map((c) => out[c]).join('\u0001');
    if (doDedup && seen.has(sig)) {
      removedDuplicates += 1;
      continue;
    }
    seen.add(sig);
    cleanedRows.push(out);
  }

  const cleanedCsv = serializeToCsv(columns, cleanedRows);
  if (input.applyToDataset !== false) {
    updateState((st) => {
      const target = (st.dataDatasets || []).find((d) => d.id === ds.id);
      if (target) {
        target.rawCsv = cleanedCsv;
        target.rowCount = cleanedRows.length;
        target.profiles = computeProfiles(columns, cleanedRows);
        target.sampleRows = cleanedRows.slice(0, 15);
        target.cleanedCount = (target.cleanedCount || 0) + 1;
        target.updatedAt = new Date().toISOString();
      }
    });
  }

  return {
    beforeRowCount,
    afterRowCount: cleanedRows.length,
    removedEmptyRows,
    removedDuplicates,
    normalizedCells,
    cleanedCsv,
    sampleDiff,
  };
}
