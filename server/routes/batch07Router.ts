import express from 'express';
import type { FamilyMemberRole, KanbanCard } from '../../shared/types';
import {
  addBusinessContract,
  addOrCheckPublicPriceMonitor,
  addRentalAsset,
  adjustInventoryStockQuantity,
  buildMinimalInvoicePdfBuffer,
  checkoutRentalAsset,
  createBusinessKanbanCard,
  createQuoteOrInvoice,
  generateMarketingPostDraft,
  generateSupportReplyDraft,
  generateWeeklySalesReport,
  listBusinessCrmClients,
  listBusinessKanbanCards,
  listContractsWithDeadlines,
  moveBusinessKanbanCard,
  renderQuoteInvoiceHtml,
  returnRentalAsset,
  updateQuoteInvoiceStatus,
  upsertBusinessCrmClient,
  upsertInventoryStockItem,
} from '../business/businessSuite';
import {
  addApplianceMaintLog,
  addFamilyCalendarTask,
  addFamilyShoppingItem,
  addGiftBirthdayReminder,
  addHomeworkScheduleItem,
  addPetCareLog,
  addRoomQrInventoryItem,
  addWarrantyItem,
  createHouseholdChecklist,
  createOrUpdateFamilyRoleProfile,
  getFilteredFamilyOverviewForRole,
  markApplianceServicedToday,
  removeFamilyShoppingItem,
  toggleFamilyShoppingItem,
  toggleFamilyTaskDone,
  toggleHomeworkDone,
  toggleHouseholdChecklistItem,
  toggleOrAddGiftIdea,
} from '../family/familyHomeSuite';
import { isFeatureFlagEnabled } from '../platform/pluginManager';
import { recordAnonymizedError } from '../platform/reliabilityAndDiagnostics';
import { getState, updateState } from '../state/store';
import {
  addLocalEventToCalendar,
  addOrRefreshTransitWatch,
  addTripExpense,
  addVehicleReminder,
  computeTripSettlements,
  createPackingChecklist,
  createTripSplitGroup,
  deleteTransitWatch,
  fetchHuWeatherForecast,
  fetchOrAddLocalEvents,
  getHuHolidayAwareCalendar,
  getSolarAndAstronomyOverview,
  listVehicleMaintenanceWithAlerts,
  planRouteWithDeparture,
  recordOrFetchFuelPrices,
  togglePackingChecklistItem,
  toggleVehicleReminderDone,
} from '../travel/travelLocalSuite';

