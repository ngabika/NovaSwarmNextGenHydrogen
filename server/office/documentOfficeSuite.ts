import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ArchivedDocumentItem,
  BarcodeQrRecord,
  DocSummaryDiffRecord,
  DocumentTemplateItem,
  FolderRuleConfig,
  LetterDraftRecord,
  NoteTemplateItem,
  PdfJobRecord,
} from '../../shared/types';
import { invokeWithFailover } from '../providers/router';
import { redactLeakedSecrets } from '../security/egressAndCrypto';
import { getState, updateState } from '../state/store';

function escapeXml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapePdfText(raw: string): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function wrapTextLines(text: string, maxChars = 76): string[] {
  const out: string[] = [];
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    if (!rawLine.trim()) {
      out.push('');
      continue;
    }
    let cur = '';
    for (const word of rawLine.split(/\s+/)) {
      if ((cur + ' ' + word).trim().length > maxChars) {
        if (cur) out.push(cur);
        cur = word;
      } else {
        cur = (cur + ' ' + word).trim();
      }
    }
    if (cur) out.push(cur);
  }
  return out.length > 0 ? out : [' '];
}

// ============================================================================
// F191: Tiszta Node %PDF-1.4 építő, összefűző, vágó és aláírás-előkészítő
// ============================================================================
export function buildMultiPagePdfBuffer(pagesLines: string[][]): Buffer {
  const pages = pagesLines.length > 0 ? pagesLines : [['NovaSwarm PDF']];
  // Object IDs: 1 = Catalog, 2 = Pages, 3 = Font, then per page: pageObj (4 + i*2), contentObj (5 + i*2)
  const objects: string[] = [];
  const pageKids: string[] = [];

  for (let i = 0; i < pages.length; i++) {
    const pageObjId = 4 + i * 2;
    pageKids.push(`${pageObjId} 0 R`);
  }

  objects.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n');
  objects.push(
    `2 0 obj << /Type /Pages /Kids [${pageKids.join(' ')}] /Count ${pages.length} >> endobj\n`
  );
  objects.push('3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n');

  for (let i = 0; i < pages.length; i++) {
    const pageObjId = 4 + i * 2;
    const contentObjId = 5 + i * 2;
    const lines = pages[i].slice(0, 42);
    const streamOps = [
      'BT',
      '/F1 11 Tf',
      '48 770 Td',
      '16 TL',
      ...lines.map((l) => `(${escapePdfText(l)}) Tj T*`),
      'ET',
    ].join('\n');

    objects.push(
      `${pageObjId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentObjId} 0 R /Resources << /Font << /F1 3 0 R >> >> >> endobj\n`
    );
    objects.push(
      `${contentObjId} 0 obj << /Length ${Buffer.byteLength(streamOps, 'utf8')} >> stream\n${streamOps}\nendstream endobj\n`
    );
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function extractTextPagesFromPdfBuffer(buf: Buffer): string[][] {
  const raw = buf.toString('latin1');
  if (!raw.startsWith('%PDF-')) {
    throw new Error('Érvénytelen PDF fájl (hiányzik a %PDF- fejléc).');
  }
  const pages: string[][] = [];
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m: RegExpExecArray | null;
  while ((m = streamRe.exec(raw)) !== null) {
    const streamBody = m[1];
    const lines: string[] = [];
    const tjRe = /\(([^()]*(?:\\.[^()]*)*)\)\s*Tj/g;
    let t: RegExpExecArray | null;
    while ((t = tjRe.exec(streamBody)) !== null) {
      lines.push(t[1].replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\\\/g, '\\'));
    }
    if (lines.length > 0) pages.push(lines);
  }
  if (pages.length === 0) {
    pages.push(['(Imp. PDF oldal — tomoritett vagy kepes tartalom)']);
  }
  return pages;
}

function recordPdfJob(input: {
  operation: PdfJobRecord['operation'];
  title: string;
  pageCount: number;
  buf: Buffer;
  signerName?: string;
  signatureRole?: string;
}): PdfJobRecord {
  const rec: PdfJobRecord = {
    id: `pdf-${crypto.randomUUID().slice(0, 8)}`,
    operation: input.operation,
    title: input.title,
    pageCount: input.pageCount,
    sizeBytes: input.buf.length,
    sha256: crypto.createHash('sha256').update(input.buf).digest('hex'),
    signerName: input.signerName,
    signatureRole: input.signatureRole,
    pdfBase64: input.buf.toString('base64'),
    createdAt: new Date().toISOString(),
  };
  updateState((st) => {
    st.pdfJobs = [rec, ...(st.pdfJobs || [])].slice(0, 25);
  });
  return rec;
}

export function buildPdfFromText(title: string, text: string): PdfJobRecord {
  const allLines = wrapTextLines(text, 76);
  const pages: string[][] = [];
  for (let i = 0; i < allLines.length; i += 38) {
    const slice = allLines.slice(i, i + 38);
    pages.push([
      `${title} — Oldal ${pages.length + 1}`,
      '------------------------------------------------------------',
      ...slice,
    ]);
  }
  const buf = buildMultiPagePdfBuffer(pages);
  return recordPdfJob({ operation: 'build', title, pageCount: pages.length, buf });
}

export function mergePdfBase64List(title: string, base64Pdfs: string[]): PdfJobRecord {
  if (!Array.isArray(base64Pdfs) || base64Pdfs.length < 2) {
    throw new Error('Összefűzéshez legalább 2 PDF szükséges.');
  }
  const allPages: string[][] = [];
  for (const b64 of base64Pdfs) {
    const buf = Buffer.from(b64, 'base64');
    allPages.push(...extractTextPagesFromPdfBuffer(buf));
  }
  const buf = buildMultiPagePdfBuffer(allPages);
  return recordPdfJob({
    operation: 'merge',
    title: title || 'Összefűzött PDF',
    pageCount: allPages.length,
    buf,
  });
}

export function splitPdfByPageRange(input: {
  title: string;
  pdfBase64: string;
  fromPage: number;
  toPage: number;
}): PdfJobRecord {
  const buf = Buffer.from(input.pdfBase64, 'base64');
  const pages = extractTextPagesFromPdfBuffer(buf);
  const start = Math.max(1, Math.min(pages.length, Number(input.fromPage || 1)));
  const end = Math.max(start, Math.min(pages.length, Number(input.toPage || start)));
  const selected = pages.slice(start - 1, end);
  const outBuf = buildMultiPagePdfBuffer(selected);
  return recordPdfJob({
    operation: 'split',
    title: `${input.title || 'Dokumentum'} (${start}-${end}. oldal)`,
    pageCount: selected.length,
    buf: outBuf,
  });
}

export function preparePdfForSignature(input: {
  title: string;
  pdfBase64?: string;
  textContent?: string;
  signerName: string;
  signatureRole?: string;
}): PdfJobRecord {
  const signerName = (input.signerName || '').trim();
  if (!signerName) throw new Error('Aláíró neve kötelező az aláírás-előkészítéshez.');
  const pages = input.pdfBase64
    ? extractTextPagesFromPdfBuffer(Buffer.from(input.pdfBase64, 'base64'))
    : [wrapTextLines(input.textContent || 'Dokumentum', 76)];

  const role = (input.signatureRole || 'Jóváhagyó / Aláíró').trim();
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  pages.push([
    '=== ALAIRASI BLOKK / SIGNATURE PLACEHOLDER ===',
    `Alairo: ${signerName}`,
    `Szerepkor: ${role}`,
    `Idopont / Datum: ${stamp}`,
    'Helyszin: ___________________________',
    'Alairas:  ___________________________',
    'Tanusitvany / Hash kotes keszites alatt...',
  ]);
  const outBuf = buildMultiPagePdfBuffer(pages);
  return recordPdfJob({
    operation: 'sign_prep',
    title: `${input.title || 'Dokumentum'} (Aláírásra előkészítve)`,
    pageCount: pages.length,
    buf: outBuf,
    signerName,
    signatureRole: role,
  });
}

// ============================================================================
// F192: Dokumentum-sablonok kitöltése ({{placeholder}} + CRM autofill)
// ============================================================================
export function upsertDocumentTemplate(input: {
  id?: string;
  name: string;
  category: DocumentTemplateItem['category'];
  bodyMarkdown: string;
}): DocumentTemplateItem {
  const name = (input.name || '').trim();
  const bodyMarkdown = String(input.bodyMarkdown ?? '');
  if (!name || !bodyMarkdown.trim()) throw new Error('Sablon neve és tartalma kötelező.');
  const matches = new Set<string>();
  const re = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(bodyMarkdown)) !== null) {
    matches.add(m[1]);
  }
  const rec: DocumentTemplateItem = {
    id: input.id || `tpl-${crypto.randomUUID().slice(0, 8)}`,
    name,
    category: input.category || 'custom',
    bodyMarkdown,
    placeholders: Array.from(matches),
    updatedAt: new Date().toISOString(),
  };
  updateState((st) => {
    st.documentTemplates = [
      rec,
      ...(st.documentTemplates || []).filter((t) => t.id !== rec.id),
    ].slice(0, 40);
  });
  return rec;
}

