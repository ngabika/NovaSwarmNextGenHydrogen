import crypto from 'node:crypto';
import dgram from 'node:dgram';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AutonomyRule,
  AutonomyRuleActionKind,
  AutonomyRuleTriggerKind,
  CountdownTimerItem,
  CurrencyRatesSnapshot,
  DailyTop3State,
  DecisionLogEntry,
  DropShareToken,
  FixedExpenseItem,
  FuelLogRecord,
  HostedMiniApp,
  LanPortScanResult,
  LentItemRecord,
  MediaBacklogItem,
  MedicationReminder,
  OperatingModeId,
  QuoteDeckItem,
  SavingsGoalItem,
  SmartReminder,
  TripPlanItem,
  WebhookReplayRecord,
} from '../../../shared/types';
import { constantTimeEqual } from '../../security/egressAndCrypto';
import { appendAuditLog, getState, updateState } from '../../state/store';
import { execFileAsync } from './part1';

export async function runNpmAuditCheck(): Promise<{
  ok: boolean;
  totalVulnerabilities: number;
  severity: { info: number; low: number; moderate: number; high: number; critical: number };
  summary: string;
}> {
  try {
    let stdout = '';
    try {
      const res = await execFileAsync('npm', ['audit', '--json'], { timeout: 10000 });
      stdout = res.stdout;
    } catch (err) {
      const execErr = err as { stdout?: string; message?: string };
      if (execErr.stdout && execErr.stdout.trim().startsWith('{')) {
        stdout = execErr.stdout;
      } else {
        return {
          ok: false,
          totalVulnerabilities: 0,
          severity: { info: 0, low: 0, moderate: 0, high: 0, critical: 0 },
          summary: `npm audit nem érhető el offline környezetben: ${execErr.message || 'hiba'}`,
        };
      }
    }
    const parsed = JSON.parse(stdout) as {
      metadata?: {
        vulnerabilities?: {
          info?: number;
          low?: number;
          moderate?: number;
          high?: number;
          critical?: number;
          total?: number;
        };
      };
    };
    const v = parsed.metadata?.vulnerabilities || {};
    const severity = {
      info: v.info || 0,
      low: v.low || 0,
      moderate: v.moderate || 0,
      high: v.high || 0,
      critical: v.critical || 0,
    };
    const total =
      v.total ??
      severity.info + severity.low + severity.moderate + severity.high + severity.critical;
    return {
      ok: true,
      totalVulnerabilities: total,
      severity,
      summary:
        total === 0
          ? '0 ismert sebezhetőség az npm csomagokban.'
          : `${total} találat (kritikus: ${severity.critical}, magas: ${severity.high}, közepes: ${severity.moderate}).`,
    };
  } catch (err) {
    return {
      ok: false,
      totalVulnerabilities: 0,
      severity: { info: 0, low: 0, moderate: 0, high: 0, critical: 0 },
      summary: `Audit elemzés hiba: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

function resolveLanDropFilePath(
  rawFileName: string
): { filePath: string; safeName: string } | null {
  const safeName = path.basename(rawFileName.trim());
  if (!safeName || safeName === '.' || safeName === '..') return null;
  const candidateDirs = [
    path.resolve(process.cwd(), 'backups', 'lan-drop'),
    path.resolve(process.cwd(), 'lan-drop'),
  ];
  for (const dir of candidateDirs) {
    if (!fs.existsSync(dir)) continue;
    try {
      const realDir = fs.realpathSync(dir);
      const target = path.resolve(realDir, safeName);
      if (!fs.existsSync(target)) continue;
      const realTarget = fs.realpathSync(target);
      if (realTarget.startsWith(realDir + path.sep) && fs.statSync(realTarget).isFile()) {
        return { filePath: realTarget, safeName };
      }
    } catch {
      // try next candidate dir
    }
  }
  return null;
}

export function createDropShareToken(
  fileName: string,
  ttlMinutes = 60,
  maxDownloads = 5
): DropShareToken {
  const resolved = resolveLanDropFilePath(fileName);
  if (!resolved) {
    throw new Error(`Fájl nem található a lan-drop mappában: ${path.basename(fileName.trim())}`);
  }
  const mins = Math.max(1, Math.min(10080, Math.round(ttlMinutes || 60)));
  const token: DropShareToken = {
    token: crypto.randomBytes(24).toString('base64url'),
    fileName: resolved.safeName,
    expiresAt: new Date(Date.now() + mins * 60_000).toISOString(),
    downloads: 0,
    maxDownloads: Math.max(1, Math.min(100, Math.round(maxDownloads || 5))),
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.dropShareTokens = [token, ...(s.dropShareTokens || [])].slice(0, 40);
  });
  return token;
}

export function consumeDropShareToken(tokenStr: string): {
  ok: boolean;
  filePath?: string;
  fileName?: string;
  reason?: string;
} {
  let outcome: { ok: boolean; filePath?: string; fileName?: string; reason?: string } = {
    ok: false,
    reason: 'Ismeretlen vagy törölt letöltési token.',
  };

  updateState((s) => {
    const ref = (s.dropShareTokens || []).find((t) => constantTimeEqual(t.token, tokenStr));
    if (!ref) {
      outcome = { ok: false, reason: 'Ismeretlen vagy törölt letöltési token.' };
      return;
    }
    if (Date.now() > Date.parse(ref.expiresAt)) {
      outcome = { ok: false, reason: 'A letöltési link érvényességi ideje lejárt.' };
      return;
    }
    if (ref.downloads >= ref.maxDownloads) {
      outcome = { ok: false, reason: 'Elérte a maximális letöltési limitet.' };
      return;
    }
    const resolved = resolveLanDropFilePath(ref.fileName);
    if (!resolved) {
      outcome = { ok: false, reason: 'A megosztott fájl már nem létezik a lemezen.' };
      return;
    }
    ref.downloads += 1;
    outcome = { ok: true, filePath: resolved.filePath, fileName: resolved.safeName };
  });

  return outcome;
}

export async function broadcastLanDiscoveryPing(port = 41234): Promise<{
  sentBroadcast: boolean;
  localInterfaces: string[];
  knownPeers: Array<{ name: string; url: string; status: string }>;
  note: string;
}> {
  const ifaces: string[] = [];
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    for (const e of entries || []) {
      if (e.family === 'IPv4' && !e.internal) ifaces.push(e.address);
    }
  }

  let sentBroadcast = false;
  await new Promise<void>((resolve) => {
    try {
      const sock = dgram.createSocket('udp4');
      sock.on('error', () => {
        try {
          sock.close();
        } catch {
          // ignore
        }
        resolve();
      });
      sock.bind(0, () => {
        try {
          sock.setBroadcast(true);
          const msg = Buffer.from(
            JSON.stringify({
              service: 'novaswarm',
              instance: getState().settings.instanceName,
              port: Number(process.env.PORT || 3000),
              ts: Date.now(),
            })
          );
          sock.send(msg, 0, msg.length, port, '255.255.255.255', (err) => {
            sentBroadcast = !err;
            try {
              sock.close();
            } catch {
              // ignore
            }
            resolve();
          });
        } catch {
          try {
            sock.close();
          } catch {
            // ignore
          }
          resolve();
        }
      });
    } catch {
      resolve();
    }
  });

  const s = getState();
  const knownPeers = [
    ...s.federationPeers.map((p) => ({ name: p.name, url: p.baseUrl, status: p.status })),
    ...s.clusterNodes.map((n) => ({ name: n.name, url: n.url, status: n.status })),
  ];

  return {
    sentBroadcast,
    localInterfaces: ifaces,
    knownPeers,
    note: sentBroadcast
      ? `UDP discovery ping elküldve a 255.255.255.255:${port} LAN címre.`
      : 'UDP broadcast korlátozott ebben a hálózati névtérben; helyi interfészek kilistázva.',
  };
}

/* ============================================================================
 * 5. Live Currency Exchange Rates (Ú326)
 * ============================================================================ */

export async function fetchExchangeRates(fetchImpl: typeof fetch = fetch): Promise<{
  snapshot: CurrencyRatesSnapshot;
  eurToHuf: number;
  usdToHuf: number;
  alertTriggered: boolean;
}> {
  let snapshot: CurrencyRatesSnapshot | null = null;
  try {
    const res = await fetchImpl('https://api.frankfurter.app/latest?from=EUR&to=HUF,USD,GBP,CHF', {
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        base?: string;
        date?: string;
        rates?: Record<string, number>;
      };
      if (json.rates?.HUF) {
        snapshot = {
          base: json.base || 'EUR',
          date: json.date || new Date().toISOString().slice(0, 10),
          rates: json.rates,
          fetchedAt: new Date().toISOString(),
          source: 'frankfurter.app (ECB)',
        };
      }
    }
  } catch {
    // fallback below
  }

  if (!snapshot) {
    const prev = getState().currencyRates;
    snapshot = prev || {
      base: 'EUR',
      date: new Date().toISOString().slice(0, 10),
      rates: { HUF: 406.5, USD: 1.07, GBP: 0.84, CHF: 0.94 },
      fetchedAt: new Date().toISOString(),
      source: 'offline_cache_fallback',
    };
  }

  updateState((s) => {
    s.currencyRates = snapshot;
  });

  const eurToHuf = Number((snapshot.rates.HUF || 406.5).toFixed(2));
  const usdToHuf = Number(
    ((snapshot.rates.HUF || 406.5) / (snapshot.rates.USD || 1.07)).toFixed(2)
  );
  const threshold = getState().settings.currencyAlertThresholdHuf || 0;
  const alertTriggered = threshold > 0 && eurToHuf >= threshold;

  return { snapshot, eurToHuf, usdToHuf, alertTriggered };
}

/* ============================================================================
 * 6. Knowledge, Diff, Mindmap, Slides, Regex/Cron, CSV Playground, Decision/Quote (Ú261–Ú280)
 * ============================================================================ */

export function compareTextDocuments(textA: string, textB: string) {
  const linesA = textA.split('\n');
  const linesB = textB.split('\n');
  const lines: Array<{
    type: 'same' | 'del' | 'add';
    lineA?: number;
    lineB?: number;
    text: string;
  }> = [];
  let added = 0;
  let removed = 0;
  let unchanged = 0;

  let i = 0;
  let j = 0;
  while (i < linesA.length || j < linesB.length) {
    if (i < linesA.length && j < linesB.length && linesA[i] === linesB[j]) {
      lines.push({ type: 'same', lineA: i + 1, lineB: j + 1, text: linesA[i] });
      unchanged++;
      i++;
      j++;
    } else if (
      j < linesB.length &&
      (i >= linesA.length || (linesA[i + 1] === linesB[j]) === false)
    ) {
      if (i < linesA.length && !linesB.slice(j, j + 5).includes(linesA[i])) {
        lines.push({ type: 'del', lineA: i + 1, text: linesA[i] });
        removed++;
        i++;
      }
      if (j < linesB.length && (i >= linesA.length || linesA[i] !== linesB[j])) {
        lines.push({ type: 'add', lineB: j + 1, text: linesB[j] });
        added++;
        j++;
      }
    } else if (i < linesA.length) {
      lines.push({ type: 'del', lineA: i + 1, text: linesA[i] });
      removed++;
      i++;
    }
  }
  return { added, removed, unchanged, lines: lines.slice(0, 400) };
}

export function buildMermaidMindmap(topic: string, rawBullets: string): string {
  const root = topic.trim().replace(/[()[\]]/g, '') || 'Témakör';
  const rows = rawBullets
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const out = ['mindmap', `  root((${root}))`];
  for (const r of rows) {
    const clean = r.replace(/^[-*•]\s*/, '').trim();
    if (r.startsWith('  ') || r.startsWith('\t')) {
      out.push(`      ${clean}`);
    } else {
      out.push(`    ${clean}`);
    }
  }
  if (rows.length === 0) {
    out.push('    Főág 1', '      Alpont A', '    Főág 2');
  }
  return out.join('\n');
}

export function buildSlideDeckHtml(
  title: string,
  slidesSource: string,
  publishMiniApp = false
): { html: string; slideCount: number; miniApp?: HostedMiniApp } {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rawSlides = slidesSource
    .split(/\n---+\n|\n## /)
    .map((s) => s.trim())
    .filter(Boolean);
  const sections = rawSlides.length > 0 ? rawSlides : [title, '1. Pont\n- Részlet A\n- Részlet B'];

  const slidesHtml = sections
    .map((sec, idx) => {
      const parts = sec.split('\n').filter(Boolean);
      const heading = esc(parts[0]?.replace(/^#+\s*/, '') || `Dia ${idx + 1}`);
      const bullets = parts
        .slice(1)
        .map((p) => `<li>${esc(p.replace(/^[-*•]\s*/, ''))}</li>`)
        .join('');
      return `<section class="slide${idx === 0 ? ' active' : ''}" data-idx="${idx}"><h2>${heading}</h2>${bullets ? `<ul>${bullets}</ul>` : ''}</section>`;
    })
    .join('\n');

  const html = `<!doctype html><html lang="hu"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{margin:0;font-family:system-ui,sans-serif;background:#0f172a;color:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh}.deck{max-width:860px;width:90%;padding:48px;background:#1e293b;border-radius:16px;border:1px solid #334155}.slide{display:none}.slide.active{display:block}h2{font-size:2rem;margin:0 0 20px}ul{font-size:1.2rem;line-height:1.8}.nav{margin-top:32px;display:flex;justify-content:space-between;align-items:center;font-size:.9rem;color:#94a3b8}button{background:#f8fafc;color:#0f172a;border:none;padding:8px 16px;border-radius:8px;cursor:pointer;font-weight:600}</style></head><body><div class="deck">${slidesHtml}<div class="nav"><button onclick="go(-1)">Előző</button><span id="ctr">1 / ${sections.length}</span><button onclick="go(1)">Következő</button></div></div><script>let cur=0;const slides=[...document.querySelectorAll('.slide')];function go(d){slides[cur].classList.remove('active');cur=(cur+d+slides.length)%slides.length;slides[cur].classList.add('active');document.getElementById('ctr').textContent=(cur+1)+' / '+slides.length}window.addEventListener('keydown',e=>{if(e.key==='ArrowRight')go(1);if(e.key==='ArrowLeft')go(-1)})</script></body></html>`;

  let miniApp: HostedMiniApp | undefined;
  if (publishMiniApp) {
    const slug = `slides-${title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 24)}-${crypto.randomUUID().slice(0, 4)}`;
    miniApp = {
      id: `app-${crypto.randomUUID().slice(0, 8)}`,
      slug,
      title: `Prezentáció: ${title}`,
      description: `${sections.length} diás standalone bemutató`,
      htmlContent: html,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    updateState((s) => {
      s.hostedMiniApps = [miniApp!, ...(s.hostedMiniApps || [])].slice(0, 30);
    });
  }
  return { html, slideCount: sections.length, miniApp };
}

export function explainRegexAndCron(kind: 'regex' | 'cron', pattern: string, testText = '') {
  const clean = pattern.trim();
  if (!clean) throw new Error('Minta megadása kötelező.');
  if (kind === 'regex') {
    const rx = new RegExp(clean, 'gm');
    const matches: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = rx.exec(testText)) !== null && matches.length < 30) {
      matches.push(m[0]);
      if (m.index === rx.lastIndex) rx.lastIndex++;
    }
    const hints: string[] = [];
    if (clean.includes('\\d')) hints.push('\\d = számjegy [0-9]');
    if (clean.includes('\\w')) hints.push('\\w = betű/szám/aláhúzás');
    if (clean.includes('^')) hints.push('^ = sor/szöveg eleje');
    if (clean.includes('$')) hints.push('$ = sor/szöveg vége');
    if (clean.includes('+')) hints.push('+ = 1 vagy több ismétlődés');
    if (clean.includes('*')) hints.push('* = 0 vagy több ismétlődés');
    return {
      kind: 'regex' as const,
      valid: true,
      explanation: hints.length > 0 ? hints.join(' · ') : 'Érvényes reguláris kifejezés.',
      matches,
    };
  }

  const parts = clean.split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(
      'A Cron kifejezésnek pontosan 5 mezőből kell állnia (perc óra nap hónap hét_napja).'
    );
  }
  const [min, hour, dom, mon, dow] = parts;
  const desc = [
    min === '*'
      ? 'minden percben'
      : min.startsWith('*/')
        ? `minden ${min.slice(2)}. percben`
        : `${min}. percben`,
    hour === '*'
      ? 'minden órában'
      : hour.startsWith('*/')
        ? `minden ${hour.slice(2)}. órában`
        : `${hour}:xx órakor`,
    dom === '*' ? 'minden nap' : `hónap ${dom}. napján`,
    mon === '*' ? 'minden hónapban' : `${mon}. hónapban`,
    dow === '*' ? '' : `hét ${dow}. napján`,
  ]
    .filter(Boolean)
    .join(', ');
  return {
    kind: 'cron' as const,
    valid: true,
    explanation: `Ütemezés magyarul: ${desc}.`,
    matches: [min, hour, dom, mon, dow],
  };
}

export function analyzeTabularData(rawInput: string) {
  const clean = rawInput.trim();
  if (!clean) throw new Error('CSV vagy JSON tömb adat megadása kötelező.');
  let rows: Array<Record<string, string | number>> = [];
  if (clean.startsWith('[') || clean.startsWith('{')) {
    const parsed = JSON.parse(clean);
    rows = Array.isArray(parsed) ? parsed : [parsed];
  } else {
    const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) throw new Error('Legalább fejléc és 1 adatsor szükséges CSV módban.');
    const sep = lines[0].includes(';') ? ';' : ',';
    const headers = lines[0].split(sep).map((h) => h.trim().replace(/^"|"$/g, ''));
    for (const line of lines.slice(1)) {
      const cells = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
      const obj: Record<string, string | number> = {};
      headers.forEach((h, i) => {
        const val = cells[i] ?? '';
        const num = Number(val);
        obj[h] = val !== '' && Number.isFinite(num) ? num : val;
      });
      rows.push(obj);
    }
  }
  if (rows.length === 0) throw new Error('Nincs elemezhető sor.');
  const columns = Object.keys(rows[0]);
  const numericStats = columns
    .map((col) => {
      const nums = rows.map((r) => Number(r[col])).filter((n) => Number.isFinite(n));
      if (nums.length === 0) return null;
      const sum = nums.reduce((a, b) => a + b, 0);
      return {
        column: col,
        count: nums.length,
        min: Math.min(...nums),
        max: Math.max(...nums),
        avg: Number((sum / nums.length).toFixed(2)),
        sum: Number(sum.toFixed(2)),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return { rowCount: rows.length, columns, numericStats, previewRows: rows.slice(0, 12) };
}

export function renderPromptVariables(template: string, variables: Record<string, string>) {
  const foundKeys = Array.from(
    new Set(Array.from(template.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)).map((m) => m[1]))
  );
  const missing: string[] = [];
  const rendered = template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_all, key: string) => {
    if (variables[key] === undefined || variables[key] === '') {
      missing.push(key);
      return `{{${key}}}`;
    }
    return String(variables[key]);
  });
  return { rendered, foundKeys, missing };
}

