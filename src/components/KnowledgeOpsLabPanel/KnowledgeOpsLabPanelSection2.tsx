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

export function KnowledgeOpsLabPanelSection2(props: { ctx: Record<string, any> }) {
  const {
    fixAmount,
    fixName,
    fixedExpenses,
    fixedPaid,
    fixedRemaining,
    fixedTotal,
    fuelCost,
    fuelKm,
    fuelLiters,
    intlLocale,
    lentItemName,
    lentPerson,
    letterKind,
    letterPoints,
    letterRecipient,
    letterResult,
    letterSubject,
    medDose,
    medName,
    medTime,
    mediaKind,
    mediaTitle,
    onRefreshState,
    rateMsg,
    rates,
    savTarget,
    savTitle,
    setFixAmount,
    setFixName,
    setFuelCost,
    setFuelKm,
    setFuelLiters,
    setLentItemName,
    setLentPerson,
    setLetterKind,
    setLetterPoints,
    setLetterRecipient,
    setLetterResult,
    setLetterSubject,
    setMedDose,
    setMedName,
    setMediaKind,
    setMediaTitle,
    setRateMsg,
    setSavTarget,
    setSavTitle,
    setTripDest,
    state,
    tab,
    todayStr,
    tripDest,
    tripEnd,
    tripStart,
    tx,
  } = props.ctx;
  return (
    <>
      {tab === 'finance_life' && (
        <div className="space-y-6">
          {/* Currency + Monthly Fixed Expenses + Fuel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Coins className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Élő Deviza Árfolyamok')}
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v7/finance/rates/refresh', { method: 'POST' });
                    const d = await r.json();
                    setRateMsg(
                      d.ok
                        ? `1 EUR = ${d.eurToHuf} HUF · 1 USD = ${d.usdToHuf} HUF`
                        : tx('Frissítve')
                    );
                    await onRefreshState();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <RefreshCw className="h-3 w-3" />
                  {tx('Frissítés')}
                </button>
              </div>
              {rates ? (
                <div className="space-y-1.5 text-xs font-mono tabular-nums">
                  <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    1 EUR = {rates.rates.HUF?.toFixed(2)} HUF
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    1 USD = {((rates.rates.HUF || 406) / (rates.rates.USD || 1.07)).toFixed(2)} HUF
                    · CHF: {rates.rates.CHF}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {rates.date} · {rates.source}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  {tx('Kattints a Frissítésre az élő EKB árfolyamok lekéréséhez.')}
                </p>
              )}
              {rateMsg && (
                <div className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                  {rateMsg}
                </div>
              )}
            </div>

            <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Havi Fix Kiadások & Hátralévő')}
              </h3>
              <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                {tx('Össz:')} {fixedTotal.toLocaleString(intlLocale)} · {tx('Fizetve:')}{' '}
                {fixedPaid.toLocaleString(intlLocale)} · {tx('Hátralék:')}{' '}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {fixedRemaining.toLocaleString(intlLocale)}
                </span>
              </div>
              <div className="flex gap-2 text-xs">
                <input
                  type="text"
                  value={fixName}
                  onChange={(e: any) => setFixName(e.target.value)}
                  placeholder={tx('Tétel (pl. Rezsi)')}
                  className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                />
                <input
                  type="number"
                  value={fixAmount}
                  onChange={(e: any) => setFixAmount(e.target.value)}
                  placeholder={tx('Összeg')}
                  className="w-24 px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!fixName.trim() || !fixAmount) return;
                    await fetch('/api/v7/finance/fixed', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ name: fixName, amount: Number(fixAmount) }),
                    });
                    setFixName('');
                    setFixAmount('');
                    await onRefreshState();
                  }}
                  className="px-2.5 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded whitespace-nowrap"
                >
                  +
                </button>
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto text-xs">
                {fixedExpenses.map((f: any) => (
                  <label
                    key={f.id}
                    className="flex items-center justify-between gap-2 p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded cursor-pointer"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <input
                        type="checkbox"
                        checked={f.paidThisMonth}
                        onChange={async () => {
                          await fetch(`/api/v7/finance/fixed/${f.id}/toggle`, { method: 'POST' });
                          await onRefreshState();
                        }}
                      />
                      <span className={f.paidThisMonth ? 'line-through text-slate-400' : ''}>
                        {f.name}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {f.amount.toLocaleString(intlLocale)} {f.currency}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Car className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Üzemanyag Fogyasztás (l/100km)')}
              </h3>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <input
                  type="number"
                  aria-label={tx('Megtett km')}
                  value={fuelKm}
                  onChange={(e: any) => setFuelKm(e.target.value)}
                  placeholder="km"
                  className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded"
                />
                <input
                  type="number"
                  step="0.1"
                  aria-label={tx('Tankolt liter')}
                  value={fuelLiters}
                  onChange={(e: any) => setFuelLiters(e.target.value)}
                  placeholder={tx('liter')}
                  className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded"
                />
                <input
                  type="number"
                  aria-label={tx('Összeg HUF')}
                  value={fuelCost}
                  onChange={(e: any) => setFuelCost(e.target.value)}
                  placeholder="HUF"
                  className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/v7/fuel', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      distanceKm: Number(fuelKm),
                      liters: Number(fuelLiters),
                      totalCost: Number(fuelCost),
                    }),
                  });
                  await onRefreshState();
                }}
                className="w-full py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded"
              >
                {tx('Tankolás Naplózása')}
              </button>
              <div className="space-y-1 max-h-28 overflow-y-auto text-xs font-mono tabular-nums">
                {(state?.fuelLogs || []).slice(0, 4).map((fl: any) => (
                  <div
                    key={fl.id}
                    className="p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded flex justify-between"
                  >
                    <span>{fl.consumptionPer100Km} l/100km</span>
                    <span>{fl.costPerKm} HUF/km</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Meds, Savings, Lent Items, Trips, Media Backlog */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Pill className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Napi Vitamin / Gyógyszer Check-in')}
                </h3>
                <div className="flex gap-2 text-xs">
                  <input
                    type="text"
                    value={medName}
                    onChange={(e: any) => setMedName(e.target.value)}
                    placeholder={tx('pl. D3-vitamin')}
                    className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    type="text"
                    value={medDose}
                    onChange={(e: any) => setMedDose(e.target.value)}
                    className="w-24 px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!medName.trim()) return;
                      await fetch('/api/v7/meds', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          name: medName,
                          dosage: medDose,
                          timeOfDay: medTime,
                        }),
                      });
                      setMedName('');
                      await onRefreshState();
                    }}
                    className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded"
                  >
                    +
                  </button>
                </div>
                <div className="space-y-1 text-xs">
                  {(state?.medicationReminders || []).map((m: any) => {
                    const taken = m.takenDates.includes(todayStr);
                    return (
                      <label
                        key={m.id}
                        className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={taken}
                            onChange={async () => {
                              await fetch(`/api/v7/meds/${m.id}/toggle`, { method: 'POST' });
                              await onRefreshState();
                            }}
                          />
                          <span>
                            {m.name} · {m.dosage}
                          </span>
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">{m.timeOfDay}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Kölcsönadott Tárgyak & Megtakarítási Célok')}
                </h3>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <input
                    type="text"
                    value={lentItemName}
                    onChange={(e: any) => setLentItemName(e.target.value)}
                    placeholder={tx('Kölcsön tárgy...')}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    type="text"
                    value={lentPerson}
                    onChange={(e: any) => setLentPerson(e.target.value)}
                    placeholder={tx('Kinek?')}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!lentItemName.trim() || !lentPerson.trim()) return;
                      await fetch('/api/v7/lent', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ itemName: lentItemName, personName: lentPerson }),
                      });
                      setLentItemName('');
                      setLentPerson('');
                      await onRefreshState();
                    }}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                  >
                    {tx('+ Kölcsön')}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <input
                    type="text"
                    value={savTitle}
                    onChange={(e: any) => setSavTitle(e.target.value)}
                    placeholder={tx('Megtakarítás cél...')}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    type="number"
                    value={savTarget}
                    onChange={(e: any) => setSavTarget(e.target.value)}
                    placeholder={tx('Célösszeg')}
                    className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!savTitle.trim() || !savTarget) return;
                      await fetch('/api/v7/finance/savings', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ title: savTitle, targetAmount: Number(savTarget) }),
                      });
                      setSavTitle('');
                      setSavTarget('');
                      await onRefreshState();
                    }}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                  >
                    {tx('+ Cél')}
                  </button>
                </div>
                <div className="space-y-1 text-xs">
                  {(state?.lentItems || []).map((li: any) => (
                    <div
                      key={li.id}
                      className="flex justify-between p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded"
                    >
                      <span className={li.returned ? 'line-through text-slate-400' : ''}>
                        {li.itemName} → {li.personName}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/v7/lent/${li.id}/toggle`, { method: 'POST' });
                          await onRefreshState();
                        }}
                        className="text-[11px] underline text-slate-600"
                      >
                        {li.returned ? tx('Visszavéve') : tx('Visszakaptam')}
                      </button>
                    </div>
                  ))}
                  {(state?.savingsGoals || []).map((sg: any) => (
                    <div
                      key={sg.id}
                      className="flex items-center justify-between p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded font-mono tabular-nums"
                    >
                      <span>
                        {sg.title}: {sg.currentAmount.toLocaleString(intlLocale)} /{' '}
                        {sg.targetAmount.toLocaleString(intlLocale)} {sg.currency}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/v7/finance/savings/${sg.id}/contribute`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ amount: 10000 }),
                          });
                          await onRefreshState();
                        }}
                        className="px-2 py-0.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded text-[11px]"
                      >
                        +10k
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Trips, Media Backlog & Hungarian Official Letter Generator */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Luggage className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Utazás Tervező & Könyv/Film Backlog')}
                </h3>
                <div className="flex gap-2 text-xs">
                  <input
                    type="text"
                    value={tripDest}
                    onChange={(e: any) => setTripDest(e.target.value)}
                    placeholder={tx('Úticél (pl. Bécs)...')}
                    className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!tripDest.trim()) return;
                      await fetch('/api/v7/trips', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          destination: tripDest,
                          startDate: tripStart,
                          endDate: tripEnd,
                        }),
                      });
                      setTripDest('');
                      await onRefreshState();
                    }}
                    className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded whitespace-nowrap"
                  >
                    {tx('+ Utazás')}
                  </button>
                </div>
                <div className="flex gap-2 text-xs">
                  <select
                    aria-label={tx('Média típus')}
                    value={mediaKind}
                    onChange={(e: any) => setMediaKind(e.target.value as MediaBacklogItem['kind'])}
                    className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                  >
                    <option value="book">{tx('Könyv')}</option>
                    <option value="movie">{tx('Film')}</option>
                    <option value="series">{tx('Sorozat')}</option>
                    <option value="course">{tx('Kurzus')}</option>
                  </select>
                  <input
                    type="text"
                    value={mediaTitle}
                    onChange={(e: any) => setMediaTitle(e.target.value)}
                    placeholder={tx('Könyv / film címe...')}
                    className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!mediaTitle.trim()) return;
                      await fetch('/api/v7/media-backlog', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ title: mediaTitle, kind: mediaKind }),
                      });
                      setMediaTitle('');
                      await onRefreshState();
                    }}
                    className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded whitespace-nowrap"
                  >
                    {tx('+ Lista')}
                  </button>
                </div>
                {(state?.tripPlans || []).slice(0, 2).map((trp: any) => (
                  <div
                    key={trp.id}
                    className="p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-xs space-y-1"
                  >
                    <div className="font-semibold">
                      {trp.destination} · {trp.startDate}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {trp.packingList.map((pk: any) => (
                        <label
                          key={pk.id}
                          className="inline-flex items-center gap-1 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={pk.packed}
                            onChange={async () => {
                              await fetch(`/api/v7/trips/${trp.id}/pack/${pk.id}/toggle`, {
                                method: 'POST',
                              });
                              await onRefreshState();
                            }}
                          />
                          <span className={pk.packed ? 'line-through text-slate-400' : ''}>
                            {pk.text}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Magyar Hivatalos Levél / Kérelem Generátor')}
                </h3>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <select
                    aria-label={tx('Levél típusa')}
                    value={letterKind}
                    onChange={(e: any) => setLetterKind(e.target.value as typeof letterKind)}
                    className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                  >
                    <option value="reklamacio">{tx('Reklamáció')}</option>
                    <option value="felmondas">{tx('Felmondás')}</option>
                    <option value="kerelem">{tx('Kérelem')}</option>
                    <option value="meghatalmazas">{tx('Meghatalmazás')}</option>
                  </select>
                  <input
                    type="text"
                    value={letterRecipient}
                    onChange={(e: any) => setLetterRecipient(e.target.value)}
                    placeholder={tx('Címzett...')}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    type="text"
                    value={letterSubject}
                    onChange={(e: any) => setLetterSubject(e.target.value)}
                    placeholder={tx('Tárgy...')}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={letterPoints}
                    onChange={(e: any) => setLetterPoints(e.target.value)}
                    placeholder={tx('Fő indokok / szerződésszám...')}
                    className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/v7/life/official-letter', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          kind: letterKind,
                          recipientName: letterRecipient,
                          subject: letterSubject,
                          keyPoints: letterPoints,
                          senderName: state?.settings.instanceName || tx('Feladó'),
                        }),
                      });
                      const d = await r.json();
                      if (d.ok) setLetterResult(d.letter);
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded whitespace-nowrap"
                  >
                    {tx('Generálás')}
                  </button>
                </div>
                {letterResult && (
                  <pre className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[11px] font-mono whitespace-pre-wrap max-h-40 overflow-y-auto">
                    {letterResult}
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
