import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  CurrencyWatchAlert,
  FinanceEntry,
  MonthlyBudgetCap,
  ReceiptOcrRecord,
  SavingsGoalItem,
  TaxReceiptChecklistItem,
  UtilityBillReminder,
} from '../../shared/types';
import { validateSafeOutboundUrl } from '../security/egressAndCrypto';
import { appendAuditLog, getState, updateState } from '../state/store';

export const FINANCE_NON_ADVISORY_NOTICE_HU =
  'Személyes pénzügyi nyilvántartás — minden adat helyben marad, és ez a modul NEM minősül pénzügyi vagy adótanácsadásnak.';

export function isFinanceCloudAiAllowed(): boolean {
  return Boolean(getState().settings.financeCloudAiAllowed);
}

// ============================================================================
// F111: Költségkövető (kézi / CSV import) — kizárólag helyi adat
// ============================================================================

function parseCsvRow(line: string, delimiter: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function guessFinanceCategory(text: string): string {
  const low = text.toLowerCase();
  if (/spar|aldi|lidl|tesco|auchan|cba|élelmiszer|bolt|kávé|étterem/.test(low)) return 'Élelmiszer';
  if (/mvm|eon|elmű|víz|gáz|áram|rezsi|telekom|digi|vodafone|yettel|internet/.test(low))
    return 'Rezsi';
  if (/mol|omv|shell|bkk|máv|parkolás|üzemanyag|benzin/.test(low)) return 'Közlekedés';
  if (/netflix|spotify|youtube|google|apple|icloud|github|microsoft|előfizetés/.test(low))
    return 'Előfizetés';
  if (/patika|gyógyszertár|orvos|egészség/.test(low)) return 'Egészség';
  if (/bér|fizetés|bevétel|átutalás be|osztalék|számla be/.test(low)) return 'Bevétel';
  return 'Egyéb';
}

export function addFinanceEntry(input: {
  kind?: 'expense' | 'income';
  date?: string;
  merchantOrSource: string;
  description?: string;
  category?: string;
  amountHuf: number;
  currency?: string;
  vatRatePct?: number;
  source?: FinanceEntry['source'];
}): FinanceEntry {
  const amt = Math.round(Math.abs(Number(input.amountHuf || 0)));
  if (!Number.isFinite(amt) || amt <= 0) {
    throw new Error('Pozitív összeg (HUF) megadása kötelező.');
  }
  const merchant = String(input.merchantOrSource || '').trim() || 'Ismeretlen tétel';
  const entry: FinanceEntry = {
    id: crypto.randomUUID(),
    kind: input.kind === 'income' ? 'income' : 'expense',
    date: input.date?.trim() || new Date().toISOString().slice(0, 10),
    merchantOrSource: merchant,
    description: String(input.description || merchant).trim(),
    category:
      input.category?.trim() ||
      (input.kind === 'income' ? 'Bevétel' : guessFinanceCategory(merchant)),
    amountHuf: amt,
    currency: input.currency?.trim() || 'HUF',
    vatRatePct: input.vatRatePct,
    source: input.source || 'manual',
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.financeEntries = [entry, ...(s.financeEntries || [])].slice(0, 1000);
    if (entry.kind === 'expense') {
      s.expenses.unshift({
        id: entry.id,
        date: entry.date,
        merchant: entry.merchantOrSource,
        category: entry.category,
        amount: entry.amountHuf,
        currency: entry.currency,
        source: 'manual',
      });
      s.expenses = s.expenses.slice(0, 500);
    }
  });

  return entry;
}

