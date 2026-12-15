import crypto from 'node:crypto';
import type {
  ApiMockEndpoint,
  DocumentSafeItem,
  EphemeralNote,
  HostedMiniApp,
  KanbanCard,
  LifeGoalOkr,
  MissionCheckpoint,
  PriceWatchItem,
  SwarmDebateRun,
  UserXpProfile,
} from '../../../shared/types';
import { invokeWithFailover } from '../../providers/router';
import { constantTimeEqual, validateSafeOutboundUrl } from '../../security/egressAndCrypto';
import { appendAuditLog, getState, updateState } from '../../state/store';
import { awardUserXp } from './part2';

function assertUrlSafeForEgress(url: string): void {
  const res = validateSafeOutboundUrl(url);
  if (!res.safe) throw new Error(res.reason || 'Tiltott vagy érvénytelen kimenő URL.');
}

// ============================================================================
// M161–M178: Autonomous Swarm Intelligence Primitives
// ============================================================================

export interface DagStepInput {
  id: string;
  title: string;
  dependsOn?: string[];
}

/** M161: Topological wave scheduler for parallel mission sub-steps */
export function scheduleDagSteps(steps: DagStepInput[]): DagStepInput[][] {
  const remaining = new Map<string, DagStepInput>();
  for (const st of steps) remaining.set(st.id, st);

  const completed = new Set<string>();
  const waves: DagStepInput[][] = [];

  while (remaining.size > 0) {
    const wave: DagStepInput[] = [];
    for (const step of remaining.values()) {
      const deps = step.dependsOn || [];
      if (deps.every((d) => completed.has(d))) {
        wave.push(step);
      }
    }
    if (wave.length === 0) {
      // Cycle safety fallback: flush remaining as final sequential wave
      waves.push(Array.from(remaining.values()));
      break;
    }
    waves.push(wave);
    for (const w of wave) {
      completed.add(w.id);
      remaining.delete(w.id);
    }
  }
  return waves;
}

/** M164: Smart context-preserving tool output distiller */
export function compressToolOutput(raw: string, maxChars = 2400): string {
  const clean = raw.trim();
  if (clean.length <= maxChars) return clean;
  const lines = clean.split('\n');
  if (lines.length <= 24) {
    const half = Math.floor((maxChars - 60) / 2);
    return `${clean.slice(0, half)}\n... [${clean.length - half * 2} karakter tömörítve] ...\n${clean.slice(-half)}`;
  }
  const head = lines.slice(0, 12).join('\n');
  const tail = lines.slice(-10).join('\n');
  const result = `${head}\n... [${lines.length - 22} köztes sor tömörítve] ...\n${tail}`;
  return result.length <= maxChars ? result : result.slice(0, maxChars);
}

/** M166: Self-healing command recovery suggestions for common Linux/Node exit failures */
export function suggestCommandRecovery(
  stderr: string,
  command: string
): {
  recoverable: boolean;
  reason: string;
  suggestedAlternative?: string;
} {
  const err = stderr.toLowerCase();
  if (/command not found|not found|enoent/.test(err)) {
    const bin = command.trim().split(/\s+/)[0] || 'eszköz';
    const pkgMap: Record<string, string> = {
      jq: 'python3 -m json.tool',
      htop: 'top -b -n 1',
      rg: 'grep -rn',
      fd: 'find . -name',
      bat: 'cat',
      python: 'python3',
      pip: 'pip3',
    };
    return {
      recoverable: true,
      reason: `Hiányzó parancs: ${bin}`,
      suggestedAlternative: pkgMap[bin] || `command -v ${bin} || apt-cache search ${bin}`,
    };
  }
  if (/eaddrinuse|address already in use/.test(err)) {
    return {
      recoverable: true,
      reason: 'A port már foglalt',
      suggestedAlternative: 'ss -tulpn | head -n 20',
    };
  }
  if (/permission denied|eacces/.test(err)) {
    return {
      recoverable: true,
      reason: 'Jogosultsági hiba a célkönyvtárban',
      suggestedAlternative: 'ls -la',
    };
  }
  return { recoverable: false, reason: 'Nem kategorizált parancshiba' };
}

