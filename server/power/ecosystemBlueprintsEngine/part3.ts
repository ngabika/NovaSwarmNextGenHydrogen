import crypto from 'node:crypto';
import type {
  AgentHandoffTask,
  AgentPersonaProfile,
  ArchitectureBlueprint,
  CodeSnippetVaultItem,
  CommunicationDraft,
  DecisionMatrixRun,
  GlossaryTermItem,
  HierarchicalGoalNode,
  IncidentPlaybook,
  MeetingBriefRecord,
  OmniCapabilityEntry,
  ReadingDigestItem,
  RedTeamCritique,
  ScenarioSimulation,
  SmartChecklistTemplate,
  StudyPlanItem,
  TimeBlockSlot,
  UserContextProfile,
  VerifiedFactItem,
  WellnessCheckinItem,
  WritingStyleSample,
} from '../../../shared/types';
import { appendAuditLog, getState, updateState } from '../../state/store';
import { createDefaultSmartChecklists } from './part1';

export function runDevConverters(
  mode: 'json_to_ts' | 'csv_to_markdown' | 'jwt_decode' | 'env_mask',
  payload: string
): { output: string } {
  const raw = payload.trim();
  if (!raw) throw new Error('Bemeneti adat megadása kötelező.');

  if (mode === 'json_to_ts') {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
      throw new Error('JSON objektum ({...}) szükséges a TypeScript interfész generálásához.');
    }
    const fields = Object.entries(obj).map(([k, v]) => {
      const t = Array.isArray(v) ? 'unknown[]' : v === null ? 'null' : typeof v;
      return `  ${k}: ${t};`;
    });
    return { output: `export interface GeneratedModel {\n${fields.join('\n')}\n}` };
  }

  if (mode === 'csv_to_markdown') {
    const rows = raw.split('\n').map((l) => l.split(/[,;]/).map((c) => c.trim()));
    if (rows.length === 0) return { output: '' };
    const header = `| ${rows[0].join(' | ')} |`;
    const sep = `| ${rows[0].map(() => '---').join(' | ')} |`;
    const body = rows.slice(1).map((r) => `| ${r.join(' | ')} |`);
    return { output: [header, sep, ...body].join('\n') };
  }

  if (mode === 'jwt_decode') {
    const parts = raw.split('.');
    if (parts.length < 2)
      throw new Error('Érvénytelen JWT token formátum (header.payload.sig szükséges).');
    const b64 = (s: string) =>
      Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    const header = JSON.parse(b64(parts[0]));
    const body = JSON.parse(b64(parts[1]));
    return { output: JSON.stringify({ header, payload: body }, null, 2) };
  }

  // env_mask -> .env.example
  const maskedLines = raw.split('\n').map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) return line;
    const idx = line.indexOf('=');
    const key = line.slice(0, idx);
    return `${key}=`;
  });
  return { output: maskedLines.join('\n') };
}

/* ============================================================================
 * 6. Math, Statistics, Financial Engineering & Unit/Timezone Converter (Ú481–Ú505)
 * ============================================================================ */