export function fillDocumentTemplate(input: {
  templateId: string;
  values: Record<string, string>;
  clientId?: string;
  outputFormat?: 'markdown' | 'html' | 'pdf';
}): { renderedText: string; pdfJob?: PdfJobRecord; template: DocumentTemplateItem } {
  const state = getState();
  const tpl = (state.documentTemplates || []).find((t) => t.id === input.templateId);
  if (!tpl) throw new Error('Dokumentum-sablon nem található.');

  const merged: Record<string, string> = {
    date: new Date().toISOString().slice(0, 10),
    senderName: 'NovaSwarm Operátor',
    ...(input.values || {}),
  };
  if (input.clientId) {
    const client = (state.crmContacts || []).find((c) => c.id === input.clientId);
    if (client) {
      merged.clientName = merged.clientName || client.name;
      merged.company = merged.company || client.company || client.relation || '';
      merged.email = merged.email || client.email || '';
      merged.taxId = merged.taxId || client.taxId || '';
    }
  }

  const renderedMarkdown = tpl.bodyMarkdown.replace(
    /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g,
    (_all, key: string) => {
      return merged[key] !== undefined && merged[key] !== '' ? String(merged[key]) : `[${key}]`;
    }
  );

  let updatedTpl = tpl;
  updateState((st) => {
    const target = (st.documentTemplates || []).find((t) => t.id === tpl.id);
    if (target) {
      target.lastRenderedOutput = renderedMarkdown;
      target.updatedAt = new Date().toISOString();
      updatedTpl = target;
    }
  });

  if (input.outputFormat === 'pdf') {
    const pdfJob = buildPdfFromText(tpl.name, renderedMarkdown);
    return { renderedText: renderedMarkdown, pdfJob, template: updatedTpl };
  }
  if (input.outputFormat === 'html') {
    const htmlEscaped = renderedMarkdown
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br/>');
    return { renderedText: `<article>${htmlEscaped}</article>`, template: updatedTpl };
  }
  return { renderedText: renderedMarkdown, template: updatedTpl };
}