export function addDecisionLog(input: {
  title: string;
  choiceMade: string;
  alternatives?: string;
  expectedOutcome?: string;
  reviewDays?: number;
}): DecisionLogEntry {
  if (!input.title?.trim() || !input.choiceMade?.trim()) {
    throw new Error('Döntés címe és választott megoldás kötelező.');
  }
  const days = Math.max(1, Math.min(365, Number(input.reviewDays || 30)));
  const entry: DecisionLogEntry = {
    id: `dec-${crypto.randomUUID().slice(0, 8)}`,
    title: input.title.trim(),
    choiceMade: input.choiceMade.trim(),
    alternatives: (input.alternatives || '').trim(),
    expectedOutcome: (input.expectedOutcome || '').trim(),
    reviewDate: new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10),
    status: 'active',
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.decisionLogs = [entry, ...(s.decisionLogs || [])].slice(0, 100);
  });
  return entry;
}

export function updateDecisionStatus(id: string, status: DecisionLogEntry['status']) {
  updateState((s) => {
    s.decisionLogs = (s.decisionLogs || []).map((d) => (d.id === id ? { ...d, status } : d));
  });
}

export function addQuoteItem(input: {
  quote: string;
  author: string;
  source?: string;
}): QuoteDeckItem {
  if (!input.quote?.trim()) throw new Error('Idézet szövege kötelező.');
  const item: QuoteDeckItem = {
    id: `qt-${crypto.randomUUID().slice(0, 8)}`,
    quote: input.quote.trim(),
    author: (input.author || 'Ismeretlen').trim(),
    source: input.source?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.quoteDeck = [item, ...(s.quoteDeck || [])].slice(0, 200);
  });
  return item;
}