export function analyzeNumericSeries(rawNumbers: string): {
  count: number;
  sum: number;
  mean: number;
  median: number;
  stdDev: number;
  min: number;
  max: number;
  p95: number;
  trendSlope: number;
  anomalies: Array<{ index: number; value: number; zScore: number }>;
} {
  const nums = rawNumbers
    .split(/[\s,;|\n]+/)
    .map((x) => Number(x.replace(',', '.')))
    .filter((n) => Number.isFinite(n));
  if (nums.length < 2)
    throw new Error('Adj meg legalább 2 számot (vesszővel vagy szóközzel elválasztva).');

  const count = nums.length;
  const sum = Number(nums.reduce((a, b) => a + b, 0).toFixed(4));
  const mean = Number((sum / count).toFixed(4));
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(count / 2);
  const median = Number(
    (count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]).toFixed(4)
  );
  const variance = nums.reduce((a, v) => a + (v - mean) ** 2, 0) / count;
  const stdDev = Number(Math.sqrt(variance).toFixed(4));
  const p95Idx = Math.min(count - 1, Math.floor(0.95 * (count - 1)));
  const p95 = sorted[p95Idx];

  // Linear regression slope
  const xMean = (count - 1) / 2;
  let num = 0;
  let den = 0;
  for (let i = 0; i < count; i++) {
    num += (i - xMean) * (nums[i] - mean);
    den += (i - xMean) ** 2;
  }
  const trendSlope = den > 0 ? Number((num / den).toFixed(4)) : 0;

  const anomalies: Array<{ index: number; value: number; zScore: number }> = [];
  if (stdDev > 0) {
    nums.forEach((v, idx) => {
      const z = Math.abs((v - mean) / stdDev);
      if (z >= 2.0) anomalies.push({ index: idx, value: v, zScore: Number(z.toFixed(2)) });
    });
  }

  return {
    count,
    sum,
    mean,
    median,
    stdDev,
    min: sorted[0],
    max: sorted[count - 1],
    p95,
    trendSlope,
    anomalies,
  };
}

export function calculateFinancialModel(input: {
  mode: 'compound' | 'loan' | 'vat_hu';
  principal: number;
  annualRatePct?: number;
  years?: number;
  monthlyContribution?: number;
  vatRatePct?: number;
}): {
  summary: string;
  finalAmount: number;
  totalInterestOrTax: number;
  monthlyPaymentOrNet?: number;
} {
  const P = Math.max(0, Number(input.principal) || 0);
  if (input.mode === 'vat_hu') {
    const rate = Number(input.vatRatePct ?? 27) / 100;
    const net = Number((P / (1 + rate)).toFixed(2));
    const vatFromGross = Number((P - net).toFixed(2));
    const grossFromNet = Number((P * (1 + rate)).toFixed(2));
    return {
      summary: `Bruttó ${P.toLocaleString('hu-HU')} esetén Nettó: ${net.toLocaleString('hu-HU')} (ÁFA: ${vatFromGross.toLocaleString('hu-HU')}) | Ha nettó ${P.toLocaleString('hu-HU')} → Bruttó: ${grossFromNet.toLocaleString('hu-HU')}`,
      finalAmount: grossFromNet,
      totalInterestOrTax: vatFromGross,
      monthlyPaymentOrNet: net,
    };
  }

  const rAnnual = Math.max(0, Number(input.annualRatePct ?? 7)) / 100;
  const years = Math.max(1, Number(input.years ?? 10));
  const months = Math.round(years * 12);
  const rm = rAnnual / 12;

  if (input.mode === 'loan') {
    const payment =
      rm === 0 ? P / months : (P * (rm * (1 + rm) ** months)) / ((1 + rm) ** months - 1);
    const totalPaid = payment * months;
    return {
      summary: `Havi törlesztő: ${Math.round(payment).toLocaleString('hu-HU')} | Összes visszafizetés: ${Math.round(totalPaid).toLocaleString('hu-HU')}`,
      finalAmount: Math.round(totalPaid),
      totalInterestOrTax: Math.round(totalPaid - P),
      monthlyPaymentOrNet: Math.round(payment),
    };
  }

  // compound
  const monthlyAdd = Math.max(0, Number(input.monthlyContribution ?? 0));
  let bal = P;
  for (let i = 0; i < months; i++) {
    bal = bal * (1 + rm) + monthlyAdd;
  }
  const totalContributed = P + monthlyAdd * months;
  return {
    summary: `${years} év múlva várható tőke: ${Math.round(bal).toLocaleString('hu-HU')} (Befizetés: ${Math.round(totalContributed).toLocaleString('hu-HU')}, Hozam: ${Math.round(bal - totalContributed).toLocaleString('hu-HU')})`,
    finalAmount: Math.round(bal),
    totalInterestOrTax: Math.round(bal - totalContributed),
  };
}

