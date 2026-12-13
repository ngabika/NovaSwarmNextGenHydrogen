import type { ProviderId } from '../../shared/types';

export interface ProviderBudgetRule {
  provider: ProviderId;
  dailyLimitUsd: number;
  monthlyLimitUsd: number;
  warnRatio: number; // default 0.8 (80%)
  hardStop: boolean; // default true (soft block at 100%)
}

export interface ProviderBudgetStatus {
  provider: ProviderId;
  dailySpendUsd: number;
  monthlySpendUsd: number;
  dailyLimitUsd: number;
  monthlyLimitUsd: number;
  dailyRatio: number;
  monthlyRatio: number;
  level: 'ok' | 'warning' | 'exceeded';
  allowed: boolean;
  message: string;
}

const DEFAULT_WARN_RATIO = 0.8;

const budgetRules = new Map<ProviderId, ProviderBudgetRule>();
const dailySpend = new Map<string, number>(); // `${YYYY-MM-DD}:${provider}`
const monthlySpend = new Map<string, number>(); // `${YYYY-MM}:${provider}`

function dayKey(provider: ProviderId, now = new Date()): string {
  return `${now.toISOString().slice(0, 10)}:${provider}`;
}

function monthKey(provider: ProviderId, now = new Date()): string {
  return `${now.toISOString().slice(0, 7)}:${provider}`;
}

export function setProviderBudget(
  rule: Partial<ProviderBudgetRule> & { provider: ProviderId }
): ProviderBudgetRule {
  const prev = budgetRules.get(rule.provider);
  const next: ProviderBudgetRule = {
    provider: rule.provider,
    dailyLimitUsd:
      typeof rule.dailyLimitUsd === 'number' && rule.dailyLimitUsd >= 0
        ? rule.dailyLimitUsd
        : (prev?.dailyLimitUsd ?? 0),
    monthlyLimitUsd:
      typeof rule.monthlyLimitUsd === 'number' && rule.monthlyLimitUsd >= 0
        ? rule.monthlyLimitUsd
        : (prev?.monthlyLimitUsd ?? 0),
    warnRatio:
      typeof rule.warnRatio === 'number' && rule.warnRatio > 0 && rule.warnRatio <= 1
        ? rule.warnRatio
        : (prev?.warnRatio ?? DEFAULT_WARN_RATIO),
    hardStop: typeof rule.hardStop === 'boolean' ? rule.hardStop : (prev?.hardStop ?? true),
  };
  budgetRules.set(rule.provider, next);
  return next;
}

export function recordProviderSpend(provider: ProviderId, usd: number, now = new Date()): void {
  if (!Number.isFinite(usd) || usd <= 0) return;
  const dk = dayKey(provider, now);
  const mk = monthKey(provider, now);
  dailySpend.set(dk, Number(((dailySpend.get(dk) || 0) + usd).toFixed(6)));
  monthlySpend.set(mk, Number(((monthlySpend.get(mk) || 0) + usd).toFixed(6)));
}

export function checkProviderBudget(provider: ProviderId, now = new Date()): ProviderBudgetStatus {
  const rule = budgetRules.get(provider) || {
    provider,
    dailyLimitUsd: 0,
    monthlyLimitUsd: 0,
    warnRatio: DEFAULT_WARN_RATIO,
    hardStop: true,
  };
  const dSpend = dailySpend.get(dayKey(provider, now)) || 0;
  const mSpend = monthlySpend.get(monthKey(provider, now)) || 0;
  const dRatio = rule.dailyLimitUsd > 0 ? dSpend / rule.dailyLimitUsd : 0;
  const mRatio = rule.monthlyLimitUsd > 0 ? mSpend / rule.monthlyLimitUsd : 0;
  const maxRatio = Math.max(dRatio, mRatio);

  let level: ProviderBudgetStatus['level'] = 'ok';
  let allowed = true;
  let message = `${provider} költségkeret rendben.`;

  if (maxRatio >= 1) {
    level = 'exceeded';
    allowed = !rule.hardStop;
    message = `${provider} elérte a 100%-os költségkeretet (${dSpend.toFixed(4)} / ${rule.dailyLimitUsd || '∞'} USD nap, ${mSpend.toFixed(4)} / ${rule.monthlyLimitUsd || '∞'} USD hó).`;
  } else if (maxRatio >= rule.warnRatio) {
    level = 'warning';
    message = `${provider} költségfigyelmeztetés: elérte a keret ${Math.round(maxRatio * 100)}%-át.`;
  }

  return {
    provider,
    dailySpendUsd: dSpend,
    monthlySpendUsd: mSpend,
    dailyLimitUsd: rule.dailyLimitUsd,
    monthlyLimitUsd: rule.monthlyLimitUsd,
    dailyRatio: Number(dRatio.toFixed(4)),
    monthlyRatio: Number(mRatio.toFixed(4)),
    level,
    allowed,
    message,
  };
}

export function listProviderBudgetStatuses(
  providers: ProviderId[] = ['gemini', 'openrouter', 'openai', 'anthropic', 'bedrock', 'ollama'],
  now = new Date()
): ProviderBudgetStatus[] {
  return providers.map((p) => checkProviderBudget(p, now));
}

export function resetProviderBudgetsForTests(): void {
  budgetRules.clear();
  dailySpend.clear();
  monthlySpend.clear();
}
