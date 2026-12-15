import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  Compass,
  CreditCard,
  Download,
  Eye,
  GitBranch,
  Globe,
  HeartPulse,
  Home,
  ListChecks,
  Mail,
  Mic,
  Package,
  Play,
  Plus,
  RefreshCw,
  Reply,
  Rss,
  Share2,
  Sliders,
  Timer,
  Trash2,
  Upload,
  Users,
  Wallet,
  Webhook,
  Workflow,
  Youtube,
} from 'lucide-react';
import type { NovaSwarmState, ScheduleAwareness, WorkflowStep } from '../../../shared/types';
import { useLocale } from '../../locales/translations';
import { InfoHint } from '../InfoHint';
import { EcosystemViewSection1 } from '../EcosystemView/EcosystemViewSection1';
import { EcosystemViewSection2 } from '../EcosystemView/EcosystemViewSection2';
import { EcosystemViewSection3 } from '../EcosystemView/EcosystemViewSection3';
import { EcosystemViewSection4 } from '../EcosystemView/EcosystemViewSection4';
import { EcosystemViewSection5 } from '../EcosystemView/EcosystemViewSection5';
import { EcosystemViewSection6 } from '../EcosystemView/EcosystemViewSection6';
import { EcosystemViewSection7 } from '../EcosystemView/EcosystemViewSection7';
import { EcosystemViewSection8 } from '../EcosystemView/EcosystemViewSection8';
import { EcosystemViewSection9 } from '../EcosystemView/EcosystemViewSection9';
import { EcosystemViewSection10 } from '../EcosystemView/EcosystemViewSection10';
import { EcosystemViewSection11 } from '../EcosystemView/EcosystemViewSection11';

const LifePortalLabPanel = lazy(() =>
  import('../LifePortalLabPanel').then((m) => ({ default: m.LifePortalLabPanel }))
);

const LifeAutopilotLabPanel = lazy(() =>
  import('../LifeAutopilotLabPanel').then((m) => ({ default: m.LifeAutopilotLabPanel }))
);

const AutomationStudioPanel = lazy(() =>
  import('../AutomationStudioPanel').then((m) => ({ default: m.AutomationStudioPanel }))
);

const CommunicationHubPanel = lazy(() =>
  import('../CommunicationHubPanel').then((m) => ({ default: m.CommunicationHubPanel }))
);

const AgendaProductivityPanel = lazy(() =>
  import('../AgendaProductivityPanel').then((m) => ({ default: m.AgendaProductivityPanel }))
);

const PersonalFinancePanel = lazy(() =>
  import('../PersonalFinancePanel').then((m) => ({ default: m.PersonalFinancePanel }))
);

const HealthLifestylePanel = lazy(() =>
  import('../HealthLifestylePanel').then((m) => ({ default: m.HealthLifestylePanel }))
);

const TravelLocalPanel = lazy(() =>
  import('../TravelLocalPanel').then((m) => ({ default: m.TravelLocalPanel }))
);

const FamilyHomePanel = lazy(() =>
  import('../FamilyHomePanel').then((m) => ({ default: m.FamilyHomePanel }))
);

const BusinessSuitePanel = lazy(() =>
  import('../BusinessSuitePanel').then((m) => ({ default: m.BusinessSuitePanel }))
);

const IntegrationsHubPanel = lazy(() =>
  import('../IntegrationsHubPanel').then((m) => ({ default: m.IntegrationsHubPanel }))
);

const AgentStudioPanel = lazy(() =>
  import('../AgentStudioPanel').then((m) => ({ default: m.AgentStudioPanel }))
);

const VoiceSpeechPanel = lazy(() =>
  import('../VoiceSpeechPanel').then((m) => ({ default: m.VoiceSpeechPanel }))
);

const FileShareHubPanel = lazy(() =>
  import('../FileShareHubPanel').then((m) => ({ default: m.FileShareHubPanel }))
);

