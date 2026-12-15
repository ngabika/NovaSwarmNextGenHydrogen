import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  FileText,
  GitFork,
  Layers,
  Moon,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  DreamJournalEntry,
  DreamSkillDraft,
  LanguageCode,
  MemoryEntry,
  MemoryTier,
  ReflexionSuggestion,
  Settings,
} from '../../shared/types';
import { useLocale } from '../locales/translations';
import { MemoryDreamingViewSection1 } from './MemoryDreamingView/MemoryDreamingViewSection1';
import { MemoryDreamingViewSection2 } from './MemoryDreamingView/MemoryDreamingViewSection2';

const KnowledgeHubPanel = lazy(() =>
  import('./KnowledgeHubPanel').then((m) => ({ default: m.KnowledgeHubPanel }))
);

interface Props {
  language?: LanguageCode;
  memories: MemoryEntry[];
  dreamJournal: DreamJournalEntry[];
  dreamSkillDrafts: DreamSkillDraft[];
  reflexionSuggestions: ReflexionSuggestion[];
  settings: Settings;
  requestedSubTab?: { id: string; nonce: number } | null;
  onRefreshState: () => Promise<void>;
}

interface GraphNode {
  id: string;
  label: string;
  kind: 'entity' | 'tag' | 'link';
  tier?: MemoryTier;
  weight: number;
}

interface GraphEdge {
  source: string;
  target: string;
  kind: 'tagged' | 'wikilink';
}

interface RagDoc {
  name: string;
  sizeBytes: number;
  updatedAt: string;
}

interface OfflineStats {
  ragDocsCount: number;
  memoryCount: number;
  vaultFilesCount: number;
}

interface OfflineSearchResult {
  memoryHits: Array<{ entity: string; content: string; score: number }>;
  localDocHits: Array<{ file: string; excerpt: string }>;
  manPageExcerpt: string | null;
}

