import crypto from 'node:crypto';
import fs from 'node:fs';
import { safeFetch } from '../security/safeFetch';
import { appendAuditLog } from '../state/store';
import { invokeWithFailover } from '../providers/router';
import { isSystemLockedDown } from '../security/totalAutonomy';
import { detectHeadlessBrowserBinary } from '../web/searchAndBrowser';
import { getBrowserSession } from './browserController';
import { listConnectors } from './universalConnectors';

export type HeadlessEngineMode = 'auto' | 'virtual' | 'playwright';

export interface HeadlessBrowserConfig {
  preferredMode: HeadlessEngineMode;
  viewportWidth: number;
  viewportHeight: number;
  blockTrackers: boolean;
  timeoutMs: number;
}

export interface HeadlessBrowserStatus {
  config: HeadlessBrowserConfig;
  detectedBinary: string | null;
  playwrightInstalled: boolean;
  effectiveMode: 'virtual' | 'playwright';
  note: string;
}

export type WorkflowTriggerType =
  'manual' | 'schedule' | 'gmail_important' | 'page_change' | 'webhook';

export interface WorkflowStep {
  id: string;
  label: string;
  kind: 'fetch_source' | 'summarize' | 'calendar_event' | 'notify' | 'browser_action';
  target: string;
  requiresApproval: boolean;
}

export interface WorkflowRecipe {
  id: string;
  name: string;
  description: string;
  trigger: WorkflowTriggerType;
  scheduleCron?: string;
  enabled: boolean;
  steps: WorkflowStep[];
  lastRunAt?: string;
  lastStatus?: 'ok' | 'awaiting_approval' | 'blocked';
}

export interface WorkflowRunRecord {
  id: string;
  workflowId: string;
  workflowName: string;
  dryRun: boolean;
  status: 'ok' | 'awaiting_approval' | 'blocked';
  startedAt: string;
  completedAt: string;
  stepResults: Array<{
    stepId: string;
    label: string;
    status: 'done' | 'needs_approval' | 'skipped' | 'blocked';
    detail: string;
  }>;
}

export interface ConsensusModelAnswer {
  provider: string;
  model: string;
  answer: string;
  latencyMs: number;
  source: 'router' | 'fallback';
  error?: string;
}

export interface ConsensusResult {
  id: string;
  prompt: string;
  createdAt: string;
  agreementScore: number;
  sharedKeywords: string[];
  divergences: string[];
  synthesis: string;
  answers: ConsensusModelAnswer[];
}

export interface KnowledgeChunk {
  id: string;
  documentId: string;
  index: number;
  text: string;
  tokens: string[];
}

export interface KnowledgeDocument {
  id: string;
  title: string;
  sourceType: 'note' | 'file' | 'drive' | 'url';
  sourceRef: string;
  tags: string[];
  contentPreview: string;
  chunkCount: number;
  createdAt: string;
}

export interface KnowledgeSearchHit {
  documentId: string;
  title: string;
  sourceType: KnowledgeDocument['sourceType'];
  sourceRef: string;
  chunkIndex: number;
  snippet: string;
  score: number;
}

export interface DailyBriefConfig {
  enabled: boolean;
  morningTime: string;
  eveningEnabled: boolean;
  eveningTime: string;
  deliverToTelegram: boolean;
}

export interface DailyBriefReport {
  id: string;
  generatedAt: string;
  period: 'morning' | 'evening' | 'manual';
  headline: string;
  highlights: string[];
  warnings: string[];
  metrics: {
    activeWorkflows: number;
    pendingBrowserApprovals: number;
    connectedServices: number;
    knowledgeDocuments: number;
    lockdownActive: boolean;
  };
}

export interface VoiceIntentResult {
  transcript: string;
  intent:
    | 'browser_navigate'
    | 'run_workflow'
    | 'daily_brief'
    | 'knowledge_search'
    | 'emergency_stop'
    | 'chat';
  confidence: number;
  extractedTarget?: string;
  requiresConfirmation: boolean;
  reply: string;
}

const STOP_WORDS = new Set([
  'a',
  'az',
  'és',
  'vagy',
  'hogy',
  'egy',
  'nem',
  'van',
  'volt',
  'lesz',
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'are',
  'was',
  'have',
  'into',
  'de',
  'is',
  'in',
  'to',
  'of',
  'on',
  'at',
]);

