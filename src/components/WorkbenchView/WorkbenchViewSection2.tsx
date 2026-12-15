import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Code2,
  Database,
  Download,
  FileAudio,
  FileSpreadsheet,
  FileText,
  Flame,
  GitCompare,
  Globe,
  GraduationCap,
  Languages,
  Play,
  Plus,
  Printer,
  Rocket,
  Scale,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  Agent,
  DynamicToolDef,
  FlashcardItem,
  NovaSwarmState,
  ProviderId,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';
import { InfoHint } from '../InfoHint';

export function WorkbenchViewSection2(props: { ctx: Record<string, any> }) {
  const {
    apiBody,
    apiBusy,
    apiHeaders,
    apiMethod,
    apiName,
    apiOut,
    apiUrl,
    dbConnId,
    dbEngine,
    dbErr,
    dbName,
    dbRows,
    dbSql,
    dbTarget,
    onRefreshState,
    setApiBody,
    setApiBusy,
    setApiHeaders,
    setApiMethod,
    setApiName,
    setApiOut,
    setApiUrl,
    setDbConnId,
    setDbEngine,
    setDbErr,
    setDbName,
    setDbRows,
    setDbSql,
    setDbTarget,
    state,
    subTab,
    tx,
  } = props.ctx;
  return (
    <>
      {subTab === 'api_sql' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Send className="h-4 w-4 text-slate-700" />
              {tx('API Teszt Stúdió (HTTP / REST)')}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                value={apiMethod}
                onChange={(e: any) => setApiMethod(e.target.value as typeof apiMethod)}
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded bg-white"
              >
                {(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const).map((m: any) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <input
                type="url"
                value={apiUrl}
                onChange={(e: any) => setApiUrl(e.target.value)}
                placeholder="https://..."
                className="sm:col-span-2 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <input
                type="text"
                value={apiName}
                onChange={(e: any) => setApiName(e.target.value)}
                placeholder={tx('Mentési név (opc.)')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
            </div>
            <textarea
              rows={2}
              value={apiHeaders}
              onChange={(e: any) => setApiHeaders(e.target.value)}
              placeholder={tx('Fejléc JSON {"Accept":"application/json"}')}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
            />
            {apiMethod !== 'GET' && (
              <textarea
                rows={3}
                value={apiBody}
                onChange={(e: any) => setApiBody(e.target.value)}
                placeholder={tx('Request body (JSON / text)...')}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
            )}
            <button
              type="button"
              disabled={apiBusy || !apiUrl.trim()}
              onClick={async () => {
                setApiBusy(true);
                try {
                  const r = await fetch('/api/api-studio/execute', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      name: apiName.trim() || undefined,
                      method: apiMethod,
                      url: apiUrl.trim(),
                      headersJson: apiHeaders,
                      body: apiBody,
                      save: Boolean(apiName.trim()),
                    }),
                  });
                  const d = (await r.json()) as {
                    status?: number;
                    latencyMs?: number;
                    responseBody?: string;
                    error?: string;
                  };
                  setApiOut({
                    status: d.status,
                    latencyMs: d.latencyMs,
                    body: d.responseBody,
                    error: d.error,
                  });
                  await onRefreshState();
                } finally {
                  setApiBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              {apiBusy ? tx('Küldés...') : tx('Kérés Végrehajtása')}
            </button>
            {apiOut && (
              <div className="space-y-1">
                <div className="text-[11px] font-mono tabular-nums text-slate-600">
                  HTTP {apiOut.status ?? '-'} · {apiOut.latencyMs ?? 0}ms{' '}
                  {apiOut.error ? `· ${apiOut.error}` : ''}
                </div>
                <pre className="p-2.5 bg-slate-900 text-slate-100 rounded text-[11px] font-mono max-h-44 overflow-auto whitespace-pre-wrap">
                  {apiOut.body || apiOut.error}
                </pre>
              </div>
            )}
            {(state.savedApiRequests || []).length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1.5 max-h-40 overflow-y-auto">
                {(state.savedApiRequests || []).map((req: any) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between text-xs p-2 border border-slate-200 rounded"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setApiName(req.name);
                        setApiMethod(req.method);
                        setApiUrl(req.url);
                        setApiHeaders(req.headersJson);
                        setApiBody(req.body);
                      }}
                      className="text-start font-mono truncate flex-1 hover:underline"
                    >
                      {req.method} {req.name} ({req.lastStatus ?? '-'})
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/api-studio/requests/${req.id}`, { method: 'DELETE' });
                        await onRefreshState();
                      }}
                      className="text-slate-400 hover:text-red-600 ms-2"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Database className="h-4 w-4 text-slate-700" />
              {tx('Adatbázis Felfedező (Csak Olvasás · SQLite / PostgreSQL)')}
            </h2>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                if (!dbName.trim() || !dbTarget.trim()) return;
                const r = await fetch('/api/db/connections', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: dbName.trim(),
                    engine: dbEngine,
                    target: dbTarget.trim(),
                  }),
                });
                const d = (await r.json()) as { connection?: { id: string } };
                if (d.connection) setDbConnId(d.connection.id);
                setDbName('');
                setDbTarget('');
                await onRefreshState();
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2"
            >
              <input
                type="text"
                value={dbName}
                onChange={(e: any) => setDbName(e.target.value)}
                placeholder={tx('Kapcsolat neve')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <select
                value={dbEngine}
                onChange={(e: any) => setDbEngine(e.target.value as 'sqlite' | 'postgres')}
                className="px-2 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="sqlite">{tx('SQLite fájl')}</option>
                <option value="postgres">{tx('PostgreSQL DSN')}</option>
              </select>
              <input
                type="text"
                value={dbTarget}
                onChange={(e: any) => setDbTarget(e.target.value)}
                placeholder={dbEngine === 'sqlite' ? tx('/útvonal/db.sqlite') : 'postgres://...'}
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
              >
                {tx('+ Kapcsolat')}
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              <select
                value={dbConnId}
                onChange={(e: any) => setDbConnId(e.target.value)}
                aria-label={tx('Aktív adatbázis kapcsolat')}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="">{tx('Válassz mentett kapcsolatot...')}</option>
                {(state.databaseConnections || []).map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.engine}: {c.target})
                  </option>
                ))}
              </select>
              {dbConnId && (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/db/connections/${dbConnId}`, { method: 'DELETE' });
                    setDbConnId('');
                    await onRefreshState();
                  }}
                  className="px-2.5 py-1.5 text-xs text-red-700 border border-red-200 rounded hover:bg-red-50"
                >
                  {tx('Törlés')}
                </button>
              )}
            </div>

            <textarea
              rows={3}
              value={dbSql}
              onChange={(e: any) => setDbSql(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
            />
            <button
              type="button"
              disabled={!dbConnId}
              onClick={async () => {
                setDbErr(null);
                const r = await fetch('/api/db/query', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ connectionId: dbConnId, sql: dbSql }),
                });
                const d = (await r.json()) as {
                  rows?: Array<Record<string, unknown>>;
                  error?: string;
                };
                if (!r.ok) {
                  setDbErr(d.error || tx('SQL hiba'));
                  setDbRows([]);
                } else {
                  setDbRows(d.rows || []);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              {tx('SELECT Futtatása')}
            </button>
            {dbErr && <div className="text-xs font-mono text-red-700">{dbErr}</div>}
            {dbRows.length > 0 && (
              <div className="overflow-x-auto max-h-56 border border-slate-200 rounded">
                <table className="w-full text-start text-[11px] font-mono border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      {Object.keys(dbRows[0]).map((col: any) => (
                        <th key={col} className="py-1.5 px-2 font-semibold">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dbRows.slice(0, 50).map((row: any, idx: any) => (
                      <tr key={idx}>
                        {Object.values(row).map((val: any, cIdx: any) => (
                          <td key={cIdx} className="py-1 px-2 truncate max-w-[180px]">
                            {String(val ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
