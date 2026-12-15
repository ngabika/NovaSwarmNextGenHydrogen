import React, { lazy, Suspense, useEffect, useState } from 'react';

const TrustBudgetPanel = lazy(() =>
  import('./TrustBudgetPanel').then((m) => ({ default: m.TrustBudgetPanel }))
);
import {
  Activity,
  Box,
  Check,
  Clock,
  Cpu,
  Download,
  FileCode2,
  Flame,
  HardDrive,
  HeartPulse,
  History,
  KeyRound,
  Lock,
  Network,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Shield,
  ShieldCheck,
  Stethoscope,
  Terminal,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import type {
  ApprovalRequest,
  AuditLogEntry,
  BackupPoint,
  ClusterNode,
  CronTask,
  HardwareMetrics,
  LanguageCode,
  NovaSwarmState,
  OtaVersionStatus,
  PhoenixAutonomyStatus,
  SandboxCapabilities,
  Settings,
  SshHostProfile,
  SslWatchTarget,
  SudoCheckStatus,
  UptimeTarget,
} from '../../shared/types';
import { useLocale } from '../locales/translations';
import { InfoHint } from './InfoHint';
import type { UiComplexityMode } from '../utils/uiPrefs';
import { SystemOpsViewSection1 } from './SystemOpsView/SystemOpsViewSection1';
import { SystemOpsViewSection2 } from './SystemOpsView/SystemOpsViewSection2';
import { SystemOpsViewSection3 } from './SystemOpsView/SystemOpsViewSection3';
import { SystemOpsViewSection4 } from './SystemOpsView/SystemOpsViewSection4';
import { SystemOpsViewPart1 } from './SystemOpsView/SystemOpsViewPart1';

const InfraClusterLabPanel = lazy(() =>
  import('./InfraClusterLabPanel').then((m) => ({ default: m.InfraClusterLabPanel }))
);
const HardwareNetLabPanel = lazy(() =>
  import('./HardwareNetLabPanel').then((m) => ({ default: m.HardwareNetLabPanel }))
);
const MigrationAutopilotLabPanel = lazy(() =>
  import('./MigrationAutopilotLabPanel').then((m) => ({ default: m.MigrationAutopilotLabPanel }))
);
const AutonomyRulesLabPanel = lazy(() =>
  import('./AutonomyRulesLabPanel').then((m) => ({ default: m.AutonomyRulesLabPanel }))
);
const KnowledgeOpsLabPanel = lazy(() =>
  import('./KnowledgeOpsLabPanel').then((m) => ({ default: m.KnowledgeOpsLabPanel }))
);
const EcosystemBlueprintsLabPanel = lazy(() =>
  import('./EcosystemBlueprintsLabPanel').then((m) => ({ default: m.EcosystemBlueprintsLabPanel }))
);
const AutonomyCenterView = lazy(() =>
  import('./AutonomyCenterView').then((m) => ({ default: m.AutonomyCenterView }))
);
const RemoteAccessPanel = lazy(() =>
  import('./RemoteAccessPanel').then((m) => ({ default: m.RemoteAccessPanel }))
);
const PlatformFoundationsPanel = lazy(() =>
  import('./PlatformFoundationsPanel').then((m) => ({ default: m.PlatformFoundationsPanel }))
);
const PiOpsPanel = lazy(() => import('./PiOpsPanel').then((m) => ({ default: m.PiOpsPanel })));
const TestingQualityPanel = lazy(() =>
  import('./TestingQualityPanel').then((m) => ({ default: m.TestingQualityPanel }))
);

interface Props {
  language?: LanguageCode;
  hardware: HardwareMetrics | null;
  approvals: ApprovalRequest[];
  cronTasks: CronTask[];
  backups: BackupPoint[];
  auditLogs: AuditLogEntry[];
  uptimeTargets: UptimeTarget[];
  sslTargets: SslWatchTarget[];
  sshProfiles: SshHostProfile[];
  clusterNodes?: ClusterNode[];
  settings: Settings;
  state?: NovaSwarmState;
  sandboxBackend?: string;
  sandboxCapabilities?: SandboxCapabilities | null;
  sudoStatus?: SudoCheckStatus | null;
  phoenixAutonomy?: PhoenixAutonomyStatus | null;
  requestedSubTab?: { id: string; nonce: number } | null;
  requestedInnerTab?: { id: string; nonce: number } | null;
  uiComplexityMode?: UiComplexityMode;
  onOpenAdvancedSettings?: () => void;
  onNavigate?: (viewId: string, subTab?: string, innerTab?: string) => void;
  onRefreshState: () => Promise<void>;
}

export const SystemOpsView: React.FC<Props> = ({
  hardware,
  approvals,
  cronTasks,
  backups,
  auditLogs,
  uptimeTargets,
  sslTargets,
  sshProfiles,
  clusterNodes = [],
  settings,
  state,
  sandboxBackend,
  sandboxCapabilities,
  sudoStatus,
  phoenixAutonomy,
  requestedSubTab,
  requestedInnerTab,
  uiComplexityMode = 'simple',
  onOpenAdvancedSettings,
  onNavigate,
  onRefreshState,
}) => {
  const { t, tx, intlLocale } = useLocale();
  const [subTab, setSubTab] = useState<
    | 'ops'
    | 'pi_ops'
    | 'platform'
    | 'autonomy_center'
    | 'remote_access'
    | 'selfmod'
    | 'infra'
    | 'pi_hw_b4'
    | 'b5_migrate'
    | 'b6_apex'
    | 'b7_universe'
    | 'b8_omni'
    | 'qa_studio'
    | 'diagnostics'
  >('ops');

  useEffect(() => {
    const id = requestedSubTab?.id;
    if (!id) return;
    if (
      id === 'ops' ||
      id === 'pi_ops' ||
      id === 'platform' ||
      id === 'autonomy_center' ||
      id === 'remote_access' ||
      id === 'selfmod' ||
      id === 'infra' ||
      id === 'pi_hw_b4' ||
      id === 'b5_migrate' ||
      id === 'b6_apex' ||
      id === 'b7_universe' ||
      id === 'b8_omni' ||
      id === 'qa_studio' ||
      id === 'diagnostics'
    ) {
      setSubTab(id);
    }
  }, [requestedSubTab]);
  const [sudoLocal, setSudoLocal] = useState<SudoCheckStatus | null>(sudoStatus ?? null);
  const [sudoChecking, setSudoChecking] = useState(false);
  const [phoenixSaving, setPhoenixSaving] = useState(false);

  useEffect(() => {
    if (sudoStatus) setSudoLocal(sudoStatus);
  }, [sudoStatus]);

  const [ota, setOta] = useState<OtaVersionStatus | null>(null);
  const [otaDiff, setOtaDiff] = useState<string | null>(null);
  const [otaApplyMsg, setOtaApplyMsg] = useState<string | null>(null);
  const [otaCommits, setOtaCommits] = useState<
    Array<{ hash: string; shortHash: string; date: string; message: string }>
  >([]);
  const [docs, setDocs] = useState<string>('');
  const [gitHistory, setGitHistory] = useState<
    Array<{ hash: string; date: string; message: string }>
  >([]);
  const [selectedDiff, setSelectedDiff] = useState<string | null>(null);
  const [proofResult, setProofResult] = useState<string | null>(null);

  // Cron & Telegram & Scoped Diff (M33)
  const [cronName, setCronName] = useState('');
  const [cronExpr, setCronExpr] = useState('0 8 * * *');
  const [cronPrompt, setCronPrompt] = useState('');
  const [selfModPath, setSelfModPath] = useState('src/components/CustomNote.txt');
  const [selfModContent, setSelfModContent] = useState('NovaSwarm self-modification test');
  const [diffPath, setDiffPath] = useState('');
  const [diffSearch, setDiffSearch] = useState('');
  const [diffReplace, setDiffReplace] = useState('');
  const [selfModMsg, setSelfModMsg] = useState<string | null>(null);
  const [tgCmd, setTgCmd] = useState('/statusz');
  const [tgReply, setTgReply] = useState<string | null>(null);

  // Heartbeat, Uptime & SSL
  const [hbRunning, setHbRunning] = useState(false);
  const [hbResult, setHbResult] = useState<string | null>(null);
  const [upName, setUpName] = useState('');
  const [upUrl, setUpUrl] = useState('');
  const [upExpect, setUpExpect] = useState('');
  const [upChecking, setUpChecking] = useState(false);
  const [sslHost, setSslHost] = useState('');
  const [sslPort, setSslPort] = useState(443);

  // Infra (Ú9-Ú15, Ú37-Ú42, Ú57, M55, M56)
  const [dockerData, setDockerData] = useState<{
    available: boolean;
    containers: Array<{ id: string; name: string; image: string; status: string; state: string }>;
    error?: string;
  } | null>(null);
  const [dockerLogs, setDockerLogs] = useState<string | null>(null);
  const [systemdData, setSystemdData] = useState<{
    available: boolean;
    units: Array<{ unit: string; active: string; sub: string; description: string }>;
    error?: string;
  } | null>(null);
  const [systemdAnalysis, setSystemdAnalysis] = useState<string | null>(null);
  const [systemdDetails, setSystemdDetails] = useState<{
    unit: string;
    memoryMb: number | null;
    restarts: number | null;
    dependencies: string[];
    raw: string;
  } | null>(null);
  const [lanData, setLanData] = useState<{
    devices: Array<{ ip: string; mac: string; iface: string; state?: string }>;
    method: string;
  } | null>(null);
  const [vpnData, setVpnData] = useState<{
    tailscale?: {
      installed: boolean;
      running: boolean;
      ip?: string;
      dnsName?: string;
      peers: number;
      rawError?: string;
    };
    wireguard?: { installed: boolean; active: boolean; output?: string };
  } | null>(null);
  const [diskData, setDiskData] = useState<{
    dfOutput: string;
    blockDevices: Array<{
      name: string;
      size: string;
      mountpoint: string | null;
      smartHealth?: string;
    }>;
  } | null>(null);
  const [rsyncTarget, setRsyncTarget] = useState(settings.backupRsyncTarget || '');
  const [infraMsg, setInfraMsg] = useState<string | null>(null);

  // SuperAdmin Linux tools state
  const [fwData, setFwData] = useState<{
    portsOutput: string;
    firewallOutput: string;
    firewallTool: string;
  } | null>(null);
  const [fwRule, setFwRule] = useState('allow 3000/tcp');
  const [hwSensors, setHwSensors] = useState<{
    thermalZones: Array<{ name: string; tempC: number }>;
    piVcgencmd: { available: boolean; temp?: string; throttled?: string };
    gpio: { available: boolean; output: string };
    i2c: { available: boolean; buses: string };
  } | null>(null);
  const [netTarget, setNetTarget] = useState('1.1.1.1');
  const [netResult, setNetResult] = useState<{
    target: string;
    dnsAddresses: string[];
    pingOutput: string;
    tracerouteOutput: string;
    publicIp?: string;
  } | null>(null);
  const [linuxCron, setLinuxCron] = useState<{ userCrontab: string; systemdTimers: string } | null>(
    null
  );
  const [vaultPath, setVaultPath] = useState('');
  const [vaultPass, setVaultPass] = useState('');
  const [vaultResult, setVaultResult] = useState<string | null>(null);
  const [proxyData, setProxyData] = useState<{
    nginxAvailable: boolean;
    caddyAvailable: boolean;
    nginxTestOutput: string;
    sites: string[];
  } | null>(null);
  const [proxyKind, setProxyKind] = useState<'caddy' | 'nginx'>('caddy');
  const [proxyDomain, setProxyDomain] = useState('novaswarm.local');
  const [proxyPort, setProxyPort] = useState(3000);
  const [proxyTplOut, setProxyTplOut] = useState('');
  const [composeStack, setComposeStack] = useState<
    'searxng' | 'mosquitto' | 'ntfy' | 'uptime_kuma' | 'postgres'
  >('searxng');
  const [composeYaml, setComposeYaml] = useState('');

  // SSH Fleet (Ú15, M55)
  const [sshName, setSshName] = useState('');
  const [sshHost, setSshHost] = useState('');
  const [sshPort, setSshPort] = useState(22);
  const [sshUser, setSshUser] = useState('pi');
  const [sshCmd, setSshCmd] = useState('uptime && df -h');
  const [sshOut, setSshOut] = useState<string | null>(null);

  // Diagnostics, Hardening, Doctor & Password Checker (M25, M26, M54, B3, Ú53)
  const [diagData, setDiagData] = useState<{
    checkedAt: string;
    checks: Array<{ name: string; ok: boolean; detail: string }>;
  } | null>(null);
  const [hardeningData, setHardeningData] = useState<{
    score: number;
    grade: string;
    checks: Array<{ id: string; label: string; ok: boolean; points: number; hint: string }>;
  } | null>(null);
  const [doctorData, setDoctorData] = useState<{
    checkedAt: string;
    healedActions: string[];
    warnings: string[];
    uptimeSummary: string;
  } | null>(null);
  const [pwInput, setPwInput] = useState('');
  const [pwResult, setPwResult] = useState<{
    length: number;
    entropyBits: number;
    strengthLabel: string;
    breached: boolean;
    breachCount: number;
    hibpChecked: boolean;
    hibpError?: string;
  } | null>(null);
  const [envVars, setEnvVars] = useState<Record<string, string>>({});
  const [envMsg, setEnvMsg] = useState<string | null>(null);

  useEffect(() => {
    void fetch('/api/system/docs')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { documentation?: string } | null) => {
        if (d?.documentation) setDocs(d.documentation);
      })
      .catch(() => {});
    void fetch('/api/selfmod/history')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { commits?: typeof gitHistory } | null) => {
        if (d?.commits) setGitHistory(d.commits);
      })
      .catch(() => {});
    void fetch('/api/system/ota/commits')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { commits?: typeof otaCommits } | null) => {
        if (d?.commits) setOtaCommits(d.commits);
      })
      .catch(() => {});
  }, []);

  const loadInfra = async () => {
    const [dk, sd, lan, vpn, dsk, fw, hw, cr, px] = await Promise.all([
      fetch('/api/infra/docker').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/infra/systemd').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/infra/lan').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/infra/vpn').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/infra/disks').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/infra/firewall').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/infra/hardware').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/infra/cron').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/infra/proxy').then((r) => (r.ok ? r.json() : null)),
    ]);
    if (dk) setDockerData(dk);
    if (sd) setSystemdData(sd);
    if (lan) setLanData(lan);
    if (vpn) setVpnData(vpn);
    if (dsk) setDiskData(dsk);
    if (fw) setFwData(fw);
    if (hw) setHwSensors(hw);
    if (cr) setLinuxCron(cr);
    if (px) setProxyData(px);
  };

  const loadDiagAndEnv = async () => {
    const [dg, ev, hd] = await Promise.all([
      fetch('/api/system/diagnostics').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/system/env').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/system/hardening').then((r) => (r.ok ? r.json() : null)),
    ]);
    if (dg) setDiagData(dg);
    if (ev?.vars) setEnvVars(ev.vars);
    if (hd) setHardeningData(hd);
  };

  useEffect(() => {
    if (subTab === 'infra') void loadInfra();
    if (subTab === 'diagnostics') void loadDiagAndEnv();
  }, [subTab]);

  const handleResolveApproval = async (id: string, decision: 'approved' | 'rejected') => {
    await fetch(`/api/approvals/${id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    });
    await onRefreshState();
  };

  const handleCreateBackup = async () => {
    await fetch('/api/system/backup', { method: 'POST' });
    await onRefreshState();
  };

  const handleRestoreBackup = async (id: string) => {
    await fetch(`/api/system/restore/${id}`, { method: 'POST' });
    await onRefreshState();
  };

  const handleCheckOta = async () => {
    const res = await fetch('/api/system/ota');
    setOta((await res.json()) as OtaVersionStatus);
  };

  const handleFetchOtaDiff = async () => {
    const res = await fetch('/api/system/ota/diff');
    const data = (await res.json()) as { available: boolean; diffText: string; summary: string };
    setOtaDiff(`${data.summary}\n${data.diffText}`.trim());
  };

  const handleApplyOta = async () => {
    setOtaApplyMsg(tx('Frissítés folyamatban...'));
    const res = await fetch('/api/system/ota/apply', { method: 'POST' });
    const data = (await res.json()) as { ok: boolean; message: string };
    setOtaApplyMsg(data.message);
    await handleCheckOta();
    await onRefreshState();
  };

  const handleOsUpgrade = async () => {
    await fetch('/api/system/os-upgrade', { method: 'POST' });
    await onRefreshState();
  };

  const handleDestructiveProof = async () => {
    const res = await fetch('/api/supervisor/destructive-proof', { method: 'POST' });
    const data = (await res.json()) as {
      proofPassed: boolean;
      sentinelStillExists: boolean;
      sandboxResult: { isolationMode: string };
    };
    setProofResult(
      tx(
        'Destruktív sandbox bizonyíték: {0} | Mód: {1} | Őrszem fájl érintetlen: {2}',
        data.proofPassed ? tx('SIKERES') : tx('SIKERTELEN'),
        data.sandboxResult.isolationMode,
        String(data.sentinelStillExists)
      )
    );
    await onRefreshState();
  };

  const handleSelfMod = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/selfmod/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetPath: selfModPath,
        newContent: selfModContent,
        commitMessage: `selfmod: update ${selfModPath}`,
      }),
    });
    const data = (await res.json()) as { message?: string; error?: string };
    setSelfModMsg(data.message || data.error || tx('Kész.'));
    await onRefreshState();
  };

  const handleInspectCommit = async (hash: string) => {
    const res = await fetch(`/api/selfmod/diff/${hash}`);
    const data = (await res.json()) as { diff?: string };
    setSelectedDiff(data.diff || tx('Nincs elérhető diff.'));
  };

  const handleRollbackCommit = async (hash: string) => {
    const res = await fetch('/api/selfmod/rollback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hash }),
    });
    const data = (await res.json()) as { message?: string; error?: string };
    setSelfModMsg(data.message || data.error || tx('Rollback kész.'));
    await onRefreshState();
  };

  const handleAddCron = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cronName.trim() || !cronPrompt.trim()) return;
    await fetch('/api/cron', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: cronName, cronExpression: cronExpr, prompt: cronPrompt }),
    });
    setCronName('');
    setCronPrompt('');
    await onRefreshState();
  };

  const handleTelegramCmd = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/telegram/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: tgCmd }),
    });
    const data = (await res.json()) as { reply?: string; error?: string };
    setTgReply(data.reply || data.error || '');
    await onRefreshState();
  };

  const handleRunHeartbeat = async () => {
    setHbRunning(true);
    setHbResult(null);
    try {
      const res = await fetch('/api/heartbeat/run', { method: 'POST' });
      const data = (await res.json()) as { summary: string };
      setHbResult(data.summary);
      await onRefreshState();
    } finally {
      setHbRunning(false);
    }
  };

  const handleAddUptimeTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upName.trim() || !upUrl.trim()) return;
    await fetch('/api/uptime', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: upName.trim(),
        url: upUrl.trim(),
        expectedText: upExpect.trim() || undefined,
      }),
    });
    setUpName('');
    setUpUrl('');
    setUpExpect('');
    await onRefreshState();
  };

  const handleRunUptimeChecks = async () => {
    setUpChecking(true);
    try {
      await fetch('/api/uptime/run', { method: 'POST' });
      await onRefreshState();
    } finally {
      setUpChecking(false);
    }
  };

  const handleAddSsl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sslHost.trim()) return;
    await fetch('/api/infra/ssl', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ host: sslHost.trim(), port: sslPort }),
    });
    setSslHost('');
    await onRefreshState();
  };

  const pendingApprovals = approvals.filter((a) => a.status === 'pending');

  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <TrustBudgetPanel />
      </Suspense>
      <SystemOpsViewPart1
        ctx={{
          auditLogs,
          backups,
          clusterNodes,
          composeStack,
          composeYaml,
          cronExpr,
          cronName,
          cronPrompt,
          cronTasks,
          diagData,
          diffPath,
          diffReplace,
          diffSearch,
          diskData,
          dockerData,
          dockerLogs,
          docs,
          doctorData,
          envMsg,
          envVars,
          fwData,
          fwRule,
          gitHistory,
          handleAddCron,
          handleAddSsl,
          handleAddUptimeTarget,
          handleApplyOta,
          handleCheckOta,
          handleCreateBackup,
          handleDestructiveProof,
          handleFetchOtaDiff,
          handleInspectCommit,
          handleOsUpgrade,
          handleResolveApproval,
          handleRestoreBackup,
          handleRollbackCommit,
          handleRunHeartbeat,
          handleRunUptimeChecks,
          handleSelfMod,
          handleTelegramCmd,
          hardeningData,
          hardware,
          hbResult,
          hbRunning,
          hwSensors,
          infraMsg,
          intlLocale,
          lanData,
          linuxCron,
          loadDiagAndEnv,
          loadInfra,
          netResult,
          netTarget,
          onNavigate,
          onOpenAdvancedSettings,
          onRefreshState,
          ota,
          otaApplyMsg,
          otaCommits,
          otaDiff,
          pendingApprovals,
          phoenixAutonomy,
          phoenixSaving,
          proofResult,
          proxyData,
          proxyDomain,
          proxyKind,
          proxyPort,
          proxyTplOut,
          pwInput,
          pwResult,
          requestedInnerTab,
          requestedSubTab,
          rsyncTarget,
          sandboxBackend,
          sandboxCapabilities,
          selectedDiff,
          selfModContent,
          selfModMsg,
          selfModPath,
          setComposeStack,
          setComposeYaml,
          setCronExpr,
          setCronName,
          setCronPrompt,
          setDiffPath,
          setDiffReplace,
          setDiffSearch,
          setDockerLogs,
          setDoctorData,
          setEnvMsg,
          setEnvVars,
          setFwRule,
          setInfraMsg,
          setNetResult,
          setNetTarget,
          setOtaApplyMsg,
          setPhoenixSaving,
          setProxyDomain,
          setProxyKind,
          setProxyPort,
          setProxyTplOut,
          setPwInput,
          setPwResult,
          setRsyncTarget,
          setSelfModContent,
          setSelfModMsg,
          setSelfModPath,
          setSshCmd,
          setSshHost,
          setSshName,
          setSshOut,
          setSshPort,
          setSshUser,
          setSslHost,
          setSslPort,
          setSubTab,
          setSudoChecking,
          setSudoLocal,
          setSystemdAnalysis,
          setSystemdDetails,
          setTgCmd,
          setUpExpect,
          setUpName,
          setUpUrl,
          setVaultPass,
          setVaultPath,
          setVaultResult,
          settings,
          sshCmd,
          sshHost,
          sshName,
          sshOut,
          sshPort,
          sshProfiles,
          sshUser,
          sslHost,
          sslPort,
          sslTargets,
          state,
          subTab,
          sudoChecking,
          sudoLocal,
          systemdAnalysis,
          systemdData,
          systemdDetails,
          t,
          tgCmd,
          tgReply,
          tx,
          uiComplexityMode,
          upChecking,
          upExpect,
          upName,
          upUrl,
          uptimeTargets,
          vaultPass,
          vaultPath,
          vaultResult,
          vpnData,
        }}
      />
    </div>
  );
};
