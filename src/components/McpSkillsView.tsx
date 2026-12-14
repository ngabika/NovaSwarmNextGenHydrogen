import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Globe,
  KeyRound,
  Monitor,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Agent,
  ChannelConnector,
  ChannelConnectorType,
  LanguageCode,
  McpAuthType,
  McpPendingInstall,
  McpServer,
  McpTransport,
  PairingRequest,
  Settings,
  Skill,
} from '../../shared/types';
import { googleScopeShortName } from '../../shared/googleScopes';
import { useLocale } from '../locales/translations';
import { CollapsibleSection } from './ui/SharedPrimitives';
import type { UiComplexityMode } from '../utils/uiPrefs';

interface Props {
  language?: LanguageCode;
  mcpServers: McpServer[];
  mcpPendingInstalls?: McpPendingInstall[];
  skills: Skill[];
  channelConnectors: ChannelConnector[];
  pairingRequests: PairingRequest[];
  agents: Agent[];
  settings?: Settings;
  uiComplexityMode?: UiComplexityMode;
  onRefreshState: () => Promise<void>;
}

export const McpSkillsView: React.FC<Props> = ({
  mcpServers,
  mcpPendingInstalls = [],
  skills,
  channelConnectors,
  pairingRequests,
  agents,
  uiComplexityMode = 'simple',
  onRefreshState,
}) => {
  const { t, tx } = useLocale();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [credsForm, setCredsForm] = useState<Record<string, string>>({});
  const [mcpToolsMap, setMcpToolsMap] = useState<
    Record<
      string,
      { ok: boolean; tools: Array<{ name: string; description?: string }>; error?: string }
    >
  >({});

  // New MCP server form (HTTP or stdio M20)
  const [mcpName, setMcpName] = useState('');
  const [mcpTransport, setMcpTransport] = useState<McpTransport>('http');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpCommand, setMcpCommand] = useState('');
  const [mcpArgs, setMcpArgs] = useState('');
  const [mcpAuth, setMcpAuth] = useState<McpAuthType>('apikey');
  const [mcpFormMsg, setMcpFormMsg] = useState<{
    ok: boolean;
    pending?: boolean;
    text: string;
  } | null>(null);

  // External Catalog Import
  const [catalogUrl, setCatalogUrl] = useState('');
  const [catalogItems, setCatalogItems] = useState<
    Array<{
      name: string;
      description: string;
      endpointUrl: string;
      authType: McpAuthType;
      kind: 'mcp' | 'skill';
    }>
  >([]);
  const [catalogErr, setCatalogErr] = useState<string | null>(null);

  // Google OAuth info
  const [oauthMessage, setOauthMessage] = useState<string | null>(null);

  // Dynamic Skill creation & A2 Self-Improving Store + GitHub import (Ú60)
  const [skillName, setSkillName] = useState('');
  const [skillDesc, setSkillDesc] = useState('');
  const [skillWhenToUse, setSkillWhenToUse] = useState('');
  const [skillTags, setSkillTags] = useState('');
  const [skillCode, setSkillCode] = useState('console.log("Skill sandbox verification OK");');
  const [skillTestCode, setSkillTestCode] = useState('');
  const [pitfallDrafts, setPitfallDrafts] = useState<Record<string, string>>({});
  const [skillQuery, setSkillQuery] = useState('');
  const [skillSearchHits, setSkillSearchHits] = useState<Skill[] | null>(null);
  const [skillActionMsg, setSkillActionMsg] = useState<string | null>(null);
  const [editingSkillId, setEditingSkillId] = useState<string | null>(null);
  const [editSkillForm, setEditSkillForm] = useState<{
    description: string;
    whenToUse: string;
    tags: string;
    code: string;
  }>({ description: '', whenToUse: '', tags: '', code: '' });
  const [showImportJson, setShowImportJson] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [ghSkillUrl, setGhSkillUrl] = useState('');
  const [ghSkillMsg, setGhSkillMsg] = useState<string | null>(null);
  const [mcpDiscoveryQuery, setMcpDiscoveryQuery] = useState('');
  const [mcpRoiMsg, setMcpRoiMsg] = useState<string | null>(null);
  const [localCatalogPreview, setLocalCatalogPreview] = useState<
    Array<{
      name: string;
      description: string;
      endpointUrl: string;
      authType: McpAuthType;
      transport?: McpTransport;
      requestedPermissions?: string[];
      riskLevel?: string;
    }>
  >([]);

  // Multi-Channel Connectors & Bidirectional Polling (M18)
  const [chType, setChType] = useState<ChannelConnectorType>('discord');
  const [chName, setChName] = useState('');
  const [chWebhook, setChWebhook] = useState('');
  const [chSecret, setChSecret] = useState('');
  const [chAgentId, setChAgentId] = useState('');
  const [chStatusMsg, setChStatusMsg] = useState<string | null>(null);
  const [pollForm, setPollForm] = useState<
    Record<string, { channelId: string; botToken: string; enabled: boolean }>
  >({});

  // Web Search & Headless Browser Inspector (Ú1, Ú2)
  const [webQuery, setWebQuery] = useState('');
  const [webResults, setWebResults] = useState<
    Array<{ title: string; url: string; snippet: string }>
  >([]);
  const [webSearchProvider, setWebSearchProvider] = useState<string | null>(null);
  const [browserInfo, setBrowserInfo] = useState<{
    available: boolean;
    binary: string | null;
  } | null>(null);
  const [browserUrl, setBrowserUrl] = useState('https://example.com');
  const [browserOut, setBrowserOut] = useState<{
    title?: string;
    textPreview?: string;
    text?: string;
    screenshotBase64?: string;
    error?: string;
  } | null>(null);
  const [browserBusy, setBrowserBusy] = useState(false);

  useEffect(() => {
    void fetch('/api/browser/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { available: boolean; binary: string | null } | null) => {
        if (d) setBrowserInfo(d);
      })
      .catch(() => {});
  }, []);

  const workerAgents = agents.filter((a) => !a.isSupervisor);
  const pendingPairings = pairingRequests.filter((p) => p.status === 'pending');

  const handleSaveMcpCreds = async (id: string) => {
    await fetch(`/api/mcp/${id}/credentials`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credsForm),
    });
    setCredsForm({});
    await onRefreshState();
  };

  const handleTestMcp = async (id: string) => {
    await fetch(`/api/mcp/${id}/test`, { method: 'POST' });
    await onRefreshState();
  };

  const handleListMcpTools = async (id: string) => {
    const res = await fetch(`/api/mcp/${id}/tools`);
    const data = (await res.json()) as {
      tools?: Array<{ name: string; description?: string }>;
      error?: string;
    };
    setMcpToolsMap((prev) => ({
      ...prev,
      [id]: {
        ok: res.ok,
        tools: data.tools || [],
        error: data.error,
      },
    }));
  };

  const handleRegisterMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcpName.trim()) return;
    if (mcpTransport === 'http' && !mcpUrl.trim()) return;
    if (mcpTransport === 'stdio' && !mcpCommand.trim()) return;
    setMcpFormMsg(null);
    const res = await fetch('/api/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: mcpName.trim(),
        transport: mcpTransport,
        endpointUrl: mcpTransport === 'http' ? mcpUrl.trim() : `stdio://${mcpCommand.trim()}`,
        command: mcpTransport === 'stdio' ? mcpCommand.trim() : undefined,
        args: mcpTransport === 'stdio' ? mcpArgs.trim() : undefined,
        authType: mcpTransport === 'stdio' ? 'none' : mcpAuth,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      requiresApproval?: boolean;
      error?: string;
    };
    if (res.status === 202 && data.requiresApproval) {
      setMcpFormMsg({
        ok: true,
        pending: true,
        text: tx('MCP szerver jóváhagyási várólistára került'),
      });
    } else if (!res.ok) {
      setMcpFormMsg({
        ok: false,
        text: data.error || tx('MCP regisztráció sikertelen'),
      });
      return;
    } else {
      setMcpFormMsg({
        ok: true,
        text: tx('MCP szerver hozzáadva'),
      });
    }
    setMcpName('');
    setMcpUrl('');
    setMcpCommand('');
    setMcpArgs('');
    await onRefreshState();
  };

  const handleImportCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatalogErr(null);
    const res = await fetch('/api/mcp/import-catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ catalogUrl }),
    });
    const data = (await res.json()) as { items?: typeof catalogItems; error?: string };
    if (!res.ok) {
      setCatalogErr(data.error || tx('Import sikertelen'));
      return;
    }
    setCatalogItems(data.items || []);
  };

  const handleGoogleOAuth = async () => {
    const res = await fetch('/api/mcp/google-oauth-url');
    const data = (await res.json()) as { configured: boolean; url: string | null; reason?: string };
    if (data.configured && data.url) {
      window.location.href = data.url;
    } else {
      setOauthMessage(data.reason || t('notConnected'));
    }
  };

  const handleCreateSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillName.trim() || !skillCode.trim()) return;
    await fetch('/api/skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: skillName,
        description: skillDesc,
        whenToUse: skillWhenToUse.trim() || undefined,
        tags: skillTags
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        code: skillCode,
        testCode: skillTestCode.trim() || undefined,
      }),
    });
    setSkillName('');
    setSkillDesc('');
    setSkillWhenToUse('');
    setSkillTags('');
    setSkillTestCode('');
    await onRefreshState();
  };

  const handleRunSkillSelfTest = async (skillId: string) => {
    await fetch(`/api/skills/${skillId}/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    await onRefreshState();
  };

  const handleSearchSkills = async (q: string) => {
    setSkillQuery(q);
    if (!q.trim()) {
      setSkillSearchHits(null);
      return;
    }
    const r = await fetch(`/api/skills/search?q=${encodeURIComponent(q.trim())}`);
    if (r.ok) {
      const d = (await r.json()) as { skills?: Skill[] };
      setSkillSearchHits(d.skills || []);
    }
  };

  const handleSandboxRunSkill = async (skill: Skill) => {
    setSkillActionMsg(null);
    const r = await fetch(`/api/skills/${encodeURIComponent(skill.id)}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: skill.exampleInput || '' }),
    });
    const d = (await r.json().catch(() => ({}))) as {
      ok?: boolean;
      output?: string;
      error?: string;
    };
    setSkillActionMsg(tx('Skill futtatva: {0}', d.ok ? d.output || 'OK' : d.error || 'ERR'));
    await onRefreshState();
  };

  const handleSaveSkillEdit = async (skillId: string) => {
    await fetch(`/api/skills/${encodeURIComponent(skillId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: editSkillForm.description,
        whenToUse: editSkillForm.whenToUse,
        tags: editSkillForm.tags
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        code: editSkillForm.code,
      }),
    });
    setEditingSkillId(null);
    await onRefreshState();
  };

  const handleDeleteSkill = async (skillId: string) => {
    await fetch(`/api/skills/${encodeURIComponent(skillId)}`, { method: 'DELETE' });
    await onRefreshState();
  };

  const handleExportSkills = async () => {
    const r = await fetch('/api/skills/export');
    if (!r.ok) return;
    const jsonText = await r.text();
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'novaswarm-skills.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSkills = async () => {
    try {
      const parsed = JSON.parse(importJsonText);
      const r = await fetch('/api/skills/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Array.isArray(parsed) ? { skills: parsed } : parsed),
      });
      const d = (await r.json()) as { importedCount?: number; error?: string };
      if (r.ok) {
        setSkillActionMsg(tx('Import kész: {0} új skill.', d.importedCount ?? 0));
        setImportJsonText('');
        setShowImportJson(false);
        await onRefreshState();
      } else {
        setSkillActionMsg(d.error || tx('Import sikertelen'));
      }
    } catch {
      setSkillActionMsg(tx('Érvénytelen JSON'));
    }
  };

  const handleUninstallMcp = async (id: string) => {
    await fetch(`/api/mcp/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await onRefreshState();
  };

  const handleResolvePendingMcp = async (id: string, decision: 'approved' | 'rejected') => {
    await fetch(`/api/mcp/pending/${encodeURIComponent(id)}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, autoTest: decision === 'approved' }),
    });
    await onRefreshState();
  };

  const handleLoadLocalCatalog = async () => {
    const r = await fetch('/api/mcp/catalog');
    if (r.ok) {
      const d = (await r.json()) as { items?: typeof localCatalogPreview };
      setLocalCatalogPreview(d.items || []);
    }
  };

  const handleEvaluateMcpRoi = async () => {
    setMcpRoiMsg(tx('MCP ROI kiértékelés fut...'));
    const res = await fetch('/api/mcp/evaluate-roi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        capabilityQuery: mcpDiscoveryQuery.trim() || undefined,
        catalogUrl: catalogUrl.trim() || undefined,
      }),
    });
    const data = (await res.json()) as {
      evaluations?: Array<{ name: string; roiVerdict: string }>;
      newlyInstalled?: Array<{ name: string }>;
      disabledLowValueIds?: string[];
      error?: string;
    };
    if (!res.ok) {
      setMcpRoiMsg(data.error || tx('Hiba az MCP ROI értékelésnél.'));
    } else {
      const inst = data.newlyInstalled?.length
        ? tx(' · Új telepítés: {0}', data.newlyInstalled.map((x) => x.name).join(', '))
        : '';
      const dis = data.disabledLowValueIds?.length
        ? tx(' · Letiltva: {0}', data.disabledLowValueIds.length)
        : '';
      setMcpRoiMsg(tx('Kiértékelve ({0} szerver){1}{2}', data.evaluations?.length ?? 0, inst, dis));
      await onRefreshState();
    }
  };

  const handleAddPitfall = async (skillId: string) => {
    const text = (pitfallDrafts[skillId] || '').trim();
    if (!text) return;
    await fetch(`/api/skills/${skillId}/pitfalls`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pitfall: text }),
    });
    setPitfallDrafts((prev) => ({ ...prev, [skillId]: '' }));
    await onRefreshState();
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chName.trim() || !chWebhook.trim()) return;
    setChStatusMsg(null);
    await fetch('/api/channels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: chType,
        name: chName.trim(),
        webhookUrl: chWebhook.trim(),
        secret: chSecret.trim() || undefined,
        defaultAgentId: chAgentId || null,
      }),
    });
    setChName('');
    setChWebhook('');
    setChSecret('');
    await onRefreshState();
  };

  const handleSaveChannelPolling = async (connector: ChannelConnector) => {
    const draft = pollForm[connector.id] || {
      channelId: connector.channelId || '',
      botToken: '',
      enabled: !connector.pollingEnabled,
    };
    await fetch(`/api/channels/${connector.id}/polling`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pollingEnabled: draft.enabled,
        channelId: draft.channelId.trim() || undefined,
        botToken: draft.botToken.trim() || undefined,
      }),
    });
    setChStatusMsg(tx('{0} kétirányú polling frissítve.', connector.name));
    await onRefreshState();
  };

  const handlePollChannelsNow = async () => {
    const res = await fetch('/api/channels/poll', { method: 'POST' });
    const data = (await res.json()) as { checked?: number; ingested?: number };
    setChStatusMsg(
      tx('Csatornák lekérdezve ({0} aktív, {1} új üzenet).', data.checked ?? 0, data.ingested ?? 0)
    );
    await onRefreshState();
  };

  const handleTestChannel = async (id: string) => {
    setChStatusMsg(null);
    const res = await fetch(`/api/channels/${id}/test`, { method: 'POST' });
    const data = (await res.json()) as { sent: boolean; reason?: string };
    setChStatusMsg(
      data.sent
        ? tx('Tesztüzenet elküldve.')
        : tx('Teszt sikertelen: {0}', data.reason || tx('hiba'))
    );
    await onRefreshState();
  };

  const handleDeleteChannel = async (id: string) => {
    await fetch(`/api/channels/${id}`, { method: 'DELETE' });
    await onRefreshState();
  };

  const handleResolvePairing = async (id: string, decision: 'approved' | 'rejected') => {
    await fetch(`/api/pairing/${id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    });
    await onRefreshState();
  };

  const handleWebSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!webQuery.trim()) return;
    const res = await fetch('/api/web/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: webQuery.trim(), maxResults: 5 }),
    });
    const data = (await res.json()) as {
      provider?: string;
      results?: Array<{ title: string; url: string; snippet: string }>;
    };
    setWebSearchProvider(data.provider || null);
    setWebResults(data.results || []);
  };

  const handleBrowserAction = async (action: 'inspect' | 'screenshot') => {
    if (!browserUrl.trim()) return;
    setBrowserBusy(true);
    setBrowserOut(null);
    try {
      const res = await fetch('/api/browser/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: browserUrl.trim(), action }),
      });
      const data = (await res.json()) as {
        title?: string;
        textPreview?: string;
        text?: string;
        screenshotBase64?: string;
        error?: string;
      };
      setBrowserOut(data);
    } finally {
      setBrowserBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* MCP Servers List (HTTP + stdio) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">{t('mcpServersTitle')}</h2>

          <div className="space-y-3">
            {mcpServers.map((srv) => {
              const isExpanded = expandedId === srv.id;
              return (
                <div key={srv.id} className="border border-slate-200 rounded-lg p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900">{srv.name}</div>
                      <div className="text-xs text-slate-500 font-mono truncate">
                        {srv.transport === 'stdio'
                          ? `stdio: ${srv.command} ${(srv.args || []).join(' ')}`
                          : srv.endpointUrl}{' '}
                        · {srv.authType} · {tx('Állapot:')}{' '}
                        <span
                          className={
                            srv.status === 'connected'
                              ? 'text-emerald-700 font-semibold'
                              : srv.status === 'error' || srv.status === 'disconnected'
                                ? 'text-red-700 font-semibold'
                                : 'text-amber-700 font-semibold'
                          }
                        >
                          {srv.status === 'not_configured' ? t('notConnected') : srv.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 mt-1">{srv.lastCheckMessage}</div>
                      {srv.isGoogleWorkspace && srv.googleReauthRequired && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Hiányzó Google engedély:{' '}
                            {(srv.googleMissingScopes || []).map(googleScopeShortName).join(', ')}.
                            A Drive keresés és a naptárírás újraengedélyezés nélkül nem működik.
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleGoogleOAuth()}
                            className="px-2.5 py-1 text-xs font-semibold bg-amber-600 text-white rounded-md hover:bg-amber-700 whitespace-nowrap"
                          >
                            Újraengedélyezés (Google OAuth2)
                          </button>
                        </div>
                      )}
                      {(srv.sourceType || srv.riskLevel || srv.requestedPermissions?.length) && (
                        <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-mono text-slate-500">
                          {srv.sourceType && (
                            <span>
                              {tx('Forrás:')} {srv.sourceType}
                            </span>
                          )}
                          {srv.riskLevel && (
                            <span>
                              · {tx('Kockázat:')} {srv.riskLevel}
                            </span>
                          )}
                          {srv.requestedPermissions && srv.requestedPermissions.length > 0 && (
                            <span>
                              · {tx('Engedélyek:')} {srv.requestedPermissions.join(', ')}
                            </span>
                          )}
                        </div>
                      )}
                      {(srv.metrics || srv.roiNote) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                          {srv.roiVerdict && (
                            <span
                              className={`px-1.5 py-0.5 rounded font-mono font-semibold ${
                                srv.roiVerdict === 'worth_it'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : srv.roiVerdict === 'low_value'
                                    ? 'bg-red-50 text-red-700 border border-red-200'
                                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              ROI:{' '}
                              {srv.roiVerdict === 'worth_it'
                                ? tx('MEGÉRI')
                                : srv.roiVerdict === 'low_value'
                                  ? tx('ALACSONY')
                                  : tx('TESZTELENDŐ')}
                            </span>
                          )}
                          {srv.metrics && (
                            <span className="font-mono text-slate-500 tabular-nums">
                              {tx('Hívások:')} {srv.metrics.successCalls}/{srv.metrics.totalCalls}{' '}
                              {tx('· Átlag:')} {srv.metrics.avgLatencyMs}ms
                            </span>
                          )}
                          {srv.roiNote && <span className="text-slate-600">{srv.roiNote}</span>}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {srv.isGoogleWorkspace && (
                        <button
                          type="button"
                          onClick={() => void handleGoogleOAuth()}
                          className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          Google OAuth2
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleTestMcp(srv.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        <Play className="h-3 w-3" />
                        {t('testConnection')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleListMcpTools(srv.id)}
                        className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        {t('mcpListToolsBtn')}
                      </button>
                      <button
                        type="button"
                        aria-label={tx('Hitelesítési panel váltása: {0}', srv.name)}
                        onClick={() => setExpandedId(isExpanded ? null : srv.id)}
                        className="p-1.5 border border-slate-200 rounded-md hover:bg-slate-50"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={tx('MCP eltávolítása: {0}', srv.name)}
                        onClick={() => void handleUninstallMcp(srv.id)}
                        className="p-1.5 border border-slate-200 rounded-md text-slate-400 hover:text-red-600 hover:border-red-200"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {mcpToolsMap[srv.id] && (
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-1">
                      {!mcpToolsMap[srv.id].ok ? (
                        <div className="text-red-700 font-mono">
                          {tx('Eszköz lekérés sikertelen:')} {mcpToolsMap[srv.id].error}
                        </div>
                      ) : mcpToolsMap[srv.id].tools.length === 0 ? (
                        <div className="text-slate-500 font-mono">
                          {tx('0 MCP eszköz érhető el.')}
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="font-semibold text-slate-700">
                            {tx('Elérhető MCP eszközök (')}
                            {mcpToolsMap[srv.id].tools.length}):
                          </div>
                          {mcpToolsMap[srv.id].tools.map((tool) => (
                            <div key={tool.name} className="font-mono text-[11px] text-slate-700">
                              • <span className="font-bold">{tool.name}</span>
                              {tool.description ? ` — ${tool.description}` : ''}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {isExpanded && (
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      {srv.authType === 'basic' && (
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder={tx('Felhasználónév')}
                            onChange={(e) =>
                              setCredsForm({ ...credsForm, username: e.target.value })
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                          />
                          <input
                            type="password"
                            placeholder={tx('Jelszó')}
                            onChange={(e) =>
                              setCredsForm({ ...credsForm, password: e.target.value })
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                          />
                        </div>
                      )}
                      {srv.authType === 'apikey' && (
                        <input
                          type="password"
                          placeholder={tx('API Kulcs (titkosítva tárolva)')}
                          onChange={(e) => setCredsForm({ ...credsForm, apiKey: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                        />
                      )}
                      {srv.authType === 'oauth2' && (
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="OAuth2 Client ID"
                            onChange={(e) =>
                              setCredsForm({ ...credsForm, clientId: e.target.value })
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                          />
                          <input
                            type="password"
                            placeholder="OAuth2 Access/Secret Token"
                            onChange={(e) =>
                              setCredsForm({ ...credsForm, accessToken: e.target.value })
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleSaveMcpCreds(srv.id)}
                        className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-white rounded"
                      >
                        {tx('Hitelesítési adatok mentése')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {oauthMessage && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
              {oauthMessage}
            </div>
          )}

          {/* Register New MCP (HTTP or stdio) */}
          <form onSubmit={handleRegisterMcp} className="pt-4 border-t border-slate-200 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={mcpName}
                onChange={(e) => setMcpName(e.target.value)}
                placeholder={tx('Új MCP neve')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <select
                value={mcpTransport}
                onChange={(e) => setMcpTransport(e.target.value as McpTransport)}
                aria-label={tx('MCP átvitel')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white font-mono"
              >
                <option value="http">HTTP / JSON-RPC</option>
                <option value="stdio">{tx('Lokális stdio')}</option>
              </select>
              {mcpTransport === 'http' ? (
                <>
                  <input
                    type="url"
                    value={mcpUrl}
                    onChange={(e) => setMcpUrl(e.target.value)}
                    placeholder="https://endpoint..."
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                  />
                  <select
                    value={mcpAuth}
                    onChange={(e) => setMcpAuth(e.target.value as McpAuthType)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                  >
                    <option value="none">{tx('Nincs auth')}</option>
                    <option value="apikey">{tx('API Kulcs')}</option>
                    <option value="basic">{tx('Felhasználó + Jelszó')}</option>
                    <option value="oauth2">OAuth2</option>
                  </select>
                </>
              ) : (
                <>
                  <input
                    type="text"
                    value={mcpCommand}
                    onChange={(e) => setMcpCommand(e.target.value)}
                    placeholder={tx('Parancs (pl. npx)')}
                    className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={mcpArgs}
                    onChange={(e) => setMcpArgs(e.target.value)}
                    placeholder={tx('Argok (pl. -y @mcp/server)')}
                    className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                  />
                </>
              )}
            </div>
            {mcpFormMsg && (
              <div
                className={`p-2.5 rounded border text-xs ${
                  !mcpFormMsg.ok
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : mcpFormMsg.pending
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                {mcpFormMsg.text}
              </div>
            )}
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
            >
              {t('mcpAddBtn')}
            </button>
          </form>
        </div>

        {/* Right: External Catalog & Dynamic Sandbox-Verified Skill Factory */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-slate-900">{t('mcpCatalogTitle')}</h3>
            <form onSubmit={handleImportCatalog} className="flex gap-2">
              <input
                type="url"
                value={catalogUrl}
                onChange={(e) => setCatalogUrl(e.target.value)}
                placeholder="https://.../catalog.json"
                className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                {t('mcpLoadBtn')}
              </button>
            </form>
            {catalogErr && <div className="text-xs text-red-700">{catalogErr}</div>}
            {catalogItems.map((item, idx) => (
              <div
                key={idx}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-xs font-semibold">{item.name}</div>
                  <div className="text-[11px] text-slate-500">{item.endpointUrl}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/mcp', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(item),
                    });
                    await onRefreshState();
                  }}
                  className="px-2.5 py-1 text-xs bg-slate-900 text-white rounded"
                >
                  {tx('Telepítés')}
                </button>
              </div>
            ))}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-700">
                  {t('mcpAutonomousDiscoveryTitle')}
                </div>
                <button
                  type="button"
                  onClick={() => void handleLoadLocalCatalog()}
                  className="px-2 py-1 text-[11px] border border-slate-300 rounded hover:bg-slate-50"
                >
                  {tx('Helyi MCP Katalógus')}
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={mcpDiscoveryQuery}
                  onChange={(e) => setMcpDiscoveryQuery(e.target.value)}
                  placeholder={t('mcpDiscoveryPlaceholder')}
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => void handleEvaluateMcpRoi()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t('mcpDiscoveryBtn')}
                </button>
              </div>
              {mcpRoiMsg && <div className="text-[11px] font-mono text-slate-700">{mcpRoiMsg}</div>}
              {localCatalogPreview.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pt-1">
                  {localCatalogPreview.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-2 bg-slate-50 border border-slate-200 rounded flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800">{item.name}</div>
                        <div className="text-slate-500 truncate">{item.description}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch('/api/mcp', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(item),
                          });
                          await onRefreshState();
                        }}
                        className="px-2 py-1 bg-slate-900 text-white rounded shrink-0"
                      >
                        {tx('Telepítés')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {mcpPendingInstalls.filter((p) => p.status === 'pending').length > 0 && (
                <div className="pt-2 border-t border-amber-200 space-y-2">
                  <div className="text-xs font-semibold text-amber-900">
                    {tx('Telepítés jóváhagyásra vár (Külső MCP):')}
                  </div>
                  {mcpPendingInstalls
                    .filter((p) => p.status === 'pending')
                    .map((pending) => (
                      <div
                        key={pending.id}
                        className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs space-y-1.5"
                      >
                        <div className="font-semibold text-amber-950">{pending.name}</div>
                        <div className="text-[11px] font-mono text-amber-900">
                          {tx('Forrás:')} {pending.sourceOrigin} · {tx('Kockázat:')}{' '}
                          {pending.riskLevel}
                          {pending.requestedPermissions.length > 0 &&
                            ` · ${tx('Engedélyek:')} ${pending.requestedPermissions.join(', ')}`}
                        </div>
                        <div className="text-[11px] text-amber-900">{pending.rationale}</div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleResolvePendingMcp(pending.id, 'approved')}
                            className="px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-medium"
                          >
                            {tx('Jóváhagyás és Telepítés')}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleResolvePendingMcp(pending.id, 'rejected')}
                            className="px-2.5 py-1 bg-white border border-amber-300 text-amber-900 rounded text-[11px]"
                          >
                            {tx('Elutasítás')}
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">{t('skillFactoryTitle')}</h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleExportSkills()}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-slate-300 rounded hover:bg-slate-50"
                >
                  <Download className="h-3 w-3" />
                  {tx('Export JSON')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowImportJson((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-slate-300 rounded hover:bg-slate-50"
                >
                  <Upload className="h-3 w-3" />
                  {tx('Import JSON')}
                </button>
              </div>
            </div>

            {showImportJson && (
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded space-y-2 text-xs">
                <textarea
                  rows={3}
                  value={importJsonText}
                  onChange={(e) => setImportJsonText(e.target.value)}
                  placeholder={tx('Illeszd be a Skill JSON csomagot...')}
                  className="w-full px-2.5 py-1.5 font-mono text-xs border border-slate-300 rounded bg-white"
                />
                <button
                  type="button"
                  onClick={() => void handleImportSkills()}
                  className="px-3 py-1 bg-slate-900 text-white rounded text-xs font-medium"
                >
                  {tx('Importálás')}
                </button>
              </div>
            )}

            <form onSubmit={handleCreateSkill} className="space-y-2">
              <input
                type="text"
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
                placeholder={tx('Skill neve')}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded"
              />
              <input
                type="text"
                value={skillDesc}
                onChange={(e) => setSkillDesc(e.target.value)}
                placeholder={tx('Rövid leírás')}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={skillWhenToUse}
                  onChange={(e) => setSkillWhenToUse(e.target.value)}
                  placeholder={tx('Mikor használd (whenToUse, opc.)')}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={skillTags}
                  onChange={(e) => setSkillTags(e.target.value)}
                  placeholder={tx('Címkék vesszővel (opc.)')}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded"
                />
              </div>
              <textarea
                rows={3}
                value={skillCode}
                onChange={(e) => setSkillCode(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <textarea
                rows={2}
                value={skillTestCode}
                onChange={(e) => setSkillTestCode(e.target.value)}
                placeholder={t('skillTestCodePlaceholder')}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <button
                type="submit"
                className="w-full px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                {t('skillCreateAndTestBtn')}
              </button>
            </form>

            {/* Ú60: GitHub Skill Import + Static Security Scan */}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                {t('skillGithubImportTitle')}
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={ghSkillUrl}
                  onChange={(e) => setGhSkillUrl(e.target.value)}
                  placeholder="https://raw.githubusercontent.com/.../skill.js"
                  className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!ghSkillUrl.trim()) return;
                    setGhSkillMsg(tx('Biztonsági ellenőrzés fut...'));
                    const r = await fetch('/api/skills/import-github', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ url: ghSkillUrl.trim() }),
                    });
                    const d = (await r.json()) as {
                      ok?: boolean;
                      findings?: string[];
                      error?: string;
                      skill?: { name: string };
                    };
                    if (!r.ok) {
                      setGhSkillMsg(
                        tx('ELUTASÍTVA: {0} {1}', d.error || '', (d.findings || []).join(' | '))
                      );
                    } else {
                      setGhSkillMsg(tx('Importálva és jóváhagyva: {0}', d.skill?.name || ''));
                      setGhSkillUrl('');
                      await onRefreshState();
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {t('skillImportAuditBtn')}
                </button>
              </div>
              {ghSkillMsg && (
                <div className="text-[11px] font-mono text-slate-700">{ghSkillMsg}</div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-2">
              <input
                type="text"
                value={skillQuery}
                onChange={(e) => void handleSearchSkills(e.target.value)}
                placeholder={tx('Skill keresése név, címke vagy leírás alapján...')}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              {skillActionMsg && (
                <div className="p-2 bg-slate-50 border border-slate-200 rounded text-[11px] font-mono text-slate-800">
                  {skillActionMsg}
                </div>
              )}
            </div>

            <div className="space-y-2.5 pt-1 max-h-[340px] overflow-y-auto">
              {(skillSearchHits ?? skills).map((sk) => (
                <div
                  key={sk.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-2"
                >
                  <div className="flex flex-wrap justify-between items-center gap-2 font-semibold">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{sk.name}</span>
                      <span className="font-mono text-[10px] text-slate-500">
                        v{sk.version ?? 1}
                      </span>
                      {sk.deprecated && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono bg-red-100 text-red-800 rounded">
                          {tx('ELAVULT')}
                        </span>
                      )}
                    </div>
                    <span className="font-mono tabular-nums flex flex-wrap items-center gap-1.5">
                      <span className="text-slate-500">
                        ✓{sk.successCount ?? 0} / ✕{sk.failureCount ?? 0} ({sk.usageCount ?? 0}x)
                      </span>
                      <span
                        className={sk.status === 'verified' ? 'text-emerald-700' : 'text-red-700'}
                      >
                        {sk.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSandboxRunSkill(sk)}
                        className="px-2 py-0.5 text-[10px] font-medium bg-slate-900 text-white rounded hover:bg-slate-800"
                      >
                        {tx('Sandbox Futtatás')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRunSkillSelfTest(sk.id)}
                        className="px-2 py-0.5 text-[10px] font-medium border border-slate-300 bg-white rounded hover:bg-slate-100"
                      >
                        {t('skillSelfTestBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingSkillId === sk.id) {
                            setEditingSkillId(null);
                          } else {
                            setEditingSkillId(sk.id);
                            setEditSkillForm({
                              description: sk.description || '',
                              whenToUse: sk.whenToUse || '',
                              tags: (sk.tags || []).join(', '),
                              code: sk.code || '',
                            });
                          }
                        }}
                        className="px-2 py-0.5 text-[10px] font-medium border border-slate-300 bg-white rounded hover:bg-slate-100"
                      >
                        {tx('Szerkesztés')}
                      </button>
                      <button
                        type="button"
                        aria-label={tx('Skill törlése: {0}', sk.name)}
                        onClick={() => void handleDeleteSkill(sk.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </div>
                  {sk.whenToUse && <div className="text-[11px] text-slate-600">{sk.whenToUse}</div>}
                  {sk.tags && sk.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 text-[10px] font-mono text-slate-600">
                      {sk.tags.map((tg, idx) => (
                        <span
                          key={idx}
                          className="px-1.5 py-0.5 bg-white border border-slate-200 rounded"
                        >
                          #{tg}
                        </span>
                      ))}
                    </div>
                  )}
                  {sk.deprecatedReason && (
                    <div className="text-[11px] text-red-700 font-mono">{sk.deprecatedReason}</div>
                  )}
                  {editingSkillId === sk.id && (
                    <div className="p-2.5 bg-white border border-slate-300 rounded space-y-2">
                      <div className="text-[11px] font-semibold text-slate-800">
                        {tx('Skill szerkesztése')}
                      </div>
                      <input
                        type="text"
                        value={editSkillForm.description}
                        onChange={(e) =>
                          setEditSkillForm({ ...editSkillForm, description: e.target.value })
                        }
                        placeholder={tx('Rövid leírás')}
                        className="w-full px-2 py-1 text-xs border border-slate-300 rounded"
                      />
                      <input
                        type="text"
                        value={editSkillForm.whenToUse}
                        onChange={(e) =>
                          setEditSkillForm({ ...editSkillForm, whenToUse: e.target.value })
                        }
                        placeholder={tx('Mikor használd (whenToUse, opc.)')}
                        className="w-full px-2 py-1 text-xs border border-slate-300 rounded"
                      />
                      <input
                        type="text"
                        value={editSkillForm.tags}
                        onChange={(e) =>
                          setEditSkillForm({ ...editSkillForm, tags: e.target.value })
                        }
                        placeholder={tx('Címkék vesszővel (opc.)')}
                        className="w-full px-2 py-1 text-xs border border-slate-300 rounded"
                      />
                      <textarea
                        rows={3}
                        value={editSkillForm.code}
                        onChange={(e) =>
                          setEditSkillForm({ ...editSkillForm, code: e.target.value })
                        }
                        className="w-full px-2 py-1 text-xs font-mono border border-slate-300 rounded"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveSkillEdit(sk.id)}
                        className="px-3 py-1 bg-slate-900 text-white rounded text-[11px] font-medium"
                      >
                        {tx('Mentés')}
                      </button>
                    </div>
                  )}
                  <div className="font-mono text-[11px] text-slate-600 whitespace-pre-wrap">
                    {sk.sandboxReport}
                  </div>
                  {sk.testReport && (
                    <div className="font-mono text-[11px] text-slate-700 bg-white border border-slate-200 rounded p-1.5 whitespace-pre-wrap">
                      {sk.testReport}
                    </div>
                  )}

                  {sk.pitfalls && sk.pitfalls.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-slate-200">
                      <div className="text-[11px] font-semibold text-amber-800 flex items-center gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        {tx('Buktatók (tanult hibák)')}
                      </div>
                      <ul className="list-disc ps-4 text-[11px] text-slate-700 space-y-0.5">
                        {sk.pitfalls.map((p, i) => (
                          <li key={i}>{p}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex gap-1.5 pt-1">
                    <input
                      type="text"
                      value={pitfallDrafts[sk.id] || ''}
                      onChange={(e) =>
                        setPitfallDrafts((prev) => ({ ...prev, [sk.id]: e.target.value }))
                      }
                      placeholder={tx('Új buktató / tanulság rögzítése...')}
                      className="flex-1 px-2 py-1 text-[11px] border border-slate-300 rounded bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddPitfall(sk.id)}
                      className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 bg-white rounded hover:bg-slate-100"
                    >
                      {tx('Mentés')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Web Search, Headless Browser & Channels */}
      <CollapsibleSection
        title={tx('Webkereső, Headless Böngésző & Csatorna-csatlakozók')}
        subtitle={tx(
          'Élő webes keresés, böngésző vizsgáló, Discord/Slack/Webhook csatornák és párosítás'
        )}
        badgeText={tx('Haladó')}
        defaultOpen={uiComplexityMode === 'advanced'}
        forceOpen={uiComplexityMode === 'advanced' ? true : undefined}
      >
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Globe className="h-4 w-4 text-slate-700" />
                {t('webSearchTitle')}
              </h3>
              <form onSubmit={handleWebSearch} className="flex gap-2">
                <input
                  type="text"
                  value={webQuery}
                  onChange={(e) => setWebQuery(e.target.value)}
                  placeholder={tx('Webes keresőkifejezés tesztelése...')}
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
                >
                  <Search className="h-3.5 w-3.5" />
                  {tx('Keresés')}
                </button>
              </form>
              {webSearchProvider && (
                <div className="text-[11px] font-mono text-slate-500">
                  {tx('Motor:')} {webSearchProvider} · {webResults.length} {tx('találat')}
                </div>
              )}
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {webResults.map((r, i) => (
                  <div
                    key={i}
                    className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-0.5"
                  >
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-slate-900 hover:underline"
                    >
                      {r.title}
                    </a>
                    <div className="font-mono text-[11px] text-slate-500 truncate">{r.url}</div>
                    <p className="text-slate-600">{r.snippet}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Monitor className="h-4 w-4 text-slate-700" />
                  {t('headlessBrowserTitle')}
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  {browserInfo
                    ? browserInfo.available
                      ? `Chromium: ${browserInfo.binary}`
                      : tx('Chromium nem telepített')
                    : '...'}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={browserUrl}
                  onChange={(e) => setBrowserUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  disabled={browserBusy}
                  onClick={() => void handleBrowserAction('inspect')}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {tx('DOM Olvasás')}
                </button>
                <button
                  type="button"
                  disabled={browserBusy}
                  onClick={() => void handleBrowserAction('screenshot')}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Képernyőkép')}
                </button>
              </div>
              {browserOut && (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-2 max-h-56 overflow-y-auto">
                  {browserOut.error && (
                    <div className="text-red-700 font-mono">{browserOut.error}</div>
                  )}
                  {browserOut.title && (
                    <div className="font-semibold text-slate-900">{browserOut.title}</div>
                  )}
                  {browserOut.screenshotBase64 && (
                    <img
                      src={`data:image/png;base64,${browserOut.screenshotBase64}`}
                      alt={tx('Headless böngésző képernyőkép')}
                      className="max-h-36 rounded border border-slate-200"
                    />
                  )}
                  {(browserOut.textPreview || browserOut.text) && (
                    <pre className="font-mono text-[11px] text-slate-700 whitespace-pre-wrap">
                      {(browserOut.textPreview || browserOut.text || '').slice(0, 800)}
                    </pre>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Bottom: Multi-Channel Connectors (with Bidirectional Polling M18) & Pairing Queue */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Radio className="h-4 w-4 text-slate-600" />
                  {t('channelConnectorsTitle')}
                </h3>
                <button
                  type="button"
                  onClick={() => void handlePollChannelsNow()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 bg-white rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3 w-3" />
                  {tx('Csatornák Poll Most')}
                </button>
              </div>

              <form
                onSubmit={handleCreateChannel}
                className="grid grid-cols-1 sm:grid-cols-5 gap-2"
              >
                <select
                  value={chType}
                  onChange={(e) => setChType(e.target.value as ChannelConnectorType)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white uppercase font-mono"
                >
                  <option value="discord">Discord</option>
                  <option value="slack">Slack</option>
                  <option value="matrix">Matrix</option>
                  <option value="webhook">Webhook</option>
                </select>
                <input
                  type="text"
                  value={chName}
                  onChange={(e) => setChName(e.target.value)}
                  placeholder={tx('Csatorna neve')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <input
                  type="url"
                  value={chWebhook}
                  onChange={(e) => setChWebhook(e.target.value)}
                  placeholder={tx('Kimenő Webhook URL')}
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {tx('Hozzáadás')}
                </button>
                <input
                  type="password"
                  value={chSecret}
                  onChange={(e) => setChSecret(e.target.value)}
                  placeholder={tx('Bearer / Signing Secret (opcionális)')}
                  className="sm:col-span-3 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <select
                  value={chAgentId}
                  onChange={(e) => setChAgentId(e.target.value)}
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                >
                  <option value="">{tx('Alapértelmezett ágens (koordinátor)')}</option>
                  {workerAgents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </form>

              {chStatusMsg && <div className="text-xs font-mono text-slate-700">{chStatusMsg}</div>}

              <div className="space-y-2 max-h-[280px] overflow-y-auto">
                {channelConnectors.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {tx('Nincs beállított Discord, Slack, Matrix vagy Webhook csatlakozó.')}
                  </p>
                ) : (
                  channelConnectors.map((c) => {
                    const draft = pollForm[c.id] || {
                      channelId: c.channelId || '',
                      botToken: '',
                      enabled: Boolean(c.pollingEnabled),
                    };
                    return (
                      <div
                        key={c.id}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-mono uppercase font-semibold text-slate-700">
                              [{c.type}]
                            </span>{' '}
                            <span className="font-semibold text-slate-900">{c.name}</span>
                            {c.pollingEnabled && (
                              <span className="ms-2 font-mono text-emerald-700">
                                {tx('· Polling BE')}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleTestChannel(c.id)}
                              className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 bg-white rounded hover:bg-slate-100"
                            >
                              {tx('Teszt küldés')}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteChannel(c.id)}
                              aria-label={tx('Csatlakozó törlése: {0}', c.name)}
                              className="text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 truncate">
                          {tx('Bejövő endpoint:')}{' '}
                          <span className="text-slate-700">/api/channels/inbound/{c.id}</span>
                        </div>
                        {(c.type === 'discord' || c.type === 'slack' || c.type === 'matrix') && (
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-1.5 pt-1 border-t border-slate-200">
                            <input
                              type="text"
                              value={draft.channelId}
                              onChange={(e) =>
                                setPollForm((prev) => ({
                                  ...prev,
                                  [c.id]: { ...draft, channelId: e.target.value },
                                }))
                              }
                              placeholder={tx('Csatorna ID')}
                              className="px-2 py-1 text-[11px] font-mono border border-slate-300 rounded bg-white"
                            />
                            <input
                              type="password"
                              value={draft.botToken}
                              onChange={(e) =>
                                setPollForm((prev) => ({
                                  ...prev,
                                  [c.id]: { ...draft, botToken: e.target.value },
                                }))
                              }
                              placeholder={
                                c.botTokenConfigured ? tx('Új Bot Token...') : 'Bot Token'
                              }
                              className="px-2 py-1 text-[11px] border border-slate-300 rounded bg-white"
                            />
                            <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer px-1">
                              <input
                                type="checkbox"
                                checked={draft.enabled}
                                onChange={(e) =>
                                  setPollForm((prev) => ({
                                    ...prev,
                                    [c.id]: { ...draft, enabled: e.target.checked },
                                  }))
                                }
                              />
                              {tx('2-irányú Poll')}
                            </label>
                            <button
                              type="button"
                              onClick={() => void handleSaveChannelPolling(c)}
                              className="px-2 py-1 text-[11px] font-medium bg-slate-800 text-white rounded"
                            >
                              {tx('Poll Mentés')}
                            </button>
                          </div>
                        )}
                        {c.lastError && (
                          <div className="text-[11px] text-red-700 font-mono">{c.lastError}</div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-slate-600" />
                  {t('pairingQueueTitle')} ({pendingPairings.length} {tx('függő)')}
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  /pairing approve {tx('KÓD')}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {tx(
                  'Ismeretlen külső feladók (Telegram / Discord / Slack / Webhook) 6 jegyű párosítási kódot kapnak, amíg jóvá nem hagyod őket.'
                )}
              </p>

              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                {pairingRequests.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    {tx('Még nincs párosítási kérelem.')}
                  </p>
                ) : (
                  pairingRequests.map((p) => (
                    <div
                      key={p.id}
                      className={`p-3 border rounded-lg text-xs flex items-center justify-between gap-2 ${
                        p.status === 'pending'
                          ? 'bg-amber-50/70 border-amber-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">
                          [{p.channel.toUpperCase()}] {p.senderLabel}
                        </div>
                        <div className="font-mono text-[11px] text-slate-600">
                          {tx('Kód:')} <span className="font-bold">{p.code}</span>{' '}
                          {tx('· Állapot:')} {p.status}
                        </div>
                      </div>
                      {p.status === 'pending' && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleResolvePairing(p.id, 'approved')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded"
                          >
                            <Check className="h-3 w-3" />
                            {tx('Jóváhagyás')}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleResolvePairing(p.id, 'rejected')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-red-700 text-white rounded"
                          >
                            <X className="h-3 w-3" />
                            {tx('Tiltás')}
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </CollapsibleSection>
    </div>
  );
};
