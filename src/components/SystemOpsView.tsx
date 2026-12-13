import React, { lazy, Suspense, useEffect, useState } from 'react';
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
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/70 rounded-lg">
          {(
            [
              {
                id: 'ops',
                label: tx('Üzemeltetés & Mentés'),
                hint: tx(
                  'Jóváhagyásra váró műveletek, uptime és SSL figyelés, valamint teljes biztonsági mentések és visszaállítás.'
                ),
              },
              {
                id: 'pi_ops',
                label: tx('Pi Üzemeltetés'),
                hint: tx(
                  'Tárhely-elhasználódás, hőfok/feszültség előrejelzés, öngyógyítás, tisztító, NUT UPS és 30 napos napló.'
                ),
              },
              {
                id: 'platform',
                label: tx('Platform & Modul-áruház'),
                hint: tx(
                  'Bővítmény-piactér szigorú sandboxszal, Feature Flagek, SQLite migrációk, OpenAPI tokenek, Önteszt és „Mit tud?” katalógus.'
                ),
              },
              {
                id: 'autonomy_center',
                label: tx('Autonómia központ'),
                hint: tx(
                  'Totális autonómia garanciák, LOCKDOWN vészleállító, biztonsági visszaállítási pontok, LAN felderítés és döntési napló.'
                ),
              },
              {
                id: 'remote_access',
                label: 'Távoli elérés és telefonok',
                hint: 'Android párosítás, eszközkulcsos hitelesítés, jogosultságok, útvonal-lépcső (LAN/Tailscale/WireGuard/relé) és diagnosztika.',
              },
              {
                id: 'selfmod',
                label: tx('Önfejlesztés & Frissítés'),
                hint: tx(
                  'A program önmódosító előzményei és hivatalos GitHub frissítések ellenőrzése vagy telepítése.'
                ),
              },
              {
                id: 'infra',
                label: tx('Szerver & Konténerek'),
                hint: tx(
                  'Docker konténerek, Linux szolgáltatások (systemd), helyi eszközök, VPN és távoli SSH gépek kezelése.'
                ),
              },
              {
                id: 'pi_hw_b4',
                label: tx('Hardver & Fájlok'),
                hint: tx(
                  'Hőmérséklet, Raspberry Pi szenzorok, behatolás-szűrő, okosmérő, fájlböngésző és saját állapotdobozok.'
                ),
              },
              {
                id: 'b5_migrate',
                label: tx('Költöztető & Önhangolás'),
                hint: tx(
                  'Egygombos átköltöztetés másik Linux gépre SSH-n keresztül, és hardverhez igazított teljesítmény-optimalizálás.'
                ),
              },
              {
                id: 'b6_apex',
                label: tx('Hálózat & Tartalék'),
                hint: tx(
                  'Haladó hálózati eszközök, tartalék csomópontok és megbízhatósági ellenőrzések.'
                ),
              },
              {
                id: 'b7_universe',
                label: tx('Életvitel & Automaták'),
                hint: tx('Napi rutinokat segítő gyors automaták, árfolyam- és üzemmód-vezérlők.'),
              },
              {
                id: 'b8_omni',
                label: tx('Tudás & Tervező Stúdió'),
                hint: tx(
                  'Személyiségek (personák), ténybank, döntési mátrixok, célfák és további segédeszközök.'
                ),
              },
              {
                id: 'qa_studio',
                label: tx('Tesztelés & Minőség'),
                hint: tx(
                  '300/300 funkció önteszt-jegyzék, kaosz-tesztek, Pi benchmark, CI biztonság és hatáselemző.'
                ),
              },
              {
                id: 'diagnostics',
                label: tx('Diagnosztika & Naplók'),
                hint: tx(
                  'Biztonsági pontszám, környezeti változók, ütemezett feladatok, hibakereső és aláírt auditnapló export.'
                ),
              },
            ] as const
          ).map((tabItem) => (
            <div key={tabItem.id} className="inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setSubTab(tabItem.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  subTab === tabItem.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tabItem.label}
              </button>
              <InfoHint theme="light" label={tabItem.label} description={tabItem.hint} />
            </div>
          ))}
        </div>
      </div>

      {/* Real-time Hardware Telemetry */}
      {hardware && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Cpu className="h-4 w-4 text-slate-600" />
              {tx('Valós Idejű Hardver Monitor ({0})', hardware.cpuModel)}
            </h2>
            {hardware.throttledReason && (
              <span className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded">
                {hardware.throttledReason}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-1">
            <div>
              <div className="text-xs text-slate-500">{tx('CPU Terhelés')}</div>
              <div className="text-lg font-mono font-semibold tabular-nums">
                {tx('{0}% · {1} mag', hardware.cpuLoadPercent, hardware.cpuCores)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{tx('RAM Memória')}</div>
              <div className="text-lg font-mono font-semibold tabular-nums">
                {hardware.ramUsedMb} / {hardware.ramTotalMb} MB
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{tx('Tárhely')}</div>
              <div className="text-lg font-mono font-semibold tabular-nums">
                {hardware.diskUsedGb} / {hardware.diskTotalGb} GB
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{tx('Hőmérséklet')}</div>
              <div className="text-lg font-mono font-semibold tabular-nums">
                {hardware.temperatureCelsius !== null ? `${hardware.temperatureCelsius}°C` : 'N/A'}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{tx('Akkumulátor')}</div>
              <div className="text-lg font-mono font-semibold tabular-nums">
                {hardware.batteryPercent !== null
                  ? `${hardware.batteryPercent}% (${hardware.isCharging ? 'AC' : tx('Akku')})`
                  : tx('Asztali / AC')}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'ops' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-slate-700" />
                  {tx('Sudo (NOPASSWD) Jogosultság')}
                </h3>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border ${
                      sudoLocal?.hasNopasswd
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-red-50 border-red-300 text-red-800'
                    }`}
                  >
                    {sudoLocal
                      ? sudoLocal.hasNopasswd
                        ? tx('RENDBEN')
                        : tx('HIÁNYZIK')
                      : tx('Ellenőrzés...')}
                  </span>
                  <button
                    type="button"
                    disabled={sudoChecking}
                    onClick={async () => {
                      setSudoChecking(true);
                      try {
                        const r = await fetch('/api/system/sudo-check', { method: 'POST' });
                        if (r.ok) {
                          const data = (await r.json()) as { status?: SudoCheckStatus };
                          if (data.status) setSudoLocal(data.status);
                        }
                        await onRefreshState();
                      } finally {
                        setSudoChecking(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3 w-3" />
                    {tx('Újraellenőrzés')}
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-700">
                {sudoLocal?.message ||
                  tx('Jelszó nélküli sudo (sudo -n true) állapot ellenőrzése...')}
              </p>
              {sudoLocal && !sudoLocal.hasNopasswd && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-800">
                    {tx('Manuális beállítás (a rendszer soha nem ír sudoers fájlt automatikusan):')}
                  </div>
                  <pre className="p-2 rounded bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto">
                    {`${sudoLocal.visudoCommand}\n${sudoLocal.sudoersLine}`}
                  </pre>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Flame className="h-4 w-4 text-slate-700" />
                  {tx('Phoenix Pillanatkép Őrszem')}
                </h3>
                <button
                  type="button"
                  disabled={phoenixSaving}
                  onClick={async () => {
                    setPhoenixSaving(true);
                    try {
                      await fetch('/api/v3/phoenix/snapshot', { method: 'POST' });
                      await onRefreshState();
                    } finally {
                      setPhoenixSaving(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {phoenixSaving ? tx('Készítés...') : tx('Phoenix Pillanatkép Készítése')}
                </button>
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <div>
                  {tx('Legutóbbi pillanatkép:')}{' '}
                  <span className="font-mono font-semibold">
                    {phoenixAutonomy?.lastSnapshotAt
                      ? tx(
                          '{0} ({1} órája)',
                          new Date(phoenixAutonomy.lastSnapshotAt).toLocaleString(intlLocale),
                          phoenixAutonomy.ageHours ?? 0
                        )
                      : tx('Még nincs rögzített Phoenix mentés')}
                  </span>
                </div>
                {phoenixAutonomy?.staleWarning && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-medium">
                    {phoenixAutonomy.warningMessage}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <HeartPulse className="h-4 w-4 text-slate-700" />
                  {tx('Autonóm Heartbeat')}
                </h3>
                <button
                  type="button"
                  disabled={hbRunning}
                  onClick={() => void handleRunHeartbeat()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {tx('Heartbeat Futtatása')}
                </button>
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <div>
                  {tx('Állapot:')}{' '}
                  <span className="font-mono font-semibold">
                    {settings.heartbeatEnabled
                      ? tx('Aktív ({0} perc)', settings.heartbeatIntervalMinutes)
                      : tx('Kikapcsolva')}
                  </span>
                </div>
                {settings.lastHeartbeatAt && (
                  <div className="font-mono tabular-nums text-[11px] text-slate-500">
                    {tx(
                      'Utolsó: {0}',
                      new Date(settings.lastHeartbeatAt).toLocaleString(intlLocale)
                    )}
                  </div>
                )}
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs font-mono text-slate-800">
                  {hbResult ||
                    settings.lastHeartbeatSummary ||
                    tx('Még nem futott heartbeat ciklus.')}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Activity className="h-4 w-4 text-slate-700" />
                  {tx('Two-Strikes Uptime & SSL Figyelő')}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch('/api/infra/ssl/check', { method: 'POST' });
                      await onRefreshState();
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    {tx('SSL Ellenőrzés')}
                  </button>
                  <button
                    type="button"
                    disabled={upChecking}
                    onClick={() => void handleRunUptimeChecks()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {tx('Uptime Fut')}
                  </button>
                </div>
              </div>

              <form
                onSubmit={handleAddUptimeTarget}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2"
              >
                <input
                  type="text"
                  value={upName}
                  onChange={(e) => setUpName(e.target.value)}
                  placeholder={tx('Szolgáltatás neve')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <input
                  type="url"
                  value={upUrl}
                  onChange={(e) => setUpUrl(e.target.value)}
                  placeholder="http://localhost:3000/v1/models"
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={upExpect}
                  onChange={(e) => setUpExpect(e.target.value)}
                  placeholder={tx('Elvárt szöveg (opc.)')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {tx('Uptime')}
                </button>
              </form>

              <form onSubmit={handleAddSsl} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={sslHost}
                  onChange={(e) => setSslHost(e.target.value)}
                  placeholder={tx('SSL Domain (pl. github.com)')}
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <input
                  type="number"
                  value={sslPort}
                  onChange={(e) => setSslPort(Number(e.target.value))}
                  className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded hover:bg-slate-50"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {tx('+ SSL Figyelés')}
                </button>
              </form>

              <div className="space-y-1.5 max-h-[180px] overflow-y-auto">
                {uptimeTargets.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs p-2 bg-slate-50 border border-slate-200 rounded"
                  >
                    <div className="min-w-0">
                      <span
                        className={`font-mono font-bold uppercase me-2 ${u.status === 'up' ? 'text-emerald-700' : 'text-red-700'}`}
                      >
                        {u.status}
                      </span>
                      <span className="font-semibold text-slate-900">{u.name}</span>{' '}
                      <span className="font-mono text-slate-500">{u.url}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums text-[11px] text-slate-600">
                      <span>{u.lastLatencyMs !== null ? `${u.lastLatencyMs}ms` : '-'}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/uptime/${u.id}`, { method: 'DELETE' });
                          await onRefreshState();
                        }}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {sslTargets.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs p-2 bg-slate-50 border border-slate-200 rounded"
                  >
                    <div className="font-mono">
                      <span className="font-semibold text-slate-900">
                        SSL {s.host}:{s.port}
                      </span>
                      {s.issuer ? ` · ${s.issuer}` : ''}
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums text-[11px]">
                      <span
                        className={
                          (s.daysRemaining ?? 99) < 14
                            ? 'text-amber-700 font-semibold'
                            : 'text-emerald-700'
                        }
                      >
                        {s.daysRemaining !== undefined && s.daysRemaining !== null
                          ? tx('{0} nap', s.daysRemaining)
                          : s.lastError || tx('Ellenőrzés...')}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/infra/ssl/${s.id}`, { method: 'DELETE' });
                          await onRefreshState();
                        }}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Pending Destructive Approvals + Backups */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">
                  {t('approvalsPending')} ({pendingApprovals.length})
                </h3>
                <button
                  type="button"
                  onClick={() => void handleOsUpgrade()}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  {t('osUpgrade')}
                </button>
              </div>
              {pendingApprovals.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {tx('Nincs függőben lévő visszafordíthatatlan művelet.')}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pendingApprovals.map((app) => (
                    <div
                      key={app.id}
                      className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg space-y-2"
                    >
                      <div className="text-sm font-semibold text-slate-900">{app.title}</div>
                      <div className="text-xs font-mono text-slate-700">{app.commandOrTarget}</div>
                      {app.impactSummary && (
                        <div className="text-xs text-amber-900">{app.impactSummary}</div>
                      )}
                      {app.expiresAt && (
                        <div className="text-[11px] font-mono text-slate-500">
                          {tx(
                            'Lejárat: {0}',
                            new Date(app.expiresAt).toLocaleTimeString(intlLocale)
                          )}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleResolveApproval(app.id, 'approved')}
                          className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium bg-emerald-700 text-white rounded"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {t('approve')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleResolveApproval(app.id, 'rejected')}
                          className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium bg-red-700 text-white rounded"
                        >
                          <X className="h-3.5 w-3.5" />
                          {t('reject')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-1.5">
                  <HardDrive className="h-4 w-4 text-slate-500" />
                  {tx('Biztonsági Mentések & Visszaállítás')}
                </h3>
                <button
                  type="button"
                  onClick={() => void handleCreateBackup()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t('createBackup')}
                </button>
              </div>
              <div className="space-y-2 max-h-[240px] overflow-y-auto">
                {backups.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between text-xs p-2.5 bg-slate-50 border border-slate-200 rounded"
                  >
                    <div>
                      <div className="font-mono text-slate-800">{b.fileName}</div>
                      <div className="text-slate-500">
                        {b.destination === 'local_and_drive'
                          ? tx('Lokális + Google Drive')
                          : tx('Lokális')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRestoreBackup(b.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded hover:bg-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {tx('Visszaállítás')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {subTab === 'selfmod' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-slate-700" />
                {tx('Önfejlesztés, Sandbox Bizonyíték, Git Diff & 1-Kattintásos Rollback')}
              </h3>
              <div className="text-[11px] font-mono text-slate-600 mt-1 space-y-0.5">
                <div>
                  {tx('Supervisor dry-run mód:')}{' '}
                  <span className="font-semibold text-slate-900">
                    {sandboxCapabilities?.supervisorBackend ||
                      sandboxBackend ||
                      'isolated_tmpfs_subprocess'}
                  </span>
                </div>
                <div>
                  {tx('Szigorú JS Sandbox')} (<code>sandbox_js</code>):{' '}
                  <span
                    className={`font-semibold ${
                      sandboxCapabilities?.jsSandboxAvailable ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {sandboxCapabilities
                      ? sandboxCapabilities.jsSandboxAvailable
                        ? tx('{0} (aktív)', sandboxCapabilities.jsSandboxBackend || '')
                        : tx('nem elérhető — letiltva (Docker vagy bwrap szükséges)')
                      : tx('ellenőrzés...')}
                  </span>
                  {' · '}
                  Node <code>--permission</code>:{' '}
                  <span
                    className={`font-semibold ${
                      sandboxCapabilities?.nodePermissionSupported
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {sandboxCapabilities
                      ? sandboxCapabilities.nodePermissionSupported
                        ? tx(
                            '{0} (Node {1})',
                            sandboxCapabilities.nodePermissionFlag || '',
                            sandboxCapabilities.nodeVersion || ''
                          )
                        : tx('nem támogatott (Node {0})', sandboxCapabilities.nodeVersion || '')
                      : '—'}
                  </span>
                </div>
                {sandboxCapabilities?.warning && (
                  <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 mt-1 font-sans">
                    {sandboxCapabilities.warning}
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleDestructiveProof()}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {tx('Sandbox Destruktív Teszt')}
              </button>
              <button
                type="button"
                onClick={() => void handleCheckOta()}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t('checkOta')}
              </button>
            </div>
          </div>

          {proofResult && (
            <div className="p-2.5 bg-slate-900 text-slate-100 rounded text-xs font-mono">
              {proofResult}
            </div>
          )}

          {ota && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-2">
              <div className="font-mono">
                {tx('Helyi:')} {ota.currentVersion} {ota.localCommit ? `(${ota.localCommit})` : ''}{' '}
                · {tx('Távoli')} ({ota.source}): {ota.latestVersion ?? 'N/A'} ·{' '}
                {tx('Lemaradás: {0} commit', ota.commitsBehind ?? 0)} ·{' '}
                <span
                  className={
                    ota.updateAvailable ? 'font-bold text-amber-800' : 'font-bold text-emerald-700'
                  }
                >
                  {ota.updateAvailable ? tx('FRISSÍTÉS ELÉRHETŐ') : tx('Naprakész')}
                </span>
                {' · '}
                <span
                  className={
                    ota.signatureVerificationActive
                      ? 'font-semibold text-emerald-700'
                      : 'font-semibold text-amber-700'
                  }
                >
                  {ota.signatureVerificationActive
                    ? tx('GPG-ellenőrzés aktív')
                    : tx('Aláíratlan csatorna')}
                </span>
              </div>
              {ota.signatureWarning && (
                <div className="p-2 rounded border border-amber-300 bg-amber-50 text-amber-900 text-[11px]">
                  {ota.signatureWarning}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleFetchOtaDiff()}
                  className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 bg-white rounded hover:bg-slate-100"
                >
                  {tx('Git Diff Előnézet')}
                </button>
                <button
                  type="button"
                  onClick={() => void handleApplyOta()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-slate-900 text-white rounded hover:bg-slate-800"
                >
                  <Download className="h-3 w-3" />
                  {tx('Frissítés Alkalmazása (GitHub OTA)')}
                </button>
              </div>
              {otaApplyMsg && (
                <div className="font-mono text-[11px] text-slate-800">{otaApplyMsg}</div>
              )}
              {otaDiff && (
                <pre className="p-2 bg-slate-900 text-slate-100 rounded text-[11px] font-mono max-h-40 overflow-auto whitespace-pre-wrap">
                  {otaDiff}
                </pre>
              )}
            </div>
          )}

          {otaCommits.length > 0 && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
              <div className="font-semibold text-slate-800">
                {tx('Frissítési Verzió-előzmények & Visszaállás')}
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {otaCommits.map((c) => (
                  <div
                    key={c.hash}
                    className="flex items-center justify-between gap-2 font-mono text-[11px] bg-white border border-slate-200 px-2.5 py-1.5 rounded"
                  >
                    <span className="truncate">
                      {c.shortHash} · {c.date.slice(0, 10)} · {c.message}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/system/ota/rollback', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ hash: c.hash }),
                        });
                        const d = (await r.json()) as { message?: string; error?: string };
                        setOtaApplyMsg(d.message || d.error || tx('Visszaállítva.'));
                        await onRefreshState();
                      }}
                      className="px-2 py-0.5 bg-slate-900 text-white rounded shrink-0 whitespace-nowrap"
                    >
                      {tx('Visszaállás')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <form onSubmit={handleSelfMod} className="space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                {tx('Védett Teljes Fájl Önmódosítás (Tiltott zóna & Git-Rollback védelemmel)')}
              </div>
              <input
                type="text"
                value={selfModPath}
                onChange={(e) => setSelfModPath(e.target.value)}
                placeholder={tx('Relatív fájlútvonal (pl. .env tiltva lesz)')}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <textarea
                rows={3}
                value={selfModContent}
                onChange={(e) => setSelfModContent(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-white rounded"
              >
                {tx('Módosítás Alkalmazása (Commit + Verify)')}
              </button>
            </form>

            {/* M33 Scoped Search-and-Replace Patch */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!diffPath.trim() || !diffSearch) return;
                const r = await fetch('/api/selfmod/apply-diff', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    targetPath: diffPath.trim(),
                    search: diffSearch,
                    replace: diffReplace,
                    commitMessage: `patch(selfmod): ${diffPath.trim()}`,
                  }),
                });
                const d = (await r.json()) as { message?: string; error?: string };
                setSelfModMsg(d.message || d.error || tx('Patch alkalmazva.'));
                await onRefreshState();
              }}
              className="space-y-2"
            >
              <div className="text-xs font-semibold text-slate-700">
                {tx('Célzott Diff Patch Önmódosítás (Search & Replace)')}
              </div>
              <input
                type="text"
                value={diffPath}
                onChange={(e) => setDiffPath(e.target.value)}
                placeholder={tx('Célfájl (pl. src/locales/translations.ts)')}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <div className="grid grid-cols-2 gap-2">
                <textarea
                  rows={3}
                  value={diffSearch}
                  onChange={(e) => setDiffSearch(e.target.value)}
                  placeholder={tx('Keresendő pontos blokk...')}
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <textarea
                  rows={3}
                  value={diffReplace}
                  onChange={(e) => setDiffReplace(e.target.value)}
                  placeholder={tx('Új kódblokk...')}
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white rounded hover:bg-slate-50"
              >
                {tx('Scoped Patch Alkalmazása')}
              </button>
            </form>
          </div>
          {selfModMsg && <div className="text-xs font-mono text-slate-700">{selfModMsg}</div>}

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="text-xs font-semibold text-slate-700 flex items-center gap-1">
              <History className="h-3.5 w-3.5" />
              {tx('Git Előzmények (Diff & Rollback)')}
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1.5">
              {gitHistory.map((c) => (
                <div
                  key={c.hash}
                  className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono p-2 bg-slate-50 border border-slate-200 rounded"
                >
                  <span className="truncate text-slate-700">
                    {c.hash.slice(0, 7)} · {c.message}
                  </span>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleInspectCommit(c.hash)}
                      className="px-2 py-0.5 border border-slate-300 bg-white rounded hover:bg-slate-100"
                    >
                      Diff
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRollbackCommit(c.hash)}
                      className="px-2 py-0.5 bg-red-700 text-white rounded hover:bg-red-800"
                    >
                      Rollback
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {selectedDiff && (
              <pre className="p-3 bg-slate-900 text-slate-100 rounded text-[11px] font-mono max-h-56 overflow-auto whitespace-pre-wrap">
                {selectedDiff}
              </pre>
            )}
          </div>
        </div>
      )}

      {subTab === 'infra' && (
        <div className="space-y-6">
          {infraMsg && (
            <div className="p-2.5 bg-slate-900 text-white rounded-lg text-xs font-mono">
              {infraMsg}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Docker (Ú9) */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Box className="h-4 w-4 text-slate-700" />
                  {tx('Docker Konténerek')}
                </h3>
                <button
                  type="button"
                  onClick={() => void loadInfra()}
                  className="px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
                >
                  {tx('Frissítés')}
                </button>
              </div>
              {!dockerData ? (
                <p className="text-xs text-slate-500">{tx('Betöltés...')}</p>
              ) : !dockerData.available ? (
                <p className="text-xs text-slate-500 font-mono">
                  {dockerData.error || tx('Docker CLI nem érhető el ezen a gépen.')}
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {dockerData.containers.map((c) => (
                    <div
                      key={c.id}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs flex flex-wrap justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">{c.name}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {c.image} · {c.state} ({c.status})
                        </div>
                      </div>
                      <div className="flex gap-1">
                        {(['start', 'stop', 'restart'] as const).map((act) => (
                          <button
                            key={act}
                            type="button"
                            onClick={async () => {
                              const r = await fetch(`/api/infra/docker/${c.id}/${act}`, {
                                method: 'POST',
                              });
                              const d = (await r.json()) as { message?: string; error?: string };
                              setInfraMsg(d.message || d.error || act);
                              await loadInfra();
                            }}
                            className="px-2 py-0.5 border border-slate-300 bg-white rounded capitalize"
                          >
                            {act}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await fetch(`/api/infra/docker/${c.id}/logs`);
                            const d = (await r.json()) as { logs?: string };
                            setDockerLogs(d.logs || tx('Nincs log.'));
                          }}
                          className="px-2 py-0.5 bg-slate-900 text-white rounded"
                        >
                          {tx('Log')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {dockerLogs && (
                <pre className="p-2.5 bg-slate-900 text-slate-100 rounded text-[11px] font-mono max-h-40 overflow-auto whitespace-pre-wrap">
                  {dockerLogs}
                </pre>
              )}
            </div>

            {/* Systemd & Journalctl AI Analyzer (Ú10) */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Server className="h-4 w-4 text-slate-700" />
                {tx('Systemd Egységek & Journalctl AI Elemző')}
              </h3>
              {!systemdData ? (
                <p className="text-xs text-slate-500">{tx('Betöltés...')}</p>
              ) : !systemdData.available ? (
                <p className="text-xs text-slate-500 font-mono">
                  {systemdData.error || tx('Systemctl nem érhető el.')}
                </p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {systemdData.units.slice(0, 20).map((u) => (
                    <div
                      key={u.unit}
                      className="p-2 bg-slate-50 border border-slate-200 rounded text-xs flex justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-slate-900 truncate">
                          {u.unit} ({u.active}/{u.sub})
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{u.description}</div>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await fetch(
                              `/api/infra/systemd/${encodeURIComponent(u.unit)}/details`
                            );
                            const d = await r.json();
                            setSystemdDetails(d);
                          }}
                          className="px-2 py-0.5 text-[11px] border border-slate-300 bg-white rounded hover:bg-slate-100"
                        >
                          {tx('Részletek')}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setSystemdAnalysis(tx('Elemzés ({0})...', u.unit));
                            const r = await fetch(
                              `/api/infra/systemd/${encodeURIComponent(u.unit)}/analyze`,
                              { method: 'POST' }
                            );
                            const d = (await r.json()) as { aiAnalysis?: string; logs?: string };
                            setSystemdAnalysis(d.aiAnalysis || d.logs || tx('Kész.'));
                          }}
                          className="px-2 py-0.5 text-[11px] bg-slate-900 text-white rounded"
                        >
                          {tx('AI Elemzés')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {systemdDetails && (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-1 font-mono">
                  <div className="font-semibold text-slate-900">
                    {systemdDetails.unit} · RAM:{' '}
                    {systemdDetails.memoryMb !== null ? `${systemdDetails.memoryMb} MB` : 'n/a'} ·{' '}
                    {tx('Újraindítások:')} {systemdDetails.restarts ?? 'n/a'}
                  </div>
                  {systemdDetails.dependencies.length > 0 && (
                    <div className="text-[11px] text-slate-600 max-h-24 overflow-y-auto">
                      {tx('Függőségek:')} {systemdDetails.dependencies.join(', ')}
                    </div>
                  )}
                </div>
              )}
              {systemdAnalysis && (
                <pre className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs whitespace-pre-wrap max-h-40 overflow-y-auto">
                  {systemdAnalysis}
                </pre>
              )}
            </div>
          </div>

          {/* LAN, VPN, Disks & Rsync (Ú11, Ú12, Ú14) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Network className="h-4 w-4 text-slate-700" />
                {tx('Helyi Hálózat (LAN ARP/Szomszédok)')}
              </h3>
              <div className="text-[11px] font-mono text-slate-500">
                {tx('Forrás:')} {lanData?.method || '-'}
              </div>
              <div className="space-y-1 max-h-44 overflow-y-auto font-mono text-[11px]">
                {(lanData?.devices || []).map((d, i) => (
                  <div key={i} className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                    {d.ip} · {d.mac} · {d.iface} {d.state ? `(${d.state})` : ''}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Wifi className="h-4 w-4 text-slate-700" />
                {tx('VPN Állapot (Tailscale & WireGuard)')}
              </h3>
              <div className="p-2 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] space-y-1">
                <div>
                  Tailscale:{' '}
                  {vpnData?.tailscale
                    ? vpnData.tailscale.installed
                      ? vpnData.tailscale.running
                        ? tx(
                            'Fut ({0}, {1} peer)',
                            vpnData.tailscale.ip || 'IP n/a',
                            vpnData.tailscale.peers
                          )
                        : tx('Telepítve (nem fut)')
                      : tx('Nincs telepítve')
                    : tx('Betöltés...')}
                </div>
                {vpnData?.tailscale?.rawError && (
                  <div className="text-slate-600">{vpnData.tailscale.rawError}</div>
                )}
              </div>
              <div className="p-2 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] space-y-1">
                <div>
                  WireGuard:{' '}
                  {vpnData?.wireguard
                    ? vpnData.wireguard.installed
                      ? vpnData.wireguard.active
                        ? tx('Aktív')
                        : tx('Telepítve (inaktív)')
                      : tx('Nincs telepítve')
                    : tx('Betöltés...')}
                </div>
                {vpnData?.wireguard?.output && (
                  <div className="text-slate-600 truncate">{vpnData.wireguard.output}</div>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <HardDrive className="h-4 w-4 text-slate-700" />
                {tx('Lemezek (df / SMART) & Rsync Mentés')}
              </h3>
              <div className="space-y-1 max-h-28 overflow-y-auto font-mono text-[11px]">
                {(diskData?.blockDevices || []).map((b, i) => (
                  <div
                    key={i}
                    className="flex justify-between gap-2 p-1 bg-slate-50 border border-slate-200 rounded"
                  >
                    <span className="truncate">
                      /dev/{b.name} {b.mountpoint ? `(${b.mountpoint})` : ''}
                    </span>
                    <span className="shrink-0">
                      {b.size} {b.smartHealth ? `· ${b.smartHealth}` : ''}
                    </span>
                  </div>
                ))}
                {diskData?.dfOutput && (
                  <pre className="p-1.5 bg-slate-50 border border-slate-200 rounded text-[10px] overflow-x-auto">
                    {diskData.dfOutput}
                  </pre>
                )}
              </div>
              <div className="flex gap-1.5 pt-2">
                <input
                  type="text"
                  value={rsyncTarget}
                  onChange={(e) => setRsyncTarget(e.target.value)}
                  placeholder="/mnt/nas/novaswarm-backup"
                  className="flex-1 px-2 py-1 text-xs font-mono border border-slate-300 rounded"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/infra/rsync', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ targetDir: rsyncTarget }),
                    });
                    const d = (await r.json()) as { output?: string; error?: string };
                    setInfraMsg(d.output || d.error || tx('Rsync lefutott.'));
                  }}
                  className="px-2.5 py-1 bg-slate-900 text-white rounded font-medium"
                >
                  Rsync
                </button>
              </div>
            </div>
          </div>

          {/* SSH Fleet (Ú15, M55 Bulk) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Terminal className="h-4 w-4 text-slate-700" />
                {tx('SSH Flotta Profilok & Párhuzamos Távoli Parancsfuttatás')}
              </h3>
              {sshProfiles.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/infra/ssh/bulk', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ profileIds: [], command: sshCmd }),
                    });
                    const d = (await r.json()) as {
                      results?: Array<{
                        name: string;
                        host: string;
                        ok: boolean;
                        durationMs: number;
                        output: string;
                      }>;
                      error?: string;
                    };
                    if (d.results) {
                      setSshOut(
                        d.results
                          .map(
                            (res) =>
                              `=== ${res.name} (${res.host}) [${res.ok ? 'OK' : 'ERR'} ${res.durationMs}ms] ===\n${res.output}`
                          )
                          .join('\n\n')
                      );
                    } else {
                      setSshOut(d.error || tx('Hiba.'));
                    }
                    await onRefreshState();
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
                >
                  {tx('Futtatás az Összesen ({0})', sshProfiles.length)}
                </button>
              )}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!sshName.trim() || !sshHost.trim()) return;
                await fetch('/api/infra/ssh', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: sshName,
                    host: sshHost,
                    port: sshPort,
                    username: sshUser,
                  }),
                });
                setSshName('');
                setSshHost('');
                await onRefreshState();
              }}
              className="grid grid-cols-1 sm:grid-cols-5 gap-2"
            >
              <input
                type="text"
                value={sshName}
                onChange={(e) => setSshName(e.target.value)}
                placeholder={tx('Profil neve (pl. NAS)')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <input
                type="text"
                value={sshHost}
                onChange={(e) => setSshHost(e.target.value)}
                placeholder="192.168.1.50"
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <input
                type="text"
                value={sshUser}
                onChange={(e) => setSshUser(e.target.value)}
                placeholder={tx('Felhasználó')}
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <input
                type="number"
                value={sshPort}
                onChange={(e) => setSshPort(Number(e.target.value))}
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
              >
                {tx('+ SSH Profil')}
              </button>
            </form>
            <div className="flex gap-2 items-center">
              <span className="text-xs text-slate-500">{tx('Távoli parancs:')}</span>
              <input
                type="text"
                value={sshCmd}
                onChange={(e) => setSshCmd(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {sshProfiles.map((p) => (
                <div
                  key={p.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded flex items-center justify-between text-xs"
                >
                  <div className="font-mono">
                    <span className="font-semibold text-slate-900">{p.name}</span> · {p.username}@
                    {p.host}:{p.port}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch(`/api/infra/ssh/${p.id}/exec`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ command: sshCmd }),
                        });
                        const d = (await r.json()) as { output?: string; error?: string };
                        setSshOut(d.output || d.error || tx('Kész.'));
                        await onRefreshState();
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-900 text-white rounded"
                    >
                      <Play className="h-3 w-3" /> {tx('Fut')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/infra/ssh/${p.id}`, { method: 'DELETE' });
                        await onRefreshState();
                      }}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {sshOut && (
              <pre className="p-2.5 bg-slate-900 text-slate-100 rounded text-[11px] font-mono max-h-40 overflow-auto whitespace-pre-wrap">
                {sshOut}
              </pre>
            )}
          </div>

          {/* SuperAdmin Linux Suite: Firewall (Ú37), Hardware/GPIO (Ú38), Network Diag (Ú39), Cron/Timers (Ú40) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-slate-700" />
                {tx('Tűzfal (UFW/nft) & Nyitott Portok (`ss`)')}
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const r = await fetch('/api/infra/firewall/rule', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ rule: fwRule }),
                  });
                  const d = (await r.json()) as { command?: string; error?: string };
                  setInfraMsg(
                    d.command ? tx('Jóváhagyási sorba téve: {0}', d.command) : d.error || tx('Hiba')
                  );
                  await onRefreshState();
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={fwRule}
                  onChange={(e) => setFwRule(e.target.value)}
                  placeholder="allow 3000/tcp"
                  className="flex-1 px-2.5 py-1.5 font-mono border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
                >
                  {tx('UFW Szabály Javaslata')}
                </button>
              </form>
              {fwData && (
                <div className="space-y-2">
                  <div className="font-mono text-slate-600">
                    {tx('Aktív tűzfal:')} {fwData.firewallTool}
                  </div>
                  <pre className="p-2 bg-slate-50 border border-slate-200 rounded text-[10px] font-mono max-h-32 overflow-auto">
                    {fwData.firewallOutput}
                  </pre>
                  <pre className="p-2 bg-slate-900 text-slate-100 rounded text-[10px] font-mono max-h-32 overflow-auto">
                    {fwData.portsOutput}
                  </pre>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Cpu className="h-4 w-4 text-slate-700" />
                {tx('Hardver Szenzorok, Raspberry Pi GPIO & I2C')}
              </h3>
              {hwSensors ? (
                <div className="space-y-2 font-mono text-[11px]">
                  <div className="flex flex-wrap gap-2">
                    {hwSensors.thermalZones.map((tz, i) => (
                      <span
                        key={i}
                        className="px-2 py-1 bg-slate-50 border border-slate-200 rounded tabular-nums"
                      >
                        {tz.name}: {tz.tempC}°C
                      </span>
                    ))}
                  </div>
                  {hwSensors.piVcgencmd.available && (
                    <div className="p-2 bg-slate-50 border border-slate-200 rounded">
                      Pi vcgencmd: {hwSensors.piVcgencmd.temp} · {hwSensors.piVcgencmd.throttled}
                    </div>
                  )}
                  <pre className="p-2 bg-slate-50 border border-slate-200 rounded text-[10px] max-h-28 overflow-auto">
                    GPIO: {hwSensors.gpio.output}
                    {'\n'}I2C: {hwSensors.i2c.buses}
                  </pre>
                </div>
              ) : (
                <p className="text-slate-500">{tx('Szenzoradatok betöltése...')}</p>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Network className="h-4 w-4 text-slate-700" />
                {tx('Hálózati Diagnosztika (DNS · Ping · Traceroute · Publikus IP)')}
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const r = await fetch('/api/infra/network', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ targetHost: netTarget }),
                  });
                  if (r.ok) setNetResult(await r.json());
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={netTarget}
                  onChange={(e) => setNetTarget(e.target.value)}
                  placeholder={tx('1.1.1.1 vagy github.com')}
                  className="flex-1 px-2.5 py-1.5 font-mono border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
                >
                  {tx('Diagnosztika')}
                </button>
              </form>
              {netResult && (
                <pre className="p-2.5 bg-slate-900 text-slate-100 rounded text-[10px] font-mono max-h-44 overflow-auto whitespace-pre-wrap">
                  {`${tx('Cél:')} ${netResult.target} | ${tx('Publikus IP:')} ${netResult.publicIp || 'n/a'}\nDNS: ${netResult.dnsAddresses.join(', ')}\n\n${netResult.pingOutput}\n\n${netResult.tracerouteOutput}`}
                </pre>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-slate-700" />
                {tx('Gazdagép Linux Crontab & Systemd Timerek')}
              </h3>
              {linuxCron ? (
                <div className="space-y-2">
                  <pre className="p-2 bg-slate-50 border border-slate-200 rounded text-[10px] font-mono max-h-24 overflow-auto">
                    {linuxCron.userCrontab}
                  </pre>
                  <pre className="p-2 bg-slate-50 border border-slate-200 rounded text-[10px] font-mono max-h-28 overflow-auto">
                    {linuxCron.systemdTimers}
                  </pre>
                </div>
              ) : (
                <p className="text-slate-500">{tx('Betöltés...')}</p>
              )}
            </div>
          </div>

          {/* File Vault (Ú41), Reverse Proxy (Ú42), Docker Compose (Ú57) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <KeyRound className="h-4 w-4 text-slate-700" />
                {tx('AES-256-GCM Fájl Széf (`.nsenc`)')}
              </h3>
              <input
                type="text"
                value={vaultPath}
                onChange={(e) => setVaultPath(e.target.value)}
                placeholder={tx('Relatív fájlútvonal (pl. README.md)')}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded"
              />
              <input
                type="password"
                value={vaultPass}
                onChange={(e) => setVaultPass(e.target.value)}
                placeholder={tx('Titkosítási jelszó (min. 4 kar.)')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/infra/vault/encrypt', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ relPath: vaultPath, passphrase: vaultPass }),
                    });
                    const d = (await r.json()) as {
                      outputPath?: string;
                      bytes?: number;
                      error?: string;
                    };
                    setVaultResult(
                      d.outputPath
                        ? tx('Titkosítva: {0} ({1} B)', d.outputPath, d.bytes ?? 0)
                        : d.error || tx('Hiba')
                    );
                  }}
                  className="flex-1 px-2.5 py-1.5 bg-slate-900 text-white rounded font-medium"
                >
                  {tx('Titkosítás')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/infra/vault/decrypt', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ relEncPath: vaultPath, passphrase: vaultPass }),
                    });
                    const d = (await r.json()) as {
                      outputPath?: string;
                      bytes?: number;
                      error?: string;
                    };
                    setVaultResult(
                      d.outputPath
                        ? tx('Visszafejtve: {0} ({1} B)', d.outputPath, d.bytes ?? 0)
                        : d.error || tx('Hiba')
                    );
                  }}
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded font-medium hover:bg-slate-50"
                >
                  {tx('Visszafejtés')}
                </button>
              </div>
              {vaultResult && (
                <div className="font-mono text-[11px] text-slate-700">{vaultResult}</div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Server className="h-4 w-4 text-slate-700" />
                {tx('Reverse Proxy (Nginx / Caddy)')}
              </h3>
              {proxyData && (
                <div className="font-mono text-[11px] text-slate-600">
                  Nginx: {proxyData.nginxAvailable ? tx('OK') : tx('nincs')} · Caddy:{' '}
                  {proxyData.caddyAvailable ? tx('OK') : tx('nincs')} · {tx('Oldalak:')}{' '}
                  {proxyData.sites.length}
                </div>
              )}
              <div className="grid grid-cols-3 gap-1.5">
                <select
                  value={proxyKind}
                  onChange={(e) => setProxyKind(e.target.value as 'caddy' | 'nginx')}
                  className="px-2 py-1.5 border border-slate-300 rounded bg-white"
                >
                  <option value="caddy">Caddy</option>
                  <option value="nginx">Nginx</option>
                </select>
                <input
                  type="text"
                  value={proxyDomain}
                  onChange={(e) => setProxyDomain(e.target.value)}
                  className="px-2 py-1.5 font-mono border border-slate-300 rounded"
                />
                <input
                  type="number"
                  value={proxyPort}
                  onChange={(e) => setProxyPort(Number(e.target.value))}
                  className="px-2 py-1.5 font-mono border border-slate-300 rounded"
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/infra/proxy/template', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      kind: proxyKind,
                      domain: proxyDomain,
                      upstreamPort: proxyPort,
                    }),
                  });
                  const d = (await r.json()) as { template?: string };
                  setProxyTplOut(d.template || '');
                }}
                className="w-full px-3 py-1.5 bg-slate-900 text-white rounded font-medium"
              >
                {tx('Konfig Sablon Generálása')}
              </button>
              {proxyTplOut && (
                <pre className="p-2 bg-slate-900 text-slate-100 rounded text-[10px] font-mono max-h-32 overflow-auto">
                  {proxyTplOut}
                </pre>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <FileCode2 className="h-4 w-4 text-slate-700" />
                <span>{tx('Docker Compose Sablon Generátor')}</span>
                <InfoHint
                  label={tx('Docker Compose generátor')}
                  text={tx(
                    'Kész konfigurációs fájlokat állít elő népszerű otthoni szerver programok (pl. kereső, MQTT, adatbázis) gyors indításához.'
                  )}
                />
              </h3>
              <div className="flex gap-2">
                <select
                  value={composeStack}
                  onChange={(e) => setComposeStack(e.target.value as typeof composeStack)}
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                >
                  <option value="searxng">{tx('SearXNG (Privát Kereső)')}</option>
                  <option value="mosquitto">{tx('Mosquitto (MQTT Broker)')}</option>
                  <option value="ntfy">{tx('ntfy (Push Értesítő)')}</option>
                  <option value="uptime_kuma">Uptime Kuma</option>
                  <option value="postgres">PostgreSQL 16</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/infra/docker/compose', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ stack: composeStack }),
                    });
                    const d = (await r.json()) as { yaml?: string };
                    setComposeYaml(d.yaml || '');
                  }}
                  className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium whitespace-nowrap shrink-0"
                >
                  {tx('YAML Készítése')}
                </button>
              </div>
              {composeYaml && (
                <pre className="p-2 bg-slate-900 text-slate-100 rounded text-[10px] font-mono max-h-36 overflow-auto">
                  {composeYaml}
                </pre>
              )}
            </div>
          </div>

          <Suspense
            fallback={
              <div className="p-4 text-xs text-slate-500">
                {tx('Cluster & Hálózati modul betöltése...')}
              </div>
            }
          >
            <InfraClusterLabPanel clusterNodes={clusterNodes} onRefreshState={onRefreshState} />
          </Suspense>
        </div>
      )}

      {subTab === 'diagnostics' && (
        <div className="space-y-6">
          {/* M54 Security Hardening, B3 Swarm Auto-Doctor, Ú53 Password HIBP */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <Shield className="h-4 w-4 text-slate-700" />
                  {tx('Biztonsági Keményítési Pontszám')}
                </h3>
                {hardeningData && (
                  <span className="font-mono font-bold tabular-nums text-slate-900">
                    {hardeningData.score}% ({hardeningData.grade})
                  </span>
                )}
              </div>
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {(hardeningData?.checks || []).map((c) => (
                  <div key={c.id} className="p-2 bg-slate-50 border border-slate-200 rounded">
                    <div className="flex justify-between gap-2 font-medium">
                      <span className={c.ok ? 'text-emerald-800' : 'text-amber-800'}>
                        [{c.ok ? tx('OK') : tx('HIÁNY')}] {c.label}
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {c.ok ? c.points : 0}/{c.points}p
                      </span>
                    </div>
                    {!c.ok && <div className="text-[11px] text-slate-500 mt-0.5">{c.hint}</div>}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <HeartPulse className="h-4 w-4 text-slate-700" />
                  <span>{tx('Rendszer Gyorsjavító & Öngyógyítás')}</span>
                  <InfoHint
                    label={tx('Rendszer gyorsjavító')}
                    text={tx(
                      'Egy kattintással ellenőrzi az adatbázist, a kulcsok állapotát és elhárítja a kisebb elakadásokat.'
                    )}
                  />
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/system/doctor', { method: 'POST' });
                    if (r.ok) {
                      setDoctorData(await r.json());
                      await onRefreshState();
                    }
                  }}
                  className="px-3 py-1 bg-slate-900 text-white rounded font-medium whitespace-nowrap shrink-0"
                >
                  {tx('Doktor Futtatása')}
                </button>
              </div>
              {doctorData ? (
                <div className="space-y-2">
                  <div className="font-mono text-slate-600">{doctorData.uptimeSummary}</div>
                  {doctorData.healedActions.map((a, i) => (
                    <div
                      key={i}
                      className="p-2 bg-emerald-50 border border-emerald-200 rounded text-emerald-900"
                    >
                      {a}
                    </div>
                  ))}
                  {doctorData.warnings.map((w, i) => (
                    <div
                      key={i}
                      className="p-2 bg-amber-50 border border-amber-200 rounded text-amber-900"
                    >
                      {w}
                    </div>
                  ))}
                  {doctorData.healedActions.length === 0 && doctorData.warnings.length === 0 && (
                    <div className="p-2 bg-slate-50 border border-slate-200 rounded text-slate-700">
                      {tx('Minden alrendszer egészséges.')}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-slate-500">
                  {tx(
                    'Indítsd el a Raj Auto-Doktort az API kulcs cooldown-ok, memória salience és uptime célok azonnali javításához.'
                  )}
                </p>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Lock className="h-4 w-4 text-slate-700" />
                {tx('Jelszó Entrópia & HIBP k-Anonymity Ellenőrző')}
              </h3>
              <p className="text-[11px] text-slate-500">
                {tx(
                  'Csak a SHA-1 hash első 5 karaktere hagyja el a gépet; nyílt szövegű jelszó soha nem kerül továbbításra.'
                )}
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!pwInput) return;
                  const r = await fetch('/api/security/password-check', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ password: pwInput }),
                  });
                  if (r.ok) setPwResult(await r.json());
                }}
                className="flex gap-2"
              >
                <input
                  type="password"
                  value={pwInput}
                  onChange={(e) => setPwInput(e.target.value)}
                  placeholder={tx('Tesztelendő jelszó...')}
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium whitespace-nowrap shrink-0"
                >
                  {tx('Ellenőrzés')}
                </button>
              </form>
              {pwResult && (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded space-y-1 font-mono text-[11px] tabular-nums">
                  <div>
                    {tx('Hossz:')} {pwResult.length} {tx('kar.')} · {tx('Entrópia:')}{' '}
                    {pwResult.entropyBits} bit ({pwResult.strengthLabel})
                  </div>
                  <div
                    className={
                      pwResult.breached
                        ? 'text-red-700 font-semibold'
                        : 'text-emerald-800 font-semibold'
                    }
                  >
                    {pwResult.hibpChecked
                      ? pwResult.breached
                        ? tx('VESZÉLY: {0} adatszivárgásban szerepelt!', pwResult.breachCount)
                        : tx('Nem szerepel az ismert adatszivárgásokban (HIBP OK).')
                      : tx('HIBP offline ({0})', pwResult.hibpError || tx('nincs hálózat'))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* M25 Diagnostics */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Stethoscope className="h-4 w-4 text-slate-700" />
                  {tx('Gazdagép Öndiagnosztika')}
                </h3>
                <button
                  type="button"
                  onClick={() => void loadDiagAndEnv()}
                  className="px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
                >
                  {tx('Újraellenőrzés')}
                </button>
              </div>
              {diagData ? (
                <div className="space-y-1.5 text-xs">
                  <div className="font-mono text-slate-500">
                    {tx('Ellenőrizve:')}{' '}
                    {new Date(diagData.checkedAt).toLocaleTimeString(intlLocale)}
                  </div>
                  {(diagData.checks || []).map((chk, idx) => (
                    <div
                      key={idx}
                      className="p-2 bg-slate-50 border border-slate-200 rounded flex justify-between gap-2 font-mono"
                    >
                      <span
                        className={
                          chk.ok ? 'text-emerald-800 font-semibold' : 'text-amber-800 font-semibold'
                        }
                      >
                        [{chk.ok ? tx('OK') : 'WARN'}] {chk.name}
                      </span>
                      <span className="text-slate-600 truncate">{chk.detail}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">{tx('Ellenőrzés futtatása...')}</p>
              )}
            </div>

            {/* M26 Safe .env Config Editor */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">
                  {tx('Biztonságos .env Konfig (Titkok maszkázva)')}
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/system/env', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ vars: envVars }),
                    });
                    if (r.ok) setEnvMsg(tx('.env változók mentve.'));
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium bg-slate-900 text-white rounded"
                >
                  <Save className="h-3.5 w-3.5" />
                  {tx('.env Mentése')}
                </button>
              </div>
              {envMsg && <div className="text-xs font-mono text-emerald-700">{envMsg}</div>}
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {Object.entries(envVars).map(([k, v]) => (
                  <div key={k} className="grid grid-cols-5 gap-2 items-center text-xs">
                    <span className="col-span-2 font-mono font-semibold text-slate-700 truncate">
                      {k}
                    </span>
                    <input
                      type="text"
                      value={v}
                      onChange={(e) => setEnvVars((prev) => ({ ...prev, [k]: e.target.value }))}
                      className="col-span-3 px-2 py-1 font-mono border border-slate-300 rounded"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Cron, Telegram, Self Docs & Audit Export */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-slate-600" />
                {tx('Cron Időzített Ágens Feladatok')}
              </h3>
              <form onSubmit={handleAddCron} className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={cronName}
                    onChange={(e) => setCronName(e.target.value)}
                    placeholder={tx('Feladat neve')}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={cronExpr}
                    onChange={(e) => setCronExpr(e.target.value)}
                    placeholder="0 8 * * *"
                    className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                  />
                </div>
                <input
                  type="text"
                  value={cronPrompt}
                  onChange={(e) => setCronPrompt(e.target.value)}
                  placeholder={tx('Ágens prompt...')}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
                >
                  {tx('Cron Feladat Mentése')}
                </button>
              </form>
              <div className="space-y-1.5">
                {cronTasks.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between text-xs p-2 bg-slate-50 border border-slate-200 rounded"
                  >
                    <div>
                      <span className="font-semibold">{c.name}</span> ·{' '}
                      <span className="font-mono">{c.cronExpression}</span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/cron/${c.id}`, { method: 'DELETE' });
                        await onRefreshState();
                      }}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  {tx('Telegram Parancs Paritás')}
                </div>
                <form onSubmit={handleTelegramCmd} className="flex gap-2">
                  <input
                    type="text"
                    value={tgCmd}
                    onChange={(e) => setTgCmd(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
                  >
                    {tx('Futtatás')}
                  </button>
                </form>
                {tgReply && (
                  <pre className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] font-mono whitespace-pre-wrap">
                    {tgReply}
                  </pre>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <h3 className="text-base font-semibold text-slate-900">
                  {tx('Beépített Önismereti Dokumentáció')}
                </h3>
                <pre className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed font-sans max-h-40 overflow-y-auto">
                  {docs}
                </pre>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-slate-900">
                    {tx('Audit Napló ({0})', auditLogs.length)}
                  </h3>
                  <div className="flex gap-2">
                    <a
                      href="/api/audit/export?format=csv"
                      download="novaswarm-audit.csv"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
                    >
                      <Download className="h-3 w-3" />
                      {tx('CSV Export')}
                    </a>
                    <a
                      href="/api/audit/export?format=json"
                      download="novaswarm-audit.json"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
                    >
                      <Download className="h-3 w-3" />
                      {tx('JSON Export')}
                    </a>
                  </div>
                </div>
                <div className="max-h-[240px] overflow-y-auto space-y-1.5">
                  {auditLogs
                    .slice(-30)
                    .reverse()
                    .map((log) => (
                      <div
                        key={log.id}
                        className="text-xs p-2 bg-slate-50 border border-slate-200 rounded flex justify-between gap-3"
                      >
                        <div>
                          <span className="font-mono font-semibold text-slate-700">
                            [{log.type}]
                          </span>{' '}
                          <span className="font-medium text-slate-900">{log.sourceAgentName}:</span>{' '}
                          <span className="text-slate-700">{log.message}</span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                          {new Date(log.timestamp).toLocaleTimeString(intlLocale)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {subTab === 'pi_hw_b4' && (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">{tx('Hardver & Fájlok betöltése...')}</div>
          }
        >
          <HardwareNetLabPanel state={state} onRefreshState={onRefreshState} />
        </Suspense>
      )}
      {subTab === 'b5_migrate' && (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">
              {tx('Költöztető & Optimalizáló betöltése...')}
            </div>
          }
        >
          <MigrationAutopilotLabPanel state={state} onRefreshState={onRefreshState} />
        </Suspense>
      )}
      {subTab === 'b6_apex' && (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">{tx('Labor & Hálózat betöltése...')}</div>
          }
        >
          <AutonomyRulesLabPanel state={state} onRefreshState={onRefreshState} />
        </Suspense>
      )}
      {subTab === 'b7_universe' && (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">
              {tx('Eszköztár & Készségek betöltése...')}
            </div>
          }
        >
          <KnowledgeOpsLabPanel state={state} onRefreshState={onRefreshState} />
        </Suspense>
      )}
      {subTab === 'b8_omni' && (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">{tx('Képesség Stúdió betöltése...')}</div>
          }
        >
          <EcosystemBlueprintsLabPanel
            state={state}
            requestedInnerTab={requestedInnerTab}
            onRefreshState={onRefreshState}
          />
        </Suspense>
      )}
      {subTab === 'pi_ops' && (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">
              {tx('Pi Rendszerüzemeltetési modul betöltése...')}
            </div>
          }
        >
          <PiOpsPanel onRefreshState={onRefreshState} />
        </Suspense>
      )}
      {subTab === 'platform' && (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">{tx('Betöltés folyamatban...')}</div>
          }
        >
          <PlatformFoundationsPanel
            state={state}
            requestedInnerTab={requestedInnerTab}
            onNavigate={onNavigate}
            onRefreshState={onRefreshState}
          />
        </Suspense>
      )}
      {subTab === 'autonomy_center' && (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">{tx('Autonómia központ betöltése...')}</div>
          }
        >
          <AutonomyCenterView
            requestedSubTab={requestedSubTab}
            uiComplexityMode={uiComplexityMode}
            onNavigate={onNavigate}
            onOpenAdvancedSettings={onOpenAdvancedSettings}
            onRefreshState={onRefreshState}
          />
        </Suspense>
      )}
      {subTab === 'qa_studio' && (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">
              {tx('Tesztelés és minőségstúdió betöltése...')}
            </div>
          }
        >
          <TestingQualityPanel onRefreshState={onRefreshState} />
        </Suspense>
      )}
      {subTab === 'remote_access' && (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">
              Távoli elérés és telefonok betöltése...
            </div>
          }
        >
          <RemoteAccessPanel />
        </Suspense>
      )}
    </div>
  );
};