export function EcosystemViewPart1(props: { ctx: Record<string, any> }) {
  const {
    audioBusy,
    audioResult,
    audioSaveVault,
    audioTitle,
    briefing,
    bundleJson,
    calRem,
    calStart,
    calTitle,
    csvText,
    emBody,
    emImapHost,
    emImapPort,
    emInReplyTo,
    emPass,
    emSmtpHost,
    emSmtpPort,
    emSubject,
    emTo,
    emUser,
    expAmount,
    expCurrency,
    expMerchant,
    focusLabel,
    focusMins,
    haStates,
    habName,
    habTarget,
    icsText,
    intlLocale,
    jrCompleted,
    jrDate,
    jrEnergy,
    jrGoals,
    jrMood,
    jrNotes,
    listItemText,
    listName,
    loadSubSummary,
    loadingEmailUid,
    mqttMsg,
    mqttTopic,
    onRefreshState,
    repoBranch,
    repoSlug,
    rssName,
    rssUrl,
    scheduleAwareness,
    selectedEmail,
    setAudioBusy,
    setAudioResult,
    setAudioSaveVault,
    setAudioTitle,
    setBriefing,
    setBundleJson,
    setCalRem,
    setCalStart,
    setCalTitle,
    setCsvText,
    setEmBody,
    setEmImapHost,
    setEmImapPort,
    setEmInReplyTo,
    setEmPass,
    setEmSmtpHost,
    setEmSmtpPort,
    setEmSubject,
    setEmTo,
    setEmUser,
    setExpAmount,
    setExpCurrency,
    setExpMerchant,
    setFocusLabel,
    setFocusMins,
    setHaStates,
    setHabName,
    setHabTarget,
    setIcsText,
    setJrCompleted,
    setJrDate,
    setJrEnergy,
    setJrGoals,
    setJrMood,
    setJrNotes,
    setListItemText,
    setListName,
    setLoadingEmailUid,
    setMqttMsg,
    setMqttTopic,
    setRepoBranch,
    setRepoSlug,
    setRssName,
    setRssUrl,
    setSelectedEmail,
    setShEntity,
    setShKind,
    setShName,
    setSmartHomeSubMode,
    setStatusMsg,
    setStepPayload,
    setStepTarget,
    setStepType,
    setSubAmount,
    setSubCategory,
    setSubCurrency,
    setSubCycle,
    setSubDueDate,
    setSubName,
    setSubNotes,
    setSubReminderDays,
    setTab,
    setWfAction,
    setWfCond,
    setWfName,
    setWfPayload,
    setWfSteps,
    setWfTrigCfg,
    setWfTrigger,
    setWhName,
    setWhSecret,
    setWhSlug,
    setWhTpl,
    setWpName,
    setWpUrl,
    setYtBusy,
    setYtCreateCards,
    setYtResult,
    setYtUrl,
    shEntity,
    shKind,
    shName,
    smartHomeSubMode,
    state,
    statusMsg,
    stepPayload,
    stepTarget,
    stepType,
    subAmount,
    subCategory,
    subCurrency,
    subCycle,
    subDueDate,
    subName,
    subNotes,
    subReminderDays,
    subSummary,
    tab,
    tabs,
    today,
    tx,
    wfAction,
    wfCond,
    wfName,
    wfPayload,
    wfSteps,
    wfTrigCfg,
    wfTrigger,
    whName,
    whSecret,
    whSlug,
    whTpl,
    wpName,
    wpUrl,
    ytBusy,
    ytCreateCards,
    ytResult,
    ytUrl,
  } = props.ctx;
  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap gap-1.5 bg-white border border-slate-200 rounded-xl p-2">
          {tabs.map((tabItem: any) => (
            <div key={tabItem.id} className="inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  setTab(tabItem.id);
                  setStatusMsg(null);
                  if (tabItem.id === 'lists_subs') {
                    void loadSubSummary();
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                  tab === tabItem.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tabItem.icon}
                {tabItem.label}
              </button>
              <InfoHint theme="light" label={tabItem.label} description={tabItem.hint} />
            </div>
          ))}
        </div>

        {statusMsg && (
          <div className="p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono">
            {statusMsg}
          </div>
        )}

        <EcosystemViewSection1
          ctx={{
            onRefreshState,
            setStatusMsg,
            setStepPayload,
            setStepTarget,
            setStepType,
            setWfAction,
            setWfCond,
            setWfName,
            setWfPayload,
            setWfSteps,
            setWfTrigCfg,
            setWfTrigger,
            state,
            stepPayload,
            stepTarget,
            stepType,
            tab,
            tx,
            wfAction,
            wfCond,
            wfName,
            wfPayload,
            wfSteps,
            wfTrigCfg,
            wfTrigger,
          }}
        />

        <EcosystemViewSection2
          ctx={{
            onRefreshState,
            setWhName,
            setWhSecret,
            setWhSlug,
            setWhTpl,
            state,
            tab,
            tx,
            whName,
            whSecret,
            whSlug,
            whTpl,
          }}
        />

        <EcosystemViewSection3
          ctx={{
            briefing,
            onRefreshState,
            rssName,
            rssUrl,
            setBriefing,
            setRssName,
            setRssUrl,
            state,
            tab,
            tx,
          }}
        />

        <EcosystemViewSection4
          ctx={{
            emBody,
            emImapHost,
            emImapPort,
            emInReplyTo,
            emPass,
            emSmtpHost,
            emSmtpPort,
            emSubject,
            emTo,
            emUser,
            loadingEmailUid,
            onRefreshState,
            selectedEmail,
            setEmBody,
            setEmImapHost,
            setEmImapPort,
            setEmInReplyTo,
            setEmPass,
            setEmSmtpHost,
            setEmSmtpPort,
            setEmSubject,
            setEmTo,
            setEmUser,
            setLoadingEmailUid,
            setSelectedEmail,
            setStatusMsg,
            state,
            tab,
            tx,
          }}
        />

        <EcosystemViewSection5
          ctx={{
            calRem,
            calStart,
            calTitle,
            icsText,
            intlLocale,
            onRefreshState,
            scheduleAwareness,
            setCalRem,
            setCalStart,
            setCalTitle,
            setIcsText,
            setStatusMsg,
            state,
            tab,
            tx,
          }}
        />

        <EcosystemViewSection6
          ctx={{
            haStates,
            mqttMsg,
            mqttTopic,
            onRefreshState,
            setHaStates,
            setMqttMsg,
            setMqttTopic,
            setShEntity,
            setShKind,
            setShName,
            setSmartHomeSubMode,
            setStatusMsg,
            shEntity,
            shKind,
            shName,
            smartHomeSubMode,
            state,
            tab,
            tx,
          }}
        />

        {tab === 'repos' && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              {tx('Figyelt GitHub Repository-k')}
            </h2>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                if (!repoSlug.trim()) return;
                await fetch('/api/repos', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ slug: repoSlug, branch: repoBranch }),
                });
                setRepoSlug('');
                await onRefreshState();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={repoSlug}
                onChange={(e: any) => setRepoSlug(e.target.value)}
                placeholder={tx('owner/repo (pl. ngabika/NovaSwarmNextGenHydrogen)')}
                className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <input
                type="text"
                value={repoBranch}
                onChange={(e: any) => setRepoBranch(e.target.value)}
                placeholder="main"
                className="w-28 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <button type="submit" className="px-3 py-1.5 text-xs bg-slate-900 text-white rounded">
                {tx('+ Figyelés')}
              </button>
            </form>
            <div className="space-y-2">
              {state.watchedRepos.map((r: any) => (
                <div
                  key={r.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex justify-between items-center text-xs"
                >
                  <div>
                    <div className="font-mono font-semibold">
                      {r.slug} ({r.branch})
                    </div>
                    <div className="text-slate-600">
                      {r.lastCommitSha
                        ? `${r.lastCommitSha} · ${r.lastCommitMsg}`
                        : r.lastError || tx('Szinkronra vár')}
                      {typeof r.openIssuesCount === 'number'
                        ? ` · ${tx('Nyitott issue: {0}', r.openIssuesCount)}`
                        : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/repos/${r.id}/sync`, { method: 'POST' });
                        await onRefreshState();
                      }}
                      className="px-2.5 py-1 border border-slate-300 bg-white rounded"
                    >
                      {tx('Szinkron')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/repos/${r.id}`, { method: 'DELETE' });
                        await onRefreshState();
                      }}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <EcosystemViewSection7
          ctx={{
            focusLabel,
            focusMins,
            habName,
            habTarget,
            intlLocale,
            onRefreshState,
            setFocusLabel,
            setFocusMins,
            setHabName,
            setHabTarget,
            state,
            tab,
            today,
            tx,
          }}
        />

        <EcosystemViewSection8
          ctx={{
            csvText,
            expAmount,
            expCurrency,
            expMerchant,
            intlLocale,
            onRefreshState,
            setCsvText,
            setExpAmount,
            setExpCurrency,
            setExpMerchant,
            setStatusMsg,
            state,
            tab,
            tx,
          }}
        />

        <EcosystemViewSection9
          ctx={{
            audioBusy,
            audioResult,
            audioSaveVault,
            audioTitle,
            intlLocale,
            onRefreshState,
            setAudioBusy,
            setAudioResult,
            setAudioSaveVault,
            setAudioTitle,
            setStatusMsg,
            setWpName,
            setWpUrl,
            setYtBusy,
            setYtCreateCards,
            setYtResult,
            setYtUrl,
            state,
            tab,
            tx,
            wpName,
            wpUrl,
            ytBusy,
            ytCreateCards,
            ytResult,
            ytUrl,
          }}
        />

        <EcosystemViewSection10
          ctx={{
            jrCompleted,
            jrDate,
            jrEnergy,
            jrGoals,
            jrMood,
            jrNotes,
            onRefreshState,
            setJrCompleted,
            setJrDate,
            setJrEnergy,
            setJrGoals,
            setJrMood,
            setJrNotes,
            setStatusMsg,
            state,
            tab,
            tx,
          }}
        />

        <EcosystemViewSection11
          ctx={{
            listItemText,
            listName,
            loadSubSummary,
            onRefreshState,
            setListItemText,
            setListName,
            setSubAmount,
            setSubCategory,
            setSubCurrency,
            setSubCycle,
            setSubDueDate,
            setSubName,
            setSubNotes,
            setSubReminderDays,
            state,
            subAmount,
            subCategory,
            subCurrency,
            subCycle,
            subDueDate,
            subName,
            subNotes,
            subReminderDays,
            subSummary,
            tab,
            tx,
          }}
        />

        {tab === 'bundle' && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {tx('Ágens, Skill & Workflow Csomag Export / Import')}
                </h2>
                <p className="text-xs text-slate-500">
                  {tx('Titkoktól és API kulcsoktól teljesen megtisztított hordozható JSON csomag.')}
                </p>
              </div>
              <a
                href="/api/bundle/export"
                download="novaswarm-bundle.json"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                <Download className="h-3.5 w-3.5" />
                {tx('Csomag Letöltése (.json)')}
              </a>
            </div>
            <textarea
              rows={6}
              value={bundleJson}
              onChange={(e: any) => setBundleJson(e.target.value)}
              placeholder={tx(
                'Illeszd be egy korábban exportált NovaSwarm csomag JSON tartalmát az importáláshoz...'
              )}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  const parsed = JSON.parse(bundleJson);
                  const r = await fetch('/api/bundle/import', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(parsed),
                  });
                  const d = (await r.json()) as {
                    importedAgents: number;
                    importedWorkflows: number;
                    importedTemplates: number;
                  };
                  setStatusMsg(
                    tx(
                      'Import kész: {0} ágens, {1} workflow, {2} sablon.',
                      d.importedAgents,
                      d.importedWorkflows,
                      d.importedTemplates
                    )
                  );
                  await onRefreshState();
                } catch (err) {
                  setStatusMsg(err instanceof Error ? err.message : tx('Érvénytelen JSON'));
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {tx('Csomag Importálása')}
            </button>
          </div>
        )}

        {tab === 'life_portal' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Életvitel & CRM modul betöltése...')}
              </div>
            }
          >
            <LifePortalLabPanel state={state} onRefreshState={onRefreshState} />
          </Suspense>
        )}

        {tab === 'life_os_b4' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Okmányszéf & Életmód betöltése...')}
              </div>
            }
          >
            <LifeAutopilotLabPanel state={state} onRefreshState={onRefreshState} />
          </Suspense>
        )}

        {tab === 'automation_studio' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">{tx('Szabálystúdió betöltése...')}</div>
            }
          >
            <AutomationStudioPanel onRefreshState={onRefreshState} />
          </Suspense>
        )}

        {tab === 'comms_hub' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Kommunikációs központ betöltése...')}
              </div>
            }
          >
            <CommunicationHubPanel onRefreshState={onRefreshState} />
          </Suspense>
        )}

        {tab === 'agenda_hub' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">{tx('Napirend & GTD betöltése...')}</div>
            }
          >
            <AgendaProductivityPanel onRefreshState={onRefreshState} />
          </Suspense>
        )}

        {tab === 'finance_studio' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">{tx('Pénzügy Stúdió betöltése...')}</div>
            }
          >
            <PersonalFinancePanel onRefreshState={onRefreshState} />
          </Suspense>
        )}

        {tab === 'health_studio' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Egészség & Életmód Stúdió betöltése...')}
              </div>
            }
          >
            <HealthLifestylePanel onRefreshState={onRefreshState} />
          </Suspense>
        )}

        {tab === 'travel_local' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Utazás & Helyi modul betöltése...')}
              </div>
            }
          >
            <TravelLocalPanel onRefreshState={onRefreshState} />
          </Suspense>
        )}

        {tab === 'family_home' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Család & Otthon modul betöltése...')}
              </div>
            }
          >
            <FamilyHomePanel onRefreshState={onRefreshState} />
          </Suspense>
        )}

        {tab === 'business_suite' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Vállalkozás & NovaRent modul betöltése...')}
              </div>
            }
          >
            <BusinessSuitePanel onRefreshState={onRefreshState} />
          </Suspense>
        )}

        {tab === 'integrations_hub' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">{tx('Integrációk Hub betöltése...')}</div>
            }
          >
            <IntegrationsHubPanel state={state} onRefreshState={onRefreshState} />
          </Suspense>
        )}

        {tab === 'agent_studio' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                Böngésző & Csatlakozók modul betöltése...
              </div>
            }
          >
            <AgentStudioPanel onRefreshState={onRefreshState} />
          </Suspense>
        )}

        {tab === 'voice_speech' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Hang és beszéd modul betöltése...')}
              </div>
            }
          >
            <VoiceSpeechPanel onRefreshState={onRefreshState} />
          </Suspense>
        )}

        {tab === 'file_sharing' && (
          <Suspense
            fallback={
              <div className="p-6 text-xs text-slate-500">
                {tx('Fájl- és adatmegosztási modul betöltése...')}
              </div>
            }
          >
            <FileShareHubPanel onRefreshState={onRefreshState} />
          </Suspense>
        )}
      </div>
    </>
  );
}
