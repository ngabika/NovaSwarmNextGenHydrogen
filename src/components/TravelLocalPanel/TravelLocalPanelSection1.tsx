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

export function TravelLocalPanelSection1(props: { ctx: Record<string, any> }) {
  const {
    data,
    fuel95,
    fuelDiesel,
    fuelStation,
    packCustomItem,
    packDest,
    packTemplate,
    packTitle,
    patchJson,
    postJson,
    section,
    setFuel95,
    setFuelDiesel,
    setFuelStation,
    setPackCustomItem,
    setPackDest,
    setPackTemplate,
    setPackTitle,
    setVehDueDate,
    setVehDueKm,
    setVehName,
    setVehTask,
    tx,
    vehDueDate,
    vehDueKm,
    vehName,
    vehTask,
  } = props.ctx;
  return (
    <>
      {section === 'fuel_vehicle_packing' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Fuel */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Fuel className="h-4 w-4 text-slate-700" />
              {tx('Üzemanyagár-figyelő')}
            </h3>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                await postJson(
                  '/api/batch07/travel/fuel',
                  {
                    fuel95Huf: Number(fuel95),
                    dieselHuf: Number(fuelDiesel),
                    stationLabel: fuelStation,
                  },
                  tx('Üzemanyagár rögzítve.')
                );
              }}
              className="space-y-2 text-xs"
            >
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={fuel95}
                  onChange={(e: any) => setFuel95(e.target.value)}
                  aria-label={tx('95-ös benzin ára (Ft)')}
                  placeholder="95 (Ft)"
                  className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
                />
                <input
                  type="number"
                  value={fuelDiesel}
                  onChange={(e: any) => setFuelDiesel(e.target.value)}
                  aria-label={tx('Gázolaj ára (Ft)')}
                  placeholder={tx('Gázolaj (Ft)')}
                  className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <input
                type="text"
                value={fuelStation}
                onChange={(e: any) => setFuelStation(e.target.value)}
                aria-label={tx('Töltőállomás / régió')}
                placeholder={tx('Állomás vagy város')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('Ár rögzítése')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
              {(data?.fuelPrices || []).map((f: any) => (
                <div
                  key={f.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded flex justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold tabular-nums">
                      95: {f.fuel95Huf} Ft · D: {f.dieselHuf} Ft
                    </div>
                    <div className="text-[11px] text-slate-500">{f.stationLabel}</div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-600">
                    {f.trendDelta95Huf >= 0 ? `+${f.trendDelta95Huf}` : f.trendDelta95Huf} Ft
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Vehicle */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Car className="h-4 w-4 text-slate-700" />
              {tx('Autós karbantartás & Műszaki')}
            </h3>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                await postJson(
                  '/api/batch07/travel/vehicles',
                  {
                    vehicleOrAsset: vehName,
                    task: vehTask,
                    dueAtDate: vehDueDate,
                    dueAtKm: Number(vehDueKm) || undefined,
                  },
                  tx('Jármű-emlékeztető mentve.')
                );
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={vehName}
                onChange={(e: any) => setVehName(e.target.value)}
                aria-label={tx('Jármű megnevezése')}
                placeholder={tx('Jármű')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={vehTask}
                onChange={(e: any) => setVehTask(e.target.value)}
                aria-label={tx('Karbantartási feladat')}
                placeholder={tx('Műszaki vizsga / olajcsere / biztosítás')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={vehDueDate}
                  onChange={(e: any) => setVehDueDate(e.target.value)}
                  aria-label={tx('Esedékesség dátuma')}
                  className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
                />
                <input
                  type="number"
                  value={vehDueKm}
                  onChange={(e: any) => setVehDueKm(e.target.value)}
                  aria-label={tx('Km óra állás')}
                  placeholder="km"
                  className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Emlékeztető')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
              {(data?.vehicleMaintenance || []).map((v: any) => (
                <div
                  key={v.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded flex items-center justify-between gap-2"
                >
                  <div>
                    <div
                      className={`font-semibold ${v.done ? 'line-through text-slate-400' : 'text-slate-900'}`}
                    >
                      {v.vehicleOrAsset}: {v.task}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {v.dueAtDate || ''} {v.dueAtKm ? `· ${v.dueAtKm} km` : ''} · {v.alertLevel}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void patchJson(
                        `/api/batch07/travel/vehicles/${v.id}/toggle`,
                        {},
                        tx('Állapot frissítve.')
                      )
                    }
                    className="px-2 py-1 text-[11px] border border-slate-300 rounded bg-white hover:bg-slate-100"
                  >
                    {v.done ? tx('Visszavon') : tx('Kész')}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Packing */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Luggage className="h-4 w-4 text-slate-700" />
              {tx('Utazási Csomaglisták & Check-in')}
            </h3>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                await postJson(
                  '/api/batch07/travel/packing',
                  {
                    tripTitle: packTitle,
                    destination: packDest,
                    template: packTemplate,
                    departureDate: new Date().toISOString().slice(0, 10),
                  },
                  tx('Csomaglista létrehozva.')
                );
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={packTitle}
                onChange={(e: any) => setPackTitle(e.target.value)}
                aria-label={tx('Utazás címe')}
                placeholder={tx('Utazás címe')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={packDest}
                  onChange={(e: any) => setPackDest(e.target.value)}
                  aria-label={tx('Úticél')}
                  placeholder={tx('Úticél')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
                <select
                  value={packTemplate}
                  onChange={(e: any) => setPackTemplate(e.target.value as typeof packTemplate)}
                  aria-label={tx('Csomaglista sablon')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="városnézés">{tx('Városnézés')}</option>
                  <option value="üzleti">{tx('Üzleti út')}</option>
                  <option value="túra">{tx('Túra')}</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Csomaglista sablonból')}
              </button>
            </form>
            <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
              {(data?.packingChecklists || []).map((list: any) => (
                <div
                  key={list.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {list.tripTitle} ({list.destination})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void patchJson(
                          `/api/batch07/travel/packing/${list.id}`,
                          { toggleCheckIn: true },
                          tx('Check-in állapot frissítve.')
                        )
                      }
                      className={`px-2 py-0.5 rounded text-[11px] border ${
                        list.checkInDone
                          ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      {list.checkInDone ? tx('Check-in kész') : tx('Check-in vár')}
                    </button>
                  </div>
                  {list.items.map((it: any) => (
                    <label key={it.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={it.packed}
                        onChange={() =>
                          void patchJson(
                            `/api/batch07/travel/packing/${list.id}`,
                            { itemId: it.id },
                            tx('Csomagtétel frissítve.')
                          )
                        }
                      />
                      <span
                        className={it.packed ? 'line-through text-slate-400' : 'text-slate-700'}
                      >
                        {it.label}
                      </span>
                    </label>
                  ))}
                  <div className="flex gap-1 pt-1">
                    <input
                      type="text"
                      value={packCustomItem[list.id] || ''}
                      onChange={(e: any) =>
                        setPackCustomItem((prev: any) => ({ ...prev, [list.id]: e.target.value }))
                      }
                      placeholder={tx('Egyéni tétel...')}
                      className="flex-1 px-2 py-1 text-[11px] border border-slate-300 rounded"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const txt = (packCustomItem[list.id] || '').trim();
                        if (!txt) return;
                        void patchJson(
                          `/api/batch07/travel/packing/${list.id}`,
                          { newItemLabel: txt },
                          tx('Egyéni tétel hozzáadva.')
                        );
                        setPackCustomItem((prev: any) => ({ ...prev, [list.id]: '' }));
                      }}
                      className="px-2 py-1 text-[11px] bg-slate-900 text-white rounded"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