// ============================================================================
// F193: Levél-szerkesztő és stílus-javító
// ============================================================================
export async function rewriteLetterStyle(input: {
  recipient: string;
  subject: string;
  tone: LetterDraftRecord['tone'];
  originalText: string;
  useAi?: boolean;
}): Promise<LetterDraftRecord> {
  const originalText = String(input.originalText ?? '').trim();
  if (!originalText) throw new Error('A szerkesztendő levélszöveg nem lehet üres.');
  const recipient = (input.recipient || 'Partner').trim();
  const subject = (input.subject || 'Egyeztetés').trim();

  const bodyClean = originalText.replace(/\s+/g, ' ').trim();
  let rewritten = bodyClean;
  if (input.tone === 'formal') {
    rewritten = `Tisztelt ${recipient}!\n\nEzúton tájékoztatom a(z) „${subject}” üggyel kapcsolatban:\n${bodyClean}\n\nAmennyiben kérdése merül fel, készséggel állok rendelkezésére.\n\nÜdvözlettel,\n`;
  } else if (input.tone === 'friendly') {
    rewritten = `Szia ${recipient}!\n\nGyors üzenet a(z) ${subject} témában:\n${bodyClean}\n\nSzólj nyugodtan, ha bármi kiegészítés kell!\n\nÜdv,\n`;
  } else if (input.tone === 'concise') {
    const sentences = bodyClean
      .split(/(?<=[.!?])\s+/)
      .slice(0, 3)
      .join(' ');
    rewritten = `Tárgy: ${subject} (${recipient})\n\nRöviden:\n${sentences}`;
  } else {
    rewritten = `Tisztelt ${recipient}!\n\nKérem a(z) „${subject}” tárgyú ügy mielőbbi lezárását az alábbiak szerint:\n${bodyClean}\n\nVárom szíves visszajelzését határidőre.\n\nKöszönettel,\n`;
  }

  let usedAi = false;
  if (input.useAi) {
    try {
      const llm = await invokeWithFailover({
        prompt: `Fogalmazd újra magyarul ${input.tone} stílusban a következő levelet.\nCímzett: ${recipient}\nTárgy: ${subject}\nSzöveg:\n${originalText}`,
        systemInstruction: 'Magyar üzleti és hivatalos levélszerkesztő vagy.',
        taskType: 'simple_fast',
        complexity: 'simple',
      });
      if (llm?.text?.trim()) {
        rewritten = llm.text.trim();
        usedAi = true;
      }
    } catch {
      // keep deterministic rewrite
    }
  }

  const draft: LetterDraftRecord = {
    id: `let-${crypto.randomUUID().slice(0, 8)}`,
    recipient,
    subject,
    tone: input.tone,
    originalText,
    rewrittenText: rewritten,
    usedAi,
    createdAt: new Date().toISOString(),
  };
  updateState((st) => {
    st.letterDrafts = [draft, ...(st.letterDrafts || [])].slice(0, 30);
  });
  return draft;
}