export function convertUnitsAndTimezones(
  value: number,
  fromUnit: string,
  toUnit: string
): {
  result: number;
  formatted: string;
  worldClocks: Array<{ city: string; time: string }>;
} {
  const f = fromUnit.trim().toLowerCase();
  const t = toUnit.trim().toLowerCase();

  const factorsToBase: Record<string, { group: string; factor: number }> = {
    m: { group: 'len', factor: 1 },
    km: { group: 'len', factor: 1000 },
    cm: { group: 'len', factor: 0.01 },
    mi: { group: 'len', factor: 1609.344 },
    ft: { group: 'len', factor: 0.3048 },
    kg: { group: 'mass', factor: 1 },
    g: { group: 'mass', factor: 0.001 },
    lb: { group: 'mass', factor: 0.45359237 },
    b: { group: 'data', factor: 1 },
    kb: { group: 'data', factor: 1024 },
    mb: { group: 'data', factor: 1024 ** 2 },
    gb: { group: 'data', factor: 1024 ** 3 },
    tb: { group: 'data', factor: 1024 ** 4 },
    mbps: { group: 'net', factor: 1 },
    'mb/s': { group: 'net', factor: 8 },
    gbps: { group: 'net', factor: 1000 },
    kwh: { group: 'energy', factor: 1 },
    mj: { group: 'energy', factor: 1 / 3.6 },
  };

  let result = value;
  if ((f === 'c' || f === 'f' || f === 'k') && (t === 'c' || t === 'f' || t === 'k')) {
    const celsius = f === 'c' ? value : f === 'f' ? ((value - 32) * 5) / 9 : value - 273.15;
    result = t === 'c' ? celsius : t === 'f' ? (celsius * 9) / 5 + 32 : celsius + 273.15;
  } else {
    const ff = factorsToBase[f];
    const tf = factorsToBase[t];
    if (!ff || !tf || ff.group !== tf.group) {
      throw new Error(`Nem kompatibilis vagy ismeretlen mértékegységek: ${fromUnit} → ${toUnit}`);
    }
    result = (value * ff.factor) / tf.factor;
  }

  result = Number(result.toFixed(4));
  const now = new Date();
  const zones: Array<[string, string]> = [
    ['Budapest', 'Europe/Budapest'],
    ['London', 'Europe/London'],
    ['New York', 'America/New_York'],
    ['Tokyo', 'Asia/Tokyo'],
    ['UTC', 'UTC'],
  ];
  const worldClocks = zones.map(([city, tz]) => ({
    city,
    time: new Intl.DateTimeFormat('hu-HU', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
    }).format(now),
  }));

  return {
    result,
    formatted: `${value} ${fromUnit} = ${result} ${toUnit}`,
    worldClocks,
  };
}

/* ============================================================================
 * 7. Time-Blocking, Checklists, Wellness, Comms & Privacy Sanitizer (Ú506–Ú560)
 * ============================================================================ */

