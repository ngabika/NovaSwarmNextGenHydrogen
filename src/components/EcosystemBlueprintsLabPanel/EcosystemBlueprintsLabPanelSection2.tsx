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

export function EcosystemBlueprintsLabPanelSection2(props: { ctx: Record<string, any> }) {
  const {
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
  } = props.ctx;
  return (
    <>
      {tab === 'studio_dev' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Meeting Processor + Digest */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FileText className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Megbeszélés Feldolgozó & 1-Kattintásos Kanban Import')}
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={meetingTitle}
                  onChange={(e: any) => setMeetingTitle(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await postJson('/api/v8/studio/meeting', {
                      title: meetingTitle,
                      rawNotes: meetingRaw,
                    });
                    setStatusMsg(tx('Megbeszélés jegyzet feldolgozva.'));
                    await onRefreshState();
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                >
                  {tx('Teendők Kinyerése')}
                </button>
              </div>
              <textarea
                rows={3}
                value={meetingRaw}
                onChange={(e: any) => setMeetingRaw(e.target.value)}
                aria-label={tx('Megbeszélés nyers jegyzet')}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
              />
              {meetingImportInfo && (
                <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {meetingImportInfo}
                </div>
              )}
              {(state?.meetingBriefs || []).slice(0, 2).map((m: any) => (
                <div
                  key={m.id}
                  className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{m.title}</div>
                    <div className="text-[11px] text-slate-500">{m.summary}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const out = await (postJson as any)(
                        `/api/v8/studio/meeting/${m.id}/import-kanban`
                      );
                      setMeetingImportInfo(
                        tx('{0} teendő átküldve a Kanban táblára.', out.createdCount)
                      );
                      await onRefreshState();
                    }}
                    className="px-2.5 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    {tx('Kanbanba Exportálás')}
                  </button>
                </div>
              ))}

              {/* 3-Level Reading Digest */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {tx('3-Szintű Olvasmány Kivonatoló')}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={digestTitle}
                    onChange={(e: any) => setDigestTitle(e.target.value)}
                    className="w-44 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await postJson('/api/v8/studio/digest', {
                        title: digestTitle,
                        rawText: digestRaw,
                      });
                      setStatusMsg(tx('Kivonat elkészült.'));
                      await onRefreshState();
                    }}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    {tx('Kivonat Készítése')}
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={digestRaw}
                  onChange={(e: any) => setDigestRaw(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
                {(state?.readingDigests || []).slice(0, 1).map((d: any) => (
                  <div key={d.id} className="text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">{d.title}:</span> {d.tldrOneLine} (
                    {tx('{0} szó', d.wordCount)})
                  </div>
                ))}
              </div>
            </div>

            {/* Study Plan + Glossary + Concept Graph */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Interaktív Tanulási Terv & Feynman Kérdések')}
                </h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={studyTopic}
                    onChange={(e: any) => setStudyTopic(e.target.value)}
                    className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <select
                    value={studyLevel}
                    onChange={(e: any) => setStudyLevel(e.target.value as StudyPlanItem['level'])}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                  >
                    <option value="beginner">{tx('Kezdő')}</option>
                    <option value="intermediate">{tx('Középhaladó')}</option>
                    <option value="advanced">{tx('Haladó')}</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      await postJson('/api/v8/studio/study', {
                        topic: studyTopic,
                        level: studyLevel,
                      });
                      await onRefreshState();
                    }}
                    className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                  >
                    {tx('Terv Generálása')}
                  </button>
                </div>
                {(state?.studyPlans || []).slice(0, 1).map((pl: any) => (
                  <div key={pl.id} className="space-y-1.5 pt-1">
                    <div className="text-xs font-semibold">
                      {pl.topic} ({pl.level})
                    </div>
                    {pl.modules.map((mod: any) => (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={async () => {
                          await postJson(`/api/v8/studio/study/${pl.id}/modules/${mod.id}/toggle`);
                          await onRefreshState();
                        }}
                        className="w-full text-start p-2 rounded border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <div
                          className={
                            mod.completed
                              ? 'line-through text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'font-medium'
                          }
                        >
                          {mod.completed ? '[x] ' : '[ ] '}
                          {mod.title}
                        </div>
                        <div className="text-[11px] text-slate-500">{mod.keyQuestion}</div>
                      </button>
                    ))}
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold">
                    {tx(
                      'Szakterületi Fogalomtár ({0}) & Tudásgráf',
                      (state?.glossaryTerms || []).length
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/v8/studio/concept-graph');
                      if (r.ok) setConceptGraph(await r.json());
                    }}
                    className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {tx('Mermaid Gráf Mutatása')}
                  </button>
                </div>
                <form
                  onSubmit={async (e: any) => {
                    e.preventDefault();
                    if (!glTerm.trim() || !glDef.trim()) return;
                    await postJson('/api/v8/studio/glossary', {
                      term: glTerm,
                      domain: glDomain,
                      definition: glDef,
                    });
                    setGlTerm('');
                    setGlDef('');
                    await onRefreshState();
                  }}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                >
                  <input
                    type="text"
                    value={glTerm}
                    onChange={(e: any) => setGlTerm(e.target.value)}
                    placeholder={tx('Fogalom')}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <input
                    type="text"
                    value={glDomain}
                    onChange={(e: any) => setGlDomain(e.target.value)}
                    placeholder={tx('Terület')}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={glDef}
                      onChange={(e: any) => setGlDef(e.target.value)}
                      placeholder={tx('Definíció')}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                    >
                      {tx('Hozzáad')}
                    </button>
                  </div>
                </form>
                {conceptGraph && (
                  <pre className="p-2.5 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono max-h-36 overflow-auto">
                    {conceptGraph.mermaid}
                  </pre>
                )}
              </div>
            </div>
          </div>

          {/* Dev Copilot Row: SQL Audit, Infra Lint, Converters, PII Sanitizer */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Code2 className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('SQL Biztonsági Auditor, Infra Linter & PII Anonimizáló')}
              </h3>

              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={sqlInput}
                    onChange={(e: any) => setSqlInput(e.target.value)}
                    aria-label={tx('Vizsgálandó SQL lekérdezés')}
                    className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const out = await (postJson as any)('/api/v8/dev/sql-audit', {
                        sql: sqlInput,
                      });
                      setSqlOut(out);
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                  >
                    SQL Audit
                  </button>
                </div>
                {sqlOut && (
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs">
                    <span className="font-semibold">
                      {tx('Kockázat:')} {sqlOut.riskLevel.toUpperCase()}
                    </span>{' '}
                    — {sqlOut.findings.join(' ')}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium">Dockerfile / Docker Compose Linter</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const out = await (postJson as any)('/api/v8/dev/infra-lint', {
                        manifest: infraInput,
                      });
                      setInfraOut(out);
                    }}
                    className="px-3 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {tx('Manifest Ellenőrzése')}
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={infraInput}
                  onChange={(e: any) => setInfraInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
                {infraOut && (
                  <div className="text-xs space-y-1">
                    {infraOut.issues.map((iss: any, idx: any) => (
                      <div key={idx} className="text-amber-800 dark:text-amber-300">
                        [{iss.severity.toUpperCase()}] {iss.message}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5" />
                    {tx('Adatvédelmi PII & API Kulcs Anonimizáló')}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const out = await (postJson as any)('/api/v8/privacy/sanitize', {
                        text: piiText,
                      });
                      setPiiOut(out);
                    }}
                    className="px-3 py-1 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap"
                  >
                    {tx('Anonimizálás')}
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={piiText}
                  onChange={(e: any) => setPiiText(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
                {piiOut && (
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono">
                    {piiOut.sanitized} ({tx('{0} maszkolás', piiOut.redactionsCount)})
                  </div>
                )}
              </div>
            </div>

            {/* Architecture Blueprint + Incident Playbooks + Converters + Snippets */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Network className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Architektúra Tervrajz, Incidens Playbook & Fejlesztői Konverterek')}
                </h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={bpName}
                    onChange={(e: any) => setBpName(e.target.value)}
                    className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <select
                    value={bpPattern}
                    onChange={(e: any) =>
                      setBpPattern(e.target.value as ArchitectureBlueprint['pattern'])
                    }
                    className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                  >
                    <option value="iot_edge">{tx('IoT & Raspberry Pi Edge')}</option>
                    <option value="monolith_sqlite">Monolith + SQLite WAL</option>
                    <option value="microservices">{tx('Mikroszolgáltatások')}</option>
                    <option value="rag_pipeline">{tx('RAG Tudásgráf Pipeline')}</option>
                    <option value="event_driven">{tx('Eseményvezérelt Busz')}</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      await postJson('/api/v8/dev/blueprint', { name: bpName, pattern: bpPattern });
                      setStatusMsg(tx('Architektúra tervrajz elkészült.'));
                      await onRefreshState();
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                  >
                    {tx('Tervrajz Készítése')}
                  </button>
                </div>
                {(state?.architectureBlueprints || []).slice(0, 1).map((bp: any) => (
                  <pre
                    key={bp.id}
                    className="p-2.5 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono max-h-28 overflow-auto"
                  >
                    {bp.mermaidDiagram}
                  </pre>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium">{tx('Konverter:')}</span>
                  <select
                    value={convMode}
                    onChange={(e: any) => setConvMode(e.target.value as typeof convMode)}
                    className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                  >
                    <option value="json_to_ts">{tx('JSON → TypeScript interfész')}</option>
                    <option value="csv_to_markdown">{tx('CSV → Markdown táblázat')}</option>
                    <option value="jwt_decode">{tx('JWT Token Dekóder')}</option>
                    <option value="env_mask">{tx('.env → .env.example Maszk')}</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await (postJson as any)('/api/v8/dev/convert', {
                        mode: convMode,
                        payload: convPayload,
                      });
                      setConvOut(res.output);
                    }}
                    className="px-3 py-1 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap"
                  >
                    {tx('Átalakítás')}
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={convPayload}
                  onChange={(e: any) => setConvPayload(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
                {convOut && (
                  <pre className="p-2.5 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono max-h-28 overflow-auto">
                    {convOut}
                  </pre>
                )}
              </div>

              {/* Incident Playbooks & Snippet Vault */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="text-xs font-semibold">
                  {tx(
                    'Interaktív Incidens Playbookok ({0})',
                    (state?.incidentPlaybooks || []).length
                  )}
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {(state?.incidentPlaybooks || []).slice(0, 3).map((pb: any) => (
                    <div key={pb.id} className="text-xs space-y-1">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {pb.title} ·{' '}
                        <span className="font-mono text-[11px] text-slate-500">{pb.severity}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {pb.steps.map((st: any) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={async () => {
                              await postJson(
                                `/api/v8/dev/playbooks/${pb.id}/steps/${st.id}/toggle`
                              );
                              await onRefreshState();
                            }}
                            className={`px-2 py-0.5 text-[11px] font-mono rounded border ${
                              st.done
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 line-through'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {st.done ? '[x] ' : '[ ] '}
                            {st.commandOrCheck}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Snippet Render */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                  <div className="text-xs font-semibold">
                    {tx('Paraméterezett Kódrészlet Tár ({0})', (state?.codeSnippets || []).length)}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(state?.codeSnippets || []).slice(0, 3).map((sn: any) => (
                      <button
                        key={sn.id}
                        type="button"
                        onClick={async () => {
                          const vars: Record<string, string> = {};
                          snipVarsRaw.split(',').forEach((pair: any) => {
                            const [k, v] = pair.split('=').map((x: any) => x.trim());
                            if (k && v) vars[k] = v;
                          });
                          const out = await (postJson as any)(
                            `/api/v8/dev/snippets/${sn.id}/render`,
                            { vars }
                          );
                          setSnipRendered(out.rendered);
                          await onRefreshState();
                        }}
                        className="px-2.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {sn.title} ({sn.language})
                      </button>
                    ))}
                  </div>
                  {snipRendered && (
                    <pre className="p-2 bg-slate-900 text-slate-100 rounded text-[11px] font-mono overflow-auto">
                      {snipRendered}
                    </pre>
                  )}
                  <form
                    onSubmit={async (e: any) => {
                      e.preventDefault();
                      if (!snipTitle.trim() || !snipCode.trim()) return;
                      await postJson('/api/v8/dev/snippets', {
                        title: snipTitle,
                        language: snipLang,
                        code: snipCode,
                      });
                      setSnipTitle('');
                      setSnipCode('');
                      await onRefreshState();
                    }}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1"
                  >
                    <input
                      type="text"
                      value={snipTitle}
                      onChange={(e: any) => setSnipTitle(e.target.value)}
                      placeholder={tx('Új kódrészlet címe')}
                      className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                    />
                    <input
                      type="text"
                      value={snipLang}
                      onChange={(e: any) => setSnipLang(e.target.value)}
                      placeholder={tx('Nyelv')}
                      className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                    />
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={snipCode}
                        onChange={(e: any) => setSnipCode(e.target.value)}
                        placeholder={tx('Kód ({{var}})')}
                        className="flex-1 min-w-0 px-2 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1 text-xs bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded whitespace-nowrap"
                      >
                        +
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