/* ============================================================================
 * 7. Personal OS, Health, Trip, Lent, Fuel, Savings & Official Letters (Ú292, Ú327–Ú343)
 * ============================================================================ */

export function addMedication(input: {
  name: string;
  dosage: string;
  timeOfDay: string;
}): MedicationReminder {
  if (!input.name?.trim()) throw new Error('Gyógyszer/vitamin neve kötelező.');
  const item: MedicationReminder = {
    id: `med-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim(),
    dosage: (input.dosage || '1 db').trim(),
    timeOfDay: (input.timeOfDay || '08:00').trim(),
    takenDates: [],
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.medicationReminders = [item, ...(s.medicationReminders || [])];
  });
  return item;
}

export function toggleMedicationToday(id: string, dateStr = new Date().toISOString().slice(0, 10)) {
  let updated: MedicationReminder | null = null;
  updateState((s) => {
    s.medicationReminders = (s.medicationReminders || []).map((m) => {
      if (m.id !== id) return m;
      const exists = m.takenDates.includes(dateStr);
      const next = exists ? m.takenDates.filter((d) => d !== dateStr) : [...m.takenDates, dateStr];
      updated = { ...m, takenDates: next };
      return updated;
    });
  });
  return updated;
}

export function addFixedExpense(input: {
  name: string;
  amount: number;
  currency?: string;
  dueDay?: number;
}): FixedExpenseItem {
  if (!input.name?.trim() || !Number.isFinite(Number(input.amount)) || Number(input.amount) <= 0) {
    throw new Error('Érvényes név és pozitív összeg kötelező.');
  }
  const item: FixedExpenseItem = {
    id: `fix-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim(),
    amount: Number(input.amount),
    currency: input.currency || getState().settings.defaultCurrency || 'HUF',
    dueDay: Math.max(1, Math.min(31, Math.round(input.dueDay || 10))),
    paidThisMonth: false,
  };
  updateState((s) => {
    s.fixedExpenses = [item, ...(s.fixedExpenses || [])];
  });
  return item;
}

