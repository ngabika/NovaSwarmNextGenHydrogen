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
} from '../../../shared/types';
import { maskPersonalDataForExport } from '../../office/documentOfficeSuite';
import {
  appendAuditLog,
  getNamedSecret,
  getState,
  setNamedSecret,
  updateState,
} from '../../state/store';
import { escapeHtml, resolveWorkspaceSafePath } from './part1';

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
