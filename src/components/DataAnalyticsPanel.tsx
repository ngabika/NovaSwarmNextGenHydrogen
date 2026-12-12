import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Database,
  Download,
  FileSpreadsheet,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  DataChartPreset,
  DataConnectorConfig,
  DataDatasetRecord,
  DataKpiCard,
  NovaSwarmState,
  ScheduledDataReport,
  SqlQueryHistoryItem,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface Props {
  state: NovaSwarmState;
  onRefreshState: () => Promise<void>;
}

type SubTab = 'datasets_charts' | 'sql_clean_reports' | 'kpi_anomalies_connectors';

const SAMPLE_CSV =
  'datum,kategoria,bevetel,koltseg\n2026-01-01,Szerviz,125000,42000\n2026-01-08,Bérlés,184000,51000\n2026-01-15,Szerviz,142000,46000\n2026-01-22,Bérlés,390000,55000\n2026-01-29,Tanácsadás,168000,39000';

export const DataAnalyticsPanel: React.FC<Props> = ({ state, onRefreshState }) => {
  const { tx, intlLocale } = useLocale();
  const [subTab, setSubTab] = useState<SubTab>('datasets_charts');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // F181 CSV/XML & Q&A
  const [dsName, setDsName] = useState(() => tx('Havi bevétel adathalmaz'));
  const [dsFormat, setDsFormat] = useState<'csv' | 'tsv' | 'spreadsheetml' | 'json'>('csv');
  const [dsContent, setDsContent] = useState(SAMPLE_CSV);
  const [selectedDsId, setSelectedDsId] = useState('');
  const [dsQuestion, setDsQuestion] = useState(() => tx('Mi az átlagos és összes bevétel?'));
  const [dsAnswer, setDsAnswer] = useState<string | null>(null);

  // F182 Chart builder
  const [chartTitle, setChartTitle] = useState(() => tx('Heti bevétel alakulása'));
  const [chartType, setChartType] = useState<DataChartPreset['chartType']>('bar');
  const [chartPointsText, setChartPointsText] = useState(
    'Hét 1:125, Hét 2:184, Hét 3:142, Hét 4:390, Hét 5:168'
  );

  // F183 Read-only SQLite
  const [sqlText, setSqlText] = useState(
    "SELECT name, type FROM sqlite_master WHERE type='table' ORDER BY name;"
  );
  const [lastSqlResult, setLastSqlResult] = useState<SqlQueryHistoryItem | null>(
    () => (state.sqlQueryHistory || [])[0] || null
  );

  // F184 Data Cleaner + F185 Scheduled Report + F188 Export
  const [cleanResultText, setCleanResultText] = useState<string | null>(null);
  const [reportTitle, setReportTitle] = useState(() => tx('Vezetői adatriport'));
  const [reportFormat, setReportFormat] = useState<'markdown' | 'csv' | 'html'>('markdown');
  const [exportFormat, setExportFormat] = useState<
    'csv' | 'json' | 'markdown' | 'html_table' | 'spreadsheetml'
  >('csv');
  const [exportPreview, setExportPreview] = useState<string | null>(null);

  // F186 Anomalies & F189 Forecast
  const [seriesInput, setSeriesInput] = useState('120, 125, 118, 129, 390, 124, 131');
  const [horizon, setHorizon] = useState(3);
  const [anomalyOut, setAnomalyOut] = useState<string | null>(null);
  const [forecastOut, setForecastOut] = useState<string | null>(null);

  // F187 KPI builder
  const [kpiTitle, setKpiTitle] = useState('');
  const [kpiValue, setKpiValue] = useState('');
  const [kpiDelta, setKpiDelta] = useState('');
  const [kpiStatus, setKpiStatus] = useState<DataKpiCard['status']>('nominal');

  // F190 Protected Connectors
  const [connName, setConnName] = useState('');
  const [connKind, setConnKind] = useState<DataConnectorConfig['kind']>('rest_json');
  const [connUrl, setConnUrl] = useState('');
  const [connHeader, setConnHeader] = useState('Authorization');
  const [connSecret, setConnSecret] = useState('');

  const datasets: DataDatasetRecord[] = state.dataDatasets || [];
  const activeDataset = datasets.find((d) => d.id === selectedDsId) || datasets[0];
  const chartPresets: DataChartPreset[] = state.dataChartPresets || [];
  const kpiCards: DataKpiCard[] = state.dataKpiCards || [];
  const connectors: DataConnectorConfig[] = state.dataConnectors || [];
  const reports: ScheduledDataReport[] = state.scheduledDataReports || [];

  const callJson = async <T,>(
    url: string,
    body?: unknown,
    method: 'POST' | 'DELETE' = 'POST'
  ): Promise<T> => {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
      });
      const json = (await res.json()) as T & { error?: string };
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      await onRefreshState();
      return json;
    } finally {
      setBusy(false);
    }
  };

  const parsePointsFromInput = (raw: string) =>
    raw
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .map((pair, idx) => {
        const [lbl, valStr] = pair.includes(':') ? pair.split(':') : [`P${idx + 1}`, pair];
        return { label: lbl.trim(), value: Number(valStr) };
      })
      .filter((p) => Number.isFinite(p.value));

  return (
    <div className="space-y-5">
      {/* Header & Top Metrics */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              {tx('Adat és Elemzés Stúdió')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tx(
                'CSV/XML profilozás · SVG grafikonok · Csak olvasható SQLite · Anomáliák · KPI kártyák · Vault adatcsatlakozók'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            <span>
              {tx('Adathalmazok:')} {datasets.length}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {tx('Grafikonok:')} {chartPresets.length}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {tx('KPI kártyák:')} {kpiCards.length}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              {state.settings.sqlReadOnlyEnforced !== false
                ? tx('SQL csak olvasható')
                : tx('SQL írás engedve')}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('datasets_charts')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'datasets_charts'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tx('CSV/XML Elemző & Grafikonok')}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sql_clean_reports')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'sql_clean_reports'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tx('SQLite Lekérdező, Tisztító & Export')}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('kpi_anomalies_connectors')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'kpi_anomalies_connectors'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tx('KPI Kártyák, Anomáliák & Csatlakozók')}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono">
          {statusMsg}
        </div>
      )}

      {subTab === 'datasets_charts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F181 */}
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx('1. CSV / TSV / SpreadsheetML Elemző')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={dsName}
                onChange={(e) => setDsName(e.target.value)}
                aria-label={tx('Adathalmaz neve')}
                placeholder={tx('Adathalmaz neve')}
                className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <select
                value={dsFormat}
                onChange={(e) => setDsFormat(e.target.value as typeof dsFormat)}
                aria-label={tx('Formátum')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="csv">CSV</option>
                <option value="tsv">TSV</option>
                <option value="spreadsheetml">Excel XML</option>
                <option value="json">JSON</option>
              </select>
            </div>
            <textarea
              rows={5}
              value={dsContent}
              onChange={(e) => setDsContent(e.target.value)}
              aria-label={tx('Adattartalom')}
              className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  try {
                    const out = await callJson<{ dataset: DataDatasetRecord }>(
                      '/api/batch08/data/datasets',
                      {
                        name: dsName,
                        content: dsContent,
                        format: dsFormat,
                      }
                    );
                    setSelectedDsId(out.dataset.id);
                    setStatusMsg(
                      tx(
                        'Adathalmaz feldolgozva: {0} sor, {1} oszlop.',
                        out.dataset.rowCount,
                        out.dataset.columns.length
                      )
                    );
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : tx('Hiba történt'));
                  }
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
              >
                {tx('Profilozás & Betöltés')}
              </button>
              <button
                type="button"
                onClick={() => setDsContent(SAMPLE_CSV)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Minta betöltése')}
              </button>
            </div>

            {activeDataset && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{activeDataset.name}</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {activeDataset.rowCount} {tx('sor')} · {activeDataset.columns.length}{' '}
                    {tx('oszlop')}
                  </span>
                </div>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                        <th className="py-1.5 px-2.5">{tx('Oszlop')}</th>
                        <th className="py-1.5 px-2.5">{tx('Típus')}</th>
                        <th className="py-1.5 px-2.5 text-right">{tx('Min / Max / Átlag')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeDataset.profiles.map((p) => (
                        <tr
                          key={p.name}
                          className="border-b border-slate-100 dark:border-slate-800/60"
                        >
                          <td className="py-1.5 px-2.5 font-medium">{p.name}</td>
                          <td className="py-1.5 px-2.5 font-mono text-slate-500">
                            {p.inferredType}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                            {p.inferredType === 'number'
                              ? `${p.min?.toLocaleString(intlLocale) ?? '-'} / ${p.max?.toLocaleString(intlLocale) ?? '-'} / ${p.mean?.toLocaleString(intlLocale) ?? '-'}`
                              : `${p.uniqueCount} ${tx('egyedi')}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={dsQuestion}
                    onChange={(e) => setDsQuestion(e.target.value)}
                    placeholder={tx('Kérdezz az adataidtól...')}
                    className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      try {
                        const out = await callJson<{ answer: string }>(
                          `/api/batch08/data/datasets/${activeDataset.id}/ask`,
                          {
                            question: dsQuestion,
                            useAi: state.settings.dataCloudAiAllowed === true,
                          }
                        );
                        setDsAnswer(out.answer);
                      } catch (err) {
                        setStatusMsg(err instanceof Error ? err.message : tx('Hiba történt'));
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                  >
                    {tx('Kérdezés')}
                  </button>
                </div>
                {dsAnswer && (
                  <pre className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[11px] font-mono whitespace-pre-wrap">
                    {dsAnswer}
                  </pre>
                )}
              </div>
            )}
          </div>

          {/* F182 Safe SVG Chart Builder */}
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {tx('2. Biztonságos SVG Grafikon-készítő')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={chartTitle}
                onChange={(e) => setChartTitle(e.target.value)}
                aria-label={tx('Grafikon címe')}
                placeholder={tx('Grafikon címe')}
                className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <select
                value={chartType}
                onChange={(e) => setChartType(e.target.value as DataChartPreset['chartType'])}
                aria-label={tx('Grafikon típusa')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="bar">{tx('Oszlop')}</option>
                <option value="line">{tx('Vonal')}</option>
                <option value="area">{tx('Terület')}</option>
                <option value="scatter">{tx('Pontdiagram')}</option>
              </select>
            </div>
            <input
              type="text"
              value={chartPointsText}
              onChange={(e) => setChartPointsText(e.target.value)}
              aria-label={tx('Adatpontok (Címke:Érték, ...)')}
              placeholder={tx('Címke:Érték vesszővel elválasztva...')}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                try {
                  const points = parsePointsFromInput(chartPointsText);
                  await callJson('/api/batch08/data/charts', {
                    title: chartTitle,
                    chartType,
                    points,
                    datasetId: activeDataset?.id,
                  });
                  setStatusMsg(tx('SVG grafikon elkészült ({0} pont).', points.length));
                } catch (err) {
                  setStatusMsg(err instanceof Error ? err.message : tx('Hiba történt'));
                }
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
            >
              {tx('Grafikon Generálása')}
            </button>

            {chartPresets.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                {tx(
                  'Még nincs elkészített SVG grafikon. Adj meg pontokat és kattints a Generálás gombra.'
                )}
              </p>
            ) : (
              <div className="space-y-3 pt-2">
                {chartPresets.slice(0, 2).map((ch) => (
                  <div
                    key={ch.id}
                    className="space-y-1.5 border border-slate-200 dark:border-slate-800 rounded-lg p-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{ch.title}</span>
                      <span className="font-mono text-slate-500">
                        {ch.chartType} · {ch.points.length} pt
                      </span>
                    </div>
                    <img
                      src={`data:image/svg+xml;base64,${ch.svgBase64}`}
                      alt={ch.title}
                      className="w-full h-auto rounded border border-slate-100 dark:border-slate-800 bg-white"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'sql_clean_reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F183 SQLite Explorer */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Database className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('3. SQLite Adatbázis-lekérdező (Read-Only Védelem)')}
              </h3>
              <span className="text-xs font-mono text-slate-500">
                {state.settings.sqlReadOnlyEnforced !== false ? 'READ-ONLY ON' : 'UNLOCKED'}
              </span>
            </div>
            <textarea
              rows={3}
              value={sqlText}
              onChange={(e) => setSqlText(e.target.value)}
              aria-label={tx('SQL lekérdezés')}
              className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const res = await fetch('/api/batch08/data/sql', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sql: sqlText }),
                  });
                  const json = (await res.json()) as { result: SqlQueryHistoryItem };
                  if (json.result) setLastSqlResult(json.result);
                  await onRefreshState();
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
              >
                {tx('SQL Futtatása')}
              </button>
              <button
                type="button"
                onClick={() =>
                  setSqlText(
                    'SELECT id, timestamp, type, source_agent_name, message FROM audit_logs ORDER BY timestamp DESC LIMIT 10;'
                  )
                }
                className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Audit minta')}
              </button>
            </div>

            {lastSqlResult && (
              <div className="space-y-2 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                {lastSqlResult.error ? (
                  <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 rounded font-mono">
                    {lastSqlResult.error}
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                          {lastSqlResult.columns.map((col) => (
                            <th key={col} className="py-1.5 px-2 font-mono">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {lastSqlResult.previewRows.slice(0, 12).map((row, idx) => (
                          <tr
                            key={idx}
                            className="border-b border-slate-100 dark:border-slate-800/50"
                          >
                            {lastSqlResult.columns.map((col) => (
                              <td
                                key={col}
                                className="py-1.5 px-2 font-mono truncate max-w-[220px]"
                              >
                                {String(row[col] ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* F184 + F185 + F188 */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold">
              {tx('4. Adattisztítás, Export & Ütemezett Riport')}
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!activeDataset || busy}
                  onClick={async () => {
                    if (!activeDataset) return;
                    const out = await callJson<{
                      beforeRowCount: number;
                      afterRowCount: number;
                      removedDuplicates: number;
                      normalizedCells: number;
                    }>(`/api/batch08/data/datasets/${activeDataset.id}/clean`, {});
                    setCleanResultText(
                      tx(
                        'Tisztítva: {0} -> {1} sor · {2} duplikátum törölve · {3} cella normalizálva.',
                        out.beforeRowCount,
                        out.afterRowCount,
                        out.removedDuplicates,
                        out.normalizedCells
                      )
                    );
                  }}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {tx('Aktív adathalmaz tisztítása')}
                </button>
              </div>
              {cleanResultText && (
                <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                  {cleanResultText}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="font-medium">
                {tx('Biztonságos Adat-Export (formula-injekció ellen védett)')}
              </div>
              <div className="flex gap-2">
                <select
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as typeof exportFormat)}
                  aria-label={tx('Export formátum')}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                >
                  <option value="csv">CSV</option>
                  <option value="json">JSON</option>
                  <option value="markdown">Markdown</option>
                  <option value="html_table">HTML Tábla</option>
                  <option value="spreadsheetml">Excel XML</option>
                </select>
                <button
                  type="button"
                  disabled={!activeDataset || busy}
                  onClick={async () => {
                    if (!activeDataset) return;
                    const out = await callJson<{ content: string; fileName: string }>(
                      `/api/batch08/data/datasets/${activeDataset.id}/export`,
                      { format: exportFormat }
                    );
                    setExportPreview(out.content.slice(0, 600));
                    setStatusMsg(tx('Export elkészült: {0}', out.fileName));
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  {tx('Exportálás')}
                </button>
              </div>
              {exportPreview && (
                <pre className="p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[11px] font-mono max-h-32 overflow-y-auto whitespace-pre-wrap">
                  {exportPreview}
                </pre>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="font-medium">{tx('Ütemezett Riport Generátor')}</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <select
                  value={reportFormat}
                  onChange={(e) => setReportFormat(e.target.value as typeof reportFormat)}
                  className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                >
                  <option value="markdown">MD</option>
                  <option value="csv">CSV</option>
                  <option value="html">HTML</option>
                </select>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    await callJson('/api/batch08/data/reports', {
                      title: reportTitle,
                      sourceKind: activeDataset ? 'dataset' : 'kpi',
                      sourceRef: activeDataset?.id || 'default',
                      format: reportFormat,
                    });
                    setStatusMsg(tx('Riport generálva.'));
                  }}
                  className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium whitespace-nowrap shrink-0"
                >
                  {tx('Generálás')}
                </button>
              </div>
              {reports[0] && (
                <pre className="p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[11px] font-mono max-h-28 overflow-y-auto whitespace-pre-wrap">
                  {reports[0].lastOutput}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'kpi_anomalies_connectors' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F187 KPI builder */}
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {tx('5. „Ma” Oldal KPI Kártyák Kezelése')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                value={kpiTitle}
                onChange={(e) => setKpiTitle(e.target.value)}
                placeholder={tx('KPI neve (pl. Havi bevétel)')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={kpiValue}
                onChange={(e) => setKpiValue(e.target.value)}
                placeholder={tx('Érték (pl. 1 250 000 Ft)')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={kpiDelta}
                onChange={(e) => setKpiDelta(e.target.value)}
                placeholder={tx('Változás (pl. +14% vs múlt hó)')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <select
                value={kpiStatus}
                onChange={(e) => setKpiStatus(e.target.value as DataKpiCard['status'])}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="nominal">{tx('Rendben')}</option>
                <option value="warning">{tx('Figyelmeztetés')}</option>
                <option value="critical">{tx('Kritikus')}</option>
              </select>
            </div>
            <button
              type="button"
              disabled={busy || !kpiTitle.trim() || !kpiValue.trim()}
              onClick={async () => {
                await callJson('/api/batch08/data/kpis', {
                  title: kpiTitle,
                  valueText: kpiValue,
                  deltaText: kpiDelta,
                  status: kpiStatus,
                  trend: kpiDelta.startsWith('-')
                    ? 'down'
                    : kpiDelta.startsWith('+')
                      ? 'up'
                      : 'flat',
                  pinnedToToday: true,
                });
                setKpiTitle('');
                setKpiValue('');
                setKpiDelta('');
                setStatusMsg(tx('KPI kártya kitűzve a Ma oldalra.'));
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              {tx('Kitűzés a Ma oldalra')}
            </button>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
              {kpiCards.map((k) => (
                <div
                  key={k.id}
                  className="flex items-center justify-between gap-2 p-2.5 border border-slate-200 dark:border-slate-800 rounded-lg"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{k.title}</div>
                    <div className="font-mono tabular-nums text-slate-500">
                      {k.valueText} {k.deltaText ? `· ${k.deltaText}` : ''} · {k.status}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={tx('KPI törlése: {0}', k.title)}
                    onClick={() =>
                      void callJson(`/api/batch08/data/kpis/${k.id}`, undefined, 'DELETE')
                    }
                    className="p-1.5 text-slate-400 hover:text-red-600 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* F186 + F189 + F190 */}
          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Activity className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('6. Idősor Anomália & Trend-előrejelzés')}
              </h3>
              <div className="flex gap-2 text-xs">
                <input
                  type="text"
                  value={seriesInput}
                  onChange={(e) => setSeriesInput(e.target.value)}
                  aria-label={tx('Számsorozat')}
                  className="flex-1 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={horizon}
                  onChange={(e) => setHorizon(Number(e.target.value) || 3)}
                  aria-label={tx('Előrejelzési lépések')}
                  className="w-16 px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const values = seriesInput
                      .split(',')
                      .map((s) => Number(s.trim()))
                      .filter(Number.isFinite);
                    const res = await callJson<{
                      analysis: {
                        mean: number;
                        stdDev: number;
                        anomalies: Array<{
                          label: string;
                          value: number;
                          zScore: number;
                          direction: string;
                        }>;
                      };
                    }>('/api/batch08/data/anomalies', { values });
                    const list = res.analysis.anomalies
                      .map((a) => `${a.label}=${a.value} (z=${a.zScore}, ${a.direction})`)
                      .join('; ');
                    setAnomalyOut(
                      tx(
                        'Átlag: {0} · Szórás: {1} · Anomáliák: {2}',
                        res.analysis.mean,
                        res.analysis.stdDev,
                        list || tx('nincs kiugrás')
                      )
                    );
                  }}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Anomália-keresés')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const values = seriesInput
                      .split(',')
                      .map((s) => Number(s.trim()))
                      .filter(Number.isFinite);
                    const res = await callJson<{
                      forecast: {
                        trendDirection: string;
                        slope: number;
                        rSquared: number;
                        forecast: Array<{ label: string; linearValue: number }>;
                      };
                    }>('/api/batch08/data/forecast', { values, horizon });
                    const pts = res.forecast.forecast
                      .map((f) => `${f.label}: ${f.linearValue}`)
                      .join(', ');
                    setForecastOut(
                      tx(
                        'Trend: {0} (meredekség={1}, R²={2}) · Előrejelzés: {3}',
                        res.forecast.trendDirection,
                        res.forecast.slope,
                        res.forecast.rSquared,
                        pts
                      )
                    );
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium whitespace-nowrap shrink-0"
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  {tx('Trend-előrejelzés')}
                </button>
              </div>
              {anomalyOut && (
                <div className="text-xs font-mono text-slate-700 dark:text-slate-300">
                  {anomalyOut}
                </div>
              )}
              {forecastOut && (
                <div className="text-xs font-mono text-slate-700 dark:text-slate-300">
                  {forecastOut}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('7. Védett Adatforrás-csatlakozók (Vault Titokkezelés)')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <input
                  type="text"
                  value={connName}
                  onChange={(e) => setConnName(e.target.value)}
                  placeholder={tx('Csatlakozó neve')}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <select
                  value={connKind}
                  onChange={(e) => setConnKind(e.target.value as DataConnectorConfig['kind'])}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                >
                  <option value="rest_json">REST JSON API</option>
                  <option value="csv_url">CSV URL</option>
                </select>
                <input
                  type="url"
                  value={connUrl}
                  onChange={(e) => setConnUrl(e.target.value)}
                  placeholder="https://api.example.com/metrics.csv"
                  className="sm:col-span-2 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={connHeader}
                  onChange={(e) => setConnHeader(e.target.value)}
                  placeholder={tx('Fejléc neve (pl. Authorization)')}
                  className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <input
                  type="password"
                  value={connSecret}
                  onChange={(e) => setConnSecret(e.target.value)}
                  placeholder={tx('API kulcs (csak Vault-ba kerül)')}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
              </div>
              <button
                type="button"
                disabled={busy || !connName.trim() || !connUrl.trim()}
                onClick={async () => {
                  try {
                    await callJson('/api/batch08/data/connectors', {
                      name: connName,
                      kind: connKind,
                      endpointUrl: connUrl,
                      authHeaderName: connHeader,
                      secretToken: connSecret,
                    });
                    setConnName('');
                    setConnUrl('');
                    setConnSecret('');
                    setStatusMsg(tx('Adatforrás elmentve (kulcs titkosítva a Vault-ban).'));
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : tx('Hiba történt'));
                  }
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {tx('+ Csatlakozó Mentése')}
              </button>

              {connectors.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                  {connectors.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 p-2 border border-slate-200 dark:border-slate-800 rounded"
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">
                          {c.name} · {c.hasSecret ? tx('Vault kulcs aktív') : tx('Nincs kulcs')}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 truncate">
                          {c.endpointUrl} · {c.lastStatus}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          const res = await callJson<{ connector: DataConnectorConfig }>(
                            `/api/batch08/data/connectors/${c.id}/sync`,
                            {}
                          );
                          setStatusMsg(
                            tx(
                              'Szinkronizálás: {0} ({1})',
                              res.connector.name,
                              res.connector.lastStatus
                            )
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                      >
                        <RefreshCw className="h-3 w-3" />
                        {tx('Szinkron')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
