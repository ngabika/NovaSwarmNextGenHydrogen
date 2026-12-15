import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  DollarSign,
  Home,
  KeyRound,
  Lock,
  Network,
  OctagonAlert,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Undo2,
  Unlock,
  Zap,
} from 'lucide-react';
import type {
  AutonomousGoalCycle,
  AutonomyDecisionRecord,
  AutonomyRule,
  CircuitBreakerTaskRecord,
  CostAndEnergyReport,
  DeviceAdapterActionRecord,
  LanDeviceInventoryItem,
  PendingDeviceCredentialPrompt,
  SecuritySnapshot,
  Settings,
  SmartHomeHabitProposal,
  WeeklySelfEvaluationReport,
  WorldModelEdge,
  WorldModelNode,
} from '../../shared/types';
import { useLocale } from '../locales/translations';
import { AutonomyModeSelector } from './AutonomyModeSelector';
import { CollapsibleSection } from './ui/SharedPrimitives';
import type { UiComplexityMode } from '../utils/uiPrefs';
import { AutonomyCenterViewSection1 } from './AutonomyCenterView/AutonomyCenterViewSection1';

const SecurityDefensePanel = lazy(() =>
  import('./SecurityDefensePanel').then((m) => ({ default: m.SecurityDefensePanel }))
);
const NetworkDevicesStudioPanel = lazy(() =>
  import('./NetworkDevicesStudioPanel').then((m) => ({ default: m.NetworkDevicesStudioPanel }))
);
const PrivacyCompliancePanel = lazy(() =>
  import('./PrivacyCompliancePanel').then((m) => ({ default: m.PrivacyCompliancePanel }))
);
const AdvancedAutonomyPanel = lazy(() =>
  import('./AdvancedAutonomyPanel').then((m) => ({ default: m.AdvancedAutonomyPanel }))
);

interface TotalAutonomyStatusResponse {
  totalAutonomyEnabled: boolean;
  fullAutonomyProfileEnabled: boolean;
  lockdownActive: boolean;
  lockdownReason: string | null;
  lockdownFilePresent: boolean;
  lockdownFilePath: string;
  guarantees: {
    appendOnlyAudit: {
      active: boolean;
      chainValid: boolean;
      entriesCount: number;
      dailyAnchorActive: boolean;
      lastAnchorDate: string | null;
    };
    emergencyLockdown: {
      active: boolean;
      lockedDown: boolean;
      channels: string[];
    };
    securityRestore: {
      active: boolean;
      snapshotsCount: number;
      latestSnapshotAt: string | null;
      autoWatchdogRollback: boolean;
    };
  };
  cloudBudget: {
    enabled: boolean;
    spendUsd: number;
    limitUsd: number;
    fallbackToOllama: boolean;
    ratioPct: number;
  };
  circuitBreakers: CircuitBreakerTaskRecord[];
  recentDecisions: AutonomyDecisionRecord[];
  snapshots: SecuritySnapshot[];
  exceptionQueueCount: number;
  worldModelNodes: WorldModelNode[];
  worldModelEdges: WorldModelEdge[];
  weeklyEvaluations: WeeklySelfEvaluationReport[];
  goalCycles: AutonomousGoalCycle[];
}

interface NetworkDevicesResponse {
  devices: LanDeviceInventoryItem[];
  pendingPrompts: PendingDeviceCredentialPrompt[];
  actionHistory: DeviceAdapterActionRecord[];
}

interface Props {
  settings?: Settings;
  requestedSubTab?: { id: string; nonce: number } | null;
  uiComplexityMode?: UiComplexityMode;
  onNavigate?: (viewId: string, subTab?: string) => void;
  onOpenAdvancedSettings?: () => void;
  onRefreshState: () => Promise<void>;
}

const ADAPTER_LABELS: Record<string, string> = {
  ssh: 'SSH',
  http_rest: 'HTTP/REST',
  mqtt: 'MQTT',
  home_assistant: 'Home Assistant',
  snmp: 'SNMP',
  openwrt_unifi: 'OpenWrt / UniFi',
  proxmox: 'Proxmox VE',
  synology_nas: 'Synology NAS',
  shelly_tasmota: 'Shelly / Tasmota',
  philips_hue: 'Philips Hue',
  ipp_printer: 'IPP',
  wol: 'Wake-on-LAN',
};

