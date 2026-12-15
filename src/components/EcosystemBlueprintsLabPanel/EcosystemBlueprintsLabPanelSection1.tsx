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

export function EcosystemBlueprintsLabPanelSection1(props: { ctx: Record<string, any> }) {
  const {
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
  } = props.ctx;
  return (
    <>
      {tab === 'persona_style' && (
        <div className="space-y-6">
          {/* Personas & Contexts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Szakértő Persona Könyvtár ({0})', personas.length)}
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {tx('Azonnali rendszerprompt váltás')}
                </span>
              </div>

              {personas.length === 0 ? (
                <p className="text-xs text-slate-500">{tx('Nincsenek betöltött personák.')}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pe-1 pb-1">
                  {personas.map((p: any) => {
                    const active = state?.settings.activePersonaId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={async () => {
                          await postJson('/api/v8/persona/activate', { personaIdOrName: p.id });
                          setStatusMsg(tx('Aktív persona váltva: {0}', p.name));
                          await onRefreshState();
                        }}
                        className={`text-start p-3 rounded-lg border transition-colors ${
                          active
                            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        <div className="text-xs font-semibold flex items-center justify-between gap-2">
                          <span className="truncate">{p.name}</span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </div>
                        <div
                          className={`text-[11px] mt-0.5 truncate ${active ? 'text-slate-300 dark:text-slate-600' : 'text-slate-500 dark:text-slate-400'}`}
                        >
                          {p.roleTitle} · {p.tone}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Create Custom Persona */}
              <form
                onSubmit={async (e: any) => {
                  e.preventDefault();
                  if (!newPersonaName.trim() || !newPersonaRole.trim()) return;
                  await postJson('/api/v8/persona', {
                    name: newPersonaName,
                    roleTitle: newPersonaRole,
                    tone: newPersonaTone,
                    systemGuidance:
                      newPersonaGuidance || tx('Segíts a felhasználónak mint {0}.', newPersonaRole),
                    strengths: [newPersonaRole],
                  });
                  setNewPersonaName('');
                  setNewPersonaRole('');
                  setNewPersonaGuidance('');
                  setStatusMsg(tx('Egyedi persona létrehozva.'));
                  await onRefreshState();
                }}
                className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2"
              >
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {tx('Új egyedi persona felvétele')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newPersonaName}
                    onChange={(e: any) => setNewPersonaName(e.target.value)}
                    placeholder={tx('Persona neve (pl. DevSecOps)')}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <input
                    type="text"
                    value={newPersonaRole}
                    onChange={(e: any) => setNewPersonaRole(e.target.value)}
                    placeholder={tx('Szerepkör')}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <input
                    type="text"
                    value={newPersonaTone}
                    onChange={(e: any) => setNewPersonaTone(e.target.value)}
                    placeholder={tx('Hangnem')}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newPersonaGuidance}
                    onChange={(e: any) => setNewPersonaGuidance(e.target.value)}
                    placeholder={tx('Rendszerutasítás / elvárt működés...')}
                    className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                  >
                    {tx('Persona Mentése')}
                  </button>
                </div>
              </form>
            </div>

            {/* Context Profiles & Writing Style Fingerprint */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Élethelyzet & Kontextus Profilok ({0})', contexts.length)}
                </h3>
                <div className="space-y-2">
                  {contexts.map((ctx: any) => {
                    const active = state?.settings.activeUserContextId === ctx.id;
                    return (
                      <button
                        key={ctx.id}
                        type="button"
                        onClick={async () => {
                          await postJson('/api/v8/context/activate', { contextIdOrName: ctx.id });
                          setStatusMsg(tx('Kontextus profil aktív: {0}', ctx.name));
                          await onRefreshState();
                        }}
                        className={`w-full text-start p-2.5 rounded-lg border transition-colors ${
                          active
                            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                          <span>{ctx.name}</span>
                          <span className="font-mono text-[11px]">{ctx.preferredVerbosity}</span>
                        </div>
                        <div
                          className={`text-[11px] mt-0.5 ${active ? 'text-slate-300 dark:text-slate-600' : 'text-slate-500 dark:text-slate-400'}`}
                        >
                          {ctx.focusArea} · {ctx.rules}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Írásstílus Ujjlenyomat Elemző')}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={styleLabel}
                    onChange={(e: any) => setStyleLabel(e.target.value)}
                    placeholder={tx('Minta neve')}
                    className="w-36 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await postJson('/api/v8/style/analyze', {
                        label: styleLabel,
                        sampleText: styleSampleText,
                      });
                      setStatusMsg(tx('Írásstílus minta elemezve és elmentve.'));
                      await onRefreshState();
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                  >
                    {tx('Stílus Elemzése')}
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={styleSampleText}
                  onChange={(e: any) => setStyleSampleText(e.target.value)}
                  aria-label={tx('Írásstílus minta szövege')}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
                {(state?.writingStyleSamples || []).slice(0, 2).map((s: any) => (
                  <div
                    key={s.id}
                    className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 flex flex-wrap gap-2"
                  >
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {s.label}
                    </span>
                    <span>·</span>
                    <span>
                      {s.avgSentenceWords} {tx('szó/mondat')}
                    </span>
                    <span>·</span>
                    <span>
                      {tx('Diverzitás:')} {s.lexicalDiversity}%
                    </span>
                    <span>·</span>
                    <span>
                      {tx('Formalitás:')} {s.formalityScore}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Fact Vault + Tone Transformer + Structured Frameworks */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Személyes Ténybank (Fact Vault · {0})', (state?.factVault || []).length)}
                </h3>
                <input
                  type="search"
                  value={factQuery}
                  onChange={(e: any) => setFactQuery(e.target.value)}
                  placeholder={tx('Keresés a tényekben...')}
                  className="w-40 px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
              </div>
              <form
                onSubmit={async (e: any) => {
                  e.preventDefault();
                  if (!factKey.trim() || !factValue.trim()) return;
                  await postJson('/api/v8/facts', { category: factCategory, factKey, factValue });
                  setFactKey('');
                  setFactValue('');
                  setStatusMsg(tx('Hiteles tény elmentve a Ténybankba.'));
                  await onRefreshState();
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                <input
                  type="text"
                  value={factCategory}
                  onChange={(e: any) => setFactCategory(e.target.value)}
                  placeholder={tx('Kategória')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
                <input
                  type="text"
                  value={factKey}
                  onChange={(e: any) => setFactKey(e.target.value)}
                  placeholder={tx('Kulcs (pl. SzerverIP)')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={factValue}
                    onChange={(e: any) => setFactValue(e.target.value)}
                    placeholder={tx('Érték')}
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <button
                    type="submit"
                    aria-label={tx('Tény hozzáadása')}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                  >
                    {tx('Mentés')}
                  </button>
                </div>
              </form>

              {facts.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  {tx(
                    'Még nincs rögzített tény vagy nincs találat. A mentett adatok automatikusan beépülnek az ágens kontextusába.'
                  )}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                  {facts.map((f: any) => (
                    <div
                      key={f.id}
                      className="py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {f.factKey}
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-slate-600 dark:text-slate-300">{f.factValue}</span>
                        <div className="text-[11px] text-slate-400">{f.category}</div>
                      </div>
                      <button
                        type="button"
                        aria-label={tx('Tény törlése: {0}', f.factKey)}
                        onClick={async () => {
                          await fetch(`/api/v8/facts/${f.id}`, { method: 'DELETE' });
                          await onRefreshState();
                        }}
                        className="text-slate-400 hover:text-red-600 p-1 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Wand2 className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Hangnem-Átalakító, Próza-Minőség & Strukturált Keretrendszerek')}
              </h3>

              <textarea
                rows={3}
                value={toneText}
                onChange={(e: any) => setToneText(e.target.value)}
                aria-label={tx('Átalakítandó szöveg')}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
              />
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={targetTone}
                  onChange={(e: any) => setTargetTone(e.target.value as typeof targetTone)}
                  aria-label={tx('Cél hangnem')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                >
                  <option value="formal">{tx('Hivatalos')}</option>
                  <option value="casual">{tx('Közvetlen')}</option>
                  <option value="assertive">{tx('Határozott')}</option>
                  <option value="empathetic">{tx('Empatikus')}</option>
                  <option value="bullet_executive">{tx('Vezetői (BLUF)')}</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    const out = await (postJson as any)('/api/v8/tone/transform', {
                      text: toneText,
                      targetTone,
                    });
                    setToneResult(out);
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                >
                  {tx('Hangnem Átalakítása')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const out = await (postJson as any)('/api/v8/prose/analyze', {
                      text: toneText,
                    });
                    setProseResult(out);
                  }}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Olvashatóság Elemzése')}
                </button>
              </div>

              {toneResult && (
                <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg text-xs space-y-1">
                  <div className="text-[11px] text-slate-500">
                    {toneResult.changesApplied.join(' · ')}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-slate-800 dark:text-slate-200">
                    {toneResult.transformed}
                  </pre>
                </div>
              )}

              {proseResult && (
                <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 space-y-1 pt-1">
                  <div>
                    {tx(
                      'Szavak: {0} · Mondatok: {1} · Olvashatóság: {2}/100 · Beszédidő: {3} mp',
                      proseResult.wordCount,
                      proseResult.sentenceCount,
                      proseResult.readabilityScore,
                      proseResult.estimatedSpeakSeconds
                    )}
                  </div>
                  <div className="font-sans text-slate-500">
                    {proseResult.suggestions.join(' · ')}
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {tx(
                    'Strukturált Gondolkodási Sablonok (ADR, RFC, SWOT, 5 Miért, STAR, Eisenhower, BLUF)'
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={frameworkKind}
                    onChange={(e: any) => setFrameworkKind(e.target.value as typeof frameworkKind)}
                    aria-label={tx('Keretrendszer típusa')}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                  >
                    <option value="adr">{tx('ADR (Architektúra Döntés)')}</option>
                    <option value="rfc">{tx('RFC Javaslat')}</option>
                    <option value="swot">{tx('SWOT Mátrix')}</option>
                    <option value="5whys">{tx('5 Miért Gyökérok')}</option>
                    <option value="star">{tx('STAR Beszámoló')}</option>
                    <option value="postmortem">Post-Mortem</option>
                    <option value="eisenhower">{tx('Eisenhower Prioritás')}</option>
                    <option value="bluf">{tx('BLUF Vezetői')}</option>
                  </select>
                  <input
                    type="text"
                    value={frameworkTopic}
                    onChange={(e: any) => setFrameworkTopic(e.target.value)}
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const d = await (postJson as any)('/api/v8/framework/generate', {
                        kind: frameworkKind,
                        topic: frameworkTopic,
                      });
                      setFrameworkOut(d.markdown);
                    }}
                    className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                  >
                    {tx('Sablon Készítése')}
                  </button>
                </div>
                {frameworkOut && (
                  <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono max-h-44 overflow-auto whitespace-pre-wrap">
                    {frameworkOut}
                  </pre>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
