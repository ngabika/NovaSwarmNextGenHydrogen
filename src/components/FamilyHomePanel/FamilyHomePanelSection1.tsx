import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Dog,
  Gift,
  GraduationCap,
  Home,
  Lock,
  QrCode,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  UserCheck,
  Wrench,
} from 'lucide-react';
import type {
  ApplianceMaintenanceLog,
  FamilyCalendarTask,
  FamilyMemberRole,
  FamilyRoleProfile,
  GiftBirthdayReminder,
  HomeworkScheduleItem,
  HouseholdChecklistRecord,
  PetCareLogEntry,
  RoomQrInventoryItem,
  SharedList,
  WarrantyTrackerItem,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';

export function FamilyHomePanelSection1(props: { ctx: Record<string, any> }) {
  const {
    callReq,
    data,
    giftIdea,
    giftMmdd,
    giftNewIdea,
    giftPerson,
    intlLocale,
    petKind,
    petName,
    petTitle,
    restricted,
    roleName,
    roleType,
    section,
    setGiftIdea,
    setGiftMmdd,
    setGiftNewIdea,
    setGiftPerson,
    setPetKind,
    setPetName,
    setPetTitle,
    setRoleName,
    setRoleType,
    tx,
  } = props.ctx;
  return (
    <>
      {section === 'pets_gifts_roles' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Dog className="h-4 w-4 text-slate-700" />
              {tx('Háziállat-napló')}
            </h3>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                await callReq(
                  '/api/batch07/family/pets',
                  'POST',
                  { petName, species: 'Kutya', entryKind: petKind, title: petTitle },
                  tx('Háziállat bejegyzés mentve.')
                );
              }}
              className="space-y-2 text-xs"
            >
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={petName}
                  onChange={(e: any) => setPetName(e.target.value)}
                  placeholder={tx('Kisállat neve')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
                <select
                  value={petKind}
                  onChange={(e: any) => setPetKind(e.target.value as PetCareLogEntry['entryKind'])}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="vaccination">{tx('Oltás')}</option>
                  <option value="vet">{tx('Állatorvos')}</option>
                  <option value="feeding">{tx('Etetés')}</option>
                  <option value="medication">{tx('Gyógyszer')}</option>
                  <option value="weight">{tx('Súlymérés')}</option>
                </select>
              </div>
              <input
                type="text"
                value={petTitle}
                onChange={(e: any) => setPetTitle(e.target.value)}
                placeholder={tx('Bejegyzés címe')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Naplóbejegyzés')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
              {(data?.petLogs || []).map((p: any) => (
                <div key={p.id} className="p-2 bg-slate-50 border border-slate-200 rounded">
                  <div className="font-semibold">
                    {p.petName} · {p.title}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {p.entryKind} · {p.date}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Gift className="h-4 w-4 text-slate-700" />
              {tx('Ajándék & Születésnap Emlékeztető')}
            </h3>
            {restricted ? (
              <p className="text-xs text-slate-500">
                {tx('Ajándékötletek rejtve a korlátozott nézetben.')}
              </p>
            ) : (
              <>
                <form
                  onSubmit={async (e: any) => {
                    e.preventDefault();
                    await callReq(
                      '/api/batch07/family/gifts',
                      'POST',
                      {
                        personName: giftPerson,
                        occasion: 'birthday',
                        eventDateMMdd: giftMmdd,
                        initialIdea: giftIdea,
                      },
                      tx('Ajándék emlékeztető mentve.')
                    );
                  }}
                  className="space-y-2 text-xs"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={giftPerson}
                      onChange={(e: any) => setGiftPerson(e.target.value)}
                      placeholder={tx('Személy')}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      value={giftMmdd}
                      onChange={(e: any) => setGiftMmdd(e.target.value)}
                      placeholder="HH-NN"
                      className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <input
                    type="text"
                    value={giftIdea}
                    onChange={(e: any) => setGiftIdea(e.target.value)}
                    placeholder={tx('Ajándékötlet')}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
                  >
                    {tx('+ Emlékeztető')}
                  </button>
                </form>
                <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
                  {(data?.gifts || []).map((g: any) => (
                    <div
                      key={g.id}
                      className="p-2 bg-slate-50 border border-slate-200 rounded space-y-1"
                    >
                      <div className="font-semibold">
                        {g.personName} ({g.nextEventDate})
                      </div>
                      {g.ideas.map((idea: any) => (
                        <label key={idea.id} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={idea.bought}
                            onChange={() =>
                              void callReq(
                                `/api/batch07/family/gifts/${g.id}/ideas`,
                                'POST',
                                { toggleIdeaId: idea.id },
                                tx('Ajándékötlet frissítve.')
                              )
                            }
                          />
                          <span
                            className={
                              idea.bought ? 'line-through text-slate-400' : 'text-slate-700'
                            }
                          >
                            {idea.text}
                          </span>
                        </label>
                      ))}
                      <div className="flex gap-1">
                        <input
                          type="text"
                          value={giftNewIdea[g.id] || ''}
                          onChange={(e: any) =>
                            setGiftNewIdea((prev: any) => ({ ...prev, [g.id]: e.target.value }))
                          }
                          placeholder={tx('Új ötlet...')}
                          className="flex-1 px-2 py-1 text-[11px] border border-slate-300 rounded"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const txt = (giftNewIdea[g.id] || '').trim();
                            if (!txt) return;
                            void callReq(
                              `/api/batch07/family/gifts/${g.id}/ideas`,
                              'POST',
                              { ideaText: txt },
                              tx('Ötlet hozzáadva.')
                            );
                            setGiftNewIdea((prev: any) => ({ ...prev, [g.id]: '' }));
                          }}
                          className="px-2 py-1 text-[11px] bg-slate-900 text-white rounded"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-slate-700" />
              {tx('Családtagi Szerepkörök')}
            </h3>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                await callReq(
                  '/api/batch07/family/roles',
                  'POST',
                  { displayName: roleName, role: roleType },
                  tx('Családtag profil mentve.')
                );
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={roleName}
                onChange={(e: any) => setRoleName(e.target.value)}
                placeholder={tx('Név (pl. Vendég / Nagyszülő)')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <select
                value={roleType}
                onChange={(e: any) => setRoleType(e.target.value as FamilyMemberRole)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="owner">{tx('Tulajdonos')}</option>
                <option value="adult">{tx('Felnőtt')}</option>
                <option value="kid">{tx('Gyermek')}</option>
                <option value="guest">{tx('Vendég')}</option>
              </select>
              <button
                type="submit"
                className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Szerepkör mentése')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
              {(data?.profiles || []).map((p: any) => (
                <div
                  key={p.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded flex justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold">{p.displayName}</div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {p.allowedSections.join(', ')}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-mono self-start">
                    {p.role}
                  </span>
                </div>
              ))}
            </div>
            <div className="text-[11px] text-slate-400">
              {tx('Frissítve:')} {new Date().toLocaleTimeString(intlLocale)}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