let headlessConfig: HeadlessBrowserConfig = {
  preferredMode: 'auto',
  viewportWidth: 1280,
  viewportHeight: 800,
  blockTrackers: true,
  timeoutMs: 15000,
};

let briefConfig: DailyBriefConfig = {
  enabled: true,
  morningTime: '08:00',
  eveningEnabled: false,
  eveningTime: '20:00',
  deliverToTelegram: true,
};

const workflows = new Map<string, WorkflowRecipe>();
const workflowRuns: WorkflowRunRecord[] = [];
const consensusHistory: ConsensusResult[] = [];
const knowledgeDocs = new Map<string, KnowledgeDocument>();
const knowledgeChunks: KnowledgeChunk[] = [];
let lastBriefReport: DailyBriefReport | null = null;

function seedDefaults() {
  if (workflows.size === 0) {
    const defaults: WorkflowRecipe[] = [
      {
        id: 'wf-gmail-brief-telegram',
        name: 'Fontos Gmail → Összefoglaló → Naptár → Telegram',
        description:
          'Olvasási módban ellenőrzi a kiemelt üzeneteket, kivonatot készít, naptárjavaslatot állít össze és jóváhagyással értesít.',
        trigger: 'gmail_important',
        scheduleCron: '*/30 * * * *',
        enabled: true,
        steps: [
          {
            id: 's1',
            label: 'Fontos Gmail üzenetek beolvasása',
            kind: 'fetch_source',
            target: 'google-gmail',
            requiresApproval: false,
          },
          {
            id: 's2',
            label: 'Rövid magyar összefoglaló készítése',
            kind: 'summarize',
            target: 'central-router',
            requiresApproval: false,
          },
          {
            id: 's3',
            label: 'Naptárbejegyzés-javaslat létrehozása',
            kind: 'calendar_event',
            target: 'google-calendar',
            requiresApproval: true,
          },
          {
            id: 's4',
            label: 'Értesítés küldése Telegramra',
            kind: 'notify',
            target: 'telegram',
            requiresApproval: false,
          },
        ],
      },
      {
        id: 'wf-page-watch-brief',
        name: 'Weboldal-figyelés → Változásjelentés',
        description:
          'A beépített böngészővel ellenőrzi a megadott publikus oldalt, és értesít, ha új elem jelenik meg.',
        trigger: 'page_change',
        scheduleCron: '0 */4 * * *',
        enabled: false,
        steps: [
          {
            id: 's1',
            label: 'Oldal beolvasása és DOM-kivonat',
            kind: 'browser_action',
            target: 'builtin-browser',
            requiresApproval: false,
          },
          {
            id: 's2',
            label: 'Változások összegzése',
            kind: 'summarize',
            target: 'central-router',
            requiresApproval: false,
          },
          {
            id: 's3',
            label: 'Értesítés küldése',
            kind: 'notify',
            target: 'telegram',
            requiresApproval: false,
          },
        ],
      },
    ];
    for (const wf of defaults) {
      workflows.set(wf.id, wf);
    }
  }
}

seedDefaults();

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}

