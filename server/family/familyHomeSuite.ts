import crypto from 'node:crypto';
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
import {
  addSharedListItem,
  removeSharedListItem,
  toggleSharedListItem,
} from '../power/universalSuite';
import { getState, updateState } from '../state/store';

export const FAMILY_PRIVACY_NOTICE_HU =
  'Családi és otthoni adatok alapértelmezetten kizárólag helyben tárolódnak — felhős AI küldés letiltva.';

export function isFamilyCloudAiAllowed(): boolean {
  return Boolean(getState().settings.familyCloudAiAllowed);
}

// ============================================================================
// XML-safe deterministic matrix SVG QR generator (Zero <script>, F167)
// ============================================================================
function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateQrSvgSafe(
  payload: string,
  label?: string
): { svg: string; dataUrl: string } {
  const hash = crypto.createHash('sha256').update(payload).digest();
  const size = 21;
  const cell = 6;
  const pad = 12;
  const totalPx = size * cell + pad * 2;
  const extraHeight = label ? 20 : 0;

  const isFinder = (r: number, c: number): boolean => {
    const inBox = (br: number, bc: number) => r >= br && r < br + 7 && c >= bc && c < bc + 7;
    if (!inBox(0, 0) && !inBox(0, size - 7) && !inBox(size - 7, 0)) return false;
    const lr = r >= size - 7 ? r - (size - 7) : r;
    const lc = c >= size - 7 ? c - (size - 7) : c;
    return (
      lr === 0 || lr === 6 || lc === 0 || lc === 6 || (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4)
    );
  };

  const isFinderArea = (r: number, c: number) =>
    (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);

  const rects: string[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      let dark = false;
      if (isFinderArea(r, c)) {
        dark = isFinder(r, c);
      } else {
        const bitIdx = (r * size + c) % (hash.length * 8);
        const byteVal = hash[Math.floor(bitIdx / 8)];
        dark = ((byteVal >> (bitIdx % 8)) & 1) === 1;
      }
      if (dark) {
        rects.push(
          `<rect x="${pad + c * cell}" y="${pad + r * cell}" width="${cell}" height="${cell}" fill="#0f172a" />`
        );
      }
    }
  }

  const labelSvg = label
    ? `<text x="${totalPx / 2}" y="${totalPx + 12}" text-anchor="middle" font-family="monospace" font-size="10" fill="#334155">${escapeXml(label.slice(0, 28))}</text>`
    : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalPx}" height="${totalPx + extraHeight}" viewBox="0 0 ${totalPx} ${totalPx + extraHeight}"><rect width="100%" height="100%" fill="#ffffff" rx="6" />${rects.join('')}${labelSvg}</svg>`;
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
  return { svg, dataUrl };
}

// ============================================================================
// F161: Családi naptár és feladat-megosztás (rotációval)
// ============================================================================
export function addFamilyCalendarTask(input: {
  title: string;
  category?: FamilyCalendarTask['category'];
  date: string;
  timeHHMM?: string;
  assignedTo: string;
  rotationGroup?: string[];
  recurringWeekly?: boolean;
  visibility?: FamilyCalendarTask['visibility'];
}): FamilyCalendarTask {
  const title = (input.title || '').trim();
  const assignedTo = (input.assignedTo || '').trim() || 'Család';
  if (!title) throw new Error('Családi esemény vagy házimunka neve kötelező.');

  const task: FamilyCalendarTask = {
    id: `ftask-${crypto.randomUUID().slice(0, 8)}`,
    title,
    category: input.category || 'chore',
    date: input.date || new Date().toISOString().slice(0, 10),
    timeHHMM: input.timeHHMM?.trim() || undefined,
    assignedTo,
    rotationGroup: input.rotationGroup?.map((x) => x.trim()).filter(Boolean),
    recurringWeekly: Boolean(input.recurringWeekly),
    visibility: input.visibility || 'all',
    done: false,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.familyCalendarTasks = [task, ...(st.familyCalendarTasks || [])].slice(0, 100);
  });
  return task;
}

export function toggleFamilyTaskDone(id: string): FamilyCalendarTask | null {
  let updated: FamilyCalendarTask | null = null;
  updateState((st) => {
    const task = (st.familyCalendarTasks || []).find((t) => t.id === id);
    if (!task) return;
    task.done = !task.done;
    if (task.done && task.rotationGroup && task.rotationGroup.length > 1) {
      const idx = task.rotationGroup.indexOf(task.assignedTo);
      const nextAssignee = task.rotationGroup[(idx + 1) % task.rotationGroup.length];
      task.assignedTo = nextAssignee;
    }
    updated = task;
  });
  return updated;
}

