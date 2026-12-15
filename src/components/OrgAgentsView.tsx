import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  Gauge,
  GitBranch,
  Globe,
  Moon,
  Play,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Shield,
  Trash2,
} from 'lucide-react';
import type {
  Agent,
  AgentBenchmarkRun,
  FederationPeer,
  KanbanCard,
  LanguageCode,
  McpServer,
  NightShiftRun,
  ProviderId,
  VoiceReplyMode,
} from '../../shared/types';
import { useLocale } from '../locales/translations';
import { InfoHint } from './InfoHint';
import { CollapsibleSection } from './ui/SharedPrimitives';
import type { UiComplexityMode } from '../utils/uiPrefs';
import { OrgAgentsViewSection1 } from './OrgAgentsView/OrgAgentsViewSection1';

const AgentIntelligencePanel = lazy(() =>
  import('./AgentIntelligencePanel').then((m) => ({ default: m.AgentIntelligencePanel }))
);
const AgentRolesCollabPanel = lazy(() =>
  import('./AgentRolesCollabPanel').then((m) => ({ default: m.AgentRolesCollabPanel }))
);

interface Props {
  language?: LanguageCode;
  agents: Agent[];
  mcpServers: McpServer[];
  kanban: KanbanCard[];
  federationPeers: FederationPeer[];
  federationEnabled: boolean;
  agentBenchmarks?: AgentBenchmarkRun[];
  nightShiftRuns?: NightShiftRun[];
  requestedSubTab?: { id: string; nonce: number } | null;
  uiComplexityMode?: UiComplexityMode;
  onRefreshState: () => Promise<void>;
}

