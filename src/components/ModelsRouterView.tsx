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
} from '../../shared/types';
import { useLocale, type PhraseKey } from '../locales/translations';
import { CollapsibleSection } from './ui/SharedPrimitives';
import type { UiComplexityMode } from '../utils/uiPrefs';
import { ModelsRouterViewSection1 } from './ModelsRouterView/ModelsRouterViewSection1';

const ModelIntelligencePanel = lazy(() =>
  import('./ModelIntelligencePanel').then((m) => ({ default: m.ModelIntelligencePanel }))
);

interface Props {
  language?: LanguageCode;
  settings: Settings;
  discoveredModels: ModelInfo[];
  keyModelMatrix: KeyModelMatrixEntry[];
  routedCallLogs: RoutedCallLogEntry[];
  queuedLlmRequests: QueuedRequestSummary[];
  quotas: Record<ProviderId, QuotaStatus>;
  virtualKeys: VirtualKey[];
  gatewayAnalytics: GatewayAnalytics;
  cacheSize: number;
  requestedSubTab?: { id: string; nonce: number } | null;
  uiComplexityMode?: UiComplexityMode;
  onRefreshState: () => Promise<void>;
}

const PROVIDERS: ProviderId[] = [
  'gemini',
  'openrouter',
  'openai',
  'anthropic',
  'bedrock',
  'ollama',
];

const TASK_TYPE_LABELS: Array<{ id: TaskType; huLabel: PhraseKey }> = [
  { id: 'simple_fast', huLabel: 'Egyszerű / Gyors (simple_fast)' },
  { id: 'summarization', huLabel: 'Összefoglalás (summarization)' },
  { id: 'code_simple', huLabel: 'Egyszerű kód (code_simple)' },
  { id: 'code_hard', huLabel: 'Nehéz kód / debug (code_hard)' },
  { id: 'complex_planning', huLabel: 'Összetett tervezés (complex_planning)' },
  { id: 'long_context', huLabel: 'Hosszú kontextus (long_context)' },
  { id: 'vision', huLabel: 'Képfeldolgozás (vision)' },
  { id: 'audio', huLabel: 'Hangfeldolgozás (audio)' },
  { id: 'tool_heavy', huLabel: 'Sok eszköz / MCP (tool_heavy)' },
  { id: 'embedding', huLabel: 'Beágyazás (embedding)' },
];

interface ProjectionData {
  dailySpendUsd: number;
  dailyLimitUsd: number;
  projectedMonthlyUsd: number;
  monthlyAlertThresholdUsd: number;
  alertTriggered: boolean;
}

interface RankedPreviewItem {
  provider: ProviderId;
  modelId: string;
  isVirtualFallback: boolean;
  score: number;
  contextWindow: number;
  inputCostPer1M: number;
  outputCostPer1M: number;
  isFree: boolean;
  reason: string;
}

interface GeminiProjectReport {
  totalKeys: number;
  enabledKeys: number;
  distinctProjects: number;
  sharedProjects: Array<{ projectId: string; keyCount: number; keyLabels: string[] }>;
  unassignedCount: number;
  hasSharedProjectRisk: boolean;
  warningHu: string | null;
}

interface DetailedHardwareSummary {
  arch: string;
  platform: string;
  boardModel: string;
  isRaspberryPi: boolean;
  cpuCores: number;
  hasAvx2: boolean;
  hasNeon: boolean;
  ramTotalMb: number;
  ramFreeMb: number;
  swapTotalMb: number;
  diskFreeMb: number;
  storageKind: 'sd_or_emmc' | 'ssd_or_nvme' | 'unknown';
  gpuVendor: string;
  gpuName: string;
  gpuVramMb: number;
}

interface MatrixResponse {
  matrix: KeyModelMatrixEntry[];
  geminiProjectReport: GeminiProjectReport;
  routedCallLogs: RoutedCallLogEntry[];
  queuedLlmRequests: QueuedRequestSummary[];
  taskRankings: RankedPreviewItem[];
  hardware: DetailedHardwareSummary;
}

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