export function createBatch07Router(broadcastEvent: (type: string, payload?: unknown) => void) {
  const router = express.Router();

  const handleErr = (res: express.Response, err: unknown, tag = 'batch07') => {
    const msg = err instanceof Error ? err.message : String(err);
    recordAnonymizedError(msg, 'batch07_api', tag);
    res.status(400).json({ error: msg });
  };

  // ==================== P) UTAZÁS ÉS HELYI (F151–F160) ====================
  router.get('/travel/overview', (_req, res) => {
    try {
      const s = getState();
      res.json({
        featureEnabled: isFeatureFlagEnabled('travel.huLocalSuite'),
        weatherAlerts: s.travelWeatherAlerts || [],
        transitWatchItems: s.transitWatchItems || [],
        routeSuggestions: s.travelRouteSuggestions || [],
        holidays: getHuHolidayAwareCalendar(),
        fuelPrices: s.fuelPriceWatches || [],
        packingChecklists: s.tripPackingChecklists || [],
        vehicleMaintenance: listVehicleMaintenanceWithAlerts(),
        localEvents: s.localEventItems || [],
        astronomy: getSolarAndAstronomyOverview(),
        tripSplitGroups: s.tripCostSplitGroups || [],
      });
    } catch (err) {
      handleErr(res, err, 'travel:overview');
    }
  });

  router.post('/travel/weather', async (req, res) => {
    try {
      const record = await fetchHuWeatherForecast(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'travel:weather');
    }
  });

  router.post('/travel/transit', async (req, res) => {
    try {
      const item = await addOrRefreshTransitWatch(req.body || {});
      broadcastEvent('state:updated');
      res.json({ item });
    } catch (err) {
      handleErr(res, err, 'travel:transit:add');
    }
  });

  router.delete('/travel/transit/:id', (req, res) => {
    try {
      deleteTransitWatch(req.params.id);
      broadcastEvent('state:updated');
      res.json({ ok: true });
    } catch (err) {
      handleErr(res, err, 'travel:transit:delete');
    }
  });

  router.post('/travel/routes', (req, res) => {
    try {
      const suggestion = planRouteWithDeparture(req.body || {});
      broadcastEvent('state:updated');
      res.json({ suggestion });
    } catch (err) {
      handleErr(res, err, 'travel:routes');
    }
  });

  router.get('/travel/holidays', (req, res) => {
    try {
      const year = req.query.year ? Number(req.query.year) : undefined;
      const ref = typeof req.query.date === 'string' ? req.query.date : undefined;
      res.json(getHuHolidayAwareCalendar(Number.isFinite(year) ? year : undefined, ref));
    } catch (err) {
      handleErr(res, err, 'travel:holidays');
    }
  });

  router.post('/travel/fuel', async (req, res) => {
    try {
      const record = await recordOrFetchFuelPrices(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'travel:fuel');
    }
  });

  router.post('/travel/packing', (req, res) => {
    try {
      const list = createPackingChecklist(req.body || {});
      broadcastEvent('state:updated');
      res.json({ list });
    } catch (err) {
      handleErr(res, err, 'travel:packing:create');
    }
  });

  router.patch('/travel/packing/:id', (req, res) => {
    try {
      const list = togglePackingChecklistItem(req.params.id, req.body || {});
      if (!list) return res.status(404).json({ error: 'Csomaglista nem található.' });
      broadcastEvent('state:updated');
      res.json({ list });
    } catch (err) {
      handleErr(res, err, 'travel:packing:toggle');
    }
  });

  router.post('/travel/vehicles', (req, res) => {
    try {
      const item = addVehicleReminder(req.body || {});
      broadcastEvent('state:updated');
      res.json({ item, all: listVehicleMaintenanceWithAlerts() });
    } catch (err) {
      handleErr(res, err, 'travel:vehicles:add');
    }
  });

  router.patch('/travel/vehicles/:id/toggle', (req, res) => {
    try {
      const item = toggleVehicleReminderDone(req.params.id);
      if (!item) return res.status(404).json({ error: 'Jármű-emlékeztető nem található.' });
      broadcastEvent('state:updated');
      res.json({ item, all: listVehicleMaintenanceWithAlerts() });
    } catch (err) {
      handleErr(res, err, 'travel:vehicles:toggle');
    }
  });

  router.post('/travel/events', async (req, res) => {
    try {
      const added = await fetchOrAddLocalEvents(req.body || {});
      broadcastEvent('state:updated');
      res.json({ added });
    } catch (err) {
      handleErr(res, err, 'travel:events:add');
    }
  });

  router.post('/travel/events/:id/calendar', (req, res) => {
    try {
      const result = addLocalEventToCalendar(req.params.id);
      if (!result.added) return res.status(404).json({ error: 'Helyi esemény nem található.' });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'travel:events:calendar');
    }
  });

  router.get('/travel/astronomy', (req, res) => {
    try {
      const dateStr = typeof req.query.date === 'string' ? req.query.date : undefined;
      const lat = req.query.lat ? Number(req.query.lat) : undefined;
      const lon = req.query.lon ? Number(req.query.lon) : undefined;
      res.json(getSolarAndAstronomyOverview(dateStr, lat, lon));
    } catch (err) {
      handleErr(res, err, 'travel:astronomy');
    }
  });

  router.post('/travel/splits', (req, res) => {
    try {
      const group = createTripSplitGroup(req.body || {});
      broadcastEvent('state:updated');
      res.json({ group });
    } catch (err) {
      handleErr(res, err, 'travel:splits:create');
    }
  });

  router.post('/travel/splits/:id/expenses', (req, res) => {
    try {
      const group = addTripExpense({ ...(req.body || {}), groupId: req.params.id });
      const settlement = computeTripSettlements(req.params.id);
      broadcastEvent('state:updated');
      res.json({ group, settlement });
    } catch (err) {
      handleErr(res, err, 'travel:splits:expense');
    }
  });

  router.get('/travel/splits/:id/settlement', (req, res) => {
    try {
      res.json(computeTripSettlements(req.params.id));
    } catch (err) {
      handleErr(res, err, 'travel:splits:settlement');
    }
  });

  // ==================== Q) CSALÁD ÉS OTTHONI SZERVEZÉS (F161–F170) ====================
  router.get('/family/overview', (req, res) => {
    try {
      const rawRole = typeof req.query.role === 'string' ? req.query.role : undefined;
      const validRoles: FamilyMemberRole[] = ['owner', 'adult', 'kid', 'guest'];
      const roleOverride = validRoles.includes(rawRole as FamilyMemberRole)
        ? (rawRole as FamilyMemberRole)
        : undefined;
      res.json({
        featureEnabled: isFeatureFlagEnabled('family.homeOrgSuite'),
        ...getFilteredFamilyOverviewForRole(roleOverride),
      });
    } catch (err) {
      handleErr(res, err, 'family:overview');
    }
  });

  router.post('/family/tasks', (req, res) => {
    try {
      const task = addFamilyCalendarTask(req.body || {});
      broadcastEvent('state:updated');
      res.json({ task });
    } catch (err) {
      handleErr(res, err, 'family:tasks:add');
    }
  });

  router.patch('/family/tasks/:id/toggle', (req, res) => {
    try {
      const task = toggleFamilyTaskDone(req.params.id);
      if (!task) return res.status(404).json({ error: 'Családi feladat nem található.' });
      broadcastEvent('state:updated');
      res.json({ task });
    } catch (err) {
      handleErr(res, err, 'family:tasks:toggle');
    }
  });

  router.post('/family/homework', (req, res) => {
    try {
      const item = addHomeworkScheduleItem(req.body || {});
      broadcastEvent('state:updated');
      res.json({ item });
    } catch (err) {
      handleErr(res, err, 'family:homework:add');
    }
  });

  router.patch('/family/homework/:id/toggle', (req, res) => {
    try {
      const item = toggleHomeworkDone(req.params.id);
      if (!item) return res.status(404).json({ error: 'Házi feladat nem található.' });
      broadcastEvent('state:updated');
      res.json({ item });
    } catch (err) {
      handleErr(res, err, 'family:homework:toggle');
    }
  });

  router.post('/family/shopping', (req, res) => {
    try {
      const { text, addedBy } = (req.body || {}) as { text?: string; addedBy?: string };
      if (!text?.trim()) return res.status(400).json({ error: 'A tétel szövege kötelező.' });
      const list = addFamilyShoppingItem(text.trim(), addedBy?.trim() || 'Család');
      broadcastEvent('state:updated');
      res.json({ list });
    } catch (err) {
      handleErr(res, err, 'family:shopping:add');
    }
  });

  router.patch('/family/shopping/:itemId/toggle', (req, res) => {
    try {
      const list = toggleFamilyShoppingItem(req.params.itemId);
      if (!list) return res.status(404).json({ error: 'Bevásárlólista tétel nem található.' });
      broadcastEvent('state:updated');
      res.json({ list });
    } catch (err) {
      handleErr(res, err, 'family:shopping:toggle');
    }
  });

  router.delete('/family/shopping/:itemId', (req, res) => {
    try {
      removeFamilyShoppingItem(req.params.itemId);
      broadcastEvent('state:updated');
      res.json({ ok: true });
    } catch (err) {
      handleErr(res, err, 'family:shopping:delete');
    }
  });

  router.post('/family/appliances', (req, res) => {
    try {
      const entry = addApplianceMaintLog(req.body || {});
      broadcastEvent('state:updated');
      res.json({ entry });
    } catch (err) {
      handleErr(res, err, 'family:appliances:add');
    }
  });

  router.patch('/family/appliances/:id/serviced', (req, res) => {
    try {
      const entry = markApplianceServicedToday(req.params.id);
      if (!entry) return res.status(404).json({ error: 'Háztartási gép nem található.' });
      broadcastEvent('state:updated');
      res.json({ entry });
    } catch (err) {
      handleErr(res, err, 'family:appliances:serviced');
    }
  });

  router.post('/family/pets', (req, res) => {
    try {
      const entry = addPetCareLog(req.body || {});
      broadcastEvent('state:updated');
      res.json({ entry });
    } catch (err) {
      handleErr(res, err, 'family:pets:add');
    }
  });

  router.post('/family/gifts', (req, res) => {
    try {
      const reminder = addGiftBirthdayReminder(req.body || {});
      broadcastEvent('state:updated');
      res.json({ reminder });
    } catch (err) {
      handleErr(res, err, 'family:gifts:add');
    }
  });

  router.post('/family/gifts/:id/ideas', (req, res) => {
    try {
      const reminder = toggleOrAddGiftIdea(req.params.id, req.body || {});
      if (!reminder) return res.status(404).json({ error: 'Ajándék emlékeztető nem található.' });
      broadcastEvent('state:updated');
      res.json({ reminder });
    } catch (err) {
      handleErr(res, err, 'family:gifts:ideas');
    }
  });

  router.post('/family/inventory-qr', (req, res) => {
    try {
      const result = addRoomQrInventoryItem(req.body || {});
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'family:inventory-qr');
    }
  });

  router.post('/family/warranties', (req, res) => {
    try {
      const item = addWarrantyItem(req.body || {});
      broadcastEvent('state:updated');
      res.json({ item });
    } catch (err) {
      handleErr(res, err, 'family:warranties:add');
    }
  });

  router.post('/family/checklists', (req, res) => {
    try {
      const record = createHouseholdChecklist(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'family:checklists:create');
    }
  });

  router.patch('/family/checklists/:id/toggle', (req, res) => {
    try {
      const itemId = typeof (req.body || {}).itemId === 'string' ? req.body.itemId : '';
      if (!itemId) return res.status(400).json({ error: 'itemId kötelező.' });
      const record = toggleHouseholdChecklistItem(req.params.id, itemId);
      if (!record) return res.status(404).json({ error: 'Checklist tétel nem található.' });
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'family:checklists:toggle');
    }
  });

  router.post('/family/roles', (req, res) => {
    try {
      const profile = createOrUpdateFamilyRoleProfile(req.body || {});
      broadcastEvent('state:updated');
      res.json({ profile });
    } catch (err) {
      handleErr(res, err, 'family:roles:upsert');
    }
  });

  router.patch('/family/active-role', (req, res) => {
    try {
      const role = (req.body || {}).role as FamilyMemberRole;
      if (!['owner', 'adult', 'kid', 'guest'].includes(role)) {
        return res.status(400).json({ error: 'Érvénytelen családi szerepkör.' });
      }
      updateState((st) => {
        st.settings.familyActiveRole = role;
      });
      broadcastEvent('state:updated');
      res.json(getFilteredFamilyOverviewForRole(role));
    } catch (err) {
      handleErr(res, err, 'family:active-role');
    }
  });

  // ==================== R) VÁLLALKOZÁS / NOVARENT (F171–F180) ====================
  router.get('/business/overview', (req, res) => {
    try {
      const s = getState();
      const search = typeof req.query.q === 'string' ? req.query.q : '';
      res.json({
        featureEnabled: isFeatureFlagEnabled('business.novaRentSuite'),
        robotsRespectEnabled: s.settings.robotsRespectEnabled !== false,
        clients: listBusinessCrmClients(search),
        docs: s.businessInvoicesQuotes || [],
        contracts: listContractsWithDeadlines(),
        rentalAssets: s.rentalAssets || [],
        inventory: s.inventoryStockItems || [],
        supportDrafts: s.supportReplyDrafts || [],
        weeklyReport: generateWeeklySalesReport(),
        priceMonitors: s.publicPriceMonitors || [],
        marketingDrafts: s.marketingPostDrafts || [],
        kanbanCards: listBusinessKanbanCards(),
      });
    } catch (err) {
      handleErr(res, err, 'business:overview');
    }
  });

  router.post('/business/clients', (req, res) => {
    try {
      const client = upsertBusinessCrmClient(req.body || {});
      broadcastEvent('state:updated');
      res.json({ client });
    } catch (err) {
      handleErr(res, err, 'business:clients:upsert');
    }
  });

  router.post('/business/docs', (req, res) => {
    try {
      const doc = createQuoteOrInvoice(req.body || {});
      broadcastEvent('state:updated');
      res.json({ doc });
    } catch (err) {
      handleErr(res, err, 'business:docs:create');
    }
  });

  router.patch('/business/docs/:id/status', (req, res) => {
    try {
      const status = (req.body || {}).status;
      if (!['draft', 'sent', 'paid', 'canceled'].includes(status)) {
        return res.status(400).json({ error: 'Érvénytelen bizonylat státusz.' });
      }
      const doc = updateQuoteInvoiceStatus(req.params.id, status);
      if (!doc) return res.status(404).json({ error: 'Bizonylat nem található.' });
      broadcastEvent('state:updated');
      res.json({ doc });
    } catch (err) {
      handleErr(res, err, 'business:docs:status');
    }
  });

  router.get('/business/docs/:id/pdf', (req, res) => {
    try {
      const doc = (getState().businessInvoicesQuotes || []).find((d) => d.id === req.params.id);
      if (!doc) return res.status(404).json({ error: 'Bizonylat nem található.' });
      const pdfBuffer = buildMinimalInvoicePdfBuffer(doc);
      const safeName = doc.docNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);
      res.send(pdfBuffer);
    } catch (err) {
      handleErr(res, err, 'business:docs:pdf');
    }
  });

  router.get('/business/docs/:id/html', (req, res) => {
    try {
      const doc = (getState().businessInvoicesQuotes || []).find((d) => d.id === req.params.id);
      if (!doc) return res.status(404).json({ error: 'Bizonylat nem található.' });
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(renderQuoteInvoiceHtml(doc));
    } catch (err) {
      handleErr(res, err, 'business:docs:html');
    }
  });

  router.post('/business/contracts', (req, res) => {
    try {
      const contract = addBusinessContract(req.body || {});
      broadcastEvent('state:updated');
      res.json({ contract, all: listContractsWithDeadlines() });
    } catch (err) {
      handleErr(res, err, 'business:contracts:add');
    }
  });

  router.post('/business/rentals', (req, res) => {
    try {
      const asset = addRentalAsset(req.body || {});
      broadcastEvent('state:updated');
      res.json({ asset });
    } catch (err) {
      handleErr(res, err, 'business:rentals:add');
    }
  });

  router.post('/business/rentals/:id/checkout', (req, res) => {
    try {
      const asset = checkoutRentalAsset({ ...(req.body || {}), assetId: req.params.id });
      broadcastEvent('state:updated');
      res.json({ asset });
    } catch (err) {
      handleErr(res, err, 'business:rentals:checkout');
    }
  });

  router.post('/business/rentals/:id/return', (req, res) => {
    try {
      const asset = returnRentalAsset({ ...(req.body || {}), assetId: req.params.id });
      broadcastEvent('state:updated');
      res.json({ asset });
    } catch (err) {
      handleErr(res, err, 'business:rentals:return');
    }
  });

  router.post('/business/inventory', (req, res) => {
    try {
      const item = upsertInventoryStockItem(req.body || {});
      broadcastEvent('state:updated');
      res.json({ item });
    } catch (err) {
      handleErr(res, err, 'business:inventory:upsert');
    }
  });

  router.patch('/business/inventory/:id/adjust', (req, res) => {
    try {
      const delta = Number((req.body || {}).delta ?? 0);
      const item = adjustInventoryStockQuantity(req.params.id, delta);
      if (!item) return res.status(404).json({ error: 'Készlet tétel nem található.' });
      broadcastEvent('state:updated');
      res.json({ item });
    } catch (err) {
      handleErr(res, err, 'business:inventory:adjust');
    }
  });

  router.post('/business/support-draft', async (req, res) => {
    try {
      const record = await generateSupportReplyDraft(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'business:support-draft');
    }
  });

  router.get('/business/weekly-report', (_req, res) => {
    try {
      res.json(generateWeeklySalesReport());
    } catch (err) {
      handleErr(res, err, 'business:weekly-report');
    }
  });

  router.post('/business/price-monitor', async (req, res) => {
    try {
      const record = await addOrCheckPublicPriceMonitor(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'business:price-monitor');
    }
  });

  router.post('/business/marketing-draft', async (req, res) => {
    try {
      const record = await generateMarketingPostDraft(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'business:marketing-draft');
    }
  });

  router.post('/business/kanban', (req, res) => {
    try {
      const card = createBusinessKanbanCard(req.body || {});
      broadcastEvent('state:updated');
      res.json({ card });
    } catch (err) {
      handleErr(res, err, 'business:kanban:create');
    }
  });

  router.patch('/business/kanban/:id/move', (req, res) => {
    try {
      const status = (req.body || {}).status as KanbanCard['status'];
      if (!['backlog', 'todo', 'in_progress', 'done'].includes(status)) {
        return res.status(400).json({ error: 'Érvénytelen Kanban státusz.' });
      }
      const card = moveBusinessKanbanCard(req.params.id, status);
      if (!card) return res.status(404).json({ error: 'Üzleti Kanban kártya nem található.' });
      broadcastEvent('state:updated');
      res.json({ card });
    } catch (err) {
      handleErr(res, err, 'business:kanban:move');
    }
  });

  return router;
}