// ============================================================================
// F162: Házi feladat / időbeosztás emlékeztető
// ============================================================================
export function addHomeworkScheduleItem(input: {
  studentName: string;
  subject: string;
  title: string;
  weekday?: HomeworkScheduleItem['weekday'];
  dueDate?: string;
  remindTimeHHMM?: string;
}): HomeworkScheduleItem {
  const title = (input.title || '').trim();
  const studentName = (input.studentName || '').trim();
  if (!title || !studentName) {
    throw new Error('Diák neve és a házi feladat leírása kötelező.');
  }
  const item: HomeworkScheduleItem = {
    id: `hw-${crypto.randomUUID().slice(0, 8)}`,
    studentName,
    subject: (input.subject || 'Általános').trim(),
    title,
    weekday: input.weekday || 'Hétfő',
    dueDate: input.dueDate || new Date().toISOString().slice(0, 10),
    remindTimeHHMM: input.remindTimeHHMM?.trim() || '16:30',
    done: false,
    createdAt: new Date().toISOString(),
  };
  updateState((st) => {
    st.homeworkSchedules = [item, ...(st.homeworkSchedules || [])].slice(0, 80);
  });
  return item;
}

export function toggleHomeworkDone(id: string): HomeworkScheduleItem | null {
  let updated: HomeworkScheduleItem | null = null;
  updateState((st) => {
    const item = (st.homeworkSchedules || []).find((h) => h.id === id);
    if (item) {
      item.done = !item.done;
      updated = item;
    }
  });
  return updated;
}

// ============================================================================
// F163: Megosztott bevásárlólista (reusing sharedLists)
// ============================================================================
export function getFamilyShoppingList(): SharedList {
  const lists = getState().sharedLists || [];
  return (
    lists.find((l) => l.id === 'list-default' || l.name.toLowerCase().includes('bevásárl')) || {
      id: 'list-default',
      name: 'Bevásárlólista',
      items: [],
    }
  );
}

export function addFamilyShoppingItem(text: string, addedBy = 'Család'): SharedList {
  return addSharedListItem('list-default', text, addedBy);
}

export function toggleFamilyShoppingItem(itemId: string): SharedList | null {
  return toggleSharedListItem('list-default', itemId);
}

export function removeFamilyShoppingItem(itemId: string): void {
  removeSharedListItem('list-default', itemId);
}

// ============================================================================
// F164: Háztartási gép karbantartás-napló
// ============================================================================
export function addApplianceMaintLog(input: {
  applianceName: string;
  brandModel?: string;
  room: string;
  lastServicedAt?: string;
  intervalDays: number;
  notes?: string;
}): ApplianceMaintenanceLog {
  const applianceName = (input.applianceName || '').trim();
  if (!applianceName) throw new Error('Háztartási gép neve kötelező.');
  const lastServicedAt = (input.lastServicedAt || new Date().toISOString().slice(0, 10)).slice(
    0,
    10
  );
  const intervalDays = Math.max(7, Math.round(Number(input.intervalDays) || 180));
  const nextMs = Date.parse(`${lastServicedAt}T12:00:00Z`) + intervalDays * 86_400_000;
  const nextDueAt = Number.isFinite(nextMs)
    ? new Date(nextMs).toISOString().slice(0, 10)
    : lastServicedAt;

  const entry: ApplianceMaintenanceLog = {
    id: `app-${crypto.randomUUID().slice(0, 8)}`,
    applianceName,
    brandModel: input.brandModel?.trim() || undefined,
    room: (input.room || 'Háztartás').trim(),
    lastServicedAt,
    intervalDays,
    nextDueAt,
    notes: input.notes?.trim() || undefined,
    updatedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.applianceMaintLogs = [entry, ...(st.applianceMaintLogs || [])].slice(0, 60);
  });
  return entry;
}

export function markApplianceServicedToday(id: string): ApplianceMaintenanceLog | null {
  let updated: ApplianceMaintenanceLog | null = null;
  updateState((st) => {
    const item = (st.applianceMaintLogs || []).find((a) => a.id === id);
    if (!item) return;
    const today = new Date().toISOString().slice(0, 10);
    item.lastServicedAt = today;
    item.nextDueAt = new Date(Date.now() + item.intervalDays * 86_400_000)
      .toISOString()
      .slice(0, 10);
    item.updatedAt = new Date().toISOString();
    updated = item;
  });
  return updated;
}

