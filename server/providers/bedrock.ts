export const BEDROCK_REGION_PATTERN = /^[a-z]{2}-[a-z]+-\d$/;

/**
 * Validates an AWS region and returns the exact Bedrock control-plane & runtime hosts.
 * Never allows a wildcard `*.amazonaws.com` suffix.
 */
export function buildBedrockAllowedHosts(region: string): string[] {
  const cleanRegion = String(region || '')
    .trim()
    .toLowerCase();
  if (!BEDROCK_REGION_PATTERN.test(cleanRegion)) {
    throw new Error(`Érvénytelen AWS Bedrock régió: ${cleanRegion}`);
  }
  return [`bedrock.${cleanRegion}.amazonaws.com`, `bedrock-runtime.${cleanRegion}.amazonaws.com`];
}

/**
 * Parses an Amazon Bedrock API key stored either as:
 * - plain Bearer API key (`ABSK...`) using `AWS_BEDROCK_REGION` (default `us-east-1`)
 * - region-prefixed form (`eu-central-1::ABSK...`)
 */
export function parseBedrockKeyAndRegion(rawSecret: string): {
  region: string;
  apiKey: string;
} {
  const trimmed = String(rawSecret || '').trim();
  const sepIdx = trimmed.indexOf('::');
  if (sepIdx > 0) {
    const candidateRegion = trimmed.slice(0, sepIdx).trim().toLowerCase();
    const apiKey = trimmed.slice(sepIdx + 2).trim();
    if (!BEDROCK_REGION_PATTERN.test(candidateRegion)) {
      throw new Error(`Érvénytelen AWS Bedrock régió: ${candidateRegion}`);
    }
    return { region: candidateRegion, apiKey };
  }
  const envRegion = String(process.env.AWS_BEDROCK_REGION || 'us-east-1')
    .trim()
    .toLowerCase();
  const region = BEDROCK_REGION_PATTERN.test(envRegion) ? envRegion : 'us-east-1';
  return { region, apiKey: trimmed };
}

/**
 * Automatically adds the geo inference-profile prefix (e.g. `us.`, `eu.`, `ap.`) for
 * Bedrock Anthropic Claude models when omitted, since on-demand calls without it fail
 * with ValidationException on AWS Bedrock.
 */
export function normalizeBedrockModelId(modelId: string, region: string): string {
  const cleanId = String(modelId || '').trim();
  if (!cleanId) return 'amazon.nova-lite-v1:0';
  if (/^(us|eu|ap|global)\./i.test(cleanId)) {
    return cleanId;
  }
  if (/^anthropic\.claude-/i.test(cleanId)) {
    const cleanRegion = String(region || 'us-east-1')
      .trim()
      .toLowerCase();
    const prefix = cleanRegion.startsWith('eu-')
      ? 'eu'
      : cleanRegion.startsWith('ap-')
        ? 'ap'
        : 'us';
    return `${prefix}.${cleanId}`;
  }
  return cleanId;
}