export function toggleFixedExpensePaid(id: string) {
  updateState((s) => {
    s.fixedExpenses = (s.fixedExpenses || []).map((f) =>
      f.id === id ? { ...f, paidThisMonth: !f.paidThisMonth } : f
    );
  });
  return computeMonthlyFixedSummary();
}

export function computeMonthlyFixedSummary() {
  const items = getState().fixedExpenses || [];
  let totalAmount = 0;
  let paidAmount = 0;
  for (const item of items) {
    totalAmount += item.amount;
    if (item.paidThisMonth) paidAmount += item.amount;
  }
  return {
    count: items.length,
    totalAmount,
    paidAmount,
    remainingAmount: Math.max(0, totalAmount - paidAmount),
  };
}

export function createTripPlan(input: {
  destination: string;
  startDate: string;
  endDate: string;
  notes?: string;
  packingItems?: string[];
}): TripPlanItem {
  if (!input.destination?.trim()) throw new Error('Úticél megadása kötelező.');
  const defaultPack = [
    'Útlevél / Személyi',
    'Töltő & Powerbank',
    'Fehérnemű & Zokni',
    'Alap gyógyszercsomag',
  ];
  const list = (
    input.packingItems && input.packingItems.length > 0 ? input.packingItems : defaultPack
  )
    .filter((t) => t.trim())
    .map((t) => ({ id: crypto.randomUUID().slice(0, 6), text: t.trim(), packed: false }));
  const item: TripPlanItem = {
    id: `trp-${crypto.randomUUID().slice(0, 8)}`,
    destination: input.destination.trim(),
    startDate: input.startDate || new Date().toISOString().slice(0, 10),
    endDate: input.endDate || new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10),
    notes: (input.notes || '').trim(),
    packingList: list,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.tripPlans = [item, ...(s.tripPlans || [])];
  });
  return item;
}

