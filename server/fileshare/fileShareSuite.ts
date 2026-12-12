import { safeFetch } from '../security/safeFetch';

const __sf = (u: string | URL, init?: RequestInit) =>
  safeFetch(u, { ...(init as any), profile: 'lan', caller: 'fileShareSuite' });

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ClipboardHistoryItem,
  DownloadJobRecord,
  DuplicateFileScanResult,
  ExpiringShareLink,
  FolderWatchRule,
  ImageProcessResult,
  ReportBundleRecord,
  SyncthingFolderStatus,
  WorkspaceFileSearchHit,
} from '../../shared/types';
import { generateQrSvg } from '../power/knowledgeOpsEngine';
import { maskPersonalDataForExport } from '../office/documentOfficeSuite';
import { validateSafeOutboundUrlAsync } from '../security/egressAndCrypto';
import {
  appendAuditLog,
  getNamedSecret,
  getState,
  setNamedSecret,
  updateState,
} from '../state/store';

function constantTimeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

function hashSharePasscode(passcode: string): string {
  const salt = crypto.randomBytes(12).toString('hex');
  const dk = crypto.scryptSync(passcode, salt, 24).toString('hex');
  return `${salt}:${dk}`;
}

function verifySharePasscode(passcode: string, stored: string): boolean {
  const [salt, hex] = stored.split(':');
  if (!salt || !hex) return false;
  const actual = crypto.scryptSync(passcode, salt, 24);
  const expected = Buffer.from(hex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

const EXCLUDED_DIRS = new Set(['node_modules', '.git', 'dist', '.playwright-cli', '.bak']);
const SENSITIVE_FILE_RE = /(\.secrets\.|\.env(?:\.|$)|id_rsa|id_ed25519)/i;

export function getWorkspaceRoot(): string {
  return path.resolve(process.env.NOVASWARM_WORKSPACE_DIR || process.cwd());
}

/** Strict workspace path confinement + symlink escape protection */
export function resolveWorkspaceSafePath(rawRelativePath = '.'): {
  root: string;
  resolved: string;
  relativePath: string;
} {
  if (rawRelativePath.includes('\0')) {
    throw new Error('Biztonsági hiba: érvénytelen null bájt az útvonalban.');
  }
  const root = fs.realpathSync(getWorkspaceRoot());
  const cleaned = (rawRelativePath || '.').trim().replace(/^[/\\]+/, '') || '.';
  const candidate = path.resolve(root, cleaned);
  if (candidate !== root && !candidate.startsWith(root + path.sep)) {
    throw new Error('Biztonsági hiba: Munkaterületen kívüli útvonal tiltva (path traversal).');
  }
  if (fs.existsSync(candidate)) {
    const real = fs.realpathSync(candidate);
    if (real !== root && !real.startsWith(root + path.sep)) {
      throw new Error(
        'Biztonsági hiba: Munkaterületen kívülre mutató szimbolikus hivatkozás tiltva.'
      );
    }
  } else {
    const parent = path.dirname(candidate);
    if (fs.existsSync(parent)) {
      const realParent = fs.realpathSync(parent);
      if (realParent !== root && !realParent.startsWith(root + path.sep)) {
        throw new Error('Biztonsági hiba: Munkaterületen kívüli célmappa tiltva.');
      }
    }
  }
  const rel = path.relative(root, candidate).replace(/\\/g, '/') || '.';
  if (SENSITIVE_FILE_RE.test(rel)) {
    throw new Error(
      'Biztonsági hiba: titkos vagy kulcsfájlok közvetlen elérése/megosztása tiltva.'
    );
  }
  return { root, resolved: candidate, relativePath: rel };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** F271 & F278: Create expiring temporary share link with optional passcode & QR SVG */
export function createExpiringShareLink(input: {
  kind: ExpiringShareLink['kind'];
  label: string;
  relativePath?: string;
  textContent?: string;
  ttlMinutes?: number;
  maxDownloads?: number;
  password?: string;
  baseUrl?: string;
}): ExpiringShareLink {
  const label = input.label.trim();
  if (!label) throw new Error('Megosztási címke megadása kötelező.');

  let normalizedPath: string | undefined;
  let textContent: string | undefined;

  if (input.kind === 'workspace_file') {
    const p = resolveWorkspaceSafePath(input.relativePath || '');
    if (!fs.existsSync(p.resolved) || !fs.statSync(p.resolved).isFile()) {
      throw new Error(`A megadott fájl nem található a munkaterületen: ${p.relativePath}`);
    }
    normalizedPath = p.relativePath;
  } else {
    textContent = (input.textContent || '').trim();
    if (!textContent) throw new Error('Megosztandó tartalom megadása kötelező.');
  }

  const token = crypto.randomBytes(16).toString('hex');
  const ttlMin = Math.max(1, Math.min(7 * 24 * 60, Math.round(input.ttlMinutes ?? 60)));
  const maxDownloads = Math.max(1, Math.min(100, Math.round(input.maxDownloads ?? 5)));
  const expiresAt = new Date(Date.now() + ttlMin * 60_000).toISOString();
  const baseUrl = (input.baseUrl || `http://localhost:${process.env.PORT || 3000}`).replace(
    /\/+$/,
    ''
  );
  const shareUrl = `${baseUrl}/api/batch10/share/${token}`;
  const qr = generateQrSvg(shareUrl, { sizePx: 200 });
  const qrSvgDataUri = `data:image/svg+xml;utf8,${encodeURIComponent(qr.svg)}`;

  const hasPassword = Boolean(input.password && input.password.trim().length > 0);
  if (hasPassword && input.password) {
    setNamedSecret(`share_link_pw_${token}`, hashSharePasscode(input.password.trim()));
  }

  const link: ExpiringShareLink = {
    id: `share-${crypto.randomUUID().slice(0, 8)}`,
    token,
    kind: input.kind,
    label,
    relativePath: normalizedPath,
    textContent,
    shareUrl,
    qrSvgDataUri,
    hasPassword,
    maxDownloads,
    downloadsUsed: 0,
    expiresAt,
    revoked: false,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.expiringShareLinks = [link, ...(s.expiringShareLinks || [])].slice(0, 50);
  });
  appendAuditLog({
    type: 'action',
    sourceAgentId: 'file-share',
    sourceAgentName: 'LAN Megosztás',
    message: `Ideiglenes megosztási link létrehozva: ${label} (${ttlMin} perc, max ${maxDownloads} letöltés, jelszó=${hasPassword ? 'igen' : 'nem'}).`,
    verifiedExecution: true,
  });
  return link;
}

export function resolveExpiringShareLink(
  tokenInput: string,
  password?: string
): {
  ok: boolean;
  statusCode: number;
  error?: string;
  link?: ExpiringShareLink;
  filePath?: string;
  contentBuffer?: Buffer;
  fileName?: string;
  mimeType?: string;
} {
  const token = tokenInput.trim();
  if (!token) return { ok: false, statusCode: 400, error: 'Hiányzó megosztási token.' };
  const st = getState();
  const matched = (st.expiringShareLinks || []).find((l) => constantTimeEqual(l.token, token));
  if (!matched) {
    return {
      ok: false,
      statusCode: 404,
      error: 'A megosztási link nem található vagy törölve lett.',
    };
  }
  if (matched.revoked) {
    return { ok: false, statusCode: 410, error: 'A megosztási link visszavonva.' };
  }
  if (Date.parse(matched.expiresAt) <= Date.now()) {
    return { ok: false, statusCode: 410, error: 'A megosztási link lejárt.' };
  }
  if (matched.downloadsUsed >= matched.maxDownloads) {
    return { ok: false, statusCode: 429, error: 'A letöltési keret kimerült.' };
  }
  if (matched.hasPassword) {
    const storedHash = getNamedSecret(`share_link_pw_${matched.token}`);
    if (!password || !storedHash || !verifySharePasscode(password.trim(), storedHash)) {
      return { ok: false, statusCode: 403, error: 'Hibás vagy hiányzó megosztási jelszó.' };
    }
  }

  let contentBuffer: Buffer;
  let fileName = `${matched.label.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'share'}.txt`;
  let mimeType = 'text/plain; charset=utf-8';
  let filePath: string | undefined;

  if (matched.kind === 'workspace_file' && matched.relativePath) {
    const safe = resolveWorkspaceSafePath(matched.relativePath);
    if (!fs.existsSync(safe.resolved) || !fs.statSync(safe.resolved).isFile()) {
      return {
        ok: false,
        statusCode: 404,
        error: 'A megosztott fájl már nem létezik a munkaterületen.',
      };
    }
    filePath = safe.resolved;
    fileName = path.basename(safe.resolved);
    contentBuffer = fs.readFileSync(safe.resolved);
    if (fileName.endsWith('.json')) mimeType = 'application/json; charset=utf-8';
    else if (fileName.endsWith('.md')) mimeType = 'text/markdown; charset=utf-8';
    else if (fileName.endsWith('.svg')) mimeType = 'image/svg+xml';
    else if (fileName.endsWith('.png')) mimeType = 'image/png';
    else if (fileName.endsWith('.jpg') || fileName.endsWith('.jpeg')) mimeType = 'image/jpeg';
  } else {
    contentBuffer = Buffer.from(matched.textContent || '', 'utf8');
  }

  updateState((s) => {
    const rec = (s.expiringShareLinks || []).find((x) => x.id === matched.id);
    if (rec) rec.downloadsUsed += 1;
  });

  return {
    ok: true,
    statusCode: 200,
    link: getState().expiringShareLinks?.find((x) => x.id === matched.id) || matched,
    filePath,
    contentBuffer,
    fileName,
    mimeType,
  };
}

export function revokeExpiringShareLink(id: string): boolean {
  let found = false;
  updateState((s) => {
    const item = (s.expiringShareLinks || []).find((x) => x.id === id);
    if (item) {
      item.revoked = true;
      found = true;
    }
  });
  return found;
}

/** F272: Cross-device clipboard sync */
export function pushClipboardSyncItem(input: {
  text: string;
  sourceDevice?: string;
  ttlMinutes?: number;
}): ClipboardHistoryItem {
  const text = input.text.trim();
  if (!text) throw new Error('A vágólap szövege nem lehet üres.');
  const item: ClipboardHistoryItem = {
    id: `clip-${crypto.randomUUID().slice(0, 8)}`,
    content: text.slice(0, 8000),
    kind: 'clipboard_sync',
    sourceDevice: (input.sourceDevice || 'web-ui').trim().slice(0, 60),
    ttlMinutes: Math.max(1, Math.min(10_080, Math.round(input.ttlMinutes ?? 1440))),
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.clipboardHistory = [item, ...(s.clipboardHistory || [])].slice(0, 100);
  });
  return item;
}

/** F273: Syncthing integration status & rescan */
export async function syncSyncthingFolders(opts?: {
  syncthingUrl?: string;
  apiKey?: string;
  rescanFolderId?: string;
}): Promise<{
  mode: 'live' | 'offline_fallback';
  baseUrl: string;
  folders: SyncthingFolderStatus[];
  detail: string;
}> {
  if (opts?.apiKey && opts.apiKey.trim()) {
    setNamedSecret('syncthing_api_key', opts.apiKey.trim());
  }
  const st = getState();
  const baseUrl = (opts?.syncthingUrl ?? st.settings.syncthingUrl ?? '').trim();
  if (opts?.syncthingUrl !== undefined) {
    updateState((s) => {
      s.settings.syncthingUrl = baseUrl;
    });
  }

  const now = new Date().toISOString();
  if (baseUrl) {
    const check = await validateSafeOutboundUrlAsync(baseUrl);
    if (!check.safe) {
      throw new Error(`Biztonsági hiba: Érvénytelen Syncthing URL (${check.reason}).`);
    }
    const apiKey = getNamedSecret('syncthing_api_key');
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 3500);
      const res = await __sf(`${baseUrl.replace(/\/+$/, '')}/rest/system/config`, {
        headers: apiKey ? { 'X-API-Key': apiKey } : undefined,
        signal: controller.signal,
      });
      clearTimeout(t);
      if (res.ok) {
        const cfg = (await res.json()) as {
          folders?: Array<{ id?: string; label?: string; path?: string; paused?: boolean }>;
        };
        const folders: SyncthingFolderStatus[] = (cfg.folders || []).slice(0, 20).map((f) => ({
          id: `st-${f.id || crypto.randomUUID().slice(0, 6)}`,
          folderId: f.id || 'default',
          label: f.label || f.id || 'Szinkron mappa',
          localPath: f.path || '~/Sync',
          syncState: f.paused ? 'paused' : 'idle',
          completionPct: 100,
          lastSyncedAt: now,
        }));
        if (opts?.rescanFolderId) {
          await __sf(
            `${baseUrl.replace(/\/+$/, '')}/rest/db/scan?folder=${encodeURIComponent(opts.rescanFolderId)}`,
            {
              method: 'POST',
              headers: apiKey ? { 'X-API-Key': apiKey } : undefined,
            }
          ).catch(() => {});
        }
        updateState((s) => {
          s.syncthingFolders = folders;
        });
        return {
          mode: 'live',
          baseUrl,
          folders,
          detail: `${folders.length} Syncthing mappa szinkronizálva élő REST API-n keresztül.`,
        };
      }
    } catch {
      // Fallback below
    }
  }

  const existing = st.syncthingFolders || [];
  const fallbackFolders: SyncthingFolderStatus[] =
    existing.length > 0
      ? existing.map((f) => ({
          ...f,
          syncState: opts?.rescanFolderId === f.folderId ? 'idle' : 'offline_fallback',
          lastSyncedAt: now,
        }))
      : [
          {
            id: 'st-obsidian-vault',
            folderId: 'novaswarm-notes',
            label: 'Obsidian Jegyzetek & Tudástár',
            localPath: 'data/obsidian-vault',
            syncState: 'offline_fallback',
            completionPct: 100,
            lastSyncedAt: now,
          },
        ];

  updateState((s) => {
    s.syncthingFolders = fallbackFolders;
  });
  return {
    mode: 'offline_fallback',
    baseUrl: baseUrl || 'nincs-beállítva',
    folders: fallbackFolders,
    detail: baseUrl
      ? 'Syncthing démon nem elérhető; helyi fallback állapot frissítve.'
      : 'Syncthing URL nincs megadva; helyi jegyzet/munkaterület szinkron állapot megjelenítve.',
  };
}

