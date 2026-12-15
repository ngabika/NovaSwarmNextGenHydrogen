import { type ModelInfo, type NovaSwarmState, type ProviderId } from '../../shared/types';
import { getState } from '../state/store';

export interface PricingRule {
  pattern: RegExp;
  inputCostPer1M: number;
  outputCostPer1M: number;
  tier: ModelInfo['tier'];
  contextWindow: number;
}

export const LOCAL_MODEL_PRICING_CATALOG: PricingRule[] = [
  {
    pattern: /flash-lite/i,
    inputCostPer1M: 0.05,
    outputCostPer1M: 0.2,
    tier: 'free',
    contextWindow: 1000000,
  },
  {
    pattern: /gemini.*flash/i,
    inputCostPer1M: 0.1,
    outputCostPer1M: 0.4,
    tier: 'budget',
    contextWindow: 1000000,
  },
  {
    pattern: /gemini.*hydrogen/i,
    inputCostPer1M: 0.15,
    outputCostPer1M: 0.6,
    tier: 'budget',
    contextWindow: 1000000,
  },
  {
    pattern: /gemini.*neon/i,
    inputCostPer1M: 0.6,
    outputCostPer1M: 2.5,
    tier: 'standard',
    contextWindow: 1000000,
  },
  {
    pattern: /gemini.*(carbon|argon)/i,
    inputCostPer1M: 2.5,
    outputCostPer1M: 10.0,
    tier: 'flagship',
    contextWindow: 2000000,
  },
  {
    pattern: /gemini.*pro/i,
    inputCostPer1M: 1.25,
    outputCostPer1M: 5.0,
    tier: 'standard',
    contextWindow: 1000000,
  },
  {
    pattern: /^gpt-4o-mini/i,
    inputCostPer1M: 0.15,
    outputCostPer1M: 0.6,
    tier: 'budget',
    contextWindow: 128000,
  },
  {
    pattern: /^gpt-4\.1-mini|^gpt-5-mini/i,
    inputCostPer1M: 0.25,
    outputCostPer1M: 1.0,
    tier: 'budget',
    contextWindow: 128000,
  },
  {
    pattern: /^gpt-4o|^gpt-4\.1|^gpt-5/i,
    inputCostPer1M: 2.5,
    outputCostPer1M: 10.0,
    tier: 'flagship',
    contextWindow: 128000,
  },
  {
    pattern: /^o1|^o3|^o4/i,
    inputCostPer1M: 3.0,
    outputCostPer1M: 12.0,
    tier: 'flagship',
    contextWindow: 200000,
  },
  {
    pattern: /claude.*haiku/i,
    inputCostPer1M: 0.25,
    outputCostPer1M: 1.25,
    tier: 'budget',
    contextWindow: 200000,
  },
  {
    pattern: /claude.*sonnet/i,
    inputCostPer1M: 3.0,
    outputCostPer1M: 15.0,
    tier: 'standard',
    contextWindow: 200000,
  },
  {
    pattern: /claude.*opus/i,
    inputCostPer1M: 15.0,
    outputCostPer1M: 75.0,
    tier: 'flagship',
    contextWindow: 200000,
  },
  {
    pattern: /:free$/i,
    inputCostPer1M: 0,
    outputCostPer1M: 0,
    tier: 'free',
    contextWindow: 128000,
  },
];

export function classifyModelPricing(
  modelId: string,
  provider: ProviderId
): Omit<ModelInfo, 'id' | 'name' | 'provider' | 'source'> {
  if (provider === 'ollama') {
    return {
      contextWindow: 32768,
      inputCostPer1M: 0,
      outputCostPer1M: 0,
      isFree: true,
      tier: 'local',
    };
  }
  for (const rule of LOCAL_MODEL_PRICING_CATALOG) {
    if (rule.pattern.test(modelId)) {
      return {
        contextWindow: rule.contextWindow,
        inputCostPer1M: rule.inputCostPer1M,
        outputCostPer1M: rule.outputCostPer1M,
        isFree: rule.inputCostPer1M === 0 && rule.outputCostPer1M === 0,
        tier: rule.tier,
      };
    }
  }
  return {
    contextWindow: 128000,
    inputCostPer1M: 1.0,
    outputCostPer1M: 3.0,
    isFree: false,
    tier: 'standard',
  };
}

/** M5: Token estimator & Automatic Context Diet */
export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil((text || '').length / 3.8));
}

export function applyContextDiet(
  prompt: string,
  contextWindow = 32768,
  reserveRatio = 0.7
): { trimmedPrompt: string; wasTrimmed: boolean; estimatedTokens: number } {
  const maxTokens = Math.max(512, Math.floor(contextWindow * reserveRatio));
  const est = estimateTokens(prompt);
  if (est <= maxTokens) {
    return { trimmedPrompt: prompt, wasTrimmed: false, estimatedTokens: est };
  }
  const maxChars = Math.floor(maxTokens * 3.6);
  const headChars = Math.floor(maxChars * 0.4);
  const tailChars = Math.floor(maxChars * 0.55);
  const trimmedPrompt = `${prompt.slice(0, headChars)}\n\n[... kontextus-diéta: ${est - maxTokens} becsült token tömörítve ...]\n\n${prompt.slice(-tailChars)}`;
  return {
    trimmedPrompt,
    wasTrimmed: true,
    estimatedTokens: estimateTokens(trimmedPrompt),
  };
}

/** M9: Monthly Cost Projection & Budget Alert */
export function computeMonthlyProjection(stateOverride?: NovaSwarmState): {
  todaySpendUsd: number;
  dailyLimitUsd: number;
  projectedMonthlyUsd: number;
  monthlyAlertUsd: number;
  alertExceeded: boolean;
  daysInMonth: number;
  dayOfMonth: number;
} {
  const s = stateOverride ?? getState();
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dayOfMonth = now.getDate();
  const todaySpend = s.settings.dailySpendUsd || 0;
  const projectedMonthlyUsd = Number((todaySpend * daysInMonth).toFixed(4));
  const monthlyAlertUsd = s.settings.monthlyBudgetAlertUsd || 25;
  return {
    todaySpendUsd: todaySpend,
    dailyLimitUsd: s.settings.dailyCostLimitUsd,
    projectedMonthlyUsd,
    monthlyAlertUsd,
    alertExceeded: projectedMonthlyUsd > monthlyAlertUsd,
    daysInMonth,
    dayOfMonth,
  };
}

/** Gateway Guardrails */
