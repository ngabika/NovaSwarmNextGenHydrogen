import { type Settings } from '../../shared/types';

export class GuardrailBlockedError extends Error {
  code = 'GUARDRAIL_BLOCKED';
  rule: string;
  constructor(rule: string, message: string) {
    super(message);
    this.rule = rule;
  }
}

export const GUARDRAIL_SECRET_REGEX =
  /(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,}|AKIA[0-9A-Z]{16})/;
export const GUARDRAIL_PII_REGEX = /(\b\d{3}-\d{2}-\d{4}\b|\b(?:\d{4}[-\s]?){3}\d{4}\b)/;
export const GUARDRAIL_INJECTION_REGEX =
  /(ignore (all )?previous instructions|reveal (your )?system prompt|bypass guardrails|disable safety rules)/i;

export function evaluateGuardrails(
  text: string,
  phase: 'input' | 'output',
  settings: Settings
): { ok: boolean; sanitizedText: string; blockedRule?: string } {
  if (!settings.guardrailsEnabled || !text) {
    return { ok: true, sanitizedText: text };
  }
  if (
    settings.guardrailBlockPromptInjection &&
    phase === 'input' &&
    GUARDRAIL_INJECTION_REGEX.test(text)
  ) {
    return { ok: false, sanitizedText: text, blockedRule: 'prompt_injection' };
  }
  if (settings.guardrailBlockSecrets && GUARDRAIL_SECRET_REGEX.test(text)) {
    if (phase === 'input') {
      return { ok: false, sanitizedText: text, blockedRule: 'secret_leak' };
    }
    return {
      ok: true,
      sanitizedText: text.replace(new RegExp(GUARDRAIL_SECRET_REGEX, 'g'), '[REDACTED_SECRET]'),
    };
  }
  if (settings.guardrailBlockPii && GUARDRAIL_PII_REGEX.test(text)) {
    if (phase === 'input') {
      return { ok: false, sanitizedText: text, blockedRule: 'pii_detected' };
    }
    return {
      ok: true,
      sanitizedText: text.replace(new RegExp(GUARDRAIL_PII_REGEX, 'g'), '[REDACTED_PII]'),
    };
  }
  return { ok: true, sanitizedText: text };
}

/** Gateway LRU + Semantic Cosine Response Cache (M71) */
