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
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface BusinessOverviewData {
  robotsRespectEnabled: boolean;
  clients: CrmContact[];
  docs: BusinessQuoteInvoice[];
  contracts: Array<
    BusinessContractRecord & {
      daysRemaining: number;
      noticeDeadlineDate: string;
      alertActive: boolean;
    }
  >;
  rentalAssets: RentalAssetItem[];
  inventory: InventoryStockItem[];
  supportDrafts: SupportReplyDraftRecord[];
  weeklyReport: {
    periodDays: number;
    paidInvoicesCount: number;
    openQuotesCount: number;
    paidRevenueHuf: number;
    activeRentalsCount: number;
    totalRentalsCompleted: number;
    lowStockItemsCount: number;
    expiringContractsCount: number;
    dailyRevenueBars: Array<{ day: string; amountHuf: number }>;
    summaryMarkdown: string;
  };
  priceMonitors: PublicPriceMonitorItem[];
  marketingDrafts: MarketingPostDraftRecord[];
  kanbanCards: KanbanCard[];
}

type BusinessSection =
  'crm_docs' | 'rentals_inventory' | 'contracts_prices_report' | 'support_marketing_kanban';

export const BusinessSuitePanel: React.FC<{ onRefreshState: () => Promise<void> }> = ({
  onRefreshState,
}) => {
  const { tx, intlLocale } = useLocale();
  const [section, setSection] = useState<BusinessSection>('crm_docs');
  const [data, setData] = useState<BusinessOverviewData | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // F171 & F172
  const [crmSearch, setCrmSearch] = useState('');
  const [cliName, setCliName] = useState('Kovács Péter');
  const [cliCompany, setCliCompany] = useState('Alfa Építő Kft.');
  const [cliEmail, setCliEmail] = useState('iroda@alfa-epito.example');
  const [cliTaxId, setCliTaxId] = useState('12345678-2-41');

  const [docKind, setDocKind] = useState<'quote' | 'invoice'>('invoice');
  const [docClient, setDocClient] = useState('Alfa Építő Kft.');
  const [docItemDesc, setDocItemDesc] = useState('Ipari páramentesítő bérlet (5 nap)');
  const [docQty, setDocQty] = useState('5');
  const [docPrice, setDocPrice] = useState('9500');

  // F174 & F175
  const [rentName, setRentName] = useState('Makita bontókalapács');
  const [rentSku, setRentSku] = useState('NR-MAK-01');
  const [rentRate, setRentRate] = useState('8500');
  const [rentDeposit, setRentDeposit] = useState('35000');
  const [checkoutRenter, setCheckoutRenter] = useState<Record<string, string>>({});

  const [invSku, setInvSku] = useState('FILTER-HEPA-02');
  const [invName, setInvName] = useState('Ipari HEPA porszívó szűrő');
  const [invQty, setInvQty] = useState('4');
  const [invMin, setInvMin] = useState('3');

  // F173 & F178
  const [ctrTitle, setCtrTitle] = useState('Flottabérleti keretszerződés');
  const [ctrParty, setCtrParty] = useState('Beta Szerviz Zrt.');
  const [ctrEnd, setCtrEnd] = useState(() =>
    new Date(Date.now() + 18 * 86_400_000).toISOString().slice(0, 10)
  );

  const [prcLabel, setPrcLabel] = useState('Kompresszor 50L');
  const [prcUrl, setPrcUrl] = useState('https://example.com/kompresszor-50l');
  const [prcTarget, setPrcTarget] = useState('68000');

  // F176, F179, F180
  const [supCustomer, setSupCustomer] = useState('Nagy Eszter');
  const [supSubject, setSupSubject] = useState('Hétvégi gépátvétel');
  const [supSummary, setSupSummary] = useState(
    'Érdeklődöm, hogy szombaton délelőtt átvehető-e a szőnyegtisztító gép.'
  );
  const [supTemplate, setSupTemplate] =
    useState<SupportReplyDraftRecord['templateKind']>('rental_terms');

  const [mktTitle, setMktTitle] = useState('Tavaszi felújítás akció');
  const [mktPlatform, setMktPlatform] = useState<MarketingPostDraftRecord['platform']>('facebook');
  const [mktOffer, setMktOffer] = useState('20% kedvezmény hétvégi gépi csiszoló bérlésre');

  const [bizKanbanTitle, setBizKanbanTitle] = useState('Havi kaució elszámolás lezárása');
  const [bizKanbanPriority, setBizKanbanPriority] = useState<KanbanCard['priority']>('medium');

  const loadOverview = useCallback(async () => {
    try {
      const q = crmSearch.trim() ? `?q=${encodeURIComponent(crmSearch.trim())}` : '';
      const r = await fetch(`/api/batch07/business/overview${q}`);
      if (r.ok) setData((await r.json()) as BusinessOverviewData);
    } catch {
      // ignore offline
    }
  }, [crmSearch]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const sendReq = async (url: string, method: 'POST' | 'PATCH', body: unknown, okText: string) => {
    const r = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await r.json()) as { error?: string };
    if (!r.ok) {
      setStatusMsg(json.error || tx('Művelet sikertelen'));
      return null;
    }
    setStatusMsg(okText);
    await loadOverview();
    await onRefreshState();
    return json;
  };

  const rep = data?.weeklyReport;

  return (
    <div className="space-y-5" data-testid="business-suite-panel">
      {/* KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Kifizetett bevétel')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {(rep?.paidRevenueHuf ?? 0).toLocaleString(intlLocale)} Ft
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {tx('Számlák:')} {rep?.paidInvoicesCount ?? 0} · {tx('Ajánlatok:')}{' '}
            {rep?.openQuotesCount ?? 0}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('NovaRent aktív bérlések')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {rep?.activeRentalsCount ?? 0} / {data?.rentalAssets.length ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {tx('Összes kiadás:')} {rep?.totalRentalsCompleted ?? 0}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Készlet & Szerződés riasztás')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {rep?.lowStockItemsCount ?? 0} / {rep?.expiringContractsCount ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">{tx('Küszöb alatt / lejáró')}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Árfigyelő & Üzleti Kanban')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {data?.priceMonitors.length ?? 0} / {data?.kanbanCards.length ?? 0}
          </div>
          <div className="text-[11px] text-emerald-700 mt-1 flex items-center gap-1">
            <ShieldAlert className="h-3 w-3" />
            {data?.robotsRespectEnabled
              ? tx('robots.txt tiszteletben tartva')
              : tx('robots.txt ellenőrzés ki')}
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white border border-slate-200 rounded-xl p-2">
        {(
          [
            {
              id: 'crm_docs',
              label: tx('CRM & Számla/PDF'),
              icon: <FileText className="h-3.5 w-3.5" />,
            },
            {
              id: 'rentals_inventory',
              label: tx('NovaRent Bérlés & Készlet'),
              icon: <Package className="h-3.5 w-3.5" />,
            },
            {
              id: 'contracts_prices_report',
              label: tx('Szerződések, Árfigyelő & Riport'),
              icon: <BarChart3 className="h-3.5 w-3.5" />,
            },
            {
              id: 'support_marketing_kanban',
              label: tx('Ügyfélszolgálat, Marketing & Kanban'),
              icon: <Kanban className="h-3.5 w-3.5" />,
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

      {/* SECTION 1: CRM & Invoices */}
      {section === 'crm_docs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Users className="h-4 w-4 text-slate-700" />
              {tx('Ügyfél-nyilvántartás (CRM Light)')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await sendReq(
                  '/api/batch07/business/clients',
                  'POST',
                  { name: cliName, company: cliCompany, email: cliEmail, taxId: cliTaxId },
                  tx('Üzleti ügyfél mentve.')
                );
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
            >
              <input
                type="text"
                value={cliName}
                onChange={(e) => setCliName(e.target.value)}
                placeholder={tx('Kapcsolattartó neve')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={cliCompany}
                onChange={(e) => setCliCompany(e.target.value)}
                placeholder={tx('Cégnév')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="email"
                value={cliEmail}
                onChange={(e) => setCliEmail(e.target.value)}
                placeholder={tx('E-mail')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={cliTaxId}
                onChange={(e) => setCliTaxId(e.target.value)}
                placeholder={tx('Adószám')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="sm:col-span-2 px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Ügyfél mentése')}
              </button>
            </form>
            <input
              type="search"
              value={crmSearch}
              onChange={(e) => setCrmSearch(e.target.value)}
              placeholder={tx('Ügyfelek keresése név, cég vagy e-mail alapján...')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
            <div className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
              {(data?.clients || []).map((c) => (
                <div key={c.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="font-semibold text-slate-900">
                    {c.name} {c.company ? `· ${c.company}` : ''}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {c.email || '—'} {c.taxId ? `· ${c.taxId}` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FileText className="h-4 w-4 text-slate-700" />
              {tx('Ajánlat- és Számlasablonok (HUF/ÁFA + PDF)')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await sendReq(
                  '/api/batch07/business/docs',
                  'POST',
                  {
                    docKind,
                    clientName: docClient,
                    items: [
                      {
                        description: docItemDesc,
                        qty: Number(docQty) || 1,
                        unitPriceNetHuf: Number(docPrice) || 0,
                        vatRatePct: 27,
                      },
                    ],
                  },
                  tx('Bizonylat létrehozva (27% ÁFA).')
                );
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
            >
              <select
                value={docKind}
                onChange={(e) => setDocKind(e.target.value as 'quote' | 'invoice')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="invoice">{tx('Számla')}</option>
                <option value="quote">{tx('Árajánlat')}</option>
              </select>
              <input
                type="text"
                value={docClient}
                onChange={(e) => setDocClient(e.target.value)}
                placeholder={tx('Ügyfél / Vevő')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={docItemDesc}
                onChange={(e) => setDocItemDesc(e.target.value)}
                placeholder={tx('Tétel megnevezése')}
                className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                min="1"
                value={docQty}
                onChange={(e) => setDocQty(e.target.value)}
                placeholder={tx('Mennyiség')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                min="0"
                value={docPrice}
                onChange={(e) => setDocPrice(e.target.value)}
                placeholder={tx('Nettó egységár (Ft)')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="sm:col-span-2 px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Bizonylat kiállítása')}
              </button>
            </form>
            <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
              {(data?.docs || []).map((d) => (
                <div
                  key={d.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {d.docNumber} · {d.clientName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-600 tabular-nums">
                      {d.grossTotalHuf.toLocaleString(intlLocale)} {d.currency} ({d.status})
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {d.status !== 'paid' && (
                      <button
                        type="button"
                        onClick={() =>
                          void sendReq(
                            `/api/batch07/business/docs/${d.id}/status`,
                            'PATCH',
                            { status: 'paid' },
                            tx('Bizonylat fizetettként megjelölve.')
                          )
                        }
                        className="px-2 py-1 text-[11px] bg-emerald-700 text-white rounded"
                      >
                        {tx('Fizetve')}
                      </button>
                    )}
                    <a
                      href={`/api/batch07/business/docs/${d.id}/pdf`}
                      download={`${d.docNumber}.pdf`}
                      className="px-2 py-1 text-[11px] border border-slate-300 rounded bg-white hover:bg-slate-100"
                    >
                      PDF
                    </a>
                    <a
                      href={`/api/batch07/business/docs/${d.id}/html`}
                      className="px-2 py-1 text-[11px] border border-slate-300 rounded bg-white hover:bg-slate-100"
                    >
                      HTML
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: NovaRent Rentals & Inventory */}
      {section === 'rentals_inventory' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Wrench className="h-4 w-4 text-slate-700" />
              {tx('NovaRent Eszközbérlés (Kiadva / Kaució / Visszavétel)')}
            </h3>
            <form
              onSubmit={async (e) => {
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
                onChange={(e) => setRentName(e.target.value)}
                placeholder={tx('Eszköz neve')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={rentSku}
                onChange={(e) => setRentSku(e.target.value)}
                placeholder={tx('SKU / Sorozatszám')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={rentRate}
                onChange={(e) => setRentRate(e.target.value)}
                placeholder={tx('Napidíj (Ft)')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={rentDeposit}
                onChange={(e) => setRentDeposit(e.target.value)}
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
              {(data?.rentalAssets || []).map((a) => (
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
                        onChange={(e) =>
                          setCheckoutRenter((prev) => ({ ...prev, [a.id]: e.target.value }))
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
              onSubmit={async (e) => {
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
                onChange={(e) => setInvSku(e.target.value)}
                placeholder="SKU"
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                placeholder={tx('Terméknév')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={invQty}
                onChange={(e) => setInvQty(e.target.value)}
                placeholder={tx('Készlet')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={invMin}
                onChange={(e) => setInvMin(e.target.value)}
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
              {(data?.inventory || []).map((it) => {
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

      {/* SECTION 3: Contracts, Price Monitor, Weekly Report */}
      {section === 'contracts_prices_report' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-slate-700" />
              {tx('Szerződés-határidő Figyelő')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await sendReq(
                  '/api/batch07/business/contracts',
                  'POST',
                  { title: ctrTitle, counterparty: ctrParty, endDate: ctrEnd },
                  tx('Szerződés határidő rögzítve.')
                );
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={ctrTitle}
                onChange={(e) => setCtrTitle(e.target.value)}
                placeholder={tx('Szerződés megnevezése')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={ctrParty}
                onChange={(e) => setCtrParty(e.target.value)}
                placeholder={tx('Partner')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="date"
                value={ctrEnd}
                onChange={(e) => setCtrEnd(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Szerződés')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
              {(data?.contracts || []).map((c) => (
                <div key={c.id} className="p-2 bg-slate-50 border border-slate-200 rounded">
                  <div className="font-semibold">
                    {c.title} · {c.counterparty}
                  </div>
                  <div
                    className={`text-[11px] font-mono ${c.alertActive ? 'text-amber-700 font-semibold' : 'text-slate-500'}`}
                  >
                    {c.endDate} · {c.daysRemaining} d
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Globe className="h-4 w-4 text-slate-700" />
              {tx('Nyilvános Árfigyelő (robots.txt + SSRF)')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await sendReq(
                  '/api/batch07/business/price-monitor',
                  'POST',
                  {
                    label: prcLabel,
                    productUrl: prcUrl,
                    targetPriceHuf: Number(prcTarget) || undefined,
                  },
                  tx('Árellenőrzés lefutott.')
                );
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={prcLabel}
                onChange={(e) => setPrcLabel(e.target.value)}
                placeholder={tx('Termék neve')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="url"
                value={prcUrl}
                onChange={(e) => setPrcUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={prcTarget}
                onChange={(e) => setPrcTarget(e.target.value)}
                placeholder={tx('Célár (Ft)')}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('Ár & robots.txt ellenőrzés')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
              {(data?.priceMonitors || []).map((pm) => (
                <div key={pm.id} className="p-2 bg-slate-50 border border-slate-200 rounded">
                  <div className="flex justify-between gap-2 font-semibold">
                    <span>{pm.label}</span>
                    <span className="font-mono text-[11px]">{pm.lastStatus}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{pm.productUrl}</div>
                  {pm.lastObservedPriceHuf !== undefined && (
                    <div className="text-[11px] font-mono text-slate-700 tabular-nums">
                      {pm.lastObservedPriceHuf.toLocaleString(intlLocale)} {pm.lastCurrency}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-slate-700" />
              {tx('Heti Értékesítési Jelentés')}
            </h3>
            {rep && (
              <div className="space-y-3 text-xs">
                <div className="space-y-1.5">
                  {rep.dailyRevenueBars.map((bar) => (
                    <div key={bar.day} className="flex items-center gap-2">
                      <span className="font-mono text-[11px] w-12 text-slate-500">{bar.day}</span>
                      <div className="flex-1 bg-slate-100 rounded h-3 overflow-hidden">
                        <div
                          className="bg-slate-900 h-3 rounded"
                          style={{
                            width: `${rep.paidRevenueHuf > 0 ? Math.min(100, Math.round((bar.amountHuf / rep.paidRevenueHuf) * 100)) : 0}%`,
                          }}
                        />
                      </div>
                      <span className="font-mono text-[11px] tabular-nums">{bar.amountHuf} Ft</span>
                    </div>
                  ))}
                </div>
                <pre className="p-2.5 bg-slate-50 border border-slate-200 rounded whitespace-pre-wrap font-sans text-[11px] text-slate-700">
                  {rep.summaryMarkdown}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: Support, Marketing, Business Kanban */}
      {section === 'support_marketing_kanban' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-slate-700" />
              {tx('Ügyfélszolgálati Válasz-vázlatok')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await sendReq(
                  '/api/batch07/business/support-draft',
                  'POST',
                  {
                    customerName: supCustomer,
                    subject: supSubject,
                    incomingSummary: supSummary,
                    templateKind: supTemplate,
                    useAi: false,
                  },
                  tx('Válasz-vázlat elkészült.')
                );
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={supCustomer}
                onChange={(e) => setSupCustomer(e.target.value)}
                placeholder={tx('Ügyfél neve')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={supSubject}
                onChange={(e) => setSupSubject(e.target.value)}
                placeholder={tx('Tárgy')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <select
                value={supTemplate}
                onChange={(e) =>
                  setSupTemplate(e.target.value as SupportReplyDraftRecord['templateKind'])
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="rental_terms">{tx('Bérlési feltételek')}</option>
                <option value="quote_followup">{tx('Ajánlat utánkövetés')}</option>
                <option value="delay_apology">{tx('Csúszás / elnézéskérés')}</option>
                <option value="invoice_reminder">{tx('Számla emlékeztető')}</option>
                <option value="custom">{tx('Egyéni válasz')}</option>
              </select>
              <textarea
                rows={2}
                value={supSummary}
                onChange={(e) => setSupSummary(e.target.value)}
                placeholder={tx('Ügyfél megkeresése (untrusted input)...')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('Válasz-vázlat generálása')}
              </button>
            </form>
            <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
              {(data?.supportDrafts || []).map((sd) => (
                <div
                  key={sd.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded space-y-1"
                >
                  <div className="font-semibold">
                    {sd.customerName} · {sd.subject}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-600">
                    {sd.draftText}
                  </pre>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-slate-700" />
              {tx('Marketing Poszt-ütemező')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await sendReq(
                  '/api/batch07/business/marketing-draft',
                  'POST',
                  {
                    campaignTitle: mktTitle,
                    platform: mktPlatform,
                    keyOffer: mktOffer,
                    useAi: false,
                  },
                  tx('Marketing poszt vázlat elkészült.')
                );
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={mktTitle}
                onChange={(e) => setMktTitle(e.target.value)}
                placeholder={tx('Kampány címe')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <select
                value={mktPlatform}
                onChange={(e) =>
                  setMktPlatform(e.target.value as MarketingPostDraftRecord['platform'])
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="facebook">Facebook</option>
                <option value="instagram">Instagram</option>
                <option value="linkedin">LinkedIn</option>
                <option value="newsletter">{tx('Hírlevél')}</option>
              </select>
              <textarea
                rows={2}
                value={mktOffer}
                onChange={(e) => setMktOffer(e.target.value)}
                placeholder={tx('Fő ajánlat / üzenet...')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Poszt vázlat')}
              </button>
            </form>
            <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
              {(data?.marketingDrafts || []).map((md) => (
                <div
                  key={md.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded space-y-1"
                >
                  <div className="font-semibold">
                    [{md.platform}] {md.headline}
                  </div>
                  <p className="text-[11px] text-slate-600">{md.bodyText}</p>
                  <div className="text-[11px] font-mono text-slate-500">
                    {md.hashtags.join(' ')}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Kanban className="h-4 w-4 text-slate-700" />
              {tx('Vállalkozási Kanban Sáv')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await sendReq(
                  '/api/batch07/business/kanban',
                  'POST',
                  { title: bizKanbanTitle, priority: bizKanbanPriority },
                  tx('Üzleti Kanban kártya hozzáadva.')
                );
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={bizKanbanTitle}
                onChange={(e) => setBizKanbanTitle(e.target.value)}
                placeholder={tx('Üzleti feladat címe')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <div className="flex gap-2">
                <select
                  value={bizKanbanPriority}
                  onChange={(e) => setBizKanbanPriority(e.target.value as KanbanCard['priority'])}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="low">{tx('Alacsony')}</option>
                  <option value="medium">{tx('Közepes')}</option>
                  <option value="high">{tx('Magas')}</option>
                  <option value="critical">{tx('Kritikus')}</option>
                </select>
                <button
                  type="submit"
                  className="flex-1 px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
                >
                  {tx('+ Kártya')}
                </button>
              </div>
            </form>
            <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
              {(data?.kanbanCards || []).map((k) => (
                <div
                  key={k.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded space-y-1.5"
                >
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-slate-900">{k.title}</span>
                    <span className="font-mono text-[11px] text-slate-500">{k.status}</span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(['todo', 'in_progress', 'done'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          void sendReq(
                            `/api/batch07/business/kanban/${k.id}/move`,
                            'PATCH',
                            { status: st },
                            tx('Kanban státusz frissítve.')
                          )
                        }
                        className={`px-2 py-0.5 rounded text-[11px] border ${
                          k.status === st
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white border-slate-300 text-slate-700'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
