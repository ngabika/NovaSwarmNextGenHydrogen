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
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface FamilyOverviewData {
  notice: string;
  cloudAiAllowed: boolean;
  activeRole: FamilyMemberRole;
  restrictedView: boolean;
  allowedSections: string[];
  profiles: FamilyRoleProfile[];
  calendarTasks: FamilyCalendarTask[];
  homework: HomeworkScheduleItem[];
  shoppingList: SharedList;
  appliances: ApplianceMaintenanceLog[];
  petLogs: PetCareLogEntry[];
  gifts: GiftBirthdayReminder[];
  roomInventory: RoomQrInventoryItem[];
  warranties: Array<
    WarrantyTrackerItem & { daysRemaining: number; status: 'expired' | 'expiring_soon' | 'active' }
  >;
  checklists: HouseholdChecklistRecord[];
}

type FamilySection =
  'calendar_homework' | 'shopping_checklists' | 'appliances_warranties_qr' | 'pets_gifts_roles';

export const FamilyHomePanel: React.FC<{ onRefreshState: () => Promise<void> }> = ({
  onRefreshState,
}) => {
  const { tx, intlLocale } = useLocale();
  const [section, setSection] = useState<FamilySection>('calendar_homework');
  const [data, setData] = useState<FamilyOverviewData | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // F161 & F162
  const [taskTitle, setTaskTitle] = useState('Kukák kihelyezése');
  const [taskAssignee, setTaskAssignee] = useState('Apa');
  const [taskRotation, setTaskRotation] = useState('Apa, Anya, Peti');
  const [taskVis, setTaskVis] = useState<FamilyCalendarTask['visibility']>('all');

  const [hwStudent, setHwStudent] = useState('Peti');
  const [hwSubject, setHwSubject] = useState('Matematika');
  const [hwTitle, setHwTitle] = useState('Törtek gyakorló 12. oldal');

  // F163 & F169
  const [shopText, setShopText] = useState('');
  const [clTitle, setClTitle] = useState('Költözési alaplista');
  const [clKind, setClKind] = useState<HouseholdChecklistRecord['kind']>('moving');

  // F164, F167, F168
  const [appName, setAppName] = useState('Mosógép');
  const [appRoom, setAppRoom] = useState('Fürdőszoba');
  const [appInterval, setAppInterval] = useState('90');

  const [warProduct, setWarProduct] = useState('Kombi hűtőszekrény');
  const [warVendor, setWarVendor] = useState('Helyi Műszaki');
  const [warExpires, setWarExpires] = useState(() =>
    new Date(Date.now() + 25 * 86_400_000).toISOString().slice(0, 10)
  );

  const [qrRoom, setQrRoom] = useState('Nappali');
  const [qrItem, setQrItem] = useState('Dokumentum mappa #1');
  const [qrSerial, setQrSerial] = useState('');

  // F165, F166, F170
  const [petName, setPetName] = useState('Morzsi');
  const [petKind, setPetKind] = useState<PetCareLogEntry['entryKind']>('vaccination');
  const [petTitle, setPetTitle] = useState('Veszettség elleni oltás');

  const [giftPerson, setGiftPerson] = useState('Nagyi');
  const [giftMmdd, setGiftMmdd] = useState('06-14');
  const [giftIdea, setGiftIdea] = useState('Kertészeti szerszámkészlet');
  const [giftNewIdea, setGiftNewIdea] = useState<Record<string, string>>({});

  const [roleName, setRoleName] = useState('Vendég');
  const [roleType, setRoleType] = useState<FamilyMemberRole>('guest');

  const loadOverview = useCallback(async () => {
    try {
      const r = await fetch('/api/batch07/family/overview');
      if (r.ok) setData((await r.json()) as FamilyOverviewData);
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const callReq = async (
    url: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    body: unknown,
    okText: string
  ) => {
    const r = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: method === 'DELETE' ? undefined : JSON.stringify(body),
    });
    const d = (await r.json()) as { error?: string };
    if (!r.ok) {
      setStatusMsg(d.error || tx('Művelet sikertelen'));
      return null;
    }
    setStatusMsg(okText);
    await loadOverview();
    await onRefreshState();
    return d;
  };

  const restricted = Boolean(data?.restrictedView);

  return (
    <div className="space-y-5" data-testid="family-home-panel">
      {/* Local-First Privacy Banner & Active Role Switcher */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-emerald-950">
          <Lock className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">
              {tx('Családi és Otthoni Adatvédelem (Helyi-első tárolás)')}
            </div>
            <div className="text-emerald-800 mt-0.5">
              {data?.cloudAiAllowed
                ? tx('Felhős AI küldés engedélyezve a beállításokban.')
                : tx(
                    'Családi és otthoni adatok kizárólag helyben maradnak — felhős AI küldés letiltva.'
                  )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium text-emerald-900">{tx('Aktív családtagi szerepkör:')}</span>
          <select
            value={data?.activeRole || 'owner'}
            aria-label={tx('Aktív családtagi szerepkör')}
            onChange={(e) =>
              void callReq(
                '/api/batch07/family/active-role',
                'PATCH',
                { role: e.target.value },
                tx('Szerepkör nézet átváltva.')
              )
            }
            className="px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-semibold text-slate-900"
          >
            <option value="owner">{tx('Tulajdonos')}</option>
            <option value="adult">{tx('Felnőtt')}</option>
            <option value="kid">{tx('Gyermek (korlátozott)')}</option>
            <option value="guest">{tx('Vendég (korlátozott)')}</option>
          </select>
        </div>
      </div>

      {restricted && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            {tx(
              'Korlátozott családi nézet aktív: az érzékeny pénzügyi, garanciális, ajándék- és leltár-szekciók el vannak rejtve.'
            )}
          </span>
        </div>
      )}

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white border border-slate-200 rounded-xl p-2">
        {(
          [
            {
              id: 'calendar_homework',
              label: tx('Családi Naptár & Házi'),
              icon: <Calendar className="h-3.5 w-3.5" />,
            },
            {
              id: 'shopping_checklists',
              label: tx('Bevásárlólista & Checklistek'),
              icon: <ShoppingCart className="h-3.5 w-3.5" />,
            },
            {
              id: 'appliances_warranties_qr',
              label: tx('Gépek, Garanciák & QR Leltár'),
              icon: <QrCode className="h-3.5 w-3.5" />,
            },
            {
              id: 'pets_gifts_roles',
              label: tx('Kisállat, Ajándék & Szerepkörök'),
              icon: <Dog className="h-3.5 w-3.5" />,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              section === tab.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono">
          {statusMsg}
        </div>
      )}

      {/* SECTION 1: Family Calendar & Homework */}
      {section === 'calendar_homework' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Home className="h-4 w-4 text-slate-700" />
              {tx('Családi Naptár & Feladat-rotáció')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await callReq(
                  '/api/batch07/family/tasks',
                  'POST',
                  {
                    title: taskTitle,
                    assignedTo: taskAssignee,
                    rotationGroup: taskRotation
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                    visibility: taskVis,
                    date: new Date().toISOString().slice(0, 10),
                  },
                  tx('Családi feladat mentve.')
                );
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
            >
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                aria-label={tx('Családi feladat címe')}
                placeholder={tx('Feladat vagy program')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={taskAssignee}
                onChange={(e) => setTaskAssignee(e.target.value)}
                aria-label={tx('Felelős családtag')}
                placeholder={tx('Felelős')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={taskRotation}
                onChange={(e) => setTaskRotation(e.target.value)}
                aria-label={tx('Rotációs lista')}
                placeholder={tx('Rotáció (pl. Apa, Anya, Peti)')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <select
                value={taskVis}
                onChange={(e) => setTaskVis(e.target.value as FamilyCalendarTask['visibility'])}
                aria-label={tx('Láthatósági szint')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">{tx('Mindenki látja')}</option>
                <option value="adults_only">{tx('Csak felnőttek')}</option>
                <option value="owner_only">{tx('Csak tulajdonos')}</option>
              </select>
              <button
                type="submit"
                className="sm:col-span-2 px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Családi feladat')}
              </button>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
              {(data?.calendarTasks || []).map((t) => (
                <div
                  key={t.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2"
                >
                  <div>
                    <div
                      className={`font-semibold ${t.done ? 'line-through text-slate-400' : 'text-slate-900'}`}
                    >
                      {t.title}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {tx('Felelős:')} {t.assignedTo} · {t.date} · [{t.visibility}]
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void callReq(
                        `/api/batch07/family/tasks/${t.id}/toggle`,
                        'PATCH',
                        {},
                        tx('Feladat frissítve (rotáció léptetve).')
                      )
                    }
                    className="px-2.5 py-1 border border-slate-300 rounded bg-white hover:bg-slate-100"
                  >
                    {t.done ? tx('Újranyit') : tx('Kész')}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-slate-700" />
              {tx('Házi Feladat & Időbeosztás')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await callReq(
                  '/api/batch07/family/homework',
                  'POST',
                  { studentName: hwStudent, subject: hwSubject, title: hwTitle },
                  tx('Házi feladat rögzítve.')
                );
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
            >
              <input
                type="text"
                value={hwStudent}
                onChange={(e) => setHwStudent(e.target.value)}
                aria-label={tx('Diák neve')}
                placeholder={tx('Diák neve')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={hwSubject}
                onChange={(e) => setHwSubject(e.target.value)}
                aria-label={tx('Tantárgy')}
                placeholder={tx('Tantárgy')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={hwTitle}
                onChange={(e) => setHwTitle(e.target.value)}
                aria-label={tx('Házi feladat leírása')}
                placeholder={tx('Feladat')}
                className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="sm:col-span-2 px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Házi feladat')}
              </button>
            </form>
            <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
              {(data?.homework || []).map((h) => (
                <div
                  key={h.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2"
                >
                  <div>
                    <div
                      className={`font-semibold ${h.done ? 'line-through text-slate-400' : 'text-slate-900'}`}
                    >
                      {h.studentName} · {h.subject}: {h.title}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {h.weekday} · {h.remindTimeHHMM}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void callReq(
                        `/api/batch07/family/homework/${h.id}/toggle`,
                        'PATCH',
                        {},
                        tx('Házi állapot frissítve.')
                      )
                    }
                    className="px-2.5 py-1 border border-slate-300 rounded bg-white hover:bg-slate-100"
                  >
                    {h.done ? tx('Visszavon') : tx('Kész')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Shopping & Checklists */}
      {section === 'shopping_checklists' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-slate-700" />
              {tx('Megosztott Családi Bevásárlólista')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!shopText.trim()) return;
                await callReq(
                  '/api/batch07/family/shopping',
                  'POST',
                  { text: shopText.trim() },
                  tx('Tétel hozzáadva a bevásárlólistához.')
                );
                setShopText('');
              }}
              className="flex gap-2 text-xs"
            >
              <input
                type="text"
                value={shopText}
                onChange={(e) => setShopText(e.target.value)}
                aria-label={tx('Új bevásárlási tétel')}
                placeholder={tx('Pl. Teljes kiőrlésű kenyér, tej...')}
                className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Hozzáad')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-64 overflow-y-auto text-xs">
              {(data?.shoppingList.items || []).map((it) => (
                <div
                  key={it.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded flex items-center justify-between gap-2"
                >
                  <label className="flex items-center gap-2 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={it.done}
                      onChange={() =>
                        void callReq(
                          `/api/batch07/family/shopping/${it.id}/toggle`,
                          'PATCH',
                          {},
                          tx('Lista frissítve.')
                        )
                      }
                    />
                    <span className={it.done ? 'line-through text-slate-400' : 'text-slate-800'}>
                      {it.text}
                    </span>
                  </label>
                  <button
                    type="button"
                    aria-label={tx('Tétel törlése: {0}', it.text)}
                    onClick={() =>
                      void callReq(
                        `/api/batch07/family/shopping/${it.id}`,
                        'DELETE',
                        null,
                        tx('Tétel törölve.')
                      )
                    }
                    className="text-slate-400 hover:text-red-600 p-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              {tx('Költözés & Háztartás Checklist-ek')}
            </h3>
            {restricted ? (
              <p className="text-xs text-slate-500">
                {tx('Ez a szakasz csak felnőtt vagy tulajdonos szerepkörben érhető el.')}
              </p>
            ) : (
              <>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await callReq(
                      '/api/batch07/family/checklists',
                      'POST',
                      { title: clTitle, kind: clKind },
                      tx('Háztartási checklist létrehozva.')
                    );
                  }}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
                >
                  <input
                    type="text"
                    value={clTitle}
                    onChange={(e) => setClTitle(e.target.value)}
                    aria-label={tx('Checklist címe')}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <select
                    value={clKind}
                    onChange={(e) => setClKind(e.target.value as HouseholdChecklistRecord['kind'])}
                    aria-label={tx('Checklist típusa')}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="moving">{tx('Költözés')}</option>
                    <option value="utility_transfer">{tx('Közmű-átírás')}</option>
                    <option value="seasonal_clean">{tx('Nagytakarítás')}</option>
                    <option value="emergency">{tx('Vészhelyzeti készlet')}</option>
                  </select>
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
                  >
                    {tx('+ Checklist')}
                  </button>
                </form>
                <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
                  {(data?.checklists || []).map((cl) => (
                    <div
                      key={cl.id}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1"
                    >
                      <div className="font-semibold text-slate-900">{cl.title}</div>
                      {cl.items.map((it) => (
                        <label key={it.id} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={it.done}
                            onChange={() =>
                              void callReq(
                                `/api/batch07/family/checklists/${cl.id}/toggle`,
                                'PATCH',
                                { itemId: it.id },
                                tx('Checklist frissítve.')
                              )
                            }
                          />
                          <span
                            className={it.done ? 'line-through text-slate-400' : 'text-slate-700'}
                          >
                            {it.text}
                          </span>
                        </label>
                      ))}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: Appliances, Warranties, Room QR */}
      {section === 'appliances_warranties_qr' &&
        (restricted ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-600">
            {tx(
              'A háztartási gépek, garanciák és QR leltár adatai gyermek vagy vendég szerepkörben védettek.'
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Wrench className="h-4 w-4 text-slate-700" />
                {tx('Háztartási Gép Karbantartás')}
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await callReq(
                    '/api/batch07/family/appliances',
                    'POST',
                    {
                      applianceName: appName,
                      room: appRoom,
                      intervalDays: Number(appInterval) || 180,
                    },
                    tx('Gép karbantartási napló mentve.')
                  );
                }}
                className="space-y-2 text-xs"
              >
                <input
                  type="text"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  placeholder={tx('Gép neve (pl. Kazán, Mosógép)')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={appRoom}
                    onChange={(e) => setAppRoom(e.target.value)}
                    placeholder={tx('Helyiség')}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <input
                    type="number"
                    value={appInterval}
                    onChange={(e) => setAppInterval(e.target.value)}
                    placeholder={tx('Ciklus (nap)')}
                    className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
                >
                  {tx('+ Gép felvétele')}
                </button>
              </form>
              <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                {(data?.appliances || []).map((a) => (
                  <div
                    key={a.id}
                    className="p-2 bg-slate-50 border border-slate-200 rounded flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold">
                        {a.applianceName} ({a.room})
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {tx('Következő:')} {a.nextDueAt}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void callReq(
                          `/api/batch07/family/appliances/${a.id}/serviced`,
                          'PATCH',
                          {},
                          tx('Ma szervizelve rögzítve.')
                        )
                      }
                      className="px-2 py-1 text-[11px] border border-slate-300 rounded bg-white hover:bg-slate-100"
                    >
                      {tx('Ma kész')}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-slate-700" />
                {tx('Garancia-lejárat Figyelő')}
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await callReq(
                    '/api/batch07/family/warranties',
                    'POST',
                    { productName: warProduct, vendor: warVendor, expiresAt: warExpires },
                    tx('Garancia mentve.')
                  );
                }}
                className="space-y-2 text-xs"
              >
                <input
                  type="text"
                  value={warProduct}
                  onChange={(e) => setWarProduct(e.target.value)}
                  placeholder={tx('Termék neve')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={warVendor}
                    onChange={(e) => setWarVendor(e.target.value)}
                    placeholder={tx('Bolt / Eladó')}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <input
                    type="date"
                    value={warExpires}
                    onChange={(e) => setWarExpires(e.target.value)}
                    className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
                >
                  {tx('+ Garancia figyelése')}
                </button>
              </form>
              <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                {(data?.warranties || []).map((w) => (
                  <div
                    key={w.id}
                    className="p-2 bg-slate-50 border border-slate-200 rounded flex justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold">{w.productName}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {w.expiresAt} ({w.daysRemaining} d)
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] self-start ${
                        w.status === 'expired'
                          ? 'bg-red-100 text-red-800'
                          : w.status === 'expiring_soon'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {w.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <QrCode className="h-4 w-4 text-slate-700" />
                {tx('Szoba QR Leltár-nyilvántartó')}
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await callReq(
                    '/api/batch07/family/inventory-qr',
                    'POST',
                    { room: qrRoom, itemName: qrItem, serialOrNotes: qrSerial },
                    tx('Leltár tétel + biztonságos SVG QR létrehozva.')
                  );
                }}
                className="space-y-2 text-xs"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={qrRoom}
                    onChange={(e) => setQrRoom(e.target.value)}
                    placeholder={tx('Helyiség')}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={qrItem}
                    onChange={(e) => setQrItem(e.target.value)}
                    placeholder={tx('Tárgynév / doboz')}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <input
                  type="text"
                  value={qrSerial}
                  onChange={(e) => setQrSerial(e.target.value)}
                  placeholder={tx('Sorozatszám / megjegyzés')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
                >
                  {tx('+ QR Címke Generálása')}
                </button>
              </form>
              <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
                {(data?.roomInventory || []).map((inv) => (
                  <div
                    key={inv.id}
                    className="p-2 bg-slate-50 border border-slate-200 rounded flex items-center gap-2.5"
                  >
                    <img
                      src={inv.qrSvgDataUrl}
                      alt={inv.qrCodeId}
                      className="h-14 w-14 rounded border border-slate-200 bg-white shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold truncate">
                        {inv.room}: {inv.itemName}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">{inv.qrCodeId}</div>
                      <a
                        href={inv.qrSvgDataUrl}
                        download={`${inv.qrCodeId}.svg`}
                        className="text-[11px] text-slate-700 underline"
                      >
                        {tx('SVG letöltése')}
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}

      {/* SECTION 4: Pets, Gifts, Roles */}
      {section === 'pets_gifts_roles' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Dog className="h-4 w-4 text-slate-700" />
              {tx('Háziállat-napló')}
            </h3>
            <form
              onSubmit={async (e) => {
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
                  onChange={(e) => setPetName(e.target.value)}
                  placeholder={tx('Kisállat neve')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
                <select
                  value={petKind}
                  onChange={(e) => setPetKind(e.target.value as PetCareLogEntry['entryKind'])}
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
                onChange={(e) => setPetTitle(e.target.value)}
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
              {(data?.petLogs || []).map((p) => (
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
                  onSubmit={async (e) => {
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
                      onChange={(e) => setGiftPerson(e.target.value)}
                      placeholder={tx('Személy')}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      value={giftMmdd}
                      onChange={(e) => setGiftMmdd(e.target.value)}
                      placeholder="HH-NN"
                      className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <input
                    type="text"
                    value={giftIdea}
                    onChange={(e) => setGiftIdea(e.target.value)}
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
                  {(data?.gifts || []).map((g) => (
                    <div
                      key={g.id}
                      className="p-2 bg-slate-50 border border-slate-200 rounded space-y-1"
                    >
                      <div className="font-semibold">
                        {g.personName} ({g.nextEventDate})
                      </div>
                      {g.ideas.map((idea) => (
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
                          onChange={(e) =>
                            setGiftNewIdea((prev) => ({ ...prev, [g.id]: e.target.value }))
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
                            setGiftNewIdea((prev) => ({ ...prev, [g.id]: '' }));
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
              onSubmit={async (e) => {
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
                onChange={(e) => setRoleName(e.target.value)}
                placeholder={tx('Név (pl. Vendég / Nagyszülő)')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <select
                value={roleType}
                onChange={(e) => setRoleType(e.target.value as FamilyMemberRole)}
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
              {(data?.profiles || []).map((p) => (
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
    </div>
  );
};
