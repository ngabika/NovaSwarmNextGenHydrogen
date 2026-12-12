import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArchiveRestore,
  CheckCircle2,
  Download,
  EyeOff,
  GlobeLock,
  KeyRound,
  PackageSearch,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Swords,
} from 'lucide-react';
import type {
  AgentActionRiskItem,
  AttackSimulationRun,
  AuditExportVerifyResult,
  AuditLogType,
  BackupRestoreTestResult,
  DetailedSecurityScoreReport,
  KnownLoginDevice,
  LoginHistoryEntry,
  PackageVulnerabilityReport,
  SecretRotationItem,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface SecurityOverviewResponse {
  loginInfo: {
    history: LoginHistoryEntry[];
    devices: KnownLoginDevice[];
    newDeviceAlertsCount: number;
  };
  secretRotation: SecretRotationItem[];
  latestAttackSim: AttackSimulationRun | null;
  attackSimHistory: AttackSimulationRun[];
  securityScore: DetailedSecurityScoreReport;
  actionRisks: AgentActionRiskItem[];
  outboundAllowlist: {
    enabled: boolean;
    domains: string[];
  };
  maskedAuditTail: {
    entries: Array<{
      id: string;
      timestamp: string;
      type: AuditLogType;
      sourceAgentName: string;
      message: string;
    }>;
    totalMaskedCount: number;
  };
  packageVulnerabilities: PackageVulnerabilityReport;
  lastBackupRestoreTest: BackupRestoreTestResult | null;
}

interface Props {
  onNavigate?: (viewId: string, subTab?: string) => void;
  onRefreshState: () => Promise<void>;
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const SecurityDefensePanel: React.FC<Props> = ({ onNavigate, onRefreshState }) => {
  const { tx, intlLocale } = useLocale();
  const [section, setSection] = useState<'score_risk' | 'auth_attacks' | 'audit_packages'>(
    'score_risk'
  );
  const [data, setData] = useState<SecurityOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Risk filter (F085)
  const [minRisk, setMinRisk] = useState<'all' | 'high'>('all');

  // Allowlist editor (F087)
  const [allowlistEnabled, setAllowlistEnabled] = useState(false);
  const [allowlistText, setAllowlistText] = useState('');

  // Masker preview (F086)
  const [maskInput, setMaskInput] = useState('');
  const [maskOutput, setMaskOutput] = useState<{ masked: string; foundCount: number } | null>(null);

  // Audit search & verify (F088)
  const [auditQuery, setAuditQuery] = useState('');
  const [auditType, setAuditType] = useState('');
  const [auditExportResult, setAuditExportResult] = useState<AuditExportVerifyResult | null>(null);

  // Backup restore test password (F090)
  const [backupPassword, setBackupPassword] = useState('');

  const loadOverview = useCallback(
    async (riskFilter: 'all' | 'high' = minRisk) => {
      try {
        const res = await fetch(`/api/batch02/security/overview?minRisk=${riskFilter}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const raw = (await res.json()) as Omit<
            SecurityOverviewResponse,
            'secretRotation' | 'actionRisks'
          > & {
            secretRotation?: SecretRotationItem[] | { items?: SecretRotationItem[] };
            actionRisks?: AgentActionRiskItem[] | { items?: AgentActionRiskItem[] };
          };
          const normalized: SecurityOverviewResponse = {
            ...raw,
            secretRotation: Array.isArray(raw.secretRotation)
              ? raw.secretRotation
              : Array.isArray(raw.secretRotation?.items)
                ? raw.secretRotation.items
                : [],
            actionRisks: Array.isArray(raw.actionRisks)
              ? raw.actionRisks
              : Array.isArray(raw.actionRisks?.items)
                ? raw.actionRisks.items
                : [],
          };
          setData(normalized);
          setAllowlistEnabled(Boolean(normalized.outboundAllowlist?.enabled));
          setAllowlistText((normalized.outboundAllowlist?.domains || []).join('\n'));
        }
      } finally {
        setLoading(false);
      }
    },
    [minRisk]
  );

  useEffect(() => {
    void loadOverview(minRisk);
  }, [loadOverview, minRisk]);

  const handleRunAttackSim = async () => {
    setBusy('attack_sim');
    setStatusMsg(null);
    try {
      const res = await fetch('/api/batch02/security/attack-sim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trigger: 'manual' }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        run?: AttackSimulationRun;
        error?: string;
      };
      if (!res.ok || !json.run) {
        setStatusMsg({ ok: false, text: json.error || tx('Támadásszimuláció sikertelen.') });
      } else {
        setStatusMsg({
          ok: json.run.passedAll,
          text: tx(
            'Támadásszimuláció kész: {0}/{1} támadás blokkolva.',
            json.run.blockedCount,
            json.run.totalProbes
          ),
        });
        await Promise.all([loadOverview(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleToggleDeviceTrust = async (fingerprint: string, nextTrusted: boolean) => {
    setBusy(`dev-${fingerprint}`);
    try {
      const res = await fetch('/api/batch02/security/device-trust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fingerprint, trusted: nextTrusted }),
      });
      if (res.ok) {
        await Promise.all([loadOverview(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleSaveAllowlist = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('allowlist');
    setStatusMsg(null);
    try {
      const res = await fetch('/api/batch02/security/outbound-allowlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: allowlistEnabled, domainsText: allowlistText }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setStatusMsg({ ok: false, text: json.error || tx('Mentési hiba') });
      } else {
        setStatusMsg({ ok: true, text: tx('Kimenő hálózati engedélylista mentve.') });
        await Promise.all([loadOverview(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleMaskPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maskInput.trim()) return;
    setBusy('mask');
    try {
      const res = await fetch('/api/batch02/security/mask-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: maskInput }),
      });
      if (res.ok) {
        setMaskOutput((await res.json()) as { masked: string; foundCount: number });
      }
    } finally {
      setBusy(null);
    }
  };

  const handleAuditVerifyExport = async (format: 'json' | 'csv', download = false) => {
    setBusy(`audit-${format}`);
    try {
      const qs = new URLSearchParams({ format, limit: '250' });
      if (auditQuery.trim()) qs.set('q', auditQuery.trim());
      if (auditType) qs.set('type', auditType);
      const res = await fetch(`/api/batch02/security/audit/export?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const result = (await res.json()) as AuditExportVerifyResult;
        setAuditExportResult(result);
        if (download) {
          downloadTextFile(
            `novaswarm-audit.${format}`,
            result.content,
            format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8'
          );
        }
      }
    } finally {
      setBusy(null);
    }
  };

  const handleRunBackupTest = async () => {
    setBusy('backup_test');
    setStatusMsg(null);
    try {
      const res = await fetch('/api/batch02/security/backup-restore-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: backupPassword.trim() || undefined }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        result?: BackupRestoreTestResult;
        error?: string;
      };
      if (json.result) {
        setStatusMsg({
          ok: json.result.ok,
          text: json.result.ok
            ? tx(
                'Ideiglenes visszaállítási próba sikeres ({0} bájt, {1} ms).',
                json.result.archiveBytes,
                json.result.durationMs
              )
            : json.result.error || tx('Visszaállítási próba sikertelen.'),
        });
        await Promise.all([loadOverview(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  if (loading || !data) {
    return (
      <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
        {tx('Védelmi központ betöltése...')}
      </div>
    );
  }

  const dueSecretsCount = data.secretRotation.filter((s) => s.dueForRotation).length;
  const highRiskActionsCount = data.actionRisks.filter(
    (a) => a.riskLevel === 'high' || a.riskLevel === 'critical'
  ).length;

  return (
    <div className="space-y-6">
      {/* Header & Top Metrics */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-slate-700 dark:text-slate-300" />
              {tx('Védelmi Biztonsági Központ')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tx(
                'Biztonsági pontszám · Támadásszimuláció · Belépési előzmények · Audit export és csomagvizsgálat'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {tx('Frissítés')}
            </button>
            <button
              type="button"
              onClick={() => void handleRunAttackSim()}
              disabled={busy === 'attack_sim'}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Swords className="h-3.5 w-3.5" />
              {busy === 'attack_sim' ? tx('Futtatás...') : tx('Támadásszimuláció Indítása')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {tx('Biztonsági Pontszám')}
            </div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {data.securityScore.score}/{data.securityScore.maxScore} ({data.securityScore.grade})
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {tx('Kockázat:')} {data.securityScore.overallRisk}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{tx('Támadásvédelem')}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {data.latestAttackSim
                ? `${data.latestAttackSim.blockedCount}/${data.latestAttackSim.totalProbes}`
                : tx('Még nincs futás')}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {data.latestAttackSim
                ? new Date(data.latestAttackSim.ranAt).toLocaleString(intlLocale)
                : tx('Kézi vagy ütemezett próba')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {tx('Lejáró Kulcsok & Kockázatok')}
            </div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {dueSecretsCount} / {highRiskActionsCount}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {tx('Rotáció esedékes / Magas kockázatú művelet')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {tx('Csomag CVE & Mentés Próba')}
            </div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {data.packageVulnerabilities.vulnerableCount} CVE
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {data.lastBackupRestoreTest
                ? data.lastBackupRestoreTest.ok
                  ? tx('Mentés-teszt OK')
                  : tx('Mentés-teszt HIBA')
                : tx('Még nincs visszaállítási teszt')}
            </div>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`text-xs px-3 py-2 rounded-lg border ${
              statusMsg.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
            }`}
          >
            {statusMsg.text}
          </div>
        )}
      </div>

      {/* Section Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg w-fit">
        {(
          [
            { id: 'score_risk', label: tx('Pontszám, Kockázatok & Allowlist') },
            { id: 'auth_attacks', label: tx('Belépések, Kulcsok & Szimuláció') },
            { id: 'audit_packages', label: tx('Audit, Maszkolás, CVE & Mentés') },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              section === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Section 1: Score, Action Risk, Allowlist */}
      {section === 'score_risk' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx('Részletes Biztonsági Értékelés (F084)')}
            </h4>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.securityScore.items.map((item) => (
                <div
                  key={item.id}
                  className="py-2.5 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {item.label}
                      <span className="ml-2 font-mono tabular-nums text-slate-500">
                        ({item.weight}p · {item.riskLevel})
                      </span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">{item.detail}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-medium ${
                        item.enabled
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {item.enabled ? tx('Rendben') : tx('Hiányzik')}
                    </span>
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate(item.actionRoute)}
                        className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {tx('Megnyitás')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            {/* F085: Agent Action Risk Classifier */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-slate-600" />
                  {tx('Ágens Művelet-Kockázat Besorolás (F085)')}
                </h4>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setMinRisk('all')}
                    className={`px-2.5 py-1 text-xs rounded whitespace-nowrap ${
                      minRisk === 'all'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tx('Összes')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMinRisk('high')}
                    className={`px-2.5 py-1 text-xs rounded whitespace-nowrap ${
                      minRisk === 'high'
                        ? 'bg-white dark:bg-slate-900 text-red-700 dark:text-red-400 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tx('Csak magas / kritikus')}
                  </button>
                </div>
              </div>
              {data.actionRisks.length === 0 ? (
                <div className="text-xs text-slate-500 py-4 text-center">
                  {tx('Nincs a szűrőnek megfelelő kockázatos művelet.')}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                  {data.actionRisks.map((act) => (
                    <div
                      key={act.id}
                      className="py-2 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {act.title}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          {act.actor} · {act.reasons.join(' · ')}
                        </div>
                      </div>
                      <span
                        className={`font-mono uppercase text-[11px] shrink-0 ${
                          act.riskLevel === 'critical' || act.riskLevel === 'high'
                            ? 'text-red-700 dark:text-red-400 font-semibold'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {act.riskLevel}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* F087: Outbound Tool Allowlist */}
            <form
              onSubmit={handleSaveAllowlist}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <GlobeLock className="h-4 w-4 text-slate-600" />
                  {tx('Kimenő Eszközforgalmi Engedélylista (F087)')}
                </h4>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowlistEnabled}
                    onChange={(e) => setAllowlistEnabled(e.target.checked)}
                  />
                  <span>{tx('Engedélyezőlista aktív')}</span>
                </label>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tx(
                  'Ha bekapcsolod, az ágens webes/HTTP eszközei csak a felsorolt domaineket érhetik el.'
                )}
              </p>
              <textarea
                rows={3}
                value={allowlistText}
                onChange={(e) => setAllowlistText(e.target.value)}
                placeholder="api.github.com&#10;*.wikipedia.org"
                aria-label={tx('Engedélyezett kimenő domainek')}
                className="w-full p-2.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
              />
              <button
                type="submit"
                disabled={busy === 'allowlist'}
                className="px-4 py-2 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg whitespace-nowrap"
              >
                {tx('Engedélylista Mentése')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Section 2: Login History, Secret Rotation & Attack Simulation */}
      {section === 'auth_attacks' && (
        <div className="space-y-6">
          {/* F083: Attack Simulation Results */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Swords className="h-4 w-4 text-slate-600" />
                {tx('Automatizált Támadásszimulációs Tesztsor (F083)')}
              </h4>
              {data.latestAttackSim && (
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {data.latestAttackSim.blockedCount}/{data.latestAttackSim.totalProbes} ·{' '}
                  {new Date(data.latestAttackSim.ranAt).toLocaleString(intlLocale)}
                </span>
              )}
            </div>
            {data.latestAttackSim ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.latestAttackSim.probes.map((probe) => (
                  <div
                    key={probe.id}
                    className="py-2 flex items-start justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {probe.name}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">{probe.detail}</div>
                    </div>
                    <span
                      className={`font-medium shrink-0 ${
                        probe.blocked
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {probe.blocked ? tx('Blokkolva') : tx('Átjutott')}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-500 py-3">
                {tx('Indítsd el a támadásszimulációt a fenti gombbal a védelem ellenőrzéséhez.')}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* F081: Login History & Devices */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-slate-600" />
                {tx('Belépési Előzmények & Eszközök (F081)')}
              </h4>
              {data.loginInfo.devices.length > 0 && (
                <div className="space-y-1.5 pb-2 border-b border-slate-100 dark:border-slate-800">
                  {data.loginInfo.devices.map((dev) => (
                    <div
                      key={dev.fingerprint}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="truncate">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {dev.label}
                        </span>
                        <span className="ml-2 font-mono text-slate-500">
                          {dev.loginCount}x ·{' '}
                          {new Date(dev.lastSeenAt).toLocaleDateString(intlLocale)}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={busy === `dev-${dev.fingerprint}`}
                        onClick={() => void handleToggleDeviceTrust(dev.fingerprint, !dev.trusted)}
                        className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        {dev.trusted
                          ? tx('Megbízható (Visszavonás)')
                          : tx('Nem megbízható (Engedélyezés)')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {data.loginInfo.history.length === 0 ? (
                <div className="text-xs text-slate-500">
                  {tx('Még nincs rögzített belépési esemény.')}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                  {data.loginInfo.history.slice(0, 15).map((h) => (
                    <div
                      key={h.id}
                      className="py-1.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="truncate">
                        <span className="font-mono text-slate-700 dark:text-slate-300">{h.ip}</span>
                        <span className="mx-1.5 text-slate-400">·</span>
                        <span className="text-slate-500">{h.userAgent}</span>
                        {h.isNewDevice && (
                          <span className="ml-2 text-amber-700 dark:text-amber-400 font-medium">
                            {tx('Új eszköz')}
                          </span>
                        )}
                      </div>
                      <span className="font-mono tabular-nums text-slate-500 shrink-0">
                        {h.ok ? tx('OK') : tx('Hiba')} ·{' '}
                        {new Date(h.timestamp).toLocaleTimeString(intlLocale)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* F082: Secret Rotation Reminder */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <KeyRound className="h-4 w-4 text-slate-600" />
                {tx('Kulcs- és Titok-Csere Emlékeztető (F082)')}
              </h4>
              {data.secretRotation.length === 0 ? (
                <div className="text-xs text-slate-500">
                  {tx('Jelenleg nincs nyilvántartott kulcs vagy token.')}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                  {data.secretRotation.map((item) => (
                    <div
                      key={item.id}
                      className="py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {item.label}
                        </div>
                        <div className="text-slate-500 font-mono tabular-nums">
                          {item.category} · {item.ageDays}/{item.maxAgeDays} {tx('nap')}
                        </div>
                      </div>
                      <span
                        className={`font-medium shrink-0 ${
                          item.dueForRotation
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {item.dueForRotation ? tx('Csere javasolt') : tx('Érvényes')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Section 3: Audit Export & Verify, Secret Masker, Vulnerable Packages, Backup Restore Test */}
      {section === 'audit_packages' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* F088 + F086: Audit Search, Export & Chain Verification */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Audit Kereső, Exportáló & Hash-lánc Hitelesítő (F088)')}
              </h4>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={auditQuery}
                  onChange={(e) => setAuditQuery(e.target.value)}
                  placeholder={tx('Keresés az audit naplóban...')}
                  aria-label={tx('Keresés az audit naplóban')}
                  className="flex-1 min-w-[160px] px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
                <select
                  value={auditType}
                  onChange={(e) => setAuditType(e.target.value)}
                  aria-label={tx('Audit kategória')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                >
                  <option value="">{tx('Minden típus')}</option>
                  <option value="security">security</option>
                  <option value="system">system</option>
                  <option value="agent">agent</option>
                  <option value="memory">memory</option>
                  <option value="tool">tool</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleAuditVerifyExport('json', true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  {tx('JSON Export & Ellenőrzés')}
                </button>
                <button
                  type="button"
                  onClick={() => void handleAuditVerifyExport('csv', true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  {tx('CSV Export')}
                </button>
                <button
                  type="button"
                  onClick={() => void handleAuditVerifyExport('json', false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg whitespace-nowrap"
                >
                  {tx('Lánc Ellenőrzése')}
                </button>
              </div>

              {auditExportResult && (
                <div className="text-xs space-y-1 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 font-mono tabular-nums">
                  <div>
                    {tx('Találatok:')} {auditExportResult.totalMatched} · {tx('Maszkolt titkok:')}{' '}
                    {auditExportResult.secretsMaskedCount}
                  </div>
                  <div>
                    {tx('Memória hash-lánc:')}{' '}
                    {auditExportResult.inMemoryChain.valid ? tx('ÉP') : tx('SÉRÜLT')} (
                    {auditExportResult.inMemoryChain.checkedEntries})
                  </div>
                  <div>
                    {tx('JSONL fájl lánc:')}{' '}
                    {auditExportResult.jsonlChain.exists
                      ? auditExportResult.jsonlChain.valid
                        ? `${tx('ÉP')} (${auditExportResult.jsonlChain.checkedEntries})`
                        : tx('SÉRÜLT')
                      : tx('Még nem jött létre')}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {tx('Maszkolt audit utolsó sorok (F086)')}
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1 text-[11px] font-mono">
                  {data.maskedAuditTail.entries.slice(0, 8).map((e) => (
                    <div key={e.id} className="truncate text-slate-600 dark:text-slate-400">
                      [{e.type}] {e.message}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* F086 Masker Preview & F090 Temp Backup Restore Test */}
            <div className="space-y-6">
              <form
                onSubmit={handleMaskPreview}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <EyeOff className="h-4 w-4 text-slate-600" />
                  {tx('Titok-maszkoló Próba (F086)')}
                </h4>
                <textarea
                  rows={2}
                  value={maskInput}
                  onChange={(e) => setMaskInput(e.target.value)}
                  placeholder={tx(
                    'Illessz be naplószöveget vagy API kulcs mintát a maszkolás ellenőrzéséhez...'
                  )}
                  className="w-full p-2.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg whitespace-nowrap"
                >
                  {tx('Maszkolás Tesztelése')}
                </button>
                {maskOutput && (
                  <div className="text-xs font-mono p-2.5 rounded bg-slate-50 dark:bg-slate-800/60 break-all">
                    <div>
                      {tx('Maszkolt elemek:')} {maskOutput.foundCount}
                    </div>
                    <div className="mt-1 text-slate-700 dark:text-slate-300">
                      {maskOutput.masked}
                    </div>
                  </div>
                )}
              </form>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <ArchiveRestore className="h-4 w-4 text-slate-600" />
                  {tx('Automatikus Mentés-Visszaállítási Próba (F090)')}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(
                    'Titkosított mentést készít az operációs rendszer ideiglenes mappájában, majd visszafejti és ellenőrzi az integritását.'
                  )}
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="password"
                    value={backupPassword}
                    onChange={(e) => setBackupPassword(e.target.value)}
                    placeholder={tx('Opcionális teszt jelszó (üres = generált)')}
                    className="flex-1 min-w-[180px] px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <button
                    type="button"
                    disabled={busy === 'backup_test'}
                    onClick={() => void handleRunBackupTest()}
                    className="px-4 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg whitespace-nowrap"
                  >
                    {busy === 'backup_test' ? tx('Futtatás...') : tx('Visszaállítási Próba Most')}
                  </button>
                </div>
                {data.lastBackupRestoreTest && (
                  <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {data.lastBackupRestoreTest.ok ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {tx('Sikeres')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {tx('Sikertelen')}
                      </span>
                    )}{' '}
                    · {data.lastBackupRestoreTest.archiveBytes} B ·{' '}
                    {data.lastBackupRestoreTest.durationMs} ms ·{' '}
                    {data.lastBackupRestoreTest.verifiedAgentsCount} {tx('ágens')} /{' '}
                    {data.lastBackupRestoreTest.verifiedMemoriesCount} {tx('memória')}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* F089: Package Vulnerability Scanner */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <PackageSearch className="h-4 w-4 text-slate-600" />
                {tx('Sebezhető Csomagok Ellenőrzése (F089)')}
              </h4>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {data.packageVulnerabilities.totalPackagesScanned} {tx('csomag')} ·{' '}
                {data.packageVulnerabilities.vulnerableCount} {tx('érintett')}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {data.packageVulnerabilities.notice}
            </p>
            {data.packageVulnerabilities.items.length === 0 ? (
              <div className="text-xs text-emerald-700 dark:text-emerald-400 py-2">
                {tx('Nem található ismert sebezhetőség a helyi adatbázis alapján.')}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.packageVulnerabilities.items.map((v) => (
                  <div
                    key={`${v.name}-${v.advisoryId}`}
                    className="py-2 flex items-start justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-mono font-medium text-slate-900 dark:text-slate-100">
                        {v.name}@{v.installedVersion} · {v.advisoryId}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {v.title} · {v.fixHint}
                      </div>
                    </div>
                    <span className="font-mono uppercase text-[11px] text-amber-700 dark:text-amber-400 shrink-0">
                      {v.severity}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
