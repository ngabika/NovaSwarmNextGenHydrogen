import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  FileText,
  Globe,
  Kanban,
  Megaphone,
  MessageSquare,
  Package,
  ShieldAlert,
  Users,
  Wrench,
} from 'lucide-react';
import type {
  BusinessContractRecord,
  BusinessQuoteInvoice,
  CrmContact,
  InventoryStockItem,
  KanbanCard,
  MarketingPostDraftRecord,
  PublicPriceMonitorItem,
  RentalAssetItem,
  SupportReplyDraftRecord,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';

export function BusinessSuitePanelSection1(props: { ctx: Record<string, any> }) {
  const {
    checkoutRenter,
    data,
    intlLocale,
    invMin,
    invName,
    invQty,
    invSku,
    rentDeposit,
    rentName,
    rentRate,
    rentSku,
    section,
    sendReq,
    setCheckoutRenter,
    setInvMin,
    setInvName,
    setInvQty,
    setInvSku,
    setRentDeposit,
    setRentName,
    setRentRate,
    setRentSku,
    setStatusMsg,
    tx,
  } = props.ctx;
  return (
    <>
      {section === 'rentals_inventory' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Wrench className="h-4 w-4 text-slate-700" />
              {tx('NovaRent Eszközbérlés (Kiadva / Kaució / Visszavétel)')}
            </h3>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                await sendReq(
                  '/api/batch07/business/rentals',
                  'POST',
                  {
                    assetName: rentName,
                    skuOrSerial: rentSku,
                    dailyRateHuf: Number(rentRate),
                    depositHuf: Number(rentDeposit),
                  },
                  tx('Bérelhető eszköz rögzítve.')
                );
              }}
              className="grid grid-cols-2 gap-2 text-xs"
            >
              <input
                type="text"
                value={rentName}
                onChange={(e: any) => setRentName(e.target.value)}
                placeholder={tx('Eszköz neve')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={rentSku}
                onChange={(e: any) => setRentSku(e.target.value)}
                placeholder={tx('SKU / Sorozatszám')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={rentRate}
                onChange={(e: any) => setRentRate(e.target.value)}
                placeholder={tx('Napidíj (Ft)')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={rentDeposit}
                onChange={(e: any) => setRentDeposit(e.target.value)}
                placeholder={tx('Kaució (Ft)')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="col-span-2 px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Eszköz a parkba')}
              </button>
            </form>

            <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
              {(data?.rentalAssets || []).map((a: any) => (
                <div
                  key={a.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {a.assetName}{' '}
                        <span className="font-mono text-slate-500">({a.skuOrSerial})</span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-600">
                        {a.dailyRateHuf.toLocaleString(intlLocale)} Ft/nap · {tx('Kaució:')}{' '}
                        {a.depositHuf.toLocaleString(intlLocale)} Ft
                        {a.status === 'rented' && a.currentRenterName
                          ? ` · ${tx('Bérlő:')} ${a.currentRenterName}`
                          : ''}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-medium ${a.status === 'rented' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}
                    >
                      {a.status === 'rented' ? tx('Kiadva') : tx('Elérhető')}
                    </span>
                  </div>
                  {a.status !== 'rented' ? (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={checkoutRenter[a.id] || ''}
                        onChange={(e: any) =>
                          setCheckoutRenter((prev: any) => ({ ...prev, [a.id]: e.target.value }))
                        }
                        placeholder={tx('Bérlő neve...')}
                        className="flex-1 px-2 py-1 border border-slate-300 rounded bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const renterName = (checkoutRenter[a.id] || '').trim();
                          if (!renterName) {
                            setStatusMsg(tx('Add meg a bérlő nevét a kiadáshoz.'));
                            return;
                          }
                          const dueReturnAt = new Date(Date.now() + 3 * 86_400_000)
                            .toISOString()
                            .slice(0, 10);
                          void sendReq(
                            `/api/batch07/business/rentals/${a.id}/checkout`,
                            'POST',
                            { renterName, dueReturnAt },
                            tx('Eszköz kiadva bérlésre.')
                          );
                        }}
                        className="px-2.5 py-1 bg-slate-900 text-white rounded font-medium"
                      >
                        {tx('Kiadás')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void sendReq(
                          `/api/batch07/business/rentals/${a.id}/return`,
                          'POST',
                          { conditionNote: tx('Tiszta, működő állapot') },
                          tx('Eszköz visszavéve.')
                        )
                      }
                      className="px-2.5 py-1 border border-slate-300 bg-white rounded font-medium hover:bg-slate-100"
                    >
                      {tx('Visszavétel')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Package className="h-4 w-4 text-slate-700" />
              {tx('Készlet-nyilvántartás & Minimum Küszöb')}
            </h3>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                await sendReq(
                  '/api/batch07/business/inventory',
                  'POST',
                  {
                    sku: invSku,
                    name: invName,
                    quantity: Number(invQty),
                    minThreshold: Number(invMin),
                  },
                  tx('Készlettétel mentve.')
                );
              }}
              className="grid grid-cols-2 gap-2 text-xs"
            >
              <input
                type="text"
                value={invSku}
                onChange={(e: any) => setInvSku(e.target.value)}
                placeholder="SKU"
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={invName}
                onChange={(e: any) => setInvName(e.target.value)}
                placeholder={tx('Terméknév')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={invQty}
                onChange={(e: any) => setInvQty(e.target.value)}
                placeholder={tx('Készlet')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={invMin}
                onChange={(e: any) => setInvMin(e.target.value)}
                placeholder={tx('Min. küszöb')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="col-span-2 px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Készlet frissítése')}
              </button>
            </form>
            <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
              {(data?.inventory || []).map((it: any) => {
                const low = it.quantity <= it.minThreshold;
                return (
                  <div
                    key={it.id}
                    className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {it.name} ({it.sku})
                      </div>
                      <div
                        className={`text-[11px] font-mono ${low ? 'text-red-700 font-semibold' : 'text-slate-500'}`}
                      >
                        {it.quantity} {it.unit} · min {it.minThreshold}{' '}
                        {low ? `· ${tx('ALACSONY KÉSZLET')}` : ''}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        aria-label={tx('Készlet csökkentése: {0}', it.name)}
                        onClick={() =>
                          void sendReq(
                            `/api/batch07/business/inventory/${it.id}/adjust`,
                            'PATCH',
                            { delta: -1 },
                            tx('Készlet csökkentve.')
                          )
                        }
                        className="px-2 py-1 border border-slate-300 bg-white rounded"
                      >
                        -1
                      </button>
                      <button
                        type="button"
                        aria-label={tx('Készlet növelése: {0}', it.name)}
                        onClick={() =>
                          void sendReq(
                            `/api/batch07/business/inventory/${it.id}/adjust`,
                            'PATCH',
                            { delta: 1 },
                            tx('Készlet növelve.')
                          )
                        }
                        className="px-2 py-1 border border-slate-300 bg-white rounded"
                      >
                        +1
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