/** F274: Download manager (URL -> workspace/downloads, strictly SSRF + path-confined) */
export async function downloadUrlToWorkspace(input: {
  url: string;
  targetRelativeDir?: string;
  fileName?: string;
  maxBytes?: number;
  dryRun?: boolean;
}): Promise<DownloadJobRecord> {
  const rawUrl = input.url.trim();
  if (!rawUrl) throw new Error('Letöltési URL megadása kötelező.');

  const st = getState();
  if (st.settings.downloadManagerAllowExternal === false) {
    throw new Error(
      'Biztonsági hiba: a külső letöltéskezelő jelenleg le van tiltva a beállításokban.'
    );
  }

  const targetDir =
    (input.targetRelativeDir || 'data/downloads').trim().replace(/^[/\\]+/, '') || 'data/downloads';
  const safeDir = resolveWorkspaceSafePath(targetDir);
  const urlObj = (() => {
    try {
      return new URL(rawUrl);
    } catch {
      return null;
    }
  })();

  const fallbackName = path.basename(urlObj?.pathname || 'download.bin') || 'download.bin';
  const safeFileName =
    (input.fileName?.trim() || fallbackName).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100) ||
    'download.bin';
  const safeTargetFile = resolveWorkspaceSafePath(
    path.posix.join(safeDir.relativePath, safeFileName)
  );

  const isPrivateOrLoopbackHost = (hostnameRaw: string): boolean => {
    const h = hostnameRaw.toLowerCase().replace(/^\[|\]$/g, '');
    if (h === 'localhost' || h === '::1' || h === '0.0.0.0' || h.endsWith('.local')) return true;
    if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h))
      return true;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(h) || /^::ffff:(127\.|10\.|192\.168\.|169\.254\.)/i.test(h))
      return true;
    return false;
  };

  const ssrfCheck = await validateSafeOutboundUrlAsync(rawUrl);
  const blockedPrivate = Boolean(urlObj && isPrivateOrLoopbackHost(urlObj.hostname));
  if (!ssrfCheck.safe || blockedPrivate) {
    const reason = !ssrfCheck.safe
      ? ssrfCheck.reason
      : `Privát / loopback hálózati célpont letöltése tiltva (${urlObj?.hostname})`;
    const blocked: DownloadJobRecord = {
      id: `dl-${crypto.randomUUID().slice(0, 8)}`,
      url: rawUrl,
      targetRelativeDir: safeDir.relativePath,
      savedRelativePath: null,
      fileName: safeFileName,
      bytesDownloaded: 0,
      sha256: null,
      status: 'blocked_ssrf',
      detail: `Blokkolva (SSRF védelem): ${reason}`,
      createdAt: new Date().toISOString(),
    };
    updateState((s) => {
      s.downloadJobs = [blocked, ...(s.downloadJobs || [])].slice(0, 40);
    });
    throw new Error(blocked.detail);
  }

  const maxBytes = Math.min(20 * 1024 * 1024, Math.max(1024, input.maxBytes ?? 5 * 1024 * 1024));
  if (input.dryRun) {
    const preview: DownloadJobRecord = {
      id: `dl-${crypto.randomUUID().slice(0, 8)}`,
      url: rawUrl,
      targetRelativeDir: safeDir.relativePath,
      savedRelativePath: safeTargetFile.relativePath,
      fileName: safeFileName,
      bytesDownloaded: 0,
      sha256: null,
      status: 'completed',
      detail: `Dry-run jóváhagyva: biztonságos URL -> ${safeTargetFile.relativePath}`,
      createdAt: new Date().toISOString(),
    };
    updateState((s) => {
      s.downloadJobs = [preview, ...(s.downloadJobs || [])].slice(0, 40);
    });
    return preview;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await __sf(rawUrl, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw new Error(`Fájlméret meghaladta a limitet (${buf.byteLength} > ${maxBytes} B).`);
    }
    fs.mkdirSync(path.dirname(safeTargetFile.resolved), { recursive: true });
    fs.writeFileSync(safeTargetFile.resolved, buf);
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

    const job: DownloadJobRecord = {
      id: `dl-${crypto.randomUUID().slice(0, 8)}`,
      url: rawUrl,
      targetRelativeDir: safeDir.relativePath,
      savedRelativePath: safeTargetFile.relativePath,
      fileName: safeFileName,
      bytesDownloaded: buf.byteLength,
      sha256,
      status: 'completed',
      detail: `Letöltve (${buf.byteLength} B)`,
      createdAt: new Date().toISOString(),
    };
    updateState((s) => {
      s.downloadJobs = [job, ...(s.downloadJobs || [])].slice(0, 40);
    });
    return job;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const failed: DownloadJobRecord = {
      id: `dl-${crypto.randomUUID().slice(0, 8)}`,
      url: rawUrl,
      targetRelativeDir: safeDir.relativePath,
      savedRelativePath: null,
      fileName: safeFileName,
      bytesDownloaded: 0,
      sha256: null,
      status: msg.includes('limitet') ? 'blocked_size' : 'failed',
      detail: `Letöltési hiba: ${msg}`,
      createdAt: new Date().toISOString(),
    };
    updateState((s) => {
      s.downloadJobs = [failed, ...(s.downloadJobs || [])].slice(0, 40);
    });
    throw new Error(failed.detail);
  } finally {
    clearTimeout(timer);
  }
}

