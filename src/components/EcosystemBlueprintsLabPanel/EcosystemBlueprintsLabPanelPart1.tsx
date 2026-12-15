import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Check,
  CheckSquare,
  Code2,
  Cpu,
  Download,
  FileText,
  GitBranch,
  HeartPulse,
  Layers,
  Lock,
  Network,
  Plus,
  Scale,
  Search,
  ShieldAlert,
  Sliders,
  Trash2,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { InfoHint } from '../InfoHint';
import { useLocale } from '../../locales/translations';
import type { PhraseKey } from '../../locales/phraseKeys';
import type {
  AgentPersonaProfile,
  ArchitectureBlueprint,
  CommunicationDraft,
  HierarchicalGoalNode,
  NovaSwarmState,
  OmniCapabilityEntry,
  StudyPlanItem,
  TimeBlockSlot,
  UserContextProfile,
} from '../../../shared/types';
import { EcosystemBlueprintsLabPanelSection1 } from '../EcosystemBlueprintsLabPanel/EcosystemBlueprintsLabPanelSection1';
import { EcosystemBlueprintsLabPanelSection2 } from '../EcosystemBlueprintsLabPanel/EcosystemBlueprintsLabPanelSection2';
import { EcosystemBlueprintsLabPanelSection3 } from '../EcosystemBlueprintsLabPanel/EcosystemBlueprintsLabPanelSection3';

type B8TabId = 'persona_style' | 'cognitive' | 'studio_dev' | 'analytics_catalog';