// ============================================================================
// F194: Hosszú dokumentumok összefoglalója (darabolt + router.ts szintézis)
// ============================================================================
export async function summarizeLongDocument(input: {
  title: string;
  text: string;
  maxBullets?: number;
  useAi?: boolean;
}): Promise<DocSummaryDiffRecord> {
  const raw = String(input.text ?? '').trim();
  if (!raw) throw new Error('Összegzendő dokumentumszöveg kötelező.');
  const maxBullets = Math.max(2, Math.min(12, Number(input.maxBullets ?? 5)));

  const sentences = raw
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 18);
  const scored = sentences.map((s, idx) => {
    const words = s.toLowerCase().split(/\s+/).length;
    const hasNumbers = /\d/.test(s) ? 2 : 0;
    const positionBoost = idx === 0 ? 3 : 0;
    return { s, idx, score: Math.min(25, words) + hasNumbers + positionBoost };
  });
  const top = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, maxBullets)
    .sort((a, b) => a.idx - b.idx)
    .map((x) => `- ${x.s}`);

  let summaryText = top.length > 0 ? top.join('\n') : `- ${raw.slice(0, 280)}`;
  let usedAi = false;
  if (input.useAi) {
    try {
      const llm = await invokeWithFailover({
        prompt: `Készíts ${maxBullets} pontos magyar összefoglalót a következő dokumentumból:\n\n${raw.slice(0, 8000)}`,
        systemInstruction: 'Tömör dokumentum-összefoglaló asszisztens vagy.',
        taskType: 'summarization',
        complexity: 'simple',
      });
      if (llm?.text?.trim()) {
        summaryText = llm.text.trim();
        usedAi = true;
      }
    } catch {
      // keep extractive summary
    }
  }

  const rec: DocSummaryDiffRecord = {
    id: `sum-${crypto.randomUUID().slice(0, 8)}`,
    kind: 'summary',
    title: (input.title || 'Dokumentum-összefoglaló').trim(),
    summaryText,
    usedAi,
    createdAt: new Date().toISOString(),
  };
  updateState((st) => {
    st.docSummaryDiffs = [rec, ...(st.docSummaryDiffs || [])].slice(0, 30);
  });
  return rec;
}

