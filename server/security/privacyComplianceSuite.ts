import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  DataInventoryEntry,
  InboundPiiScanResult,
  OutboundDataAuditItem,
  PasswordProtectedExportRecord,
  PrivacyAccessLogEntry,
  PrivacyForgetRun,
  PrivacyRetentionRule,
  ProviderId,
  VaultEncryptedFolder,
} from '../../shared/types';
import { maskPersonalDataForExport } from '../office/documentOfficeSuite';
import {
  appendAuditLog,
  getAuditJsonlPath,
  getState,
  updateState,
  verifyAuditLogChain,
} from '../state/store';

const EXPORT_FORMAT_HEADER = 'NOVASWARM-ENC-EXPORT-V1';

function getDataDir(): string {
  return process.env.NOVASWARM_DATA_DIR?.trim() || process.cwd();
}

function safeFileSize(filePath: string): number {
  try {
    return fs.existsSync(filePath) ? fs.statSync(filePath).size : 0;
  } catch {
    return 0;
  }
}

/** F245: Record Personal Data Access Log Entry */
export function recordPrivacyAccessLog(input: {
  actor: string;
  dataCategory: string;
  action: PrivacyAccessLogEntry['action'];
  summary: string;
}): PrivacyAccessLogEntry {
  const s = getState();
  const entry: PrivacyAccessLogEntry = {
    id: `privlog-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    actor: input.actor.trim() || 'system',
    dataCategory: input.dataCategory,
    action: input.action,
    summary: input.summary,
    localOnlyEnforced: Boolean(s.settings.privacyLocalOnlySensitive ?? true),
  };

  updateState((st) => {
    st.privacyAccessLogs = [entry, ...(st.privacyAccessLogs || [])].slice(0, 200);
  });

  return entry;
}

export function listPrivacyAccessLogs(): PrivacyAccessLogEntry[] {
  return getState().privacyAccessLogs || [];
}

/** F241: Real Personal Data Inventory Audit across disk stores & state collections */
export function buildPersonalDataInventory(): {
  generatedAt: string;
  totalEstimatedBytes: number;
  totalRecords: number;
  items: DataInventoryEntry[];
} {
  const s = getState();
  const dataDir = getDataDir();
  const statePath = path.join(dataDir, '.state.json');
  const vaultPath = path.join(dataDir, '.secrets.vault.json');
  const sqlitePath = path.join(dataDir, 'novaswarm.sqlite');
  const auditJsonlPath = getAuditJsonlPath();

  const items: DataInventoryEntry[] = [
    {
      category: 'Beszélgetések & Szálak',
      storePathOrSource: `${statePath} (messages)`,
      recordCount: s.messages.length,
      estimatedBytes: Buffer.byteLength(JSON.stringify(s.messages), 'utf8'),
      containsPii: true,
      encryptedAtRest: false,
      retentionPolicyNote: 'Konfigurálható F244 megőrzési szabállyal',
    },
    {
      category: 'Hosszú távú Memória & Tételek',
      storePathOrSource: `${statePath} (memories + factVault)`,
      recordCount: s.memories.length + (s.factVault || []).length,
      estimatedBytes: Buffer.byteLength(
        JSON.stringify({ m: s.memories, f: s.factVault || [] }),
        'utf8'
      ),
      containsPii: true,
      encryptedAtRest: false,
      retentionPolicyNote: 'Elfelejtés varázslóval (F242) törölhető',
    },
    {
      category: 'Archivált Dokumentumok & Szerződések',
      storePathOrSource: `${statePath} (archivedDocuments + businessContracts)`,
      recordCount: (s.archivedDocuments || []).length + (s.businessContracts || []).length,
      estimatedBytes: Buffer.byteLength(
        JSON.stringify({ d: s.archivedDocuments || [], c: s.businessContracts || [] }),
        'utf8'
      ),
      containsPii: true,
      encryptedAtRest: false,
      retentionPolicyNote: 'F243 PII maszkolás + F244 megőrzés',
    },
    {
      category: 'Titok-széf & Titkosított Mappák (Vault)',
      storePathOrSource: vaultPath,
      recordCount: (s.vaultEncryptedFolders || []).length,
      estimatedBytes:
        safeFileSize(vaultPath) +
        Buffer.byteLength(JSON.stringify(s.vaultEncryptedFolders || []), 'utf8'),
      containsPii: true,
      encryptedAtRest: true,
      retentionPolicyNote: 'AES-256-GCM titkosítva (kulcs/jelszó védett)',
    },
    {
      category: 'Személyes Pénzügy & Egészségügyi Naplók',
      storePathOrSource: `${statePath} (financeEntries + healthMedicationLogs)`,
      recordCount: (s.financeEntries || []).length + (s.healthMedicationLogs || []).length,
      estimatedBytes: Buffer.byteLength(
        JSON.stringify({
          fi: s.financeEntries || [],
          he: s.healthMedicationLogs || [],
        }),
        'utf8'
      ),
      containsPii: true,
      encryptedAtRest: Boolean(s.settings.healthDietProfileConfigured),
      retentionPolicyNote: 'Helyi-első adatvédelmi kapukkal védve',
    },
    {
      category: 'SQLite WAL Adatbázis',
      storePathOrSource: sqlitePath,
      recordCount: s.messages.length + s.auditLogs.length,
      estimatedBytes: safeFileSize(sqlitePath),
      containsPii: false,
      encryptedAtRest: false,
      retentionPolicyNote: 'Szinkronizált WAL naplótár',
    },
    {
      category: 'Sérthetetlen Audit Hash-Lánc',
      storePathOrSource: auditJsonlPath,
      recordCount: s.auditLogs.length,
      estimatedBytes: safeFileSize(auditJsonlPath),
      containsPii: false,
      encryptedAtRest: false,
      retentionPolicyNote: 'SÉRTETLEN: F242 nem törölheti az audit láncot',
    },
  ];

  const totalEstimatedBytes = items.reduce((acc, it) => acc + it.estimatedBytes, 0);
  const totalRecords = items.reduce((acc, it) => acc + it.recordCount, 0);

  return {
    generatedAt: new Date().toISOString(),
    totalEstimatedBytes,
    totalRecords,
    items,
  };
}

/** F242: Right-to-be-Forgotten ("Elfelejtés") Wizard preserving immutable audit hash chain */
export function runRightToBeForgottenWizard(input: {
  subjectQuery: string;
  dryRun?: boolean;
}): PrivacyForgetRun {
  const query = input.subjectQuery.trim();
  if (query.length < 2) {
    throw new Error('Az elfelejtendő névhez vagy azonosítóhoz legalább 2 karakter szükséges.');
  }
  const needle = query.toLowerCase();
  const dryRun = Boolean(input.dryRun);
  const s = getState();

  const matches = (val?: string | null) => Boolean(val && val.toLowerCase().includes(needle));

  const matchedMemoriesList = s.memories.filter(
    (m) => matches(m.content) || matches(m.entity) || m.tags.some((t) => matches(t))
  );
  const matchedFactsList = (s.factVault || []).filter(
    (f) => matches(f.factKey) || matches(f.factValue) || matches(f.source)
  );
  const matchedQuotesList = (s.businessInvoicesQuotes || []).filter(
    (q) =>
      matches(q.clientName) ||
      matches(q.clientAddress) ||
      matches(q.clientTaxId) ||
      matches(q.notes)
  );
  const matchedContractsList = (s.businessContracts || []).filter(
    (c) => matches(c.counterparty) || matches(c.title) || matches(c.notes)
  );
  const matchedArchivedList = (s.archivedDocuments || []).filter(
    (d) => matches(d.title) || matches(d.contentText) || d.tags.some((t) => matches(t))
  );

  const matchedMemories = matchedMemoriesList.length;
  const matchedFacts = matchedFactsList.length;
  const matchedCrmOrContacts = matchedQuotesList.length + matchedContractsList.length;
  const matchedArchivedDocs = matchedArchivedList.length;
  const removedTotal = dryRun
    ? 0
    : matchedMemories + matchedFacts + matchedCrmOrContacts + matchedArchivedDocs;

  if (!dryRun) {
    updateState((st) => {
      st.memories = st.memories.filter(
        (m) => !(matches(m.content) || matches(m.entity) || m.tags.some((t) => matches(t)))
      );
      st.factVault = (st.factVault || []).filter(
        (f) => !(matches(f.factKey) || matches(f.factValue) || matches(f.source))
      );
      st.businessInvoicesQuotes = (st.businessInvoicesQuotes || []).filter(
        (q) =>
          !(
            matches(q.clientName) ||
            matches(q.clientAddress) ||
            matches(q.clientTaxId) ||
            matches(q.notes)
          )
      );
      st.businessContracts = (st.businessContracts || []).filter(
        (c) => !(matches(c.counterparty) || matches(c.title) || matches(c.notes))
      );
      st.archivedDocuments = (st.archivedDocuments || []).filter(
        (d) => !(matches(d.title) || matches(d.contentText) || d.tags.some((t) => matches(t)))
      );
      // STRICT INVARIANT: st.auditLogs and audit-chain.jsonl are NEVER modified or deleted here!
    });

    appendAuditLog({
      type: 'security',
      sourceAgentId: 'privacy-forget',
      sourceAgentName: 'Adatvédelmi Elfelejtés',
      message: `F242 Elfelejtés végrehajtva (törölt rekordok=${removedTotal}; a keresési minta kivonatolva, audit lánc érintetlen).`,
      verifiedExecution: true,
    });
  }

  const auditVerify = verifyAuditLogChain();
  const run: PrivacyForgetRun = {
    id: `forget-${crypto.randomUUID().slice(0, 8)}`,
    subjectQuery: query,
    dryRun,
    matchedMemories,
    matchedFacts,
    matchedCrmOrContacts,
    matchedArchivedDocs,
    removedTotal,
    auditChainPreserved: true,
    auditChainValidAfter: auditVerify.valid,
    executedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.privacyForgetRuns = [run, ...(st.privacyForgetRuns || [])].slice(0, 30);
  });

  recordPrivacyAccessLog({
    actor: 'owner',
    dataCategory: 'personal_records',
    action: 'forget',
    summary: dryRun
      ? `F242 Elfelejtés száraz előnézet (${matchedMemories + matchedFacts + matchedCrmOrContacts + matchedArchivedDocs} találat)`
      : `F242 Elfelejtés végrehajtva (${removedTotal} rekord törölve, audit lánc ép=${auditVerify.valid})`,
  });

  return run;
}

/** F243: Inbound PII Detector & Automatic Masker (HU + Generic) */
export function detectAndMaskInboundPii(rawText: string): InboundPiiScanResult {
  const input = String(rawText ?? '');
  const base = maskPersonalDataForExport(input);
  let maskedText = base.maskedText;
  const findings: Array<{ kind: string; count: number }> = [];

  for (const [kind, count] of Object.entries(base.counts)) {
    if (count > 0) {
      findings.push({ kind: kind.toUpperCase(), count });
    }
  }

  // Extra Hungarian TAJ pattern (e.g. when TAJ prefix appears with spaces)
  const tajRe = /\b(TAJ|taj)\s*[:#-]?\s*(\d{3}[-\s]?\d{3}[-\s]?\d{3})\b/g;
  let tajCount = 0;
  maskedText = maskedText.replace(tajRe, (_m, prefix: string) => {
    tajCount += 1;
    return `${prefix}: [MASKED-TAJ]`;
  });
  if (tajCount > 0) {
    findings.push({ kind: 'HU_TAJ', count: tajCount });
  }

  const totalRedacted = findings.reduce((acc, f) => acc + f.count, 0);
  if (totalRedacted > 0) {
    recordPrivacyAccessLog({
      actor: 'inbound-pii-filter',
      dataCategory: 'inbound_text',
      action: 'mask',
      summary: `F243 Bejövő PII szűrő ${totalRedacted} elemet maszkolt (${findings.map((f) => f.kind).join(', ')})`,
    });
  }

  return {
    hasPii: totalRedacted > 0,
    totalRedacted,
    findings,
    maskedText,
  };
}

/** F244: Data Retention Rules */
export function listPrivacyRetentionRules(): PrivacyRetentionRule[] {
  return getState().privacyRetentionRules || [];
}

export function upsertPrivacyRetentionRule(input: {
  id: string;
  maxAgeDays?: number;
  enabled?: boolean;
}): PrivacyRetentionRule {
  let updated: PrivacyRetentionRule | undefined;
  updateState((st) => {
    const rule = (st.privacyRetentionRules || []).find((r) => r.id === input.id);
    if (!rule) throw new Error('A megadott megőrzési szabály nem található.');
    if (typeof input.maxAgeDays === 'number' && Number.isFinite(input.maxAgeDays)) {
      rule.maxAgeDays = Math.max(1, Math.min(3650, Math.round(input.maxAgeDays)));
    }
    if (typeof input.enabled === 'boolean') {
      rule.enabled = input.enabled;
    }
    updated = rule;
  });
  return updated!;
}

export function applyPrivacyRetentionRules(opts?: { dryRun?: boolean; nowMs?: number }): {
  dryRun: boolean;
  totalPurged: number;
  perRule: Array<{ ruleId: string; category: string; matchedCount: number; purgedCount: number }>;
} {
  const dryRun = Boolean(opts?.dryRun);
  const nowMs = opts?.nowMs ?? Date.now();
  const s = getState();
  const rules = (s.privacyRetentionRules || []).filter((r) => r.enabled);
  const perRule: Array<{
    ruleId: string;
    category: string;
    matchedCount: number;
    purgedCount: number;
  }> = [];
  let totalPurged = 0;

  for (const r of rules) {
    const cutoffMs = nowMs - r.maxAgeDays * 86_400_000;
    let matchedCount = 0;
    if (r.category === 'messages') {
      matchedCount = s.messages.filter((m) => Date.parse(m.timestamp) < cutoffMs).length;
    } else if (r.category === 'routed_calls') {
      matchedCount = (s.routedCallLogs || []).filter(
        (c) => Date.parse(c.timestamp) < cutoffMs
      ).length;
    } else if (r.category === 'archived_docs') {
      matchedCount = (s.archivedDocuments || []).filter(
        (d) => Date.parse(d.archivedAt) < cutoffMs
      ).length;
    } else if (r.category === 'memories_low_salience') {
      matchedCount = s.memories.filter(
        (m) =>
          (m.tier === 'cold' || m.importanceScore < 0.35) &&
          Date.parse(m.lastAccessedAt || m.createdAt) < cutoffMs
      ).length;
    } else if (r.category === 'access_logs') {
      matchedCount = (s.privacyAccessLogs || []).filter(
        (l) => Date.parse(l.timestamp) < cutoffMs
      ).length;
    }

    if (!dryRun && matchedCount > 0) {
      updateState((st) => {
        if (r.category === 'messages') {
          st.messages = st.messages.filter((m) => Date.parse(m.timestamp) >= cutoffMs);
        } else if (r.category === 'routed_calls') {
          st.routedCallLogs = (st.routedCallLogs || []).filter(
            (c) => Date.parse(c.timestamp) >= cutoffMs
          );
        } else if (r.category === 'archived_docs') {
          st.archivedDocuments = (st.archivedDocuments || []).filter(
            (d) => Date.parse(d.archivedAt) >= cutoffMs
          );
        } else if (r.category === 'memories_low_salience') {
          st.memories = st.memories.filter(
            (m) =>
              !(
                (m.tier === 'cold' || m.importanceScore < 0.35) &&
                Date.parse(m.lastAccessedAt || m.createdAt) < cutoffMs
              )
          );
        } else if (r.category === 'access_logs') {
          st.privacyAccessLogs = (st.privacyAccessLogs || []).filter(
            (l) => Date.parse(l.timestamp) >= cutoffMs
          );
        }
        const storedRule = (st.privacyRetentionRules || []).find((x) => x.id === r.id);
        if (storedRule) {
          storedRule.lastAppliedAt = new Date(nowMs).toISOString();
          storedRule.lastPurgedCount = matchedCount;
        }
      });
    }

    const purgedCount = dryRun ? 0 : matchedCount;
    totalPurged += purgedCount;
    perRule.push({ ruleId: r.id, category: r.category, matchedCount, purgedCount });
  }

  return { dryRun, totalPurged, perRule };
}

/** F246: Outbound Data Inspector */
export function buildOutboundDataAudit(): OutboundDataAuditItem[] {
  const s = getState();
  const localOnly = Boolean(s.settings.privacyLocalOnlySensitive ?? true);
  const autoMask = Boolean(s.settings.privacyAutoMaskInbound ?? true);
  const mode: OutboundDataAuditItem['piiProtectionMode'] = localOnly
    ? 'blocked_local_only'
    : autoMask
      ? 'masked_before_send'
      : 'standard';

  const items: OutboundDataAuditItem[] = [];
  const providers: ProviderId[] = ['gemini', 'openai', 'anthropic', 'openrouter', 'ollama'];
  for (const prov of providers) {
    const calls = (s.routedCallLogs || []).filter((l) => l.provider === prov);
    const hasKeys =
      (s.settings.providerKeys[prov] || []).some((k) => k.enabled) || prov === 'ollama';
    if (!hasKeys && calls.length === 0) continue;
    const isLocal = prov === 'ollama';
    items.push({
      targetType: 'llm_provider',
      name: isLocal ? 'Ollama (Helyi LLM)' : `${prov.toUpperCase()} Felhő LLM`,
      providerOrHost: isLocal ? s.settings.ollamaUrl : `api.${prov}`,
      dataScope: isLocal
        ? 'Helyi prompt + memóriák (nem hagyja el a gépet)'
        : 'Prompt kontextus (PII védelemmel szűrve)',
      piiProtectionMode: isLocal ? 'standard' : mode,
      recentCallsCount: calls.length,
      estimatedBytesSent: calls.reduce((sum, c) => sum + (c.inputTokens || 0) * 4, 0),
    });
  }

  for (const conn of s.integrationEndpoints || []) {
    items.push({
      targetType: 'connector',
      name: conn.name,
      providerOrHost: conn.baseUrl || conn.kind,
      dataScope: conn.readOnlyDefault ? 'Csak olvasási lekérdezés' : 'Írási engedéllyel',
      piiProtectionMode: mode,
      recentCallsCount: conn.lastCheckedAt ? 1 : 0,
      estimatedBytesSent: 0,
    });
  }

  for (const wh of s.signedWebhooks || []) {
    items.push({
      targetType: 'webhook',
      name: wh.name,
      providerOrHost: `/api/v3/webhooks/in/${wh.slug}`,
      dataScope: 'Bejövő/kimenő aláírt esemény',
      piiProtectionMode: autoMask ? 'masked_before_send' : 'standard',
      recentCallsCount: wh.hitCount || 0,
      estimatedBytesSent: 0,
    });
  }

  return items;
}

/** F247: Local-Only Privacy Gate check for Sensitive PII Payloads */
export function guardSensitiveTaskCloudDispatch(
  payloadText: string,
  targetProvider: ProviderId
): { allowed: boolean; reason?: string; piiScan: InboundPiiScanResult } {
  const s = getState();
  const piiScan = detectAndMaskInboundPii(payloadText);
  const localOnly = Boolean(s.settings.privacyLocalOnlySensitive ?? true);

  if (localOnly && piiScan.hasPii && targetProvider !== 'ollama') {
    recordPrivacyAccessLog({
      actor: 'privacy-local-gate',
      dataCategory: 'sensitive_prompt',
      action: 'outbound_check',
      summary: `F247 Helyi-csak mód blokkolta a(z) ${targetProvider} felhős küldést (${piiScan.totalRedacted} PII találat).`,
    });
    return {
      allowed: false,
      reason: `Adatvédelmi blokk (F247): A „Csak helyi modell érzékeny adatoknál” mód aktív, és ${piiScan.totalRedacted} személyes adatot észleltünk. Válts helyi Ollama modellre vagy távolítsd el a személyes adatokat!`,
      piiScan,
    };
  }

  return { allowed: true, piiScan };
}

/** F248: Encrypted Vault Folder (AES-256-GCM + scrypt key derivation) */
export function createVaultEncryptedFolder(input: {
  name: string;
  description?: string;
  contentText: string;
  password: string;
}): VaultEncryptedFolder {
  const name = input.name.trim();
  const content = input.contentText;
  const password = input.password;
  if (!name || !content) {
    throw new Error('A titkosított mappához név és tárolandó tartalom szükséges.');
  }
  if (!password || password.length < 6) {
    throw new Error('Legalább 6 karakteres jelszó szükséges a titkosított mappa létrehozásához.');
  }

  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(content, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const now = new Date().toISOString();

  const folder: VaultEncryptedFolder = {
    id: `vfolder-${crypto.randomUUID().slice(0, 8)}`,
    name,
    description: input.description?.trim() || 'AES-256-GCM titkosított személyes mappa',
    cipherAlgorithm: 'aes-256-gcm',
    saltHex: salt.toString('hex'),
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    ciphertextBase64: ciphertext.toString('base64'),
    itemCount: content.split('\n').filter((l) => l.trim()).length || 1,
    createdAt: now,
    updatedAt: now,
  };

  updateState((st) => {
    st.vaultEncryptedFolders = [folder, ...(st.vaultEncryptedFolders || [])];
  });

  recordPrivacyAccessLog({
    actor: 'owner',
    dataCategory: 'vault_folder',
    action: 'mask',
    summary: `F248 Titkosított mappa létrehozva: ${folder.name}`,
  });

  return folder;
}

export function unlockVaultEncryptedFolder(
  folderId: string,
  password: string
): {
  folder: VaultEncryptedFolder;
  plaintext: string;
} {
  const s = getState();
  const folder = (s.vaultEncryptedFolders || []).find((f) => f.id === folderId);
  if (!folder) throw new Error('A titkosított mappa nem található.');
  if (!password) throw new Error('A feloldáshoz jelszó szükséges.');

  try {
    const key = crypto.scryptSync(password, Buffer.from(folder.saltHex, 'hex'), 32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(folder.ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(folder.authTagHex, 'hex'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(folder.ciphertextBase64, 'base64')),
      decipher.final(),
    ]).toString('utf8');

    recordPrivacyAccessLog({
      actor: 'owner',
      dataCategory: 'vault_folder',
      action: 'decrypt',
      summary: `F248 Titkosított mappa sikeresen feloldva: ${folder.name}`,
    });

    return { folder, plaintext: plain };
  } catch {
    throw new Error('Hibás jelszó vagy sérült titkosított mappa.');
  }
}

/** F249: Password-Protected Encrypted Export & Decrypt */
export function exportPasswordProtectedPrivacyBundle(input: {
  label?: string;
  password: string;
  scopes?: Array<'memories' | 'factVault' | 'archivedDocuments' | 'vaultFolders'>;
}): {
  record: PasswordProtectedExportRecord;
  encryptedBundleJson: string;
} {
  if (!input.password || input.password.length < 6) {
    throw new Error('Az export titkosításához legalább 6 karakteres jelszó szükséges.');
  }
  const s = getState();
  const scopes =
    input.scopes && input.scopes.length > 0
      ? input.scopes
      : ['memories', 'factVault', 'archivedDocuments'];

  const payloadObj: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    instanceName: s.settings.instanceName,
  };
  if (scopes.includes('memories')) payloadObj.memories = s.memories;
  if (scopes.includes('factVault')) payloadObj.factVault = s.factVault || [];
  if (scopes.includes('archivedDocuments'))
    payloadObj.archivedDocuments = s.archivedDocuments || [];
  if (scopes.includes('vaultFolders')) payloadObj.vaultFolders = s.vaultEncryptedFolders || [];

  const plainJson = JSON.stringify(payloadObj);
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(input.password, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plainJson, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const bundle = {
    format: EXPORT_FORMAT_HEADER,
    cipher: 'aes-256-gcm',
    kdf: 'scrypt',
    saltHex: salt.toString('hex'),
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    ciphertextBase64: ciphertext.toString('base64'),
  };
  const encryptedBundleJson = JSON.stringify(bundle, null, 2);
  const sha256 = crypto.createHash('sha256').update(encryptedBundleJson).digest('hex');

  const record: PasswordProtectedExportRecord = {
    id: `encexp-${crypto.randomUUID().slice(0, 8)}`,
    label: input.label?.trim() || 'Jelszóvédett adatvédelmi export',
    includedScopes: scopes,
    sizeBytes: Buffer.byteLength(encryptedBundleJson, 'utf8'),
    sha256,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.encryptedExportRecords = [record, ...(st.encryptedExportRecords || [])].slice(0, 30);
  });

  recordPrivacyAccessLog({
    actor: 'owner',
    dataCategory: 'encrypted_export',
    action: 'export',
    summary: `F249 Jelszóvédett export készült (${scopes.join(', ')}, ${record.sizeBytes} B)`,
  });

  return { record, encryptedBundleJson };
}

export function decryptPasswordProtectedPrivacyBundle(
  bundleJson: string,
  password: string
): Record<string, unknown> {
  if (!password) throw new Error('A visszafejtéshez jelszó szükséges.');
  const parsed = JSON.parse(bundleJson) as {
    format?: string;
    saltHex?: string;
    ivHex?: string;
    authTagHex?: string;
    ciphertextBase64?: string;
  };
  if (
    parsed.format !== EXPORT_FORMAT_HEADER ||
    !parsed.saltHex ||
    !parsed.ivHex ||
    !parsed.authTagHex ||
    !parsed.ciphertextBase64
  ) {
    throw new Error('Érvénytelen titkosított export formátum.');
  }
  try {
    const key = crypto.scryptSync(password, Buffer.from(parsed.saltHex, 'hex'), 32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parsed.ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(parsed.authTagHex, 'hex'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(parsed.ciphertextBase64, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    return JSON.parse(plain) as Record<string, unknown>;
  } catch {
    throw new Error('Hibás jelszó vagy sérült export fájl.');
  }
}

/** F250: Privacy Impact Summary Notes */
export function getPrivacyImpactSummaryNotes(): Array<{
  domain: string;
  storedLocally: string;
  cloudExposureRisk: 'none' | 'low' | 'guarded';
  controlsApplied: string;
}> {
  return [
    {
      domain: 'Személyes Pénzügy, Egészség, Család & Adatok (F111–F190)',
      storedLocally: '.state.json + titkosított széf',
      cloudExposureRisk: 'none',
      controlsApplied:
        'Alapból csak helyi feldolgozás (cloudAiAllowed = false), tamper-védett kapcsolók',
    },
    {
      domain: 'Bejövő Szövegek & Paperless OCR (F227, F243)',
      storedLocally: 'Memória / Archívum',
      cloudExposureRisk: 'guarded',
      controlsApplied: 'Automatikus magyar PII maszkolás (e-mail, telefon, TAJ, adószám, IBAN)',
    },
    {
      domain: 'Érzékeny Feladatok Felhő-kapuja (F247)',
      storedLocally: 'Helyi Ollama routing elsőbbség',
      cloudExposureRisk: 'guarded',
      controlsApplied:
        'privacyLocalOnlySensitive=true esetén PII detektáláskor blokkolja a felhős küldést',
    },
    {
      domain: 'Titkosított Mappák & Exportok (F248, F249)',
      storedLocally: '.state.json / export fájl',
      cloudExposureRisk: 'none',
      controlsApplied: 'AES-256-GCM + scrypt kulcsszármaztatás jelszóval',
    },
    {
      domain: 'Megváltoztathatatlan Audit Hash-Lánc (F242)',
      storedLocally: 'audit-chain.jsonl + WAL SQLite',
      cloudExposureRisk: 'none',
      controlsApplied:
        'Elfelejtés varázsló sem törölheti az audit láncot, SHA-256 láncolás megmarad',
    },
  ];
}
