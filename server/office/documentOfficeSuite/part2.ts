import crypto from 'node:crypto';
import type {
  ArchivedDocumentItem,
  BarcodeQrRecord,
  DocSummaryDiffRecord,
  DocumentTemplateItem,
  FolderRuleConfig,
  LetterDraftRecord,
  NoteTemplateItem,
  PdfJobRecord,
} from '../../../shared/types';
import { getState, updateState } from '../../state/store';
import { computeEan13CheckDigit, escapeXml } from './part1';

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
