export {
  recordLoginEvent,
  getLoginHistoryAndDevices,
  setKnownDeviceTrust,
  evaluateSecretRotationReminders,
  maskSecretsInLogsAndText,
  getMaskedAuditTail,
  evaluateOutboundAgentUrl,
  updateOutboundToolAllowlist,
  detectPromptInjectionPayload,
  runAttackSimulationSuite,
  computeDetailedSecurityScore,
} from './defensiveSuite/part1';
export {
  classifyAgentActionsByRisk,
  searchExportAndVerifyAuditLogs,
  scanLocalPackagesForVulnerabilities,
  runTempBackupRestoreVerification,
} from './defensiveSuite/part2';
export type { OfflineAdvisoryRule } from './defensiveSuite/part2';