/** M171: Lenient JSON payload extractor & repairer for noisy LLM responses */
export function repairJsonPayload<T = Record<string, unknown>>(raw: string): T | null {
  const stripped = raw
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  try {
    return JSON.parse(stripped) as T;
  } catch {
    // Try extracting outermost object or array
    const objStart = stripped.indexOf('{');
    const objEnd = stripped.lastIndexOf('}');
    if (objStart >= 0 && objEnd > objStart) {
      const candidate = stripped.slice(objStart, objEnd + 1).replace(/,\s*([}\]])/g, '$1');
      try {
        return JSON.parse(candidate) as T;
      } catch {
        // continue
      }
    }
    const arrStart = stripped.indexOf('[');
    const arrEnd = stripped.lastIndexOf(']');
    if (arrStart >= 0 && arrEnd > arrStart) {
      const candidate = stripped.slice(arrStart, arrEnd + 1).replace(/,\s*([}\]])/g, '$1');
      try {
        return JSON.parse(candidate) as T;
      } catch {
        // fail
      }
    }
    return null;
  }
}

/** M178: Adaptive model temperature per task type */
export function selectAdaptiveTemperature(
  taskType: 'code' | 'json' | 'research' | 'chat' | 'creative',
  bias = 0
): number {
  const base: Record<string, number> = {
    code: 0.15,
    json: 0.1,
    research: 0.35,
    chat: 0.55,
    creative: 0.78,
  };
  const v = (base[taskType] ?? 0.45) + bias;
  return Math.max(0, Math.min(1.2, Number(v.toFixed(2))));
}

/** M175: Pre-estimate mission cost and recommend local Ollama offload when economical */
export function estimateMissionCostAndRoute(
  goal: string,
  estimatedSteps = 4
): {
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedCloudUsd: number;
  recommendLocalOllama: boolean;
  rationale: string;
} {
  const state = getState();
  const words = Math.max(10, goal.trim().split(/\s+/).length);
  const estimatedInputTokens = estimatedSteps * (900 + words * 4);
  const estimatedOutputTokens = estimatedSteps * 450;
  const estimatedCloudUsd = Number(
    (
      (estimatedInputTokens / 1_000_000) * 0.35 +
      (estimatedOutputTokens / 1_000_000) * 1.05
    ).toFixed(5)
  );
  const remainingDaily = Math.max(
    0,
    state.settings.dailyCostLimitUsd - state.settings.dailySpendUsd
  );
  const recommendLocalOllama =
    state.settings.ollamaOnlyMode ||
    (state.settings.dailyCostLimitEnabled && estimatedCloudUsd > remainingDaily * 0.4);

  return {
    estimatedInputTokens,
    estimatedOutputTokens,
    estimatedCloudUsd,
    recommendLocalOllama,
    rationale: recommendLocalOllama
      ? `Helyi Ollama (${state.settings.ollamaModel}) ajánlott a költségkeret kíméléséhez.`
      : `Becsült felhős költség: $${estimatedCloudUsd.toFixed(4)} (${estimatedSteps} lépés).`,
  };
}

/** M163: Crash-recovery mission checkpoint persistence */
export function saveMissionCheckpoint(input: {
  missionId: string;
  goal: string;
  completedStepIndices: number[];
  partialOutputs: string[];
}): MissionCheckpoint {
  const cp: MissionCheckpoint = {
    id: `cp-${input.missionId}`,
    missionId: input.missionId,
    goal: input.goal,
    completedStepIndices: [...input.completedStepIndices],
    partialOutputs: [...input.partialOutputs],
    updatedAt: new Date().toISOString(),
  };
  updateState((s) => {
    const idx = s.missionCheckpoints.findIndex((c) => c.missionId === input.missionId);
    if (idx >= 0) s.missionCheckpoints[idx] = cp;
    else s.missionCheckpoints.unshift(cp);
    s.missionCheckpoints = s.missionCheckpoints.slice(0, 30);
  });
  return cp;
}

// ============================================================================
// Ú206: Prompt-Built Self-Hosted Mini-App Builder (/apps/:slug)
// ============================================================================

