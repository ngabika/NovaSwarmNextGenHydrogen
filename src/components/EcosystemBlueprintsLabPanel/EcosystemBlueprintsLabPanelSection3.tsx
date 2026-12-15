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

export function EcosystemBlueprintsLabPanelSection3(props: { ctx: Record<string, any> }) {
  const {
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
  } = props.ctx;
  return (
    <>
      {tab === 'analytics_catalog' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Math / Statistics / Finance / Units */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Activity className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Statisztikai Számsor Elemző, Pénzügyi & Mértékegység Motor')}
              </h3>

              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={statsInput}
                    onChange={(e: any) => setStatsInput(e.target.value)}
                    aria-label={tx('Számsor adatok')}
                    className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const out = await (postJson as any)('/api/v8/analytics/stats', {
                        numbers: statsInput,
                      });
                      setStatsOut(out);
                    }}
                    className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                  >
                    {tx('Statisztika Elemzése')}
                  </button>
                </div>
                {statsOut && (
                  <div className="p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono tabular-nums space-y-1">
                    <div>
                      {tx(
                        'n={0} · Átlag: {1} · Medián: {2} · Szórás: {3} · P95: {4} · Trend: {5}',
                        statsOut.count,
                        statsOut.mean,
                        statsOut.median,
                        statsOut.stdDev,
                        statsOut.p95,
                        statsOut.trendSlope
                      )}
                    </div>
                    <div className="text-amber-700 dark:text-amber-300">
                      {tx('Anomáliák (Z ≥ 2.0):')}{' '}
                      {statsOut.anomalies.length > 0
                        ? statsOut.anomalies
                            .map((a: any) => `${a.value} (z=${a.zScore})`)
                            .join(', ')
                        : tx('nincs')}
                    </div>
                  </div>
                )}
              </div>

              {/* Financial Engineering */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="font-medium">
                  {tx(
                    'Pénzügyi Kalkulátor (Kamatos kamat · Hitel törlesztő · Magyar ÁFA 27/18/5%)'
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <select
                    value={finMode}
                    onChange={(e: any) => setFinMode(e.target.value as typeof finMode)}
                    className="col-span-2 px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                  >
                    <option value="vat_hu">{tx('Magyar ÁFA')}</option>
                    <option value="compound">{tx('Kamatos kamat')}</option>
                    <option value="loan">{tx('Hitel törlesztő')}</option>
                  </select>
                  <input
                    type="number"
                    value={finPrincipal}
                    onChange={(e: any) => setFinPrincipal(Number(e.target.value))}
                    placeholder={tx('Összeg')}
                    className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <input
                    type="number"
                    value={finMode === 'vat_hu' ? finVat : finRate}
                    onChange={(e: any) =>
                      finMode === 'vat_hu'
                        ? setFinVat(Number(e.target.value))
                        : setFinRate(Number(e.target.value))
                    }
                    placeholder="%"
                    className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <input
                    type="number"
                    value={finYears}
                    onChange={(e: any) => setFinYears(Number(e.target.value))}
                    placeholder={tx('Év')}
                    className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const out = await (postJson as any)('/api/v8/analytics/finance', {
                        mode: finMode,
                        principal: finPrincipal,
                        annualRatePct: finRate,
                        years: finYears,
                        monthlyContribution: finMonthly,
                        vatRatePct: finVat,
                      });
                      setFinOut(out);
                    }}
                    className="px-3 py-1.5 font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap"
                  >
                    {tx('Számítás')}
                  </button>
                </div>
                {finOut && (
                  <div className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {finOut.summary}
                  </div>
                )}
              </div>

              {/* Unit & World Clock */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="font-medium">{tx('Mértékegység & 5-Zónás Világóra Átváltó')}</div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="number"
                    value={unitVal}
                    onChange={(e: any) => setUnitVal(Number(e.target.value))}
                    className="w-24 px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <input
                    type="text"
                    value={unitFrom}
                    onChange={(e: any) => setUnitFrom(e.target.value)}
                    className="w-20 px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <span className="self-center text-slate-400">→</span>
                  <input
                    type="text"
                    value={unitTo}
                    onChange={(e: any) => setUnitTo(e.target.value)}
                    className="w-20 px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const out = await (postJson as any)('/api/v8/analytics/units', {
                        value: unitVal,
                        fromUnit: unitFrom,
                        toUnit: unitTo,
                      });
                      setUnitOut(out);
                    }}
                    className="px-3 py-1.5 font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {tx('Átváltás')}
                  </button>
                </div>
                {unitOut && (
                  <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {unitOut.formatted} ·{' '}
                    {unitOut.worldClocks.map((w: any) => `${w.city} ${w.time}`).join(' · ')}
                  </div>
                )}
              </div>
            </div>

            {/* Time-Blocking, Wellness, Checklists & Drafts */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                    {tx('Napi Idősáv Tervező (Ütközésfigyelővel)')}
                  </h3>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/v8/studio/executive-report');
                      if (r.ok) {
                        const d = (await r.json()) as { markdown: string };
                        setExecReportMd(d.markdown);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {tx('Vezetői Riport')}
                  </button>
                </div>

                <form
                  onSubmit={async (e: any) => {
                    e.preventDefault();
                    const res = await (postJson as any)('/api/v8/life/timeblocks', {
                      startHour: tbStart,
                      endHour: tbEnd,
                      title: tbTitle,
                      kind: tbKind,
                    });
                    setTbConflictMsg(
                      res.conflicts.length > 0
                        ? tx(
                            'Figyelem: {0} időütközés észlelve! Mai mély fókusz: {1} perc.',
                            res.conflicts.length,
                            res.deepWorkMinutesToday
                          )
                        : tx(
                            'Idősáv rögzítve. Mai mély fókusz: {0} perc.',
                            res.deepWorkMinutesToday
                          )
                    );
                    await onRefreshState();
                  }}
                  className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs"
                >
                  <input
                    type="text"
                    value={tbStart}
                    onChange={(e: any) => setTbStart(e.target.value)}
                    className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <input
                    type="text"
                    value={tbEnd}
                    onChange={(e: any) => setTbEnd(e.target.value)}
                    className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <input
                    type="text"
                    value={tbTitle}
                    onChange={(e: any) => setTbTitle(e.target.value)}
                    className="col-span-2 sm:col-span-1 px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <select
                    value={tbKind}
                    onChange={(e: any) => setTbKind(e.target.value as TimeBlockSlot['kind'])}
                    className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                  >
                    <option value="deep_work">{tx('Mély fókusz')}</option>
                    <option value="meeting">{tx('Megbeszélés')}</option>
                    <option value="admin">Admin</option>
                    <option value="recovery">{tx('Pihenő')}</option>
                  </select>
                  <button
                    type="submit"
                    className="px-3 py-1.5 font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap"
                  >
                    {tx('Hozzáad')}
                  </button>
                </form>
                {tbConflictMsg && (
                  <div className="text-xs text-slate-700 dark:text-slate-300">{tbConflictMsg}</div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {(state?.timeBlocks || []).slice(0, 4).map((tb: any) => (
                    <span
                      key={tb.id}
                      className="text-[11px] font-mono text-slate-600 dark:text-slate-300"
                    >
                      {tb.startHour}–{tb.endHour} {tb.title} ·
                    </span>
                  ))}
                </div>
              </div>

              {/* Wellness Check-in & Checklists */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="font-semibold flex items-center gap-1.5">
                  <HeartPulse className="h-3.5 w-3.5" />
                  {tx('Napi Jóllét Napló & Okos Ellenőrzőlisták')}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-slate-500">{tx('Alvás (ó)')}</span>
                    <input
                      type="number"
                      step="0.5"
                      value={wellSleep}
                      onChange={(e: any) => setWellSleep(Number(e.target.value))}
                      className="w-full px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-slate-500">{tx('Víz (ml)')}</span>
                    <input
                      type="number"
                      step="100"
                      value={wellWater}
                      onChange={(e: any) => setWellWater(Number(e.target.value))}
                      className="w-full px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-slate-500">{tx('Energia (1-10)')}</span>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={wellEnergy}
                      onChange={(e: any) => setWellEnergy(Number(e.target.value))}
                      className="w-full px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-slate-500">{tx('Mozgás (p)')}</span>
                    <input
                      type="number"
                      value={wellMove}
                      onChange={(e: any) => setWellMove(Number(e.target.value))}
                      className="w-full px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                    />
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={async () => {
                        await postJson('/api/v8/life/wellness', {
                          sleepHours: wellSleep,
                          waterMl: wellWater,
                          energyScore: wellEnergy,
                          movementMinutes: wellMove,
                        });
                        setStatusMsg(tx('Napi jóllét check-in rögzítve.'));
                        await onRefreshState();
                      }}
                      className="w-full px-2.5 py-1.5 font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg"
                    >
                      {tx('Mentés')}
                    </button>
                  </div>
                </div>

                {/* Checklists */}
                <div className="space-y-1.5 max-h-44 overflow-y-auto pt-1 pb-1">
                  {(state?.smartChecklists || []).slice(0, 2).map((cl: any) => (
                    <div key={cl.id} className="space-y-1">
                      <div className="font-medium text-slate-700 dark:text-slate-300">
                        {cl.title}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {cl.items.map((it: any) => (
                          <button
                            key={it.id}
                            type="button"
                            onClick={async () => {
                              await postJson(
                                `/api/v8/life/checklists/${cl.id}/items/${it.id}/toggle`
                              );
                              await onRefreshState();
                            }}
                            className={`px-2 py-0.5 text-[11px] rounded border ${
                              it.checked
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 line-through'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {it.checked ? '[x] ' : '[ ] '}
                            {it.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Communication Draft Studio */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="font-semibold">{tx('Kommunikációs Levélvázlat Stúdió')}</div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={draftPurpose}
                    onChange={(e: any) => setDraftPurpose(e.target.value)}
                    className="flex-1 min-w-[140px] px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <select
                    value={draftTone}
                    onChange={(e: any) =>
                      setDraftTone(e.target.value as CommunicationDraft['tone'])
                    }
                    className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                  >
                    <option value="formal">{tx('Hivatalos')}</option>
                    <option value="direct">{tx('Közvetlen')}</option>
                    <option value="empathetic">{tx('Empatikus')}</option>
                    <option value="assertive">{tx('Határozott')}</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      await postJson('/api/v8/life/drafts', {
                        purpose: draftPurpose,
                        tone: draftTone,
                        keyPoints: draftPoints,
                      });
                      setStatusMsg(tx('Levélvázlat elkészült.'));
                      await onRefreshState();
                    }}
                    className="px-3 py-1.5 font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {tx('Vázlat Készítése')}
                  </button>
                </div>
                {(state?.communicationDrafts || []).slice(0, 1).map((dr: any) => (
                  <pre
                    key={dr.id}
                    className="p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] whitespace-pre-wrap font-sans"
                  >
                    {dr.subject}
                    {'\n'}
                    {dr.body}
                  </pre>
                ))}
              </div>

              {execReportMd && (
                <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono max-h-40 overflow-auto whitespace-pre-wrap">
                  {execReportMd}
                </pre>
              )}
            </div>
          </div>

          {/* Searchable 200+ Capability Catalog (Ú361–Ú560) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <CheckSquare className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  <span>{tx('Teljes Képesség Katalógus')}</span>
                  <InfoHint
                    label={tx('Képesség katalógus')}
                    text={tx(
                      'Kereshető lista arról, milyen beépített eszközöket és végpontokat tud kezelni az asszisztens.'
                    )}
                  />
                </h3>
                <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                  {tx(
                    'Összes regisztrált képesség: {0} · Találatok: {1}',
                    catalogData?.totalCount ?? 200,
                    catalogData?.items.length ?? 0
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute start-2.5 top-2" />
                  <input
                    type="search"
                    value={capQuery}
                    onChange={(e: any) => {
                      const v = e.target.value;
                      setCapQuery(v);
                      void loadCatalog(v, capCategory);
                    }}
                    placeholder={tx('Keresés a 200+ funkció között...')}
                    aria-label={tx('Keresés a 200+ képesség között')}
                    className="ps-8 pe-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent w-60"
                  />
                </div>
                <select
                  value={capCategory}
                  onChange={(e: any) => {
                    const c = e.target.value;
                    setCapCategory(c);
                    void loadCatalog(capQuery, c);
                  }}
                  aria-label={tx('Képesség kategória szűrő')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                >
                  <option value="">{tx('Minden kategória')}</option>
                  {(catalogData?.categories || []).map((c: any) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!catalogData ? (
              <p className="text-xs text-slate-500 font-mono">{tx('Katalógus betöltése...')}</p>
            ) : catalogData.items.length === 0 ? (
              <p className="text-xs text-slate-500">
                {tx('Nincs a keresésnek megfelelő képesség.')}
              </p>
            ) : (
              <div className="overflow-x-auto max-h-96 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-start text-xs border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 font-medium whitespace-nowrap">{tx('Kód')}</th>
                      <th className="px-3 py-2 font-medium whitespace-nowrap">{tx('Kategória')}</th>
                      <th className="px-3 py-2 font-medium">{tx('Funkció')}</th>
                      <th className="px-3 py-2 font-medium">{tx('Leírás')}</th>
                      <th className="px-3 py-2 font-medium whitespace-nowrap">
                        {tx('Végpont / Eszköz')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {catalogData.items.map((item: any) => (
                      <tr key={item.code} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {item.code}
                        </td>
                        <td className="px-3 py-2 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {item.category}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                          {item.title}
                        </td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                          {item.summary}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {item.endpointOrTool}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
