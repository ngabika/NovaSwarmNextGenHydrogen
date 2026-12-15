import crypto from 'node:crypto';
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
} from '../../../shared/types';
import {
  addPersistentMemoryAsync,
  cosineSimilarity,
  searchMemoriesAsync,
  stripAccents,
} from '../../memory/vectorStore';
import { appendAuditLog, getState, updateState } from '../../state/store';
import {
  EncryptedMemoryBundleEnvelope,
  MEM_BUNDLE_MAGIC,
  NEGATION_TOKENS,
  getIsolatedVaultDir,
  jaccardTokens,
  upsertGlossaryTerm,
  upsertPersonalFact,
} from './part1';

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
