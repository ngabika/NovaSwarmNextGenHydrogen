import crypto from 'node:crypto';
import type {
  FuelPriceWatchRecord,
  LocalEventItem,
  TransitWatchItem,
  TravelRouteSuggestion,
  TravelWeatherAlert,
  TravelWeatherAlertItem,
  TravelWeatherForecastDay,
  TripCostSplitGroup,
  TripPackingChecklist,
  VehicleMaintenanceItem,
} from '../../../shared/types';
import {
  computeSolarTimes,
  getHungarianPublicHoliday,
} from '../../automation/automationStudioSuite';
import { getState, updateState } from '../../state/store';

// ============================================================================
// F159: Napkelte/napnyugta, holdfázis és csillagászati események
// ============================================================================
export function getSolarAndAstronomyOverview(
  dateInput?: string | Date,
  latInput?: number,
  lonInput?: number
): {
  date: string;
  sunriseLocalHHMM: string;
  sunsetLocalHHMM: string;
  daylightHours: number;
  moonPhaseNameHu: string;
  moonIlluminationPct: number;
  moonAgeDays: number;
  upcomingAstronomyEvents: Array<{ date: string; name: string; kind: string }>;
} {
  const s = getState();
  const dateObj =
    dateInput instanceof Date
      ? dateInput
      : dateInput
        ? new Date(`${dateInput.slice(0, 10)}T12:00:00Z`)
        : new Date();
  const lat = Number.isFinite(latInput)
    ? Number(latInput)
    : (s.settings.defaultSolarLat ?? 47.4979);
  const lon = Number.isFinite(lonInput)
    ? Number(lonInput)
    : (s.settings.defaultSolarLon ?? 19.0402);

  const solar = computeSolarTimes(dateObj, lat, lon);
  const daylightHours = Number(
    Math.max(0, (solar.sunset.getTime() - solar.sunrise.getTime()) / 3_600_000).toFixed(2)
  );

  // Synodic month calculation relative to known new moon (2000-01-06 18:14 UTC)
  const synodicDays = 29.53058867;
  const refNewMoonMs = Date.UTC(2000, 0, 6, 18, 14, 0);
  const diffDays = (dateObj.getTime() - refNewMoonMs) / 86_400_000;
  const phaseFraction = (((diffDays % synodicDays) + synodicDays) % synodicDays) / synodicDays;
  const moonAgeDays = Number((phaseFraction * synodicDays).toFixed(1));
  const moonIlluminationPct = Math.round(((1 - Math.cos(phaseFraction * 2 * Math.PI)) / 2) * 100);

  let moonPhaseNameHu = 'Újhold';
  if (phaseFraction >= 0.03 && phaseFraction < 0.22) moonPhaseNameHu = 'Növő sarló';
  else if (phaseFraction < 0.28) moonPhaseNameHu = 'Első negyed';
  else if (phaseFraction < 0.47) moonPhaseNameHu = 'Növő hold';
  else if (phaseFraction < 0.53) moonPhaseNameHu = 'Telihold';
  else if (phaseFraction < 0.72) moonPhaseNameHu = 'Fogyó hold';
  else if (phaseFraction < 0.78) moonPhaseNameHu = 'Utolsó negyed';
  else if (phaseFraction < 0.97) moonPhaseNameHu = 'Fogyó sarló';

  const year = dateObj.getUTCFullYear();
  const isoToday = dateObj.toISOString().slice(0, 10);
  const yearlyCatalog = [
    { date: `${year}-01-03`, name: 'Quadrantidák meteorraj maximum', kind: 'Meteorraj' },
    { date: `${year}-03-20`, name: 'Tavaszi napéjegyenlőség', kind: 'Nap-esemény' },
    { date: `${year}-04-22`, name: 'Lyridák meteorraj maximum', kind: 'Meteorraj' },
    { date: `${year}-06-21`, name: 'Nyári napforduló (leghosszabb nappal)', kind: 'Nap-esemény' },
    { date: `${year}-08-12`, name: 'Perseidák meteorraj maximum', kind: 'Meteorraj' },
    { date: `${year}-09-22`, name: 'Őszi napéjegyenlőség', kind: 'Nap-esemény' },
    { date: `${year}-10-21`, name: 'Orionidák meteorraj maximum', kind: 'Meteorraj' },
    { date: `${year}-12-14`, name: 'Geminidák meteorraj maximum', kind: 'Meteorraj' },
    { date: `${year}-12-21`, name: 'Téli napforduló', kind: 'Nap-esemény' },
    { date: `${year + 1}-01-03`, name: 'Quadrantidák meteorraj maximum', kind: 'Meteorraj' },
  ];
  const upcomingAstronomyEvents = yearlyCatalog.filter((e) => e.date >= isoToday).slice(0, 5);

  return {
    date: isoToday,
    sunriseLocalHHMM: solar.sunriseLocalHHMM,
    sunsetLocalHHMM: solar.sunsetLocalHHMM,
    daylightHours,
    moonPhaseNameHu,
    moonIlluminationPct,
    moonAgeDays,
    upcomingAstronomyEvents,
  };
}