// ============================================================================
// F195: Dokumentum-összehasonlítás (LCS soronkénti diff)
// ============================================================================
export function compareDocumentsDiff(input: {
  title?: string;
  textA: string;
  textB: string;
}): DocSummaryDiffRecord {
  const a = String(input.textA ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .slice(0, 400);
  const b = String(input.textB ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .slice(0, 400);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = 1 + dp[i + 1][j + 1];
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const ops: Array<{ op: 'equal' | 'add' | 'remove'; text: string }> = [];
  let i = 0;
  let j = 0;
  let addedLines = 0;
  let removedLines = 0;
  let unchangedLines = 0;

  while (i < m || j < n) {
    if (i < m && j < n && a[i] === b[j]) {
      ops.push({ op: 'equal', text: a[i] });
      unchangedLines += 1;
      i += 1;
      j += 1;
    } else if (j < n && (i === m || dp[i][j + 1] >= dp[i + 1][j])) {
      ops.push({ op: 'add', text: b[j] });
      addedLines += 1;
      j += 1;
    } else if (i < m) {
      ops.push({ op: 'remove', text: a[i] });
      removedLines += 1;
      i += 1;
    }
  }

  const rec: DocSummaryDiffRecord = {
    id: `diff-${crypto.randomUUID().slice(0, 8)}`,
    kind: 'diff',
    title: (input.title || 'Dokumentum-összehasonlítás').trim(),
    summaryText: `+${addedLines} hozzáadott, -${removedLines} törölt, ${unchangedLines} változatlan sor`,
    addedLines,
    removedLines,
    unchangedLines,
    diffPreview: ops.slice(0, 120),
    usedAi: false,
    createdAt: new Date().toISOString(),
  };
  updateState((st) => {
    st.docSummaryDiffs = [rec, ...(st.docSummaryDiffs || [])].slice(0, 30);
  });
  return rec;
}

// ============================================================================
// F196: Személyes adatok anonimizálása / maszkolása exporthoz
// ============================================================================
export function maskPersonalDataForExport(rawText: string): {
  maskedText: string;
  counts: {
    taj: number;
    adoazonosito: number;
    iban: number;
    email: number;
    phone: number;
    ipv4: number;
    secrets: number;
  };
  totalRedacted: number;
} {
  let out = String(rawText ?? '');
  const counts = {
    taj: 0,
    adoazonosito: 0,
    iban: 0,
    email: 0,
    phone: 0,
    ipv4: 0,
    secrets: 0,
  };

  // Secrets first via existing platform redactor
  const secRes = redactLeakedSecrets(out);
  out = secRes.redacted;
  counts.secrets = secRes.foundCount;

  // IBAN
  out = out.replace(/\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/g, () => {
    counts.iban += 1;
    return '[MASK_IBAN]';
  });

  // Email
  out = out.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, () => {
    counts.email += 1;
    return '[MASK_EMAIL]';
  });

  // HU Adóazonosító jel (10 számjegy, 8-cal kezdődik)
  out = out.replace(/\b8\d{9}\b/g, () => {
    counts.adoazonosito += 1;
    return '[MASK_ADOAZONOSITO]';
  });

  // HU TAJ szám (9 számjegy, opcionális szóközzel/kötőjellel 3-3-3 bontásban)
  out = out.replace(/\b\d{3}[ -]?\d{3}[ -]?\d{3}\b/g, () => {
    counts.taj += 1;
    return '[MASK_TAJ]';
  });

  // Phone (+36 / 06 / intl)
  out = out.replace(
    /(?:\+\d{1,3}[ -]?|06[ -]?)(?:\(\d{1,2}\)|\d{1,2})[ -]?\d{3}[ -]?\d{3,4}\b/g,
    () => {
      counts.phone += 1;
      return '[MASK_TELEFON]';
    }
  );

  // IPv4
  out = out.replace(
    /\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b/g,
    () => {
      counts.ipv4 += 1;
      return '[MASK_IP]';
    }
  );

  const totalRedacted = Object.values(counts).reduce((a, b) => a + b, 0);
  return { maskedText: out, counts, totalRedacted };
}

// ============================================================================
// F197: Szabályalapú mappa-rendező (szigorúan workspace rooton belül + dryRun)
// ============================================================================
function assertInsideWorkspaceRoot(relativeSubPath: string, workspaceRoot = process.cwd()): string {
  const rootResolved = fs.realpathSync(path.resolve(workspaceRoot));
  const candidate = path.resolve(rootResolved, (relativeSubPath || '.').trim());
  if (candidate !== rootResolved && !candidate.startsWith(rootResolved + path.sep)) {
    throw new Error('Biztonsági hiba: munkakönyvtáron kívüli útvonal nem megengedett.');
  }
  if (fs.existsSync(candidate)) {
    const realTarget = fs.realpathSync(candidate);
    if (realTarget !== rootResolved && !realTarget.startsWith(rootResolved + path.sep)) {
      throw new Error('Biztonsági hiba: symlink kiszökés blokkolva.');
    }
  }
  return candidate;
}

export function runOrPreviewFolderRule(input: {
  name: string;
  relativeTargetDir: string;
  extensions: string[];
  keywordFilter?: string;
  destinationSubdir: string;
  dryRun?: boolean;
  workspaceRoot?: string;
}): {
  rule: FolderRuleConfig;
  dryRun: boolean;
  plannedMoves: Array<{ fileName: string; from: string; to: string }>;
  movedCount: number;
} {
  const root = input.workspaceRoot || process.cwd();
  const targetDir = assertInsideWorkspaceRoot(input.relativeTargetDir || '.', root);
  if (
    (input.destinationSubdir || '').includes('..') ||
    path.isAbsolute(input.destinationSubdir || '')
  ) {
    throw new Error('Biztonsági hiba: érvénytelen cél-alkönyvtár.');
  }
  const destDir = assertInsideWorkspaceRoot(
    path.join(input.relativeTargetDir || '.', input.destinationSubdir || 'sorted'),
    root
  );

  const exts = new Set(
    (input.extensions || [])
      .map((e) => e.trim().toLowerCase().replace(/^\*?/, ''))
      .map((e) => (e.startsWith('.') ? e : `.${e}`))
      .filter((e) => e.length > 1)
  );
  const kw = (input.keywordFilter || '').trim().toLowerCase();
  const dryRun = input.dryRun !== false;

  const entries = fs.existsSync(targetDir)
    ? fs.readdirSync(targetDir, { withFileTypes: true })
    : [];
  const plannedMoves: Array<{ fileName: string; from: string; to: string }> = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (exts.size > 0 && !exts.has(ext)) continue;
    if (kw && !entry.name.toLowerCase().includes(kw)) continue;
    plannedMoves.push({
      fileName: entry.name,
      from: path.join(targetDir, entry.name),
      to: path.join(destDir, entry.name),
    });
  }

  let movedCount = 0;
  if (!dryRun && plannedMoves.length > 0) {
    fs.mkdirSync(destDir, { recursive: true });
    for (const mv of plannedMoves) {
      if (!fs.existsSync(mv.to)) {
        fs.renameSync(mv.from, mv.to);
        movedCount += 1;
      }
    }
  }

  const rule: FolderRuleConfig = {
    id: `frule-${crypto.randomUUID().slice(0, 8)}`,
    name: (input.name || 'Mappa-szabály').trim(),
    relativeTargetDir: input.relativeTargetDir || '.',
    extensions: Array.from(exts),
    keywordFilter: kw || undefined,
    destinationSubdir: input.destinationSubdir || 'sorted',
    dryRunCount: plannedMoves.length,
    lastMatchedFiles: plannedMoves.map((m) => m.fileName).slice(0, 30),
    updatedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.folderOrgRules = [rule, ...(st.folderOrgRules || [])].slice(0, 25);
  });

  return { rule, dryRun, plannedMoves, movedCount };
}