function collectWorkspaceFiles(dirAbs: string, rootAbs: string, maxFiles = 600): string[] {
  const out: string[] = [];
  const walk = (current: string) => {
    if (out.length >= maxFiles) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (out.length >= maxFiles) break;
      if (EXCLUDED_DIRS.has(ent.name) || ent.name.startsWith('.playwright')) continue;
      const full = path.join(current, ent.name);
      const rel = path.relative(rootAbs, full).replace(/\\/g, '/');
      if (SENSITIVE_FILE_RE.test(rel)) continue;
      if (ent.isDirectory()) {
        walk(full);
      } else if (ent.isFile()) {
        out.push(full);
      }
    }
  };
  walk(dirAbs);
  return out;
}

/** F275: Workspace file search (filename + bounded content) */
export function searchWorkspaceFiles(input: {
  query: string;
  searchContent?: boolean;
  relativeDir?: string;
  maxResults?: number;
}): {
  scannedFiles: number;
  hits: WorkspaceFileSearchHit[];
} {
  const q = input.query.trim().toLowerCase();
  if (!q) throw new Error('Keresési kifejezés megadása kötelező.');

  const safe = resolveWorkspaceSafePath(input.relativeDir || '.');
  if (!fs.existsSync(safe.resolved)) {
    throw new Error(`A keresési mappa nem található: ${safe.relativePath}`);
  }
  const files = collectWorkspaceFiles(safe.resolved, safe.root, 650);
  const maxResults = Math.max(1, Math.min(100, Math.round(input.maxResults ?? 40)));
  const searchContent = input.searchContent !== false;
  const hits: WorkspaceFileSearchHit[] = [];

  for (const abs of files) {
    if (hits.length >= maxResults) break;
    const rel = path.relative(safe.root, abs).replace(/\\/g, '/');
    const nameMatch = rel.toLowerCase().includes(q);
    let contentMatch = false;
    let snippet: string | undefined;
    let sizeBytes = 0;

    try {
      const stat = fs.statSync(abs);
      sizeBytes = stat.size;
      if (searchContent && stat.size <= 180_000) {
        const ext = path.extname(abs).toLowerCase();
        if (
          [
            '',
            '.ts',
            '.tsx',
            '.js',
            '.json',
            '.md',
            '.txt',
            '.yml',
            '.yaml',
            '.css',
            '.html',
            '.sh',
          ].includes(ext)
        ) {
          const text = fs.readFileSync(abs, 'utf8');
          const idx = text.toLowerCase().indexOf(q);
          if (idx >= 0) {
            contentMatch = true;
            const start = Math.max(0, idx - 40);
            const end = Math.min(text.length, idx + q.length + 70);
            snippet = text.slice(start, end).replace(/\s+/g, ' ').trim();
          }
        }
      }
    } catch {
      // ignore unreadable file
    }

    if (nameMatch || contentMatch) {
      hits.push({
        relativePath: rel,
        sizeBytes,
        matchedBy: nameMatch && contentMatch ? 'both' : nameMatch ? 'name' : 'content',
        snippet,
      });
    }
  }

  return { scannedFiles: files.length, hits };
}