export function addTimeBlock(input: {
  date?: string;
  startHour: string;
  endHour: string;
  title: string;
  kind?: TimeBlockSlot['kind'];
}): { slot: TimeBlockSlot; conflicts: TimeBlockSlot[]; deepWorkMinutesToday: number } {
  const title = input.title.trim();
  if (!title) throw new Error('Az idősáv címe kötelező.');
  const date = input.date || new Date().toISOString().slice(0, 10);
  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const sMin = toMin(input.startHour);
  const eMin = toMin(input.endHour);
  if (eMin <= sMin) throw new Error('A befejezési időpont legyen későbbi a kezdésnél.');

  const slot: TimeBlockSlot = {
    id: `tb-${crypto.randomUUID().slice(0, 8)}`,
    date,
    startHour: input.startHour,
    endHour: input.endHour,
    title,
    kind: input.kind || 'deep_work',
  };

  let conflicts: TimeBlockSlot[] = [];
  let deepWorkMinutesToday = 0;

  updateState((s) => {
    const existingToday = (s.timeBlocks || []).filter((x) => x.date === date);
    conflicts = existingToday.filter((x) => {
      const xs = toMin(x.startHour);
      const xe = toMin(x.endHour);
      return Math.max(sMin, xs) < Math.min(eMin, xe);
    });
    const next = [slot, ...(s.timeBlocks || [])].slice(0, 60);
    s.timeBlocks = next;
    deepWorkMinutesToday = next
      .filter((x) => x.date === date && x.kind === 'deep_work')
      .reduce((acc, x) => acc + Math.max(0, toMin(x.endHour) - toMin(x.startHour)), 0);
  });

  return { slot, conflicts, deepWorkMinutesToday };
}

export function toggleChecklistItem(checklistId: string, itemId: string): SmartChecklistTemplate {
  let updated!: SmartChecklistTemplate;
  updateState((s) => {
    const base =
      s.smartChecklists && s.smartChecklists.length > 0
        ? s.smartChecklists
        : createDefaultSmartChecklists();
    const cl = base.find((c) => c.id === checklistId);
    if (!cl) throw new Error('Ellenőrzőlista nem található.');
    const it = cl.items.find((i) => i.id === itemId);
    if (!it) throw new Error('Lista elem nem található.');
    it.checked = !it.checked;
    s.smartChecklists = base;
    updated = { ...cl, items: [...cl.items] };
  });
  return updated;
}

export function logWellnessCheckin(input: {
  sleepHours: number;
  waterMl: number;
  energyScore: number;
  movementMinutes: number;
  note?: string;
}): WellnessCheckinItem {
  const item: WellnessCheckinItem = {
    id: `well-${crypto.randomUUID().slice(0, 8)}`,
    date: new Date().toISOString().slice(0, 10),
    sleepHours: Math.max(0, Math.min(24, Number(input.sleepHours) || 7)),
    waterMl: Math.max(0, Math.min(10000, Number(input.waterMl) || 2000)),
    energyScore: Math.max(1, Math.min(10, Number(input.energyScore) || 7)),
    movementMinutes: Math.max(0, Math.min(600, Number(input.movementMinutes) || 30)),
    note: input.note?.trim() || undefined,
  };
  updateState((s) => {
    s.wellnessLogs = [item, ...(s.wellnessLogs || [])].slice(0, 90);
  });
  return item;
}

export function generateCommunicationDraft(input: {
  purpose: string;
  tone?: CommunicationDraft['tone'];
  keyPoints?: string;
}): CommunicationDraft {
  const purpose = input.purpose.trim() || 'Egyeztetés';
  const tone = input.tone || 'formal';
  const pts = input.keyPoints?.trim() || 'A megbeszélt részletek és határidők megerősítése.';

  const subjects: Record<CommunicationDraft['tone'], string> = {
    formal: `Tárgy: ${purpose} — hivatalos megkeresés`,
    direct: `${purpose} — rövid egyeztetés`,
    empathetic: `Köszönet és egyeztetés: ${purpose}`,
    assertive: `Fontos visszajelzés és határidő: ${purpose}`,
  };

  const greetings: Record<CommunicationDraft['tone'], string> = {
    formal: 'Tisztelt Címzett!',
    direct: 'Szia,',
    empathetic: 'Kedves Partnerünk,',
    assertive: 'Tisztelt Érintett!',
  };

  const closings: Record<CommunicationDraft['tone'], string> = {
    formal: 'Tisztelettel és köszönettel,',
    direct: 'Köszi előre is, üdv:',
    empathetic: 'Minden jót és eredményes hetet kívánok!',
    assertive: 'Várom szíves megerősítését 2 munkanapon belül.',
  };

  const draft: CommunicationDraft = {
    id: `comm-${crypto.randomUUID().slice(0, 8)}`,
    purpose,
    tone,
    subject: subjects[tone],
    body: `${greetings[tone]}\n\n${purpose} kapcsán az alábbi fő pontokat szeretném megosztani:\n- ${pts}\n\n${closings[tone]}`,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.communicationDrafts = [draft, ...(s.communicationDrafts || [])].slice(0, 40);
  });
  return draft;
}

