import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookCheck,
  Cpu,
  FileDiff,
  FlaskConical,
  Layers,
  ListChecks,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import type {
  ChaosTestRunResult,
  ChangeImpactResult,
  DocVerifyResult,
  FeatureTestRegistryItem,
  InstallerMatrixResult,
  PiBenchmarkRunResult,
  SecurityCiReport,
  UiSnapshotCheckResult,
  UpgradeSimResult,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface Props {
  onRefreshState: () => Promise<void>;
}

export const TestingQualityPanel: React.FC<Props> = ({ onRefreshState }) => {
  const { tx } = useLocale();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Registry (F291)
  const [registryItems, setRegistryItems] = useState<FeatureTestRegistryItem[]>([]);
  const [registryTotal, setRegistryTotal] = useState(0);
  const [registryReady, setRegistryReady] = useState(0);
  const [registryCategories, setRegistryCategories] = useState<string[]>([]);
  const [regSearch, setRegSearch] = useState('');
  const [regCategory, setRegCategory] = useState('');

  // Suites (F292–F300)
  const [mockPackEnabled, setMockPackEnabled] = useState(false);
  const [chaosRuns, setChaosRuns] = useState<ChaosTestRunResult[]>([]);
  const [benchRuns, setBenchRuns] = useState<PiBenchmarkRunResult[]>([]);
  const [uiChecks, setUiChecks] = useState<UiSnapshotCheckResult[]>([]);
  const [secReports, setSecReports] = useState<SecurityCiReport[]>([]);
  const [upgradeRuns, setUpgradeRuns] = useState<UpgradeSimResult[]>([]);
  const [matrixRuns, setMatrixRuns] = useState<InstallerMatrixResult[]>([]);
  const [docRuns, setDocRuns] = useState<DocVerifyResult[]>([]);
  const [impactRuns, setImpactRuns] = useState<ChangeImpactResult[]>([]);

  const [impactFilesText, setImpactFilesText] = useState(
    'server/qa/testingQualitySuite.ts, src/components/TestingQualityPanel.tsx'
  );
  const [mockPrompt, setMockPrompt] = useState('Ellenőrizd a napi állapotot offline módban.');
  const [mockReplyOut, setMockReplyOut] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const [ovRes, regRes] = await Promise.all([
        fetch('/api/batch10/overview'),
        fetch('/api/batch10/qa/registry'),
      ]);
      if (ovRes.ok) {
        const d = (await ovRes.json()) as {
          qa?: {
            registryTotal: number;
            registryReady: number;
            registryCategories: string[];
            mockPack: { enabled: boolean };
            chaosTestRuns: ChaosTestRunResult[];
            piBenchmarkRuns: PiBenchmarkRunResult[];
            uiSnapshotChecks: UiSnapshotCheckResult[];
            securityCiReports: SecurityCiReport[];
            upgradeSimRuns: UpgradeSimResult[];
            installerMatrixRuns: InstallerMatrixResult[];
            docVerifyRuns: DocVerifyResult[];
            changeImpactRuns: ChangeImpactResult[];
          };
        };
        if (d.qa) {
          setMockPackEnabled(Boolean(d.qa.mockPack?.enabled));
          setChaosRuns(d.qa.chaosTestRuns || []);
          setBenchRuns(d.qa.piBenchmarkRuns || []);
          setUiChecks(d.qa.uiSnapshotChecks || []);
          setSecReports(d.qa.securityCiReports || []);
          setUpgradeRuns(d.qa.upgradeSimRuns || []);
          setMatrixRuns(d.qa.installerMatrixRuns || []);
          setDocRuns(d.qa.docVerifyRuns || []);
          setImpactRuns(d.qa.changeImpactRuns || []);
        }
      }
      if (regRes.ok) {
        const reg = (await regRes.json()) as {
          items?: FeatureTestRegistryItem[];
          totalCount?: number;
          readyCount?: number;
          categories?: string[];
        };
        setRegistryItems(reg.items || []);
        setRegistryTotal(reg.totalCount || 0);
        setRegistryReady(reg.readyCount || 0);
        setRegistryCategories(reg.categories || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const runAction = async (endpoint: string, body?: unknown, label?: string) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const d = (await r.json()) as { ok?: boolean; error?: string };
      if (!r.ok) throw new Error(d.error || 'Hiba');
      setStatusMsg(label || tx('Tesztfolyamat sikeresen lefutott.'));
      await loadOverview();
      await onRefreshState();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMockPack = async (next: boolean) => {
    await runAction(
      '/api/batch10/qa/mock-pack',
      { enabled: next },
      tx('Mock szolgáltató mód frissítve.')
    );
  };

  const handleTestMockResponse = async () => {
    if (!mockPrompt.trim()) return;
    setBusy(true);
    try {
      const r = await fetch('/api/batch10/qa/mock-pack/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'gemini', prompt: mockPrompt }),
      });
      const d = (await r.json()) as { response?: { text: string } };
      setMockReplyOut(d.response?.text || null);
    } finally {
      setBusy(false);
    }
  };

  const handleAnalyzeImpact = async (e: React.FormEvent) => {
    e.preventDefault();
    const files = impactFilesText
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (files.length === 0) return;
    await runAction(
      '/api/batch10/qa/change-impact',
      { changedFiles: files },
      tx('Változás-hatás elemzés elkészült.')
    );
  };

  const filteredRegistry = registryItems.filter((item) => {
    if (regCategory && item.category !== regCategory) return false;
    if (regSearch.trim()) {
      const q = regSearch.trim().toLowerCase();
      return (
        item.featureId.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.testId.toLowerCase().includes(q) ||
        item.testFile.toLowerCase().includes(q)
      );
    }
    return true;
  });

  if (loading) {
    return (
      <div className="p-6 text-xs text-slate-500">
        {tx('Tesztelés és minőségstúdió betöltése...')}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-slate-700" />
            {tx('Tesztelés és Minőségbiztosítás Stúdió (F291–F300)')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tx(
              '300 funkció önteszt-jegyzék, kaosz-tesztek, Pi terhelés-benchmark, UI regressziós ellenőrzés, CI biztonság, frissítés-szimuláció és hatáselemző.'
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono px-2.5 py-1 rounded bg-slate-100 border border-slate-200 tabular-nums">
            {tx('Funkciók: {0} / {1}', registryReady, registryTotal)}
          </span>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {tx('Frissítés')}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg flex items-center justify-between gap-2">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-slate-300 hover:text-white"
          >
            ×
          </button>
        </div>
      )}

      {/* Action Grid for F292–F299 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <Zap className="h-4 w-4 text-amber-600" />
              {tx('Kaosz-teszt (F292)')}
            </h3>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction(
                  '/api/batch10/qa/chaos',
                  { faultKind: 'all' },
                  tx('Kaosz-teszt sorozat lefutott.')
                )
              }
              className="px-2.5 py-1 text-xs bg-slate-900 text-white rounded disabled:opacity-50"
            >
              {tx('Futtatás')}
            </button>
          </div>
          {chaosRuns[0] ? (
            <div className="text-xs font-mono text-slate-700 tabular-nums">
              {tx(
                '{0}/{1} forgatókönyv sikeres',
                chaosRuns[0].passedScenarios,
                chaosRuns[0].totalScenarios
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-500">
              {tx('Hálózat, kulcs és modell-kimaradás szimuláció.')}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <Cpu className="h-4 w-4 text-slate-700" />
              {tx('Pi Terhelés-benchmark (F293)')}
            </h3>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction('/api/batch10/qa/benchmark', {}, tx('Benchmark elkészült.'))
              }
              className="px-2.5 py-1 text-xs bg-slate-900 text-white rounded disabled:opacity-50"
            >
              {tx('Mérés')}
            </button>
          </div>
          {benchRuns[0] ? (
            <div className="text-xs font-mono text-slate-700 tabular-nums">
              {benchRuns[0].sha256ThroughputMbSec} MB/s · {benchRuns[0].stateLookupMicros} µs ·{' '}
              {benchRuns[0].passedBudgetGate ? 'OK' : 'WARN'}
            </div>
          ) : (
            <div className="text-xs text-slate-500">
              {tx('CPU, SHA-256 és állapot-késleltetés mérése.')}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-slate-700" />
              {tx('UI Regresszió (F294)')}
            </h3>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction(
                  '/api/batch10/qa/ui-snapshot',
                  undefined,
                  tx('UI pillanatkép ellenőrizve.')
                )
              }
              className="px-2.5 py-1 text-xs bg-slate-900 text-white rounded disabled:opacity-50"
            >
              {tx('Ellenőrzés')}
            </button>
          </div>
          {uiChecks[0] ? (
            <div className="text-xs font-mono text-slate-700 tabular-nums">
              {uiChecks[0].manifestCount} manifest · maxDepth={uiChecks[0].maxClickDepth} ·{' '}
              {uiChecks[0].passed ? 'PASS' : 'FAIL'}
            </div>
          ) : (
            <div className="text-xs text-slate-500">
              {tx('Komponens-lefedettség és XSS sértetlenség.')}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              {tx('CI Biztonsági Csomag (F295)')}
            </h3>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction(
                  '/api/batch10/qa/security-ci',
                  undefined,
                  tx('Biztonsági CI csomag lefutott.')
                )
              }
              className="px-2.5 py-1 text-xs bg-slate-900 text-white rounded disabled:opacity-50"
            >
              {tx('Audit')}
            </button>
          </div>
          {secReports[0] ? (
            <div className="text-xs font-mono text-slate-700 tabular-nums">
              {secReports[0].passedChecks}/{secReports[0].totalChecks} OK · Chain=
              {secReports[0].auditChainValid ? 'VALID' : 'ERR'}
            </div>
          ) : (
            <div className="text-xs text-slate-500">
              {tx('SSRF, traversal, injection, PII és auditlánc.')}
            </div>
          )}
        </div>
      </div>

      {/* Second Row: Upgrade Sim, Installer Matrix, Docs Verifier, Mock Pack, Impact Analyzer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <BookCheck className="h-4 w-4 text-slate-600" />
            {tx('Frissítés-szimuláció, Telepítő Mátrix & Docs (F297, F298, F299)')}
          </h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction(
                  '/api/batch10/qa/upgrade-sim',
                  undefined,
                  tx('Frissítés-szimuláció kész.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg disabled:opacity-50"
            >
              {tx('Frissítés-szimuláció (v1 -> Aktuális)')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction(
                  '/api/batch10/qa/installer-matrix',
                  undefined,
                  tx('Telepítő mátrix ellenőrizve.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
            >
              {tx('Telepítő Tesztmátrix (Pi/x64)')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction(
                  '/api/batch10/qa/docs-verify',
                  undefined,
                  tx('README és CLI parancsok ellenőrizve.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
            >
              {tx('Dokumentáció Parancs-teszt')}
            </button>
          </div>

          {upgradeRuns[0] && (
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-1">
              <div className="font-semibold">
                {tx('Frissítés-szimuláció:')} v{upgradeRuns[0].sourceSchemaVersion} → v
                {upgradeRuns[0].targetSchemaVersion} ({upgradeRuns[0].ok ? 'OK' : 'HIBA'})
              </div>
              <div className="font-mono text-[11px] text-slate-600">
                {upgradeRuns[0].notes.join(' | ')}
              </div>
            </div>
          )}

          {matrixRuns[0] && (
            <div className="space-y-1">
              {matrixRuns[0].cells.map((c, idx) => (
                <div
                  key={idx}
                  className="text-[11px] font-mono bg-slate-50 px-2.5 py-1 rounded flex justify-between gap-2"
                >
                  <span>
                    {c.authMode} × {c.archProfile}
                  </span>
                  <span>
                    {c.passed ? 'PASS' : 'FAIL'} (:{c.port})
                  </span>
                </div>
              ))}
            </div>
          )}

          {docRuns[0] && (
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs font-mono tabular-nums">
              {tx(
                'Ellenőrzött parancsok: {0}/{1} érvényes',
                docRuns[0].validCommandsCount,
                docRuns[0].checkedCommandsCount
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-slate-600" />
              {tx('Mock-szolgáltató Csomag & Változás-hatás Elemző (F296, F300)')}
            </h3>
            <label className="inline-flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={mockPackEnabled}
                onChange={(e) => void handleToggleMockPack(e.target.checked)}
              />
              <span>{tx('Offline Mock Mód')}</span>
            </label>
          </div>

          <div className="flex gap-2 text-xs">
            <input
              type="text"
              value={mockPrompt}
              onChange={(e) => setMockPrompt(e.target.value)}
              aria-label={tx('Mock teszt prompt')}
              className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded"
            />
            <button
              type="button"
              disabled={busy || !mockPrompt.trim()}
              onClick={() => void handleTestMockResponse()}
              className="px-3 py-1.5 border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-50"
            >
              {tx('Mock Próba')}
            </button>
          </div>
          {mockReplyOut && (
            <div className="text-xs font-mono bg-slate-50 p-2 rounded">{mockReplyOut}</div>
          )}

          <form
            onSubmit={handleAnalyzeImpact}
            className="pt-2 border-t border-slate-100 space-y-2 text-xs"
          >
            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
              <FileDiff className="h-4 w-4 text-slate-600" />
              {tx('Változás-hatás Elemző (F300)')}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={impactFilesText}
                onChange={(e) => setImpactFilesText(e.target.value)}
                placeholder={tx('Módosított fájlok vesszővel elválasztva...')}
                className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded font-mono"
              />
              <button
                type="submit"
                disabled={busy || !impactFilesText.trim()}
                className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium disabled:opacity-50"
              >
                {tx('Hatás Elemzése')}
              </button>
            </div>
          </form>
          {impactRuns[0] && (
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-1">
              <div className="font-mono text-[11px] text-slate-800">
                {impactRuns[0].recommendation}
              </div>
              <div className="text-[11px] text-slate-600">
                {tx('Érintett funkciók:')} {impactRuns[0].impactedFeatureIds.join(', ') || '—'}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* F291: Full 300-Feature Self-Test Registry */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-slate-700" />
            {tx('Teljes Funkció-önteszt Jegyzék (F001–F300, F291)')}
          </h3>
          <div className="flex flex-wrap gap-2 text-xs">
            <select
              value={regCategory}
              onChange={(e) => setRegCategory(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
            >
              <option value="">{tx('Minden kategória')}</option>
              {registryCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={regSearch}
              onChange={(e) => setRegSearch(e.target.value)}
              placeholder={tx('Keresés ID vagy név alapján (pl. F291)...')}
              className="px-2.5 py-1.5 border border-slate-300 rounded font-mono w-64"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-80 overflow-y-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 px-3 font-semibold">{tx('ID')}</th>
                <th className="py-2 px-3 font-semibold">{tx('Teszt-ID')}</th>
                <th className="py-2 px-3 font-semibold">{tx('Kategória')}</th>
                <th className="py-2 px-3 font-semibold">{tx('Funkció')}</th>
                <th className="py-2 px-3 font-semibold">{tx('Tesztfájl')}</th>
                <th className="py-2 px-3 font-semibold">{tx('Állapot')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRegistry.map((item) => (
                <tr key={item.featureId} className="hover:bg-slate-50">
                  <td className="py-1.5 px-3 font-mono font-semibold text-slate-900 tabular-nums">
                    {item.featureId}
                  </td>
                  <td className="py-1.5 px-3 font-mono text-slate-600 tabular-nums">
                    {item.testId}
                  </td>
                  <td className="py-1.5 px-3 text-slate-600 whitespace-nowrap">{item.category}</td>
                  <td className="py-1.5 px-3 text-slate-800">{item.title}</td>
                  <td className="py-1.5 px-3 font-mono text-[11px] text-slate-600">
                    {item.testFile}
                  </td>
                  <td className="py-1.5 px-3 font-mono">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] ${
                        item.status === 'kesz'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {item.status === 'kesz' ? tx('kész') : item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 tabular-nums">
          <Activity className="h-3.5 w-3.5" />
          {tx('Megjelenítve: {0} / {1} funkció.', filteredRegistry.length, registryTotal)}
        </div>
      </div>
    </div>
  );
};
