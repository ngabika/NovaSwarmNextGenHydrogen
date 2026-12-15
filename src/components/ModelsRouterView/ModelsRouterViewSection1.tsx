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
} from '../../../shared/types';
import { useLocale, type PhraseKey } from '../../locales/translations';
import { CollapsibleSection } from '../ui/SharedPrimitives';
import type { UiComplexityMode } from '../../utils/uiPrefs';
import { ModelsRouterViewSection1Section1 } from './ModelsRouterViewSection1/ModelsRouterViewSection1Section1';

const ModelIntelligencePanel = lazy(() =>
  import('../ModelIntelligencePanel').then((m) => ({ default: m.ModelIntelligencePanel }))
);

const PROVIDERS: ProviderId[] = [
  'gemini',
  'openrouter',
  'openai',
  'anthropic',
  'bedrock',
  'ollama',
];

function formatMatrixStatus(
  entry: KeyModelMatrixEntry,
  tx: (phrase: PhraseKey, ...args: Array<string | number>) => string,
  intlLocale: string
): { text: string; tone: string } {
  const now = Date.now();
  if (entry.status === 'disabled_invalid') {
    return {
      text: entry.reason ? tx('Hibás / Letiltva ({0})', entry.reason) : tx('Hibás / Letiltva'),
      tone: 'bg-red-100 text-red-800 border-red-200',
    };
  }
  if (entry.status === 'daily_exhausted' || (entry.resetAt && Date.parse(entry.resetAt) > now)) {
    const until = entry.resetAt
      ? new Date(entry.resetAt).toLocaleTimeString(intlLocale)
      : tx('holnapig');
    return {
      text: tx('Napi limit kimerült (reset: {0})', until),
      tone: 'bg-rose-100 text-rose-800 border-rose-200',
    };
  }
  if (
    entry.status === 'rpm_cooldown' ||
    (entry.cooldownUntil && Date.parse(entry.cooldownUntil) > now)
  ) {
    const until = entry.cooldownUntil
      ? new Date(entry.cooldownUntil).toLocaleTimeString(intlLocale)
      : tx('hamarosan');
    return {
      text: tx('Pihenőn ({0}{1})', until, entry.reason ? ` · ${entry.reason}` : ''),
      tone: 'bg-amber-100 text-amber-800 border-amber-200',
    };
  }
  if (entry.status === 'error') {
    return {
      text: entry.reason ? tx('Hiba ({0})', entry.reason) : tx('Hiba'),
      tone: 'bg-amber-100 text-amber-800 border-amber-200',
    };
  }
  return {
    text: tx('Elérhető'),
    tone: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  };
}

export function ModelsRouterViewSection1(props: { ctx: Record<string, any> }) {
  const {
    TASK_TYPES,
    activeSubTab,
    blocklistInput,
    bulkMode,
    bulkText,
    cacheSize,
    discoveredModels,
    discovering,
    effectiveLogs,
    effectiveMatrix,
    effectiveQueue,
    failoverOutput,
    freeOnlyFilter,
    gatewayAnalytics,
    handleAddKey,
    handleBenchmarkOllama,
    handleClearCache,
    handleCreateVirtualKey,
    handleDiscover,
    handleDrainQueue,
    handlePriorityChange,
    handleRemoveKey,
    handleReselectOllama,
    handleResetCooldowns,
    handleRevokeVirtualKey,
    handleSaveBlocklist,
    handleSaveOllamaOpt,
    handleSaveTaskRanking,
    handleTestFailover,
    handleToggleGatewayFlag,
    handleToggleKeyEnabled,
    handleToggleVirtualKey,
    handleUnloadOllama,
    handleWarmOllama,
    hw,
    intlLocale,
    keepAlive,
    keyActionMsg,
    localGeminiWarning,
    matrixResp,
    newKeyLabel,
    newKeyProjectId,
    newKeyProvider,
    newKeyValue,
    numCtx,
    ollamaBusy,
    ollamaStatus,
    onRefreshState,
    overrideInput,
    projection,
    proxyEndpoint,
    queueBusy,
    quotas,
    revealedRawKey,
    routingMsg,
    selectedTaskType,
    setBlocklistInput,
    setBulkMode,
    setBulkText,
    setFreeOnlyFilter,
    setKeepAlive,
    setNewKeyLabel,
    setNewKeyProjectId,
    setNewKeyProvider,
    setNewKeyValue,
    setNumCtx,
    setOverrideInput,
    setSelectedTaskType,
    setTestPrompt,
    setTestTaskType,
    setVkAllowedIps,
    setVkBudget,
    setVkExpiresAt,
    setVkModels,
    setVkName,
    setVkRpm,
    settings,
    t,
    testPrompt,
    testTaskType,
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
      <ModelsRouterViewSection1Section1
        ctx={{
          TASK_TYPES,
          activeSubTab,
          blocklistInput,
          bulkMode,
          bulkText,
          cacheSize,
          discoveredModels,
          discovering,
          effectiveLogs,
          effectiveMatrix,
          effectiveQueue,
          failoverOutput,
          freeOnlyFilter,
          gatewayAnalytics,
          handleAddKey,
          handleBenchmarkOllama,
          handleClearCache,
          handleCreateVirtualKey,
          handleDiscover,
          handleDrainQueue,
          handlePriorityChange,
          handleRemoveKey,
          handleReselectOllama,
          handleResetCooldowns,
          handleRevokeVirtualKey,
          handleSaveBlocklist,
          handleSaveOllamaOpt,
          handleSaveTaskRanking,
          handleTestFailover,
          handleToggleGatewayFlag,
          handleToggleKeyEnabled,
          handleToggleVirtualKey,
          handleUnloadOllama,
          handleWarmOllama,
          hw,
          intlLocale,
          keepAlive,
          keyActionMsg,
          localGeminiWarning,
          matrixResp,
          newKeyLabel,
          newKeyProjectId,
          newKeyProvider,
          newKeyValue,
          numCtx,
          ollamaBusy,
          ollamaStatus,
          onRefreshState,
          overrideInput,
          projection,
          proxyEndpoint,
          queueBusy,
          quotas,
          revealedRawKey,
          routingMsg,
          selectedTaskType,
          setBlocklistInput,
          setBulkMode,
          setBulkText,
          setFreeOnlyFilter,
          setKeepAlive,
          setNewKeyLabel,
          setNewKeyProjectId,
          setNewKeyProvider,
          setNewKeyValue,
          setNumCtx,
          setOverrideInput,
          setSelectedTaskType,
          setTestPrompt,
          setTestTaskType,
          setVkAllowedIps,
          setVkBudget,
          setVkExpiresAt,
          setVkModels,
          setVkName,
          setVkRpm,
          settings,
          t,
          testPrompt,
          testTaskType,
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
        }}
      />
    </>
  );
}