export function buildMiniAppHtmlTemplate(
  title: string,
  description: string,
  bodySnippet?: string
): string {
  const safeTitle = title.replace(/[<>&]/g, '');
  const safeDesc = description.replace(/[<>&]/g, '');
  const inner =
    bodySnippet?.trim() ||
    `<div style="max-width:640px;margin:40px auto;font-family:system-ui,sans-serif;padding:24px;border:1px solid #e2e8f0;border-radius:14px;background:#fff">
      <h1 style="margin:0 0 8px;font-size:22px;color:#0f172a">${safeTitle}</h1>
      <p style="color:#475569;font-size:14px;margin-bottom:16px">${safeDesc}</p>
      <div style="display:flex;gap:8px">
        <input id="inp" type="text" placeholder="Érték vagy kifejezés..." style="flex:1;padding:10px;border:1px solid #cbd5e1;border-radius:8px" />
        <button onclick="document.getElementById('out').textContent='Feldolgozva: '+document.getElementById('inp').value" style="padding:10px 16px;background:#0f172a;color:#fff;border:0;border-radius:8px;cursor:pointer">Futtat</button>
      </div>
      <pre id="out" style="margin-top:16px;padding:12px;background:#f8fafc;border-radius:8px;font-size:13px"></pre>
    </div>`;

  if (/<!doctype html>/i.test(inner) || /<html/i.test(inner)) {
    return inner;
  }
  return `<!doctype html>
<html lang="hu">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeTitle} — NovaSwarm App</title>
</head>
<body style="margin:0;background:#f1f5f9;color:#0f172a;font-family:system-ui,sans-serif">
${inner}
</body>
</html>`;
}

export async function createHostedMiniApp(input: {
  title: string;
  description: string;
  htmlOverride?: string;
  useAi?: boolean;
}): Promise<HostedMiniApp> {
  const title = input.title.trim();
  if (!title) throw new Error('Alkalmazás név kötelező.');
  const slug =
    title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `app-${Date.now()}`;

  let htmlContent = input.htmlOverride?.trim() || '';
  if (!htmlContent && input.useAi) {
    try {
      const res = await invokeWithFailover({
        prompt: `Készíts egy teljes, egyetlen fájlba ágyazott HTML+CSS+JS interaktív webalkalmazást (teljes <!doctype html> dokumentum, magyar felülettel, letisztult modern stílussal) az alábbi leírás alapján. Csak a nyers HTML kódot add vissza:\nNév: ${title}\nLeírás: ${input.description}`,
        complexity: 'complex',
      });
      const match = res.text.match(/```html\s*([\s\S]*?)```/i);
      htmlContent = (match ? match[1] : res.text).trim();
    } catch {
      htmlContent = '';
    }
  }

  if (!htmlContent) {
    htmlContent = buildMiniAppHtmlTemplate(title, input.description);
  }

  const now = new Date().toISOString();
  const app: HostedMiniApp = {
    id: `app-${crypto.randomUUID().slice(0, 8)}`,
    slug,
    title,
    description: input.description.trim(),
    htmlContent,
    createdAt: now,
    updatedAt: now,
  };

  updateState((s) => {
    s.hostedMiniApps = [app, ...s.hostedMiniApps.filter((a) => a.slug !== slug)].slice(0, 50);
  });
  awardUserXp(`App Builder: ${title}`, 25);
  return app;
}

// ============================================================================
// Ú218: Live Instant API Mock Server (/mock/:slug)
// ============================================================================

export function upsertApiMockEndpoint(input: {
  slug: string;
  method?: ApiMockEndpoint['method'];
  statusCode?: number;
  responseJson: string;
}): ApiMockEndpoint {
  const cleanSlug = input.slug
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-zA-Z0-9/_-]/g, '');
  if (!cleanSlug) throw new Error('Mock végpont útvonal (slug) kötelező.');
  JSON.parse(input.responseJson || '{}'); // Validate JSON strictly

  const ep: ApiMockEndpoint = {
    id: `mock-${crypto.randomUUID().slice(0, 8)}`,
    slug: cleanSlug,
    method: input.method || 'GET',
    statusCode: Math.min(599, Math.max(200, Number(input.statusCode || 200))),
    responseJson: input.responseJson,
    hitCount: 0,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.apiMocks = [
      ep,
      ...s.apiMocks.filter((m) => !(m.slug === cleanSlug && m.method === ep.method)),
    ].slice(0, 60);
  });
  return ep;
}