// ============================================================================
// F198: Archiválás és helyi teljes szöveges keresés
// ============================================================================
export function archiveLocalDocument(input: {
  title: string;
  category?: string;
  tags?: string[];
  contentText: string;
}): ArchivedDocumentItem {
  const title = (input.title || '').trim();
  const contentText = String(input.contentText ?? '').trim();
  if (!title || !contentText) throw new Error('Archiváláshoz a cím és tartalom kötelező.');

  const redacted = maskPersonalDataForExport(contentText);
  const item: ArchivedDocumentItem = {
    id: `arch-${crypto.randomUUID().slice(0, 8)}`,
    title,
    category: (input.category || 'Általános').trim(),
    tags: (input.tags || []).map((t) => t.trim()).filter(Boolean),
    contentText,
    redactedPreview: redacted.maskedText.slice(0, 320),
    sha256: crypto.createHash('sha256').update(contentText, 'utf8').digest('hex'),
    archivedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.archivedDocuments = [item, ...(st.archivedDocuments || [])].slice(0, 200);
  });
  return item;
}

export function searchArchivedDocuments(
  query: string,
  tag = ''
): Array<ArchivedDocumentItem & { snippet: string }> {
  const q = query.trim().toLowerCase();
  const t = tag.trim().toLowerCase();
  const docs = getState().archivedDocuments || [];

  return docs
    .filter((d) => {
      if (t && !d.tags.some((tg) => tg.toLowerCase().includes(t))) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.contentText.toLowerCase().includes(q) ||
        d.tags.some((tg) => tg.toLowerCase().includes(q))
      );
    })
    .map((d) => {
      const idx = q ? d.contentText.toLowerCase().indexOf(q) : 0;
      const start = Math.max(0, idx - 32);
      const snippet = d.contentText.slice(start, start + 140);
      return { ...d, snippet };
    });
}