export function toggleTripPackingItem(tripId: string, itemId: string) {
  updateState((s) => {
    s.tripPlans = (s.tripPlans || []).map((t) =>
      t.id === tripId
        ? {
            ...t,
            packingList: t.packingList.map((p) =>
              p.id === itemId ? { ...p, packed: !p.packed } : p
            ),
          }
        : t
    );
  });
}

export function addLentItem(input: {
  itemName: string;
  personName: string;
  dueReturnAt?: string;
}): LentItemRecord {
  if (!input.itemName?.trim() || !input.personName?.trim()) {
    throw new Error('Tárgy neve és személy neve kötelező.');
  }
  const item: LentItemRecord = {
    id: `lnt-${crypto.randomUUID().slice(0, 8)}`,
    itemName: input.itemName.trim(),
    personName: input.personName.trim(),
    lentAt: new Date().toISOString().slice(0, 10),
    dueReturnAt: input.dueReturnAt?.trim() || undefined,
    returned: false,
  };
  updateState((s) => {
    s.lentItems = [item, ...(s.lentItems || [])];
  });
  return item;
}

export function markLentItemReturned(id: string) {
  updateState((s) => {
    s.lentItems = (s.lentItems || []).map((x) =>
      x.id === id
        ? {
            ...x,
            returned: !x.returned,
            returnedAt: !x.returned ? new Date().toISOString().slice(0, 10) : undefined,
          }
        : x
    );
  });
}

export function addFuelLog(input: {
  distanceKm: number;
  liters: number;
  totalCost: number;
  date?: string;
  note?: string;
}): FuelLogRecord {
  const dist = Number(input.distanceKm);
  const lit = Number(input.liters);
  const cost = Number(input.totalCost || 0);
  if (!Number.isFinite(dist) || dist <= 0 || !Number.isFinite(lit) || lit <= 0) {
    throw new Error('A megtett km és a tankolt liter pozitív szám kell legyen.');
  }
  const rec: FuelLogRecord = {
    id: `fuel-${crypto.randomUUID().slice(0, 8)}`,
    date: input.date || new Date().toISOString().slice(0, 10),
    distanceKm: dist,
    liters: lit,
    totalCost: cost,
    consumptionPer100Km: Number(((lit / dist) * 100).toFixed(2)),
    costPerKm: cost > 0 ? Number((cost / dist).toFixed(2)) : 0,
    note: input.note?.trim() || undefined,
  };
  updateState((s) => {
    s.fuelLogs = [rec, ...(s.fuelLogs || [])].slice(0, 100);
  });
  return rec;
}
