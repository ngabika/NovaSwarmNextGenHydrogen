import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Box,
  CheckCircle2,
  FileCode2,
  FileText,
  GitBranch,
  KeyRound,
  Package,
  Play,
  ShieldAlert,
  Terminal,
  Trash2,
} from 'lucide-react';
import type {
  DevCodeReviewRun,
  DevLogAnalysisRecord,
  DevSecretScanResult,
  DevTestRunRecord,
  LocalCiPipeline,
  WatchedRepo,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface DevToolsOverview {
  watchedRepos: WatchedRepo[];
  codeReviews: DevCodeReviewRun[];
  testRuns: DevTestRunRecord[];
  logAnalyses: DevLogAnalysisRecord[];
  secretScans: DevSecretScanResult[];
  ciPipelines: LocalCiPipeline[];
  docker: {
    dockerAvailable: boolean;
    dockerError?: string;
    containers: Array<{ id: string; name: string; image: string; state: string; status: string }>;
    composeFound: boolean;
    composeFile: string | null;
    composeServices: Array<{ name: string; image?: string; ports: string[]; restart?: string }>;
  };
}

type DevSection = 'git_ci' | 'sandbox_review' | 'test_deps' | 'docker_logs' | 'drift_secret_docs';

export const DevToolsStudioPanel: React.FC<{ onRefreshState: () => Promise<void> }> = ({
  onRefreshState,
}) => {
  const { tx, intlLocale } = useLocale();
  const [section, setSection] = useState<DevSection>('git_ci');
  const [data, setData] = useState<DevToolsOverview | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // F061 Git
  const [repoSlug, setRepoSlug] = useState('owner/novaswarm');
  const [repoBranch, setRepoBranch] = useState('main');
  const [gitDiffPaste, setGitDiffPaste] = useState('');
  const [gitSummaryOut, setGitSummaryOut] = useState<string | null>(null);

  // F069 Local CI
  const [ciName, setCiName] = useState('Pi Gyors Ellenőrzés');
  const [ciBranch, setCiBranch] = useState('main');
  const [ciCmds, setCiCmds] = useState('npm run lint, npm test');
  const [ciDryRun, setCiDryRun] = useState(true);

  // F062 Code Review
  const [revTitle, setRevTitle] = useState('Biztonsági & Diff Review');
  const [revTarget, setRevTarget] = useState('server/routes/api.ts');
  const [revDiff, setRevDiff] = useState('+ const q = req.query.id;\n+ console.log(q);');

  // F063 Test Runner
  const [testPreset, setTestPreset] = useState<'ui_manifest' | 'i18n' | 'lint'>('ui_manifest');
  const [testDryRun, setTestDryRun] = useState(true);
  const [testRawLog, setTestRawLog] = useState('');

  // F064 Deps PR
  const [depsEco, setDepsEco] = useState<'npm' | 'pip' | 'auto'>('npm');
  const [depsManifest, setDepsManifest] = useState('');
  const [depsDraftOut, setDepsDraftOut] = useState<string | null>(null);

  // F065 Docker & F066 Logs
  const [dockerLogsOut, setDockerLogsOut] = useState<string | null>(null);
  const [logSourceKind, setLogSourceKind] = useState<'journalctl' | 'nginx' | 'custom'>('custom');
  const [logPaste, setLogPaste] = useState(
    '2026-12-01 ERROR upstream timed out while reading response\nHTTP/1.1" 502 157'
  );

  // F067 Drift, F068 Secrets, F070 Docs
  const [driftExpected, setDriftExpected] = useState(
    'PORT=3000\nNODE_ENV=production\nAPI_SECRET=expected'
  );
  const [driftActual, setDriftActual] = useState('PORT=3000\nNODE_ENV=development');
  const [driftOut, setDriftOut] = useState<{
    driftCount: number;
    checkedKeysCount: number;
    items: Array<{ key: string; status: string; expectedPreview: string; actualPreview: string }>;
  } | null>(null);
  const [secretScanDir, setSecretScanDir] = useState('src');
  const [secretScanText, setSecretScanText] = useState('');
  const [docsTargetDir, setDocsTargetDir] = useState('server/devtools');
  const [docsOut, setDocsOut] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const r = await fetch('/api/batch05/devtools/overview');
      if (r.ok) {
        setData((await r.json()) as DevToolsOverview);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const callPost = async <T,>(url: string, body: Record<string, unknown>): Promise<T | null> => {
    setStatusMsg(null);
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const d = (await r.json()) as T & { error?: string };
    if (!r.ok) {
      setStatusMsg(d.error || tx('Művelet sikertelen'));
      return null;
    }
    await loadOverview();
    await onRefreshState();
    return d;
  };

  const navItems: Array<{ id: DevSection; label: string; icon: React.ReactNode }> = [
    { id: 'git_ci', label: tx('Git & Helyi CI'), icon: <GitBranch className="h-3.5 w-3.5" /> },
    {
      id: 'sandbox_review',
      label: tx('Sandbox Review'),
      icon: <ShieldAlert className="h-3.5 w-3.5" />,
    },
    {
      id: 'test_deps',
      label: tx('Teszt & Függőségek'),
      icon: <Terminal className="h-3.5 w-3.5" />,
    },
    { id: 'docker_logs', label: tx('Docker & Naplóelemző'), icon: <Box className="h-3.5 w-3.5" /> },
    {
      id: 'drift_secret_docs',
      label: tx('Drift, Titkok & Docs'),
      icon: <KeyRound className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {tx('Fejlesztői Stúdió (F061–F070)')}
            </h3>
            <p className="text-xs text-slate-500">
              {tx(
                'Sandboxolt diff-elemzés, engedélylistás tesztfuttató, helyi Pi CI, titokvédelem és automatikus dokumentáció.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                  section === item.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
        </div>
        {statusMsg && (
          <div className="p-2.5 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono">
            {statusMsg}
          </div>
        )}
      </div>

      {section === 'git_ci' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F061: Figyelt Git repók & Változás-összefoglaló')}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={repoSlug}
                onChange={(e) => setRepoSlug(e.target.value)}
                placeholder={tx('owner/repo')}
                className="sm:col-span-2 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={repoBranch}
                onChange={(e) => setRepoBranch(e.target.value)}
                placeholder="main"
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <textarea
              rows={3}
              value={gitDiffPaste}
              onChange={(e) => setGitDiffPaste(e.target.value)}
              placeholder={tx('Opcionális diff vagy commit lista beillesztése PR összegzéshez...')}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await callPost<{ entry: WatchedRepo }>(
                    '/api/batch05/devtools/git/watch',
                    {
                      slug: repoSlug,
                      branch: repoBranch,
                    }
                  );
                  if (res?.entry) setStatusMsg(tx('Figyelt repó mentve: {0}', res.entry.slug));
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
              >
                {tx('Repó figyelése')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await callPost<{ summaryMarkdown: string }>(
                    '/api/batch05/devtools/git/summary',
                    {
                      commitsOrDiffText: gitDiffPaste,
                    }
                  );
                  if (res?.summaryMarkdown) setGitSummaryOut(res.summaryMarkdown);
                }}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {tx('Git összefoglaló készítése')}
              </button>
            </div>
            {gitSummaryOut && (
              <pre className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-mono whitespace-pre-wrap overflow-x-auto">
                {gitSummaryOut}
              </pre>
            )}
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              {(data?.watchedRepos || []).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 text-xs p-2 bg-slate-50 rounded-lg"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-semibold text-slate-800">{r.slug}</span>{' '}
                    <span className="text-slate-500">({r.branch})</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/batch05/devtools/git/watch/${r.id}`, { method: 'DELETE' });
                      await loadOverview();
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                    aria-label={tx('Törlés')}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F069: Egyszerű helyi CI a Pi-n')}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={ciName}
                onChange={(e) => setCiName(e.target.value)}
                placeholder={tx('CI folyamat neve')}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={ciBranch}
                onChange={(e) => setCiBranch(e.target.value)}
                placeholder="main"
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <input
              type="text"
              value={ciCmds}
              onChange={(e) => setCiCmds(e.target.value)}
              placeholder="npm run lint, npm test"
              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={ciDryRun}
                  onChange={(e) => setCiDryRun(e.target.checked)}
                />
                {tx('Próbafutás (Dry-run)')}
              </label>
              <button
                type="button"
                onClick={async () => {
                  const commands = ciCmds
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);
                  const res = await callPost<{ pipeline: LocalCiPipeline }>(
                    '/api/batch05/devtools/ci/pipelines',
                    {
                      name: ciName,
                      branch: ciBranch,
                      commands,
                      autoOnPush: true,
                    }
                  );
                  if (res?.pipeline) setStatusMsg(tx('CI folyamat mentve: {0}', res.pipeline.name));
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
              >
                {tx('CI folyamat mentése')}
              </button>
            </div>
            <div className="space-y-2 pt-2 border-t border-slate-100">
              {(data?.ciPipelines || []).map((p) => (
                <div
                  key={p.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900">
                      {p.name} <span className="font-normal text-slate-500">({p.branch})</span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await callPost<{ pipeline: LocalCiPipeline }>(
                          `/api/batch05/devtools/ci/pipelines/${p.id}/run`,
                          { dryRun: ciDryRun }
                        );
                        if (res?.pipeline) {
                          setStatusMsg(
                            tx(
                              'CI lefutott ({0}): {1}',
                              res.pipeline.name,
                              res.pipeline.lastStatus || 'never'
                            )
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-emerald-600 text-white rounded-md whitespace-nowrap shrink-0"
                    >
                      <Play className="h-3 w-3" />
                      {tx('Futtatás')}
                    </button>
                  </div>
                  <div className="font-mono text-[11px] text-slate-600">
                    {p.commands.join(' && ')}
                  </div>
                  {p.lastOutput && (
                    <div className="text-[11px] font-mono text-slate-700 bg-white p-2 rounded border border-slate-200 max-h-24 overflow-y-auto whitespace-pre-wrap">
                      {p.lastOutput}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'sandbox_review' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            {tx('F062: Szigorú sandbox kódáttekintő (diff review)')}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={revTitle}
              onChange={(e) => setRevTitle(e.target.value)}
              placeholder={tx('Áttekintés címe')}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              value={revTarget}
              onChange={(e) => setRevTarget(e.target.value)}
              placeholder={tx('Érintett fájl vagy PR')}
              className="px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <textarea
            rows={5}
            value={revDiff}
            onChange={(e) => setRevDiff(e.target.value)}
            placeholder={tx('Illeszd be az ellenőrizendő git diff-et...')}
            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
          />
          <button
            type="button"
            onClick={async () => {
              const res = await callPost<{ record: DevCodeReviewRun }>(
                '/api/batch05/devtools/review',
                {
                  title: revTitle,
                  targetLabel: revTarget,
                  diffText: revDiff,
                }
              );
              if (res?.record) {
                setStatusMsg(
                  tx(
                    'Review kész ({0}): {1} találat',
                    res.record.sandboxStatus,
                    res.record.staticFindings.length
                  )
                );
              }
            }}
            className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
          >
            {tx('Sandbox diff elemzés indítása')}
          </button>

          <div className="space-y-2 pt-2">
            {(data?.codeReviews || []).slice(0, 5).map((rev) => (
              <div
                key={rev.id}
                className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {rev.title} — {rev.targetLabel}
                  </span>
                  <span className="px-2 py-0.5 text-[11px] font-mono bg-slate-200 text-slate-800 rounded tabular-nums">
                    +{rev.linesAdded}/-{rev.linesRemoved} · sandbox={rev.sandboxStatus}
                  </span>
                </div>
                {rev.staticFindings.length === 0 ? (
                  <div className="text-emerald-700 text-[11px]">
                    {tx('Nem található kritikus statikus minta.')}
                  </div>
                ) : (
                  <ul className="space-y-1">
                    {rev.staticFindings.map((f, idx) => (
                      <li key={idx} className="text-[11px] font-mono text-amber-800">
                        [{f.severity.toUpperCase()}] {f.fileOrLine}: {f.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'test_deps' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F063: Engedélylistás tesztfuttató & hiba-magyarázó')}
            </h4>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={testPreset}
                onChange={(e) => setTestPreset(e.target.value as 'ui_manifest' | 'i18n' | 'lint')}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="ui_manifest">{tx('UI Funkciójegyzék teszt')}</option>
                <option value="i18n">{tx('Többnyelvűség (i18n) teszt')}</option>
                <option value="lint">{tx('TypeScript ellenőrzés (lint)')}</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={testDryRun}
                  onChange={(e) => setTestDryRun(e.target.checked)}
                />
                {tx('Próbafutás (Dry-run)')}
              </label>
            </div>
            <textarea
              rows={3}
              value={testRawLog}
              onChange={(e) => setTestRawLog(e.target.value)}
              placeholder={tx(
                'Vagy illessz be egy hiba-naplót azonnali magyar gyökérok-magyarázathoz...'
              )}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await callPost<{ record: DevTestRunRecord }>(
                  '/api/batch05/devtools/test',
                  {
                    preset: testPreset,
                    dryRun: testDryRun,
                    rawLogText: testRawLog.trim() || undefined,
                  }
                );
                if (res?.record) setStatusMsg(res.record.explanation || null);
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
            >
              {tx('Teszt / Napló elemzése')}
            </button>
            <div className="space-y-1.5 pt-2">
              {(data?.testRuns || []).slice(0, 4).map((tr) => (
                <div
                  key={tr.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px] space-y-1"
                >
                  <div className="flex items-center justify-between font-mono">
                    <span
                      className={
                        tr.passed ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'
                      }
                    >
                      {tr.passed ? 'PASS' : 'FAIL'} · {tr.command}
                    </span>
                    <span className="tabular-nums text-slate-500">{tr.durationMs}ms</span>
                  </div>
                  <div className="text-slate-700">{tr.explanation}</div>
                  {tr.suggestedFix && (
                    <div className="text-amber-800 font-mono">{tr.suggestedFix}</div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5" />
              {tx('F064: Függőség-frissítési javaslat & PR vázlat')}
            </h4>
            <div className="flex items-center gap-2">
              <select
                value={depsEco}
                onChange={(e) => setDepsEco(e.target.value as 'npm' | 'pip' | 'auto')}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="npm">npm (package.json)</option>
                <option value="pip">pip (requirements.txt)</option>
                <option value="auto">{tx('Automatikus')}</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  const res = await callPost<{ prMarkdownDraft: string }>(
                    '/api/batch05/devtools/deps/pr-draft',
                    {
                      ecosystem: depsEco,
                      manifestText: depsManifest.trim() || undefined,
                    }
                  );
                  if (res?.prMarkdownDraft) setDepsDraftOut(res.prMarkdownDraft);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
              >
                {tx('PR vázlat generálása')}
              </button>
            </div>
            <textarea
              rows={3}
              value={depsManifest}
              onChange={(e) => setDepsManifest(e.target.value)}
              placeholder={tx('Üresen hagyva a helyi package.json fájlt ellenőrzi...')}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
            {depsDraftOut && (
              <pre className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-mono whitespace-pre-wrap max-h-60 overflow-y-auto">
                {depsDraftOut}
              </pre>
            )}
          </div>
        </div>
      )}

      {section === 'docker_logs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F065: Docker & Compose kezelő')}
            </h4>
            <div className="text-xs text-slate-600">
              {data?.docker?.dockerAvailable
                ? tx('Docker daemon elérhető ({0} konténer)', data.docker.containers.length)
                : tx('Docker nem elérhető ezen a környezeten (Compose felismerés aktív)')}
            </div>
            <div className="space-y-2">
              {(data?.docker?.containers || []).map((c) => (
                <div
                  key={c.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{c.name}</div>
                    <div className="text-[11px] text-slate-500 font-mono truncate">
                      {c.image} · {c.status}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await callPost<{ logs?: string; message: string }>(
                          '/api/batch05/devtools/docker/control',
                          {
                            containerId: c.name,
                            action: 'logs',
                          }
                        );
                        if (res?.logs) setDockerLogsOut(res.logs);
                        else if (res?.message) setStatusMsg(res.message);
                      }}
                      className="px-2 py-1 text-[11px] border border-slate-300 rounded bg-white"
                    >
                      {tx('Napló')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await callPost<{ message: string }>(
                          '/api/batch05/devtools/docker/control',
                          {
                            containerId: c.name,
                            action: 'restart',
                            dryRun: true,
                          }
                        );
                        if (res?.message) setStatusMsg(res.message);
                      }}
                      className="px-2 py-1 text-[11px] bg-slate-900 text-white rounded"
                    >
                      {tx('Újraindítás')}
                    </button>
                  </div>
                </div>
              ))}
              {data?.docker?.composeFound && (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                  <div className="font-semibold text-slate-800">{data.docker.composeFile}</div>
                  <div className="text-[11px] text-slate-600 mt-1">
                    {data.docker.composeServices
                      .map((s) => `${s.name} (${s.image || 'custom'})`)
                      .join(' · ')}
                  </div>
                </div>
              )}
              {dockerLogsOut && (
                <pre className="p-2.5 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono max-h-40 overflow-y-auto whitespace-pre-wrap">
                  {dockerLogsOut}
                </pre>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5" />
              {tx('F066: Naplóelemző (journalctl / nginx anomáliák)')}
            </h4>
            <div className="flex items-center gap-2">
              <select
                value={logSourceKind}
                onChange={(e) =>
                  setLogSourceKind(e.target.value as 'journalctl' | 'nginx' | 'custom')
                }
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="custom">{tx('Beillesztett napló')}</option>
                <option value="journalctl">journalctl (systemd)</option>
                <option value="nginx">nginx</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  const res = await callPost<{ record: DevLogAnalysisRecord }>(
                    '/api/batch05/devtools/logs/analyze',
                    {
                      sourceKind: logSourceKind,
                      rawLogText: logSourceKind === 'custom' ? logPaste : undefined,
                    }
                  );
                  if (res?.record) {
                    setStatusMsg(
                      tx(
                        'Elemezve: {0} sor, {1} hiba, {2} anomália',
                        res.record.totalLines,
                        res.record.errorCount,
                        res.record.anomalies.length
                      )
                    );
                  }
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
              >
                {tx('Napló elemzése')}
              </button>
            </div>
            <textarea
              rows={4}
              value={logPaste}
              onChange={(e) => setLogPaste(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <div className="space-y-1.5">
              {(data?.logAnalyses || []).slice(0, 3).map((la) => (
                <div
                  key={la.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] space-y-1"
                >
                  <div className="font-mono text-slate-800 tabular-nums">
                    {la.sourceKind} · {la.totalLines} {tx('sor')} · {la.errorCount} ERR ·{' '}
                    {la.warningCount} WARN
                  </div>
                  {la.anomalies.map((an, idx) => (
                    <div key={idx} className="text-rose-700 font-medium">
                      [{an.severity.toUpperCase()}] {an.summary}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'drift_secret_docs' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F067: Konfig-eltérés észlelő (maszkolt)')}
            </h4>
            <textarea
              rows={3}
              value={driftExpected}
              onChange={(e) => setDriftExpected(e.target.value)}
              placeholder={tx('Elvárt kulcs=érték sorok')}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <textarea
              rows={3}
              value={driftActual}
              onChange={(e) => setDriftActual(e.target.value)}
              placeholder={tx('Aktuális kulcs=érték sorok')}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await callPost<{
                  driftCount: number;
                  checkedKeysCount: number;
                  items: Array<{
                    key: string;
                    status: string;
                    expectedPreview: string;
                    actualPreview: string;
                  }>;
                }>('/api/batch05/devtools/drift', {
                  expectedText: driftExpected,
                  actualText: driftActual,
                });
                if (res) setDriftOut(res);
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
            >
              {tx('Eltérések összevetése')}
            </button>
            {driftOut && (
              <div className="space-y-1 text-[11px] font-mono">
                <div className="text-slate-700">
                  {tx('Eltérések: {0} / {1}', driftOut.driftCount, driftOut.checkedKeysCount)}
                </div>
                {driftOut.items.map((it) => (
                  <div key={it.key} className="p-1.5 bg-amber-50 border border-amber-200 rounded">
                    [{it.status}] {it.key}: {it.expectedPreview} → {it.actualPreview}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F068: Titokkereső (mindig maszkolva)')}
            </h4>
            <input
              type="text"
              value={secretScanDir}
              onChange={(e) => setSecretScanDir(e.target.value)}
              placeholder="src"
              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <textarea
              rows={3}
              value={secretScanText}
              onChange={(e) => setSecretScanText(e.target.value)}
              placeholder={tx('Opcionális szöveg vizsgálata...')}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await callPost<{ result: DevSecretScanResult }>(
                  '/api/batch05/devtools/secrets/scan',
                  {
                    scanSubdir: secretScanDir,
                    textContent: secretScanText.trim() ? secretScanText : undefined,
                  }
                );
                if (res?.result) {
                  setStatusMsg(
                    tx(
                      'Titokkeresés kész ({0} fájl): {1} találat',
                      res.result.scannedFilesCount,
                      res.result.findingsCount
                    )
                  );
                }
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
            >
              {tx('Titokvizsgálat futtatása')}
            </button>
            <div className="space-y-1.5">
              {(data?.secretScans || []).slice(0, 3).map((sc) => (
                <div
                  key={sc.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded text-[11px]"
                >
                  <div className="font-semibold text-slate-800 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    {sc.targetLabel} ({new Date(sc.scannedAt).toLocaleTimeString(intlLocale)})
                  </div>
                  <div className="text-slate-600">
                    {tx('Fájlok: {0} · Találatok: {1}', sc.scannedFilesCount, sc.findingsCount)}
                  </div>
                  {sc.findings.slice(0, 3).map((f, i) => (
                    <div key={i} className="font-mono text-rose-700 truncate">
                      {f.file}:{f.line} [{f.rule}] {f.maskedPreview}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <FileCode2 className="h-3.5 w-3.5" />
              {tx('F070: README / Docs vázlat generátor')}
            </h4>
            <input
              type="text"
              value={docsTargetDir}
              onChange={(e) => setDocsTargetDir(e.target.value)}
              placeholder="server/devtools"
              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await callPost<{ markdownDraft: string }>(
                  '/api/batch05/devtools/docs/draft',
                  {
                    targetDir: docsTargetDir,
                  }
                );
                if (res?.markdownDraft) setDocsOut(res.markdownDraft);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
            >
              <FileText className="h-3.5 w-3.5" />
              {tx('Dokumentáció generálása')}
            </button>
            {docsOut && (
              <pre className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-mono whitespace-pre-wrap max-h-60 overflow-y-auto">
                {docsOut}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