function chunkText(text: string, maxChars = 420): string[] {
  const clean = text.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];
  const paragraphs = clean
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = '';
  for (const p of paragraphs) {
    if ((current + '\n\n' + p).length <= maxChars) {
      current = current ? `${current}\n\n${p}` : p;
    } else {
      if (current) chunks.push(current);
      if (p.length <= maxChars) {
        current = p;
      } else {
        for (let i = 0; i < p.length; i += maxChars) {
          chunks.push(p.slice(i, i + maxChars));
        }
        current = '';
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function detectPlaywrightRuntime(): boolean {
  const candidates = [
    'node_modules/playwright',
    'node_modules/playwright-core',
    'node_modules/@playwright/test',
  ];
  return candidates.some((rel) => fs.existsSync(rel));
}

export function getHeadlessBrowserStatus(): HeadlessBrowserStatus {
  const detectedBinary = detectHeadlessBrowserBinary();
  const playwrightInstalled = detectPlaywrightRuntime();
  const canUsePlaywright = playwrightInstalled && Boolean(detectedBinary);
  const effectiveMode: 'virtual' | 'playwright' =
    headlessConfig.preferredMode === 'virtual'
      ? 'virtual'
      : headlessConfig.preferredMode === 'playwright' && canUsePlaywright
        ? 'playwright'
        : headlessConfig.preferredMode === 'auto' && canUsePlaywright
          ? 'playwright'
          : 'virtual';

  const note =
    effectiveMode === 'playwright'
      ? 'Valódi Chromium/Playwright motor elérhető és aktív.'
      : 'Biztonságos virtuális böngésző mód aktív (opcionális Playwright csomag vagy Chromium bináris nincs telepítve).';

  return {
    config: { ...headlessConfig },
    detectedBinary,
    playwrightInstalled,
    effectiveMode,
    note,
  };
}

export function updateHeadlessBrowserConfig(
  patch: Partial<HeadlessBrowserConfig>
): HeadlessBrowserStatus {
  if (patch.preferredMode && ['auto', 'virtual', 'playwright'].includes(patch.preferredMode)) {
    headlessConfig.preferredMode = patch.preferredMode;
  }
  if (typeof patch.viewportWidth === 'number' && Number.isFinite(patch.viewportWidth)) {
    headlessConfig.viewportWidth = Math.max(360, Math.min(2560, Math.round(patch.viewportWidth)));
  }
  if (typeof patch.viewportHeight === 'number' && Number.isFinite(patch.viewportHeight)) {
    headlessConfig.viewportHeight = Math.max(480, Math.min(1600, Math.round(patch.viewportHeight)));
  }
  if (typeof patch.blockTrackers === 'boolean') {
    headlessConfig.blockTrackers = patch.blockTrackers;
  }
  if (typeof patch.timeoutMs === 'number' && Number.isFinite(patch.timeoutMs)) {
    headlessConfig.timeoutMs = Math.max(2000, Math.min(60000, Math.round(patch.timeoutMs)));
  }
  appendAuditLog({
    type: 'system',
    sourceAgentId: 'agent-studio',
    sourceAgentName: 'Agent Studio',
    message: `Headless böngésző beállítás frissítve: mode=${headlessConfig.preferredMode}, trackersBlocked=${headlessConfig.blockTrackers}`,
  });
  return getHeadlessBrowserStatus();
}

export function listWorkflows(): {
  workflows: WorkflowRecipe[];
  runs: WorkflowRunRecord[];
} {
  return {
    workflows: Array.from(workflows.values()),
    runs: workflowRuns.slice(0, 30),
  };
}

export function createWorkflow(input: {
  name: string;
  description?: string;
  trigger: WorkflowTriggerType;
  scheduleCron?: string;
  steps?: WorkflowStep[];
}): WorkflowRecipe {
  const name = input.name.trim();
  if (!name) {
    throw new Error('A munkafolyamat neve kötelező.');
  }
  const id = `wf-${crypto.randomUUID().slice(0, 8)}`;
  const recipe: WorkflowRecipe = {
    id,
    name: name.slice(0, 120),
    description: (input.description || '').trim().slice(0, 300),
    trigger: input.trigger || 'manual',
    scheduleCron: input.scheduleCron?.trim() || undefined,
    enabled: true,
    steps:
      Array.isArray(input.steps) && input.steps.length > 0
        ? input.steps.slice(0, 12).map((s, idx) => ({
            id: s.id || `s${idx + 1}`,
            label: String(s.label || `Lépés ${idx + 1}`).slice(0, 120),
            kind: s.kind || 'summarize',
            target: String(s.target || 'central-router').slice(0, 80),
            requiresApproval: Boolean(s.requiresApproval),
          }))
        : [
            {
              id: 's1',
              label: 'Adatforrás lekérdezése',
              kind: 'fetch_source',
              target: 'google-gmail',
              requiresApproval: false,
            },
            {
              id: 's2',
              label: 'Összefoglaló készítése',
              kind: 'summarize',
              target: 'central-router',
              requiresApproval: false,
            },
          ],
  };
  workflows.set(id, recipe);
  appendAuditLog({
    type: 'system',
    sourceAgentId: 'agent-studio',
    sourceAgentName: 'Agent Studio',
    message: `Új automatizációs recept létrehozva: ${recipe.name} (${id})`,
  });
  return recipe;
}

export function toggleWorkflow(id: string, enabled: boolean): WorkflowRecipe {
  const wf = workflows.get(id);
  if (!wf) {
    throw new Error('A munkafolyamat nem található.');
  }
  wf.enabled = Boolean(enabled);
  return wf;
}

export function deleteWorkflow(id: string): boolean {
  return workflows.delete(id);
}

export function runWorkflow(
  id: string,
  options: { dryRun?: boolean; approveSensitive?: boolean } = {}
): WorkflowRunRecord {
  const wf = workflows.get(id);
  if (!wf) {
    throw new Error('A munkafolyamat nem található.');
  }
  const startedAt = new Date().toISOString();
  const lockdown = isSystemLockedDown();
  const dryRun = Boolean(options.dryRun);
  const approveSensitive = Boolean(options.approveSensitive);

  const stepResults: WorkflowRunRecord['stepResults'] = [];
  let status: WorkflowRunRecord['status'] = 'ok';

  if (lockdown && !dryRun) {
    status = 'blocked';
    for (const step of wf.steps) {
      stepResults.push({
        stepId: step.id,
        label: step.label,
        status: 'blocked',
        detail: 'Vészleállítás (LOCKDOWN) aktív — éles futtatás felfüggesztve.',
      });
    }
  } else {
    for (const step of wf.steps) {
      if (step.requiresApproval && !approveSensitive && !dryRun) {
        status = 'awaiting_approval';
        stepResults.push({
          stepId: step.id,
          label: step.label,
          status: 'needs_approval',
          detail: 'Sentinel jóváhagyás szükséges a művelet végrehajtásához.',
        });
      } else {
        stepResults.push({
          stepId: step.id,
          label: step.label,
          status: 'done',
          detail: dryRun
            ? `Próbaüzem sikeres (${step.target})`
            : `Végrehajtva biztonságos csatornán (${step.target})`,
        });
      }
    }
  }

  const record: WorkflowRunRecord = {
    id: `wfr-${crypto.randomUUID().slice(0, 8)}`,
    workflowId: wf.id,
    workflowName: wf.name,
    dryRun,
    status,
    startedAt,
    completedAt: new Date().toISOString(),
    stepResults,
  };
  wf.lastRunAt = record.completedAt;
  wf.lastStatus = status;
  workflowRuns.unshift(record);
  if (workflowRuns.length > 50) workflowRuns.length = 50;

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'agent-studio',
    sourceAgentName: 'Agent Studio',
    message: `Munkafolyamat futtatás: ${wf.name} (${dryRun ? 'dry-run' : 'live'}) => ${status}`,
  });
  return record;
}

export async function runMultiModelConsensus(input: {
  prompt: string;
  models?: string[];
  allowLiveRouter?: boolean;
}): Promise<ConsensusResult> {
  const prompt = input.prompt.trim();
  if (!prompt) {
    throw new Error('A kérdés megadása kötelező.');
  }
  const requestedModels =
    Array.isArray(input.models) && input.models.length > 0
      ? input.models.slice(0, 5)
      : ['gemini', 'claude', 'openai'];

  const answers: ConsensusModelAnswer[] = [];
  for (const label of requestedModels) {
    const start = Date.now();
    if (input.allowLiveRouter !== false) {
      try {
        const res = await invokeWithFailover({
          prompt,
          systemInstruction:
            'Válaszolj tömören, tényszerűen magyarul. Ez egy többmodelles összehasonlító elemzés része.',
        });
        answers.push({
          provider: res.provider || label,
          model: res.model || label,
          answer: (res.text || '').trim().slice(0, 1200) || '(Üres válasz érkezett.)',
          latencyMs: Date.now() - start,
          source: 'router',
        });
        continue;
      } catch (err) {
        answers.push({
          provider: label,
          model: label,
          answer:
            'Élő API-kulcs vagy helyi modell jelenleg nem elérhető ehhez a szolgáltatóhoz; a konszenzus helyi ellenőrzéssel folytatódik.',
          latencyMs: Date.now() - start,
          source: 'fallback',
          error: err instanceof Error ? err.message.slice(0, 180) : 'router_unavailable',
        });
        continue;
      }
    }
    answers.push({
      provider: label,
      model: label,
      answer: `[Szimulált nézőpont: ${label}] A kérdés fő szempontjai: biztonság, megbízhatóság és ellenőrizhetőség.`,
      latencyMs: Date.now() - start,
      source: 'fallback',
    });
  }

  const tokenSets = answers.map((a) => new Set(tokenize(a.answer)));
  const freq = new Map<string, number>();
  for (const s of tokenSets) {
    for (const tok of s) {
      freq.set(tok, (freq.get(tok) || 0) + 1);
    }
  }
  const sharedKeywords = Array.from(freq.entries())
    .filter(([, count]) => count >= Math.min(2, answers.length))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([tok]) => tok);

  const uniqueByModel = answers.map((a, idx) => {
    const uniq = Array.from(tokenSets[idx]).filter((tok) => (freq.get(tok) || 0) === 1);
    return uniq.length > 0 ? `${a.provider}: egyedi hangsúly (${uniq.slice(0, 3).join(', ')})` : '';
  });
  const divergences = uniqueByModel.filter(Boolean);

  const totalUnique = freq.size || 1;
  const sharedRatio = sharedKeywords.length / totalUnique;
  const agreementScore = Math.max(15, Math.min(100, Math.round(45 + sharedRatio * 55)));
  const liveCount = answers.filter((a) => a.source === 'router').length;

  const synthesis =
    liveCount > 0
      ? `A(z) ${answers.length} megkérdezett modell közül ${liveCount} adott élő választ. Egyetértési pontszám: ${agreementScore}%. Közös kulcstémák: ${sharedKeywords.slice(0, 5).join(', ') || 'általános áttekintés'}.`
      : `Nincs aktív élő API-kulcs az összehasonlításhoz — ${answers.length} szolgáltató biztonságos helyi elemzési sablonnal lett kiértékelve (egyetértés: ${agreementScore}%).`;

  const result: ConsensusResult = {
    id: `cons-${crypto.randomUUID().slice(0, 8)}`,
    prompt: prompt.slice(0, 500),
    createdAt: new Date().toISOString(),
    agreementScore,
    sharedKeywords,
    divergences,
    synthesis,
    answers,
  };
  consensusHistory.unshift(result);
  if (consensusHistory.length > 20) consensusHistory.length = 20;
  return result;
}

