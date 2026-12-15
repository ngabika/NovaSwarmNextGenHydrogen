import React, { useEffect, useState } from 'react';
import {
  Activity,
  Briefcase,
  Car,
  Check,
  Code2,
  Coins,
  Cpu,
  FileText,
  Globe,
  Luggage,
  Pill,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Repeat,
  Save,
  Search,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react';
import type { MediaBacklogItem, NovaSwarmState, OperatingModeId } from '../../../shared/types';
import type { PhraseKey } from '../../locales/phraseKeys';
import { useLocale } from '../../locales/translations';

export function KnowledgeOpsLabPanelSection1(props: { ctx: Record<string, any> }) {
  const {
    autonomyInsight,
    csvRaw,
    csvStats,
    decChoice,
    decTitle,
    diffA,
    diffB,
    diffResult,
    handleGenerateQr,
    onRefreshState,
    qrInput,
    qrResult,
    quoteAuthor,
    quoteText,
    regexKind,
    regexOut,
    regexPattern,
    regexText,
    scaffoldFiles,
    scaffoldKind,
    scaffoldName,
    setAutonomyInsight,
    setCsvRaw,
    setCsvStats,
    setDecChoice,
    setDecTitle,
    setDiffA,
    setDiffB,
    setDiffResult,
    setQrInput,
    setQuoteAuthor,
    setQuoteText,
    setRegexKind,
    setRegexOut,
    setRegexPattern,
    setRegexText,
    setScaffoldFiles,
    setScaffoldKind,
    setScaffoldName,
    setSlideBody,
    setSlideMsg,
    setSlideTitle,
    setWifiPass,
    setWifiSsid,
    slideBody,
    slideMsg,
    slideTitle,
    state,
    tab,
    tx,
    wifiPass,
    wifiSsid,
  } = props.ctx;
  return (
    <>
      {tab === 'knowledge_lab' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Offline Reed-Solomon QR SVG Generator */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <QrCode className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Offline Wi-Fi & URL QR Kód Generátor')}
              </h3>
              <form onSubmit={handleGenerateQr} className="space-y-2 text-xs">
                <div>
                  <label htmlFor="b7-qr-url" className="block text-[11px] text-slate-500 mb-0.5">
                    {tx('Szöveg vagy URL')}
                  </label>
                  <input
                    id="b7-qr-url"
                    type="text"
                    value={qrInput}
                    onChange={(e: any) => setQrInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="b7-wifi-ssid"
                      className="block text-[11px] text-slate-500 mb-0.5"
                    >
                      {tx('Wi-Fi SSID (opc.)')}
                    </label>
                    <input
                      id="b7-wifi-ssid"
                      type="text"
                      value={wifiSsid}
                      onChange={(e: any) => setWifiSsid(e.target.value)}
                      placeholder={tx('OtthonWiFi')}
                      className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="b7-wifi-pass"
                      className="block text-[11px] text-slate-500 mb-0.5"
                    >
                      {tx('Wi-Fi Jelszó (opc.)')}
                    </label>
                    <input
                      id="b7-wifi-pass"
                      type="text"
                      value={wifiPass}
                      onChange={(e: any) => setWifiPass(e.target.value)}
                      className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium whitespace-nowrap"
                >
                  {tx('QR Generálása')}
                </button>
              </form>
              {qrResult && (
                <div className="flex items-center gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <img
                    src={`data:image/svg+xml;utf8,${encodeURIComponent(qrResult.svg)}`}
                    alt={tx('QR kód: {0}', qrResult.payload)}
                    className="w-28 h-28 border border-slate-200 rounded bg-white p-1 shrink-0"
                  />
                  <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 min-w-0 break-all space-y-1">
                    <div>
                      {tx(
                        'Verzió: v{0} ({1}x{2})',
                        qrResult.version,
                        qrResult.modules,
                        qrResult.modules
                      )}
                    </div>
                    <div>{tx('Tartalom: {0}', qrResult.payload)}</div>
                  </div>
                </div>
              )}
            </div>

            {/* Line Diff & Regex/Cron Explainer */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                    {tx('Dokumentum Diff Összehasonlító')}
                  </h3>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/v7/studio/diff', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ textA: diffA, textB: diffB }),
                      });
                      const d = await r.json();
                      if (d.ok) setDiffResult(d);
                    }}
                    className="px-3 py-1 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded whitespace-nowrap shrink-0"
                  >
                    {tx('Összevetés')}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <textarea
                    rows={3}
                    aria-label={tx('Szöveg A')}
                    value={diffA}
                    onChange={(e: any) => setDiffA(e.target.value)}
                    className="p-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <textarea
                    rows={3}
                    aria-label={tx('Szöveg B')}
                    value={diffB}
                    onChange={(e: any) => setDiffB(e.target.value)}
                    className="p-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                {diffResult && (
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[11px] font-mono space-y-0.5 max-h-32 overflow-y-auto">
                    <div className="text-slate-500 mb-1 tabular-nums">
                      {tx(
                        '+{0} hozzáadva · -{1} törölve · {2} változatlan',
                        diffResult.added,
                        diffResult.removed,
                        diffResult.unchanged
                      )}
                    </div>
                    {diffResult.lines.map((l: any, idx: any) => (
                      <div
                        key={idx}
                        className={
                          l.type === 'add'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : l.type === 'del'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {l.type === 'add' ? '+ ' : l.type === 'del' ? '- ' : '  '}
                        {l.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={tx('Elemző típus')}
                    value={regexKind}
                    onChange={(e: any) => setRegexKind(e.target.value as 'regex' | 'cron')}
                    className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded"
                  >
                    <option value="cron">{tx('Cron magyarázó')}</option>
                    <option value="regex">{tx('Regex tesztelő')}</option>
                  </select>
                  <input
                    type="text"
                    aria-label={tx('Minta vagy cron kifejezés')}
                    value={regexPattern}
                    onChange={(e: any) => setRegexPattern(e.target.value)}
                    className="flex-1 min-w-[140px] px-2.5 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded"
                  />
                  {regexKind === 'regex' && (
                    <input
                      type="text"
                      aria-label={tx('Teszt szöveg')}
                      value={regexText}
                      onChange={(e: any) => setRegexText(e.target.value)}
                      className="flex-1 min-w-[120px] px-2.5 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded"
                    />
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/v7/studio/regex-cron', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          kind: regexKind,
                          pattern: regexPattern,
                          testText: regexText,
                        }),
                      });
                      const d = await r.json();
                      setRegexOut(
                        d.ok
                          ? `${d.explanation}${d.matches?.length ? ` · ${tx('Találatok:')} ${d.matches.join(', ')}` : ''}`
                          : d.error
                      );
                    }}
                    className="px-3 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    {tx('Elemzés')}
                  </button>
                </div>
                {regexOut && (
                  <div className="text-xs font-mono text-slate-700 dark:text-slate-300">
                    {regexOut}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* CSV Playground + Slides Builder + Decision/Quote */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('CSV / JSON Adat Játszótér & Statisztika')}
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v7/studio/tabular', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ raw: csvRaw }),
                    });
                    const d = await r.json();
                    if (d.ok) setCsvStats(d.numericStats || []);
                  }}
                  className="px-3 py-1 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded whitespace-nowrap shrink-0"
                >
                  {tx('Elemzés')}
                </button>
              </div>
              <textarea
                rows={4}
                aria-label={tx('CSV vagy JSON adat')}
                value={csvRaw}
                onChange={(e: any) => setCsvRaw(e.target.value)}
                className="w-full p-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded"
              />
              {csvStats && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse tabular-nums font-mono">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-start">
                        <th className="py-1">{tx('Oszlop')}</th>
                        <th className="py-1 text-end">{tx('Min')}</th>
                        <th className="py-1 text-end">{tx('Átlag')}</th>
                        <th className="py-1 text-end">{tx('Max')}</th>
                        <th className="py-1 text-end">{tx('Össz')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {csvStats.map((st: any) => (
                        <tr
                          key={st.column}
                          className="border-b border-slate-100 dark:border-slate-800"
                        >
                          <td className="py-1 font-semibold">{st.column}</td>
                          <td className="py-1 text-end">{st.min}</td>
                          <td className="py-1 text-end">{st.avg}</td>
                          <td className="py-1 text-end">{st.max}</td>
                          <td className="py-1 text-end">{st.sum}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Diavetítés (Slide Deck) & Mini-App Publikálás')}
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v7/studio/slides', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        title: slideTitle,
                        source: slideBody,
                        publishMiniApp: true,
                      }),
                    });
                    const d = await r.json();
                    if (d.ok && d.miniApp) {
                      setSlideMsg(
                        tx('Publikálva ({0} dia): /apps/{1}', d.slideCount, d.miniApp.slug)
                      );
                      await onRefreshState();
                    }
                  }}
                  className="px-3 py-1 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded whitespace-nowrap shrink-0"
                >
                  {tx('Dia Publikálása')}
                </button>
              </div>
              <input
                type="text"
                aria-label={tx('Prezentáció címe')}
                value={slideTitle}
                onChange={(e: any) => setSlideTitle(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded"
              />
              <textarea
                rows={4}
                aria-label={tx('Prezentáció diák')}
                value={slideBody}
                onChange={(e: any) => setSlideBody(e.target.value)}
                className="w-full p-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded"
              />
              {slideMsg && (
                <div className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                  {slideMsg}
                </div>
              )}
            </div>
          </div>

          {/* Decisions, Quotes, Shadow Pattern & Scaffold */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx(
                  'Döntési Napló & Idézetgyűjtő ({0} / {1})',
                  (state?.decisionLogs || []).length,
                  (state?.quoteDeck || []).length
                )}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <input
                  type="text"
                  value={decTitle}
                  onChange={(e: any) => setDecTitle(e.target.value)}
                  placeholder={tx('Döntés tárgya...')}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                />
                <input
                  type="text"
                  value={decChoice}
                  onChange={(e: any) => setDecChoice(e.target.value)}
                  placeholder={tx('Választott megoldás...')}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!decTitle.trim() || !decChoice.trim()) return;
                    await fetch('/api/v7/decisions', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ title: decTitle, choiceMade: decChoice }),
                    });
                    setDecTitle('');
                    setDecChoice('');
                    await onRefreshState();
                  }}
                  className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded font-medium whitespace-nowrap"
                >
                  {tx('+ Döntés')}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <input
                  type="text"
                  value={quoteText}
                  onChange={(e: any) => setQuoteText(e.target.value)}
                  placeholder={tx('Idézet / gondolat...')}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                />
                <input
                  type="text"
                  value={quoteAuthor}
                  onChange={(e: any) => setQuoteAuthor(e.target.value)}
                  placeholder={tx('Szerző...')}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!quoteText.trim()) return;
                    await fetch('/api/v7/quotes', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        quote: quoteText,
                        author: quoteAuthor || tx('Saját'),
                      }),
                    });
                    setQuoteText('');
                    setQuoteAuthor('');
                    await onRefreshState();
                  }}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded font-medium whitespace-nowrap"
                >
                  {tx('+ Idézet')}
                </button>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto text-xs">
                {(state?.decisionLogs || []).slice(0, 5).map((d: any) => (
                  <div
                    key={d.id}
                    className="p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded flex justify-between gap-2"
                  >
                    <span className="truncate">
                      <span className="font-semibold">{d.title}</span> → {d.choiceMade}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                      {d.reviewDate}
                    </span>
                  </div>
                ))}
                {(state?.quoteDeck || []).slice(0, 4).map((q: any) => (
                  <div
                    key={q.id}
                    className="p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded italic text-slate-700 dark:text-slate-300"
                  >
                    “{q.quote}” — {q.author}
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Code2 className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Árnyék-Minta Bányász, Retrospektív & Projekt Váz')}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/v7/autonomy/shadow-patterns');
                      const d = await r.json();
                      const sug = (d.suggestions || []) as Array<{
                        pattern: string;
                        count: number;
                        recommendedAction: string;
                      }>;
                      setAutonomyInsight(
                        sug.length > 0
                          ? sug
                              .map(
                                (s: any) => `(${s.count}x) "${s.pattern}" → ${s.recommendedAction}`
                              )
                              .join('\n')
                          : tx(
                              'Átvizsgálva {0} esemény: még nincs ismétlődő rutin.',
                              d.scannedEvents
                            )
                      );
                    }}
                    className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {tx('Minták keresése')}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/v7/autonomy/retrospective');
                      const d = await r.json();
                      setAutonomyInsight(d.summaryMarkdown || '');
                    }}
                    className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {tx('Heti Retro')}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/v7/dev/changelog');
                      const d = await r.json();
                      setAutonomyInsight(d.markdown || '');
                    }}
                    className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Git Changelog
                  </button>
                </div>
              </div>
              <div className="flex gap-2 text-xs">
                <select
                  aria-label={tx('Projekt sablon típus')}
                  value={scaffoldKind}
                  onChange={(e: any) => setScaffoldKind(e.target.value as typeof scaffoldKind)}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                >
                  <option value="node-ts">Node.js + TS</option>
                  <option value="react-vite">React + Vite</option>
                  <option value="python-fastapi">Python FastAPI</option>
                  <option value="esp32">ESP32 PlatformIO</option>
                </select>
                <input
                  type="text"
                  aria-label={tx('Új projekt neve')}
                  value={scaffoldName}
                  onChange={(e: any) => setScaffoldName(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v7/dev/scaffold', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ kind: scaffoldKind, projectName: scaffoldName }),
                    });
                    const d = await r.json();
                    if (d.ok) setScaffoldFiles(d.files || []);
                  }}
                  className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded font-medium whitespace-nowrap"
                >
                  {tx('Sablon')}
                </button>
              </div>
              {autonomyInsight && (
                <pre className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[11px] font-mono whitespace-pre-wrap max-h-32 overflow-y-auto">
                  {autonomyInsight}
                </pre>
              )}
              {scaffoldFiles.length > 0 && (
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {scaffoldFiles.map((f: any) => (
                    <div
                      key={f.path}
                      className="p-2 bg-slate-950 text-slate-100 rounded text-[11px] font-mono"
                    >
                      <div className="text-slate-400 mb-0.5">{f.path}</div>
                      <pre className="whitespace-pre-wrap">{f.content}</pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
