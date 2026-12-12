import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Download,
  FileText,
  GitCompare,
  Globe,
  HelpCircle,
  Network,
  RefreshCw,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import type {
  DailyWeeklyNoteSummary,
  DocumentQaAnswer,
  GlossaryTermItem,
  MemoryBundleExport,
  MemoryConflictCandidate,
  MemoryExpirationReport,
  RichKnowledgeGraph,
  SavedWebPageRecord,
  VerifiedFactItem,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface RagDocItem {
  name: string;
  sizeBytes: number;
  updatedAt: string;
}

interface KnowledgeOverviewResponse {
  ragDocuments: RagDocItem[];
  savedWebPages: SavedWebPageRecord[];
  personalFacts: VerifiedFactItem[];
  expirationReport: MemoryExpirationReport;
  summaries: DailyWeeklyNoteSummary[];
  glossaryTerms: GlossaryTermItem[];
  knowledgeGraph: RichKnowledgeGraph;
  conflicts: MemoryConflictCandidate[];
}

interface Props {
  onRefreshState: () => Promise<void>;
}

export const KnowledgeHubPanel: React.FC<Props> = ({ onRefreshState }) => {
  const { tx, intlLocale } = useLocale();
  const [subSection, setSubSection] = useState<
    'docs_qa' | 'facts_glossary' | 'graph_conflicts_export'
  >('docs_qa');
  const [data, setData] = useState<KnowledgeOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // F012 Web saver
  const [webUrl, setWebUrl] = useState('');

  // F015 Document Q&A
  const [qaQuestion, setQaQuestion] = useState('');
  const [qaUseLlm, setQaUseLlm] = useState(false);
  const [qaAnswer, setQaAnswer] = useState<DocumentQaAnswer | null>(null);

  // F013 Fact CRUD
  const [factCategory, setFactCategory] = useState('Személyes');
  const [factKey, setFactKey] = useState('');
  const [factValue, setFactValue] = useState('');
  const [factSource, setFactSource] = useState('');
  const [factExpiry, setFactExpiry] = useState('');

  // F017 Glossary CRUD
  const [glTerm, setGlTerm] = useState('');
  const [glDomain, setGlDomain] = useState('Általános');
  const [glDefinition, setGlDefinition] = useState('');

  // F018 Graph filter
  const [graphKindFilter, setGraphKindFilter] = useState<string>('all');

  // F020 Export/Import
  const [exportFormat, setExportFormat] = useState<'json' | 'markdown'>('json');
  const [exportPass, setExportPass] = useState('');
  const [exportedBundle, setExportedBundle] = useState<MemoryBundleExport | null>(null);
  const [importPayload, setImportPayload] = useState('');
  const [importPass, setImportPass] = useState('');

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/batch02/knowledge/overview', { cache: 'no-store' });
      if (res.ok) {
        setData((await res.json()) as KnowledgeOverviewResponse);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const comma = raw.indexOf(',');
      if (comma === -1) return;
      const dataBase64 = raw.slice(comma + 1);
      setBusy('doc_upload');
      setStatusMsg(null);
      try {
        const res = await fetch('/api/batch02/knowledge/documents/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: file.name,
            mimeType: file.type || undefined,
            dataBase64,
          }),
        });
        const json = (await res.json()) as { chunksCreated?: number; error?: string };
        if (!res.ok) {
          setStatusMsg({ ok: false, text: json.error || tx('Dokumentum feldolgozási hiba') });
        } else {
          setStatusMsg({
            ok: true,
            text: tx('Dokumentum indexelve: {0} ({1} blokk)', file.name, json.chunksCreated ?? 0),
          });
          await Promise.all([loadOverview(), onRefreshState()]);
        }
      } finally {
        setBusy(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveWebPage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!webUrl.trim()) return;
    setBusy('web_save');
    setStatusMsg(null);
    try {
      const res = await fetch('/api/batch02/knowledge/web-save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: webUrl.trim() }),
      });
      const json = (await res.json()) as { record?: SavedWebPageRecord; error?: string };
      if (!res.ok || !json.record) {
        setStatusMsg({ ok: false, text: json.error || tx('Weboldal mentési hiba') });
      } else {
        setWebUrl('');
        setStatusMsg({
          ok: true,
          text: tx(
            'Weboldal elmentve: {0} ({1} blokk)',
            json.record.title,
            json.record.chunksIndexed
          ),
        });
        await Promise.all([loadOverview(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteWebPage = async (id: string) => {
    await fetch(`/api/batch02/knowledge/web-save/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await Promise.all([loadOverview(), onRefreshState()]);
  };

  const handleAskQa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaQuestion.trim()) return;
    setBusy('qa');
    try {
      const res = await fetch('/api/batch02/knowledge/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: qaQuestion.trim(), useLlm: qaUseLlm }),
      });
      if (res.ok) {
        setQaAnswer((await res.json()) as DocumentQaAnswer);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateSummary = async (period: 'daily' | 'weekly') => {
    setBusy(`summary-${period}`);
    try {
      const res = await fetch('/api/batch02/knowledge/summaries/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period, useLlm: false }),
      });
      if (res.ok) {
        setMsgInfo(true, tx('Jegyzet-összefoglaló elkészült.'));
        await Promise.all([loadOverview(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  const setMsgInfo = (ok: boolean, text: string) => setStatusMsg({ ok, text });

  const handleSaveFact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!factKey.trim() || !factValue.trim()) return;
    setBusy('fact_save');
    try {
      const res = await fetch('/api/batch02/knowledge/facts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: factCategory,
          factKey: factKey.trim(),
          factValue: factValue.trim(),
          source: factSource.trim() || undefined,
          expiresAt: factExpiry ? new Date(factExpiry).toISOString() : null,
        }),
      });
      if (res.ok) {
        setFactKey('');
        setFactValue('');
        setFactSource('');
        setFactExpiry('');
        setMsgInfo(true, tx('Személyes tény rögzítve.'));
        await Promise.all([loadOverview(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteFact = async (id: string) => {
    await fetch(`/api/batch02/knowledge/facts/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await Promise.all([loadOverview(), onRefreshState()]);
  };

  const handleVerifyExpired = async (kind: 'fact' | 'memory', id: string) => {
    await fetch('/api/batch02/knowledge/expiration/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, id, extendDays: 90 }),
    });
    await Promise.all([loadOverview(), onRefreshState()]);
  };

  const handleSaveGlossary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!glTerm.trim() || !glDefinition.trim()) return;
    setBusy('gl_save');
    try {
      const res = await fetch('/api/batch02/knowledge/glossary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          term: glTerm.trim(),
          domain: glDomain.trim() || 'Általános',
          definition: glDefinition.trim(),
        }),
      });
      if (res.ok) {
        setGlTerm('');
        setGlDefinition('');
        setMsgInfo(true, tx('Fogalom elmentve a szótárba.'));
        await Promise.all([loadOverview(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteGlossary = async (id: string) => {
    await fetch(`/api/batch02/knowledge/glossary/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await Promise.all([loadOverview(), onRefreshState()]);
  };

  const handleResolveConflict = async (
    action: 'merge' | 'supersede' | 'keep_both',
    keepId: string,
    dropId: string
  ) => {
    setBusy(`conf-${keepId}`);
    try {
      const res = await fetch('/api/batch02/knowledge/conflicts/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, keepId, dropId }),
      });
      if (res.ok) {
        await Promise.all([loadOverview(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleExportBundle = async (download = false) => {
    setBusy('export');
    try {
      const res = await fetch('/api/batch02/knowledge/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: exportFormat,
          encryptionPassword: exportPass.trim() || undefined,
        }),
      });
      const json = (await res.json()) as MemoryBundleExport & { error?: string };
      if (!res.ok) {
        setMsgInfo(false, json.error || tx('Exportálási hiba'));
      } else {
        setExportedBundle(json);
        if (download) {
          const ext = json.encrypted || json.format === 'json' ? 'json' : 'md';
          const blob = new Blob([json.payload], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `novaswarm-knowledge.${ext}`;
          a.click();
          URL.revokeObjectURL(url);
        }
      }
    } finally {
      setBusy(null);
    }
  };

  const handleImportBundle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importPayload.trim()) return;
    setBusy('import');
    try {
      const res = await fetch('/api/batch02/knowledge/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payload: importPayload,
          decryptionPassword: importPass.trim() || undefined,
        }),
      });
      const json = (await res.json()) as {
        importedMemories?: number;
        importedFacts?: number;
        importedGlossary?: number;
        error?: string;
      };
      if (!res.ok) {
        setMsgInfo(false, json.error || tx('Importálási hiba'));
      } else {
        setImportPayload('');
        setImportPass('');
        setMsgInfo(
          true,
          tx(
            'Tudáscsomag importálva: {0} memória, {1} tény, {2} fogalom.',
            json.importedMemories ?? 0,
            json.importedFacts ?? 0,
            json.importedGlossary ?? 0
          )
        );
        await Promise.all([loadOverview(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  if (loading || !data) {
    return (
      <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
        {tx('Személyes Tudásközpont betöltése...')}
      </div>
    );
  }

  const graphNodes = data.knowledgeGraph.nodes.filter(
    (n) => graphKindFilter === 'all' || n.kind === graphKindFilter
  );

  return (
    <div className="space-y-6">
      {/* Summary Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-slate-700 dark:text-slate-300" />
              {tx('Személyes Tudásközpont & Dokumentum Q&A')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tx(
                'PDF/DOCX betöltő · Weboldal mentő · Tények rólam · Fogalomtár · Tudásgráf · Ütközéskezelő'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {tx('Frissítés')}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <div className="text-slate-500">{tx('Dokumentumok / Web')}</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {data.ragDocuments.length} / {data.savedWebPages.length}
            </div>
          </div>
          <div>
            <div className="text-slate-500">{tx('Személyes Tények')}</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {data.personalFacts.length}
            </div>
          </div>
          <div>
            <div className="text-slate-500">{tx('Lejáró / Elévült')}</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {data.expirationReport.unverifiedCount}
            </div>
          </div>
          <div>
            <div className="text-slate-500">{tx('Fogalomtár')}</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {data.glossaryTerms.length}
            </div>
          </div>
          <div>
            <div className="text-slate-500">{tx('Ütközések / Gráf Élek')}</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {data.conflicts.length} / {data.knowledgeGraph.edges.length}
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

      {/* Section Switcher */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg w-fit">
        {(
          [
            { id: 'docs_qa', label: tx('Dokumentumok, Web & Q&A') },
            { id: 'facts_glossary', label: tx('Tények, Lejárat & Fogalomtár') },
            { id: 'graph_conflicts_export', label: tx('Tudásgráf, Ütközések & Export') },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubSection(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subSection === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Docs, Web Saver, Q&A, Summaries */}
      {subSection === 'docs_qa' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* F011: Multi-format Document Loader */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-slate-600" />
                {tx('Dokumentum Betöltő (PDF, DOCX, MD, TXT — F011)')}
              </h4>
              <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border border-dashed border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {busy === 'doc_upload'
                    ? tx('Feldolgozás...')
                    : tx('Fájl Kiválasztása & Indexelése')}
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,.md,.txt,.csv,.json,.html"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileUpload(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              {data.ragDocuments.length === 0 ? (
                <div className="text-xs text-slate-500">
                  {tx('Még nincs feltöltött dokumentum.')}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
                  {data.ragDocuments.map((d) => (
                    <div key={d.name} className="py-1.5 flex justify-between text-xs">
                      <span className="font-mono truncate">{d.name}</span>
                      <span className="font-mono tabular-nums text-slate-500 shrink-0">
                        {Math.max(1, Math.round(d.sizeBytes / 1024))} KB
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* F012: Web Page Saver */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Globe className="h-4 w-4 text-slate-600" />
                {tx('Weboldal Mentő Kereshető Szövegként (F012)')}
              </h4>
              <form onSubmit={handleSaveWebPage} className="flex gap-2">
                <input
                  type="url"
                  value={webUrl}
                  onChange={(e) => setWebUrl(e.target.value)}
                  placeholder="https://..."
                  aria-label={tx('Mentendő webcím')}
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
                <button
                  type="submit"
                  disabled={busy === 'web_save'}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg whitespace-nowrap"
                >
                  {tx('Oldal Mentése')}
                </button>
              </form>
              {data.savedWebPages.length === 0 ? (
                <div className="text-xs text-slate-500">{tx('Még nincs elmentett weboldal.')}</div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
                  {data.savedWebPages.map((p) => (
                    <div key={p.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{p.title}</div>
                        <div className="text-slate-500 truncate font-mono">{p.url}</div>
                      </div>
                      <button
                        type="button"
                        aria-label={tx('Weboldal törlése: {0}', p.title)}
                        onClick={() => void handleDeleteWebPage(p.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* F015: Document Q&A */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <HelpCircle className="h-4 w-4 text-slate-600" />
                {tx('Kérdezz-Felelek Saját Dokumentumokból Forrásjelöléssel (F015)')}
              </h4>
              <form onSubmit={handleAskQa} className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={qaQuestion}
                    onChange={(e) => setQaQuestion(e.target.value)}
                    placeholder={tx(
                      'Kérdezz a feltöltött dokumentumokról, weboldalakról vagy tényekről...'
                    )}
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <button
                    type="submit"
                    disabled={busy === 'qa'}
                    className="px-4 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg whitespace-nowrap"
                  >
                    {tx('Kérdezés')}
                  </button>
                </div>
                <label className="flex items-center gap-2 text-xs cursor-pointer text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={qaUseLlm}
                    onChange={(e) => setQaUseLlm(e.target.checked)}
                  />
                  <span>{tx('AI összefoglaló engedélyezése (központi routeren keresztül)')}</span>
                </label>
              </form>

              {qaAnswer && (
                <div className="space-y-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs">
                  <div className="whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                    {qaAnswer.answer}
                  </div>
                  {qaAnswer.citations.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
                      {qaAnswer.citations.map((c) => (
                        <div key={c.index} className="text-slate-500">
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                            [{c.index}]
                          </span>{' '}
                          {c.title} — {c.snippet.slice(0, 120)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* F016: Periodic Summaries */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <CalendarClock className="h-4 w-4 text-slate-600" />
                  {tx('Automatikus Napi / Heti Jegyzet-összefoglaló (F016)')}
                </h4>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleGenerateSummary('daily')}
                    className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg whitespace-nowrap"
                  >
                    {tx('Napi Összefoglaló')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleGenerateSummary('weekly')}
                    className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg whitespace-nowrap"
                  >
                    {tx('Heti Összefoglaló')}
                  </button>
                </div>
              </div>
              {data.summaries.length === 0 ? (
                <div className="text-xs text-slate-500">
                  {tx('Még nem készült időszakos jegyzet-összefoglaló.')}
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {data.summaries.slice(0, 4).map((s) => (
                    <div
                      key={s.id}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs space-y-1"
                    >
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {s.headline}
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-slate-600 dark:text-slate-300">
                        {s.summaryMarkdown.slice(0, 320)}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Personal Facts, Memory Expiration, Glossary */}
      {subSection === 'facts_glossary' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* F013: Personal Fact Vault */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-slate-600" />
                {tx('Személyes Ténybank — „Tények rólam” (F013)')}
              </h4>
              <form
                onSubmit={handleSaveFact}
                className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
              >
                <input
                  type="text"
                  value={factCategory}
                  onChange={(e) => setFactCategory(e.target.value)}
                  placeholder={tx('Kategória (pl. Egészség)')}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                />
                <input
                  type="text"
                  value={factKey}
                  onChange={(e) => setFactKey(e.target.value)}
                  placeholder={tx('Tény kulcsa (pl. Lakcím)')}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                />
                <input
                  type="text"
                  value={factValue}
                  onChange={(e) => setFactValue(e.target.value)}
                  placeholder={tx('Tény értéke...')}
                  className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                />
                <input
                  type="text"
                  value={factSource}
                  onChange={(e) => setFactSource(e.target.value)}
                  placeholder={tx('Forrás (opcionális)')}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                />
                <input
                  type="date"
                  value={factExpiry}
                  onChange={(e) => setFactExpiry(e.target.value)}
                  aria-label={tx('Lejárati dátum')}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 px-3 py-1.5 font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg"
                >
                  {tx('Tény Mentése')}
                </button>
              </form>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                {data.personalFacts.map((f) => (
                  <div key={f.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {f.factKey}: {f.factValue}
                      </div>
                      <div className="text-slate-500">
                        {f.category} · {f.source || tx('Operátor')}
                        {f.staleFlag ? ` · ${tx('Ellenőrzés szükséges')}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={tx('Tény törlése: {0}', f.factKey)}
                      onClick={() => void handleDeleteFact(f.id)}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* F014 + F017 */}
            <div className="space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-slate-600" />
                  {tx('Memória Lejárat & Ellenőrzési Sor (F014)')}
                </h4>
                {data.expirationReport.unverifiedCount === 0 ? (
                  <div className="text-xs text-emerald-700 dark:text-emerald-400">
                    {tx('Minden személyes tény és memória naprakész.')}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
                    {data.expirationReport.expiredFacts.map((f) => (
                      <div
                        key={f.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-medium">
                            {f.factKey}: {f.factValue}
                          </div>
                          <div className="text-amber-700 dark:text-amber-400">
                            {tx('Lejárt vagy régen ellenőrzött tény')}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleVerifyExpired('fact', f.id)}
                          className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded whitespace-nowrap"
                        >
                          {tx('Megerősítés (+90 nap)')}
                        </button>
                      </div>
                    ))}
                    {data.expirationReport.staleMemories.slice(0, 6).map((m) => (
                      <div
                        key={m.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="truncate">
                          <div className="font-medium truncate">{m.entity}</div>
                          <div className="text-slate-500 truncate">{m.content.slice(0, 80)}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleVerifyExpired('memory', m.id)}
                          className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded whitespace-nowrap shrink-0"
                        >
                          {tx('Frissítés')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Saját Fogalomtár & Rövidítések (F017)')}
                </h4>
                <form onSubmit={handleSaveGlossary} className="grid grid-cols-2 gap-2 text-xs">
                  <input
                    type="text"
                    value={glTerm}
                    onChange={(e) => setGlTerm(e.target.value)}
                    placeholder={tx('Fogalom / rövidítés')}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                  />
                  <input
                    type="text"
                    value={glDomain}
                    onChange={(e) => setGlDomain(e.target.value)}
                    placeholder={tx('Szakterület')}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                  />
                  <input
                    type="text"
                    value={glDefinition}
                    onChange={(e) => setGlDefinition(e.target.value)}
                    placeholder={tx('Definíció...')}
                    className="col-span-2 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                  />
                  <button
                    type="submit"
                    className="col-span-2 px-3 py-1.5 font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg"
                  >
                    {tx('Fogalom Hozzáadása')}
                  </button>
                </form>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
                  {data.glossaryTerms.map((g) => (
                    <div
                      key={g.id}
                      className="py-1.5 flex items-start justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold">{g.term}</span>{' '}
                        <span className="text-slate-500">({g.domain})</span>: {g.definition}
                      </div>
                      <button
                        type="button"
                        aria-label={tx('Fogalom törlése: {0}', g.term)}
                        onClick={() => void handleDeleteGlossary(g.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Knowledge Graph, Conflicts & Bundle Export/Import */}
      {subSection === 'graph_conflicts_export' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* F018: Rich Knowledge Graph */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Network className="h-4 w-4 text-slate-600" />
                  {tx('Gazdag Tudásgráf: Személyek, Eszközök, Projektek (F018)')}
                </h4>
                <select
                  value={graphKindFilter}
                  onChange={(e) => setGraphKindFilter(e.target.value)}
                  aria-label={tx('Gráf típus szűrő')}
                  className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                >
                  <option value="all">{tx('Minden entitás')}</option>
                  <option value="person">{tx('Személyek')}</option>
                  <option value="device">{tx('Eszközök')}</option>
                  <option value="project">{tx('Projektek')}</option>
                  <option value="memory">{tx('Memóriák')}</option>
                  <option value="glossary">{tx('Fogalmak')}</option>
                </select>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500">
                {tx('Személyek:')} {data.knowledgeGraph.counts.person ?? 0} · {tx('Eszközök:')}{' '}
                {data.knowledgeGraph.counts.device ?? 0} · {tx('Projektek:')}{' '}
                {data.knowledgeGraph.counts.project ?? 0} · {tx('Élek:')}{' '}
                {data.knowledgeGraph.counts.edges ?? 0}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
                {graphNodes.slice(0, 30).map((n) => (
                  <div
                    key={n.id}
                    className="py-1.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="truncate">
                      <span className="font-mono text-slate-500 mr-1.5">[{n.kind}]</span>
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {n.label}
                      </span>
                      {n.detail && <span className="text-slate-500 ml-1.5">· {n.detail}</span>}
                    </div>
                    <span className="font-mono tabular-nums text-slate-500 shrink-0">
                      w:{n.weight}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* F019: Duplicate & Contradiction Detector */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <GitCompare className="h-4 w-4 text-slate-600" />
                {tx('Duplikáció & Ellentmondás Detektor (F019)')}
              </h4>
              {data.conflicts.length === 0 ? (
                <div className="text-xs text-emerald-700 dark:text-emerald-400 py-3">
                  {tx('Nem található duplikátum vagy ellentmondás a memóriák között.')}
                </div>
              ) : (
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {data.conflicts.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs space-y-2"
                    >
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {c.kind === 'contradiction' ? tx('Ellentmondás') : tx('Duplikátum')} ·{' '}
                        {c.reason}
                      </div>
                      <div className="grid grid-cols-1 gap-1 text-slate-600 dark:text-slate-300">
                        <div>
                          A ({c.entityA}): {c.contentA.slice(0, 120)}
                        </div>
                        <div>
                          B ({c.entityB}): {c.contentB.slice(0, 120)}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handleResolveConflict('merge', c.entryAId, c.entryBId)
                          }
                          className="px-2.5 py-1 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded whitespace-nowrap"
                        >
                          {tx('Egyesítés')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleResolveConflict('supersede', c.entryBId, c.entryAId)
                          }
                          className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded whitespace-nowrap"
                        >
                          {tx('B Felülírja A-t')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleResolveConflict('keep_both', c.entryAId, c.entryBId)
                          }
                          className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded whitespace-nowrap"
                        >
                          {tx('Mindkettő Marad')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* F020: Export / Import */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Download className="h-4 w-4 text-slate-600" />
              {tx('Tudásbázis Export / Import (JSON, Markdown, AES-256-GCM — F020)')}
            </h4>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  <select
                    value={exportFormat}
                    onChange={(e) => setExportFormat(e.target.value as 'json' | 'markdown')}
                    aria-label={tx('Export formátum')}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                  >
                    <option value="json">JSON</option>
                    <option value="markdown">Markdown</option>
                  </select>
                  <input
                    type="password"
                    value={exportPass}
                    onChange={(e) => setExportPass(e.target.value)}
                    placeholder={tx('Titkosítási jelszó (opc., min. 6 kar.)')}
                    className="flex-1 min-w-[160px] px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                  />
                  <button
                    type="button"
                    disabled={busy === 'export'}
                    onClick={() => void handleExportBundle(true)}
                    className="px-3 py-1.5 font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg whitespace-nowrap"
                  >
                    {tx('Exportálás')}
                  </button>
                </div>
                {exportedBundle && (
                  <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-800/50 font-mono">
                    {new Date(exportedBundle.exportedAt).toLocaleString(intlLocale)} ·{' '}
                    {exportedBundle.encrypted
                      ? tx('Titkosított (AES-256-GCM)')
                      : exportedBundle.format}{' '}
                    · {exportedBundle.counts.memories} {tx('memória')}
                  </div>
                )}
              </div>

              <form onSubmit={handleImportBundle} className="space-y-2.5">
                <textarea
                  rows={3}
                  value={importPayload}
                  onChange={(e) => setImportPayload(e.target.value)}
                  placeholder={tx(
                    'Illessz be JSON, Markdown vagy titkosított tudáscsomagot az importáláshoz...'
                  )}
                  className="w-full p-2.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={importPass}
                    onChange={(e) => setImportPass(e.target.value)}
                    placeholder={tx('Visszafejtési jelszó (ha titkosított)')}
                    className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                  />
                  <button
                    type="submit"
                    disabled={busy === 'import'}
                    className="px-3 py-1.5 font-medium border border-slate-300 dark:border-slate-700 rounded-lg whitespace-nowrap"
                  >
                    {tx('Csomag Importálása')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
