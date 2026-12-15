import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  Clock,
  Copy,
  Cpu,
  Flame,
  Gauge,
  Key,
  Layers,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
  Zap,
} from 'lucide-react';
import type {
  GatewayAnalytics,
  KeyModelMatrixEntry,
  LanguageCode,
  ModelInfo,
  ProviderId,
  QueuedRequestSummary,
  QuotaStatus,
  RoutedCallLogEntry,
  Settings,
  TaskType,
  VirtualKey,
} from '../../../../../shared/types';
import { useLocale, type PhraseKey } from '../../../../locales/translations';
import { CollapsibleSection } from '../../../ui/SharedPrimitives';
import type { UiComplexityMode } from '../../../../utils/uiPrefs';

const PROVIDERS: ProviderId[] = [
  'gemini',
  'openrouter',
  'openai',
  'anthropic',
  'bedrock',
  'ollama',
];

export function ModelsRouterViewSection1Section1Part1(props: { ctx: Record<string, any> }) {
  const {
    cacheSize,
    effectiveLogs,
    freeOnlyFilter,
    gatewayAnalytics,
    handleClearCache,
    handleCreateVirtualKey,
    handleRevokeVirtualKey,
    handleToggleGatewayFlag,
    handleToggleVirtualKey,
    intlLocale,
    proxyEndpoint,
    revealedRawKey,
    setFreeOnlyFilter,
    setVkAllowedIps,
    setVkBudget,
    setVkExpiresAt,
    setVkModels,
    setVkName,
    setVkRpm,
    settings,
    t,
    tx,
    uiComplexityMode,
    virtualKeys,
    visibleModels,
    vkAllowedIps,
    vkBudget,
    vkExpiresAt,
    vkModels,
    vkName,
    vkRpm,
  } = props.ctx;
  return (
    <>
      <CollapsibleSection
        title={tx('Útvonalválasztási Napló, Felfedezett Modellek & AI Gateway')}
        subtitle={tx('Utolsó 20 router döntés, modell-lista, virtuális API kulcsok és Guardrails')}
        badgeText={tx('Haladó')}
        defaultOpen={uiComplexityMode === 'advanced'}
        forceOpen={uiComplexityMode === 'advanced' ? true : undefined}
      >
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Activity className="h-4 w-4 text-slate-700" />
                {tx('Utolsó 20 Útvonalválasztás (Átláthatósági Napló)')}
              </h2>
              <div className="overflow-x-auto max-h-[360px]">
                <table className="w-full text-start border-collapse text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-1.5 px-2 font-medium">{tx('Idő / Feladat')}</th>
                      <th className="py-1.5 px-2 font-medium">{tx('Modell & Kulcs')}</th>
                      <th className="py-1.5 px-2 font-medium">{tx('Váltás oka')}</th>
                      <th className="py-1.5 px-2 font-medium text-end">{tx('Ms / Ár')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {effectiveLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-500">
                          {tx('Még nem történt AI modellhívás.')}
                        </td>
                      </tr>
                    ) : (
                      effectiveLogs.slice(0, 20).map((log: any) => (
                        <tr key={log.id} className="hover:bg-slate-50">
                          <td className="py-1.5 px-2 font-mono text-[11px] text-slate-600">
                            <div>{new Date(log.timestamp).toLocaleTimeString(intlLocale)}</div>
                            <div className="text-slate-900 font-semibold">{log.taskType}</div>
                          </td>
                          <td className="py-1.5 px-2 font-mono text-[11px]">
                            <div className="text-slate-900">
                              {log.provider}/{log.modelId}
                              {log.degradedMode && (
                                <span className="ms-1 px-1 py-0.5 text-[9px] bg-amber-100 text-amber-800 rounded">
                                  {tx('DEGRADÁLT')}
                                </span>
                              )}
                            </div>
                            <div className="text-slate-500">
                              {log.keyLabel} ({log.maskedKey})
                            </div>
                          </td>
                          <td
                            className="py-1.5 px-2 text-[11px] text-slate-600 max-w-[200px] truncate"
                            title={log.switchReason || ''}
                          >
                            {log.switchReason || (log.ok ? 'OK' : log.error || tx('Hiba'))}
                          </td>
                          <td className="py-1.5 px-2 text-end font-mono tabular-nums text-[11px]">
                            <div>{log.latencyMs}ms</div>
                            <div className="text-slate-500">${log.costUsd.toFixed(4)}</div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  {tx('Dinamikusan Felfedezett Modellek (')}
                  {visibleModels.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setFreeOnlyFilter((v: any) => !v)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border ${
                    freeOnlyFilter
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {tx('Csak $0 Ingyenes / Lokális')}
                </button>
              </div>

              <div className="overflow-x-auto max-h-[340px]">
                <table className="w-full text-start border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pe-3 font-medium">{tx('Modell ID')}</th>
                      <th className="py-2 pe-3 font-medium">{tx('Szolgáltató')}</th>
                      <th className="py-2 pe-3 font-medium">{tx('Kategória')}</th>
                      <th className="py-2 pe-3 font-medium text-end">{tx('Bemenet $/1M')}</th>
                      <th className="py-2 font-medium text-end">{tx('Forrás')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleModels.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          {tx('Kattints a „')}
                          {t('discoverModels')}
                          {tx('” gombra az élő végpontok lekérdezéséhez.')}
                        </td>
                      </tr>
                    ) : (
                      visibleModels.map((m: any) => (
                        <tr key={`${m.provider}-${m.id}`} className="hover:bg-slate-50">
                          <td className="py-2 pe-3 font-mono text-slate-900">{m.id}</td>
                          <td className="py-2 pe-3 text-slate-600">{m.provider}</td>
                          <td className="py-2 pe-3 text-slate-600">{m.tier}</td>
                          <td className="py-2 pe-3 text-end font-mono tabular-nums">
                            {m.isFree ? '$0.00' : `$${m.inputCostPer1M.toFixed(2)}`}
                          </td>
                          <td className="py-2 text-end text-slate-500">{m.source}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* OpenAI-Compatible AI Gateway, Virtual Keys, Cache & Guardrails */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <Key className="h-4 w-4 text-slate-700" />
                    {tx('AI Gateway & Virtuális Kulcsok (/v1/*)')}
                  </h2>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">{proxyEndpoint}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard?.writeText(proxyEndpoint)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
                >
                  <Copy className="h-3 w-3" />
                  {tx('URL Másolás')}
                </button>
              </div>

              <form
                onSubmit={handleCreateVirtualKey}
                className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-100"
              >
                <input
                  type="text"
                  value={vkName}
                  onChange={(e: any) => setVkName(e.target.value)}
                  placeholder={tx('Kulcs neve (pl. Cursor)')}
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={vkBudget}
                  onChange={(e: any) => setVkBudget(Number(e.target.value))}
                  aria-label={tx('Virtuális kulcs max USD keret')}
                  title={tx('Max USD keret')}
                  className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <input
                  type="number"
                  min="1"
                  value={vkRpm}
                  onChange={(e: any) => setVkRpm(Number(e.target.value))}
                  aria-label={tx('Virtuális kulcs RPM limit')}
                  title={tx('RPM limit')}
                  className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {tx('API Kulcs')}
                </button>
                <input
                  type="text"
                  value={vkModels}
                  onChange={(e: any) => setVkModels(e.target.value)}
                  placeholder={tx('Engedélyezett modellek vesszővel (üres = mind)')}
                  className="sm:col-span-5 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded"
                />
                <input
                  type="datetime-local"
                  value={vkExpiresAt}
                  onChange={(e: any) => setVkExpiresAt(e.target.value)}
                  aria-label={tx('Lejárat (opcionális)')}
                  title={tx('Lejárat (opcionális)')}
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded"
                />
                <input
                  type="text"
                  value={vkAllowedIps}
                  onChange={(e: any) => setVkAllowedIps(e.target.value)}
                  placeholder={tx('Engedélyezett IP / CIDR (pl. 192.168.1.0/24)')}
                  className="sm:col-span-3 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded"
                />
              </form>

              {revealedRawKey && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs space-y-1">
                  <div className="font-semibold text-emerald-900">
                    {tx('Új Virtuális API Kulcs (másold ki most, később csak maszkolva látszik):')}
                  </div>
                  <div className="font-mono text-emerald-800 break-all">{revealedRawKey}</div>
                </div>
              )}

              <div className="space-y-2 max-h-[210px] overflow-y-auto">
                {virtualKeys.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {tx(
                      'Még nincs virtuális kulcs — a /v1/chat/completions nyitott helyi módban fut amíg kulcsot nem hozol létre.'
                    )}
                  </p>
                ) : (
                  virtualKeys.map((vk: any) => (
                    <div
                      key={vk.id}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {vk.name}{' '}
                          <span className="font-mono text-slate-500">({vk.maskedKey})</span>
                        </div>
                        <div className="font-mono tabular-nums text-[11px] text-slate-600">
                          {tx('Költés:')} ${vk.spendUsd.toFixed(4)} / ${vk.maxBudgetUsd.toFixed(2)}{' '}
                          · {vk.rpmLimit} RPM · {vk.totalRequests} req · {vk.totalTokens} tok
                          {vk.expiresAt ? ` ${tx('· Lejár: {0}', vk.expiresAt.slice(0, 10))}` : ''}
                          {vk.allowedIps && vk.allowedIps.length > 0
                            ? ` · IP: ${vk.allowedIps.join(',')}`
                            : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleVirtualKey(vk)}
                          className={`px-2 py-0.5 text-[11px] rounded border ${
                            vk.enabled
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white text-slate-600 border-slate-300'
                          }`}
                        >
                          {vk.enabled ? tx('Aktív') : tx('Inaktív')}
                        </button>
                        <button
                          type="button"
                          aria-label={tx('Virtuális kulcs visszavonása: {0}', vk.name)}
                          onClick={() => void handleRevokeVirtualKey(vk.id)}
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

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-slate-700" />
                {tx('Gateway Cache, Guardrails & Analitika')}
              </h2>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500">{tx('Proxy Kérések')}</div>
                  <div className="text-lg font-mono font-semibold tabular-nums">
                    {gatewayAnalytics.totalProxyRequests}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500">{tx('LRU Cache Hit / Méret')}</div>
                  <div className="text-lg font-mono font-semibold tabular-nums">
                    {gatewayAnalytics.cacheHits} / {cacheSize}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500">{tx('Cache Megtakarítás')}</div>
                  <div className="text-lg font-mono font-semibold tabular-nums">
                    ${gatewayAnalytics.savedUsd.toFixed(4)}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500">{tx('Guardrail Blokk')}</div>
                  <div className="text-lg font-mono font-semibold tabular-nums">
                    {gatewayAnalytics.guardrailsBlocked}
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200 text-xs">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.responseCacheEnabled}
                      onChange={() => void handleToggleGatewayFlag('responseCacheEnabled')}
                    />
                    <span>LRU Cache ({settings.responseCacheTtlSec}s TTL)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleClearCache()}
                    className="px-2 py-0.5 text-[11px] border border-slate-300 rounded hover:bg-slate-50"
                  >
                    {tx('Cache Törlés')}
                  </button>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.guardrailsEnabled}
                    onChange={() => void handleToggleGatewayFlag('guardrailsEnabled')}
                  />
                  <span>{tx('Guardrails Védelem Aktív')}</span>
                </label>
                <div className="ps-5 flex flex-wrap gap-4 text-[11px] text-slate-600">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.guardrailBlockSecrets}
                      onChange={() => void handleToggleGatewayFlag('guardrailBlockSecrets')}
                    />
                    {tx('Titkok szűrése')}
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.guardrailBlockPromptInjection}
                      onChange={() => void handleToggleGatewayFlag('guardrailBlockPromptInjection')}
                    />
                    Prompt Injection
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.guardrailBlockPii}
                      onChange={() => void handleToggleGatewayFlag('guardrailBlockPii')}
                    />
                    {tx('PII Szűrés')}
                  </label>
                </div>
              </div>

              {gatewayAnalytics.providerHealth && (
                <div className="pt-3 border-t border-slate-200 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-800">
                    {tx('Szolgáltatói Egészség & Késleltetés Ranglista')}
                  </div>
                  <div className="space-y-1 text-[11px] font-mono tabular-nums">
                    {PROVIDERS.map((p: any) => {
                      const h = gatewayAnalytics.providerHealth?.[p];
                      if (!h) return null;
                      return (
                        <div
                          key={p}
                          className="flex items-center justify-between px-2 py-1 bg-slate-50 border border-slate-200 rounded"
                        >
                          <span className="font-semibold uppercase text-slate-800">{p}</span>
                          <span className="text-slate-600">
                            {h.avgLatencyMs}ms · {Math.max(0, h.totalCalls - h.failedCalls)}{' '}
                            {tx('OK')} / {h.failedCalls} {tx('hiba')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </CollapsibleSection>
    </>
  );
}