const AgentTreeNode: React.FC<{
  agent: Agent;
  allAgents: Agent[];
  mcpServers: McpServer[];
  depth: number;
  onToggle: (
    agent: Agent,
    field: 'active' | 'webSearchEnabled' | 'hostExecutionEnabled'
  ) => Promise<void>;
  onSavePolicy: (
    agentId: string,
    payload: {
      token: string;
      budget: number;
      voiceMode: VoiceReplyMode;
      allowedMcpIds: string[];
      activeHoursStart: number;
      activeHoursEnd: number;
      maxRunsPerHour: number;
      modelChain: string[];
    }
  ) => Promise<void>;
  onRunBenchmark: (agentId: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}> = ({
  agent,
  allAgents,
  mcpServers,
  depth,
  onToggle,
  onSavePolicy,
  onRunBenchmark,
  onDelete,
}) => {
  const { tx } = useLocale();
  const children = allAgents.filter((a) => a.parentAgentId === agent.id);
  const [editingBot, setEditingBot] = useState(false);
  const [tgToken, setTgToken] = useState('');
  const [budget, setBudget] = useState(agent.dailyBudgetUsd ?? 0);
  const [voiceMode, setVoiceMode] = useState<VoiceReplyMode>(agent.voiceReplyMode ?? 'off');
  const [allowedMcpIds, setAllowedMcpIds] = useState<string[]>(agent.allowedMcpIds || []);
  const [activeHoursStart, setActiveHoursStart] = useState<number>(agent.activeHoursStart ?? 0);
  const [activeHoursEnd, setActiveHoursEnd] = useState<number>(agent.activeHoursEnd ?? 23);
  const [maxRunsPerHour, setMaxRunsPerHour] = useState<number>(agent.maxRunsPerHour ?? 60);
  const [chainText, setChainText] = useState<string>((agent.modelChain || []).join(', '));
  const [benchBusy, setBenchBusy] = useState(false);

  const toggleMcpId = (id: string) => {
    setAllowedMcpIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div
      className="space-y-2"
      style={{ marginInlineStart: depth > 0 ? `${Math.min(depth * 24, 96)}px` : '0px' }}
    >
      <div className="p-4 bg-white border border-slate-200 rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {agent.isSupervisor ? (
                <Shield className="h-4 w-4 text-slate-700" />
              ) : (
                <GitBranch className="h-4 w-4 text-slate-500" />
              )}
              <span className="text-sm font-semibold text-slate-900">{agent.name}</span>
              <span className="text-xs text-slate-500">· {agent.role}</span>
            </div>
            <div className="text-xs text-slate-500 font-mono tabular-nums">
              {agent.providerId} / {agent.modelId} {tx('· Mélység:')} {depth}{' '}
              {tx('· Napi költés: $')}
              {(agent.dailySpendUsd ?? 0).toFixed(4)}
              {agent.dailyBudgetUsd ? ` / $${agent.dailyBudgetUsd.toFixed(2)}` : ''}
              {agent.telegramHasToken ? tx(' · Dedikált TG Bot') : ''}
              {typeof agent.benchmarkScore === 'number'
                ? tx(' · Benchmark: {0}%', agent.benchmarkScore)
                : ''}
              {agent.allowedMcpIds && agent.allowedMcpIds.length > 0
                ? ` · MCP:${agent.allowedMcpIds.length}`
                : tx(' · MCP:Mind')}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggle(agent, 'webSearchEnabled')}
              className={`px-2.5 py-1 text-xs rounded border whitespace-nowrap shrink-0 ${
                agent.webSearchEnabled
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              Web: {agent.webSearchEnabled ? tx('Aktív') : tx('Inaktív')}
            </button>
            <button
              type="button"
              onClick={() => onToggle(agent, 'hostExecutionEnabled')}
              className={`px-2.5 py-1 text-xs rounded border whitespace-nowrap shrink-0 ${
                agent.hostExecutionEnabled
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              Host: {agent.hostExecutionEnabled ? tx('Aktív') : tx('Inaktív')}
            </button>
            {!agent.isSupervisor && (
              <>
                <button
                  type="button"
                  disabled={benchBusy}
                  onClick={async () => {
                    setBenchBusy(true);
                    try {
                      await onRunBenchmark(agent.id);
                    } finally {
                      setBenchBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-slate-300 text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Gauge className="h-3.5 w-3.5" />
                  {benchBusy ? `${tx('Futtatás')}...` : 'Benchmark'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingBot((v) => !v)}
                  className="px-2.5 py-1 text-xs rounded border border-slate-300 text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {tx('Bot, MCP & Ütemezés')}
                </button>
                <button
                  type="button"
                  onClick={() => onToggle(agent, 'active')}
                  className={`px-2.5 py-1 text-xs rounded border whitespace-nowrap shrink-0 ${
                    agent.active
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {agent.active ? tx('Aktív') : tx('Inaktív')}
                </button>
                <button
                  type="button"
                  aria-label={tx('Ágens törlése: {0}', agent.name)}
                  onClick={() => onDelete(agent.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {editingBot && (
          <div className="pt-3 border-t border-slate-100 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="password"
                value={tgToken}
                onChange={(e) => setTgToken(e.target.value)}
                placeholder={
                  agent.telegramHasToken
                    ? tx('Új Telegram Bot Token...')
                    : tx('Dedikált Telegram Bot Token')
                }
                className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded"
              />
              <input
                type="number"
                step="0.2"
                min="0"
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                placeholder={tx('Napi limit ($)')}
                title={tx('Ágens napi USD limit (0 = globális)')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded"
              />
              <select
                value={voiceMode}
                onChange={(e) => setVoiceMode(e.target.value as VoiceReplyMode)}
                className="px-2 py-1.5 border border-slate-300 rounded bg-white"
              >
                <option value="off">{tx('Hangválasz: Ki')}</option>
                <option value="on_voice">{tx('Hangra hang')}</option>
                <option value="always">{tx('Mindig hang')}</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500 block">
                  {tx('Aktív óra kezdete (0-23)')}
                </span>
                <input
                  type="number"
                  min="0"
                  max="23"
                  value={activeHoursStart}
                  onChange={(e) => setActiveHoursStart(Number(e.target.value))}
                  className="w-full px-2 py-1 font-mono border border-slate-300 rounded"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500 block">
                  {tx('Aktív óra vége (0-23)')}
                </span>
                <input
                  type="number"
                  min="0"
                  max="23"
                  value={activeHoursEnd}
                  onChange={(e) => setActiveHoursEnd(Number(e.target.value))}
                  className="w-full px-2 py-1 font-mono border border-slate-300 rounded"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500 block">{tx('Max futás / óra')}</span>
                <input
                  type="number"
                  min="0"
                  value={maxRunsPerHour}
                  onChange={(e) => setMaxRunsPerHour(Number(e.target.value))}
                  className="w-full px-2 py-1 font-mono border border-slate-300 rounded"
                />
              </label>
            </div>

            {mcpServers.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-slate-600">
                  {tx('MCP Jogosultsági Mátrix (üres = minden MCP engedélyezve):')}
                </div>
                <div className="flex flex-wrap gap-3">
                  {mcpServers.map((m) => (
                    <label key={m.id} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowedMcpIds.includes(m.id)}
                        onChange={() => toggleMcpId(m.id)}
                      />
                      <span>{m.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="text-[11px] text-slate-500 flex items-center gap-1.5 mb-1">
                <span>
                  {tx(
                    'Tartalék Modell Sorrend (vesszővel elválasztva, pl. openrouter:deepseek/deepseek-chat, ollama:qwen2.5:3b)'
                  )}
                </span>
                <InfoHint
                  label={tx('Tartalék modell sorrend')}
                  text={tx(
                    'Ha az elsődleges AI szolgáltató nem elérhető vagy drága, ebben a sorrendben próbálkozik a tartalék modellekkel.'
                  )}
                />
              </label>
              <input
                type="text"
                value={chainText}
                onChange={(e) => setChainText(e.target.value)}
                placeholder="provider:model, provider:model"
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded"
              />
            </div>

            <button
              type="button"
              onClick={async () => {
                await onSavePolicy(agent.id, {
                  token: tgToken,
                  budget,
                  voiceMode,
                  allowedMcpIds,
                  activeHoursStart,
                  activeHoursEnd,
                  maxRunsPerHour,
                  modelChain: chainText
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                });
                setTgToken('');
                setEditingBot(false);
              }}
              className="w-full px-3 py-1.5 bg-slate-900 text-white rounded font-medium"
            >
              {tx('Ágens Szabályok & Bot Mentése')}
            </button>
          </div>
        )}
      </div>

      {children.map((child) => (
        <AgentTreeNode
          key={child.id}
          agent={child}
          allAgents={allAgents}
          mcpServers={mcpServers}
          depth={depth + 1}
          onToggle={onToggle}
          onSavePolicy={onSavePolicy}
          onRunBenchmark={onRunBenchmark}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
};

export const OrgAgentsView: React.FC<Props> = ({
  agents,
  mcpServers,
  kanban,
  federationPeers,
  federationEnabled,
  agentBenchmarks = [],
  nightShiftRuns = [],
  requestedSubTab,
  uiComplexityMode = 'simple',
  onRefreshState,
}) => {
  const { t, tx, intlLocale } = useLocale();
  const [activeSubTab, setActiveSubTab] = useState<'org' | 'intelligence' | 'roles_collab'>('org');

  useEffect(() => {
    if (!requestedSubTab?.id) return;
    if (requestedSubTab.id === 'intelligence') {
      setActiveSubTab('intelligence');
    } else if (requestedSubTab.id === 'roles_collab') {
      setActiveSubTab('roles_collab');
    } else if (requestedSubTab.id === 'org') {
      setActiveSubTab('org');
    }
  }, [requestedSubTab]);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [parentAgentId, setParentAgentId] = useState<string>('');
  const [providerId, setProviderId] = useState<ProviderId>('gemini');
  const [modelId, setModelId] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [webSearchEnabled, setWebSearchEnabled] = useState(true);
  const [hostExecutionEnabled, setHostExecutionEnabled] = useState(true);
  const [nightBusy, setNightBusy] = useState(false);
  const [nightStatus, setNightStatus] = useState<string | null>(null);

  // Federation Peer form + Handoff + Memory Sync
  const [peerName, setPeerName] = useState('');
  const [peerUrl, setPeerUrl] = useState('');
  const [peerToken, setPeerToken] = useState('');
  const [fedAddress, setFedAddress] = useState('');
  const [fedContent, setFedContent] = useState('');
  const [handoffCardId, setHandoffCardId] = useState('');
  const [handoffPeerId, setHandoffPeerId] = useState('');
  const [fedReply, setFedReply] = useState<string | null>(null);

  const rootAgents = agents.filter((a) => !a.parentAgentId);
  const selectableParents = agents.filter((a) => !a.isSupervisor);
  const activeCards = kanban.filter((c) => !c.archived);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await fetch('/api/agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        role: role.trim() || tx('Specialista'),
        parentAgentId: parentAgentId || null,
        providerId,
        modelId,
        systemPrompt: systemPrompt.trim() || tx('Autonóm AI specialista ágens.'),
        webSearchEnabled,
        hostExecutionEnabled,
      }),
    });
    setName('');
    setRole('');
    setSystemPrompt('');
    await onRefreshState();
  };

  const handleToggle = async (
    agent: Agent,
    field: 'active' | 'webSearchEnabled' | 'hostExecutionEnabled'
  ) => {
    await fetch(`/api/agents/${agent.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: !agent[field] }),
    });
    await onRefreshState();
  };

  const handleSavePolicy = async (
    agentId: string,
    payload: {
      token: string;
      budget: number;
      voiceMode: VoiceReplyMode;
      allowedMcpIds: string[];
      activeHoursStart: number;
      activeHoursEnd: number;
      maxRunsPerHour: number;
      modelChain: string[];
    }
  ) => {
    await fetch(`/api/agents/${agentId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agentTelegramToken: payload.token.trim() || undefined,
        dailyBudgetUsd: payload.budget,
        voiceReplyMode: payload.voiceMode,
        allowedMcpIds: payload.allowedMcpIds,
        activeHoursStart: payload.activeHoursStart,
        activeHoursEnd: payload.activeHoursEnd,
        maxRunsPerHour: payload.maxRunsPerHour,
        modelChain: payload.modelChain,
      }),
    });
    await onRefreshState();
  };

  const handleRunBenchmark = async (agentId: string) => {
    await fetch(`/api/agents/${agentId}/benchmark`, { method: 'POST' });
    await onRefreshState();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/agents/${id}`, { method: 'DELETE' });
    await onRefreshState();
  };

  const handleAddPeer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!peerName.trim() || !peerUrl.trim()) return;
    await fetch('/api/federation/peers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: peerName, baseUrl: peerUrl, sharedToken: peerToken }),
    });
    setPeerName('');
    setPeerUrl('');
    setPeerToken('');
    await onRefreshState();
  };

  const handlePingPeer = async (id: string) => {
    await fetch(`/api/federation/peers/${id}/ping`, { method: 'POST' });
    await onRefreshState();
  };

  const handleSendFed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fedAddress.trim() || !fedContent.trim()) return;
    const res = await fetch('/api/federation/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: fedAddress.trim(), content: fedContent.trim() }),
    });
    const data = (await res.json()) as { reply?: string; error?: string };
    setFedReply(data.reply || data.error || tx('Elküldve'));
    await onRefreshState();
  };

  const handleKanbanHandoff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handoffCardId || !handoffPeerId) return;
    const res = await fetch('/api/federation/handoff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cardId: handoffCardId, peerId: handoffPeerId }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string; message?: string };
    setFedReply(
      data.message || data.error || (data.ok ? tx('Kanban feladat átadva.') : tx('Handoff hiba'))
    );
    await onRefreshState();
  };

  const handleSyncSharedMemory = async () => {
    const res = await fetch('/api/federation/memory-sync', { method: 'POST' });
    const data = (await res.json()) as { pushed?: number; peers?: number };
    setFedReply(
      tx(
        'Közös (shared) memóriák szinkronizálva: {0} bejegyzés -> {1} társ.',
        data.pushed ?? 0,
        data.peers ?? 0
      )
    );
    await onRefreshState();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 bg-white border border-slate-200 rounded-xl p-2">
        <button
          type="button"
          data-testid="agents-subtab-org"
          onClick={() => setActiveSubTab('org')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeSubTab === 'org' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {tx('Szervezet és Föderáció')}
        </button>
        <button
          type="button"
          data-testid="agents-subtab-intelligence"
          onClick={() => setActiveSubTab('intelligence')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeSubTab === 'intelligence'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {tx('Ágens-intelligencia és Tervezés')}
        </button>
        <button
          type="button"
          data-testid="agents-subtab-roles-collab"
          onClick={() => setActiveSubTab('roles_collab')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeSubTab === 'roles_collab'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {tx('Szerepkörök & Együttműködés')}
        </button>
      </div>

      <OrgAgentsViewSection1
        ctx={{
          activeCards,
          activeSubTab,
          agentBenchmarks,
          agents,
          fedAddress,
          fedContent,
          fedReply,
          federationEnabled,
          federationPeers,
          handleAddPeer,
          handleCreate,
          handleDelete,
          handleKanbanHandoff,
          handlePingPeer,
          handleRunBenchmark,
          handleSavePolicy,
          handleSendFed,
          handleSyncSharedMemory,
          handleToggle,
          handoffCardId,
          handoffPeerId,
          hostExecutionEnabled,
          intlLocale,
          mcpServers,
          modelId,
          name,
          nightBusy,
          nightShiftRuns,
          nightStatus,
          onRefreshState,
          parentAgentId,
          peerName,
          peerToken,
          peerUrl,
          providerId,
          role,
          rootAgents,
          selectableParents,
          setFedAddress,
          setFedContent,
          setHandoffCardId,
          setHandoffPeerId,
          setHostExecutionEnabled,
          setModelId,
          setName,
          setNightBusy,
          setNightStatus,
          setParentAgentId,
          setPeerName,
          setPeerToken,
          setPeerUrl,
          setProviderId,
          setRole,
          setSystemPrompt,
          setWebSearchEnabled,
          systemPrompt,
          t,
          tx,
          uiComplexityMode,
          webSearchEnabled,
        }}
      />
    </div>
  );
};