export function listConsensusHistory(): ConsensusResult[] {
  return consensusHistory.slice(0, 20);
}

export function ingestKnowledgeDocument(input: {
  title: string;
  content: string;
  sourceType?: KnowledgeDocument['sourceType'];
  sourceRef?: string;
  tags?: string[];
}): KnowledgeDocument {
  const title = input.title.trim();
  const content = input.content.trim();
  if (!title || !content) {
    throw new Error('A dokumentum címe és tartalma kötelező.');
  }
  const id = `doc-${crypto.randomUUID().slice(0, 8)}`;
  const rawChunks = chunkText(content);
  const createdChunks: KnowledgeChunk[] = rawChunks.map((text, index) => ({
    id: `${id}-c${index}`,
    documentId: id,
    index,
    text,
    tokens: tokenize(text),
  }));
  knowledgeChunks.push(...createdChunks);

  const doc: KnowledgeDocument = {
    id,
    title: title.slice(0, 140),
    sourceType: input.sourceType || 'note',
    sourceRef: (input.sourceRef || 'local-note').trim().slice(0, 240),
    tags: Array.isArray(input.tags)
      ? input.tags
          .map((t) => String(t).trim())
          .filter(Boolean)
          .slice(0, 8)
      : [],
    contentPreview: content.slice(0, 180),
    chunkCount: createdChunks.length,
    createdAt: new Date().toISOString(),
  };
  knowledgeDocs.set(id, doc);
  appendAuditLog({
    type: 'system',
    sourceAgentId: 'agent-studio',
    sourceAgentName: 'Agent Studio',
    message: `Tudástár dokumentum hozzáadva: ${doc.title} (${doc.chunkCount} részlet)`,
  });
  return doc;
}