export function EcosystemBlueprintsLabPanelPart1(props: { ctx: Record<string, any> }) {
  const {
    bpName,
    bpPattern,
    capCategory,
    capQuery,
    catalogData,
    conceptGraph,
    contexts,
    convMode,
    convOut,
    convPayload,
    digestRaw,
    digestTitle,
    draftPoints,
    draftPurpose,
    draftTone,
    errorMsg,
    execReportMd,
    factCategory,
    factKey,
    factQuery,
    factValue,
    facts,
    finMode,
    finMonthly,
    finOut,
    finPrincipal,
    finRate,
    finVat,
    finYears,
    frameworkKind,
    frameworkOut,
    frameworkTopic,
    glDef,
    glDomain,
    glTerm,
    goalHorizon,
    goalMilestones,
    goalTitle,
    handoffNote,
    handoffTitle,
    infraInput,
    infraOut,
    loadCatalog,
    matrixCriteriaRaw,
    matrixOptARaw,
    matrixOptBRaw,
    matrixTitle,
    meetingImportInfo,
    meetingRaw,
    meetingTitle,
    newPersonaGuidance,
    newPersonaName,
    newPersonaRole,
    newPersonaTone,
    onRefreshState,
    personas,
    pertImpact,
    pertM,
    pertO,
    pertP,
    pertReach,
    pertRes,
    piiOut,
    piiText,
    postJson,
    proseResult,
    redTeamProposal,
    scenarioTopic,
    setBpName,
    setBpPattern,
    setCapCategory,
    setCapQuery,
    setConceptGraph,
    setConvMode,
    setConvOut,
    setConvPayload,
    setDigestRaw,
    setDigestTitle,
    setDraftPurpose,
    setDraftTone,
    setErrorMsg,
    setExecReportMd,
    setFactCategory,
    setFactKey,
    setFactQuery,
    setFactValue,
    setFinMode,
    setFinOut,
    setFinPrincipal,
    setFinRate,
    setFinVat,
    setFinYears,
    setFrameworkKind,
    setFrameworkOut,
    setFrameworkTopic,
    setGlDef,
    setGlDomain,
    setGlTerm,
    setGoalHorizon,
    setGoalMilestones,
    setGoalTitle,
    setHandoffNote,
    setHandoffTitle,
    setInfraInput,
    setInfraOut,
    setMatrixCriteriaRaw,
    setMatrixOptARaw,
    setMatrixOptBRaw,
    setMatrixTitle,
    setMeetingImportInfo,
    setMeetingRaw,
    setMeetingTitle,
    setNewPersonaGuidance,
    setNewPersonaName,
    setNewPersonaRole,
    setNewPersonaTone,
    setPertImpact,
    setPertM,
    setPertO,
    setPertP,
    setPertReach,
    setPertRes,
    setPiiOut,
    setPiiText,
    setProseResult,
    setRedTeamProposal,
    setScenarioTopic,
    setSnipCode,
    setSnipLang,
    setSnipRendered,
    setSnipTitle,
    setSqlInput,
    setSqlOut,
    setStatsInput,
    setStatsOut,
    setStatusMsg,
    setStudyLevel,
    setStudyTopic,
    setStyleLabel,
    setStyleSampleText,
    setTab,
    setTargetTone,
    setTbConflictMsg,
    setTbEnd,
    setTbKind,
    setTbStart,
    setTbTitle,
    setToneResult,
    setToneText,
    setUnitFrom,
    setUnitOut,
    setUnitTo,
    setUnitVal,
    setWellEnergy,
    setWellMove,
    setWellSleep,
    setWellWater,
    snipCode,
    snipLang,
    snipRendered,
    snipTitle,
    snipVarsRaw,
    sqlInput,
    sqlOut,
    state,
    statsInput,
    statsOut,
    statusMsg,
    studyLevel,
    studyTopic,
    styleLabel,
    styleSampleText,
    tab,
    targetTone,
    tbConflictMsg,
    tbEnd,
    tbKind,
    tbStart,
    tbTitle,
    toneResult,
    toneText,
    tx,
    unitFrom,
    unitOut,
    unitTo,
    unitVal,
    wellEnergy,
    wellMove,
    wellSleep,
    wellWater,
  } = props.ctx;
  return (
    <>
      <div className="space-y-6">
        {/* Header & Single-Line Segmented Tabs */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Cpu className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <span>{tx('Személyre Szabott Asszisztens & Képesség Stúdió')}</span>
                <InfoHint
                  label={tx('Képesség Stúdió')}
                  text={tx(
                    'Itt állíthatod be az AI stílusát (Persona), összerakhatsz tanulási és időbeosztási terveket, vagy átnézheted az összes elérhető képességet.'
                  )}
                />
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
                <span>
                  {tx(
                    'Aktív Persona: {0}',
                    personas.find((p: any) => p.id === state?.settings.activePersonaId)?.name ||
                      tx('Alapértelmezett')
                  )}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {tx(
                    'Kontextus: {0}',
                    contexts.find((c: any) => c.id === state?.settings.activeUserContextId)?.name ||
                      tx('Munka')
                  )}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {tx('Ténybank: {0} tétel', (state?.factVault || []).length)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {tx('Célfák: {0}', (state?.goalTrees || []).length)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  {
                    id: 'persona_style',
                    label: 'Stílus & Személyiség',
                    hint: 'Beállíthatod, milyen hangnemben beszéljen az asszisztens, és milyen munka/otthoni helyzetben segítsen.',
                  },
                  {
                    id: 'cognitive',
                    label: 'Tervező & Döntéstámogató',
                    hint: 'Nagyobb célok lebontása lépésekre és pro/kontra döntési táblázatok készítése.',
                  },
                  {
                    id: 'studio_dev',
                    label: 'Megbeszélés, Tanulás & Kód',
                    hint: 'Megbeszélések összefoglalása, tanulási kártyák és fejlesztői ellenőrző eszközök.',
                  },
                  {
                    id: 'analytics_catalog',
                    label: 'Statisztika & Képességlista',
                    hint: 'Részletes használati adatok és a teljes kereshető funkció-katalógus.',
                  },
                ] as Array<{ id: B8TabId; label: PhraseKey; hint: PhraseKey }>
              ).map((item: any) => (
                <div key={item.id} className="inline-flex items-center gap-0.5 pe-1">
                  <button
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      tab === item.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tx(item.label)}
                  </button>
                  <InfoHint label={tx(item.label)} text={tx(item.hint)} />
                </div>
              ))}
            </div>
          </div>

          {(statusMsg || errorMsg) && (
            <div
              className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                errorMsg
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
              }`}
            >
              <span>{errorMsg || statusMsg}</span>
              <button
                type="button"
                onClick={() => {
                  setStatusMsg(null);
                  setErrorMsg(null);
                }}
                className="text-xs font-medium underline shrink-0"
              >
                {tx('Bezár')}
              </button>
            </div>
          )}
        </div>

        {/* TAB 1: Persona, Context, Style Fingerprint, Fact Vault, Tone, Frameworks */}
        <EcosystemBlueprintsLabPanelSection1
          ctx={{
            contexts,
            factCategory,
            factKey,
            factQuery,
            factValue,
            facts,
            frameworkKind,
            frameworkOut,
            frameworkTopic,
            newPersonaGuidance,
            newPersonaName,
            newPersonaRole,
            newPersonaTone,
            onRefreshState,
            personas,
            postJson,
            proseResult,
            setFactCategory,
            setFactKey,
            setFactQuery,
            setFactValue,
            setFrameworkKind,
            setFrameworkOut,
            setFrameworkTopic,
            setNewPersonaGuidance,
            setNewPersonaName,
            setNewPersonaRole,
            setNewPersonaTone,
            setProseResult,
            setStatusMsg,
            setStyleLabel,
            setStyleSampleText,
            setTargetTone,
            setToneResult,
            setToneText,
            state,
            styleLabel,
            styleSampleText,
            tab,
            targetTone,
            toneResult,
            toneText,
            tx,
          }}
        />

        {/* TAB 2: Cognitive Planner & Decision Studio */}
        {tab === 'cognitive' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Hierarchical Goal Trees */}
              <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Layers className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Többszintű Célfa & Mérföldkövek ({0})', (state?.goalTrees || []).length)}
                </h3>
                <form
                  onSubmit={async (e: any) => {
                    e.preventDefault();
                    if (!goalTitle.trim()) return;
                    await postJson('/api/v8/goals', {
                      title: goalTitle,
                      horizon: goalHorizon,
                      milestones: goalMilestones
                        .split('\n')
                        .map((s: any) => s.trim())
                        .filter(Boolean),
                    });
                    setGoalTitle('');
                    setStatusMsg(tx('Új célfa létrehozva.'));
                    await onRefreshState();
                  }}
                  className="space-y-2"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={goalTitle}
                      onChange={(e: any) => setGoalTitle(e.target.value)}
                      placeholder={tx('Cél megnevezése (pl. Homelab teljesség)')}
                      className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                    />
                    <select
                      value={goalHorizon}
                      onChange={(e: any) =>
                        setGoalHorizon(e.target.value as HierarchicalGoalNode['horizon'])
                      }
                      className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                    >
                      <option value="weekly">{tx('Heti')}</option>
                      <option value="monthly">{tx('Havi')}</option>
                      <option value="quarterly">{tx('Negyedéves')}</option>
                      <option value="yearly">{tx('Éves')}</option>
                    </select>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                    >
                      {tx('Cél Hozzáadása')}
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={goalMilestones}
                    onChange={(e: any) => setGoalMilestones(e.target.value)}
                    placeholder={tx('Mérföldkövek soronként...')}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                </form>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                  {(state?.goalTrees || []).map((g: any) => (
                    <div key={g.id} className="py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>
                          {g.title} · {g.horizon}
                        </span>
                        <span className="font-mono tabular-nums">{g.progressPercent}%</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {g.milestones.map((m: any) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={async () => {
                              await postJson(`/api/v8/goals/${g.id}/milestones/${m.id}/toggle`);
                              await onRefreshState();
                            }}
                            className={`px-2 py-1 text-[11px] rounded border transition-colors ${
                              m.done
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 line-through'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {m.done ? '[x] ' : '[ ] '}
                            {m.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Agent Handoff Pipeline */}
              <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Ágens-to-Ágens Átadási Lánc (Planner → Builder → Reviewer → Verifier)')}
                </h3>
                <form
                  onSubmit={async (e: any) => {
                    e.preventDefault();
                    if (!handoffTitle.trim()) return;
                    await postJson('/api/v8/handoffs', {
                      title: handoffTitle,
                      initialNote: handoffNote,
                    });
                    setHandoffTitle('');
                    setHandoffNote('');
                    setStatusMsg(tx('Átadási lánc elindítva.'));
                    await onRefreshState();
                  }}
                  className="flex flex-wrap gap-2"
                >
                  <input
                    type="text"
                    value={handoffTitle}
                    onChange={(e: any) => setHandoffTitle(e.target.value)}
                    placeholder={tx('Feladat címe...')}
                    className="flex-1 min-w-[150px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <input
                    type="text"
                    value={handoffNote}
                    onChange={(e: any) => setHandoffNote(e.target.value)}
                    placeholder={tx('Kezdő tervezési megjegyzés')}
                    className="flex-1 min-w-[150px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                  >
                    {tx('Indítás')}
                  </button>
                </form>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                  {(state?.agentHandoffs || []).map((h: any) => (
                    <div
                      key={h.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {h.title}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {tx(
                            'Aktuális fázis: {0} · {1} bejegyzés',
                            h.stage.toUpperCase(),
                            h.notes.length
                          )}
                        </div>
                      </div>
                      {h.stage !== 'completed' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await postJson(`/api/v8/handoffs/${h.id}/advance`, {
                              summary: tx('Fázis jóváhagyva'),
                            });
                            await onRefreshState();
                          }}
                          className="px-2.5 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          {tx('Következő Fázis')}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Decision Matrix + Scenario + Red Team + PERT/RICE */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Scale className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Súlyozott Döntési Mátrix Kiértékelő')}
                </h3>
                <div className="space-y-2 text-xs">
                  <input
                    type="text"
                    value={matrixTitle}
                    onChange={(e: any) => setMatrixTitle(e.target.value)}
                    placeholder={tx('Döntés tárgya')}
                    className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <input
                    type="text"
                    value={matrixCriteriaRaw}
                    onChange={(e: any) => setMatrixCriteriaRaw(e.target.value)}
                    placeholder={tx('Szempont:súly vesszővel')}
                    className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={matrixOptARaw}
                      onChange={(e: any) => setMatrixOptARaw(e.target.value)}
                      placeholder={tx('Opció A|9,8,7')}
                      className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                    />
                    <input
                      type="text"
                      value={matrixOptBRaw}
                      onChange={(e: any) => setMatrixOptBRaw(e.target.value)}
                      placeholder={tx('Opció B|7,6,9')}
                      className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const criteria = matrixCriteriaRaw.split(',').map((part: any) => {
                        const [name, w] = part.split(':').map((s: any) => s.trim());
                        return { name: name || tx('Szempont'), weight: Number(w) || 1 };
                      });
                      const parseOpt = (raw: string) => {
                        const [name, sc] = raw.split('|');
                        const scores = (sc || '').split(',').map((n: any) => Number(n.trim()) || 5);
                        return { name: (name || tx('Opció')).trim(), scores };
                      };
                      await postJson('/api/v8/cognitive/decision-matrix', {
                        title: matrixTitle,
                        criteria,
                        options: [parseOpt(matrixOptARaw), parseOpt(matrixOptBRaw)],
                      });
                      setStatusMsg(tx('Döntési mátrix kiértékelve.'));
                      await onRefreshState();
                    }}
                    className="px-3.5 py-1.5 font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap"
                  >
                    {tx('Mátrix Kiértékelése')}
                  </button>
                </div>

                {(state?.decisionMatrixRuns || []).slice(0, 3).map((dm: any) => (
                  <div
                    key={dm.id}
                    className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {dm.title}
                      </span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                        {tx('Győztes: {0}', dm.winnerName)}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-500">
                      {tx('+{0}% előny', dm.marginPercent)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                    {tx('3-Ágú Szcenárió Szimulátor & Red-Team Kritika')}
                  </h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={scenarioTopic}
                      onChange={(e: any) => setScenarioTopic(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await postJson('/api/v8/cognitive/scenario', { topic: scenarioTopic });
                        setStatusMsg(tx('3-ágú szcenárió szimuláció elkészült.'));
                        await onRefreshState();
                      }}
                      className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      {tx('3-Ágú Szimuláció')}
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={redTeamProposal}
                      onChange={(e: any) => setRedTeamProposal(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await postJson('/api/v8/cognitive/redteam', { proposal: redTeamProposal });
                        setStatusMsg(tx('Red-Team vakfolt elemzés kész.'));
                        await onRefreshState();
                      }}
                      className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                    >
                      {tx('Red-Team Elemzés')}
                    </button>
                  </div>
                  {(state?.redTeamCritiques || []).slice(0, 1).map((rt: any) => (
                    <div
                      key={rt.id}
                      className="p-2.5 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg text-xs space-y-1"
                    >
                      <div className="font-semibold text-amber-900 dark:text-amber-200 tabular-nums">
                        {tx('Kockázati szint: {0}/100 · {1}', rt.riskScore, rt.proposal)}
                      </div>
                      <div className="text-slate-700 dark:text-slate-300">
                        {tx('Vakfoltok:')} {rt.blindSpots.join(' | ')}
                      </div>
                    </div>
                  ))}
                  {(state?.scenarioSimulations || []).slice(0, 1).map((sc: any) => (
                    <div key={sc.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">{sc.topic}:</span> {tx('Reális')} (
                      {sc.realistic.probabilityPct}%): {sc.realistic.summary}
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {tx('PERT 3-Pontos & RICE Projektbecslés')}
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
                    <label className="space-y-0.5">
                      <span className="text-[11px] text-slate-500">{tx('Opt (ó)')}</span>
                      <input
                        type="number"
                        value={pertO}
                        onChange={(e: any) => setPertO(Number(e.target.value))}
                        className="w-full px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[11px] text-slate-500">{tx('Valósz. (ó)')}</span>
                      <input
                        type="number"
                        value={pertM}
                        onChange={(e: any) => setPertM(Number(e.target.value))}
                        className="w-full px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[11px] text-slate-500">{tx('Pessz. (ó)')}</span>
                      <input
                        type="number"
                        value={pertP}
                        onChange={(e: any) => setPertP(Number(e.target.value))}
                        className="w-full px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[11px] text-slate-500">{tx('Elérés')}</span>
                      <input
                        type="number"
                        value={pertReach}
                        onChange={(e: any) => setPertReach(Number(e.target.value))}
                        className="w-full px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[11px] text-slate-500">{tx('Hatás')}</span>
                      <input
                        type="number"
                        step="0.5"
                        value={pertImpact}
                        onChange={(e: any) => setPertImpact(Number(e.target.value))}
                        className="w-full px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                      />
                    </label>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={async () => {
                          const out = await (postJson as any)('/api/v8/cognitive/estimate', {
                            optimisticHours: pertO,
                            mostLikelyHours: pertM,
                            pessimisticHours: pertP,
                            reach: pertReach,
                            impact: pertImpact,
                          });
                          setPertRes(out);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg"
                      >
                        {tx('Számol')}
                      </button>
                    </div>
                  </div>
                  {pertRes && (
                    <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {tx(
                        'Várható idő: {0} ó · 95% felső korlát: {1} ó · RICE pontszám: {2}',
                        pertRes.pertExpectedHours,
                        pertRes.safeUpperBound95Hours,
                        pertRes.riceScore
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Meeting, Study, Glossary, Snippets, Blueprints, Playbooks, SQL/Infra Audit, Converters, PII */}
        <EcosystemBlueprintsLabPanelSection2
          ctx={{
            bpName,
            bpPattern,
            conceptGraph,
            convMode,
            convOut,
            convPayload,
            digestRaw,
            digestTitle,
            glDef,
            glDomain,
            glTerm,
            infraInput,
            infraOut,
            meetingImportInfo,
            meetingRaw,
            meetingTitle,
            onRefreshState,
            piiOut,
            piiText,
            postJson,
            setBpName,
            setBpPattern,
            setConceptGraph,
            setConvMode,
            setConvOut,
            setConvPayload,
            setDigestRaw,
            setDigestTitle,
            setGlDef,
            setGlDomain,
            setGlTerm,
            setInfraInput,
            setInfraOut,
            setMeetingImportInfo,
            setMeetingRaw,
            setMeetingTitle,
            setPiiOut,
            setPiiText,
            setSnipCode,
            setSnipLang,
            setSnipRendered,
            setSnipTitle,
            setSqlInput,
            setSqlOut,
            setStatusMsg,
            setStudyLevel,
            setStudyTopic,
            snipCode,
            snipLang,
            snipRendered,
            snipTitle,
            snipVarsRaw,
            sqlInput,
            sqlOut,
            state,
            studyLevel,
            studyTopic,
            tab,
            tx,
          }}
        />

        {/* TAB 4: Analytics, Finance, Time-Blocking, Checklists, Wellness, Drafts, Report & 200+ Catalog */}
        <EcosystemBlueprintsLabPanelSection3
          ctx={{
            capCategory,
            capQuery,
            catalogData,
            draftPoints,
            draftPurpose,
            draftTone,
            execReportMd,
            finMode,
            finMonthly,
            finOut,
            finPrincipal,
            finRate,
            finVat,
            finYears,
            loadCatalog,
            onRefreshState,
            postJson,
            setCapCategory,
            setCapQuery,
            setDraftPurpose,
            setDraftTone,
            setExecReportMd,
            setFinMode,
            setFinOut,
            setFinPrincipal,
            setFinRate,
            setFinVat,
            setFinYears,
            setStatsInput,
            setStatsOut,
            setStatusMsg,
            setTbConflictMsg,
            setTbEnd,
            setTbKind,
            setTbStart,
            setTbTitle,
            setUnitFrom,
            setUnitOut,
            setUnitTo,
            setUnitVal,
            setWellEnergy,
            setWellMove,
            setWellSleep,
            setWellWater,
            state,
            statsInput,
            statsOut,
            tab,
            tbConflictMsg,
            tbEnd,
            tbKind,
            tbStart,
            tbTitle,
            tx,
            unitFrom,
            unitOut,
            unitTo,
            unitVal,
            wellEnergy,
            wellMove,
            wellSleep,
            wellWater,
          }}
        />
      </div>
    </>
  );
}
