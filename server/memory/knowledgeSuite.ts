import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  DailyWeeklyNoteSummary,
  DocumentQaAnswer,
  DocumentQaCitation,
  GlossaryTermItem,
  MemoryBundleExport,
  MemoryConflictCandidate,
  MemoryEntry,
  MemoryExpirationReport,
  RichKnowledgeGraph,
  RichKnowledgeGraphEdge,
  RichKnowledgeGraphNode,
  SavedWebPageRecord,
  VerifiedFactItem,
} from '../../shared/types';
import {
  addPersistentMemoryAsync,
  cosineSimilarity,
  searchMemoriesAsync,
  stripAccents,
} from '../memory/vectorStore';
import { invokeWithFailover } from '../providers/router';
import { chunkText, ingestDocumentToRag } from '../rag/documents';
import { createDefaultGlossaryTerms } from '../power/ecosystemBlueprintsEngine';
import { evaluateOutboundAgentUrl } from '../security/defensiveSuite';
import { validateSafeOutboundUrlAsync } from '../security/egressAndCrypto';
import { appendAuditLog, getState, updateState } from '../state/store';
import { cleanHtmlToMarkdown } from '../web/searchAndBrowser';

function getIsolatedVaultDir(): string | undefined {
  const dataDir = process.env.NOVASWARM_DATA_DIR?.trim();
  return dataDir ? path.join(dataDir, 'memory-vault') : undefined;
}

const MEM_BUNDLE_MAGIC = 'NOVASWARM-MEM-BUNDLE-V1';

interface EncryptedMemoryBundleEnvelope {
  magic: string;
  kdf: 'scrypt';
  cipher: 'aes-256-gcm';
  saltHex: string;
  ivHex: string;
  authTagHex: string;
  ciphertextBase64: string;
  plaintextSha256: string;
  exportedAt: string;
}

// ============================================================================
// F011: Document Loader (PDF, DOCX, MD, TXT) & Vector Search Wrapper
// ============================================================================

export async function loadAndIndexDocument(params: {
  filename: string;
  mimeType?: string;
  dataBase64: string;
  tags?: string[];
}) {
  const res = await ingestDocumentToRag(params);
  return res;
}

// ============================================================================
// F012: Web Page Saver (Readable, Searchable, SSRF + Allowlist Guarded)
// ============================================================================