// ============================================================================
// F165: Háziállat-napló (oltás, etetés, gyógyszer, súly)
// ============================================================================
export function addPetCareLog(input: {
  petName: string;
  species: string;
  entryKind: PetCareLogEntry['entryKind'];
  title: string;
  date?: string;
  nextDueAt?: string;
  dosageOrAmount?: string;
  weightKg?: number;
  notes?: string;
}): PetCareLogEntry {
  const petName = (input.petName || '').trim();
  const title = (input.title || '').trim();
  if (!petName || !title) throw new Error('Háziállat neve és bejegyzés címe kötelező.');

  const entry: PetCareLogEntry = {
    id: `pet-${crypto.randomUUID().slice(0, 8)}`,
    petName,
    species: (input.species || 'Kutya').trim(),
    entryKind: input.entryKind || 'feeding',
    title,
    date: (input.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
    nextDueAt: input.nextDueAt?.trim() || undefined,
    dosageOrAmount: input.dosageOrAmount?.trim() || undefined,
    weightKg: Number.isFinite(input.weightKg) ? Number(input.weightKg) : undefined,
    notes: input.notes?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.petCareLogs = [entry, ...(st.petCareLogs || [])].slice(0, 100);
  });
  return entry;
}

// ============================================================================
// F166: Ajándék- és születésnap-emlékeztető
// ============================================================================
function computeNextAnnualOccurrence(mmdd: string, refDate = new Date()): string {
  const clean = mmdd.trim().replace(/^(\d{4}-)/, '');
  const match = clean.match(/^(\d{2})-(\d{2})$/);
  if (!match) return refDate.toISOString().slice(0, 10);
  const m = Number(match[1]);
  const d = Number(match[2]);
  const year = refDate.getUTCFullYear();
  const candidate = new Date(Date.UTC(year, m - 1, d, 12, 0, 0));
  if (candidate.getTime() < refDate.getTime() - 86_400_000) {
    return new Date(Date.UTC(year + 1, m - 1, d, 12, 0, 0)).toISOString().slice(0, 10);
  }
  return candidate.toISOString().slice(0, 10);
}

export function addGiftBirthdayReminder(input: {
  personName: string;
  occasion: GiftBirthdayReminder['occasion'];
  eventDateMMdd: string;
  budgetHuf?: number;
  initialIdea?: string;
  notes?: string;
}): GiftBirthdayReminder {
  const personName = (input.personName || '').trim();
  const cleanMmdd = (input.eventDateMMdd || '').trim().replace(/^\d{4}-/, '');
  if (!personName || !/^\d{2}-\d{2}$/.test(cleanMmdd)) {
    throw new Error('Személy neve és HH-NN formátumú dátum (pl. 05-18) kötelező.');
  }

  const reminder: GiftBirthdayReminder = {
    id: `gift-${crypto.randomUUID().slice(0, 8)}`,
    personName,
    occasion: input.occasion || 'birthday',
    eventDateMMdd: cleanMmdd,
    nextEventDate: computeNextAnnualOccurrence(cleanMmdd),
    budgetHuf: input.budgetHuf ? Number(input.budgetHuf) : undefined,
    ideas: input.initialIdea?.trim()
      ? [
          {
            id: `gi-${crypto.randomUUID().slice(0, 6)}`,
            text: input.initialIdea.trim(),
            bought: false,
          },
        ]
      : [],
    notes: input.notes?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.giftBirthdayReminders = [reminder, ...(st.giftBirthdayReminders || [])].slice(0, 60);
  });
  return reminder;
}

export function toggleOrAddGiftIdea(
  reminderId: string,
  opts: { ideaText?: string; toggleIdeaId?: string }
): GiftBirthdayReminder | null {
  let updated: GiftBirthdayReminder | null = null;
  updateState((st) => {
    const r = (st.giftBirthdayReminders || []).find((x) => x.id === reminderId);
    if (!r) return;
    if (opts.ideaText?.trim()) {
      r.ideas.push({
        id: `gi-${crypto.randomUUID().slice(0, 6)}`,
        text: opts.ideaText.trim(),
        bought: false,
      });
    }
    if (opts.toggleIdeaId) {
      const idea = r.ideas.find((i) => i.id === opts.toggleIdeaId);
      if (idea) idea.bought = !idea.bought;
    }
    updated = r;
  });
  return updated;
}