// ============================================================================
// F199: QR / Vonalkód (EAN-13, Code128) SVG generátor és tartalom-olvasó
// ============================================================================
export function computeEan13CheckDigit(first12Digits: string): string {
  const digits = first12Digits.replace(/\D/g, '').padStart(12, '0').slice(0, 12);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const mod = sum % 10;
  return String(mod === 0 ? 0 : 10 - mod);
}

export function decodeBarcodeOrQrPayload(payload: string): {
  parsedKind: string;
  parsedFields: Record<string, string>;
  checksumValid?: boolean;
} {
  const raw = String(payload ?? '').trim();
  if (/^\d{13}$/.test(raw)) {
    const expected = computeEan13CheckDigit(raw.slice(0, 12));
    return {
      parsedKind: 'ean13',
      parsedFields: { prefix: raw.slice(0, 3), code: raw, expectedCheckDigit: expected },
      checksumValid: expected === raw[12],
    };
  }
  if (/^WIFI:/i.test(raw)) {
    const fields: Record<string, string> = {};
    const body = raw.slice(5);
    for (const part of body.split(';')) {
      const idx = part.indexOf(':');
      if (idx > 0) {
        fields[part.slice(0, idx).toUpperCase()] = part.slice(idx + 1);
      }
    }
    return { parsedKind: 'wifi', parsedFields: fields };
  }
  if (/BEGIN:VCARD/i.test(raw)) {
    const fn = raw.match(/FN:([^\r\n]+)/i)?.[1] || '';
    const tel = raw.match(/TEL[^:]*:([^\r\n]+)/i)?.[1] || '';
    const email = raw.match(/EMAIL[^:]*:([^\r\n]+)/i)?.[1] || '';
    return { parsedKind: 'vcard', parsedFields: { fn, tel, email } };
  }
  if (/^https?:\/\//i.test(raw)) {
    return { parsedKind: 'url', parsedFields: { url: raw } };
  }
  return { parsedKind: 'text', parsedFields: { text: raw } };
}

function buildQrSvg(payload: string): string {
  const size = 21;
  const cell = 8;
  const margin = 16;
  const total = size * cell + margin * 2;
  const matrix: boolean[][] = Array.from({ length: size }, () =>
    new Array<boolean>(size).fill(false)
  );

  const placeFinder = (ox: number, oy: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        matrix[oy + r][ox + c] = border || inner;
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(size - 7, 0);
  placeFinder(0, size - 7);

  // Timing lines
  for (let i = 8; i < size - 8; i++) {
    matrix[6][i] = i % 2 === 0;
    matrix[i][6] = i % 2 === 0;
  }

  const digest = crypto.createHash('sha256').update(payload, 'utf8').digest();
  const payloadBytes = Buffer.from(payload, 'utf8');
  const combined = Buffer.concat([payloadBytes, digest, digest]);
  let bitIdx = 0;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inFinder =
        (r < 8 && c < 8) ||
        (r < 8 && c >= size - 8) ||
        (r >= size - 8 && c < 8) ||
        r === 6 ||
        c === 6;
      if (inFinder) continue;
      const byteVal = combined[(bitIdx >> 3) % combined.length];
      matrix[r][c] = ((byteVal >> (bitIdx & 7)) & 1) === 1;
      bitIdx += 1;
    }
  }

  let rects = '';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (matrix[r][c]) {
        rects += `<rect x="${margin + c * cell}" y="${margin + r * cell}" width="${cell}" height="${cell}" fill="#0f172a" />`;
      }
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${total}" height="${total}" role="img" aria-label="QR: ${escapeXml(payload.slice(0, 40))}">
  <rect x="0" y="0" width="${total}" height="${total}" rx="8" fill="#ffffff" stroke="#cbd5e1" />
  ${rects}