// ============================================================================
// F160: Úti költség-osztó (csoportos egyenleg és elszámolási javaslat)
// ============================================================================
export function createTripSplitGroup(input: {
  title: string;
  currency?: 'HUF' | 'EUR';
  participants: string[];
}): TripCostSplitGroup {
  const title = (input.title || '').trim();
  const participants = [
    ...new Set((input.participants || []).map((p) => p.trim()).filter(Boolean)),
  ];
  if (!title || participants.length < 2) {
    throw new Error('Adj meg útnevet és legalább 2 résztvevőt a költségosztáshoz.');
  }
  const group: TripCostSplitGroup = {
    id: `split-${crypto.randomUUID().slice(0, 8)}`,
    title,
    currency: input.currency || 'HUF',
    participants,
    expenses: [],
    createdAt: new Date().toISOString(),
  };
  updateState((st) => {
    st.tripCostSplitGroups = [group, ...(st.tripCostSplitGroups || [])].slice(0, 20);
  });
  return group;
}

export function addTripExpense(input: {
  groupId: string;
  payer: string;
  amount: number;
  description: string;
  sharedWith?: string[];
}): TripCostSplitGroup {
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Pozitív költségösszeg megadása kötelező.');
  }
  let updated: TripCostSplitGroup | null = null;
  updateState((st) => {
    const grp = (st.tripCostSplitGroups || []).find((g) => g.id === input.groupId);
    if (!grp) throw new Error('Úti költség-csoport nem található.');
    const payer = input.payer.trim();
    if (!grp.participants.includes(payer)) grp.participants.push(payer);
    const sharedWith =
      input.sharedWith && input.sharedWith.length > 0
        ? input.sharedWith.map((x) => x.trim()).filter(Boolean)
        : [...grp.participants];
    grp.expenses.push({
      id: `exp-${crypto.randomUUID().slice(0, 6)}`,
      payer,
      amount,
      description: input.description.trim() || 'Közös költség',
      sharedWith,
      createdAt: new Date().toISOString(),
    });
    updated = grp;
  });
  return updated!;
}

export function computeTripSettlements(groupId: string): {
  groupId: string;
  currency: 'HUF' | 'EUR';
  totalSpent: number;
  balances: Record<string, number>;
  transfers: Array<{ from: string; to: string; amount: number }>;
} {
  const grp = (getState().tripCostSplitGroups || []).find((g) => g.id === groupId);
  if (!grp) throw new Error('Úti költség-csoport nem található.');

  const balances: Record<string, number> = {};
  for (const p of grp.participants) balances[p] = 0;

  let totalSpent = 0;
  for (const exp of grp.expenses) {
    totalSpent += exp.amount;
    const targets = exp.sharedWith.length > 0 ? exp.sharedWith : grp.participants;
    const share = exp.amount / targets.length;
    balances[exp.payer] = (balances[exp.payer] || 0) + exp.amount;
    for (const member of targets) {
      balances[member] = (balances[member] || 0) - share;
    }
  }

  const debtors: Array<{ name: string; amount: number }> = [];
  const creditors: Array<{ name: string; amount: number }> = [];
  for (const [name, raw] of Object.entries(balances)) {
    const rounded = Number(raw.toFixed(2));
    balances[name] = rounded;
    if (rounded < -0.01) debtors.push({ name, amount: -rounded });
    else if (rounded > 0.01) creditors.push({ name, amount: rounded });
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const transfers: Array<{ from: string; to: string; amount: number }> = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    if (pay > 0.01) {
      transfers.push({
        from: debtors[i].name,
        to: creditors[j].name,
        amount: Math.round(pay * 100) / 100,
      });
    }
    debtors[i].amount -= pay;
    creditors[j].amount -= pay;
    if (debtors[i].amount <= 0.01) i += 1;
    if (creditors[j].amount <= 0.01) j += 1;
  }

  return {
    groupId: grp.id,
    currency: grp.currency,
    totalSpent: Number(totalSpent.toFixed(2)),
    balances,
    transfers,
  };
}
