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

export function WorkbenchViewSection1(props: { ctx: Record<string, any> }) {
  const {
    onRefreshState,
    setStatusMsg,
    setToolDesc,
    setToolKind,
    setToolName,
    setToolTarget,
    state,
    subTab,
    toolDesc,
    toolKind,
    toolName,
    toolTarget,
    tx,
  } = props.ctx;
  return (
    <>
      {subTab === 'tools' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={async (e: any) => {
              e.preventDefault();
              if (!toolName.trim() || !toolTarget.trim()) return;
              const r = await fetch('/api/tools/dynamic', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name: toolName.trim(),
                  description: toolDesc.trim() || toolName.trim(),
                  kind: toolKind,
                  targetOrCode: toolTarget.trim(),
                }),
              });
              const d = (await r.json()) as { error?: string; tool?: DynamicToolDef };
              if (!r.ok) {
                setStatusMsg(d.error || tx('Eszköz létrehozási hiba'));
              } else {
                setToolName('');
                setToolDesc('');
                setToolTarget('');
                setStatusMsg(tx('Dinamikus eszköz regisztrálva: {0}', d.tool?.name || ''));
                await onRefreshState();
              }
            }}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
          >
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Wrench className="h-4 w-4 text-slate-700" />
              {tx('Új Dinamikus Ágens Eszköz')}
            </h2>
            <p className="text-xs text-slate-500">
              {tx(
                'Az itt felvett eszközök azonnal elérhetővé válnak minden ágens tool-hívásában (ReAct ciklusban).'
              )}
            </p>
            <input
              type="text"
              value={toolName}
              onChange={(e: any) => setToolName(e.target.value)}
              placeholder={tx('Eszköz neve (pl. btc_eur_arfolyam)')}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              value={toolDesc}
              onChange={(e: any) => setToolDesc(e.target.value)}
              placeholder={tx('Mit csinál az eszköz? (pl. Lekéri a jelenlegi EUR/HUF árfolyamot)')}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <select
              value={toolKind}
              onChange={(e: any) => setToolKind(e.target.value as DynamicToolDef['kind'])}
              aria-label={tx('Eszköz típusa')}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="http_get">{tx('HTTP GET végpont ({{input}} paraméterrel)')}</option>
              <option value="http_post">{tx('HTTP POST végpont (JSON input)')}</option>
              <option value="sandbox_js">{tx('Elszigetelt JavaScript (node --permission)')}</option>
            </select>
            <textarea
              rows={4}
              value={toolTarget}
              onChange={(e: any) => setToolTarget(e.target.value)}
              placeholder={
                toolKind === 'sandbox_js'
                  ? 'const x = Number(INPUT || 1); console.log(JSON.stringify({ result: x * 2 }));'
                  : 'https://api.frankfurter.app/latest?from=EUR&to=HUF'
              }
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              {tx('Eszköz Regisztrálása')}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-slate-900">
              {tx('Aktív Dinamikus Eszközök')}
            </h3>
            {(state.dynamicTools || []).length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                {tx('Még nincs létrehozott egyedi eszköz.')}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto">
                {(state.dynamicTools || []).map((t: any) => (
                  <div
                    key={t.id}
                    className="p-3 border border-slate-200 rounded-lg space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-slate-900">{t.name}</span> ·{' '}
                        <span className="font-mono text-slate-500">{t.kind}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/tools/dynamic/${t.id}`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ enabled: !t.enabled }),
                            });
                            await onRefreshState();
                          }}
                          className={`px-2 py-0.5 text-[11px] rounded border whitespace-nowrap shrink-0 ${
                            t.enabled
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white text-slate-600 border-slate-300'
                          }`}
                        >
                          {t.enabled ? tx('Aktív') : tx('Tiltva')}
                        </button>
                        <button
                          type="button"
                          aria-label={tx('Delete tool {0}', t.name)}
                          onClick={async () => {
                            await fetch(`/api/tools/dynamic/${t.id}`, { method: 'DELETE' });
                            await onRefreshState();
                          }}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="text-slate-600">{t.description}</div>
                    <pre className="p-2 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] overflow-x-auto">
                      {t.targetOrCode}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
