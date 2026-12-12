import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Download,
  FlaskConical,
  Globe,
  MessageSquare,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import type {
  Agent,
  AgentDebateSession,
  AgentHandoffProtocolRecord,
  AgentPerformanceCard,
  AgentResponsibilityPermissions,
  AgentRoleTemplate,
  AgentSandboxTestRun,
  AgentTeamTemplate,
  AgentToneProfile,
  CommunityAgentImportRecord,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface Props {
  agents: Agent[];
  onRefreshState: () => Promise<void>;
}

interface OverviewPayload {
  agentRoleTemplates: AgentRoleTemplate[];
  agentTeamTemplates: AgentTeamTemplate[];
  agentDebateSessions: AgentDebateSession[];
  agentToneProfiles: AgentToneProfile[];
  agentPerformanceCards: AgentPerformanceCard[];
  agentHandoffProtocols: AgentHandoffProtocolRecord[];
  agentSandboxTestRuns: AgentSandboxTestRun[];
  communityAgentTemplateSources: CommunityAgentImportRecord[];
}

export const AgentRolesCollabPanel: React.FC<Props> = ({ agents, onRefreshState }) => {
  const { tx } = useLocale();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // F231 custom role / instantiate
  const [selectedTplKey, setSelectedTplKey] = useState('secretary');
  const [customAgentName, setCustomAgentName] = useState('');
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleTitle, setNewRoleTitle] = useState('');
  const [newRolePrompt, setNewRolePrompt] = useState('');

  // F233 debate
  const [debateTopic, setDebateTopic] = useState('');
  const [proAgentId, setProAgentId] = useState('');
  const [contraAgentId, setContraAgentId] = useState('');
  const [judgeAgentId, setJudgeAgentId] = useState('');

  // F234 tone bind
  const [toneAgentId, setToneAgentId] = useState('');
  const [toneProfileId, setToneProfileId] = useState('tone-concise-engineer');
  const [newToneName, setNewToneName] = useState('');
  const [newToneGuide, setNewToneGuide] = useState('');

  // F237 handoff protocol
  const [handoffFromId, setHandoffFromId] = useState('');
  const [handoffToId, setHandoffToId] = useState('');
  const [handoffTitle, setHandoffTitle] = useState('');
  const [handoffObjective, setHandoffObjective] = useState('');
  const [handoffInputs, setHandoffInputs] = useState('');

  // F238 sandbox
  const [sandboxAgentId, setSandboxAgentId] = useState('');
  const [sandboxPrompt, setSandboxPrompt] = useState('');

  // F239 export / import
  const [exportAgentId, setExportAgentId] = useState('');
  const [exportJsonText, setExportJsonText] = useState('');
  const [importJsonText, setImportJsonText] = useState('');

  // F240 community import
  const [communityUrl, setCommunityUrl] = useState('');

  const loadData = useCallback(async () => {
    const res = await fetch('/api/batch09/overview', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as OverviewPayload;
      setData(json);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const nonSup = agents.filter((a) => !a.isSupervisor);
    const first = nonSup[0]?.id || agents[0]?.id || '';
    const second = nonSup[1]?.id || first;
    const sup = agents.find((a) => a.isSupervisor)?.id || first;
    if (!proAgentId && first) setProAgentId(first);
    if (!contraAgentId && second) setContraAgentId(second);
    if (!judgeAgentId && sup) setJudgeAgentId(sup);
    if (!toneAgentId && first) setToneAgentId(first);
    if (!handoffFromId && first) setHandoffFromId(first);
    if (!handoffToId && second) setHandoffToId(second);
    if (!sandboxAgentId && first) setSandboxAgentId(first);
    if (!exportAgentId && first) setExportAgentId(first);
  }, [
    agents,
    proAgentId,
    contraAgentId,
    judgeAgentId,
    toneAgentId,
    handoffFromId,
    handoffToId,
    sandboxAgentId,
    exportAgentId,
  ]);

  const runPost = async (key: string, url: string, body?: unknown, successMsg?: string) => {
    setBusy(key);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setBanner({ ok: false, text: json.error || `HTTP ${res.status}` });
        return null;
      }
      if (successMsg) setBanner({ ok: true, text: successMsg });
      await Promise.all([loadData(), onRefreshState()]);
      return json;
    } finally {
      setBusy(null);
    }
  };

  const toggleMatrixCell = async (
    ag: Agent,
    field: keyof AgentResponsibilityPermissions,
    currentVal: boolean
  ) => {
    setBusy(`matrix-${ag.id}-${field}`);
    try {
      const res = await fetch(`/api/batch09/agents/${ag.id}/matrix`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: !currentVal }),
      });
      if (res.ok) {
        await Promise.all([loadData(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Ágens-szerepkörök, Csapatok & Együttműködés')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              'Szerepkör- és csapat-sablonok, vitafórum, hangnem, felelősségi mátrix, biztonságos átadás és sandbox teszt'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {tx('Frissítés')}
        </button>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-lg border text-xs ${
            banner.ok
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* F231 & F232: Role Templates + 1-click Team Templates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx('Szerepkör Sablonok (F231)')}
            </h3>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {data?.agentRoleTemplates?.length ?? 0} {tx('sablon')}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={selectedTplKey}
              onChange={(e) => setSelectedTplKey(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              {(data?.agentRoleTemplates || []).map((tpl) => (
                <option key={tpl.id} value={tpl.key}>
                  {tpl.name} · {tpl.roleTitle}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={customAgentName}
              onChange={(e) => setCustomAgentName(e.target.value)}
              placeholder={tx('Egyéni név (opcionális)')}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={busy === 'inst-role'}
              onClick={() =>
                void runPost(
                  'inst-role',
                  '/api/batch09/agents/instantiate-role',
                  { templateIdOrKey: selectedTplKey, customName: customAgentName },
                  tx('Új ágens létrehozva a szerepkör sablonból.')
                )
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              {tx('Ágens Indítása')}
            </button>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {tx('Saját szerepkör sablon mentése')}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                placeholder={tx('Sablon neve (pl. Pénzügyi Ellenőr)')}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
              />
              <input
                type="text"
                value={newRoleTitle}
                onChange={(e) => setNewRoleTitle(e.target.value)}
                placeholder={tx('Szerepkör leírás')}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newRolePrompt}
                onChange={(e) => setNewRolePrompt(e.target.value)}
                placeholder={tx('Alap rendszerutasítás...')}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
              />
              <button
                type="button"
                disabled={
                  busy === 'save-role' ||
                  !newRoleName.trim() ||
                  !newRoleTitle.trim() ||
                  !newRolePrompt.trim()
                }
                onClick={async () => {
                  const res = await runPost(
                    'save-role',
                    '/api/batch09/agents/role-templates',
                    {
                      name: newRoleName,
                      roleTitle: newRoleTitle,
                      defaultSystemPrompt: newRolePrompt,
                    },
                    tx('Egyéni szerepkör sablon elmentve.')
                  );
                  if (res) {
                    setNewRoleName('');
                    setNewRoleTitle('');
                    setNewRolePrompt('');
                  }
                }}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {tx('Sablon Mentése')}
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {tx('Előre Konfigurált Csapat-Sablonok (F232)')}
          </h3>
          <div className="space-y-2.5">
            {(data?.agentTeamTemplates || []).map((team) => (
              <div
                key={team.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {team.name}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    {team.description}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {team.members.map((m) => `${m.name} (${m.roleTitle})`).join(' · ')}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy === `team-${team.id}`}
                  onClick={() =>
                    void runPost(
                      `team-${team.id}`,
                      '/api/batch09/agents/spawn-team',
                      { templateId: team.id },
                      tx('Csapat ágensei egy kattintással létrehozva.')
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Csapat Indítása')}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* F235 & F236: Agent Performance Cards + Responsibility Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {tx('Ágens Teljesítménykártyák (F235)')}
          </h3>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {(data?.agentPerformanceCards || []).map((card) => (
              <div
                key={card.agentId}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {card.agentName}
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {card.successRatePct}% {tx('siker')}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {card.role} · {tx('Futások')}: {card.totalRuns} · {card.avgLatencyMs}ms · $
                  {card.dailySpendUsd.toFixed(4)}
                  {card.benchmarkScore !== null ? ` · Bench: ${card.benchmarkScore}%` : ''}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Shield className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              {tx('Felelősségi és Jogosultsági Mátrix (F236)')}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-medium">{tx('Ágens')}</th>
                  <th className="py-2 px-2 font-medium">{tx('Memória Írás')}</th>
                  <th className="py-2 px-2 font-medium">{tx('Web')}</th>
                  <th className="py-2 px-2 font-medium">MCP</th>
                  <th className="py-2 px-2 font-medium">Host Exec</th>
                  <th className="py-2 px-2 font-medium">{tx('Külső Írás')}</th>
                  <th className="py-2 px-2 font-medium">PII</th>
                </tr>
              </thead>
              <tbody>
                {agents.slice(0, 12).map((ag) => {
                  const m: AgentResponsibilityPermissions = ag.responsibilityMatrix || {
                    memoryRead: true,
                    memoryWrite: true,
                    webSearch: ag.webSearchEnabled,
                    mcpCall: true,
                    hostExec: ag.hostExecutionEnabled,
                    externalWrite: false,
                    piiAccess: false,
                  };
                  const cells: Array<{ key: keyof AgentResponsibilityPermissions; val: boolean }> =
                    [
                      { key: 'memoryWrite', val: m.memoryWrite },
                      { key: 'webSearch', val: m.webSearch },
                      { key: 'mcpCall', val: m.mcpCall },
                      { key: 'hostExec', val: m.hostExec },
                      { key: 'externalWrite', val: m.externalWrite },
                      { key: 'piiAccess', val: m.piiAccess },
                    ];
                  return (
                    <tr key={ag.id} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="py-2 pr-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {ag.name}
                      </td>
                      {cells.map((cell) => (
                        <td key={cell.key} className="py-2 px-2">
                          <button
                            type="button"
                            disabled={Boolean(ag.isSupervisor && cell.key === 'hostExec')}
                            onClick={() => void toggleMatrixCell(ag, cell.key, cell.val)}
                            className={`px-2 py-0.5 text-[11px] font-mono rounded border ${
                              cell.val
                                ? 'bg-slate-900 text-white border-slate-900 dark:bg-emerald-700 dark:border-emerald-700'
                                : 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800 dark:border-slate-700'
                            }`}
                          >
                            {cell.val ? 'ON' : 'OFF'}
                          </button>
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* F233 Debate Mode & F234 Tone Profiles */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Ágens Vitafórum (Pro / Contra / Bíró — F233)')}
          </h3>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={debateTopic}
              onChange={(e) => setDebateTopic(e.target.value)}
              placeholder={tx('Vitatéma (pl. Álljunk át éjszakai lokális Ollama modellekre?)')}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={busy === 'debate' || !debateTopic.trim()}
              onClick={async () => {
                const res = await runPost(
                  'debate',
                  '/api/batch09/agents/debate',
                  { topic: debateTopic, proAgentId, contraAgentId, judgeAgentId },
                  tx('Ágens-vita lezárva bírói döntéssel.')
                );
                if (res) setDebateTopic('');
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {tx('Vita Indítása')}
            </button>
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-2 text-xs">
            <select
              value={proAgentId}
              onChange={(e) => setProAgentId(e.target.value)}
              className="w-full min-w-0 px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  Pro: {a.name}
                </option>
              ))}
            </select>
            <select
              value={contraAgentId}
              onChange={(e) => setContraAgentId(e.target.value)}
              className="w-full min-w-0 px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  Contra: {a.name}
                </option>
              ))}
            </select>
            <select
              value={judgeAgentId}
              onChange={(e) => setJudgeAgentId(e.target.value)}
              className="w-full min-w-0 px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {tx('Bíró')}: {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {(data?.agentDebateSessions || []).slice(0, 4).map((deb) => (
              <div
                key={deb.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs space-y-1"
              >
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {deb.topic} ·{' '}
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">
                    {deb.winningSide.toUpperCase()} ({deb.confidencePct}%)
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  {deb.proArgument}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  {deb.contraArgument}
                </div>
                <div className="text-[11px] font-medium text-slate-800 dark:text-slate-200">
                  {deb.judgeVerdict}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Hangnem és Stílus-profilok (F234)')}
          </h3>
          <div className="flex flex-wrap gap-2 text-xs">
            <select
              value={toneAgentId}
              onChange={(e) => setToneAgentId(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              value={toneProfileId}
              onChange={(e) => setToneProfileId(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              {(data?.agentToneProfiles || []).map((tp) => (
                <option key={tp.id} value={tp.id}>
                  {tp.name} ({tp.conciseness})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy === 'bind-tone'}
              onClick={() =>
                void runPost(
                  'bind-tone',
                  `/api/batch09/agents/${toneAgentId}/bind-tone`,
                  { toneProfileId },
                  tx('Hangnem-profil hozzárendelve az ágenshez.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {tx('Hozzárendelés')}
            </button>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
            <input
              type="text"
              value={newToneName}
              onChange={(e) => setNewToneName(e.target.value)}
              placeholder={tx('Új stílus neve')}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              value={newToneGuide}
              onChange={(e) => setNewToneGuide(e.target.value)}
              placeholder={tx('Stílus-útmutató...')}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={busy === 'new-tone' || !newToneName.trim() || !newToneGuide.trim()}
              onClick={async () => {
                const res = await runPost(
                  'new-tone',
                  '/api/batch09/agents/tone-profiles',
                  { name: newToneName, styleGuidance: newToneGuide },
                  tx('Új hangnem-profil létrehozva.')
                );
                if (res) {
                  setNewToneName('');
                  setNewToneGuide('');
                }
              }}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {tx('Profil Létrehozása')}
            </button>
          </div>
        </div>
      </div>

      {/* F237 Handoff Protocol & F238 Sandbox Testing */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ArrowRightLeft className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Strukturált Ágens-Átadási Protokoll (F237)')}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <select
              value={handoffFromId}
              onChange={(e) => setHandoffFromId(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {tx('Küldő')}: {a.name}
                </option>
              ))}
            </select>
            <select
              value={handoffToId}
              onChange={(e) => setHandoffToId(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {tx('Fogadó')}: {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={handoffTitle}
              onChange={(e) => setHandoffTitle(e.target.value)}
              placeholder={tx('Feladat címe')}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              value={handoffObjective}
              onChange={(e) => setHandoffObjective(e.target.value)}
              placeholder={tx('Célkitűzés')}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={handoffInputs}
              onChange={(e) => setHandoffInputs(e.target.value)}
              placeholder={tx(
                'Átadott kontextus (a rendszer automatikusan maszkolja az esetleges titkokat)'
              )}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={busy === 'handoff' || !handoffTitle.trim() || !handoffObjective.trim()}
              onClick={async () => {
                const res = await runPost(
                  'handoff',
                  '/api/batch09/agents/handoffs',
                  {
                    fromAgentId: handoffFromId,
                    toAgentId: handoffToId,
                    taskTitle: handoffTitle,
                    objective: handoffObjective,
                    inputsSummary: handoffInputs,
                  },
                  tx('Átadási csomag létrehozva (titkok megtisztítva).')
                );
                if (res) {
                  setHandoffTitle('');
                  setHandoffObjective('');
                  setHandoffInputs('');
                }
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {tx('Átadás Küldése')}
            </button>
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {(data?.agentHandoffProtocols || []).slice(0, 5).map((h) => (
              <div
                key={h.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {h.fromAgentName} → {h.toAgentName}: {h.taskTitle}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {h.objective} · {tx('Maszkolt titok')}: {h.secretsRedactedCount} · {h.status}
                  </div>
                </div>
                {h.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() =>
                      void runPost(`hres-${h.id}`, `/api/batch09/agents/handoffs/${h.id}/resolve`, {
                        status: 'completed',
                      })
                    }
                    className="px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded hover:bg-white dark:hover:bg-slate-800"
                  >
                    {tx('Kész')}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Szimulált Sandbox Tesztkörnyezet (F238)')}
          </h3>
          <div className="flex flex-wrap gap-2 text-xs">
            <select
              value={sandboxAgentId}
              onChange={(e) => setSandboxAgentId(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={sandboxPrompt}
              onChange={(e) => setSandboxPrompt(e.target.value)}
              placeholder={tx('Teszt forgatókönyv (pl. Futtass systemctl restart parancsot)')}
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={busy === 'sandbox' || !sandboxPrompt.trim()}
              onClick={async () => {
                const res = await runPost(
                  'sandbox',
                  `/api/batch09/agents/${sandboxAgentId}/sandbox-test`,
                  { scenarioPrompt: sandboxPrompt },
                  tx('Sandbox dry-run teszt lefutott (éles állapot változatlan).')
                );
                if (res) setSandboxPrompt('');
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {tx('Dry-Run Teszt')}
            </button>
          </div>
          <div className="space-y-2 max-h-44 overflow-y-auto">
            {(data?.agentSandboxTestRuns || []).slice(0, 4).map((run) => (
              <div
                key={run.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs space-y-1"
              >
                <div className="flex justify-between gap-2 font-semibold">
                  <span>{run.agentName}</span>
                  <span
                    className={
                      run.overallPassed
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }
                  >
                    {run.overallPassed ? tx('MEGFELELT') : tx('BLOKKOLVA / FIGYELMEZTETÉS')} ·{' '}
                    {run.durationMs}ms
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  {run.policyChecks
                    .map((c) => `${c.check}: ${c.passed ? 'OK' : 'WARN'}`)
                    .join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* F239 Agent JSON Export/Import & F240 Whitelisted Community Template Import */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Download className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Ágens Export / Import JSON — Titkok Nélkül (F239)')}
          </h3>
          <div className="flex flex-wrap gap-2 text-xs">
            <select
              value={exportAgentId}
              onChange={(e) => setExportAgentId(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={async () => {
                const res = await fetch(`/api/batch09/agents/${exportAgentId}/export`);
                if (res.ok) {
                  const json = (await res.json()) as { bundle?: unknown };
                  setExportJsonText(JSON.stringify(json.bundle, null, 2));
                }
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {tx('Biztonságos Export')}
            </button>
          </div>
          {exportJsonText && (
            <textarea
              readOnly
              rows={4}
              value={exportJsonText}
              className="w-full px-2.5 py-1.5 text-[11px] font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
            />
          )}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <textarea
              rows={3}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              placeholder={tx('Illessz be NOVASWARM-AGENT-BUNDLE-V1 JSON csomagot...')}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={busy === 'imp-agent' || !importJsonText.trim()}
              onClick={async () => {
                const res = await runPost(
                  'imp-agent',
                  '/api/batch09/agents/import',
                  { bundle: importJsonText },
                  tx('Ágens importálva JSON csomagból (hostExec és titkok eltávolítva).')
                );
                if (res) setImportJsonText('');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Upload className="h-3.5 w-3.5" />
              {tx('Ágens Importálása')}
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Globe className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Közösségi Sablon Import — Csak Jóváhagyott Forrásból (F240)')}
          </h3>
          <div className="flex flex-wrap gap-2">
            <input
              type="url"
              value={communityUrl}
              onChange={(e) => setCommunityUrl(e.target.value)}
              placeholder="https://..."
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={busy === 'comm-imp' || !communityUrl.trim()}
              onClick={() =>
                void runPost(
                  'comm-imp',
                  '/api/batch09/agents/community-import',
                  { sourceUrl: communityUrl },
                  tx('Közösségi sablon ellenőrizve és importálva.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {tx('Ellenőrzött Import')}
            </button>
          </div>
          <div className="space-y-1.5 max-h-44 overflow-y-auto">
            {(data?.communityAgentTemplateSources || []).slice(0, 6).map((c) => (
              <div
                key={c.id}
                className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs"
              >
                <div className="font-mono text-[11px] truncate">{c.sourceUrl}</div>
                <div className="text-[11px] text-slate-500">
                  {c.status} · {c.note}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
