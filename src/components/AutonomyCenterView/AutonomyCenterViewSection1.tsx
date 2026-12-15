import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  DollarSign,
  Home,
  KeyRound,
  Lock,
  Network,
  OctagonAlert,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Undo2,
  Unlock,
  Zap,
} from 'lucide-react';
import type {
  AutonomousGoalCycle,
  AutonomyDecisionRecord,
  AutonomyRule,
  CircuitBreakerTaskRecord,
  CostAndEnergyReport,
  DeviceAdapterActionRecord,
  LanDeviceInventoryItem,
  PendingDeviceCredentialPrompt,
  SecuritySnapshot,
  Settings,
  SmartHomeHabitProposal,
  WeeklySelfEvaluationReport,
  WorldModelEdge,
  WorldModelNode,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';
import { AutonomyModeSelector } from '../AutonomyModeSelector';
import { CollapsibleSection } from '../ui/SharedPrimitives';
import type { UiComplexityMode } from '../../utils/uiPrefs';
import { AutonomyCenterViewSection1Section1 } from './AutonomyCenterViewSection1/AutonomyCenterViewSection1Section1';

const SecurityDefensePanel = lazy(() =>
  import('../SecurityDefensePanel').then((m) => ({ default: m.SecurityDefensePanel }))
);

const NetworkDevicesStudioPanel = lazy(() =>
  import('../NetworkDevicesStudioPanel').then((m) => ({ default: m.NetworkDevicesStudioPanel }))
);

const PrivacyCompliancePanel = lazy(() =>
  import('../PrivacyCompliancePanel').then((m) => ({ default: m.PrivacyCompliancePanel }))
);

const AdvancedAutonomyPanel = lazy(() =>
  import('../AdvancedAutonomyPanel').then((m) => ({ default: m.AdvancedAutonomyPanel }))
);

const ADAPTER_LABELS: Record<string, string> = {
  ssh: 'SSH',
  http_rest: 'HTTP/REST',
  mqtt: 'MQTT',
  home_assistant: 'Home Assistant',
  snmp: 'SNMP',
  openwrt_unifi: 'OpenWrt / UniFi',
  proxmox: 'Proxmox VE',
  synology_nas: 'Synology NAS',
  shelly_tasmota: 'Shelly / Tasmota',
  philips_hue: 'Philips Hue',
  ipp_printer: 'IPP',
  wol: 'Wake-on-LAN',
};

function isSecretFieldName(field: string): boolean {
  return /(pass|secret|token|key|community|pin)/i.test(field);
}

export function AutonomyCenterViewSection1(props: { ctx: Record<string, any> }) {
  const {
    bannerMsg,
    busyAction,
    categoryLabels,
    costEnergy,
    decCategory,
    decHighImpact,
    decQuery,
    decisionsToRender,
    deviceActionName,
    deviceActionParams,
    deviceControlLog,
    editRuleForm,
    editingRuleId,
    goalInput,
    habitProposals,
    handleDeviceControl,
    handleDiscover,
    handleGoalCycle,
    handleRestoreSnapshot,
    handleSavePromptCreds,
    handleUndoDeviceAction,
    handleUnlock,
    handleWatchdog,
    intlLocale,
    latestBench,
    loadAll,
    networkData,
    nlPreviewText,
    nlRuleText,
    onNavigate,
    onOpenAdvancedSettings,
    onRefreshState,
    panelTab,
    promptCredInputs,
    roomDrafts,
    rulesList,
    scanTargetsInput,
    setBusyAction,
    setDecCategory,
    setDecHighImpact,
    setDecQuery,
    setDeviceActionName,
    setDeviceActionParams,
    setEditRuleForm,
    setEditingRuleId,
    setGoalInput,
    setNlPreviewText,
    setNlRuleText,
    setPromptCredInputs,
    setRoomDrafts,
    setScanTargetsInput,
    setUnlockPw,
    settings,
    statusData,
    t,
    tx,
    uiComplexityMode,
    unlockPw,
  } = props.ctx;
  return (
    <>
      <AutonomyCenterViewSection1Section1
        ctx={{
          bannerMsg,
          busyAction,
          categoryLabels,
          costEnergy,
          decCategory,
          decHighImpact,
          decQuery,
          decisionsToRender,
          deviceActionName,
          deviceActionParams,
          deviceControlLog,
          editRuleForm,
          editingRuleId,
          goalInput,
          habitProposals,
          handleDeviceControl,
          handleDiscover,
          handleGoalCycle,
          handleRestoreSnapshot,
          handleSavePromptCreds,
          handleUndoDeviceAction,
          handleUnlock,
          handleWatchdog,
          intlLocale,
          latestBench,
          loadAll,
          networkData,
          nlPreviewText,
          nlRuleText,
          onNavigate,
          onOpenAdvancedSettings,
          onRefreshState,
          panelTab,
          promptCredInputs,
          roomDrafts,
          rulesList,
          scanTargetsInput,
          setBusyAction,
          setDecCategory,
          setDecHighImpact,
          setDecQuery,
          setDeviceActionName,
          setDeviceActionParams,
          setEditRuleForm,
          setEditingRuleId,
          setGoalInput,
          setNlPreviewText,
          setNlRuleText,
          setPromptCredInputs,
          setRoomDrafts,
          setScanTargetsInput,
          setUnlockPw,
          settings,
          statusData,
          t,
          tx,
          uiComplexityMode,
          unlockPw,
        }}
      />
    </>
  );
}