export async function saveWebPageAsReadableText(opts: {
  url: string;
  fetchImpl?: typeof fetch;
}): Promise<SavedWebPageRecord> {
  const url = opts.url.trim();
  const ssrf = await validateSafeOutboundUrlAsync(url);
  if (!ssrf.ok) {
    throw new Error(ssrf.reason || 'Érvénytelen vagy tiltott webcím.');
  }
  const allow = evaluateOutboundAgentUrl(url);
  if (!allow.allowed) {
    throw new Error(allow.reason || 'A webcím nincs a kimenő engedélyezőlistán.');
  }

  const impl = opts.fetchImpl ?? fetch;
  const response = await impl(url, {
    headers: {
      'User-Agent': 'NovaSwarm-KnowledgeSaver/1.0',
      Accept: 'text/html, text/plain;q=0.9',
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Weboldal letöltése sikertelen (HTTP ${response.status}).`);
  }

  const rawHtml = await response.text();
  const cleaned = cleanHtmlToMarkdown(rawHtml, url);
  const title = cleaned.title || new URL(url).hostname;
  const markdownContent =
    cleaned.text ||
    rawHtml
      .replace(/<[^>]+>/g, ' ')
      .slice(0, 6000)
      .trim();
  const chunks = chunkText(markdownContent, 750, 80);

  for (let i = 0; i < chunks.length; i++) {
    await addPersistentMemoryAsync({
      entity: `Weboldal: ${title.slice(0, 60)}`,
      content: `[Külső mentett weboldal (nem megbízható forrás): ${url} #${i + 1}/${chunks.length}]\n${chunks[i]}`,
      tags: ['web_saved', 'untrusted_external', new URL(url).hostname],
      links: [title, url],
      importanceScore: 0.72,
      tier: 'warm',
      vaultBaseDir: getIsolatedVaultDir(),
    });
  }

  const record: SavedWebPageRecord = {
    id: `webpage-${crypto.randomUUID().slice(0, 8)}`,
    url,
    title,
    excerpt: markdownContent.slice(0, 280),
    markdownContent: markdownContent.slice(0, 12_000),
    chunksIndexed: chunks.length,
    untrustedExternal: true,
    savedAt: new Date().toISOString(),
  };

  updateState((s) => {
    const existing = (s.savedWebPages || []).filter((p) => p.url !== url);
    s.savedWebPages = [record, ...existing].slice(0, 100);
  });

  appendAuditLog({
    type: 'memory',
    sourceAgentId: 'knowledge-web-saver',
    sourceAgentName: 'Weboldal Mentő',
    message: `Weboldal elmentve és indexelve: ${title} (${url}, ${chunks.length} blokk).`,
    verifiedExecution: true,
  });

  return record;
}

export function deleteSavedWebPage(id: string): boolean {
  let deleted = false;
  updateState((s) => {
    const before = (s.savedWebPages || []).length;
    s.savedWebPages = (s.savedWebPages || []).filter((p) => p.id !== id);
    deleted = s.savedWebPages.length < before;
  });
  return deleted;
}

// ============================================================================
// F013: Personal Fact Vault ("Tények rólam") — Full CRUD with Source
// ============================================================================

export function listPersonalFacts(query = ''): VerifiedFactItem[] {
  const q = stripAccents(query.trim().toLowerCase());
  const list = getState().factVault || [];
  if (!q) return list;
  return list.filter((f) => {
    const hay = stripAccents(
      `${f.category} ${f.factKey} ${f.factValue} ${f.source || ''}`.toLowerCase()
    );
    return hay.includes(q);
  });
}

export function upsertPersonalFact(input: {
  id?: string;
  category?: string;
  factKey: string;
  factValue: string;
  source?: string;
  confidence?: number;
  expiresAt?: string | null;
}): VerifiedFactItem {
  const factKey = input.factKey.trim();
  const factValue = input.factValue.trim();
  if (!factKey || !factValue) {
    throw new Error('A személyes tény kulcsa és értéke is kötelező.');
  }

  const now = new Date().toISOString();
  let saved!: VerifiedFactItem;

  updateState((s) => {
    const list = [...(s.factVault || [])];
    const idx = input.id
      ? list.findIndex((f) => f.id === input.id)
      : list.findIndex((f) => f.factKey.toLowerCase() === factKey.toLowerCase());

    if (idx >= 0) {
      saved = {
        ...list[idx],
        category: input.category?.trim() || list[idx].category,
        factKey,
        factValue,
        source: input.source !== undefined ? input.source.trim() || undefined : list[idx].source,
        confidence: input.confidence ?? list[idx].confidence ?? 1.0,
        expiresAt: input.expiresAt !== undefined ? input.expiresAt : (list[idx].expiresAt ?? null),
        verifiedAt: now,
        staleFlag: false,
        updatedAt: now,
      };
      list[idx] = saved;
    } else {
      saved = {
        id: `fact-${crypto.randomUUID().slice(0, 8)}`,
        category: input.category?.trim() || 'Személyes',
        factKey,
        factValue,
        confidence: input.confidence ?? 1.0,
        source: input.source?.trim() || 'Operátor kézi bevitel',
        expiresAt: input.expiresAt ?? null,
        verifiedAt: now,
        staleFlag: false,
        updatedAt: now,
      };
      list.unshift(saved);
    }
    s.factVault = list.slice(0, 300);
  });

  return saved;
}

export function deletePersonalFact(id: string): boolean {
  let deleted = false;
  updateState((s) => {
    const before = (s.factVault || []).length;
    s.factVault = (s.factVault || []).filter((f) => f.id !== id);
    deleted = s.factVault.length < before;
  });
  return deleted;
}

// ============================================================================
// F014: Memory Expiration & Verification Prompting
// ============================================================================

export function evaluateExpiringMemories(opts?: {
  staleAfterDays?: number;
}): MemoryExpirationReport {
  const s = getState();
  const staleAfterDays = Math.max(1, opts?.staleAfterDays ?? s.settings.memoryStaleAfterDays ?? 60);
  const nowMs = Date.now();
  const staleCutoffMs = nowMs - staleAfterDays * 86_400_000;

  const expiredFacts: VerifiedFactItem[] = [];
  updateState((draft) => {
    for (const fact of draft.factVault || []) {
      const expMs = fact.expiresAt ? Date.parse(fact.expiresAt) : NaN;
      const refMs = Date.parse(fact.verifiedAt || fact.updatedAt);
      const isExpired = Number.isFinite(expMs) && expMs <= nowMs;
      const isStale = Number.isFinite(refMs) && refMs <= staleCutoffMs;
      if (isExpired || isStale) {
        fact.staleFlag = true;
        expiredFacts.push({ ...fact });
      }
    }
  });

  const staleMemories = getState().memories.filter((m) => {
    if (m.supersededBy) return false;
    const refMs = Date.parse(m.lastAccessedAt || m.createdAt);
    return Number.isFinite(refMs) && refMs <= staleCutoffMs;
  });

  return {
    evaluatedAt: new Date(nowMs).toISOString(),
    staleAfterDays,
    expiredFacts,
    staleMemories: staleMemories.slice(0, 50),
    unverifiedCount: expiredFacts.length + staleMemories.length,
  };
}

export function verifyOrRefreshMemoryItem(params: {
  kind: 'fact' | 'memory';
  id: string;
  extendDays?: number;
}): { ok: boolean; message: string } {
  const now = new Date();
  const extendMs = Math.max(1, params.extendDays ?? 90) * 86_400_000;
  const nextExpiry = new Date(now.getTime() + extendMs).toISOString();

  if (params.kind === 'fact') {
    let found = false;
    updateState((s) => {
      const f = (s.factVault || []).find((item) => item.id === params.id);
      if (f) {
        f.verifiedAt = now.toISOString();
        f.updatedAt = now.toISOString();
        f.staleFlag = false;
        if (f.expiresAt || params.extendDays) {
          f.expiresAt = nextExpiry;
        }
        found = true;
      }
    });
    return {
      ok: found,
      message: found ? 'Személyes tény frissítve és ellenőrizve.' : 'Tény nem található.',
    };
  }

  let foundMem = false;
  updateState((s) => {
    const m = s.memories.find((item) => item.id === params.id);
    if (m) {
      m.lastAccessedAt = now.toISOString();
      m.salience = Math.min(1, (m.salience ?? m.importanceScore ?? 0.7) + 0.15);
      foundMem = true;
    }
  });
  return {
    ok: foundMem,
    message: foundMem ? 'Memória érvényessége megújítva.' : 'Memória nem található.',
  };
}

// ============================================================================
// F015: Q&A Over Own Documents with Source Citations (Router-only LLM or Offline)
// ============================================================================

export async function answerQuestionOverDocuments(opts: {
  question: string;
  useLlm?: boolean;
}): Promise<DocumentQaAnswer> {
  const question = opts.question.trim();
  if (!question) throw new Error('A kérdés megadása kötelező.');

  const qNorm = stripAccents(question.toLowerCase());
  const qTokens = qNorm.split(/\s+/).filter((t) => t.length >= 2);
  const s = getState();
  const candidates: Array<DocumentQaCitation & { sortScore: number }> = [];

  // 1. Vector/memory & RAG chunks
  const memHits = await searchMemoriesAsync(question, 6);
  for (const hit of memHits) {
    const isWeb = hit.tags.includes('web_saved');
    const isDoc = hit.tags.includes('rag') || hit.entity.startsWith('Dokumentum:');
    candidates.push({
      index: 0,
      sourceType: isWeb ? 'web_page' : isDoc ? 'rag_doc' : 'memory',
      title: hit.entity,
      snippet: hit.content.slice(0, 320),
      score: Number(hit.score.toFixed(3)),
      sortScore: hit.score,
    });
  }

  // 2. Fact vault hits
  for (const f of s.factVault || []) {
    const hay = stripAccents(`${f.category} ${f.factKey} ${f.factValue}`.toLowerCase());
    const overlap = qTokens.filter((tok) => hay.includes(tok)).length;
    if (overlap > 0) {
      const score = Number((0.45 + overlap * 0.15).toFixed(3));
      candidates.push({
        index: 0,
        sourceType: 'fact',
        title: `Személyes tény: ${f.factKey} (${f.source || 'Saját'})`,
        snippet: `${f.factKey} = ${f.factValue}`,
        score,
        sortScore: score,
      });
    }
  }

  // 3. Saved web pages direct text hits
  for (const wp of s.savedWebPages || []) {
    const hay = stripAccents(`${wp.title} ${wp.markdownContent}`.toLowerCase());
    const overlap = qTokens.filter((tok) => hay.includes(tok)).length;
    if (overlap > 0 && !candidates.some((c) => c.title.includes(wp.title))) {
      const score = Number((0.4 + overlap * 0.12).toFixed(3));
      candidates.push({
        index: 0,
        sourceType: 'web_page',
        title: `${wp.title} (${wp.url})`,
        snippet: wp.markdownContent.slice(0, 300),
        score,
        sortScore: score,
      });
    }
  }

  candidates.sort((a, b) => b.sortScore - a.sortScore);
  const citations: DocumentQaCitation[] = candidates.slice(0, 6).map((c, idx) => ({
    index: idx + 1,
    sourceType: c.sourceType,
    title: c.title,
    snippet: c.snippet,
    score: c.score,
  }));

  let usedLlm = false;
  let answer = '';

  if (citations.length === 0) {
    answer = 'Nem található releváns helyi dokumentum, weboldal vagy tény ehhez a kérdéshez.';
  } else if (opts.useLlm) {
    const hasConfiguredProvider =
      !s.settings.ollamaOnlyMode &&
      Object.values(s.settings.providerKeys || {}).some((list) => list.some((k) => k.enabled));
    if (hasConfiguredProvider || Boolean(s.settings.ollamaUrl?.trim())) {
      try {
        const contextBlock = citations
          .map((c) => `[${c.index}] (${c.title}): ${c.snippet}`)
          .join('\n\n');
        const res = await invokeWithFailover({
          taskType: 'summarization',
          systemInstruction:
            'Válaszolj magyarul kizárólag a megadott helyi források alapján, és minden állítást jelölj szögletes zárójeles hivatkozással ([1], [2]).',
          prompt: `Kérdés: ${question}\n\nForrások:\n${contextBlock}`,
        });
        if (res.text.trim() && !res.errorSummary) {
          answer = res.text.trim();
          usedLlm = true;
        }
      } catch {
        usedLlm = false;
      }
    }
  }

  if (!answer && citations.length > 0) {
    const bullets = citations
      .slice(0, 4)
      .map((c) => `- [${c.index}] **${c.title}**: ${c.snippet.replace(/\s+/g, ' ').slice(0, 180)}`)
      .join('\n');
    answer = `A helyi dokumentumokban és tényekben talált válaszrészletek:\n${bullets}`;
  }

  return {
    question,
    answer,
    usedLlm,
    citations,
    generatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// F016: Automatic Daily / Weekly Note Summaries
// ============================================================================

export async function generatePeriodicNoteSummary(opts?: {
  period?: 'daily' | 'weekly';
  useLlm?: boolean;
}): Promise<DailyWeeklyNoteSummary> {
  const period = opts?.period === 'weekly' ? 'weekly' : 'daily';
  const daysBack = period === 'weekly' ? 7 : 1;
  const cutoffMs = Date.now() - daysBack * 86_400_000;
  const s = getState();

  const recentMemories = s.memories.filter((m) => Date.parse(m.createdAt) >= cutoffMs);
  const recentPages = (s.savedWebPages || []).filter((p) => Date.parse(p.savedAt) >= cutoffMs);
  const recentFacts = (s.factVault || []).filter((f) => Date.parse(f.updatedAt) >= cutoffMs);
  const doneCards = s.kanban.filter(
    (k) => k.status === 'done' && Date.parse(k.updatedAt) >= cutoffMs
  );

  const dateLabel = new Date().toISOString().slice(0, 10);
  const headline =
    period === 'weekly'
      ? `Heti tudás-összefoglaló (${dateLabel})`
      : `Napi tudás-összefoglaló (${dateLabel})`;

  let usedLlm = false;
  let summaryMarkdown = '';

  const fallbackMd = [
    `# ${headline}`,
    '',
    `- Új memóriák: **${recentMemories.length}** db`,
    `- Személyes tények frissítve: **${recentFacts.length}** db`,
    `- Elmentett weboldalak: **${recentPages.length}** db`,
    `- Elkészült Kanban feladatok: **${doneCards.length}** db`,
    '',
    ...(recentMemories.length > 0
      ? [
          '## Kiemelt memória-bejegyzések',
          ...recentMemories.slice(0, 8).map((m) => `- **${m.entity}**: ${m.content.slice(0, 140)}`),
          '',
        ]
      : []),
    ...(recentPages.length > 0
      ? [
          '## Elmentett olvasmányok',
          ...recentPages.slice(0, 5).map((p) => `- [${p.title}](${p.url})`),
          '',
        ]
      : []),
  ].join('\n');

  if (opts?.useLlm && (recentMemories.length > 0 || recentFacts.length > 0)) {
    try {
      const digestInput = recentMemories
        .slice(0, 10)
        .map((m) => `- ${m.entity}: ${m.content.slice(0, 180)}`)
        .join('\n');
      const res = await invokeWithFailover({
        taskType: 'summarization',
        systemInstruction:
          'Készíts tömör, strukturált magyar Markdown napi/heti jegyzet-összefoglalót.',
        prompt: `${headline}\n\nBejegyzések:\n${digestInput}`,
      });
      if (res.text.trim() && !res.errorSummary) {
        summaryMarkdown = res.text.trim();
        usedLlm = true;
      }
    } catch {
      usedLlm = false;
    }
  }

  if (!summaryMarkdown) {
    summaryMarkdown = fallbackMd;
  }

  // Persist markdown summary under memory-vault/summaries
  const dataDir = process.env.NOVASWARM_DATA_DIR?.trim();
  const vaultRoot = dataDir
    ? path.join(dataDir, 'memory-vault')
    : path.join(process.cwd(), 'memory-vault');
  const summariesDir = path.join(vaultRoot, 'summaries');
  let obsidianPath: string | undefined;
  try {
    fs.mkdirSync(summariesDir, { recursive: true });
    const filePath = path.join(summariesDir, `${period}-${dateLabel}.md`);
    fs.writeFileSync(filePath, summaryMarkdown, 'utf8');
    obsidianPath = path.relative(process.cwd(), filePath);
  } catch {
    obsidianPath = undefined;
  }

  const record: DailyWeeklyNoteSummary = {
    id: `sum-${crypto.randomUUID().slice(0, 8)}`,
    period,
    dateLabel,
    headline,
    summaryMarkdown,
    memoryCount: recentMemories.length,
    factsCount: recentFacts.length,
    pagesCount: recentPages.length,
    usedLlm,
    obsidianPath,
    createdAt: new Date().toISOString(),
  };

  updateState((draft) => {
    draft.dailyWeeklyNoteSummaries = [record, ...(draft.dailyWeeklyNoteSummaries || [])].slice(
      0,
      60
    );
  });

  return record;
}

// ============================================================================
// F017: Personal Glossary (Terms & Abbreviations) Full CRUD
// ============================================================================

export function listGlossaryTerms(query = ''): GlossaryTermItem[] {
  const s = getState();
  const list =
    s.glossaryTerms && s.glossaryTerms.length > 0 ? s.glossaryTerms : createDefaultGlossaryTerms();
  const q = stripAccents(query.trim().toLowerCase());
  if (!q) return list;
  return list.filter((g) =>
    stripAccents(`${g.term} ${g.domain} ${g.definition} ${g.example || ''}`.toLowerCase()).includes(
      q
    )
  );
}

export function upsertGlossaryTerm(input: {
  id?: string;
  term: string;
  domain?: string;
  definition: string;
  example?: string;
}): GlossaryTermItem {
  const term = input.term.trim();
  const definition = input.definition.trim();
  if (!term || !definition) {
    throw new Error('A szakkifejezés/rövidítés és a definíció is kötelező.');
  }

  let saved!: GlossaryTermItem;
  updateState((s) => {
    const base =
      s.glossaryTerms && s.glossaryTerms.length > 0
        ? [...s.glossaryTerms]
        : createDefaultGlossaryTerms();
    const idx = input.id
      ? base.findIndex((g) => g.id === input.id)
      : base.findIndex((g) => g.term.toLowerCase() === term.toLowerCase());

    if (idx >= 0) {
      saved = {
        ...base[idx],
        term,
        domain: input.domain?.trim() || base[idx].domain,
        definition,
        example:
          input.example !== undefined ? input.example.trim() || undefined : base[idx].example,
      };
      base[idx] = saved;
    } else {
      saved = {
        id: `gl-${crypto.randomUUID().slice(0, 8)}`,
        term,
        domain: input.domain?.trim() || 'Általános',
        definition,
        example: input.example?.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      base.unshift(saved);
    }
    s.glossaryTerms = base.slice(0, 300);
  });
  return saved;
}

export function deleteGlossaryTerm(id: string): boolean {
  let deleted = false;
  updateState((s) => {
    const before = (s.glossaryTerms || []).length;
    s.glossaryTerms = (s.glossaryTerms || []).filter((g) => g.id !== id);
    deleted = s.glossaryTerms.length < before;
  });
  return deleted;
}

// ============================================================================
// F018: Rich Knowledge Graph (People, Devices, Projects, Memories & Glossary)
// ============================================================================

export function buildRichKnowledgeGraph(): RichKnowledgeGraph {
  const s = getState();
  const nodes = new Map<string, RichKnowledgeGraphNode>();
  const edges: RichKnowledgeGraphEdge[] = [];
  const edgeKeys = new Set<string>();

  const addNode = (node: RichKnowledgeGraphNode) => {
    const existing = nodes.get(node.id);
    if (existing) {
      existing.weight += 1;
    } else {
      nodes.set(node.id, { ...node });
    }
  };

  const addEdge = (source: string, target: string, relation: string) => {
    if (source === target) return;
    const key = `${source}->${target}:${relation}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ source, target, relation });
  };

  // People (CRM Contacts)
  for (const c of s.crmContacts || []) {
    addNode({
      id: `person:${c.id}`,
      label: c.name,
      kind: 'person',
      weight: 2,
      detail: c.relation || c.email,
    });
  }

  // Devices (LAN Inventory + SmartHome)
  for (const d of s.lanDeviceInventory || []) {
    const id = `device:${d.id}`;
    addNode({
      id,
      label: d.hostname || d.vendor || d.ip,
      kind: 'device',
      weight: 2,
      detail: `${d.ip} · ${d.adapterType}`,
    });
    if (d.room) {
      const roomId = `tag:room:${d.room.toLowerCase()}`;
      addNode({ id: roomId, label: d.room, kind: 'tag', weight: 1 });
      addEdge(id, roomId, 'helyiség');
    }
  }
  for (const sh of s.smartHomeDevices || []) {
    addNode({
      id: `device:sh:${sh.id}`,
      label: sh.name,
      kind: 'device',
      weight: 1,
      detail: sh.entityOrTopic,
    });
  }

  // Projects (Kanban projects & Goal trees)
  for (const card of s.kanban || []) {
    if (card.project) {
      const projId = `project:${card.project.toLowerCase()}`;
      addNode({ id: projId, label: card.project, kind: 'project', weight: 2, detail: 'Projekt' });
    }
  }
  for (const g of s.goalTrees || []) {
    addNode({
      id: `project:goal:${g.id}`,
      label: g.title,
      kind: 'project',
      weight: 2,
      detail: g.horizon,
    });
  }

  // Memories & relations
  for (const m of (s.memories || []).filter((x) => !x.supersededBy).slice(0, 60)) {
    const memNodeId = `memory:${m.entity.toLowerCase()}`;
    addNode({
      id: memNodeId,
      label: m.entity,
      kind: 'memory',
      weight: 2,
      detail: m.content.slice(0, 100),
    });

    for (const tag of m.tags.slice(0, 3)) {
      const tId = `tag:${tag.toLowerCase()}`;
      addNode({ id: tId, label: `#${tag}`, kind: 'tag', weight: 1 });
      addEdge(memNodeId, tId, 'címkézve');
    }
    for (const link of m.links.slice(0, 4)) {
      const lId = `memory:${link.toLowerCase()}`;
      addNode({ id: lId, label: link, kind: 'memory', weight: 1 });
      addEdge(memNodeId, lId, 'kapcsolódik');
    }

    // Link memories mentioning people or devices or projects
    const contentLower = m.content.toLowerCase();
    for (const node of nodes.values()) {
      if (node.kind === 'person' || node.kind === 'device' || node.kind === 'project') {
        if (node.label.length >= 3 && contentLower.includes(node.label.toLowerCase())) {
          addEdge(memNodeId, node.id, 'említve');
        }
      }
    }
  }

  // Glossary
  for (const gl of (s.glossaryTerms || []).slice(0, 20)) {
    const gId = `glossary:${gl.id}`;
    addNode({
      id: gId,
      label: gl.term,
      kind: 'glossary',
      weight: 1,
      detail: gl.definition.slice(0, 80),
    });
    const domId = `tag:domain:${gl.domain.toLowerCase()}`;
    addNode({ id: domId, label: gl.domain, kind: 'tag', weight: 1 });
    addEdge(gId, domId, 'szakterület');
  }

  const nodeArr = Array.from(nodes.values());
  const counts: Record<string, number> = {
    person: nodeArr.filter((n) => n.kind === 'person').length,
    device: nodeArr.filter((n) => n.kind === 'device').length,
    project: nodeArr.filter((n) => n.kind === 'project').length,
    memory: nodeArr.filter((n) => n.kind === 'memory').length,
    glossary: nodeArr.filter((n) => n.kind === 'glossary').length,
    edges: edges.length,
  };

  return {
    nodes: nodeArr.slice(0, 120),
    edges: edges.slice(0, 200),
    counts,
  };
}

// ============================================================================
// F019: Duplicate & Contradiction Detector in Memory
// ============================================================================

const NEGATION_TOKENS =
  /\b(nem|soha|mar nem|kikapcsolva|helyett|lecserelve|not|never|disabled|no longer|replaced)\b/i;

function jaccardTokens(a: string, b: string): number {
  const tokA = new Set(
    stripAccents(a.toLowerCase())
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3)
  );
  const tokB = new Set(
    stripAccents(b.toLowerCase())
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3)
  );
  if (tokA.size === 0 || tokB.size === 0) return 0;
  let inter = 0;
  for (const t of tokA) if (tokB.has(t)) inter++;
  return inter / (tokA.size + tokB.size - inter);
}

export function detectDuplicatesAndContradictions(opts?: {
  similarityThreshold?: number;
}): MemoryConflictCandidate[] {
  const threshold = opts?.similarityThreshold ?? 0.72;
  const active = getState().memories.filter((m) => !m.supersededBy);
  const results: MemoryConflictCandidate[] = [];

  for (let i = 0; i < active.length; i++) {
    const a = active[i];
    for (let j = i + 1; j < active.length; j++) {
      const b = active[j];
      const cos = cosineSimilarity(a.embedding || [], b.embedding || []);
      const jac = jaccardTokens(a.content, b.content);
      const sim = Number(Math.max(cos, jac).toFixed(3));
      const sameEntity =
        stripAccents(a.entity.toLowerCase()) === stripAccents(b.entity.toLowerCase());

      const negA = NEGATION_TOKENS.test(stripAccents(a.content));
      const negB = NEGATION_TOKENS.test(stripAccents(b.content));
      const numsA = a.content.match(/\b\d+(?:\.\d+)?\b/g)?.join(',') || '';
      const numsB = b.content.match(/\b\d+(?:\.\d+)?\b/g)?.join(',') || '';

      const polarityConflict =
        sameEntity && (negA !== negB || (numsA && numsB && numsA !== numsB && jac >= 0.3));

      if (polarityConflict) {
        results.push({
          id: `conf:${a.id}:${b.id}`,
          kind: 'contradiction',
          entryAId: a.id,
          entryBId: b.id,
          entityA: a.entity,
          entityB: b.entity,
          contentA: a.content,
          contentB: b.content,
          similarity: sim,
          reason:
            negA !== negB
              ? 'Ellentétes állítás/tagadás ugyanazon entitáson.'
              : 'Eltérő számérték ugyanarra a témára/entitásra.',
        });
      } else if (sim >= threshold) {
        results.push({
          id: `dup:${a.id}:${b.id}`,
          kind: 'duplicate',
          entryAId: a.id,
          entryBId: b.id,
          entityA: a.entity,
          entityB: b.entity,
          contentA: a.content,
          contentB: b.content,
          similarity: sim,
          reason: `Magas szöveges/vektoros hasonlóság (${Math.round(sim * 100)}%).`,
        });
      }
      if (results.length >= 40) break;
    }
    if (results.length >= 40) break;
  }

  return results;
}

export function resolveMemoryConflict(params: {
  action: 'merge' | 'supersede' | 'keep_both';
  keepId: string;
  dropId: string;
}): { ok: boolean; message: string } {
  let ok = false;
  let message = 'Bejegyzés nem található.';

  updateState((s) => {
    const keep = s.memories.find((m) => m.id === params.keepId);
    const drop = s.memories.find((m) => m.id === params.dropId);
    if (!keep || !drop) return;

    if (params.action === 'merge') {
      if (!keep.content.includes(drop.content.slice(0, 40))) {
        keep.content = `${keep.content}\n[Egyesítve]: ${drop.content}`;
      }
      keep.tags = Array.from(new Set([...keep.tags, ...drop.tags]));
      drop.supersededBy = keep.id;
      ok = true;
      message = 'A két memória egyesítve és a duplikátum elévültre állítva.';
    } else if (params.action === 'supersede') {
      drop.supersededBy = keep.id;
      ok = true;
      message = 'Az elavult/ellentmondó bejegyzés felülírva jelölve.';
    } else {
      keep.tags = Array.from(new Set([...keep.tags, 'conflict_reviewed']));
      drop.tags = Array.from(new Set([...drop.tags, 'conflict_reviewed']));
      ok = true;
      message = 'Mindkét memória megtartva felülvizsgáltként.';
    }
  });

  return { ok, message };
}

// ============================================================================
// F020: Memory Export / Import (JSON / Markdown) with Optional Encryption
// ============================================================================

export function exportKnowledgeBundle(opts?: {
  format?: 'json' | 'markdown';
  encryptionPassword?: string;
}): MemoryBundleExport {
  const s = getState();
  const format = opts?.format === 'markdown' ? 'markdown' : 'json';
  const exportedAt = new Date().toISOString();
  const memories = s.memories || [];
  const facts = s.factVault || [];
  const glossary = s.glossaryTerms || [];
  const webPages = s.savedWebPages || [];
  const summaries = s.dailyWeeklyNoteSummaries || [];

  const rawBody =
    format === 'json'
      ? JSON.stringify(
          {
            version: 1,
            exportedAt,
            memories: memories.map((m) => ({
              id: m.id,
              createdAt: m.createdAt,
              entity: m.entity,
              content: m.content,
              tags: m.tags,
              links: m.links,
              tier: m.tier || 'warm',
              importanceScore: m.importanceScore,
            })),
            factVault: facts,
            glossaryTerms: glossary,
            savedWebPages: webPages,
            dailyWeeklyNoteSummaries: summaries,
          },
          null,
          2
        )
      : [
          `# NovaSwarm Tudásbázis Export (${exportedAt})`,
          '',
          `## Személyes tények (${facts.length})`,
          ...facts.map(
            (f) =>
              `- **${f.factKey}** [${f.category}]: ${f.factValue} _(forrás: ${f.source || 'Saját'})_`
          ),
          '',
          `## Fogalomtár (${glossary.length})`,
          ...glossary.map((g) => `- **${g.term}** (${g.domain}): ${g.definition}`),
          '',
          `## Memóriák (${memories.length})`,
          ...memories.map((m) => `### ${m.entity} (${m.tier || 'warm'})\n${m.content}\n`),
          '',
          `## Mentett weboldalak (${webPages.length})`,
          ...webPages.map((w) => `- [${w.title}](${w.url}) — ${w.excerpt}`),
        ].join('\n');

  const pw = opts?.encryptionPassword?.trim();
  let payload = rawBody;
  let encrypted = false;

  if (pw) {
    if (pw.length < 6) {
      throw new Error('A titkosított tudáscsomag jelszava legalább 6 karakter legyen.');
    }
    const plainBuf = Buffer.from(rawBody, 'utf8');
    const salt = crypto.randomBytes(16);
    const key = crypto.scryptSync(pw, salt, 32);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
    const authTag = cipher.getAuthTag();

    const env: EncryptedMemoryBundleEnvelope = {
      magic: MEM_BUNDLE_MAGIC,
      kdf: 'scrypt',
      cipher: 'aes-256-gcm',
      saltHex: salt.toString('hex'),
      ivHex: iv.toString('hex'),
      authTagHex: authTag.toString('hex'),
      ciphertextBase64: ciphertext.toString('base64'),
      plaintextSha256: crypto.createHash('sha256').update(plainBuf).digest('hex'),
      exportedAt,
    };
    payload = JSON.stringify(env, null, 2);
    encrypted = true;
  }

  return {
    version: 1,
    encrypted,
    format,
    exportedAt,
    counts: {
      memories: memories.length,
      facts: facts.length,
      glossary: glossary.length,
      webPages: webPages.length,
      summaries: summaries.length,
    },
    payload,
  };
}

export async function importKnowledgeBundle(opts: {
  payload: string;
  decryptionPassword?: string;
}): Promise<{
  importedMemories: number;
  importedFacts: number;
  importedGlossary: number;
  importedPages: number;
}> {
  let raw = opts.payload.trim();
  if (!raw) throw new Error('Üres import csomag.');

  // Check if encrypted envelope
  if (raw.startsWith('{') && raw.includes(MEM_BUNDLE_MAGIC)) {
    const env = JSON.parse(raw) as EncryptedMemoryBundleEnvelope;
    const pw = opts.decryptionPassword?.trim();
    if (!pw) {
      throw new Error('Ez a tudáscsomag titkosított — a visszafejtési jelszó megadása kötelező.');
    }
    try {
      const key = crypto.scryptSync(pw, Buffer.from(env.saltHex, 'hex'), 32);
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(env.ivHex, 'hex'));
      decipher.setAuthTag(Buffer.from(env.authTagHex, 'hex'));
      const plain = Buffer.concat([
        decipher.update(Buffer.from(env.ciphertextBase64, 'base64')),
        decipher.final(),
      ]);
      const sha = crypto.createHash('sha256').update(plain).digest('hex');
      if (env.plaintextSha256 && sha !== env.plaintextSha256) {
        throw new Error('SHA-256 integritási hiba.');
      }
      raw = plain.toString('utf8');
    } catch (err) {
      throw new Error(
        `Titkosított tudáscsomag visszafejtése sikertelen: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  let importedMemories = 0;
  let importedFacts = 0;
  let importedGlossary = 0;
  let importedPages = 0;

  if (raw.startsWith('{')) {
    const parsed = JSON.parse(raw) as {
      memories?: Array<Partial<MemoryEntry>>;
      factVault?: VerifiedFactItem[];
      glossaryTerms?: GlossaryTermItem[];
      savedWebPages?: SavedWebPageRecord[];
    };

    const existingMemIds = new Set(getState().memories.map((m) => m.id));
    for (const m of parsed.memories || []) {
      if (!m.content || (m.id && existingMemIds.has(m.id))) continue;
      await addPersistentMemoryAsync({
        entity: m.entity || 'Importált Tudás',
        content: m.content,
        tags: Array.isArray(m.tags) ? m.tags : ['imported'],
        links: Array.isArray(m.links) ? m.links : [],
        importanceScore: m.importanceScore ?? 0.7,
        tier: m.tier ?? 'warm',
        vaultBaseDir: getIsolatedVaultDir(),
      });
      importedMemories++;
    }

    for (const f of parsed.factVault || []) {
      if (!f.factKey || !f.factValue) continue;
      upsertPersonalFact({
        category: f.category,
        factKey: f.factKey,
        factValue: f.factValue,
        source: f.source || 'Importált csomag',
        confidence: f.confidence,
        expiresAt: f.expiresAt ?? null,
      });
      importedFacts++;
    }

    for (const g of parsed.glossaryTerms || []) {
      if (!g.term || !g.definition) continue;
      upsertGlossaryTerm({
        term: g.term,
        domain: g.domain,
        definition: g.definition,
        example: g.example,
      });
      importedGlossary++;
    }

    if (Array.isArray(parsed.savedWebPages) && parsed.savedWebPages.length > 0) {
      updateState((s) => {
        const existingUrls = new Set((s.savedWebPages || []).map((p) => p.url));
        const additions = parsed.savedWebPages!.filter((p) => p.url && !existingUrls.has(p.url));
        importedPages = additions.length;
        s.savedWebPages = [...additions, ...(s.savedWebPages || [])].slice(0, 100);
      });
    }
  } else {
    // Markdown import fallback: create paragraph memories cleanly
    const sections = raw
      .split(/^##+\s+/m)
      .map((sec) => sec.trim())
      .filter((sec) => sec.length > 15);
    for (const sec of sections.slice(0, 40)) {
      const firstLine = sec.split('\n')[0]?.slice(0, 60) || 'Markdown Import';
      await addPersistentMemoryAsync({
        entity: firstLine,
        content: sec.slice(0, 1500),
        tags: ['imported', 'markdown'],
        importanceScore: 0.7,
        tier: 'warm',
        vaultBaseDir: getIsolatedVaultDir(),
      });
      importedMemories++;
    }
  }

  appendAuditLog({
    type: 'memory',
    sourceAgentId: 'knowledge-importer',
    sourceAgentName: 'Tudásbázis Importáló',
    message: `Tudáscsomag importálva: ${importedMemories} memória, ${importedFacts} tény, ${importedGlossary} fogalom, ${importedPages} weboldal.`,
    verifiedExecution: true,
  });

  return { importedMemories, importedFacts, importedGlossary, importedPages };
}