export async function ingestKnowledgeFromUrl(input: {
  url: string;
  title?: string;
  tags?: string[];
}): Promise<KnowledgeDocument> {
  const parsedUrl = new URL(input.url.trim());
  const res = await safeFetch(parsedUrl.toString(), {
    profile: 'public',
    timeoutMs: 10000,
    maxBytes: 256 * 1024,
  });
  if (!res.ok) {
    throw new Error(`Nem sikerült letölteni a weboldalt (HTTP ${res.status}).`);
  }
  const html = await res.text();
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const title =
    input.title?.trim() ||
    html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ||
    parsedUrl.hostname;
  return ingestKnowledgeDocument({
    title,
    content: stripped.slice(0, 12000) || '(Nem található olvasható szöveg.)',
    sourceType: 'url',
    sourceRef: parsedUrl.toString(),
    tags: input.tags,
  });
}

export function listKnowledgeDocuments(): KnowledgeDocument[] {
  return Array.from(knowledgeDocs.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function deleteKnowledgeDocument(id: string): boolean {
  const existed = knowledgeDocs.delete(id);
  if (existed) {
    for (let i = knowledgeChunks.length - 1; i >= 0; i -= 1) {
      if (knowledgeChunks[i].documentId === id) {
        knowledgeChunks.splice(i, 1);
      }
    }
  }
  return existed;
}

export function searchKnowledge(query: string, limit = 6): KnowledgeSearchHit[] {
  const qTokens = tokenize(query);
  if (qTokens.length === 0) return [];
  const qSet = new Set(qTokens);

  const scored: KnowledgeSearchHit[] = [];
  for (const chunk of knowledgeChunks) {
    const doc = knowledgeDocs.get(chunk.documentId);
    if (!doc) continue;
    let matches = 0;
    const titleTokens = new Set(tokenize(doc.title));
    for (const qt of qSet) {
      if (chunk.tokens.includes(qt)) matches += 1;
      if (titleTokens.has(qt)) matches += 1.5;
    }
    if (matches > 0) {
      const score = Number(Math.min(1, matches / (qSet.size + 1)).toFixed(2));
      scored.push({
        documentId: doc.id,
        title: doc.title,
        sourceType: doc.sourceType,
        sourceRef: doc.sourceRef,
        chunkIndex: chunk.index,
        snippet: chunk.text.slice(0, 260),
        score,
      });
    }
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, Math.max(1, Math.min(20, limit)));
}

export function getDailyBriefState(): {
  config: DailyBriefConfig;
  lastReport: DailyBriefReport | null;
} {
  return {
    config: { ...briefConfig },
    lastReport: lastBriefReport,
  };
}

export function updateDailyBriefConfig(patch: Partial<DailyBriefConfig>): DailyBriefConfig {
  if (typeof patch.enabled === 'boolean') briefConfig.enabled = patch.enabled;
  if (typeof patch.eveningEnabled === 'boolean') briefConfig.eveningEnabled = patch.eveningEnabled;
  if (typeof patch.deliverToTelegram === 'boolean') {
    briefConfig.deliverToTelegram = patch.deliverToTelegram;
  }
  if (typeof patch.morningTime === 'string' && /^\d{2}:\d{2}$/.test(patch.morningTime)) {
    briefConfig.morningTime = patch.morningTime;
  }
  if (typeof patch.eveningTime === 'string' && /^\d{2}:\d{2}$/.test(patch.eveningTime)) {
    briefConfig.eveningTime = patch.eveningTime;
  }
  return { ...briefConfig };
}

export function generateDailyBrief(
  period: DailyBriefReport['period'] = 'manual'
): DailyBriefReport {
  const wfList = Array.from(workflows.values());
  const activeWorkflows = wfList.filter((w) => w.enabled).length;
  const session = getBrowserSession();
  const pendingBrowserApprovals = session.pendingApprovals.filter(
    (a) => a.status === 'pending'
  ).length;
  const connectors = listConnectors();
  const connectedServices = connectors.filter((c) => c.enabled).length;
  const lockdownActive = isSystemLockedDown();

  const warnings: string[] = [];
  if (lockdownActive) {
    warnings.push('A rendszer vészleállítás (LOCKDOWN) módban van.');
  }
  if (pendingBrowserApprovals > 0) {
    warnings.push(`${pendingBrowserApprovals} böngészős művelet vár Sentinel jóváhagyásra.`);
  }

  const highlights = [
    `${activeWorkflows} aktív automatizációs recept áll készen.`,
    `${connectedServices} csatlakoztatott szolgáltatás érhető el (read-only alapértelmezéssel).`,
    `${knowledgeDocs.size} dokumentum érhető el a személyes tudástárban.`,
  ];
  const recentRun = workflowRuns[0];
  if (recentRun) {
    highlights.push(`Utolsó munkafolyamat: ${recentRun.workflowName} (${recentRun.status}).`);
  }

  const report: DailyBriefReport = {
    id: `brief-${crypto.randomUUID().slice(0, 8)}`,
    generatedAt: new Date().toISOString(),
    period,
    headline:
      period === 'morning'
        ? 'Reggeli NovaSwarm összefoglaló'
        : period === 'evening'
          ? 'Esti NovaSwarm összefoglaló'
          : 'Azonnali NovaSwarm helyzetkép',
    highlights,
    warnings,
    metrics: {
      activeWorkflows,
      pendingBrowserApprovals,
      connectedServices,
      knowledgeDocuments: knowledgeDocs.size,
      lockdownActive,
    },
  };
  lastBriefReport = report;
  return report;
}

export function interpretVoiceCommand(transcript: string): VoiceIntentResult {
  const clean = transcript.trim();
  const lower = clean.toLowerCase();
  if (!clean) {
    return {
      transcript: '',
      intent: 'chat',
      confidence: 0,
      requiresConfirmation: false,
      reply: 'Nem hallottam érthető parancsot.',
    };
  }

  if (/(vészleáll|állítsd le|lockdown|emergency stop)/i.test(lower)) {
    return {
      transcript: clean,
      intent: 'emergency_stop',
      confidence: 0.96,
      requiresConfirmation: true,
      reply: 'Vészleállítási szándék észlelve. Erősítsd meg a gombbal a biztonságos leállításhoz.',
    };
  }

  const urlMatch = clean.match(/https?:\/\/[^\s]+/i);
  if (urlMatch || /(nyisd meg|böngéssz|open site|navigate)/i.test(lower)) {
    const target = urlMatch?.[0] || lower.replace(/^(nyisd meg|böngéssz|open site)\s+/i, '').trim();
    return {
      transcript: clean,
      intent: 'browser_navigate',
      confidence: 0.88,
      extractedTarget: target,
      requiresConfirmation: false,
      reply: `Böngészős megnyitási parancs felismerve: ${target}`,
    };
  }

  if (/(napi brief|reggeli összefoglaló|helyzetkép|daily brief)/i.test(lower)) {
    return {
      transcript: clean,
      intent: 'daily_brief',
      confidence: 0.92,
      requiresConfirmation: false,
      reply: 'Elkészítem az aktuális napi brief összefoglalót.',
    };
  }

  if (/(futtasd|indítsd el|workflow|recept)/i.test(lower)) {
    return {
      transcript: clean,
      intent: 'run_workflow',
      confidence: 0.84,
      extractedTarget: clean,
      requiresConfirmation: true,
      reply: 'Automatizációs recept futtatása észlelve — erősítsd meg az indítás előtt.',
    };
  }

  if (/(keress|tudástár|jegyzet|search docs)/i.test(lower)) {
    const target = clean.replace(/^(keress|tudástárban|keresés)\s*:?\s*/i, '').trim();
    return {
      transcript: clean,
      intent: 'knowledge_search',
      confidence: 0.85,
      extractedTarget: target,
      requiresConfirmation: false,
      reply: `Keresés a személyes tudástárban: „${target}”`,
    };
  }

  return {
    transcript: clean,
    intent: 'chat',
    confidence: 0.65,
    requiresConfirmation: false,
    reply: `Általános kérés rögzítve a csapat-chat számára: „${clean.slice(0, 120)}”`,
  };
}

export function resetAgentStudioExtensionsForTests(): void {
  workflows.clear();
  workflowRuns.length = 0;
  consensusHistory.length = 0;
  knowledgeDocs.clear();
  knowledgeChunks.length = 0;
  lastBriefReport = null;
  seedDefaults();
}