export function sanitizeSensitiveText(rawText: string): {
  sanitized: string;
  redactionsCount: number;
  categoriesFound: string[];
} {
  let out = rawText;
  let redactionsCount = 0;
  const categories = new Set<string>();

  const rules: Array<{ name: string; rx: RegExp; replacement: string }> = [
    {
      name: 'API Kulcs / Token',
      rx: /\b(sk-[a-zA-Z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,}|Bearer\s+[a-zA-Z0-9._-]{16,})\b/g,
      replacement: '[TITKOS_KULCS_MASZKOLVA]',
    },
    {
      name: 'Email cím',
      rx: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
      replacement: '[EMAIL_MASZKOLVA]',
    },
    {
      name: 'Telefonszám',
      rx: /(?:\+36|06|00\d{2})[\s-]?\d{1,2}[\s-]?\d{3}[\s-]?\d{3,4}/g,
      replacement: '[TELEFON_MASZKOLVA]',
    },
    { name: 'IPv4 Cím', rx: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, replacement: '[IP_MASZKOLVA]' },
    {
      name: 'Kártyaszám-minta',
      rx: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g,
      replacement: '[KÁRTYA_MASZKOLVA]',
    },
  ];

  for (const r of rules) {
    out = out.replace(r.rx, () => {
      redactionsCount++;
      categories.add(r.name);
      return r.replacement;
    });
  }

  return {
    sanitized: out,
    redactionsCount,
    categoriesFound: Array.from(categories),
  };
}

export function exportOmniExecutiveReportMarkdown(): {
  markdown: string;
  stats: Record<string, number>;
} {
  const s = getState();
  const goals = s.goalTrees || [];
  const matrices = s.decisionMatrixRuns || [];
  const meetings = s.meetingBriefs || [];
  const facts = s.factVault || [];

  const lines: string[] = [
    `# NovaSwarm Omni-Asszisztens Vezetői Riport (${new Date().toISOString().slice(0, 10)})`,
    `- **Aktív Persona**: ${s.settings.activePersonaId || 'alapértelmezett'} · **Kontextus**: ${s.settings.activeUserContextId || 'általános'}`,
    `- **Ténybank bejegyzések**: ${facts.length} · **Célfák**: ${goals.length} · **Döntési mátrixok**: ${matrices.length} · **Megbeszélések**: ${meetings.length}`,
  ];

  if (goals.length > 0) {
    lines.push('\n## Célfák Állapota');
    for (const g of goals.slice(0, 5)) {
      lines.push(`- **${g.title}** (${g.horizon}): ${g.progressPercent}% kész`);
    }
  }
  if (matrices.length > 0) {
    lines.push('\n## Legutóbbi Döntési Mátrixok');
    for (const dm of matrices.slice(0, 5)) {
      lines.push(`- **${dm.title}** → Győztes: **${dm.winnerName}** (+${dm.marginPercent}% előny)`);
    }
  }
  if (meetings.length > 0) {
    lines.push('\n## Megbeszélés Összefoglalók');
    for (const m of meetings.slice(0, 5)) {
      lines.push(`- **${m.title}**: ${m.summary}`);
    }
  }

  return {
    markdown: lines.join('\n'),
    stats: {
      facts: facts.length,
      goals: goals.length,
      matrices: matrices.length,
      meetings: meetings.length,
      snippets: (s.codeSnippets || []).length,
    },
  };
}
