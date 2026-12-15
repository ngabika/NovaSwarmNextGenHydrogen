export {
  InviolableGuaranteeError,
  UntrustedInjectionBlockedError,
  CircuitBreakerOpenError,
  resolveLockdownFileCandidates,
  getPrimaryLockdownFilePath,
  isLockdownFilePresent,
  isSystemLockedDown,
  createSecuritySnapshot,
  restoreSecuritySnapshot,
  activateEmergencyLockdown,
  unlockEmergencyLockdown,
  recordAutonomyDecision,
  notifyExceptionToTelegram,
  flushDailyExceptionDigest,
  tagUntrustedContent,
  detectUntrustedInjectionDirectives,
  evaluateUntrustedActionGuard,
  runSecurityWatchdog,
  isTaskCircuitOpen,
  resetTaskCircuit,
  recordTaskExecutionOutcome,
} from './totalAutonomy/part1';
export type { WatchdogProbes } from './totalAutonomy/part1';
export {
  applyAgentSettingsAdmin,
  toggleTotalAutonomyMode,
  getTotalAutonomySummary,
} from './totalAutonomy/part2';
