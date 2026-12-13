import { z } from 'zod';
import { DEFAULT_TIER_POLICY, type TierPolicyConfig } from './permissions';

export const ApprovalRuleSchema = z.enum(['auto', 'policy', 'require_approval', 'blocked']);

export const TierPolicySchema = z.object({
  read: ApprovalRuleSchema.default(DEFAULT_TIER_POLICY.read),
  write: ApprovalRuleSchema.default(DEFAULT_TIER_POLICY.write),
  system: ApprovalRuleSchema.default(DEFAULT_TIER_POLICY.system),
  dangerous: ApprovalRuleSchema.default(DEFAULT_TIER_POLICY.dangerous),
});

export const ProviderIdSchema = z.enum([
  'gemini',
  'openai',
  'anthropic',
  'openrouter',
  'bedrock',
  'ollama',
]);

export const ProviderBudgetRuleSchema = z.object({
  dailyLimitUsd: z.number().min(0).default(0),
  monthlyLimitUsd: z.number().min(0).default(0),
  warnRatio: z.number().gt(0).lte(1).default(0.8),
  hardStop: z.boolean().default(true),
});

/**
 * Single source of truth for NovaSwarm runtime configuration.
 * Security-first defaults:
 * - passwordRequired: true
 * - lanOnly: true
 * - allowNopasswdSudo: false
 * - sandboxRequired: true
 * - remoteAccessEnabled: false
 */
export const NovaSwarmConfigSchema = z.object({
  port: z.number().int().min(1024).max(65535).default(3000),
  host: z.string().min(1).default('127.0.0.1'),
  lanOnly: z.boolean().default(true),
  passwordRequired: z.boolean().default(true),
  allowNopasswdSudo: z.boolean().default(false),
  sandboxRequired: z.boolean().default(true),
  remoteAccessEnabled: z.boolean().default(false),
  awsBedrockRegion: z
    .string()
    .regex(/^[a-z]{2}-[a-z]+-\d$/)
    .default('us-east-1'),
  ollamaUrl: z.string().url().default('http://127.0.0.1:11434'),
  tierPolicy: TierPolicySchema.default(DEFAULT_TIER_POLICY as TierPolicyConfig),
  providerBudgets: z.record(z.string(), ProviderBudgetRuleSchema).default({}),
});

export type NovaSwarmConfig = z.infer<typeof NovaSwarmConfigSchema>;

export const SAFE_DEFAULT_CONFIG: NovaSwarmConfig = NovaSwarmConfigSchema.parse({});

export function loadValidatedConfig(
  overrides: Record<string, unknown> = {},
  env: NodeJS.ProcessEnv = process.env
): NovaSwarmConfig {
  const fromEnv: Record<string, unknown> = {};
  if (env.PORT && Number.isInteger(Number(env.PORT))) {
    fromEnv.port = Number(env.PORT);
  }
  if (env.AWS_BEDROCK_REGION && /^[a-z]{2}-[a-z]+-\d$/i.test(env.AWS_BEDROCK_REGION.trim())) {
    fromEnv.awsBedrockRegion = env.AWS_BEDROCK_REGION.trim().toLowerCase();
  }
  if (env.OLLAMA_URL) {
    fromEnv.ollamaUrl = env.OLLAMA_URL;
  }
  if (env.NOVASWARM_LAN_ONLY === 'false') {
    fromEnv.lanOnly = false;
  }
  if (env.NOVASWARM_ALLOW_PASSWORDLESS_LAN === 'true') {
    fromEnv.passwordRequired = false;
  }
  if (env.NOVASWARM_ALLOW_NOPASSWD_SUDO === 'true') {
    fromEnv.allowNopasswdSudo = true;
  }
  if (env.NOVASWARM_WITH_REMOTE_ACCESS === '1' || env.NOVASWARM_WITH_REMOTE_ACCESS === 'true') {
    fromEnv.remoteAccessEnabled = true;
  }

  return NovaSwarmConfigSchema.parse({
    ...fromEnv,
    ...overrides,
  });
}

export function validateApiPayload<T>(schema: z.ZodType<T>, payload: unknown): T {
  const result = schema.safeParse(payload);
  if (!result.success) {
    const details = result.error.issues
      .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
      .join('; ');
    throw new Error(`Érvénytelen API kérés: ${details}`);
  }
  return result.data;
}
