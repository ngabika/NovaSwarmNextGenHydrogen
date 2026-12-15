import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  Activity,
  Box,
  Check,
  Clock,
  Cpu,
  Download,
  FileCode2,
  Flame,
  HardDrive,
  HeartPulse,
  History,
  KeyRound,
  Lock,
  Network,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Shield,
  ShieldCheck,
  Stethoscope,
  Terminal,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import type {
  ApprovalRequest,
  AuditLogEntry,
  BackupPoint,
  ClusterNode,
  CronTask,
  HardwareMetrics,
  LanguageCode,
  NovaSwarmState,
  OtaVersionStatus,
  PhoenixAutonomyStatus,
  SandboxCapabilities,
  Settings,
  SshHostProfile,
  SslWatchTarget,
  SudoCheckStatus,
  UptimeTarget,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';
import { InfoHint } from '../InfoHint';
import type { UiComplexityMode } from '../../utils/uiPrefs';
import { SystemOpsViewSection1 } from '../SystemOpsView/SystemOpsViewSection1';
import { SystemOpsViewSection2 } from '../SystemOpsView/SystemOpsViewSection2';
import { SystemOpsViewSection3 } from '../SystemOpsView/SystemOpsViewSection3';
import { SystemOpsViewSection4 } from '../SystemOpsView/SystemOpsViewSection4';

const HardwareNetLabPanel = lazy(() =>
  import('../HardwareNetLabPanel').then((m) => ({ default: m.HardwareNetLabPanel }))
);

const MigrationAutopilotLabPanel = lazy(() =>
  import('../MigrationAutopilotLabPanel').then((m) => ({ default: m.MigrationAutopilotLabPanel }))
);

const AutonomyRulesLabPanel = lazy(() =>
  import('../AutonomyRulesLabPanel').then((m) => ({ default: m.AutonomyRulesLabPanel }))
);

const KnowledgeOpsLabPanel = lazy(() =>
  import('../KnowledgeOpsLabPanel').then((m) => ({ default: m.KnowledgeOpsLabPanel }))
);

const EcosystemBlueprintsLabPanel = lazy(() =>
  import('../EcosystemBlueprintsLabPanel').then((m) => ({ default: m.EcosystemBlueprintsLabPanel }))
);

const PiOpsPanel = lazy(() => import('../PiOpsPanel').then((m) => ({ default: m.PiOpsPanel })));

const PlatformFoundationsPanel = lazy(() =>
  import('../PlatformFoundationsPanel').then((m) => ({ default: m.PlatformFoundationsPanel }))
);

const AutonomyCenterView = lazy(() =>
  import('../AutonomyCenterView').then((m) => ({ default: m.AutonomyCenterView }))
);

const TestingQualityPanel = lazy(() =>
  import('../TestingQualityPanel').then((m) => ({ default: m.TestingQualityPanel }))
);

const RemoteAccessPanel = lazy(() =>
  import('../RemoteAccessPanel').then((m) => ({ default: m.RemoteAccessPanel }))
);

export function SystemOpsViewPart1(props: { ctx: Record<string, any> }) {
  const {
    auditLogs,
    backups,
    clusterNodes,
    composeStack,
    composeYaml,
    cronExpr,
    cronName,
    cronPrompt,
    cronTasks,
    diagData,
    diffPath,
    diffReplace,
    diffSearch,
    diskData,
    dockerData,
    dockerLogs,
    docs,
    doctorData,
    envMsg,
    envVars,
    fwData,
    fwRule,
    gitHistory,
    handleAddCron,
    handleAddSsl,
    handleAddUptimeTarget,
    handleApplyOta,
    handleCheckOta,
    handleCreateBackup,
    handleDestructiveProof,
    handleFetchOtaDiff,
    handleInspectCommit,
    handleOsUpgrade,
    handleResolveApproval,
    handleRestoreBackup,
    handleRollbackCommit,
    handleRunHeartbeat,
    handleRunUptimeChecks,
    handleSelfMod,
    handleTelegramCmd,
    hardeningData,
    hardware,
    hbResult,
    hbRunning,
    hwSensors,
    infraMsg,
    intlLocale,
    lanData,
    linuxCron,
    loadDiagAndEnv,
    loadInfra,
    netResult,
    netTarget,
    onNavigate,
    onOpenAdvancedSettings,
    onRefreshState,
    ota,
    otaApplyMsg,
    otaCommits,
    otaDiff,
    pendingApprovals,
    phoenixAutonomy,
    phoenixSaving,
    proofResult,
    proxyData,
    proxyDomain,
    proxyKind,
    proxyPort,
    proxyTplOut,
    pwInput,
    pwResult,
    requestedInnerTab,
    requestedSubTab,
    rsyncTarget,
    sandboxBackend,
    sandboxCapabilities,
    selectedDiff,
    selfModContent,
    selfModMsg,
    selfModPath,
    setComposeStack,
    setComposeYaml,
    setCronExpr,
    setCronName,
    setCronPrompt,
    setDiffPath,
    setDiffReplace,
    setDiffSearch,
    setDockerLogs,
    setDoctorData,
    setEnvMsg,
    setEnvVars,
    setFwRule,
    setInfraMsg,
    setNetResult,
    setNetTarget,
    setOtaApplyMsg,
    setPhoenixSaving,
    setProxyDomain,
    setProxyKind,
    setProxyPort,
    setProxyTplOut,
    setPwInput,
    setPwResult,
    setRsyncTarget,
    setSelfModContent,
    setSelfModMsg,
    setSelfModPath,
    setSshCmd,
    setSshHost,
    setSshName,
    setSshOut,
    setSshPort,
    setSshUser,
    setSslHost,
    setSslPort,
    setSubTab,
    setSudoChecking,
    setSudoLocal,
    setSystemdAnalysis,
    setSystemdDetails,
    setTgCmd,
    setUpExpect,
    setUpName,
    setUpUrl,
    setVaultPass,
    setVaultPath,
    setVaultResult,
    settings,
    sshCmd,
    sshHost,
    sshName,
    sshOut,
    sshPort,
    sshProfiles,
    sshUser,
    sslHost,
    sslPort,
    sslTargets,
    state,
    subTab,
    sudoChecking,
    sudoLocal,
    systemdAnalysis,
    systemdData,
    systemdDetails,
    t,
    tgCmd,
    tgReply,
    tx,
    uiComplexityMode,
    upChecking,
    upExpect,
    upName,
    upUrl,
    uptimeTargets,
    vaultPass,
    vaultPath,
    vaultResult,
    vpnData,
  } = props.ctx;
  return (
    <>
      <div className="space-y-6">
        {/* Sub-navigation bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/70 rounded-lg">
            {(
              [
                {
                  id: 'ops',
                  label: tx('Üzemeltetés & Mentés'),
                  hint: tx(
                    'Jóváhagyásra váró műveletek, uptime és SSL figyelés, valamint teljes biztonsági mentések és visszaállítás.'
                  ),
                },
                {
                  id: 'pi_ops',
                  label: tx('Pi Üzemeltetés'),
                  hint: tx(
                    'Tárhely-elhasználódás, hőfok/feszültség előrejelzés, öngyógyítás, tisztító, NUT UPS és 30 napos napló.'
                  ),
                },
                {
                  id: 'platform',
                  label: tx('Platform & Modul-áruház'),
                  hint: tx(
                    'Bővítmény-piactér szigorú sandboxszal, Feature Flagek, SQLite migrációk, OpenAPI tokenek, Önteszt és „Mit tud?” katalógus.'
                  ),
                },
                {
                  id: 'autonomy_center',
                  label: tx('Autonómia központ'),
                  hint: tx(
                    'Totális autonómia garanciák, LOCKDOWN vészleállító, biztonsági visszaállítási pontok, LAN felderítés és döntési napló.'
                  ),
                },
                {
                  id: 'remote_access',
                  label: 'Távoli elérés és telefonok',
                  hint: 'Android párosítás, eszközkulcsos hitelesítés, jogosultságok, útvonal-lépcső (LAN/Tailscale/WireGuard/relé) és diagnosztika.',
                },
                {
                  id: 'selfmod',
                  label: tx('Önfejlesztés & Frissítés'),
                  hint: tx(
                    'A program önmódosító előzményei és hivatalos GitHub frissítések ellenőrzése vagy telepítése.'
                  ),
                },
                {
                  id: 'infra',
                  label: tx('Szerver & Konténerek'),
                  hint: tx(
                    'Docker konténerek, Linux szolgáltatások (systemd), helyi eszközök, VPN és távoli SSH gépek kezelése.'
                  ),
                },
                {
                  id: 'pi_hw_b4',
                  label: tx('Hardver & Fájlok'),
                  hint: tx(
                    'Hőmérséklet, Raspberry Pi szenzorok, behatolás-szűrő, okosmérő, fájlböngésző és saját állapotdobozok.'
                  ),
                },
                {
                  id: 'b5_migrate',
                  label: tx('Költöztető & Önhangolás'),
                  hint: tx(
                    'Egygombos átköltöztetés másik Linux gépre SSH-n keresztül, és hardverhez igazított teljesítmény-optimalizálás.'
                  ),
                },
                {
                  id: 'b6_apex',
                  label: tx('Hálózat & Tartalék'),
                  hint: tx(
                    'Haladó hálózati eszközök, tartalék csomópontok és megbízhatósági ellenőrzések.'
                  ),
                },
                {
                  id: 'b7_universe',
                  label: tx('Életvitel & Automaták'),
                  hint: tx('Napi rutinokat segítő gyors automaták, árfolyam- és üzemmód-vezérlők.'),
                },
                {
                  id: 'b8_omni',
                  label: tx('Tudás & Tervező Stúdió'),
                  hint: tx(
                    'Személyiségek (personák), ténybank, döntési mátrixok, célfák és további segédeszközök.'
                  ),
                },
                {
                  id: 'qa_studio',
                  label: tx('Tesztelés & Minőség'),
                  hint: tx(
                    '300/300 funkció önteszt-jegyzék, kaosz-tesztek, Pi benchmark, CI biztonság és hatáselemző.'
                  ),
                },
                {
                  id: 'diagnostics',
                  label: tx('Diagnosztika & Naplók'),
                  hint: tx(
                    'Biztonsági pontszám, környezeti változók, ütemezett feladatok, hibakereső és aláírt auditnapló export.'
                  ),
                },
              ] as const
            ).map((tabItem: any) => (
              <div key={tabItem.id} className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => setSubTab(tabItem.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    subTab === tabItem.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tabItem.label}
                </button>
                <InfoHint theme="light" label={tabItem.label} description={tabItem.hint} />
              </div>
            ))}
          </div>
        </div>

        {/* Real-time Hardware Telemetry */}
        {hardware && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Cpu className="h-4 w-4 text-slate-600" />
                {tx('Valós Idejű Hardver Monitor ({0})', hardware.cpuModel)}
              </h2>
              {hardware.throttledReason && (
                <span className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded">
                  {hardware.throttledReason}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-1">
              <div>
                <div className="text-xs text-slate-500">{tx('CPU Terhelés')}</div>
                <div className="text-lg font-mono font-semibold tabular-nums">
                  {tx('{0}% · {1} mag', hardware.cpuLoadPercent, hardware.cpuCores)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{tx('RAM Memória')}</div>
                <div className="text-lg font-mono font-semibold tabular-nums">
                  {hardware.ramUsedMb} / {hardware.ramTotalMb} MB
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{tx('Tárhely')}</div>
                <div className="text-lg font-mono font-semibold tabular-nums">
                  {hardware.diskUsedGb} / {hardware.diskTotalGb} GB
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{tx('Hőmérséklet')}</div>
                <div className="text-lg font-mono font-semibold tabular-nums">
                  {hardware.temperatureCelsius !== null
                    ? `${hardware.temperatureCelsius}°C`
                    : 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{tx('Akkumulátor')}</div>
                <div className="text-lg font-mono font-semibold tabular-nums">
                  {hardware.batteryPercent !== null
                    ? `${hardware.batteryPercent}% (${hardware.isCharging ? 'AC' : tx('Akku')})`
                    : tx('Asztali / AC')}
                </div>
              </div>
            </div>
          </div>
        )}

        <SystemOpsViewSection1
          ctx={{
            backups,
            handleAddSsl,
            handleAddUptimeTarget,
            handleCreateBackup,
            handleOsUpgrade,
            handleResolveApproval,
            handleRestoreBackup,
            handleRunHeartbeat,
            handleRunUptimeChecks,
            hbResult,
            hbRunning,
            intlLocale,
            onRefreshState,
            pendingApprovals,
            phoenixAutonomy,
            phoenixSaving,
            setPhoenixSaving,
            setSslHost,
            setSslPort,
            setSudoChecking,
            setSudoLocal,
            setUpExpect,
            setUpName,
            setUpUrl,
            settings,
            sslHost,
            sslPort,
            sslTargets,
            subTab,
            sudoChecking,
            sudoLocal,
            t,
            tx,
            upChecking,
            upExpect,
            upName,
            upUrl,
            uptimeTargets,
          }}
        />

        <SystemOpsViewSection2
          ctx={{
            diffPath,
            diffReplace,
            diffSearch,
            gitHistory,
            handleApplyOta,
            handleCheckOta,
            handleDestructiveProof,
            handleFetchOtaDiff,
            handleInspectCommit,
            handleRollbackCommit,
            handleSelfMod,
            onRefreshState,
            ota,
            otaApplyMsg,
            otaCommits,
            otaDiff,
            proofResult,
            sandboxBackend,
            sandboxCapabilities,
            selectedDiff,
            selfModContent,
            selfModMsg,
            selfModPath,
            setDiffPath,
            setDiffReplace,
            setDiffSearch,
            setOtaApplyMsg,
            setSelfModContent,
            setSelfModMsg,
            setSelfModPath,
            subTab,
            t,
            tx,
          }}
        />

        <SystemOpsViewSection3
          ctx={{
            clusterNodes,
            composeStack,
            composeYaml,
            diskData,
            dockerData,
            dockerLogs,
            fwData,
            fwRule,
            hwSensors,
            infraMsg,
            lanData,
            linuxCron,
            loadInfra,
            netResult,
            netTarget,
            onRefreshState,
            proxyData,
            proxyDomain,
            proxyKind,
            proxyPort,
            proxyTplOut,
            rsyncTarget,
            setComposeStack,
            setComposeYaml,
            setDockerLogs,
            setFwRule,
            setInfraMsg,
            setNetResult,
            setNetTarget,
            setProxyDomain,
            setProxyKind,
            setProxyPort,
            setProxyTplOut,
            setRsyncTarget,
            setSshCmd,
            setSshHost,
            setSshName,
            setSshOut,
            setSshPort,
            setSshUser,
            setSystemdAnalysis,
            setSystemdDetails,
            setVaultPass,
            setVaultPath,
            setVaultResult,
            sshCmd,
            sshHost,
            sshName,
            sshOut,
            sshPort,
            sshProfiles,
            sshUser,
            state,
            subTab,
            systemdAnalysis,
            systemdData,
            systemdDetails,
            tx,
            vaultPass,
            vaultPath,
            vaultResult,
            vpnData,
          }}
        />

        <SystemOpsViewSection4
          ctx={{
            auditLogs,
            cronExpr,
            cronName,
            cronPrompt,
            cronTasks,
            diagData,
            docs,
            doctorData,
            envMsg,
            envVars,
            handleAddCron,
            handleTelegramCmd,
            hardeningData,
            intlLocale,
            loadDiagAndEnv,
            onRefreshState,
            pwInput,
            pwResult,
            setCronExpr,
            setCronName,
            setCronPrompt,
            setDoctorData,
            setEnvMsg,
            setEnvVars,
            setPwInput,
            setPwResult,
            setTgCmd,
            subTab,
            tgCmd,
            tgReply,
            tx,
          }}
        />
        {subTab === 'pi_hw_b4' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Hardver & Fájlok betöltése...')}
              </div>
            }
          >
            <HardwareNetLabPanel state={state} onRefreshState={onRefreshState} />
          </Suspense>
        )}
        {subTab === 'b5_migrate' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Költöztető & Optimalizáló betöltése...')}
              </div>
            }
          >
            <MigrationAutopilotLabPanel state={state} onRefreshState={onRefreshState} />
          </Suspense>
        )}
        {subTab === 'b6_apex' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">{tx('Labor & Hálózat betöltése...')}</div>
            }
          >
            <AutonomyRulesLabPanel state={state} onRefreshState={onRefreshState} />
          </Suspense>
        )}
        {subTab === 'b7_universe' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Eszköztár & Készségek betöltése...')}
              </div>
            }
          >
            <KnowledgeOpsLabPanel state={state} onRefreshState={onRefreshState} />
          </Suspense>
        )}
        {subTab === 'b8_omni' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">{tx('Képesség Stúdió betöltése...')}</div>
            }
          >
            <EcosystemBlueprintsLabPanel
              state={state}
              requestedInnerTab={requestedInnerTab}
              onRefreshState={onRefreshState}
            />
          </Suspense>
        )}
        {subTab === 'pi_ops' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Pi Rendszerüzemeltetési modul betöltése...')}
              </div>
            }
          >
            <PiOpsPanel onRefreshState={onRefreshState} />
          </Suspense>
        )}
        {subTab === 'platform' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">{tx('Betöltés folyamatban...')}</div>
            }
          >
            <PlatformFoundationsPanel
              state={state}
              requestedInnerTab={requestedInnerTab}
              onNavigate={onNavigate}
              onRefreshState={onRefreshState}
            />
          </Suspense>
        )}
        {subTab === 'autonomy_center' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Autonómia központ betöltése...')}
              </div>
            }
          >
            <AutonomyCenterView
              requestedSubTab={requestedSubTab}
              uiComplexityMode={uiComplexityMode}
              onNavigate={onNavigate}
              onOpenAdvancedSettings={onOpenAdvancedSettings}
              onRefreshState={onRefreshState}
            />
          </Suspense>
        )}
        {subTab === 'qa_studio' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Tesztelés és minőségstúdió betöltése...')}
              </div>
            }
          >
            <TestingQualityPanel onRefreshState={onRefreshState} />
          </Suspense>
        )}
        {subTab === 'remote_access' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                Távoli elérés és telefonok betöltése...
              </div>
            }
          >
            <RemoteAccessPanel />
          </Suspense>
        )}
      </div>
    </>
  );
}
