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
import { McpSkillsViewSection1 } from './McpSkillsView/McpSkillsViewSection1';
import { McpSkillsViewSection2 } from './McpSkillsView/McpSkillsViewSection2';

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
      <McpSkillsViewSection1
        ctx={{
          catalogErr,
          catalogItems,
          catalogUrl,
          credsForm,
          editSkillForm,
          editingSkillId,
          expandedId,
          ghSkillMsg,
          ghSkillUrl,
          handleAddPitfall,
          handleCreateSkill,
          handleDeleteSkill,
          handleEvaluateMcpRoi,
          handleExportSkills,
          handleGoogleOAuth,
          handleImportCatalog,
          handleImportSkills,
          handleListMcpTools,
          handleLoadLocalCatalog,
          handleRegisterMcp,
          handleResolvePendingMcp,
          handleRunSkillSelfTest,
          handleSandboxRunSkill,
          handleSaveMcpCreds,
          handleSaveSkillEdit,
          handleSearchSkills,
          handleTestMcp,
          handleUninstallMcp,
          importJsonText,
          localCatalogPreview,
          mcpArgs,
          mcpAuth,
          mcpCommand,
          mcpDiscoveryQuery,
          mcpFormMsg,
          mcpName,
          mcpPendingInstalls,
          mcpRoiMsg,
          mcpServers,
          mcpToolsMap,
          mcpTransport,
          mcpUrl,
          oauthMessage,
          onRefreshState,
          pitfallDrafts,
          setCatalogUrl,
          setCredsForm,
          setEditSkillForm,
          setEditingSkillId,
          setExpandedId,
          setGhSkillMsg,
          setGhSkillUrl,
          setImportJsonText,
          setMcpArgs,
          setMcpAuth,
          setMcpCommand,
          setMcpDiscoveryQuery,
          setMcpName,
          setMcpTransport,
          setMcpUrl,
          setPitfallDrafts,
          setShowImportJson,
          setSkillCode,
          setSkillDesc,
          setSkillName,
          setSkillTags,
          setSkillTestCode,
          setSkillWhenToUse,
          showImportJson,
          skillActionMsg,
          skillCode,
          skillDesc,
          skillName,
          skillQuery,
          skillSearchHits,
          skillTags,
          skillTestCode,
          skillWhenToUse,
          skills,
          t,
          tx,
        }}
      />

      {/* Live Web Search, Headless Browser & Channels */}
      <McpSkillsViewSection2
        ctx={{
          browserBusy,
          browserInfo,
          browserOut,
          browserUrl,
          chAgentId,
          chName,
          chSecret,
          chStatusMsg,
          chType,
          chWebhook,
          channelConnectors,
          handleBrowserAction,
          handleCreateChannel,
          handleDeleteChannel,
          handlePollChannelsNow,
          handleResolvePairing,
          handleSaveChannelPolling,
          handleTestChannel,
          handleWebSearch,
          pairingRequests,
          pendingPairings,
          pollForm,
          setBrowserUrl,
          setChAgentId,
          setChName,
          setChSecret,
          setChType,
          setChWebhook,
          setPollForm,
          setWebQuery,
          t,
          tx,
          uiComplexityMode,
          webQuery,
          webResults,
          webSearchProvider,
          workerAgents,
        }}
      />
    </div>
  );
};