function isSecretFieldName(field: string): boolean {
  return /(pass|secret|token|key|community|pin)/i.test(field);
}

export const AutonomyCenterView: React.FC<Props> = ({
  settings,
  requestedSubTab,
  uiComplexityMode = 'simple',
  onNavigate,
  onOpenAdvancedSettings,
  onRefreshState,
}) => {
  const { t, tx, intlLocale } = useLocale();
  const [panelTab, setPanelTab] = useState<
    'guarantees' | 'defense' | 'network_studio' | 'privacy_compliance' | 'advanced_autonomy'
  >('guarantees');

  useEffect(() => {
    const id = requestedSubTab?.id;
    if (
      id === 'defense' ||
      id === 'guarantees' ||
      id === 'network_studio' ||
      id === 'privacy_compliance' ||
      id === 'advanced_autonomy'
    ) {
      setPanelTab(id);
    }
  }, [requestedSubTab]);
  const [statusData, setStatusData] = useState<TotalAutonomyStatusResponse | null>(null);
  const [networkData, setNetworkData] = useState<NetworkDevicesResponse>({
    devices: [],
    pendingPrompts: [],
    actionHistory: [],
  });
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Lockdown / Unlock
  const [lockReason, setLockReason] = useState('');
  const [unlockPw, setUnlockPw] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Goal Cycle & Benchmark
  const [goalInput, setGoalInput] = useState('');

  // LAN Discovery & Device Control + B10 Room Map & Habits
  const [scanTargetsInput, setScanTargetsInput] = useState('');
  const [promptCredInputs, setPromptCredInputs] = useState<Record<string, Record<string, string>>>(
    {}
  );
  const [deviceActionName, setDeviceActionName] = useState<Record<string, string>>({});
  const [deviceActionParams, setDeviceActionParams] = useState<Record<string, string>>({});
  const [deviceControlLog, setDeviceControlLog] = useState<string | null>(null);
  const [roomDrafts, setRoomDrafts] = useState<Record<string, string>>({});
  const [habitProposals, setHabitProposals] = useState<SmartHomeHabitProposal[]>([]);

  // B6 Rule Automations
  const [rulesList, setRulesList] = useState<AutonomyRule[]>([]);
  const [nlRuleText, setNlRuleText] = useState('');
  const [nlPreviewText, setNlPreviewText] = useState<string | null>(null);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editRuleForm, setEditRuleForm] = useState<{
    name: string;
    thresholdValue: number;
    actionTarget: string;
    maxRunsPerHour: number;
  }>({ name: '', thresholdValue: 80, actionTarget: '', maxRunsPerHour: 6 });

  // B8 Cost & Energy Monitor
  const [costEnergy, setCostEnergy] = useState<CostAndEnergyReport | null>(null);

  // Decision Log filter
  const [decQuery, setDecQuery] = useState('');
  const [decCategory, setDecCategory] = useState('');
  const [decHighImpact, setDecHighImpact] = useState(false);
  const [filteredDecisions, setFilteredDecisions] = useState<AutonomyDecisionRecord[] | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [stRes, netRes, rulesRes, energyRes, habitsRes] = await Promise.all([
        fetch('/api/total-autonomy/status', { cache: 'no-store' }),
        fetch('/api/network/devices', { cache: 'no-store' }),
        fetch('/api/v6/rules', { cache: 'no-store' }),
        fetch('/api/analytics/cost-energy', { cache: 'no-store' }),
        fetch('/api/network/habits', { cache: 'no-store' }),
      ]);
      if (stRes.ok) {
        const stJson = (await stRes.json()) as TotalAutonomyStatusResponse;
        setStatusData(stJson);
      }
      if (netRes.ok) {
        const netJson = (await netRes.json()) as NetworkDevicesResponse;
        setNetworkData(netJson);
      }
      if (rulesRes.ok) {
        const rJson = (await rulesRes.json()) as { rules?: AutonomyRule[] };
        setRulesList(rJson.rules || []);
      }
      if (energyRes.ok) {
        const eJson = (await energyRes.json()) as { report?: CostAndEnergyReport };
        setCostEnergy(eJson.report || null);
      }
      if (habitsRes.ok) {
        const hJson = (await habitsRes.json()) as { proposals?: SmartHomeHabitProposal[] };
        setHabitProposals(hJson.proposals || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const searchDecisions = useCallback(async () => {
    const qs = new URLSearchParams();
    if (decQuery.trim()) qs.set('q', decQuery.trim());
    if (decCategory) qs.set('category', decCategory);
    if (decHighImpact) qs.set('highImpact', '1');
    const r = await fetch(`/api/total-autonomy/decisions?${qs.toString()}`, { cache: 'no-store' });
    if (r.ok) {
      const data = (await r.json()) as { decisions?: AutonomyDecisionRecord[] };
      setFilteredDecisions(data.decisions || []);
    }
  }, [decQuery, decCategory, decHighImpact]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void searchDecisions();
    }, 180);
    return () => clearTimeout(timer);
  }, [searchDecisions]);

  const categoryLabels: Record<string, string> = {
    '': tx('Összes kategória'),
    security_admin: tx('Biztonság / Admin'),
    code_selfmod: tx('Önfejlesztés / Kód'),
    device_control: tx('LAN Eszközvezérlés'),
    goal_loop: tx('Önálló Célciklus'),
    budget_failover: tx('Költség -> Ollama'),
    watchdog: tx('Biztonsági Watchdog'),
    circuit_breaker: tx('Megszakító (Circuit Breaker)'),
  };

  const handleLockdown = async () => {
    setBusyAction('lockdown');
    setBannerMsg(null);
    try {
      const res = await fetch('/api/total-autonomy/lockdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: lockReason.trim() || tx('Web UI Vészleállítás') }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        lockfilePath?: string;
      };
      if (!res.ok) {
        setBannerMsg({ ok: false, text: body.error || `HTTP ${res.status}` });
      } else {
        setLockReason('');
        setBannerMsg({
          ok: true,
          text: tx(
            'Vészleállítás (LOCKDOWN) aktiválva ({0}). Minden autonóm végrehajtás és mutáló API hívás zárolva.',
            body.lockfilePath || 'LOCKDOWN'
          ),
        });
        await Promise.all([loadAll(), onRefreshState()]);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('unlock');
    setBannerMsg(null);
    try {
      const res = await fetch('/api/total-autonomy/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: unlockPw }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setBannerMsg({
          ok: false,
          text: body.error || tx('Feloldás sikertelen (HTTP {0})', res.status),
        });
      } else {
        setUnlockPw('');
        setBannerMsg({ ok: true, text: tx('Vészleállítás feloldva a tulajdonos jelszavával.') });
        await Promise.all([loadAll(), onRefreshState()]);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleWatchdog = async () => {
    setBusyAction('watchdog');
    try {
      const res = await fetch('/api/total-autonomy/watchdog/run', { method: 'POST' });
      const data = (await res.json()) as {
        healthy?: boolean;
        rolledBack?: boolean;
        message?: string;
      };
      setBannerMsg({
        ok: Boolean(data.healthy),
        text:
          data.message ||
          (data.healthy ? tx('Biztonsági Watchdog rendben.') : tx('Watchdog hibát észlelt.')),
      });
      await Promise.all([loadAll(), onRefreshState()]);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreSnapshot = async (stepsBack: number) => {
    setBusyAction(`restore-${stepsBack}`);
    try {
      const res = await fetch('/api/total-autonomy/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stepsBack }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      setBannerMsg({
        ok: Boolean(res.ok && data.ok),
        text: data.message || data.error || tx('Visszaállítás lefutott.'),
      });
      await Promise.all([loadAll(), onRefreshState()]);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDiscover = async () => {
    setBusyAction('discover');
    setBannerMsg(null);
    try {
      const targets = scanTargetsInput
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      const res = await fetch('/api/network/devices/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targets: targets.length > 0 ? targets : undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        discoveredCount?: number;
        newDevicesCount?: number;
        devices?: LanDeviceInventoryItem[];
        error?: string;
      };
      if (!res.ok) {
        setBannerMsg({
          ok: false,
          text: data.error || tx('LAN felderítési hiba (HTTP {0})', res.status),
        });
      } else {
        setBannerMsg({
          ok: true,
          text: tx(
            'LAN felderítés kész: {0} eszköz vizsgálva, {1} eszköz az inventoryban ({2} új ismeretlen).',
            data.discoveredCount ?? 0,
            data.devices?.length ?? 0,
            data.newDevicesCount ?? 0
          ),
        });
        await Promise.all([loadAll(), onRefreshState()]);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSavePromptCreds = async (prompt: PendingDeviceCredentialPrompt) => {
    const fields = promptCredInputs[prompt.id] || {};
    setBusyAction(`cred-${prompt.id}`);
    try {
      const res = await fetch(
        `/api/network/devices/${encodeURIComponent(prompt.deviceId)}/credentials`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ credentials: fields }),
        }
      );
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      setBannerMsg({
        ok: Boolean(res.ok && body.ok),
        text: body.message || body.error || tx('Hitelesítő adatok elmentve a titkosított széfbe.'),
      });
      setPromptCredInputs((prev) => {
        const copy = { ...prev };
        delete copy[prompt.id];
        return copy;
      });
      await Promise.all([loadAll(), onRefreshState()]);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeviceControl = async (
    device: LanDeviceInventoryItem,
    mode: 'status' | 'read' | 'act',
    dryRun = false
  ) => {
    setBusyAction(`dev-${device.id}-${mode}`);
    setDeviceControlLog(null);
    try {
      let parsedParams: Record<string, unknown> = {};
      const rawParams = (deviceActionParams[device.id] || '').trim();
      if (rawParams) {
        try {
          parsedParams = JSON.parse(rawParams) as Record<string, unknown>;
        } catch {
          parsedParams = { command: rawParams, value: rawParams };
        }
      }
      const res = await fetch(`/api/network/devices/${encodeURIComponent(device.id)}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          action:
            deviceActionName[device.id]?.trim() ||
            (mode === 'status' ? 'status' : mode === 'read' ? 'read' : 'toggle'),
          params: parsedParams,
          dryRun,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        summary?: string;
        error?: string;
        needsCredentials?: boolean;
        data?: unknown;
      };
      setDeviceControlLog(
        `[${device.ip} · ${device.adapterType}] ${data.message || data.summary || data.error || JSON.stringify(data.data || {})}`
      );
      await Promise.all([loadAll(), onRefreshState()]);
    } finally {
      setBusyAction(null);
    }
  };

  const handleUndoDeviceAction = async (actionId: string) => {
    setBusyAction(`undo-${actionId}`);
    try {
      const res = await fetch(`/api/network/actions/${encodeURIComponent(actionId)}/undo`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        summary?: string;
        error?: string;
      };
      setBannerMsg({
        ok: Boolean(res.ok && data.ok),
        text: data.message || data.summary || data.error || tx('Visszavonás lefutott.'),
      });
      await Promise.all([loadAll(), onRefreshState()]);
    } finally {
      setBusyAction(null);
    }
  };

  const handleGoalCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalInput.trim()) return;
    setBusyAction('goal-cycle');
    try {
      const res = await fetch('/api/total-autonomy/goal-cycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal: goalInput.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        cycle?: AutonomousGoalCycle;
        error?: string;
      };
      if (!res.ok) {
        setBannerMsg({ ok: false, text: data.error || tx('Célciklus hiba.') });
      } else {
        setGoalInput('');
        setBannerMsg({
          ok: Boolean(data.cycle?.verifiedSuccess),
          text: tx(
            'Célciklus ({0}): {1}',
            String(data.cycle?.phase ?? ''),
            data.cycle?.verifierOutput || data.cycle?.goal || 'OK'
          ),
        });
        await Promise.all([loadAll(), onRefreshState(), searchDecisions()]);
      }
    } finally {
      setBusyAction(null);
    }
  };

  if (loading || !statusData) {
    return (
      <div className="p-6 text-xs text-slate-500 dark:text-slate-400 font-mono">
        {t('autonomyLoading')}
      </div>
    );
  }

  const decisionsToRender = filteredDecisions ?? statusData.recentDecisions;
  const latestBench = statusData.weeklyEvaluations[0];

  return (
    <div className="space-y-6">
      {/* Header + Emergency LOCKDOWN Strip */}
      <div
        className={`rounded-xl border p-5 flex flex-wrap items-center justify-between gap-4 ${
          statusData.lockdownActive
            ? 'bg-red-50 dark:bg-red-950/40 border-red-400 dark:border-red-800'
            : statusData.totalAutonomyEnabled
              ? 'bg-white dark:bg-slate-900 border-red-300 dark:border-red-800'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <ShieldAlert
              className={`h-5 w-5 shrink-0 ${
                statusData.lockdownActive || statusData.totalAutonomyEnabled
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t('autonomyHeaderTitle')}
            </h2>
            <span
              className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border ${
                statusData.lockdownActive
                  ? 'bg-red-700 text-white border-red-800'
                  : statusData.totalAutonomyEnabled
                    ? 'bg-red-600 text-white border-red-700'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              {statusData.lockdownActive
                ? t('autonomyModeLockdown')
                : statusData.totalAutonomyEnabled
                  ? t('autonomyModeTotal')
                  : t('autonomyModeSupervised')}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {t('autonomyHeaderSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t('autonomyRefresh')}
          </button>
          {!statusData.lockdownActive && (
            <>
              <input
                type="text"
                value={lockReason}
                onChange={(e) => setLockReason(e.target.value)}
                placeholder={t('autonomyLockReasonPlaceholder')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
              />
              <button
                type="button"
                disabled={busyAction === 'lockdown'}
                onClick={() => void handleLockdown()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <OctagonAlert className="h-4 w-4" />
                {busyAction === 'lockdown' ? t('autonomyLocking') : t('autonomyLockBtn')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub-navigation between Guarantees/LAN & Security Defense Center */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg max-w-full">
        <button
          type="button"
          data-testid="autonomy-subtab-guarantees"
          onClick={() => setPanelTab('guarantees')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            panelTab === 'guarantees'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          {tx('Garanciák, Célciklus & LAN Eszközök')}
        </button>
        <button
          type="button"
          data-testid="autonomy-subtab-defense"
          onClick={() => setPanelTab('defense')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            panelTab === 'defense'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          {tx('Védelmi Biztonsági Központ')}
        </button>
        <button
          type="button"
          data-testid="autonomy-subtab-network-studio"
          onClick={() => setPanelTab('network_studio')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            panelTab === 'network_studio'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          {tx('Hálózat, Router, SNMP & Port Audit')}
        </button>
        <button
          type="button"
          data-testid="autonomy-subtab-privacy-compliance"
          onClick={() => setPanelTab('privacy_compliance')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            panelTab === 'privacy_compliance'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          {tx('Adatvédelem & Megfelelés (Y)')}
        </button>
        <button
          type="button"
          data-testid="autonomy-subtab-advanced-autonomy"
          onClick={() => setPanelTab('advanced_autonomy')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            panelTab === 'advanced_autonomy'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          {tx('Haladó Autonómia & Tanulás (Z)')}
        </button>
      </div>

      <AutonomyCenterViewSection1
        ctx={{
          bannerMsg,
          busyAction,
          categoryLabels,
          costEnergy,
          decCategory,
          decHighImpact,
          decQuery,
          decisionsToRender,
          deviceActionName,
          deviceActionParams,
          deviceControlLog,
          editRuleForm,
          editingRuleId,
          goalInput,
          habitProposals,
          handleDeviceControl,
          handleDiscover,
          handleGoalCycle,
          handleRestoreSnapshot,
          handleSavePromptCreds,
          handleUndoDeviceAction,
          handleUnlock,
          handleWatchdog,
          intlLocale,
          latestBench,
          loadAll,
          networkData,
          nlPreviewText,
          nlRuleText,
          onNavigate,
          onOpenAdvancedSettings,
          onRefreshState,
          panelTab,
          promptCredInputs,
          roomDrafts,
          rulesList,
          scanTargetsInput,
          setBusyAction,
          setDecCategory,
          setDecHighImpact,
          setDecQuery,
          setDeviceActionName,
          setDeviceActionParams,
          setEditRuleForm,
          setEditingRuleId,
          setGoalInput,
          setNlPreviewText,
          setNlRuleText,
          setPromptCredInputs,
          setRoomDrafts,
          setScanTargetsInput,
          setUnlockPw,
          settings,
          statusData,
          t,
          tx,
          uiComplexityMode,
          unlockPw,
        }}
      />
    </div>
  );
};
