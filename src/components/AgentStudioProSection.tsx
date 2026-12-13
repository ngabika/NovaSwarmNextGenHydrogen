import React, { useEffect, useState } from 'react';
import {
  Workflow,
  Brain,
  BookOpen,
  Sun,
  Mic,
  Play,
  Plus,
  Search,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Monitor,
} from 'lucide-react';
import { useLocale } from '../locales/translations';

interface HeadlessStatus {
  config: {
    preferredMode: 'auto' | 'virtual' | 'playwright';
    viewportWidth: number;
    viewportHeight: number;
    blockTrackers: boolean;
    timeoutMs: number;
  };
  detectedBinary: string | null;
  playwrightInstalled: boolean;
  effectiveMode: 'virtual' | 'playwright';
  note: string;
}

interface WorkflowRecipe {
  id: string;
  name: string;
  description: string;
  trigger: string;
  enabled: boolean;
  lastStatus?: string;
  steps: Array<{ id: string; label: string; kind: string; requiresApproval: boolean }>;
}

interface ConsensusResult {
  id: string;
  prompt: string;
  agreementScore: number;
  sharedKeywords: string[];
  synthesis: string;
  answers: Array<{
    provider: string;
    model: string;
    answer: string;
    source: string;
    latencyMs: number;
  }>;
}

interface KnowledgeDoc {
  id: string;
  title: string;
  sourceType: string;
  sourceRef: string;
  chunkCount: number;
  createdAt: string;
}

interface KnowledgeHit {
  documentId: string;
  title: string;
  snippet: string;
  score: number;
}

interface DailyBriefReport {
  headline: string;
  generatedAt: string;
  highlights: string[];
  warnings: string[];
}