export const ModelsRouterView: React.FC<Props> = ({
  settings,
  discoveredModels,
  keyModelMatrix,
  routedCallLogs,
  queuedLlmRequests,
  quotas,
  virtualKeys,
  gatewayAnalytics,
  cacheSize,
  requestedSubTab,
  uiComplexityMode = 'simple',
  onRefreshState,
}) => {
  const { t, tx, intlLocale } = useLocale();
  const TASK_TYPES = TASK_TYPE_LABELS.map((item) => ({ id: item.id, label: tx(item.huLabel) }));
  const [activeSubTab, setActiveSubTab] = useState<'router' | 'intelligence'>('router');

  useEffect(() => {
    if (!requestedSubTab?.id) return;
    if (requestedSubTab.id === 'intelligence') {
      setActiveSubTab('intelligence');
    } else if (requestedSubTab.id === 'router') {
      setActiveSubTab('router');
    }
  }, [requestedSubTab]);

  // Single + bulk key pool management
  const [newKeyProvider, setNewKeyProvider] = useState<ProviderId>('gemini');
  const [newKeyValue, setNewKeyValue] = useState('');
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [newKeyProjectId, setNewKeyProjectId] = useState('');
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [keyActionMsg, setKeyActionMsg] = useState<string | null>(null);

  // Discovery, filtering & failover testing
  const [freeOnlyFilter, setFreeOnlyFilter] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [testTaskType, setTestTaskType] = useState<TaskType>('simple_fast');
  const [testPrompt, setTestPrompt] = useState(() =>
    tx('Válaszolj egy mondatban: melyik szolgáltató válaszolt?')
  );
  const [failoverOutput, setFailoverOutput] = useState<string | null>(null);

  // Matrix & task rankings & blocklist
  const [selectedTaskType, setSelectedTaskType] = useState<TaskType>('simple_fast');
  const [matrixResp, setMatrixResp] = useState<MatrixResponse | null>(null);
  const [overrideInput, setOverrideInput] = useState<string>(
    (settings.taskModelRankingOverrides?.simple_fast || []).join(', ')
  );
  const [blocklistInput, setBlocklistInput] = useState<string>(
    (settings.modelBlocklist || []).join(', ')
  );
  const [routingMsg, setRoutingMsg] = useState<string | null>(null);
  const [queueBusy, setQueueBusy] = useState(false);

  // Virtual Key creation
  const [vkName, setVkName] = useState('');
  const [vkBudget, setVkBudget] = useState(5.0);
  const [vkRpm, setVkRpm] = useState(60);
  const [vkModels, setVkModels] = useState('');
  const [vkExpiresAt, setVkExpiresAt] = useState('');
  const [vkAllowedIps, setVkAllowedIps] = useState('');
  const [revealedRawKey, setRevealedRawKey] = useState<string | null>(null);

  // Monthly projection (M9) & Ollama hardware optimizer
  const [projection, setProjection] = useState<ProjectionData | null>(null);
  const [numCtx, setNumCtx] = useState<number>(settings.ollamaNumCtx || 2048);
  const [keepAlive, setKeepAlive] = useState<string>(settings.ollamaKeepAlive || '10m');
  const [ollamaStatus, setOllamaStatus] = useState<string | null>(null);
  const [ollamaBusy, setOllamaBusy] = useState(false);

  const loadMatrix = useCallback(async (task: TaskType) => {
    try {
      const res = await fetch(`/api/providers/matrix?taskType=${encodeURIComponent(task)}`);
      if (res.ok) {
        const data = (await res.json()) as MatrixResponse;
        setMatrixResp(data);
      }
    } catch {
      // keep existing UI state on transient fetch error
    }
  }, []);

  useEffect(() => {
    void loadMatrix(selectedTaskType);
  }, [
    loadMatrix,
    selectedTaskType,
    keyModelMatrix.length,
    routedCallLogs.length,
    queuedLlmRequests.length,
  ]);

  useEffect(() => {
    setOverrideInput((settings.taskModelRankingOverrides?.[selectedTaskType] || []).join(', '));
  }, [selectedTaskType, settings.taskModelRankingOverrides]);

  useEffect(() => {
    setBlocklistInput((settings.modelBlocklist || []).join(', '));
  }, [settings.modelBlocklist]);

  useEffect(() => {
    void fetch('/api/gateway/projection')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ProjectionData | null) => {
        if (d) setProjection(d);
      })
      .catch(() => {});
  }, [settings.dailySpendUsd, settings.monthlyBudgetAlertUsd]);

  const effectiveMatrix = matrixResp?.matrix ?? keyModelMatrix;
  const effectiveLogs =
    (routedCallLogs && routedCallLogs.length > 0 ? routedCallLogs : matrixResp?.routedCallLogs) ||
    [];
  const effectiveQueue =
    (queuedLlmRequests && queuedLlmRequests.length > 0
      ? queuedLlmRequests
      : matrixResp?.queuedLlmRequests) || [];

  const localGeminiWarning = useMemo(() => {
    if (matrixResp?.geminiProjectReport?.warningHu && intlLocale === 'hu-HU')
      return matrixResp.geminiProjectReport.warningHu;
    const enabled = (settings.providerKeys.gemini || []).filter((k) => k.enabled);
    if (enabled.length < 2) return null;
    const byProj = new Map<string, number>();
    let missing = 0;
    for (const k of enabled) {
      const pid = (k.projectId || '').trim();
      if (!pid) {
        missing += 1;
      } else {
        byProj.set(pid, (byProj.get(pid) || 0) + 1);
      }
    }
    const shared = Array.from(byProj.entries()).filter(([, c]) => c > 1);
    if (shared.length > 0) {
      return tx(
        'Figyelem: a Gemini API kvótája Google Cloud projektenként számít. Azonos projekt-azonosítón ({0}) lévő kulcsok közös kereten osztoznak. Másik projekt vagy másodlagos szolgáltató használata ad valódi bővítést.',
        shared.map(([p, c]) => `${p}: ${c}`).join(', ')
      );
    }
    if (missing > 0) {
      return tx(
        'Tipp: A Gemini kvóta Google Cloud projektenként érvényes. Add meg a kulcsok Google Cloud projekt-azonosítóját, hogy a router lássa a közös kereteket.'
      );
    }
    return null;
  }, [matrixResp?.geminiProjectReport?.warningHu, settings.providerKeys.gemini, intlLocale, tx]);

  const handleSaveOllamaOpt = async () => {
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ollamaNumCtx: numCtx, ollamaKeepAlive: keepAlive }),
    });
    setOllamaStatus(`num_ctx=${numCtx}, keep_alive=${keepAlive}`);
    await onRefreshState();
  };

  const handleWarmOllama = async () => {
    setOllamaStatus(tx('Ollama modell előmelegítése folyamatban...'));
    const res = await fetch('/api/providers/ollama/warm', { method: 'POST' });
    const data = (await res.json()) as {
      ok: boolean;
      model?: string;
      message?: string;
      elapsedMs?: number;
    };
    setOllamaStatus(
      data.ok
        ? tx(
            'Modell előmelegítve: {0} ({1}ms)',
            data.model || settings.ollamaModel,
            data.elapsedMs ?? 0
          )
        : data.message || tx('Ollama nem érhető el')
    );
  };

  const handleUnloadOllama = async () => {
    const res = await fetch('/api/providers/ollama/unload', { method: 'POST' });
    const data = (await res.json()) as { ok: boolean; message?: string };
    setOllamaStatus(
      data.message || (data.ok ? tx('Ollama RAM kiürítve.') : tx('Kiürítés sikertelen.'))
    );
  };

  const handleReselectOllama = async () => {
    setOllamaBusy(true);
    setOllamaStatus(tx('Hardver-érzékeny Ollama csomag újraszámítása...'));
    try {
      const res = await fetch('/api/providers/ollama/reselect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pullMissing: false,
          checkRemoteRegistry: false,
          runBenchmark: false,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        selection?: {
          tierLabel: string;
          mainModel: string;
          codeModel: string;
          fastModel: string;
          embeddingModel: string;
        };
        error?: string;
      };
      if (res.ok && data.selection) {
        setOllamaStatus(
          tx(
            'Újraválasztva ({0}): fő={1}, kód={2}, gyors={3}, embed={4}',
            data.selection.tierLabel,
            data.selection.mainModel,
            data.selection.codeModel,
            data.selection.fastModel,
            data.selection.embeddingModel
          )
        );
      } else {
        setOllamaStatus(data.error || tx('Újraválasztás sikertelen'));
      }
      await onRefreshState();
      await loadMatrix(selectedTaskType);
    } finally {
      setOllamaBusy(false);
    }
  };

  const handleBenchmarkOllama = async () => {
    setOllamaBusy(true);
    setOllamaStatus(tx('Sebességmérés ({0}) folyamatban...', settings.ollamaModel));
    try {
      const res = await fetch('/api/providers/ollama/benchmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: settings.ollamaModel }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        telemetry?: { tokensPerSec: number; latencyMs: number; model: string };
        error?: string;
      };
      if (data.ok && data.telemetry) {
        setOllamaStatus(
          tx(
            'Benchmark kész ({0}): {1} tok/s · {2}ms',
            data.telemetry.model,
            data.telemetry.tokensPerSec,
            data.telemetry.latencyMs
          )
        );
      } else {
        setOllamaStatus(
          tx('Benchmark nem futtatható: {0}', data.error || tx('Ollama szerver nem válaszolt'))
        );
      }
      await onRefreshState();
    } finally {
      setOllamaBusy(false);
    }
  };

  const handleAddKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setKeyActionMsg(null);
    if (bulkMode) {
      if (!bulkText.trim()) return;
      const res = await fetch('/api/providers/keys/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: newKeyProvider,
          rawKeysText: bulkText,
          labelPrefix: newKeyLabel.trim() || `${newKeyProvider.toUpperCase()} Key`,
          projectId: newKeyProjectId.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        added?: unknown[];
        skippedCount?: number;
        geminiProjectReport?: GeminiProjectReport;
        error?: string;
      };
      if (res.ok) {
        setBulkText('');
        setNewKeyLabel('');
        setNewKeyProjectId('');
        setKeyActionMsg(
          tx(
            'Tömeges import kész: {0} új kulcs hozzáadva ({1} duplikátum kihagyva).',
            data.added?.length ?? 0,
            data.skippedCount ?? 0
          )
        );
      } else {
        setKeyActionMsg(data.error || tx('Tömeges hozzáadás hiba.'));
      }
    } else {
      if (!newKeyValue.trim()) return;
      const res = await fetch('/api/providers/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: newKeyProvider,
          rawKey: newKeyValue.trim(),
          label: newKeyLabel.trim() || `${newKeyProvider.toUpperCase()} Pool Key`,
          projectId: newKeyProjectId.trim() || undefined,
        }),
      });
      if (res.ok) {
        setNewKeyValue('');
        setNewKeyLabel('');
        setNewKeyProjectId('');
        setKeyActionMsg(tx('Kulcs biztonságosan elmentve a vaultba.'));
      }
    }
    await onRefreshState();
    await loadMatrix(selectedTaskType);
  };

  const handleToggleKeyEnabled = async (
    provider: ProviderId,
    keyId: string,
    currentEnabled: boolean
  ) => {
    await fetch(`/api/providers/keys/${provider}/${keyId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !currentEnabled }),
    });
    await onRefreshState();
    await loadMatrix(selectedTaskType);
  };

  const handleRemoveKey = async (provider: ProviderId, keyId: string) => {
    await fetch(`/api/providers/keys/${provider}/${keyId}`, { method: 'DELETE' });
    await onRefreshState();
    await loadMatrix(selectedTaskType);
  };

  const handleResetCooldowns = async () => {
    await fetch('/api/providers/reset-cooldowns', { method: 'POST' });
    await onRefreshState();
    await loadMatrix(selectedTaskType);
  };

  const handleDiscover = async () => {
    setDiscovering(true);
    try {
      await fetch('/api/providers/discover', { method: 'POST' });
      await onRefreshState();
      await loadMatrix(selectedTaskType);
    } finally {
      setDiscovering(false);
    }
  };

  const handleDrainQueue = async () => {
    setQueueBusy(true);
    try {
      const res = await fetch('/api/providers/queue/drain', { method: 'POST' });
      const data = (await res.json()) as {
        processed?: number;
        completed?: number;
        remaining?: number;
      };
      setRoutingMsg(
        tx(
          'Várólista ellenőrizve: {0} feldolgozva, {1} teljesült, {2} várakozik.',
          data.processed ?? 0,
          data.completed ?? 0,
          data.remaining ?? 0
        )
      );
      await onRefreshState();
      await loadMatrix(selectedTaskType);
    } finally {
      setQueueBusy(false);
    }
  };

  const handleSaveTaskRanking = async (e: React.FormEvent) => {
    e.preventDefault();
    const models = overrideInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch('/api/providers/task-rankings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskType: selectedTaskType, models }),
    });
    if (res.ok) {
      setRoutingMsg(tx('Manuális sorrend mentve a "{0}" feladathoz.', selectedTaskType));
      await onRefreshState();
      await loadMatrix(selectedTaskType);
    }
  };

  const handleSaveBlocklist = async (e: React.FormEvent) => {
    e.preventDefault();
    const modelBlocklist = blocklistInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch('/api/providers/blocklist', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modelBlocklist }),
    });
    if (res.ok) {
      setRoutingMsg(tx('Modell tiltólista frissítve ({0} minta).', modelBlocklist.length));
      await onRefreshState();
      await loadMatrix(selectedTaskType);
    }
  };

  const handleTestFailover = async () => {
    setFailoverOutput(tx('Intelligens router lánc futtatása...'));
    const res = await fetch('/api/providers/test-failover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: testPrompt.trim() || tx('Válaszolj egy mondatban: melyik szolgáltató válaszolt?'),
        taskType: testTaskType,
      }),
    });
    const data = (await res.json()) as {
      provider?: string;
      model?: string;
      keyLabel?: string;
      taskType?: string;
      switchReason?: string;
      degradedMode?: boolean;
      queued?: boolean;
      queueId?: string;
      text?: string;
      error?: string;
      cached?: boolean;
    };
    if (res.ok) {
      const tags = [
        data.provider,
        data.model,
        data.keyLabel ? `${data.keyLabel}` : '',
        data.taskType ? `${data.taskType}` : '',
        data.degradedMode ? tx('DEGRADÁLT (OLLAMA)') : '',
        data.queued ? tx('VÁRÓLISTÁN ({0})', data.queueId || '') : '',
        data.cached ? 'CACHE' : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const reasonLine = data.switchReason ? `\n${tx('Váltás oka: {0}', data.switchReason)}` : '';
      setFailoverOutput(tx('[{0}]{1} Válasz: {2}', tags, reasonLine, data.text || tx('(üres)')));
    } else {
      setFailoverOutput(tx('Hiba: {0}', data.error || ''));
    }
    await onRefreshState();
    await loadMatrix(selectedTaskType);
  };

  const handlePriorityChange = async (
    field: 'primaryProvider' | 'secondaryProvider',
    value: ProviderId
  ) => {
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: value }),
    });
    await onRefreshState();
  };

  const handleToggleGatewayFlag = async (
    field:
      | 'responseCacheEnabled'
      | 'guardrailsEnabled'
      | 'guardrailBlockPii'
      | 'guardrailBlockSecrets'
      | 'guardrailBlockPromptInjection'
  ) => {
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: !settings[field] }),
    });
    await onRefreshState();
  };

  const handleClearCache = async () => {
    await fetch('/api/gateway/cache/clear', { method: 'POST' });
    await onRefreshState();
  };

  const handleCreateVirtualKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vkName.trim()) return;
    const res = await fetch('/api/gateway/virtual-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: vkName.trim(),
        maxBudgetUsd: vkBudget,
        rpmLimit: vkRpm,
        allowedModels: vkModels
          .split(',')
          .map((m) => m.trim())
          .filter(Boolean),
        expiresAt: vkExpiresAt.trim() || undefined,
        allowedIps: vkAllowedIps
          .split(',')
          .map((ip) => ip.trim())
          .filter(Boolean),
      }),
    });
    const data = (await res.json()) as { rawKey?: string };
    if (data.rawKey) {
      setRevealedRawKey(data.rawKey);
    }
    setVkName('');
    setVkModels('');
    setVkExpiresAt('');
    setVkAllowedIps('');
    await onRefreshState();
  };

  const handleToggleVirtualKey = async (vk: VirtualKey) => {
    await fetch(`/api/gateway/virtual-keys/${vk.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !vk.enabled }),
    });
    await onRefreshState();
  };

  const handleRevokeVirtualKey = async (id: string) => {
    await fetch(`/api/gateway/virtual-keys/${id}`, { method: 'DELETE' });
    await onRefreshState();
  };

  const visibleModels = freeOnlyFilter
    ? discoveredModels.filter((m) => m.isFree)
    : discoveredModels;
  const proxyEndpoint = `${window.location.origin}/v1/chat/completions`;
  const hw = matrixResp?.hardware;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 bg-white border border-slate-200 rounded-xl p-2">
        <button
          type="button"
          data-testid="models-subtab-router"
          onClick={() => setActiveSubTab('router')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeSubTab === 'router'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {tx('Modellútválasztó & Kulcsok')}
        </button>
        <button
          type="button"
          data-testid="models-subtab-intelligence"
          onClick={() => setActiveSubTab('intelligence')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeSubTab === 'intelligence'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {tx('Modell-intelligencia és Optimalizálás')}
        </button>
      </div>

      <ModelsRouterViewSection1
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
    </div>
  );
};