export const MemoryDreamingView: React.FC<Props> = ({
  memories,
  dreamJournal,
  dreamSkillDrafts,
  reflexionSuggestions,
  settings,
  requestedSubTab,
  onRefreshState,
}) => {
  const { t, tx, intlLocale } = useLocale();
  const [subTab, setSubTab] = useState<'memory' | 'knowledge' | 'evolution' | 'rag' | 'wiki'>(
    'memory'
  );

  useEffect(() => {
    const id = requestedSubTab?.id;
    if (!id) return;
    if (
      id === 'memory' ||
      id === 'knowledge' ||
      id === 'evolution' ||
      id === 'rag' ||
      id === 'wiki'
    ) {
      setSubTab(id);
    }
  }, [requestedSubTab]);
  const [query, setQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<MemoryTier | 'all'>('all');
  const [searchResults, setSearchResults] = useState<Array<
    MemoryEntry & { score?: number }
  > | null>(null);
  const [vaultNotes, setVaultNotes] = useState<Array<{ path: string; content: string }>>([]);
  const [graphData, setGraphData] = useState<{ nodes: GraphNode[]; edges: GraphEdge[] }>({
    nodes: [],
    edges: [],
  });
  const [selectedGraphNode, setSelectedGraphNode] = useState<string | null>(null);
  const [newContent, setNewContent] = useState('');
  const [newEntity, setNewEntity] = useState('');
  const [newTags, setNewTags] = useState('memory, skill');
  const [newTier, setNewTier] = useState<MemoryTier>('hot');
  const [dreamRunning, setDreamRunning] = useState(false);
  const [dreamMsg, setDreamMsg] = useState<string | null>(null);
  const [decayMsg, setDecayMsg] = useState<string | null>(null);

  // RAG & Offline Survival Pack
  const [ragDocs, setRagDocs] = useState<RagDoc[]>([]);
  const [ragStatus, setRagStatus] = useState<string | null>(null);
  const [offlineQuery, setOfflineQuery] = useState('');
  const [offlineStats, setOfflineStats] = useState<OfflineStats | null>(null);
  const [offlineResult, setOfflineResult] = useState<OfflineSearchResult | null>(null);

  // Graph pan/zoom & filter (M44)
  const [graphFilter, setGraphFilter] = useState('');
  const [graphZoom, setGraphZoom] = useState(1);
  const [graphPanX, setGraphPanX] = useState(0);

  // Wiki Editor, Search, Backlinks & Daily Note (M47)
  const [wikiSelectedPath, setWikiSelectedPath] = useState('');
  const [wikiDraftPath, setWikiDraftPath] = useState('');
  const [wikiDraftContent, setWikiDraftContent] = useState('');
  const [wikiMsg, setWikiMsg] = useState<string | null>(null);
  const [wikiQuery, setWikiQuery] = useState('');
  const [wikiHits, setWikiHits] = useState<Array<{ path: string; line: number; excerpt: string }>>(
    []
  );
  const [wikiBacklinks, setWikiBacklinks] = useState<string[]>([]);

  const loadVaultAndGraph = async () => {
    try {
      const [vaultRes, graphRes, ragRes, offRes] = await Promise.all([
        fetch('/api/memory/vault'),
        fetch('/api/memory/graph'),
        fetch('/api/rag/documents'),
        fetch('/api/offline/search'),
      ]);
      if (vaultRes.ok) {
        const data = (await vaultRes.json()) as { notes: Array<{ path: string; content: string }> };
        setVaultNotes(data.notes || []);
        if (!wikiSelectedPath && data.notes?.length) {
          setWikiSelectedPath(data.notes[0].path);
          setWikiDraftPath(data.notes[0].path);
          setWikiDraftContent(data.notes[0].content);
        }
      }
      if (graphRes.ok) {
        const g = (await graphRes.json()) as { nodes: GraphNode[]; edges: GraphEdge[] };
        setGraphData({ nodes: g.nodes || [], edges: g.edges || [] });
      }
      if (ragRes.ok) {
        const rd = (await ragRes.json()) as { documents?: RagDoc[] };
        setRagDocs(rd.documents || []);
      }
      if (offRes.ok) {
        const os = (await offRes.json()) as { stats?: OfflineStats };
        if (os.stats) setOfflineStats(os.stats);
      }
    } catch {
      // ignore transient network error
    }
  };

  useEffect(() => {
    void loadVaultAndGraph();
  }, [memories.length]);

  const handleSearch = async (e?: React.FormEvent, nextTier?: MemoryTier | 'all') => {
    if (e) e.preventDefault();
    const activeTier = nextTier ?? tierFilter;
    if (!query.trim() && activeTier === 'all') {
      setSearchResults(null);
      return;
    }
    const res = await fetch('/api/memory/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: query.trim(), tier: activeTier }),
    });
    const data = (await res.json()) as { results: Array<MemoryEntry & { score: number }> };
    setSearchResults(data.results || []);
  };

  const handleTierSelect = (next: MemoryTier | 'all') => {
    setTierFilter(next);
    if (query.trim()) {
      void handleSearch(undefined, next);
    } else {
      setSearchResults(null);
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    await fetch('/api/memory/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: newContent.trim(),
        entity: newEntity.trim() || tx('Tudásbázis'),
        tier: newTier,
        tags: newTags
          .split(',')
          .map((t) => t.trim().replace(/^#/, ''))
          .filter(Boolean),
      }),
    });
    setNewContent('');
    setNewEntity('');
    await onRefreshState();
    await loadVaultAndGraph();
  };

  const handleRunDream = async () => {
    setDreamRunning(true);
    setDreamMsg(null);
    try {
      const res = await fetch('/api/dreaming/run', { method: 'POST' });
      const data = (await res.json()) as {
        executed: boolean;
        skippedReason?: string;
        lightCount: number;
        deepPromotedCount: number;
      };
      setDreamMsg(
        data.executed
          ? tx(
              'Álmodás kész: Light={0}, Deep tartósítva={1}',
              data.lightCount,
              data.deepPromotedCount
            )
          : tx('Kihagyva: {0}', data.skippedReason || '')
      );
      await onRefreshState();
      await loadVaultAndGraph();
    } finally {
      setDreamRunning(false);
    }
  };

  const handleRunDecay = async () => {
    setDecayMsg(null);
    const res = await fetch('/api/memory/decay', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as {
        decayed: number;
        warmedToWarm: number;
        cooledToCold: number;
      };
      setDecayMsg(
        tx(
          'Salience frissítve: {0} csökkent · Hot→Warm: {1} · Warm→Cold: {2}',
          data.decayed,
          data.warmedToWarm,
          data.cooledToCold
        )
      );
      await onRefreshState();
      await loadVaultAndGraph();
    }
  };

  const handleRagUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) return;
      const base64 = result.slice(commaIdx + 1);
      setRagStatus(tx('Indexelés: {0}...', file.name));
      const res = await fetch('/api/rag/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name, contentBase64: base64 }),
      });
      const data = (await res.json()) as { chunksCreated?: number; error?: string };
      setRagStatus(
        res.ok
          ? tx('Sikeresen indexelve: {0} ({1} vektoros darab)', file.name, data.chunksCreated ?? 0)
          : data.error || tx('RAG indexelési hiba')
      );
      await onRefreshState();
      await loadVaultAndGraph();
    };
    reader.readAsDataURL(file);
  };

  const handleOfflineSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/offline/search?q=${encodeURIComponent(offlineQuery.trim())}`);
    if (res.ok) {
      const data = (await res.json()) as {
        stats?: OfflineStats;
        memoryHits?: OfflineSearchResult['memoryHits'];
        localDocHits?: OfflineSearchResult['localDocHits'];
        manPageExcerpt?: string | null;
      };
      if (data.stats) setOfflineStats(data.stats);
      setOfflineResult({
        memoryHits: data.memoryHits || [],
        localDocHits: data.localDocHits || [],
        manPageExcerpt: data.manPageExcerpt || null,
      });
    }
  };

  const handleSaveWiki = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wikiDraftPath.trim()) return;
    const res = await fetch('/api/memory/wiki', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: wikiDraftPath.trim(), content: wikiDraftContent }),
    });
    if (res.ok) {
      setWikiMsg(`${tx('Fájl elmentve.')} (${wikiDraftPath.trim()})`);
      setWikiSelectedPath(wikiDraftPath.trim());
      await loadVaultAndGraph();
    }
  };

  const handleDeleteWiki = async (relPath: string) => {
    await fetch(`/api/memory/wiki?path=${encodeURIComponent(relPath)}`, { method: 'DELETE' });
    setWikiMsg(`${tx('Törlés')}: ${relPath}`);
    setWikiSelectedPath('');
    setWikiDraftPath('');
    setWikiDraftContent('');
    setWikiBacklinks([]);
    await loadVaultAndGraph();
  };

  const handleLoadBacklinks = async (relPath: string) => {
    const r = await fetch(`/api/memory/wiki/backlinks?path=${encodeURIComponent(relPath)}`);
    if (r.ok) {
      const d = (await r.json()) as { backlinks?: string[] };
      setWikiBacklinks(d.backlinks || []);
    }
  };

  const handleWikiSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wikiQuery.trim()) {
      setWikiHits([]);
      return;
    }
    const r = await fetch(`/api/memory/wiki/search?q=${encodeURIComponent(wikiQuery.trim())}`);
    if (r.ok) {
      const d = (await r.json()) as {
        hits?: Array<{ path: string; line: number; excerpt: string }>;
      };
      setWikiHits(d.hits || []);
    }
  };

  const handleCreateDailyNote = async () => {
    const r = await fetch('/api/memory/wiki/daily', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (r.ok) {
      const d = (await r.json()) as { note: { path: string; content: string } };
      setWikiSelectedPath(d.note.path);
      setWikiDraftPath(d.note.path);
      setWikiDraftContent(d.note.content);
      setWikiMsg(`${tx('Mai Napi Jegyzet')}: ${d.note.path}`);
      await handleLoadBacklinks(d.note.path);
      await loadVaultAndGraph();
    }
  };

  const handleRestoreMemory = async (id: string) => {
    await fetch(`/api/memories/${id}/restore`, { method: 'POST' });
    await onRefreshState();
    await loadVaultAndGraph();
  };

  const spendPercent = Math.min(
    100,
    Math.round((settings.dailySpendUsd / Math.max(0.01, settings.dailyCostLimitUsd)) * 100)
  );

  const displayedMemories = useMemo(() => {
    if (searchResults !== null) return searchResults;
    if (tierFilter === 'all') return memories;
    return memories.filter((m) => (m.tier ?? 'warm') === tierFilter);
  }, [memories, searchResults, tierFilter]);

  const tierCounts = useMemo(() => {
    const counts: Record<MemoryTier, number> = { hot: 0, warm: 0, cold: 0, shared: 0 };
    for (const m of memories) {
      const t = m.tier ?? 'warm';
      counts[t] = (counts[t] || 0) + 1;
    }
    return counts;
  }, [memories]);

  const graphLayout = useMemo(() => {
    const width = 680;
    const height = 260;
    const f = graphFilter.trim().toLowerCase();
    const nodes = graphData.nodes
      .filter((n) => !f || n.label.toLowerCase().includes(f))
      .slice(0, 32);
    const entities = nodes.filter((n) => n.kind === 'entity');
    const tags = nodes.filter((n) => n.kind === 'tag');
    const links = nodes.filter((n) => n.kind === 'link');

    const pos = new Map<string, { x: number; y: number; node: GraphNode }>();
    const placeColumn = (list: GraphNode[], x: number) => {
      const count = list.length;
      list.forEach((n, idx) => {
        const y = count === 1 ? height / 2 : 28 + (idx * (height - 56)) / Math.max(1, count - 1);
        pos.set(n.id, { x, y, node: n });
      });
    };

    placeColumn(entities, 130);
    placeColumn(tags, 355);
    placeColumn(links, 560);

    return { width, height, pos };
  }, [graphData.nodes, graphFilter]);

  return (
    <div className="space-y-6">
      {/* Top Row: Global Daily Spend & Dreaming + Salience Decay */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">{t('dailyBudget')}</h2>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              ${settings.dailySpendUsd.toFixed(4)} / ${settings.dailyCostLimitUsd.toFixed(2)} USD (
              {spendPercent}%)
            </span>
          </div>
          <div className="h-2.5 bg-slate-100 rounded overflow-hidden">
            <div
              className={`h-full transition-all ${
                spendPercent >= 90
                  ? 'bg-red-600'
                  : spendPercent >= 70
                    ? 'bg-amber-500'
                    : 'bg-slate-900'
              }`}
              style={{ width: `${spendPercent}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>{tx('85% felett automatikus Ollama átállás.')}</span>
            <span className="font-mono tabular-nums text-slate-700">
              Hot:{tierCounts.hot} · Warm:{tierCounts.warm} · Cold:{tierCounts.cold} · Shared:
              {tierCounts.shared}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {tx('Álmodási Ciklus (Light · Deep · REM) & Salience')}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Idle: {settings.dreamingIdleMinutes} {tx('perc · Hőkorlát:')}{' '}
                {settings.thermalThrottleCelsius}°C
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRunDecay}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {tx('Salience Decay')}
              </button>
              <button
                type="button"
                disabled={dreamRunning}
                onClick={handleRunDream}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Moon className="h-3.5 w-3.5" />
                {t('runDreaming')}
              </button>
            </div>
          </div>
          {dreamMsg && <div className="text-xs text-slate-700 font-mono">{dreamMsg}</div>}
          {decayMsg && <div className="text-xs text-slate-700 font-mono">{decayMsg}</div>}
        </div>
      </div>

      {/* Subtab Bar */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {(
          [
            { id: 'memory', label: tx('Memória & Tudásgráf') },
            { id: 'knowledge', label: tx('Tudásközpont & Q&A') },
            {
              id: 'evolution',
              label: tx(
                'Álmodás, SkillDraft ({0}) & Reflexion ({1})',
                dreamSkillDrafts.length,
                reflexionSuggestions.length
              ),
            },
            { id: 'rag', label: tx('Lokális RAG ({0}) & Offline Tudástár', ragDocs.length) },
            { id: 'wiki', label: tx('Obsidian Wiki ({0})', vaultNotes.length) },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSubTab(item.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === item.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <MemoryDreamingViewSection1
        ctx={{
          displayedMemories,
          graphData,
          graphFilter,
          graphLayout,
          graphPanX,
          graphZoom,
          handleAddMemory,
          handleRestoreMemory,
          handleSearch,
          handleTierSelect,
          memories,
          newContent,
          newEntity,
          newTags,
          newTier,
          query,
          searchResults,
          selectedGraphNode,
          setGraphFilter,
          setGraphPanX,
          setGraphZoom,
          setNewContent,
          setNewEntity,
          setNewTags,
          setNewTier,
          setQuery,
          setSearchResults,
          setSelectedGraphNode,
          subTab,
          tierFilter,
          tx,
        }}
      />

      {subTab === 'evolution' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-slate-900">{tx('REM Álomnapló')}</h3>
            {dreamJournal.length === 0 ? (
              <p className="text-xs text-slate-500">{tx('Még nem futott le álmodási ciklus.')}</p>
            ) : (
              <div className="space-y-3 max-h-[380px] overflow-y-auto">
                {dreamJournal.map((j) => (
                  <div
                    key={j.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5"
                  >
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {new Date(j.timestamp).toLocaleString(intlLocale)} · Light:
                      {j.phaseSummary.lightCandidates} · Deep:{j.phaseSummary.deepPromoted}
                    </div>
                    <p className="text-sm text-slate-800">{j.narrative}</p>
                    {j.morningDigest && (
                      <div className="p-2 bg-white border border-slate-200 rounded text-xs text-slate-700 whitespace-pre-wrap">
                        <span className="font-semibold text-slate-900">
                          {tx('Reggeli Összefoglaló:')}{' '}
                        </span>
                        {j.morningDigest}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-slate-700" />
              {tx('Álmodásból Javasolt Skillek')}
            </h3>
            {dreamSkillDrafts.length === 0 ? (
              <p className="text-xs text-slate-500">
                {tx(
                  'Az álmodási ciklus ismétlődő témákból automatikusan Skill vázlatokat javasol.'
                )}
              </p>
            ) : (
              <div className="space-y-3 max-h-[380px] overflow-y-auto">
                {dreamSkillDrafts.map((d) => (
                  <div
                    key={d.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs"
                  >
                    <div className="font-semibold text-slate-900">{d.name}</div>
                    <div className="text-slate-600">{d.description}</div>
                    <pre className="p-2 bg-white border border-slate-200 rounded font-mono text-[11px] overflow-x-auto">
                      {d.suggestedCode}
                    </pre>
                    {d.testCode && (
                      <pre className="p-2 bg-emerald-50/50 border border-emerald-200 rounded font-mono text-[10px] overflow-x-auto text-slate-700">
                        {tx('// Egységteszt {0}', `\n${d.testCode}`)}
                      </pre>
                    )}
                    {d.testReport && (
                      <div className="font-mono text-[10px] text-slate-600 whitespace-pre-wrap">
                        {d.testReport}
                      </div>
                    )}
                    {d.promotedSkillId ? (
                      <div className="font-mono text-emerald-700">
                        {tx('Előléptetve (')}
                        {d.promotedSkillId}) {d.testPassed === true ? tx('· Önteszt OK ✅') : ''}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/dreaming/drafts/${d.id}/promote`, { method: 'POST' });
                          await onRefreshState();
                        }}
                        className="px-3 py-1 bg-slate-900 text-white rounded font-medium"
                      >
                        {tx('1-Kattintásos Skill Aktiválás & Teszt')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-slate-900">
              {tx('Reflexion Öntanuló Prompt Javaslatok')}
            </h3>
            {reflexionSuggestions.length === 0 ? (
              <p className="text-xs text-slate-500">
                {tx(
                  'Ha egy ágens ismétlődő hibát vagy eszközkudarcot vét, a Reflexion motor javaslatot készít.'
                )}
              </p>
            ) : (
              <div className="space-y-3 max-h-[380px] overflow-y-auto">
                {reflexionSuggestions.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs"
                  >
                    <div className="font-semibold text-slate-900">
                      {r.agentName} · <span className="font-normal text-slate-600">{r.reason}</span>
                    </div>
                    <div className="p-2 bg-white border border-slate-200 rounded font-mono text-[11px] text-slate-700">
                      {r.proposedPrompt}
                    </div>
                    {r.applied ? (
                      <div className="font-mono text-emerald-700">
                        {tx('Alkalmazva az ágens promptjára')}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/reflexion/${r.id}/apply`, { method: 'POST' });
                          await onRefreshState();
                        }}
                        className="px-3 py-1 bg-slate-900 text-white rounded font-medium"
                      >
                        {tx('Javaslat Alkalmazása')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'rag' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <FileText className="h-4 w-4 text-slate-700" />
                {tx('Lokális Dokumentum RAG (.pdf, .md, .txt, .csv, .json)')}
              </h3>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer hover:bg-slate-800 whitespace-nowrap shrink-0">
                <Upload className="h-3.5 w-3.5" />
                {tx('Fájl Indexelése')}
                <input
                  type="file"
                  accept=".txt,.md,.pdf,.csv,.json,.log,.ts,.js"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleRagUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            {ragStatus && (
              <div className="p-2 bg-slate-50 border border-slate-200 rounded text-xs font-mono">
                {ragStatus}
              </div>
            )}
            <div className="space-y-2 max-h-[320px] overflow-y-auto">
              {ragDocs.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {tx('Nincs még feltöltött dokumentum a rag-docs/ mappában.')}
                </p>
              ) : (
                ragDocs.map((d) => (
                  <div
                    key={d.name}
                    className="p-3 bg-slate-50 border border-slate-200 rounded flex justify-between text-xs"
                  >
                    <span className="font-mono font-semibold text-slate-900">{d.name}</span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {(d.sizeBytes / 1024).toFixed(1)} KB ·{' '}
                      {new Date(d.updatedAt).toLocaleDateString(intlLocale)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-slate-700" />
                {tx('Offline Túlélő Tudáscsomag (Internet nélkül is elérhető)')}
              </h3>
              {offlineStats && (
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {offlineStats.ragDocsCount} {tx('doksi ·')} {offlineStats.memoryCount}{' '}
                  {tx('memória ·')} {offlineStats.vaultFilesCount} wiki
                </span>
              )}
            </div>
            <form onSubmit={handleOfflineSearch} className="flex gap-2">
              <input
                type="text"
                value={offlineQuery}
                onChange={(e) => setOfflineQuery(e.target.value)}
                placeholder={tx('Pl. systemd, docker, ssh, raspberry, git, ufw...')}
                className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                {tx('Keresés')}
              </button>
            </form>
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {!offlineResult ? (
                <p className="text-xs text-slate-500">
                  {tx(
                    'Helyi keresés internet nélkül a tartós memóriákban, feltöltött RAG dokumentumokban, Obsidian jegyzetekben és a Linux man oldalakban.'
                  )}
                </p>
              ) : offlineResult.memoryHits.length === 0 &&
                offlineResult.localDocHits.length === 0 &&
                !offlineResult.manPageExcerpt ? (
                <p className="text-xs text-slate-500">
                  {tx('Nincs találat erre a kifejezésre a helyi tudástárban.')}
                </p>
              ) : (
                <>
                  {offlineResult.memoryHits.map((m, idx) => (
                    <div
                      key={`mem-${idx}`}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs"
                    >
                      <div className="font-semibold text-slate-900">
                        {tx('Memória:')} {m.entity} ·{' '}
                        <span className="font-mono text-slate-500">score={m.score}</span>
                      </div>
                      <p className="text-slate-700 whitespace-pre-wrap">{m.content}</p>
                    </div>
                  ))}
                  {offlineResult.localDocHits.map((d, idx) => (
                    <div
                      key={`doc-${idx}`}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs"
                    >
                      <div className="font-mono font-semibold text-slate-900">{d.file}</div>
                      <p className="text-slate-700 whitespace-pre-wrap">{d.excerpt}</p>
                    </div>
                  ))}
                  {offlineResult.manPageExcerpt && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs">
                      <div className="font-semibold text-slate-900">
                        {tx('Linux man oldal kivonat')}
                      </div>
                      <pre className="font-mono text-[11px] text-slate-700 whitespace-pre-wrap">
                        {offlineResult.manPageExcerpt}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <MemoryDreamingViewSection2
        ctx={{
          handleCreateDailyNote,
          handleDeleteWiki,
          handleLoadBacklinks,
          handleSaveWiki,
          handleWikiSearch,
          setWikiBacklinks,
          setWikiDraftContent,
          setWikiDraftPath,
          setWikiHits,
          setWikiQuery,
          setWikiSelectedPath,
          subTab,
          tx,
          vaultNotes,
          wikiBacklinks,
          wikiDraftContent,
          wikiDraftPath,
          wikiHits,
          wikiMsg,
          wikiQuery,
          wikiSelectedPath,
        }}
      />
      {subTab === 'knowledge' && (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">
              {tx('Személyes Tudásközpont betöltése...')}
            </div>
          }
        >
          <KnowledgeHubPanel onRefreshState={onRefreshState} />
        </Suspense>
      )}
    </div>
  );
};