export function resolveApiMockRequest(
  slug: string,
  method: string
): { found: boolean; statusCode: number; body: unknown } {
  const cleanSlug = slug.replace(/^\/+|\/+$/g, '');
  const upperMethod = method.toUpperCase();
  const found = getState().apiMocks.find(
    (m) => m.slug === cleanSlug && m.method.toUpperCase() === upperMethod
  );
  if (!found) {
    return {
      found: false,
      statusCode: 404,
      body: { error: `Nincs mock végpont: ${upperMethod} /mock/${cleanSlug}` },
    };
  }
  updateState((s) => {
    const target = s.apiMocks.find((m) => m.id === found.id);
    if (target) target.hitCount += 1;
  });
  try {
    return { found: true, statusCode: found.statusCode, body: JSON.parse(found.responseJson) };
  } catch {
    return { found: true, statusCode: found.statusCode, body: { raw: found.responseJson } };
  }
}

// ============================================================================
// Ú207: Weighted Decision Matrix Assistant
// ============================================================================

export function evaluateDecisionMatrix(input: {
  title: string;
  criteria: Array<{ name: string; weight: number }>;
  options: Array<{ name: string; scores: Record<string, number> }>;
}): {
  title: string;
  ranking: Array<{
    name: string;
    totalScore: number;
    normalizedPercent: number;
    breakdown: Record<string, number>;
  }>;
  winner: string;
} {
  const totalWeight =
    input.criteria.reduce((sum, c) => sum + Math.max(0, Number(c.weight) || 0), 0) || 1;
  const maxPossible =
    input.criteria.reduce((sum, c) => sum + Math.max(0, Number(c.weight) || 0) * 10, 0) || 1;

  const ranking = input.options
    .map((opt) => {
      let weightedSum = 0;
      const breakdown: Record<string, number> = {};
      for (const crit of input.criteria) {
        const w = Math.max(0, Number(crit.weight) || 0);
        const rawScore = Math.min(10, Math.max(0, Number(opt.scores[crit.name] ?? 0)));
        const contrib = Number(((rawScore * w) / totalWeight).toFixed(2));
        breakdown[crit.name] = contrib;
        weightedSum += rawScore * w;
      }
      const totalScore = Number((weightedSum / totalWeight).toFixed(2));
      const normalizedPercent = Math.round((weightedSum / maxPossible) * 100);
      return { name: opt.name, totalScore, normalizedPercent, breakdown };
    })
    .sort((a, b) => b.totalScore - a.totalScore);

  return {
    title: input.title || 'Döntési Mátrix',
    ranking,
    winner: ranking[0]?.name || 'Nincs opció',
  };
}

// ============================================================================
// Ú208: Bank CSV Statement Auto-Categorizer & Anomaly Detector
// ============================================================================

const BANK_CATEGORY_RULES: Array<{ category: string; pattern: RegExp }> = [
  {
    category: 'Élelmiszer & Bolt',
    pattern: /\b(lidl|aldi|spar|tesco|auchan|penny|cba|coop|kifli)\b/i,
  },
  {
    category: 'Rezsi & Közmű',
    pattern: /\b(mvm|eon|főtáv|fotav|vízmű|vizmu|digi|telekom|vodafone|yettel|one)\b/i,
  },
  {
    category: 'Üzemanyag & Közlekedés',
    pattern: /\b(mol|shell|omv|lukoil|bkk|máv|mav|bolt|uber|autópálya)\b/i,
  },
  {
    category: 'Előfizetések & Tech',
    pattern: /\b(netflix|spotify|youtube|google|apple|github|openai|anthropic|amazon)\b/i,
  },
  {
    category: 'Étterem & Kávé',
    pattern: /\b(wolt|foodora|mcdonald|kfc|starbucks|étterem|pizz|bistro)\b/i,
  },
  {
    category: 'Egészség & Gyógyszertár',
    pattern: /\b(patika|gyógyszertár|benu|rossmann|dm|klinika)\b/i,
  },
];

