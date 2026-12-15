import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Car,
  CloudSun,
  Fuel,
  Luggage,
  Moon,
  Plus,
  Route,
  Sparkles,
  Sunrise,
  Train,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  FuelPriceWatchRecord,
  LocalEventItem,
  TransitWatchItem,
  TravelRouteSuggestion,
  TravelWeatherAlert,
  TripCostSplitGroup,
  TripPackingChecklist,
  VehicleMaintenanceItem,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';

export function TravelLocalPanelSection2(props: { ctx: Record<string, any> }) {
  const {
    activeSplitGroup,
    data,
    evCity,
    evRssUrl,
    evTitle,
    evVenue,
    intlLocale,
    postJson,
    section,
    setEvCity,
    setEvRssUrl,
    setEvTitle,
    setEvVenue,
    setSettlementView,
    setSpAmount,
    setSpCurrency,
    setSpDesc,
    setSpParticipants,
    setSpPayer,
    setSpSelectedId,
    setSpTitle,
    settlementView,
    spAmount,
    spCurrency,
    spDesc,
    spParticipants,
    spPayer,
    spTitle,
    tx,
  } = props.ctx;
  return (
    <>
      {section === 'events_splits' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-slate-700" />
              {tx('Helyi Események & Naptár-hozzáadás')}
            </h3>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                await postJson(
                  '/api/batch07/travel/events',
                  evRssUrl.trim()
                    ? { rssOrJsonUrl: evRssUrl.trim(), city: evCity }
                    : { title: evTitle, city: evCity, venue: evVenue },
                  tx('Helyi esemény mentve.')
                );
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
            >
              <input
                type="text"
                value={evTitle}
                onChange={(e: any) => setEvTitle(e.target.value)}
                aria-label={tx('Esemény neve')}
                placeholder={tx('Esemény címe')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={evCity}
                onChange={(e: any) => setEvCity(e.target.value)}
                aria-label={tx('Város')}
                placeholder={tx('Város')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={evVenue}
                onChange={(e: any) => setEvVenue(e.target.value)}
                aria-label={tx('Helyszín')}
                placeholder={tx('Helyszín')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="url"
                value={evRssUrl}
                onChange={(e: any) => setEvRssUrl(e.target.value)}
                aria-label={tx('Nyilvános RSS URL')}
                placeholder={tx('Vagy nyilvános RSS feed URL')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="sm:col-span-2 px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Esemény felvétele / importja')}
              </button>
            </form>
            <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
              {(data?.localEvents || []).map((ev: any) => (
                <div
                  key={ev.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{ev.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {ev.city} · {ev.venue} · {ev.startsAt}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={ev.addedToCalendar}
                    onClick={() =>
                      void postJson(
                        `/api/batch07/travel/events/${ev.id}/calendar`,
                        {},
                        tx('Naptárba téve.')
                      )
                    }
                    className={`px-2.5 py-1 rounded text-[11px] font-medium shrink-0 ${
                      ev.addedToCalendar
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-900 text-white'
                    }`}
                  >
                    {ev.addedToCalendar ? tx('Naptárban') : tx('+ Naptárba')}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Users className="h-4 w-4 text-slate-700" />
              {tx('Úti Költség-osztó & Elszámolás')}
            </h3>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                const participants = spParticipants
                  .split(',')
                  .map((s: any) => s.trim())
                  .filter(Boolean);
                const res = (await postJson(
                  '/api/batch07/travel/splits',
                  { title: spTitle, currency: spCurrency, participants },
                  tx('Úti költség-csoport létrehozva.')
                )) as { group?: TripCostSplitGroup } | null;
                if (res?.group) setSpSelectedId(res.group.id);
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
            >
              <input
                type="text"
                value={spTitle}
                onChange={(e: any) => setSpTitle(e.target.value)}
                aria-label={tx('Költségcsoport neve')}
                placeholder={tx('Utazás / csoport')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={spParticipants}
                onChange={(e: any) => setSpParticipants(e.target.value)}
                aria-label={tx('Résztvevők vesszővel')}
                placeholder="Anna, Béla, Csaba"
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <div className="flex gap-1">
                <select
                  value={spCurrency}
                  onChange={(e: any) => setSpCurrency(e.target.value as 'HUF' | 'EUR')}
                  aria-label={tx('Pénznem')}
                  className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="HUF">HUF</option>
                  <option value="EUR">EUR</option>
                </select>
                <button
                  type="submit"
                  className="flex-1 px-2.5 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
                >
                  {tx('+ Csoport')}
                </button>
              </div>
            </form>

            {activeSplitGroup && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <select
                    value={activeSplitGroup.id}
                    onChange={(e: any) => {
                      setSpSelectedId(e.target.value);
                      setSettlementView(null);
                    }}
                    aria-label={tx('Aktív költségcsoport')}
                    className="px-2 py-1 border border-slate-300 rounded bg-white font-semibold"
                  >
                    {(data?.tripSplitGroups || []).map((g: any) => (
                      <option key={g.id} value={g.id}>
                        {g.title} ({g.currency})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch(
                        `/api/batch07/travel/splits/${activeSplitGroup.id}/settlement`
                      );
                      if (r.ok) setSettlementView(await r.json());
                    }}
                    className="px-2.5 py-1 bg-white border border-slate-300 rounded font-medium hover:bg-slate-100"
                  >
                    {tx('Elszámolás számítása')}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-1.5">
                  <input
                    type="text"
                    value={spPayer}
                    onChange={(e: any) => setSpPayer(e.target.value)}
                    placeholder={tx('Fizető')}
                    className="px-2 py-1 border border-slate-300 rounded"
                  />
                  <input
                    type="number"
                    value={spAmount}
                    onChange={(e: any) => setSpAmount(e.target.value)}
                    placeholder={tx('Összeg')}
                    className="px-2 py-1 font-mono border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={spDesc}
                    onChange={(e: any) => setSpDesc(e.target.value)}
                    placeholder={tx('Tétel leírás')}
                    className="px-2 py-1 border border-slate-300 rounded"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const d = (await postJson(
                        `/api/batch07/travel/splits/${activeSplitGroup.id}/expenses`,
                        { payer: spPayer, amount: Number(spAmount), description: spDesc },
                        tx('Közös költség rögzítve.')
                      )) as { settlement?: typeof settlementView } | null;
                      if (d?.settlement) setSettlementView(d.settlement);
                    }}
                    className="px-2 py-1 bg-slate-900 text-white rounded font-medium"
                  >
                    {tx('+ Tétel')}
                  </button>
                </div>

                {settlementView && (
                  <div className="p-2.5 bg-white border border-slate-200 rounded space-y-1">
                    <div className="font-semibold tabular-nums">
                      {tx('Összköltés:')} {settlementView.totalSpent.toLocaleString(intlLocale)}{' '}
                      {settlementView.currency}
                    </div>
                    {settlementView.transfers.length === 0 ? (
                      <div className="text-slate-500">{tx('Nincs kiegyenlítendő tartozás.')}</div>
                    ) : (
                      settlementView.transfers.map((trf: any, i: any) => (
                        <div key={i} className="font-mono text-[11px] text-slate-700">
                          {trf.from} → {trf.to}: {trf.amount.toLocaleString(intlLocale)}{' '}
                          {settlementView.currency}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
