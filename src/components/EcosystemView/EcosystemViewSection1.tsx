import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  Compass,
  CreditCard,
  Download,
  Eye,
  GitBranch,
  Globe,
  HeartPulse,
  Home,
  ListChecks,
  Mail,
  Mic,
  Package,
  Play,
  Plus,
  RefreshCw,
  Reply,
  Rss,
  Share2,
  Sliders,
  Timer,
  Trash2,
  Upload,
  Users,
  Wallet,
  Webhook,
  Workflow,
  Youtube,
} from 'lucide-react';
import type { NovaSwarmState, ScheduleAwareness, WorkflowStep } from '../../../shared/types';
import { useLocale } from '../../locales/translations';
import { InfoHint } from '../InfoHint';

export function EcosystemViewSection1(props: { ctx: Record<string, any> }) {
  const {
    onRefreshState,
    setStatusMsg,
    setStepPayload,
    setStepTarget,
    setStepType,
    setWfAction,
    setWfCond,
    setWfName,
    setWfPayload,
    setWfSteps,
    setWfTrigCfg,
    setWfTrigger,
    state,
    stepPayload,
    stepTarget,
    stepType,
    tab,
    tx,
    wfAction,
    wfCond,
    wfName,
    wfPayload,
    wfSteps,
    wfTrigCfg,
    wfTrigger,
  } = props.ctx;
  return (
    <>
      {tab === 'workflows' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              {tx('Automatizált Munkafolyamatok (Trigger → Feltétel → Többlépcsős Művelet)')}
            </h2>
            <button
              type="button"
              onClick={async () => {
                const r = await fetch('/api/smarthome/ha/evaluate', { method: 'POST' });
                const d = (await r.json()) as { triggered?: number };
                setStatusMsg(
                  tx(
                    'Home Assistant trigger kiértékelés kész: {0} folyamat indult.',
                    d.triggered ?? 0
                  )
                );
                await onRefreshState();
              }}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {tx('HA Trigger Kiértékelés')}
            </button>
          </div>
          <form
            onSubmit={async (e: any) => {
              e.preventDefault();
              if (!wfName.trim() || (!wfPayload.trim() && wfSteps.length === 0)) return;
              await fetch('/api/workflows', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name: wfName,
                  triggerType: wfTrigger,
                  triggerConfig: wfTrigCfg,
                  conditionExpr: wfCond,
                  actionType: wfAction,
                  actionPayload: wfPayload || wfSteps[0]?.payload || '',
                  steps: wfSteps.length > 0 ? wfSteps : undefined,
                }),
              });
              setWfName('');
              setWfPayload('');
              setWfSteps([]);
              await onRefreshState();
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2"
          >
            <input
              type="text"
              value={wfName}
              onChange={(e: any) => setWfName(e.target.value)}
              placeholder={tx('Munkafolyamat neve')}
              className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
            />
            <select
              value={wfTrigger}
              onChange={(e: any) => setWfTrigger(e.target.value as typeof wfTrigger)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
            >
              <option value="manual">{tx('Manuális')}</option>
              <option value="cron">{tx('Időzített (perc)')}</option>
              <option value="webhook">{tx('Webhook')}</option>
              <option value="uptime_down">{tx('Uptime hiba')}</option>
              <option value="feed_item">{tx('Új RSS hír')}</option>
              <option value="ha_state">{tx('Home Assistant állapot')}</option>
            </select>
            <input
              type="text"
              value={wfTrigCfg}
              onChange={(e: any) => setWfTrigCfg(e.target.value)}
              placeholder={
                wfTrigger === 'ha_state' ? tx('pl. sensor.temp>28') : tx('Intervallum (perc)')
              }
              className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
            />
            <select
              value={wfAction}
              onChange={(e: any) => setWfAction(e.target.value as typeof wfAction)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
            >
              <option value="agent_prompt">{tx('Ágens futtatás')}</option>
              <option value="kanban_create">{tx('Kanban kártya')}</option>
              <option value="notify">{tx('Telegram értesítés')}</option>
            </select>
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
            >
              {tx('+ Létrehozás')}
            </button>
            <input
              type="text"
              value={wfCond}
              onChange={(e: any) => setWfCond(e.target.value)}
              placeholder={tx('Feltétel kulcsszó (opcionális)')}
              className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-200 rounded"
            />
            <input
              type="text"
              value={wfPayload}
              onChange={(e: any) => setWfPayload(e.target.value)}
              placeholder={tx('Prompt / Üzenet ({{payload}} behelyettesítéssel)...')}
              className="sm:col-span-4 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
            />
          </form>

          {/* M51 Multi-step sequential workflow pipeline builder */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <div className="text-xs font-semibold text-slate-800">
              {tx(
                'Többlépcsős Munkafolyamat Lánc ({0} lépés · opcionális, {{prev}} továbbadással)',
                wfSteps.length
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
              <select
                value={stepType}
                onChange={(e: any) => setStepType(e.target.value as WorkflowStep['type'])}
                className="px-2 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="web_search">{tx('Web Keresés')}</option>
                <option value="http_call">{tx('HTTP Hívás')}</option>
                <option value="agent_prompt">{tx('Ágens Prompt')}</option>
                <option value="kanban_create">{tx('Kanban Létrehozás')}</option>
                <option value="notify">{tx('Telegram Értesítés')}</option>
              </select>
              <input
                type="text"
                value={stepTarget}
                onChange={(e: any) => setStepTarget(e.target.value)}
                placeholder={tx('Cél (ágens ID / URL / opc.)')}
                className="px-2 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <input
                type="text"
                value={stepPayload}
                onChange={(e: any) => setStepPayload(e.target.value)}
                placeholder={tx('Lépés tartalma ({{prev}} / {{payload}})...')}
                className="sm:col-span-3 px-2 py-1.5 text-xs border border-slate-300 rounded"
              />
              <button
                type="button"
                onClick={() => {
                  if (!stepPayload.trim() && !stepTarget.trim()) return;
                  setWfSteps((prev: any) => [
                    ...prev,
                    { type: stepType, target: stepTarget.trim(), payload: stepPayload.trim() },
                  ]);
                  setStepTarget('');
                  setStepPayload('');
                }}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white rounded hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                {tx('+ Lépés')}
              </button>
            </div>
            {wfSteps.length > 0 && (
              <div className="space-y-1">
                {wfSteps.map((st: any, idx: any) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 text-xs font-mono bg-white border border-slate-200 px-2.5 py-1.5 rounded"
                  >
                    <span className="truncate">
                      {idx + 1}. [{st.type}] {st.target ? `(${st.target}) ` : ''}
                      {st.payload}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setWfSteps((prev: any) => prev.filter((_: any, i: any) => i !== idx))
                      }
                      className="text-slate-400 hover:text-red-600 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            {state.workflows.length === 0 ? (
              <p className="text-xs text-slate-500">{tx('Nincs még felvett munkafolyamat.')}</p>
            ) : (
              state.workflows.map((wf: any) => (
                <div
                  key={wf.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {wf.name} ·{' '}
                      <span className="font-mono text-slate-600">
                        {wf.triggerType}
                        {wf.triggerConfig ? `(${wf.triggerConfig})` : ''} →{' '}
                        {wf.steps?.length ? tx('{0} lépéses lánc', wf.steps.length) : wf.actionType}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {tx('Futások:')} {wf.runCount} · {tx('Utolsó:')}{' '}
                      {wf.lastStatus || tx('még nem futott')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch(`/api/workflows/${wf.id}/run`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ payload: tx('Manuális tesztindítás') }),
                        });
                        const d = (await r.json()) as { status?: string; output?: string };
                        setStatusMsg(
                          tx('Workflow eredmény: {0} — {1}', d.status || '', d.output || '')
                        );
                        await onRefreshState();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
                    >
                      <Play className="h-3 w-3" />
                      {tx('Futtatás')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/workflows/${wf.id}`, { method: 'DELETE' });
                        await onRefreshState();
                      }}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </>
  );
}