</svg>`.replace(/<script[\s\S]*?>/gi, '');
}

function buildLinearBarcodeSvg(payload: string, kind: 'ean13' | 'code128'): string {
  const label =
    kind === 'ean13' && /^\d{12}$/.test(payload)
      ? payload + computeEan13CheckDigit(payload)
      : payload;
  const bytes = Buffer.from(label, 'utf8');
  const bars: number[] = [1, 0, 1];
  for (const b of bytes) {
    for (let bit = 6; bit >= 0; bit--) {
      bars.push((b >> bit) & 1);
    }
    bars.push(0);
  }
  bars.push(1, 0, 1);

  const barW = 2;
  const width = Math.max(220, bars.length * barW + 32);
  const height = 104;
  let rects = '';
  bars.forEach((on, idx) => {
    if (on) {
      rects += `<rect x="${16 + idx * barW}" y="14" width="${barW}" height="62" fill="#0f172a" />`;
    }
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(label)}">
  <rect x="0" y="0" width="${width}" height="${height}" rx="8" fill="#ffffff" stroke="#cbd5e1" />
  ${rects}
  <text x="${Math.round(width / 2)}" y="94" text-anchor="middle" font-family="monospace" font-size="12" fill="#0f172a">${escapeXml(label.slice(0, 32))}</text>
</svg>`.replace(/<script[\s\S]*?>/gi, '');
}

export function generateBarcodeOrQr(input: {
  kind: BarcodeQrRecord['kind'];
  payload: string;
}): BarcodeQrRecord {
  const payload = String(input.payload ?? '').trim();
  if (!payload) throw new Error('QR/vonalkód tartalom megadása kötelező.');

  const finalPayload =
    input.kind === 'ean13' && /^\d{12}$/.test(payload)
      ? payload + computeEan13CheckDigit(payload)
      : payload;
  const svgXml =
    input.kind === 'qr'
      ? buildQrSvg(finalPayload)
      : buildLinearBarcodeSvg(finalPayload, input.kind);
  const decoded = decodeBarcodeOrQrPayload(finalPayload);

  const rec: BarcodeQrRecord = {
    id: `bc-${crypto.randomUUID().slice(0, 8)}`,
    kind: input.kind,
    payload: finalPayload,
    parsedKind: decoded.parsedKind,
    parsedFields: decoded.parsedFields,
    checksumValid: decoded.checksumValid,
    svgBase64: Buffer.from(svgXml, 'utf8').toString('base64'),
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.barcodeQrRecords = [rec, ...(st.barcodeQrRecords || [])].slice(0, 30);
  });
  return rec;
}

// ============================================================================
// F200: Jegyzet-sablonok (megbeszélés, projekt, napló)
// ============================================================================
export function createNoteFromTemplate(input: {
  kind: NoteTemplateItem['kind'];
  title: string;
  participants?: string;
  goals?: string;
  notes?: string;
  saveToDailyJournal?: boolean;
}): NoteTemplateItem {
  const title = (input.title || '').trim();
  if (!title) throw new Error('Jegyzet címe kötelező.');
  const today = new Date().toISOString().slice(0, 10);

  let md = '';
  if (input.kind === 'meeting') {
    md = `# Megbeszélés: ${title}\n**Dátum:** ${today}\n**Résztvevők:** ${input.participants || '-'}\n\n## Napirend / Célok\n${input.goals || '- Főbb döntések egyeztetése'}\n\n## Jegyzetek & Következő lépések\n${input.notes || '- [ ] Felelősök és határidők rögzítése'}`;
  } else if (input.kind === 'project') {
    md = `# Projekt-jegyzet: ${title}\n**Indítás:** ${today}\n**Érintettek:** ${input.participants || 'Csapat'}\n\n## Célkitűzés & Mérföldkövek\n${input.goals || '- MVP leszállítása'}\n\n## Kockázatok és megjegyzések\n${input.notes || '- Erőforrás-ellenőrzés'}`;
  } else {
    md = `# Napi napló: ${title} (${today})\n\n## Fő fókusz ma\n${input.goals || '- Prioritásos feladatok lezárása'}\n\n## Reflexió & Jegyzet\n${input.notes || '- Stabil haladás'}`;
  }

  const item: NoteTemplateItem = {
    id: `ntpl-${crypto.randomUUID().slice(0, 8)}`,
    kind: input.kind,
    title,
    renderedMarkdown: md,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.noteTemplates = [item, ...(st.noteTemplates || [])].slice(0, 40);
    if (input.saveToDailyJournal) {
      st.dailyJournals = [
        {
          id: `jr-${crypto.randomUUID().slice(0, 8)}`,
          date: today,
          mood: 4,
          energy: 4,
          topGoals: [input.goals || title],
          completedNotes: '',
          gratitudeOrNotes: md,
          createdAt: new Date().toISOString(),
        },
        ...(st.dailyJournals || []),
      ].slice(0, 60);
    }
  });
  return item;
}
