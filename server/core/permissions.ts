export type PermissionTier = 'read' | 'write' | 'system' | 'dangerous';

export type ApprovalRule = 'auto' | 'policy' | 'require_approval' | 'blocked';

export interface PermissionDecision {
  tier: PermissionTier;
  action: string;
  rule: ApprovalRule;
  allowedImmediately: boolean;
  requiresOwnerApproval: boolean;
  reason: string;
}

export interface TierPolicyConfig {
  read: ApprovalRule;
  write: ApprovalRule;
  system: ApprovalRule;
  dangerous: ApprovalRule;
}

/**
 * Safe default permission policy:
 * - read: automatic
 * - write: automatic in workspace (policy-checked)
 * - system: requires owner approval
 * - dangerous: always requires owner approval
 */
export const DEFAULT_TIER_POLICY: TierPolicyConfig = {
  read: 'auto',
  write: 'auto',
  system: 'require_approval',
  dangerous: 'require_approval',
};

export function evaluatePermissionTier(params: {
  tier: PermissionTier;
  action: string;
  policy?: Partial<TierPolicyConfig>;
  lockdownActive?: boolean;
  isEmergencyRecovery?: boolean;
}): PermissionDecision {
  const effectivePolicy: TierPolicyConfig = {
    ...DEFAULT_TIER_POLICY,
    ...(params.policy || {}),
  };

  // Emergency lockdown blocks every mutating/system/dangerous action except explicit recovery/read
  if (params.lockdownActive && params.tier !== 'read' && !params.isEmergencyRecovery) {
    return {
      tier: params.tier,
      action: params.action,
      rule: 'blocked',
      allowedImmediately: false,
      requiresOwnerApproval: false,
      reason: 'Vészleállítás (LOCKDOWN) aktív — a művelet biztonsági okból blokkolva.',
    };
  }

  const rule = effectivePolicy[params.tier];

  if (rule === 'auto') {
    return {
      tier: params.tier,
      action: params.action,
      rule,
      allowedImmediately: true,
      requiresOwnerApproval: false,
      reason: `A(z) "${params.tier}" jogosultsági szint automatikusan engedélyezett.`,
    };
  }

  if (rule === 'blocked') {
    return {
      tier: params.tier,
      action: params.action,
      rule,
      allowedImmediately: false,
      requiresOwnerApproval: false,
      reason: `A(z) "${params.tier}" jogosultsági szint tiltott a jelenlegi szabályzat szerint.`,
    };
  }

  return {
    tier: params.tier,
    action: params.action,
    rule: 'require_approval',
    allowedImmediately: false,
    requiresOwnerApproval: true,
    reason: `A(z) "${params.tier}" jogosultsági szint tulajdonosi jóváhagyást igényel.`,
  };
}

export const PERMISSION_TIER_LABELS_HU: Record<PermissionTier, string> = {
  read: 'Olvasás',
  write: 'Írás',
  system: 'Rendszer',
  dangerous: 'Veszélyes',
};
