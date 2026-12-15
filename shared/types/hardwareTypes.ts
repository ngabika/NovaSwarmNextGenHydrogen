export type HardwareTierId =
  'ultra_light_pi' | 'mid_sbc_vps' | 'standard_desktop' | 'workstation_gpu';
export interface HardwareAdaptiveProfile {
  tier: HardwareTierId;
  tierLabel: string;
  arch: string;
  cpuCores: number;
  ramTotalMb: number;
  ramAvailableMb: number;
  swapTotalMb: number;
  storageKind: 'sd_or_emmc' | 'ssd_or_nvme' | 'unknown';
  hasGpu: boolean;
  gpuName: string;
  recommendedOllamaModel: string;
  recommendedNumCtx: number;
  recommendedHeapMb: number;
  recommendedConcurrency: number;
  recommendedHeartbeatMinutes: number;
  recommendedNightShiftMinutes: number;
  recommendedDreamIdleMinutes: number;
  recommendedOllamaIdleUnloadMinutes: number;
  recommendedCpuThreshold: number;
  recommendedRamWatchdogPercent: number;
  sdCardSparingRecommended: boolean;
  hybridLocalFirstRecommended: boolean;
  detectedAt: string;
  appliedNotes: string[];
  /** Extended hardware-aware local Ollama selector fields */
  boardModel?: string;
  isRaspberryPi?: boolean;
  ramFreeMb?: number;
  diskFreeMb?: number;
  gpuVendor?: 'nvidia' | 'amd' | 'apple' | 'intel_igpu' | 'none';
  gpuVramMb?: number;
  cpuFlags?: string[];
  zramPresent?: boolean;
  recommendedFastModel?: string;
  recommendedCodeModel?: string;
  recommendedEmbeddingModel?: string;
  recommendedVisionModel?: string;
  recommendedGpuLayers?: number;
  recommendedParallelism?: number;
  singleModelMutex?: boolean;
  estimatedTokensPerSec?: number;
}

/** Batch 5: One-Shot SSH Host Migration Record */
export interface MigrationRunRecord {
  id: string;
  targetIp: string;
  sshPort: number;
  username: string;
  targetAppPort: number;
  stopOldInstance: boolean;
  status: 'idle' | 'running' | 'completed' | 'failed';
  stage: string;
  targetHardwareSummary?: string;
  newUrl?: string;
  logs: string[];
  startedAt: string;
  completedAt?: string;
  error?: string;
}

/** Batch 5: Visual Page Change Detector Item */
export interface VisualWatchItem {
  id: string;
  name: string;
  url: string;
  lastScreenshotHash?: string;
  lastDomHash?: string;
  lastCapturedBase64?: string;
  lastCheckedAt?: string;
  lastChangedAt?: string;
  changeCount: number;
  lastStatusNote?: string;
}

/** Batch 5: Proactive Second Self Event */
export interface ProactiveRuleEvent {
  id: string;
  kind:
    | 'morning_brief'
    | 'evening_brief'
    | 'inbox_triage'
    | 'self_heal'
    | 'ram_watchdog'
    | 'thermal_fan';
  title: string;
  summary: string;
  notifiedTelegram: boolean;
  createdAt: string;
}

/** Batch 6: Natural Event-Action Rule Engine ("Ha ez történik -> Csináld ezt") */
export type AutonomyRuleTriggerKind =
  | 'ram_above'
  | 'cpu_above'
  | 'temp_above'
  | 'disk_above'
  | 'uptime_down'
  | 'new_lan_mac'
  | 'manual_event';
export type AutonomyRuleActionKind =
  | 'ram_cleanup'
  | 'telegram_notify'
  | 'run_agent_prompt'
  | 'gpio_set'
  | 'wol_wake'
  | 'docker_heal'
  | 'speak_tts';