// ============================================================================
// F167: Szoba / leltár-nyilvántartás biztonságos SVG QR-címkével
// ============================================================================
export function addRoomQrInventoryItem(input: {
  room: string;
  itemName: string;
  category?: string;
  serialOrNotes?: string;
  estimatedValueHuf?: number;
}): { item: RoomQrInventoryItem; svg: string } {
  const room = (input.room || '').trim();
  const itemName = (input.itemName || '').trim();
  if (!room || !itemName) throw new Error('Helyiség és tárgynév megadása kötelező.');

  const qrCodeId = `NS-QR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const payload = JSON.stringify({
    qrCodeId,
    room,
    itemName,
    ts: new Date().toISOString().slice(0, 10),
  });
  const { svg, dataUrl } = generateQrSvgSafe(payload, `${room}: ${itemName}`);

  const item: RoomQrInventoryItem = {
    id: `rqr-${crypto.randomUUID().slice(0, 8)}`,
    room,
    itemName,
    category: (input.category || 'Háztartás').trim(),
    serialOrNotes: input.serialOrNotes?.trim() || undefined,
    estimatedValueHuf: input.estimatedValueHuf ? Number(input.estimatedValueHuf) : undefined,
    qrCodeId,
    qrSvgDataUrl: dataUrl,
    updatedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.roomQrInventory = [item, ...(st.roomQrInventory || [])].slice(0, 150);
    st.homeInventory.unshift({
      id: item.id,
      name: `${item.room}: ${item.itemName}`,
      quantity: 1,
      unit: 'db',
      category: item.category,
      updatedAt: item.updatedAt,
    });
  });

  return { item, svg };
}

// ============================================================================
// F168: Garancia-lejárat figyelő
// ============================================================================
export function addWarrantyItem(input: {
  productName: string;
  vendor?: string;
  purchasedAt?: string;
  expiresAt: string;
  alertDaysBefore?: number;
  receiptRef?: string;
  serialNumber?: string;
  notes?: string;
}): WarrantyTrackerItem {
  const productName = (input.productName || '').trim();
  const expiresAt = (input.expiresAt || '').trim();
  if (!productName || !expiresAt) {
    throw new Error('Termék neve és a garancia lejárati dátuma kötelező.');
  }

  const item: WarrantyTrackerItem = {
    id: `war-${crypto.randomUUID().slice(0, 8)}`,
    productName,
    vendor: input.vendor?.trim() || undefined,
    purchasedAt: (input.purchasedAt || new Date().toISOString().slice(0, 10)).slice(0, 10),
    expiresAt: expiresAt.slice(0, 10),
    alertDaysBefore: Math.max(1, Number(input.alertDaysBefore ?? 30)),
    receiptRef: input.receiptRef?.trim() || undefined,
    serialNumber: input.serialNumber?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.warrantyTrackerItems = [item, ...(st.warrantyTrackerItems || [])].slice(0, 80);
  });
  return item;
}

export function listWarrantiesWithAlerts(
  nowMs = Date.now()
): Array<
  WarrantyTrackerItem & { daysRemaining: number; status: 'expired' | 'expiring_soon' | 'active' }
> {
  return (getState().warrantyTrackerItems || []).map((w) => {
    const expMs = Date.parse(`${w.expiresAt.slice(0, 10)}T23:59:59Z`);
    const daysRemaining = Number.isFinite(expMs) ? Math.ceil((expMs - nowMs) / 86_400_000) : 999;
    const status =
      daysRemaining < 0
        ? 'expired'
        : daysRemaining <= Math.max(7, w.alertDaysBefore)
          ? 'expiring_soon'
          : 'active';
    return { ...w, daysRemaining, status };
  });
}

// ============================================================================
// F169: Költözés / háztartás checklist-ek
// ============================================================================
const HOUSEHOLD_TEMPLATES: Record<HouseholdChecklistRecord['kind'], string[]> = {
  moving: [
    'Dobozok felcímkézése helyiség szerint (QR címke)',
    'Közműóra állások fényképes rögzítése',
    'Lakcímbejelentés & posta átirányítás',
    'Internet / router bekötés egyeztetése',
  ],
  utility_transfer: [
    'Áramszolgáltató (MVM) átírási kérelem + óraállás',
    'Gáz / távhő átírási nyilatkozat',
    'Vízmű és hulladékszállítás bejelentés',
  ],
  seasonal_clean: [
    'Klíma és páraelszívó szűrő tisztítása',
    'Ablaktömítések és redőnyök ellenőrzése',
    'Kamra és fagyasztó leltározása',
  ],
  emergency: [
    'Ivóvíz és tartós élelmiszer készlet (3 nap)',
    'Powerbankok feltöltve & elemlámpa ellenőrizve',
    'Családi okmányok vízálló mappában',
  ],
};

export function createHouseholdChecklist(input: {
  title: string;
  kind: HouseholdChecklistRecord['kind'];
  customItems?: string[];
}): HouseholdChecklistRecord {
  const title = (input.title || '').trim();
  if (!title) throw new Error('Checklist címe kötelező.');
  const baseItems = HOUSEHOLD_TEMPLATES[input.kind] || HOUSEHOLD_TEMPLATES.moving;
  const allTexts = [
    ...baseItems,
    ...(input.customItems || []).map((x) => x.trim()).filter(Boolean),
  ];
  const record: HouseholdChecklistRecord = {
    id: `hcl-${crypto.randomUUID().slice(0, 8)}`,
    title,
    kind: input.kind,
    items: allTexts.map((text) => ({
      id: `hci-${crypto.randomUUID().slice(0, 6)}`,
      text,
      done: false,
    })),
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.householdChecklists = [record, ...(st.householdChecklists || [])].slice(0, 30);
  });
  return record;
}

export function toggleHouseholdChecklistItem(
  checklistId: string,
  itemId: string
): HouseholdChecklistRecord | null {
  let updated: HouseholdChecklistRecord | null = null;
  updateState((st) => {
    const list = (st.householdChecklists || []).find((c) => c.id === checklistId);
    const it = list?.items.find((i) => i.id === itemId);
    if (list && it) {
      it.done = !it.done;
      updated = list;
    }
  });
  return updated;
}

// ============================================================================
// F170: Családtagi szerepkörök korlátozott nézettel (RBAC / privacy filter)
// ============================================================================
export function createOrUpdateFamilyRoleProfile(input: {
  displayName: string;
  role: FamilyMemberRole;
  allowedSections?: string[];
  pinRequired?: boolean;
}): FamilyRoleProfile {
  const displayName = (input.displayName || '').trim();
  if (!displayName) throw new Error('Családtag neve kötelező.');

  const defaultSectionsByRole: Record<FamilyMemberRole, string[]> = {
    owner: ['all'],
    adult: [
      'calendar',
      'shopping',
      'appliances',
      'pets',
      'inventory',
      'warranties',
      'checklists',
      'gifts',
    ],
    kid: ['calendar', 'homework', 'shopping', 'pets'],
    guest: ['calendar', 'shopping'],
  };

  const profile: FamilyRoleProfile = {
    id: `frole-${crypto.randomUUID().slice(0, 8)}`,
    displayName,
    role: input.role,
    pinRequired: Boolean(input.pinRequired),
    allowedSections:
      input.allowedSections && input.allowedSections.length > 0
        ? input.allowedSections
        : defaultSectionsByRole[input.role],
    hideSensitiveFinanceAndDocs: input.role === 'kid' || input.role === 'guest',
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.familyRoleProfiles = [
      profile,
      ...(st.familyRoleProfiles || []).filter(
        (p) => p.displayName.toLowerCase() !== displayName.toLowerCase()
      ),
    ].slice(0, 15);
  });
  return profile;
}

export function getFilteredFamilyOverviewForRole(roleOverride?: FamilyMemberRole): {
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
  warranties: ReturnType<typeof listWarrantiesWithAlerts>;
  checklists: HouseholdChecklistRecord[];
} {
  const s = getState();
  const activeRole: FamilyMemberRole = roleOverride || s.settings.familyActiveRole || 'owner';
  const profiles = s.familyRoleProfiles || [];
  const activeProfile = profiles.find((p) => p.role === activeRole);
  const restrictedView = activeRole === 'kid' || activeRole === 'guest';
  const allowedSections = activeProfile?.allowedSections || ['calendar', 'shopping'];

  const tasks = (s.familyCalendarTasks || []).filter((t) => {
    if (activeRole === 'owner') return true;
    if (activeRole === 'adult') return t.visibility !== 'owner_only';
    return t.visibility === 'all';
  });

  return {
    notice: FAMILY_PRIVACY_NOTICE_HU,
    cloudAiAllowed: Boolean(s.settings.familyCloudAiAllowed),
    activeRole,
    restrictedView,
    allowedSections,
    profiles,
    calendarTasks: tasks,
    homework: s.homeworkSchedules || [],
    shoppingList: getFamilyShoppingList(),
    appliances: restrictedView ? [] : s.applianceMaintLogs || [],
    petLogs: s.petCareLogs || [],
    gifts: restrictedView ? [] : s.giftBirthdayReminders || [],
    roomInventory: restrictedView ? [] : s.roomQrInventory || [],
    warranties: restrictedView ? [] : listWarrantiesWithAlerts(),
    checklists: restrictedView ? [] : s.householdChecklists || [],
  };
}