export function importFinanceCsvLocal(csvContent: string): {
  importedCount: number;
  entries: FinanceEntry[];
} {
  const lines = String(csvContent || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) throw new Error('A CSV tartalma üres.');

  const first = lines[0];
  const delimiter =
    (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
  const headerCols = parseCsvRow(first, delimiter).map((c) => c.toLowerCase());
  const hasHeader = headerCols.some((h) =>
    /dátum|date|összeg|amount|partner|merchant|leírás|desc|típus/.test(h)
  );

  const idxDate = headerCols.findIndex((h) => /dátum|date/.test(h));
  const idxMerchant = headerCols.findIndex((h) =>
    /partner|merchant|név|bolt|közlemény|leírás|desc/.test(h)
  );
  const idxAmount = headerCols.findIndex((h) => /összeg|amount|huf|érték/.test(h));
  const idxCat = headerCols.findIndex((h) => /kategória|category/.test(h));
  const idxKind = headerCols.findIndex((h) => /típus|kind|irány/.test(h));

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const imported: FinanceEntry[] = [];

  for (const row of dataLines.slice(0, 500)) {
    const cols = parseCsvRow(row, delimiter);
    if (cols.length < 2) continue;

    const rawDate = cols[idxDate >= 0 ? idxDate : 0] || new Date().toISOString().slice(0, 10);
    const normalizedDate = rawDate.replace(/\./g, '-').replace(/-$/, '').slice(0, 10);
    const merchant = cols[idxMerchant >= 0 ? idxMerchant : 1] || 'CSV tétel';
    const rawAmtStr = (cols[idxAmount >= 0 ? idxAmount : Math.min(2, cols.length - 1)] || '0')
      .replace(/\s+/g, '')
      .replace(/Ft|HUF/gi, '')
      .replace(',', '.');
    const signedAmt = Number(rawAmtStr);
    if (!Number.isFinite(signedAmt) || signedAmt === 0) continue;

    const kindHint = idxKind >= 0 ? (cols[idxKind] || '').toLowerCase() : '';
    const isIncome =
      signedAmt > 0 &&
      (/bevétel|income|jóváírás|\+/.test(kindHint) ||
        (idxKind < 0 && /fizetés|bevétel|jóváírás/i.test(merchant)));

    const created = addFinanceEntry({
      kind: isIncome ? 'income' : 'expense',
      date: /^\d{4}-\d{2}-\d{2}$/.test(normalizedDate)
        ? normalizedDate
        : new Date().toISOString().slice(0, 10),
      merchantOrSource: merchant,
      description: merchant,
      category: idxCat >= 0 && cols[idxCat] ? cols[idxCat] : undefined,
      amountHuf: Math.abs(signedAmt),
      source: 'csv',
    });
    imported.push(created);
  }

  return { importedCount: imported.length, entries: imported };
}

// ============================================================================
// F112: Számla-határidő és rezsi-emlékeztetők
// ============================================================================

export function upsertUtilityBillReminder(input: {
  id?: string;
  title: string;
  provider: string;
  category: UtilityBillReminder['category'];
  amountHuf: number;
  dueDate: string;
  recurrence?: UtilityBillReminder['recurrence'];
  reminderDaysBefore?: number;
}): UtilityBillReminder {
  const title = String(input.title || '').trim();
  if (!title) throw new Error('Számla megnevezése kötelező.');
  let saved!: UtilityBillReminder;

  updateState((s) => {
    s.utilityBillReminders = s.utilityBillReminders || [];
    const idx = input.id ? s.utilityBillReminders.findIndex((b) => b.id === input.id) : -1;
    const prev = idx >= 0 ? s.utilityBillReminders[idx] : undefined;
    saved = {
      id: prev?.id || input.id || crypto.randomUUID(),
      title,
      provider: String(input.provider || 'Közműszolgáltató').trim(),
      category: input.category || prev?.category || 'Egyéb',
      amountHuf: Math.max(0, Math.round(Number(input.amountHuf || 0))),
      dueDate: input.dueDate?.trim() || new Date().toISOString().slice(0, 10),
      recurrence: input.recurrence || prev?.recurrence || 'monthly',
      paid: prev?.paid ?? false,
      paidAt: prev?.paidAt ?? null,
      reminderDaysBefore: Math.max(
        1,
        Math.round(input.reminderDaysBefore ?? prev?.reminderDaysBefore ?? 5)
      ),
      createdAt: prev?.createdAt || new Date().toISOString(),
    };
    if (idx >= 0) s.utilityBillReminders[idx] = saved;
    else s.utilityBillReminders.unshift(saved);
  });

  return saved;
}

export function markUtilityBillPaid(billId: string): {
  paidBill: UtilityBillReminder;
  nextBill: UtilityBillReminder | null;
  financeEntry: FinanceEntry | null;
} {
  let paidBill!: UtilityBillReminder;
  let nextBill: UtilityBillReminder | null = null;
  const now = new Date().toISOString();

  updateState((s) => {
    const b = (s.utilityBillReminders || []).find((x) => x.id === billId);
    if (!b) throw new Error('Számla emlékeztető nem található.');
    b.paid = true;
    b.paidAt = now;
    paidBill = { ...b };

    if (b.recurrence !== 'once') {
      const nextDate = new Date(`${b.dueDate}T12:00:00Z`);
      if (Number.isFinite(nextDate.getTime())) {
        nextDate.setUTCMonth(nextDate.getUTCMonth() + (b.recurrence === 'quarterly' ? 3 : 1));
        nextBill = {
          ...b,
          id: crypto.randomUUID(),
          dueDate: nextDate.toISOString().slice(0, 10),
          paid: false,
          paidAt: null,
          createdAt: now,
        };
        s.utilityBillReminders = [nextBill, ...(s.utilityBillReminders || [])];
      }
    }
  });

  const financeEntry =
    paidBill.amountHuf > 0
      ? addFinanceEntry({
          kind: 'expense',
          date: now.slice(0, 10),
          merchantOrSource: paidBill.provider,
          description: `Befizetett számla: ${paidBill.title}`,
          category: 'Rezsi',
          amountHuf: paidBill.amountHuf,
          source: 'manual',
        })
      : null;

  return { paidBill, nextBill, financeEntry };
}

// ============================================================================
// F113: Havi költségvetés, keret-figyelmeztetés
// ============================================================================

export function upsertMonthlyBudgetCap(input: {
  category: string;
  monthYYYYMM?: string;
  monthlyLimitHuf: number;
  warnAtPct?: number;
}): MonthlyBudgetCap {
  const category = String(input.category || '').trim();
  if (!category) throw new Error('Kategória kötelező.');
  const monthYYYYMM = input.monthYYYYMM?.trim() || new Date().toISOString().slice(0, 7);
  const limit = Math.max(100, Math.round(Number(input.monthlyLimitHuf || 0)));

  let saved!: MonthlyBudgetCap;
  updateState((s) => {
    s.monthlyBudgets = s.monthlyBudgets || [];
    const existing = s.monthlyBudgets.find(
      (b) => b.category.toLowerCase() === category.toLowerCase() && b.monthYYYYMM === monthYYYYMM
    );
    if (existing) {
      existing.monthlyLimitHuf = limit;
      existing.warnAtPct = Math.max(
        50,
        Math.min(100, Math.round(input.warnAtPct ?? existing.warnAtPct ?? 80))
      );
      saved = existing;
    } else {
      saved = {
        id: crypto.randomUUID(),
        category,
        monthYYYYMM,
        monthlyLimitHuf: limit,
        warnAtPct: Math.max(50, Math.min(100, Math.round(input.warnAtPct ?? 80))),
        createdAt: new Date().toISOString(),
      };
      s.monthlyBudgets.unshift(saved);
    }
  });
  return saved;
}

export function evaluateMonthlyBudgets(monthYYYYMM?: string): Array<{
  id: string;
  category: string;
  monthYYYYMM: string;
  monthlyLimitHuf: number;
  spentHuf: number;
  remainingHuf: number;
  usedPct: number;
  status: 'ok' | 'warning' | 'exceeded';
}> {
  const s = getState();
  const month = monthYYYYMM?.trim() || new Date().toISOString().slice(0, 7);
  const monthExpenses = (s.financeEntries || []).filter(
    (e) => e.kind === 'expense' && e.date.startsWith(month)
  );

  return (s.monthlyBudgets || [])
    .filter((b) => b.monthYYYYMM === month)
    .map((b) => {
      const spentHuf = monthExpenses
        .filter((e) => e.category.toLowerCase() === b.category.toLowerCase())
        .reduce((acc, e) => acc + e.amountHuf, 0);
      const usedPct = Math.round((spentHuf / Math.max(1, b.monthlyLimitHuf)) * 100);
      const status: 'ok' | 'warning' | 'exceeded' =
        usedPct >= 100 ? 'exceeded' : usedPct >= (b.warnAtPct || 80) ? 'warning' : 'ok';
      return {
        id: b.id,
        category: b.category,
        monthYYYYMM: month,
        monthlyLimitHuf: b.monthlyLimitHuf,
        spentHuf,
        remainingHuf: b.monthlyLimitHuf - spentHuf,
        usedPct,
        status,
      };
    });
}

// ============================================================================
// F114: Előfizetés-figyelő (ismétlődő díjak CSV-ből és naplóból)
// ============================================================================

export function detectRecurringSubscriptionsFromLedger(): Array<{
  merchant: string;
  occurrences: number;
  averageHuf: number;
  cadence: 'monthly' | 'annual' | 'irregular';
  estimatedAnnualHuf: number;
  lastDate: string;
}> {
  const s = getState();
  const byMerchant = new Map<string, FinanceEntry[]>();

  for (const e of s.financeEntries || []) {
    if (e.kind !== 'expense') continue;
    const key = e.merchantOrSource
      .toLowerCase()
      .replace(/\s+\d{4}.*$/, '')
      .trim();
    const list = byMerchant.get(key) || [];
    list.push(e);
    byMerchant.set(key, list);
  }

  const detected: Array<{
    merchant: string;
    occurrences: number;
    averageHuf: number;
    cadence: 'monthly' | 'annual' | 'irregular';
    estimatedAnnualHuf: number;
    lastDate: string;
  }> = [];

  for (const [, list] of byMerchant.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const gaps: number[] = [];
    for (let i = 1; i < sorted.length; i += 1) {
      const days = Math.round(
        (Date.parse(sorted[i].date) - Date.parse(sorted[i - 1].date)) / 86_400_000
      );
      if (Number.isFinite(days) && days > 0) gaps.push(days);
    }
    const avgGap = gaps.length > 0 ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 30;
    const avgAmt = Math.round(sorted.reduce((a, b) => a + b.amountHuf, 0) / sorted.length);
    const cadence: 'monthly' | 'annual' | 'irregular' =
      avgGap >= 24 && avgGap <= 36
        ? 'monthly'
        : avgGap >= 340 && avgGap <= 390
          ? 'annual'
          : 'irregular';

    if (cadence !== 'irregular' || sorted.some((x) => /előfizetés/i.test(x.category))) {
      detected.push({
        merchant: sorted[0].merchantOrSource,
        occurrences: sorted.length,
        averageHuf: avgAmt,
        cadence,
        estimatedAnnualHuf: cadence === 'annual' ? avgAmt : avgAmt * 12,
        lastDate: sorted[sorted.length - 1].date,
      });
    }
  }

  // Merge registered subscriptions if not already listed
  for (const sub of s.subscriptions || []) {
    if (!detected.some((d) => d.merchant.toLowerCase() === sub.name.toLowerCase())) {
      const hufAmt = sub.currency === 'HUF' ? sub.amount : Math.round(sub.amount * 395);
      detected.push({
        merchant: sub.name,
        occurrences: 1,
        averageHuf: hufAmt,
        cadence: sub.billingCycle === 'yearly' ? 'annual' : 'monthly',
        estimatedAnnualHuf: sub.billingCycle === 'yearly' ? hufAmt : hufAmt * 12,
        lastDate: sub.nextDueDate,
      });
    }
  }

  return detected.sort((a, b) => b.estimatedAnnualHuf - a.estimatedAnnualHuf);
}

// ============================================================================
// F115: MNB / nyilvános devizaárfolyam és küszöbfigyelő
// ============================================================================

export async function fetchPublicHufExchangeRates(opts?: {
  fetchFn?: typeof fetch;
  forceOfflineFallback?: boolean;
}): Promise<{
  base: 'HUF';
  ratesPerUnitHuf: Record<'EUR' | 'USD' | 'CHF' | 'GBP', number>;
  source: 'live_public_frankfurter' | 'offline_cache';
  fetchedAt: string;
  triggeredAlerts: CurrencyWatchAlert[];
}> {
  let ratesPerUnitHuf: Record<'EUR' | 'USD' | 'CHF' | 'GBP', number> = {
    EUR: 398.5,
    USD: 367.2,
    CHF: 416.8,
    GBP: 465.4,
  };
  const cached = getState().currencyRates;
  if (cached?.rates) {
    ratesPerUnitHuf = {
      EUR: cached.rates.EUR ?? ratesPerUnitHuf.EUR,
      USD: cached.rates.USD ?? ratesPerUnitHuf.USD,
      CHF: cached.rates.CHF ?? ratesPerUnitHuf.CHF,
      GBP: cached.rates.GBP ?? ratesPerUnitHuf.GBP,
    };
  }

  let source: 'live_public_frankfurter' | 'offline_cache' = 'offline_cache';
  if (!opts?.forceOfflineFallback) {
    try {
      const url = 'https://api.frankfurter.app/latest?from=EUR&to=HUF,USD,CHF,GBP';
      validateSafeOutboundUrl(url);
      const res = await (opts?.fetchFn || fetch)(url, { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = (await res.json()) as { rates?: Record<string, number> };
        const eurToHuf = data.rates?.HUF;
        if (eurToHuf && eurToHuf > 100) {
          ratesPerUnitHuf = {
            EUR: Number(eurToHuf.toFixed(2)),
            USD: data.rates?.USD
              ? Number((eurToHuf / data.rates.USD).toFixed(2))
              : ratesPerUnitHuf.USD,
            CHF: data.rates?.CHF
              ? Number((eurToHuf / data.rates.CHF).toFixed(2))
              : ratesPerUnitHuf.CHF,
            GBP: data.rates?.GBP
              ? Number((eurToHuf / data.rates.GBP).toFixed(2))
              : ratesPerUnitHuf.GBP,
          };
          source = 'live_public_frankfurter';
        }
      }
    } catch {
      source = 'offline_cache';
    }
  }

  const now = new Date().toISOString();
  const triggeredAlerts: CurrencyWatchAlert[] = [];

  updateState((s) => {
    s.currencyRates = {
      base: 'HUF',
      date: now.slice(0, 10),
      rates: ratesPerUnitHuf,
      fetchedAt: now,
      source,
    };
    for (const al of s.currencyWatchAlerts || []) {
      const live = ratesPerUnitHuf[al.baseCurrency];
      al.lastRate = live;
      const hit = al.direction === 'below' ? live <= al.targetHuf : live >= al.targetHuf;
      al.triggered = hit;
      if (hit) {
        al.triggeredAt = now;
        triggeredAlerts.push({ ...al });
      }
    }
  });

  return {
    base: 'HUF',
    ratesPerUnitHuf,
    source,
    fetchedAt: now,
    triggeredAlerts,
  };
}

export function upsertCurrencyWatchAlert(input: {
  baseCurrency: CurrencyWatchAlert['baseCurrency'];
  targetHuf: number;
  direction: 'below' | 'above';
}): CurrencyWatchAlert {
  const targetHuf = Number(input.targetHuf);
  if (!Number.isFinite(targetHuf) || targetHuf <= 0) {
    throw new Error('Pozitív célárfolyam (HUF) megadása kötelező.');
  }
  const alert: CurrencyWatchAlert = {
    id: crypto.randomUUID(),
    pair: `${input.baseCurrency}/HUF`,
    baseCurrency: input.baseCurrency,
    targetHuf: Number(targetHuf.toFixed(2)),
    direction: input.direction === 'above' ? 'above' : 'below',
    lastRate: getState().currencyRates?.rates?.[input.baseCurrency] ?? null,
    triggered: false,
    triggeredAt: null,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.currencyWatchAlerts = [alert, ...(s.currencyWatchAlerts || [])].slice(0, 30);
  });
  return alert;
}

// ============================================================================
// F116: Megtakarítási cél követő
// ============================================================================

export function upsertSavingsGoalItem(input: {
  id?: string;
  title: string;
  targetAmount: number;
  currentAmount?: number;
  deadline?: string;
  targetDate?: string;
}): SavingsGoalItem {
  const title = String(input.title || '').trim();
  if (!title) throw new Error('Megtakarítási cél neve kötelező.');
  const targetAmount = Math.max(100, Math.round(Number(input.targetAmount || 0)));
  let saved!: SavingsGoalItem;

  updateState((s) => {
    s.savingsGoals = s.savingsGoals || [];
    const idx = input.id ? s.savingsGoals.findIndex((g) => g.id === input.id) : -1;
    const prev = idx >= 0 ? s.savingsGoals[idx] : undefined;
    saved = {
      id: prev?.id || input.id || crypto.randomUUID(),
      title,
      targetAmount,
      currentAmount: Math.max(0, Math.round(input.currentAmount ?? prev?.currentAmount ?? 0)),
      currency: 'HUF',
      deadline: input.deadline?.trim() || input.targetDate?.trim() || prev?.deadline || undefined,
      createdAt: prev?.createdAt || new Date().toISOString(),
    };
    if (idx >= 0) s.savingsGoals[idx] = saved;
    else s.savingsGoals.unshift(saved);
  });
  return saved;
}

export function contributeSavingsGoal(goalId: string, deltaHuf: number): SavingsGoalItem {
  const add = Math.round(Number(deltaHuf || 0));
  if (!Number.isFinite(add) || add === 0) throw new Error('Érvénytelen befizetési összeg.');
  let updated!: SavingsGoalItem;
  updateState((s) => {
    const g = (s.savingsGoals || []).find((x) => x.id === goalId);
    if (!g) throw new Error('Megtakarítási cél nem található.');
    g.currentAmount = Math.max(0, g.currentAmount + add);
    updated = { ...g };
  });
  return updated;
}

// ============================================================================
// F117: Bevétel-kiadás grafikonok és statisztika
// ============================================================================

export function getIncomeExpenseAnalytics(monthsBack = 6): {
  totalIncomeHuf: number;
  totalExpenseHuf: number;
  netSavingsHuf: number;
  savingsRatePct: number;
  monthlySeries: Array<{ month: string; incomeHuf: number; expenseHuf: number; netHuf: number }>;
  categoryBreakdown: Array<{ category: string; amountHuf: number; sharePct: number }>;
  nonAdvisoryNotice: string;
} {
  const s = getState();
  const entries = s.financeEntries || [];
  const monthKeys: string[] = [];
  const now = new Date();
  for (let i = monthsBack - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    monthKeys.push(d.toISOString().slice(0, 7));
  }

  const monthlySeries = monthKeys.map((month) => {
    const incomeHuf = entries
      .filter((e) => e.kind === 'income' && e.date.startsWith(month))
      .reduce((acc, e) => acc + e.amountHuf, 0);
    const expenseHuf = entries
      .filter((e) => e.kind === 'expense' && e.date.startsWith(month))
      .reduce((acc, e) => acc + e.amountHuf, 0);
    return { month, incomeHuf, expenseHuf, netHuf: incomeHuf - expenseHuf };
  });

  const totalIncomeHuf = entries
    .filter((e) => e.kind === 'income')
    .reduce((a, b) => a + b.amountHuf, 0);
  const totalExpenseHuf = entries
    .filter((e) => e.kind === 'expense')
    .reduce((a, b) => a + b.amountHuf, 0);
  const netSavingsHuf = totalIncomeHuf - totalExpenseHuf;
  const savingsRatePct =
    totalIncomeHuf > 0 ? Math.round((netSavingsHuf / totalIncomeHuf) * 100) : 0;

  const catMap = new Map<string, number>();
  for (const e of entries) {
    if (e.kind !== 'expense') continue;
    catMap.set(e.category, (catMap.get(e.category) || 0) + e.amountHuf);
  }
  const categoryBreakdown = Array.from(catMap.entries())
    .map(([category, amountHuf]) => ({
      category,
      amountHuf,
      sharePct: totalExpenseHuf > 0 ? Math.round((amountHuf / totalExpenseHuf) * 100) : 0,
    }))
    .sort((a, b) => b.amountHuf - a.amountHuf);

  return {
    totalIncomeHuf,
    totalExpenseHuf,
    netSavingsHuf,
    savingsRatePct,
    monthlySeries,
    categoryBreakdown,
    nonAdvisoryNotice: FINANCE_NON_ADVISORY_NOTICE_HU,
  };
}

// ============================================================================
// F118: Adóév-segéd bizonylat-gyűjtéshez (nem adótanácsadás)
// ============================================================================

export function upsertTaxChecklistItem(input: {
  id?: string;
  taxYear: number;
  title: string;
  category: TaxReceiptChecklistItem['category'];
  amountHuf: number;
  hasDocument?: boolean;
  notes?: string;
}): TaxReceiptChecklistItem {
  const title = String(input.title || '').trim();
  if (!title) throw new Error('Bizonylat megnevezése kötelező.');
  let saved!: TaxReceiptChecklistItem;
  updateState((s) => {
    s.taxChecklistItems = s.taxChecklistItems || [];
    const idx = input.id ? s.taxChecklistItems.findIndex((x) => x.id === input.id) : -1;
    const prev = idx >= 0 ? s.taxChecklistItems[idx] : undefined;
    saved = {
      id: prev?.id || input.id || crypto.randomUUID(),
      taxYear: Math.round(Number(input.taxYear || new Date().getFullYear())),
      title,
      category: input.category || prev?.category || 'Egyéb bizonylat',
      amountHuf: Math.max(0, Math.round(Number(input.amountHuf || 0))),
      hasDocument: input.hasDocument ?? prev?.hasDocument ?? false,
      notes: input.notes !== undefined ? input.notes : prev?.notes,
      createdAt: prev?.createdAt || new Date().toISOString(),
    };
    if (idx >= 0) s.taxChecklistItems[idx] = saved;
    else s.taxChecklistItems.unshift(saved);
  });
  return saved;
}

export function exportTaxYearPack(taxYear: number): {
  taxYear: number;
  totalAmountHuf: number;
  readyDocsCount: number;
  totalItemsCount: number;
  markdownReport: string;
  csvExport: string;
} {
  const s = getState();
  const items = (s.taxChecklistItems || []).filter((x) => x.taxYear === taxYear);
  const totalAmountHuf = items.reduce((a, b) => a + b.amountHuf, 0);
  const readyDocsCount = items.filter((i) => i.hasDocument).length;

  const markdownReport = [
    `# ${taxYear}. Évi Bizonylat-Gyűjtő Csomag`,
    '',
    `> **Fontos:** ${FINANCE_NON_ADVISORY_NOTICE_HU}`,
    '',
    `- Összes tétel: **${items.length}** (Bizonylat megvan: **${readyDocsCount}**)`,
    `- Összesített érték: **${totalAmountHuf.toLocaleString('en-US')} Ft**`,
    '',
    ...items.map(
      (i) =>
        `- [${i.hasDocument ? 'x' : ' '}] **${i.title}** (${i.category}) — ${i.amountHuf} Ft${i.notes ? ` · ${i.notes}` : ''}`
    ),
  ].join('\n');

  const csvExport = [
    'Adóév;Megnevezés;Kategória;Összeg_HUF;Bizonylat_megvan;Megjegyzés',
    ...items.map(
      (i) =>
        `${i.taxYear};"${i.title.replace(/"/g, '""')}";"${i.category}";${i.amountHuf};${i.hasDocument ? 'IGEN' : 'NEM'};"${(i.notes || '').replace(/"/g, '""')}"`
    ),
  ].join('\n');

  return {
    taxYear,
    totalAmountHuf,
    readyDocsCount,
    totalItemsCount: items.length,
    markdownReport,
    csvExport,
  };
}

// ============================================================================
// F119: Számla-OCR helyi feldolgozással (kizárólag localOnly: true)
// ============================================================================

export function parseLocalReceiptOcr(input: {
  label?: string;
  rawText?: string;
  imageBase64?: string;
  createExpenseEntry?: boolean;
  _testTesseractOutput?: string;
}): {
  record: ReceiptOcrRecord;
  createdEntry: FinanceEntry | null;
} {
  let extractedText = String(input.rawText || '').trim();
  let engine: ReceiptOcrRecord['engine'] = 'hu_structured_parser';

  if (!extractedText && input._testTesseractOutput) {
    extractedText = input._testTesseractOutput.trim();
    engine = 'tesseract_local';
  } else if (!extractedText && input.imageBase64) {
    const cleanB64 = input.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const buf = Buffer.from(cleanB64, 'base64');
    if (buf.length === 0) throw new Error('Érvénytelen vagy üres kép a helyi OCR feldolgozáshoz.');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-receipt-'));
    const imgPath = path.join(tmpDir, 'receipt.png');
    try {
      fs.writeFileSync(imgPath, buf);
      const out = execFileSync('tesseract', [imgPath, 'stdout', '-l', 'hun+eng'], {
        encoding: 'utf8',
        timeout: 8000,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      extractedText = out.trim();
      engine = 'tesseract_local';
    } catch {
      throw new Error(
        'Helyi tesseract OCR bináris nem érhető el — illeszd be a blokk szövegét kézzel (felhőbe sosem küldjük).'
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  if (!extractedText) {
    throw new Error('Blokk szöveg vagy helyi kép megadása kötelező.');
  }

  // Maszkoljuk az esetleges bankkártyaszámot
  const maskedText = extractedText.replace(/\b(?:\d[ -]*?){13,19}\b/g, '****-****-****');
  const lines = maskedText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const merchant = lines[0]?.slice(0, 60) || input.label || 'Ismeretlen kereskedő';

  const dateMatch = maskedText.match(/(\d{4})[.-](\d{2})[.-](\d{2})/);
  const date = dateMatch
    ? `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`
    : new Date().toISOString().slice(0, 10);

  let totalHuf = 0;
  const totalRegexes = [
    /(?:ÖSSZESEN|FIZETENDŐ|VÉGÖSSZEG|TOTAL|BANKKÁRTYA)\s*[:-]?\s*([\d\s.,]+)\s*(?:Ft|HUF)?/i,
    /([\d\s.,]{3,})\s*(?:Ft|HUF)\b/gi,
  ];
  const m1 = maskedText.match(totalRegexes[0]);
  if (m1?.[1]) {
    totalHuf = Math.round(
      Number(m1[1].replace(/\s+/g, '').replace(/\./g, '').replace(',', '.')) || 0
    );
  } else {
    const candidates: number[] = [];
    for (const m of maskedText.matchAll(totalRegexes[1])) {
      const val = Math.round(
        Number(m[1].replace(/\s+/g, '').replace(/\./g, '').replace(',', '.')) || 0
      );
      if (val > 0 && val < 50_000_000) candidates.push(val);
    }
    if (candidates.length > 0) totalHuf = Math.max(...candidates);
  }

  const vatMatch = maskedText.match(/ÁFA[^:\n]*[:-]?\s*([\d\s.,]+)\s*(?:Ft|HUF)?/i);
  const vatHuf = vatMatch?.[1]
    ? Math.round(Number(vatMatch[1].replace(/\s+/g, '').replace(/\./g, '').replace(',', '.')) || 0)
    : null;

  const lineItems = lines
    .filter((l) => /\d+\s*(?:Ft|HUF|db|kg)/i.test(l) && !/összesen|fizetendő|áfa/i.test(l))
    .slice(0, 15);

  const category = guessFinanceCategory(maskedText);
  const record: ReceiptOcrRecord = {
    id: crypto.randomUUID(),
    filenameOrLabel: input.label?.trim() || `${merchant} (${date})`,
    merchant,
    date,
    totalHuf,
    vatHuf,
    category,
    lineItems,
    engine,
    rawMaskedText: maskedText.slice(0, 2000),
    localOnly: true,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.receiptOcrRecords = [record, ...(s.receiptOcrRecords || [])].slice(0, 50);
  });

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'finance-local-ocr',
    sourceAgentName: 'Helyi Számla-OCR',
    message: `Blokk feldolgozva kizárólag helyben (${engine}): ${merchant} = ${totalHuf} Ft`,
  });

  const createdEntry =
    input.createExpenseEntry && totalHuf > 0
      ? addFinanceEntry({
          kind: 'expense',
          date,
          merchantOrSource: merchant,
          description: `Számla-OCR (${record.filenameOrLabel})`,
          category,
          amountHuf: totalHuf,
          source: 'receipt_ocr',
        })
      : null;

  return { record, createdEntry };
}

// ============================================================================
// F120: Áremelkedés-figyelő a visszatérő kiadásokon
// ============================================================================

export function detectRecurringPriceHikes(minIncreasePct = 5): Array<{
  merchant: string;
  previousAmountHuf: number;
  latestAmountHuf: number;
  deltaHuf: number;
  increasePct: number;
  previousDate: string;
  latestDate: string;
  severity: 'high' | 'medium';
}> {
  const s = getState();
  const byMerchant = new Map<string, FinanceEntry[]>();
  for (const e of s.financeEntries || []) {
    if (e.kind !== 'expense' || e.amountHuf <= 0) continue;
    const key = e.merchantOrSource
      .toLowerCase()
      .replace(/\s+\d{4}.*$/, '')
      .trim();
    const arr = byMerchant.get(key) || [];
    arr.push(e);
    byMerchant.set(key, arr);
  }

  const hikes: Array<{
    merchant: string;
    previousAmountHuf: number;
    latestAmountHuf: number;
    deltaHuf: number;
    increasePct: number;
    previousDate: string;
    latestDate: string;
    severity: 'high' | 'medium';
  }> = [];

  for (const [, list] of byMerchant.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const prev = sorted[sorted.length - 2];
    const latest = sorted[sorted.length - 1];
    if (prev.amountHuf <= 0) continue;
    const deltaHuf = latest.amountHuf - prev.amountHuf;
    const increasePct = Number(((deltaHuf / prev.amountHuf) * 100).toFixed(1));
    if (increasePct >= minIncreasePct && deltaHuf > 0) {
      hikes.push({
        merchant: latest.merchantOrSource,
        previousAmountHuf: prev.amountHuf,
        latestAmountHuf: latest.amountHuf,
        deltaHuf,
        increasePct,
        previousDate: prev.date,
        latestDate: latest.date,
        severity: increasePct >= 15 || deltaHuf >= 5000 ? 'high' : 'medium',
      });
    }
  }

  return hikes.sort((a, b) => b.increasePct - a.increasePct);
}