/** F276: SHA-256 duplicate file finder within workspace */
export function scanDuplicateWorkspaceFiles(input?: {
  relativeDir?: string;
  dryRun?: boolean;
}): DuplicateFileScanResult {
  const safe = resolveWorkspaceSafePath(input?.relativeDir || '.');
  if (!fs.existsSync(safe.resolved)) {
    throw new Error(`A mappa nem található: ${safe.relativePath}`);
  }
  const files = collectWorkspaceFiles(safe.resolved, safe.root, 500);
  const byHash = new Map<string, { sizeBytes: number; files: string[] }>();

  for (const abs of files) {
    try {
      const stat = fs.statSync(abs);
      if (stat.size === 0 || stat.size > 10 * 1024 * 1024) continue;
      const buf = fs.readFileSync(abs);
      const hash = crypto.createHash('sha256').update(buf).digest('hex');
      const rel = path.relative(safe.root, abs).replace(/\\/g, '/');
      const existing = byHash.get(hash);
      if (existing) {
        existing.files.push(rel);
      } else {
        byHash.set(hash, { sizeBytes: stat.size, files: [rel] });
      }
    } catch {
      // ignore unreadable file
    }
  }

  const duplicateGroups = Array.from(byHash.entries())
    .filter(([, g]) => g.files.length > 1)
    .map(([sha256, g]) => ({
      sha256,
      sizeBytes: g.sizeBytes,
      reclaimableBytes: g.sizeBytes * (g.files.length - 1),
      files: g.files,
    }))
    .sort((a, b) => b.reclaimableBytes - a.reclaimableBytes);

  return {
    scannedRoot: safe.relativePath,
    totalFilesScanned: files.length,
    duplicateGroups,
    dryRun: input?.dryRun !== false,
    scannedAt: new Date().toISOString(),
  };
}