export const AgentStudioProSection: React.FC = () => {
  const { intlLocale } = useLocale();
  const [headless, setHeadless] = useState<HeadlessStatus | null>(null);
  const [workflows, setWorkflows] = useState<WorkflowRecipe[]>([]);
  const [lastWfMsg, setLastWfMsg] = useState<string | null>(null);
  const [consensusPrompt, setConsensusPrompt] = useState('');
  const [consensusResult, setConsensusResult] = useState<ConsensusResult | null>(null);
  const [consensusBusy, setConsensusBusy] = useState(false);

  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [ragQuery, setRagQuery] = useState('');
  const [ragHits, setRagHits] = useState<KnowledgeHit[]>([]);

  const [brief, setBrief] = useState<DailyBriefReport | null>(null);
  const [voiceInput, setVoiceInput] = useState('');
  const [voiceReply, setVoiceReply] = useState<string | null>(null);

  const loadAll = async () => {
    const [hRes, wRes, kRes, bRes] = await Promise.all([
      fetch('/api/agent-studio/browser/headless'),
      fetch('/api/agent-studio/workflows'),
      fetch('/api/agent-studio/knowledge'),
      fetch('/api/agent-studio/brief'),
    ]);
    if (hRes.ok) setHeadless(await hRes.json());
    if (wRes.ok) {
      const wd = await wRes.json();
      setWorkflows(wd.workflows || []);
    }
    if (kRes.ok) {
      const kd = await kRes.json();
      setDocs(kd.documents || []);
    }
    if (bRes.ok) {
      const bd = await bRes.json();
      setBrief(bd.lastReport || null);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const runWf = async (id: string, dryRun: boolean) => {
    const res = await fetch(`/api/agent-studio/workflows/${id}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dryRun }),
    });
    if (res.ok) {
      const data = await res.json();
      setLastWfMsg(`${data.run.workflowName}: ${data.run.status}`);
      await loadAll();
    }
  };

  const askConsensus = async () => {
    if (!consensusPrompt.trim()) return;
    setConsensusBusy(true);
    try {
      const res = await fetch('/api/agent-studio/consensus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: consensusPrompt, allowLiveRouter: false }),
      });
      if (res.ok) {
        const data = await res.json();
        setConsensusResult(data.result);
      }
    } finally {
      setConsensusBusy(false);
    }
  };

  const addDoc = async () => {
    if (!docTitle.trim() || !docContent.trim()) return;
    const res = await fetch('/api/agent-studio/knowledge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: docTitle, content: docContent, sourceType: 'note' }),
    });
    if (res.ok) {
      setDocTitle('');
      setDocContent('');
      await loadAll();
    }
  };

  const removeDoc = async (id: string) => {
    await fetch(`/api/agent-studio/knowledge/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const searchRag = async () => {
    if (!ragQuery.trim()) return;
    const res = await fetch(`/api/agent-studio/knowledge/search?q=${encodeURIComponent(ragQuery)}`);
    if (res.ok) {
      const data = await res.json();
      setRagHits(data.hits || []);
    }
  };

  const triggerBrief = async () => {
    const res = await fetch('/api/agent-studio/brief/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period: 'manual' }),
    });
    if (res.ok) {
      const data = await res.json();
      setBrief(data.report);
    }
  };

  const sendVoice = async () => {
    if (!voiceInput.trim()) return;
    const res = await fetch('/api/agent-studio/voice/intent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: voiceInput }),
    });
    if (res.ok) {
      const data = await res.json();
      setVoiceReply(`${data.intent}: ${data.reply}`);
    }
  };

  return (
    <div className="space-y-4">
      {/* Headless Browser Runtime */}
      {headless && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Monitor className="h-4 w-4 text-sky-400" />
            <div>
              <div className="text-xs font-semibold text-slate-100">
                Headless böngésző motor ({headless.effectiveMode})
              </div>
              <div className="text-[11px] text-slate-400">{headless.note}</div>
            </div>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            {headless.config.viewportWidth}×{headless.config.viewportHeight}
          </span>
        </div>
      )}

      {/* Connected Workflows */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Workflow className="h-4 w-4 text-indigo-400" />
            Összekapcsolt automatizációk (Receptek)
          </div>
          {lastWfMsg && <span className="text-[11px] text-emerald-400">{lastWfMsg}</span>}
        </div>
        <div className="space-y-2">
          {workflows.map((wf) => (
            <div
              key={wf.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs"
            >
              <div>
                <div className="font-medium text-slate-100">{wf.name}</div>
                <div className="text-[11px] text-slate-400">{wf.description}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void runWf(wf.id, true)}
                  className="px-2.5 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800"
                >
                  Próbaüzem
                </button>
                <button
                  type="button"
                  onClick={() => void runWf(wf.id, false)}
                  className="px-2.5 py-1 rounded bg-indigo-600 text-white hover:bg-indigo-500 inline-flex items-center gap-1"
                >
                  <Play className="h-3 w-3" />
                  Futtatás
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Multi-Model Consensus */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Brain className="h-4 w-4 text-purple-400" />
          Egységes AI-csapat (Multi-Model Consensus)
        </div>
        <div className="flex gap-2">
          <input
            value={consensusPrompt}
            onChange={(e) => setConsensusPrompt(e.target.value)}
            placeholder="Kérdés több modell összehasonlításához..."
            className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100"
          />
          <button
            type="button"
            disabled={consensusBusy}
            onClick={() => void askConsensus()}
            className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-medium hover:bg-purple-500 disabled:opacity-50"
          >
            {consensusBusy ? 'Elemzés...' : 'Összehasonlítás'}
          </button>
        </div>
        {consensusResult && (
          <div className="rounded-lg border border-purple-900/60 bg-purple-950/20 p-3 text-xs space-y-1.5">
            <div className="font-semibold text-purple-200">
              Egyetértés: {consensusResult.agreementScore}%
            </div>
            <div className="text-slate-300">{consensusResult.synthesis}</div>
          </div>
        )}
      </div>

      {/* Personal Knowledge Base (RAG) */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <BookOpen className="h-4 w-4 text-emerald-400" />
          Tartós személyes tudástár (RAG, {docs.length} dokumentum)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <input
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            placeholder="Dokumentum címe"
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
          />
          <input
            value={docContent}
            onChange={(e) => setDocContent(e.target.value)}
            placeholder="Tartalom vagy jegyzet..."
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
          />
          <button
            type="button"
            onClick={() => void addDoc()}
            className="rounded-lg bg-emerald-600 text-white text-xs font-medium px-3 py-1.5 hover:bg-emerald-500 inline-flex items-center justify-center gap-1"
          >
            <Plus className="h-3.5 w-3.5" />
            Hozzáadás
          </button>
        </div>
        <div className="flex gap-2">
          <input
            value={ragQuery}
            onChange={(e) => setRagQuery(e.target.value)}
            placeholder="Keresés a tudástárban forrásmegjelöléssel..."
            className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
          />
          <button
            type="button"
            onClick={() => void searchRag()}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800 inline-flex items-center gap-1"
          >
            <Search className="h-3.5 w-3.5" />
            Keresés
          </button>
        </div>
        {ragHits.length > 0 && (
          <div className="space-y-1.5">
            {ragHits.map((h) => (
              <div
                key={`${h.documentId}-${h.score}`}
                className="rounded border border-slate-800 bg-slate-900/60 p-2 text-xs"
              >
                <div className="font-medium text-emerald-300">
                  {h.title} (relevancia: {Math.round(h.score * 100)}%)
                </div>
                <div className="text-slate-400 text-[11px]">{h.snippet}</div>
              </div>
            ))}
          </div>
        )}
        {docs.length > 0 && (
          <div className="divide-y divide-slate-800/80 text-xs">
            {docs.map((d) => (
              <div key={d.id} className="py-1.5 flex items-center justify-between">
                <span className="text-slate-300">
                  {d.title} <span className="text-slate-500">({d.chunkCount} részlet)</span>
                </span>
                <button
                  type="button"
                  onClick={() => void removeDoc(d.id)}
                  className="text-rose-400 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Daily Brief & Voice */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Sun className="h-4 w-4 text-amber-400" />
              Proaktív napi brief
            </div>
            <button
              type="button"
              onClick={() => void triggerBrief()}
              className="px-2.5 py-1 rounded bg-amber-600 text-white text-xs hover:bg-amber-500"
            >
              Összefoglaló most
            </button>
          </div>
          {brief ? (
            <div className="space-y-1.5 text-xs">
              <div className="font-semibold text-slate-200">
                {brief.headline} ({new Date(brief.generatedAt).toLocaleTimeString(intlLocale)})
              </div>
              {brief.warnings.map((w, i) => (
                <div key={i} className="flex items-center gap-1.5 text-amber-300 text-[11px]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {w}
                </div>
              ))}
              {brief.highlights.map((h, i) => (
                <div key={i} className="flex items-center gap-1.5 text-slate-300 text-[11px]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  {h}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-500">Kattints a gombra azonnali helyzetképhez.</div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Mic className="h-4 w-4 text-sky-400" />
            Hang-asszisztens parancsértelmező
          </div>
          <div className="flex gap-2">
            <input
              value={voiceInput}
              onChange={(e) => setVoiceInput(e.target.value)}
              placeholder="Pl. Mutasd a napi briefet / Nyisd meg https://..."
              className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
            />
            <button
              type="button"
              onClick={() => void sendVoice()}
              className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs hover:bg-sky-500"
            >
              Értelmezés
            </button>
          </div>
          {voiceReply && <div className="text-xs text-sky-200">{voiceReply}</div>}
        </div>
      </div>
    </div>
  );
};