export function categorizeBankCsv(csvText: string): {
  totalIncome: number;
  totalExpense: number;
  netCashflow: number;
  byCategory: Record<string, number>;
  anomalies: Array<{ description: string; amount: number; reason: string }>;
  rowsParsed: number;
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const byCategory: Record<string, number> = {};
  const expenseValues: Array<{ description: string; amount: number }> = [];
  let totalIncome = 0;
  let totalExpense = 0;
  let rowsParsed = 0;

  for (const line of lines) {
    if (/^(date|dátum|datum|összeg|osszeg|amount|leírás)/i.test(line)) continue;
    const cols = line.split(/[;,]/).map((c) => c.replace(/^["']|["']$/g, '').trim());
    if (cols.length < 2) continue;

    // Locate numeric amount column (prefer rightmost numeric column)
    let amount = NaN;
    const textParts: string[] = [];
    for (const col of cols) {
      const normalized = col.replace(/\s+/g, '').replace(',', '.');
      if (/^-?\d+(\.\d+)?$/.test(normalized) && !/^\d{4}-\d{2}-\d{2}$/.test(col)) {
        amount = Number(normalized);
      } else {
        textParts.push(col);
      }
    }
    if (!Number.isFinite(amount)) continue;

    rowsParsed += 1;
    const desc = textParts.join(' ') || 'Tétel';
    if (amount >= 0) {
      totalIncome += amount;
    } else {
      const abs = Math.abs(amount);
      totalExpense += abs;
      const matched = BANK_CATEGORY_RULES.find((r) => r.pattern.test(desc));
      const cat = matched?.category || 'Egyéb Kiadás';
      byCategory[cat] = Number(((byCategory[cat] || 0) + abs).toFixed(2));
      expenseValues.push({ description: desc, amount: abs });
    }
  }

  const avgExpense = expenseValues.length > 0 ? totalExpense / expenseValues.length : 0;
  const anomalies = expenseValues
    .filter((e) => e.amount > Math.max(avgExpense * 2.5, 50000))
    .map((e) => ({
      description: e.description,
      amount: e.amount,
      reason: `Kiugró költés (átlag ${Math.round(avgExpense)} felett 2.5x+)`,
    }));

  return {
    totalIncome: Number(totalIncome.toFixed(2)),
    totalExpense: Number(totalExpense.toFixed(2)),
    netCashflow: Number((totalIncome - totalExpense).toFixed(2)),
    byCategory,
    anomalies,
    rowsParsed,
  };
}

// ============================================================================
// Ú209: Warranty & Official Document Expiry Safe
// ============================================================================

export function addDocumentSafeItem(input: {
  title: string;
  category: DocumentSafeItem['category'];
  expiresAt: string;
  issuer?: string;
  notes?: string;
}): DocumentSafeItem {
  if (!input.title?.trim() || !input.expiresAt?.trim()) {
    throw new Error('Dokumentum neve és lejárati dátuma kötelező.');
  }
  const item: DocumentSafeItem = {
    id: `doc-${crypto.randomUUID().slice(0, 8)}`,
    title: input.title.trim(),
    category: input.category || 'warranty',
    expiresAt: input.expiresAt.trim(),
    issuer: input.issuer?.trim(),
    notes: input.notes?.trim(),
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.documentSafe.unshift(item);
  });
  return item;
}

export function checkExpiringDocuments(
  withinDays = 30
): Array<DocumentSafeItem & { daysLeft: number }> {
  const now = Date.now();
  return getState()
    .documentSafe.map((d) => {
      const ms = Date.parse(d.expiresAt);
      const daysLeft = Number.isFinite(ms) ? Math.ceil((ms - now) / 86_400_000) : 9999;
      return { ...d, daysLeft };
    })
    .filter((d) => d.daysLeft <= withinDays)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

// ============================================================================
// Ú210: Webshop Price Watch Scraper
// ============================================================================

export function extractPriceFromHtml(html: string): number | null {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const metaMatch = cleaned.match(/product:price:amount["'][^>]*content=["']([\d.,\s]+)["']/i);
  if (metaMatch) {
    const val = Number(metaMatch[1].replace(/\s+/g, '').replace(',', '.'));
    if (Number.isFinite(val) && val > 0) return val;
  }
  const hufMatch = cleaned.match(
    /(\d{1,3}(?:[\s\u00a0.]\d{3})+|\d{3,7})\s*(?:Ft|HUF|€|EUR|\$|USD)/i
  );
  if (hufMatch) {
    const val = Number(hufMatch[1].replace(/[\s\u00a0.]/g, ''));
    if (Number.isFinite(val) && val > 0) return val;
  }
  return null;
}

export function addPriceWatchItem(input: {
  name: string;
  url: string;
  targetPrice: number;
  currency?: string;
}): PriceWatchItem {
  if (!input.name?.trim() || !input.url?.trim()) throw new Error('Termék név és URL kötelező.');
  assertUrlSafeForEgress(input.url);
  const item: PriceWatchItem = {
    id: `pw-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim(),
    url: input.url.trim(),
    currency: input.currency || 'HUF',
    targetPrice: Number(input.targetPrice) || 0,
    lastPrice: null,
    priceHistory: [],
    lastCheckedAt: null,
  };
  updateState((s) => {
    s.priceWatches.unshift(item);
  });
  return item;
}

export async function checkPriceWatchItem(
  id: string,
  fetchImpl: typeof fetch = fetch
): Promise<{
  item: PriceWatchItem;
  alertTriggered: boolean;
}> {
  const item = getState().priceWatches.find((p) => p.id === id);
  if (!item) throw new Error('Árfigyelő tétel nem található.');
  assertUrlSafeForEgress(item.url);

  let detected: number | null = null;
  let errorMsg: string | undefined;
  try {
    const res = await fetchImpl(item.url, {
      headers: { 'User-Agent': 'NovaSwarm-PriceWatch/1.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    detected = extractPriceFromHtml(html);
    if (detected === null) errorMsg = 'Nem található egyértelmű ár az oldalon.';
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : String(err);
  }

  const now = new Date().toISOString();
  let updated!: PriceWatchItem;
  updateState((s) => {
    const ref = s.priceWatches.find((p) => p.id === id);
    if (!ref) return;
    ref.lastCheckedAt = now;
    ref.lastError = errorMsg;
    if (detected !== null) {
      ref.lastPrice = detected;
      ref.priceHistory = [...ref.priceHistory, { price: detected, checkedAt: now }].slice(-40);
    }
    updated = { ...ref };
  });

  const alertTriggered = detected !== null && item.targetPrice > 0 && detected <= item.targetPrice;
  return { item: updated, alertTriggered };
}

// ============================================================================
// Ú212: "Mi van a hűtőben?" Pantry Recipe & Calorie Matcher
// ============================================================================

const BUILTIN_RECIPES = [
  {
    name: 'Csirkés Zöldséges Wok',
    ingredients: ['csirkemell', 'paprika', 'hagyma', 'szójaszósz', 'rizs'],
    calories: 540,
    minutes: 20,
  },
  {
    name: 'Klasszikus Bolognai Spagetti',
    ingredients: ['tészta', 'darált hús', 'paradicsom', 'hagyma', 'fokhagyma', 'sajt'],
    calories: 650,
    minutes: 30,
  },
  {
    name: 'Sajtos Tojásrántotta Teljes Kiőrlésű Pirítóssal',
    ingredients: ['tojás', 'sajt', 'vaj', 'kenyér', 'paradicsom'],
    calories: 410,
    minutes: 10,
  },
  {
    name: 'Tejszínes Gombás Csirke Rizzsel',
    ingredients: ['csirkemell', 'gomba', 'tejszín', 'rizs', 'hagyma'],
    calories: 590,
    minutes: 25,
  },
  {
    name: 'Túrós Tészta Pirított Szalonnával',
    ingredients: ['tészta', 'túró', 'tejföl', 'szalonna'],
    calories: 620,
    minutes: 15,
  },
  {
    name: 'Zabkása Banánnal és Mézzel',
    ingredients: ['zabpehely', 'tej', 'banán', 'méz'],
    calories: 360,
    minutes: 8,
  },
];

export function suggestRecipesFromPantry(): Array<{
  name: string;
  matchPercent: number;
  matchedIngredients: string[];
  missingIngredients: string[];
  calories: number;
  minutes: number;
}> {
  const pantryNames = getState().homeInventory.map((i) => i.name.toLowerCase());
  return BUILTIN_RECIPES.map((r) => {
    const matched = r.ingredients.filter((ing) =>
      pantryNames.some((p) => p.includes(ing) || ing.includes(p))
    );
    const missing = r.ingredients.filter((ing) => !matched.includes(ing));
    const matchPercent = Math.round((matched.length / r.ingredients.length) * 100);
    return {
      name: r.name,
      matchPercent,
      matchedIngredients: matched,
      missingIngredients: missing,
      calories: r.calories,
      minutes: r.minutes,
    };
  }).sort((a, b) => b.matchPercent - a.matchPercent);
}

// ============================================================================
// Ú226: Multi-Agent Debate Theater (Pro / Contra / Judge)
// ============================================================================

export async function runMultiAgentDebate(topic: string): Promise<SwarmDebateRun> {
  if (!topic?.trim()) throw new Error('Vita téma megadása kötelező.');
  let proArgument = `MELLETTE érvek ("${topic}"):\n- Magas hosszú távú megtérülés és automatizálhatóság.\n- Helyi ellenőrzés és rugalmas bővíthetőség.`;
  let contraArgument = `ELLENE érvek ("${topic}"):\n- Kezdeti komplexitás és karbantartási teher.\n- Erőforrás-korlátok (RAM/idő) kockázata.`;
  let judgeVerdict = `BÍRÓI ÍTÉLET: Kis lépéses (MVP) bevezetés javasolt mérhető KPI-okkal, mert így a kockázat minimális, a nyereség pedig azonnal tesztelhető.`;
  let winnerSide: SwarmDebateRun['winnerSide'] = 'balanced';

  try {
    const [proRes, contraRes] = await Promise.all([
      invokeWithFailover({
        prompt: `Képviseld a PRO (támogató) álláspontot tömören (3-4 pontban) magyarul ebben a témában: "${topic}"`,
        complexity: 'simple',
        bypassCache: true,
      }),
      invokeWithFailover({
        prompt: `Képviseld a KONTRA (kritikus/ellenző) álláspontot tömören (3-4 pontban) magyarul ebben a témában: "${topic}"`,
        complexity: 'simple',
        bypassCache: true,
      }),
    ]);
    proArgument = proRes.text.trim();
    contraArgument = contraRes.text.trim();

    const judgeRes = await invokeWithFailover({
      prompt: `Te vagy a független Bíró. Értékeld a két álláspontot és hozz végső döntést magyarul!\nTéma: ${topic}\nPRO:\n${proArgument}\nKONTRA:\n${contraArgument}\nZárd így az utolsó sort: GYŐZTES: PRO vagy GYŐZTES: KONTRA vagy GYŐZTES: EGYENSÚLY`,
      complexity: 'complex',
      bypassCache: true,
    });
    judgeVerdict = judgeRes.text.trim();
    if (/GYŐZTES:\s*PRO/i.test(judgeVerdict)) winnerSide = 'pro';
    else if (/GYŐZTES:\s*KONTRA/i.test(judgeVerdict)) winnerSide = 'contra';
  } catch {
    // Structured deterministic fallback already prepared when no external API key configured
  }

  const run: SwarmDebateRun = {
    id: `debate-${crypto.randomUUID().slice(0, 8)}`,
    topic: topic.trim(),
    proArgument,
    contraArgument,
    judgeVerdict,
    winnerSide,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.debateRuns.unshift(run);
    s.debateRuns = s.debateRuns.slice(0, 30);
  });
  awardUserXp('Raj Vita Színház futtatva', 20);
  return run;
}