/** F277: Folder watcher rules (new file -> action) */
export function upsertFolderWatchRule(input: {
  name: string;
  watchRelativeDir: string;
  filenameGlob: string;
  actionKind: FolderWatchRule['actionKind'];
}): FolderWatchRule {
  const name = input.name.trim();
  if (!name) throw new Error('Megfigyelési szabály neve kötelező.');
  const safeDir = resolveWorkspaceSafePath(input.watchRelativeDir || 'data');
  const rule: FolderWatchRule = {
    id: `fwatch-${crypto.randomUUID().slice(0, 8)}`,
    name,
    watchRelativeDir: safeDir.relativePath,
    filenameGlob: (input.filenameGlob || '*').trim() || '*',
    actionKind: input.actionKind || 'notify',
    enabled: true,
    matchesCount: 0,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.folderWatchRules = [rule, ...(s.folderWatchRules || [])].slice(0, 40);
  });
  return rule;
}

function globMatches(pattern: string, filename: string): boolean {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`, 'i').test(filename);
}

export function evaluateFolderWatchEvent(input: { relativeFilePath: string }): {
  matchedRules: FolderWatchRule[];
  actionsTaken: string[];
} {
  const safe = resolveWorkspaceSafePath(input.relativeFilePath);
  const fileDir = path.posix.dirname(safe.relativePath);
  const baseName = path.posix.basename(safe.relativePath);
  const st = getState();
  const matchedIds: string[] = [];
  const actionsTaken: string[] = [];

  for (const rule of st.folderWatchRules || []) {
    if (!rule.enabled) continue;
    const dirMatch =
      rule.watchRelativeDir === '.' ||
      safe.relativePath.startsWith(`${rule.watchRelativeDir}/`) ||
      fileDir === rule.watchRelativeDir;
    if (dirMatch && globMatches(rule.filenameGlob, baseName)) {
      matchedIds.push(rule.id);
      actionsTaken.push(`[${rule.actionKind}] ${rule.name} <- ${safe.relativePath}`);
    }
  }

  if (matchedIds.length > 0) {
    const now = new Date().toISOString();
    updateState((s) => {
      for (const r of s.folderWatchRules || []) {
        if (matchedIds.includes(r.id)) {
          r.matchesCount += 1;
          r.lastTriggeredFile = safe.relativePath;
          r.lastTriggeredAt = now;
        }
      }
    });
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'folder-watcher',
      sourceAgentName: 'Mappa-megfigyelő',
      message: `Új fájl szabály-találat (${matchedIds.length} db): ${actionsTaken.join('; ')}`,
      verifiedExecution: true,
    });
  }

  return {
    matchedRules: (getState().folderWatchRules || []).filter((r) => matchedIds.includes(r.id)),
    actionsTaken,
  };
}

/** F279: Local image upload processing (format/dimensions, JPEG APP1 EXIF strip, caption) */
function stripJpegExifApp1(buf: Buffer): { strippedBuffer: Buffer; stripped: boolean } {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return { strippedBuffer: buf, stripped: false };
  }
  const chunks: Buffer[] = [buf.subarray(0, 2)];
  let pos = 2;
  let stripped = false;
  while (pos + 4 <= buf.length) {
    if (buf[pos] !== 0xff) {
      chunks.push(buf.subarray(pos));
      break;
    }
    const marker = buf[pos + 1];
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(buf.subarray(pos));
      break;
    }
    const segLen = buf.readUInt16BE(pos + 2);
    if (segLen < 2 || pos + 2 + segLen > buf.length) {
      chunks.push(buf.subarray(pos));
      break;
    }
    if (marker === 0xe1) {
      stripped = true;
    } else {
      chunks.push(buf.subarray(pos, pos + 2 + segLen));
    }
    pos += 2 + segLen;
  }
  return { strippedBuffer: Buffer.concat(chunks), stripped };
}

function inspectImageDimensions(
  buf: Buffer,
  fileName: string
): {
  format: ImageProcessResult['format'];
  width: number | null;
  height: number | null;
} {
  if (
    buf.length >= 24 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { format: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let pos = 2;
    while (pos + 9 < buf.length) {
      if (buf[pos] !== 0xff) break;
      const marker = buf[pos + 1];
      const len = buf.readUInt16BE(pos + 2);
      if (marker === 0xc0 || marker === 0xc2) {
        return {
          format: 'jpeg',
          height: buf.readUInt16BE(pos + 5),
          width: buf.readUInt16BE(pos + 7),
        };
      }
      if (len < 2) break;
      pos += 2 + len;
    }
    return { format: 'jpeg', width: null, height: null };
  }
  const textHead = buf.subarray(0, 512).toString('utf8');
  if (textHead.includes('<svg') || fileName.toLowerCase().endsWith('.svg')) {
    const wMatch = textHead.match(/\bwidth="(\d+)/i);
    const hMatch = textHead.match(/\bheight="(\d+)/i);
    return {
      format: 'svg',
      width: wMatch ? Number(wMatch[1]) : 256,
      height: hMatch ? Number(hMatch[1]) : 256,
    };
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { format: 'webp', width: null, height: null };
  }
  return { format: 'unknown', width: null, height: null };
}

export function processUploadedImage(input: {
  fileName: string;
  dataBase64: string;
  captionHint?: string;
  saveToWorkspace?: boolean;
}): ImageProcessResult {
  const safeName = (input.fileName.trim() || 'upload.png')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);
  const rawBuf = Buffer.from(input.dataBase64.replace(/^data:[^;]+;base64,/, ''), 'base64');
  if (rawBuf.byteLength === 0) throw new Error('Üres vagy érvénytelen képadat.');
  if (rawBuf.byteLength > 8 * 1024 * 1024)
    throw new Error('A feltöltött kép meghaladja a 8 MB-os limitet.');

  const dims = inspectImageDimensions(rawBuf, safeName);
  let processedBuf: Buffer = Buffer.from(rawBuf);
  let exifStripped = false;
  if (dims.format === 'jpeg') {
    const stripped = stripJpegExifApp1(rawBuf);
    processedBuf = stripped.strippedBuffer;
    exifStripped = stripped.stripped;
  } else if (dims.format === 'svg') {
    const cleaned = rawBuf.toString('utf8').replace(/<script[\s\S]*?<\/script>/gi, '');
    processedBuf = Buffer.from(cleaned, 'utf8');
    exifStripped = true;
  }

  let savedRelativePath: string | null = null;
  if (input.saveToWorkspace) {
    const relTarget = path.posix.join('data/processed-images', `${Date.now()}-${safeName}`);
    const safeTarget = resolveWorkspaceSafePath(relTarget);
    fs.mkdirSync(path.dirname(safeTarget.resolved), { recursive: true });
    fs.writeFileSync(safeTarget.resolved, processedBuf);
    savedRelativePath = safeTarget.relativePath;
  }

  const dimLabel =
    dims.width && dims.height ? `${dims.width}×${dims.height} px` : 'ismeretlen méret';
  const captionSummary = input.captionHint?.trim()
    ? `${input.captionHint.trim()} (${dims.format.toUpperCase()}, ${dimLabel}, EXIF tisztítva=${exifStripped ? 'igen' : 'n/a'})`
    : `Helyi képfeldolgozás kész: ${safeName} (${dims.format.toUpperCase()}, ${dimLabel}, ${processedBuf.byteLength} B).`;

  const result: ImageProcessResult = {
    id: `imgp-${crypto.randomUUID().slice(0, 8)}`,
    fileName: safeName,
    format: dims.format,
    width: dims.width,
    height: dims.height,
    originalBytes: rawBuf.byteLength,
    processedBytes: processedBuf.byteLength,
    exifMetadataStripped: exifStripped,
    captionSummary,
    savedRelativePath,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.imageProcessResults = [result, ...(s.imageProcessResults || [])].slice(0, 30);
  });
  return result;
}

/** F280: Downloadable report bundles (Markdown / JSON / XSS-escaped HTML) */
export function buildDownloadableReportBundle(input: {
  title: string;
  format: ReportBundleRecord['format'];
  sections?: string[];
  maskPii?: boolean;
}): ReportBundleRecord {
  const title = input.title.trim() || 'NovaSwarm Rendszer-jelentés';
  const sections =
    input.sections && input.sections.length > 0
      ? input.sections
      : ['system_summary', 'kanban', 'security_audit', 'usage_budget'];
  const st = getState();
  const now = new Date().toISOString();

  const payloadData = {
    title,
    generatedAt: now,
    instanceName: st.settings.instanceName,
    sections: {
      system_summary: {
        agentsCount: st.agents.length,
        activeKanban: st.kanban.filter((k) => !k.archived && k.status !== 'done').length,
        memoriesCount: st.memories.length,
        autonomyProfile: st.settings.fullAutonomyProfileEnabled
          ? 'full'
          : st.settings.fullAutonomousMode
            ? 'autonomous'
            : 'safe',
      },
      kanban: sections.includes('kanban')
        ? st.kanban
            .slice(0, 20)
            .map((k) => ({ id: k.id, title: k.title, status: k.status, priority: k.priority }))
        : undefined,
      security_audit: sections.includes('security_audit')
        ? {
            auditEntries: st.auditLogs.length,
            recentEvents: st.auditLogs.slice(-10).map((a) => ({
              type: a.type,
              agent: a.sourceAgentName,
              message: a.message,
              timestamp: a.timestamp,
            })),
          }
        : undefined,
      usage_budget: sections.includes('usage_budget')
        ? {
            dailySpendUsd: st.settings.dailySpendUsd,
            dailyLimitUsd: st.settings.dailyCostLimitUsd,
            totalProxyRequests: st.gatewayAnalytics.totalProxyRequests,
          }
        : undefined,
    },
  };

  let body = '';
  const ext = input.format === 'json' ? 'json' : input.format === 'html' ? 'html' : 'md';
  if (input.format === 'json') {
    body = JSON.stringify(payloadData, null, 2);
  } else if (input.format === 'html') {
    const safeTitle = escapeHtml(title);
    const mdRaw = JSON.stringify(payloadData, null, 2);
    body = `<!doctype html><html lang="hu"><head><meta charset="utf-8"><title>${safeTitle}</title><style>body{font-family:system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem;color:#0f172a}pre{background:#f8fafc;border:1px solid #e2e8f0;padding:1rem;border-radius:8px;overflow:auto}</style></head><body><h1>${safeTitle}</h1><p>Generálva: ${escapeHtml(now)} · Példány: ${escapeHtml(st.settings.instanceName)}</p><pre>${escapeHtml(mdRaw)}</pre></body></html>`;
  } else {
    body = [
      `# ${title}`,
      `- Dátum: ${now}`,
      `- Példány: ${st.settings.instanceName}`,
      `- Ágensek: ${st.agents.length} db | Aktív Kanban: ${payloadData.sections.system_summary.activeKanban} db | Memóriák: ${st.memories.length} db`,
      `- Napi költés: $${st.settings.dailySpendUsd.toFixed(4)} / $${st.settings.dailyCostLimitUsd.toFixed(2)}`,
      '',
      '## Utolsó Audit Naplóbejegyzések',
      ...st.auditLogs
        .slice(-8)
        .map((a) => `- [${a.timestamp}] **${a.sourceAgentName}**: ${a.message}`),
    ].join('\n');
  }

  if (input.maskPii !== false) {
    body = maskPersonalDataForExport(body).maskedText;
  }

  const sha256 = crypto.createHash('sha256').update(body, 'utf8').digest('hex');
  const fileName = `novaswarm-report-${Date.now()}.${ext}`;
  const record: ReportBundleRecord = {
    id: `repb-${crypto.randomUUID().slice(0, 8)}`,
    title,
    format: input.format,
    sectionsIncluded: sections,
    sizeBytes: Buffer.byteLength(body, 'utf8'),
    sha256,
    fileName,
    previewContent: body,
    createdAt: now,
  };

  updateState((s) => {
    s.reportBundles = [record, ...(s.reportBundles || [])].slice(0, 25);
  });
  return record;
}
