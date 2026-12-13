import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Globe,
  Hand,
  KeyRound,
  Layers,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useLocale } from '../locales/translations';
import { AgentStudioProSection } from './AgentStudioProSection';

interface BrowserInteractiveElement {
  id: string;
  tag: 'a' | 'button' | 'input' | 'textarea' | 'select';
  selector: string;
  label: string;
  href?: string;
  inputType?: string;
  name?: string;
  sensitive?: boolean;
}

interface BrowserTabState {
  id: string;
  title: string;
  url: string;
  status: string;
  humanControlActive: boolean;
  textPreview: string;
  elements: BrowserInteractiveElement[];
  formValues: Record<string, string>;
  lastError: string | null;
  updatedAt: string;
}

interface BrowserActionLogEntry {
  id: string;
  timestamp: string;
  tabId: string;
  action: string;
  target?: string;
  status: string;
  message: string;
}

interface BrowserSentinelApproval {
  id: string;
  tabId: string;
  action: string;
  targetUrl: string;
  selector?: string;
  summary: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

interface BrowserSessionState {
  id: string;
  activeTabId: string;
  tabs: BrowserTabState[];
  actionLog: BrowserActionLogEntry[];
  pendingApprovals: BrowserSentinelApproval[];
  headlessBinary: string | null;
  mode: string;
}

interface ConnectorView {
  id: string;
  name: string;
  category: 'google_workspace' | 'ai_model' | 'app_ecosystem' | 'custom_api';
  description: string;
  baseUrl: string;
  authType: string;
  defaultScopes: string[];
  writeEnabled: boolean;
  enabled: boolean;
  hasSecret: boolean;
  secretPreview: string;
  healthStatus: 'unknown' | 'connected' | 'missing_secret' | 'error';
  lastError: string | null;
  isCustom?: boolean;
  modelHint?: string;
  endpoints?: Array<{
    name: string;
    method: string;
    path: string;
    requiresApproval: boolean;
  }>;
}

interface CalendarDraft {
  title: string;
  dateHint: string;
  timeHint: string;
  includeGoogleMeet: boolean;
  requiresApproval: boolean;
}

interface Props {
  onRefreshState: () => Promise<void>;
}

type StudioTab = 'browser' | 'google' | 'ai' | 'apps' | 'pro';

export const AgentStudioPanel: React.FC<Props> = ({ onRefreshState }) => {
  const { intlLocale } = useLocale();
  const [studioTab, setStudioTab] = useState<StudioTab>('browser');
  const [session, setSession] = useState<BrowserSessionState | null>(null);
  const [connectors, setConnectors] = useState<ConnectorView[]>([]);
  const [urlInput, setUrlInput] = useState('https://example.com');
  const [selectorInput, setSelectorInput] = useState('');
  const [valueInput, setValueInput] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [secretDrafts, setSecretDrafts] = useState<Record<string, string>>({});
  const [calendarText, setCalendarText] = useState('');
  const [calendarDraft, setCalendarDraft] = useState<CalendarDraft | null>(null);

  const [customName, setCustomName] = useState('');
  const [customBaseUrl, setCustomBaseUrl] = useState('https://api.example.com/v1');
  const [customPath, setCustomPath] = useState('/items');
  const [customMethod, setCustomMethod] = useState<'GET' | 'POST'>('GET');
  const [mcpPreview, setMcpPreview] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [bRes, cRes] = await Promise.all([
        fetch('/api/agent-studio/browser'),
        fetch('/api/agent-studio/connectors'),
      ]);
      if (bRes.ok) {
        const bData = (await bRes.json()) as { session: BrowserSessionState };
        setSession(bData.session);
      }
      if (cRes.ok) {
        const cData = (await cRes.json()) as { connectors: ConnectorView[] };
        setConnectors(cData.connectors || []);
      }
    } catch {
      // keep silent until user action
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeTab = session?.tabs.find((t) => t.id === session.activeTabId) || session?.tabs[0];
  const pendingApprovals = (session?.pendingApprovals || []).filter((a) => a.status === 'pending');

  const runBrowserAction = async (
    action: string,
    extra?: { tabId?: string; url?: string; selector?: string; value?: string }
  ) => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/agent-studio/browser/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tabId: activeTab?.id, action, ...extra }),
      });
      const data = await res.json();
      if (data.session) setSession(data.session);
      if (data.log?.message) {
        if (data.ok || data.status === 'paused_for_approval') setStatusMsg(data.log.message);
        else setErrorMsg(data.log.message);
      } else if (!res.ok) {
        setErrorMsg(data.error || 'Böngésző művelet sikertelen.');
      }
      await onRefreshState();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleNewTab = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/agent-studio/browser/tabs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: 'Új lap' }),
      });
      const data = await res.json();
      if (data.session) setSession(data.session);
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchTab = async (tabId: string) => {
    const res = await fetch(`/api/agent-studio/browser/tabs/${encodeURIComponent(tabId)}/switch`, {
      method: 'POST',
    });
    const data = await res.json();
    if (data.session) setSession(data.session);
  };

  const handleCloseTab = async (tabId: string) => {
    const res = await fetch(`/api/agent-studio/browser/tabs/${encodeURIComponent(tabId)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (data.session) setSession(data.session);
  };

  const handleResolveApproval = async (approvalId: string, decision: 'approved' | 'rejected') => {
    setBusy(true);
    try {
      const res = await fetch(
        `/api/agent-studio/browser/approvals/${encodeURIComponent(approvalId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision }),
        }
      );
      const data = await res.json();
      if (data.session) setSession(data.session);
      setStatusMsg(decision === 'approved' ? 'Művelet jóváhagyva.' : 'Művelet elutasítva.');
    } finally {
      setBusy(false);
    }
  };

  const updateConnector = async (
    id: string,
    patch: { enabled?: boolean; writeEnabled?: boolean; secretValue?: string }
  ) => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/agent-studio/connectors/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Mentés sikertelen.');
        return;
      }
      if (patch.secretValue) {
        setSecretDrafts((prev) => ({ ...prev, [id]: '' }));
      }
      setStatusMsg(`${data.connector.name} beállítása mentve.`);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const probeConnector = async (id: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/agent-studio/connectors/${encodeURIComponent(id)}/probe`, {
        method: 'POST',
      });
      const data = await res.json();
      setStatusMsg(
        data.ok
          ? `${data.connector.name}: kapcsolat rendben.`
          : `${data.connector.name}: ${data.connector.lastError || data.connector.healthStatus}`
      );
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleParseCalendar = async () => {
    if (!calendarText.trim()) return;
    const res = await fetch('/api/agent-studio/calendar/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: calendarText }),
    });
    const data = await res.json();
    if (res.ok && data.draft) setCalendarDraft(data.draft);
  };

  const handleCreateCustomConnector = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/agent-studio/connectors/custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: customName,
          baseUrl: customBaseUrl,
          authType: 'bearer',
          endpoints: [{ name: 'main', method: customMethod, path: customPath }],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Egyedi csatlakozó létrehozása sikertelen.');
        return;
      }
      setCustomName('');
      setStatusMsg(`Létrehozva: ${data.connector.name}`);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleExportMcp = async (id: string) => {
    const res = await fetch(`/api/agent-studio/connectors/${encodeURIComponent(id)}/mcp-export`);
    const data = await res.json();
    if (res.ok && data.mcp) {
      setMcpPreview(JSON.stringify(data.mcp, null, 2));
    }
  };

  const handleDeleteCustom = async (id: string) => {
    const res = await fetch(`/api/agent-studio/connectors/custom/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setStatusMsg('Egyedi csatlakozó törölve.');
      await loadData();
    }
  };

  const renderConnectorList = (items: ConnectorView[]) => (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {items.map((c) => (
        <div
          key={c.id}
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col gap-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-100">{c.name}</span>
                {c.modelHint && (
                  <span className="text-[11px] font-mono text-sky-400">{c.modelHint}</span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{c.description}</p>
            </div>
            <button
              type="button"
              onClick={() => void updateConnector(c.id, { enabled: !c.enabled })}
              disabled={busy}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium border ${
                c.enabled
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-slate-800 text-slate-300'
              }`}
            >
              {c.enabled ? 'Aktív' : 'Kikapcsolva'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
            <span className="font-mono text-slate-500">{c.baseUrl}</span>
            <span>
              Állapot:{' '}
              <strong
                className={
                  c.healthStatus === 'connected'
                    ? 'text-emerald-400'
                    : c.healthStatus === 'error'
                      ? 'text-rose-400'
                      : 'text-amber-400'
                }
              >
                {c.healthStatus === 'connected'
                  ? 'Kapcsolódva'
                  : c.healthStatus === 'missing_secret'
                    ? 'Kulcs hiányzik'
                    : c.healthStatus === 'error'
                      ? 'Hiba'
                      : 'Ismeretlen'}
              </strong>
            </span>
            {c.hasSecret && <span className="text-emerald-400">Vault: {c.secretPreview}</span>}
          </div>

          <div className="flex gap-2">
            <input
              type="password"
              value={secretDrafts[c.id] || ''}
              onChange={(e) => setSecretDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
              placeholder="API-kulcs vagy OAuth token (Vault)"
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600"
            />
            <button
              type="button"
              disabled={busy || !(secretDrafts[c.id] || '').trim()}
              onClick={() =>
                void updateConnector(c.id, { secretValue: (secretDrafts[c.id] || '').trim() })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-xs text-sky-300 disabled:opacity-40"
            >
              <KeyRound className="h-3 w-3" />
              Mentés
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void updateConnector(c.id, { writeEnabled: !c.writeEnabled })}
              className={`rounded-lg border px-2 py-1 text-[11px] ${
                c.writeEnabled
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-slate-700 bg-slate-800/80 text-slate-400'
              }`}
            >
              {c.writeEnabled ? 'Írás engedélyezve' : 'Csak olvasás (alapért.)'}
            </button>
            <button
              type="button"
              onClick={() => void probeConnector(c.id)}
              disabled={busy}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
            >
              Ellenőrzés
            </button>
            <button
              type="button"
              onClick={() => void handleExportMcp(c.id)}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
            >
              MCP JSON
            </button>
            {c.isCustom && (
              <button
                type="button"
                onClick={() => void handleDeleteCustom(c.id)}
                className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-300"
              >
                <Trash2 className="h-3 w-3" />
                Törlés
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              Beépített Böngésző & Univerzális Csatlakozó Központ
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Vezérelhető, emberi átvétellel és Sentinel jóváhagyással védett böngésző, Google
              Workspace csatlakozók, több-AI híd és egyedi API-generátor.
            </p>
          </div>
          <div className="text-xs text-slate-400">
            Mód:{' '}
            <span className="font-mono text-emerald-300">
              {session?.mode === 'headless_chromium' ? 'Chromium + DOM' : 'SSRF-védett DOM'}
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {[
            { id: 'browser', label: 'Beépített Böngésző', icon: <Globe className="h-3.5 w-3.5" /> },
            { id: 'google', label: 'Google Workspace', icon: <Calendar className="h-3.5 w-3.5" /> },
            { id: 'ai', label: 'Más AI-modellek', icon: <Bot className="h-3.5 w-3.5" /> },
            {
              id: 'apps',
              label: 'Alkalmazások & Egyedi API',
              icon: <Layers className="h-3.5 w-3.5" />,
            },
            {
              id: 'pro',
              label: 'Automaták, Konszenzus & Tudástár',
              icon: <Sparkles className="h-3.5 w-3.5" />,
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStudioTab(item.id as StudioTab)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                studioTab === item.id
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          {errorMsg}
        </div>
      )}

      {studioTab === 'browser' && (
        <div className="space-y-4">
          {pendingApprovals.length > 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
              <div className="text-xs font-semibold text-amber-200 flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4" />
                Sentinel jóváhagyásra váró böngészős műveletek ({pendingApprovals.length})
              </div>
              {pendingApprovals.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/20 bg-slate-950/70 px-3 py-2 text-xs"
                >
                  <span className="text-slate-200">{a.summary}</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleResolveApproval(a.id, 'approved')}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-white"
                    >
                      Jóváhagyás
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleResolveApproval(a.id, 'rejected')}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 text-white"
                    >
                      Elutasítás
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(session?.tabs || []).map((t) => (
                <div
                  key={t.id}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs ${
                    t.id === activeTab?.id
                      ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void handleSwitchTab(t.id)}
                    className="max-w-[160px] truncate"
                  >
                    {t.title || t.url}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCloseTab(t.id)}
                    className="text-slate-500 hover:text-rose-300"
                    title="Lap bezárása"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => void handleNewTab()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-200"
              >
                <Plus className="h-3 w-3" />
                Új lap
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void runBrowserAction('back')}
                disabled={busy}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200"
                title="Vissza"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void runBrowserAction('forward')}
                disabled={busy}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200"
                title="Előre"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void runBrowserAction('reload')}
                disabled={busy}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200"
                title="Újratöltés"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void runBrowserAction('navigate', { url: urlInput });
                }}
                placeholder="https://example.com"
                className="flex-1 min-w-[200px] rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void runBrowserAction('navigate', { url: urlInput })}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
              >
                <Play className="h-3 w-3" />
                Megnyitás
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runBrowserAction(activeTab?.humanControlActive ? 'release' : 'takeover')
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  activeTab?.humanControlActive
                    ? 'border-amber-500/50 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-800 text-slate-200'
                }`}
              >
                <Hand className="h-3.5 w-3.5" />
                {activeTab?.humanControlActive ? 'Visszaadás ágensnek' : 'Irányítás átvétele'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input
                type="text"
                value={selectorInput}
                onChange={(e) => setSelectorInput(e.target.value)}
                placeholder="CSS selector vagy elem ID"
                className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
              />
              <input
                type="text"
                value={valueInput}
                onChange={(e) => setValueInput(e.target.value)}
                placeholder="Érték (beíráshoz)"
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
              />
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runBrowserAction('type', { selector: selectorInput, value: valueInput })
                  }
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-200"
                >
                  Beír
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runBrowserAction('click', { selector: selectorInput })}
                  className="flex-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2 py-1.5 text-xs text-sky-200"
                >
                  Kattint
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runBrowserAction('submit', { selector: selectorInput })}
                  className="flex-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2 py-1.5 text-xs text-amber-200"
                >
                  Küld
                </button>
              </div>
            </div>

            {activeTab?.textPreview && (
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <div className="text-[11px] font-semibold text-slate-400 mb-1 flex items-center justify-between">
                  <span>{activeTab.title}</span>
                  <span className="font-mono text-slate-500">{activeTab.url}</span>
                </div>
                <p className="text-xs text-slate-300 whitespace-pre-wrap max-h-40 overflow-auto">
                  {activeTab.textPreview}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <div className="text-xs font-semibold text-slate-200 mb-2">
                  Interaktív elemek ({activeTab?.elements.length || 0})
                </div>
                <div className="max-h-56 overflow-auto space-y-1.5">
                  {(activeTab?.elements || []).map((el) => (
                    <div
                      key={el.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-1.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-sky-400">{el.tag}</span>
                          <span className="truncate text-slate-200">{el.label}</span>
                          {el.sensitive && (
                            <span className="text-[10px] text-amber-400">Sentinel</span>
                          )}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 truncate">
                          {el.selector}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectorInput(el.selector);
                          if (el.tag === 'a' || el.tag === 'button') {
                            void runBrowserAction('click', { selector: el.selector });
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] text-slate-200 shrink-0"
                      >
                        <ExternalLink className="h-3 w-3" />
                        {el.tag === 'input' ? 'Kiválaszt' : 'Kattint'}
                      </button>
                    </div>
                  ))}
                  {!(activeTab?.elements.length || 0) && (
                    <p className="text-xs text-slate-500">
                      Nyiss meg egy oldalt az interaktív elemek kinyeréséhez.
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <div className="text-xs font-semibold text-slate-200 mb-2">Műveleti napló</div>
                <div className="max-h-56 overflow-auto space-y-1.5">
                  {(session?.actionLog || []).map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span className="font-mono text-sky-400">{log.action}</span>
                        <span>{new Date(log.timestamp).toLocaleTimeString(intlLocale)}</span>
                      </div>
                      <p className="text-slate-300 mt-0.5">{log.message}</p>
                    </div>
                  ))}
                  {!(session?.actionLog.length || 0) && (
                    <p className="text-xs text-slate-500">Még nincs rögzített művelet.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {studioTab === 'google' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5">
            <div className="text-xs font-semibold text-slate-200">
              Természetes nyelvű Google Naptár tervező (jóváhagyás-köteles)
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={calendarText}
                onChange={(e) => setCalendarText(e.target.value)}
                placeholder="Pl.: Hozz létre holnap 14:00-ra Google Meet egyeztetést a csapattal"
                className="flex-1 min-w-[240px] rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100"
              />
              <button
                type="button"
                onClick={() => void handleParseCalendar()}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
              >
                Terv készítése
              </button>
            </div>
            {calendarDraft && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-slate-200 flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  Cím: <strong>{calendarDraft.title}</strong>
                </span>
                <span>
                  Dátum: <strong>{calendarDraft.dateHint}</strong>
                </span>
                <span>
                  Idő: <strong>{calendarDraft.timeHint}</strong>
                </span>
                <span>
                  Meet link: <strong>{calendarDraft.includeGoogleMeet ? 'Igen' : 'Nem'}</strong>
                </span>
                <span className="text-amber-300">Küldés előtt jóváhagyás szükséges</span>
              </div>
            )}
          </div>
          {renderConnectorList(connectors.filter((c) => c.category === 'google_workspace'))}
        </div>
      )}

      {studioTab === 'ai' &&
        renderConnectorList(connectors.filter((c) => c.category === 'ai_model'))}

      {studioTab === 'apps' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Egyedi API csatlakozó generátor
              </h3>
              <p className="text-xs text-slate-400">
                Bármilyen HTTPS szolgáltatás bekötése SSRF-védelemmel és MCP JSON exporttal.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Szolgáltatás neve"
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
              />
              <input
                type="text"
                value={customBaseUrl}
                onChange={(e) => setCustomBaseUrl(e.target.value)}
                placeholder="https://api.example.com/v1"
                className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
              />
              <div className="flex gap-1.5">
                <select
                  value={customMethod}
                  onChange={(e) => setCustomMethod(e.target.value as 'GET' | 'POST')}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                </select>
                <input
                  type="text"
                  value={customPath}
                  onChange={(e) => setCustomPath(e.target.value)}
                  placeholder="/items"
                  className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                />
              </div>
              <button
                type="button"
                disabled={busy || customName.trim().length < 2}
                onClick={() => void handleCreateCustomConnector()}
                className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
              >
                Létrehozás
              </button>
            </div>
          </div>

          {mcpPreview && (
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>MCP Eszköz Export JSON</span>
                <button
                  type="button"
                  onClick={() => setMcpPreview(null)}
                  className="text-slate-500 hover:text-slate-200"
                >
                  Bezárás
                </button>
              </div>
              <pre className="text-[11px] font-mono text-emerald-300 overflow-auto max-h-48">
                {mcpPreview}
              </pre>
            </div>
          )}

          {renderConnectorList(
            connectors.filter((c) => c.category === 'app_ecosystem' || c.category === 'custom_api')
          )}
        </div>
      )}

      {studioTab === 'pro' && <AgentStudioProSection />}
    </div>
  );
};
