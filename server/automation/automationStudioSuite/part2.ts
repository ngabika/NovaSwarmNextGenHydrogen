import crypto from 'node:crypto';
import type {
  AutomationRuleBundle,
  AutomationTemplateItem,
  CompoundConditionLeaf,
  CompoundConditionNode,
  RuleConflictReport,
  RuleExecutionTrace,
  RuleHealthDiagnostic,
  RuleSimulationReport,
  SignedWebhookEndpoint,
  SolarHolidaySchedulePreview,
  VisualAutomationRule,
} from '../../../shared/types';
import {
  appendAuditLog,
  getNamedSecret,
  getState,
  setNamedSecret,
  updateState,
} from '../../state/store';
import {
  AUTOMATION_TEMPLATES,
  addUtcDays,
  getHungarianPublicHoliday,
  makeMetricRuleTree,
  toIsoDate,
} from './part1';

export function computeSolarTimes(
  date: Date,
  lat = 47.4979,
  lon = 19.0402
): {
  sunrise: Date;
  sunset: Date;
  sunriseLocalHHMM: string;
  sunsetLocalHHMM: string;
} {
  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;
  const startOfYear = new Date(Date.UTC(date.getUTCFullYear(), 0, 0));
  const dayOfYear = Math.floor(
    (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) -
      startOfYear.getTime()) /
      86400000
  );

  const calcSunUtcMinutes = (isSunrise: boolean): number => {
    const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (isSunrise ? 6 : 18) / 24);
    const eqtime =
      229.18 *
      (0.000075 +
        0.001868 * Math.cos(gamma) -
        0.032077 * Math.sin(gamma) -
        0.014615 * Math.cos(2 * gamma) -
        0.040849 * Math.sin(2 * gamma));
    const decl =
      0.006918 -
      0.399912 * Math.cos(gamma) +
      0.070257 * Math.sin(gamma) -
      0.006758 * Math.cos(2 * gamma) +
      0.000907 * Math.sin(2 * gamma) -
      0.002697 * Math.cos(3 * gamma) +
      0.00148 * Math.sin(3 * gamma);

    const zenith = 90.833 * rad;
    const latRad = lat * rad;
    const cosHa =
      Math.cos(zenith) / (Math.cos(latRad) * Math.cos(decl)) - Math.tan(latRad) * Math.tan(decl);
    const clampedCos = Math.max(-0.999, Math.min(0.999, cosHa));
    const ha = Math.acos(clampedCos) * deg;
    const deltaLon = isSunrise ? -(lon + ha) : -(lon - ha);
    return 720 + 4 * deltaLon - eqtime;
  };

  const baseDayMs = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0);
  const sunrise = new Date(baseDayMs + calcSunUtcMinutes(true) * 60_000);
  const sunset = new Date(baseDayMs + calcSunUtcMinutes(false) * 60_000);

  const fmtHHMM = (d: Date) =>
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  return {
    sunrise,
    sunset,
    sunriseLocalHHMM: fmtHHMM(sunrise),
    sunsetLocalHHMM: fmtHHMM(sunset),
  };
}

export function getSolarAndHolidayPreview(params?: {
  lat?: number;
  lon?: number;
  date?: Date;
}): SolarHolidaySchedulePreview {
  const s = getState();
  const lat =
    typeof params?.lat === 'number' ? params.lat : (s.settings.defaultSolarLat ?? 47.4979);
  const lon =
    typeof params?.lon === 'number' ? params.lon : (s.settings.defaultSolarLon ?? 19.0402);
  const now = params?.date || new Date();
  const solar = computeSolarTimes(now, lat, lon);
  const holiday = getHungarianPublicHoliday(now);

  const upcomingHolidays: Array<{ date: string; name: string }> = [];
  for (let i = 0; i < 366 && upcomingHolidays.length < 5; i++) {
    const d = addUtcDays(
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())),
      i
    );
    const h = getHungarianPublicHoliday(d);
    if (h.isHoliday && h.name) {
      upcomingHolidays.push({ date: toIsoDate(d), name: h.name });
    }
  }

  return {
    dateIso: toIsoDate(now),
    lat,
    lon,
    sunriseIso: solar.sunrise.toISOString(),
    sunsetIso: solar.sunset.toISOString(),
    sunriseLocalHHMM: solar.sunriseLocalHHMM,
    sunsetLocalHHMM: solar.sunsetLocalHHMM,
    isDaylightNow: now >= solar.sunrise && now <= solar.sunset,
    isHungarianHoliday: holiday.isHoliday,
    holidayName: holiday.name,
    upcomingHolidays,
  };
}

/** F057: Compound AND/OR/NOT & Time-Window Condition Tree Evaluator */
export interface EvaluationTelemetryContext {
  cpu: number;
  ram: number;
  temp: number;
  disk: number;
  daily_spend_usd: number;
  now: Date;
  lat: number;
  lon: number;
}

function parseHHMMToMinutes(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '00:00').split(':');
  const h = Math.max(0, Math.min(23, Number(hStr) || 0));
  const m = Math.max(0, Math.min(59, Number(mStr) || 0));
  return h * 60 + m;
}

function evalLeaf(
  leaf: CompoundConditionLeaf,
  ctx: EvaluationTelemetryContext
): { matched: boolean; label: string; detail: string } {
  if (leaf.kind === 'metric') {
    const actual = Number(ctx[leaf.field] ?? 0);
    let matched = false;
    if (leaf.op === '>') matched = actual > leaf.value;
    else if (leaf.op === '>=') matched = actual >= leaf.value;
    else if (leaf.op === '<') matched = actual < leaf.value;
    else if (leaf.op === '<=') matched = actual <= leaf.value;
    else if (leaf.op === '==') matched = Math.abs(actual - leaf.value) < 0.0001;
    return {
      matched,
      label: `${leaf.field} ${leaf.op} ${leaf.value}`,
      detail: `mért=${actual}`,
    };
  }

  if (leaf.kind === 'time_window') {
    const mins = ctx.now.getHours() * 60 + ctx.now.getMinutes();
    const start = parseHHMMToMinutes(leaf.startHHMM);
    const end = parseHHMMToMinutes(leaf.endHHMM);
    const dayOk =
      !leaf.daysOfWeek ||
      leaf.daysOfWeek.length === 0 ||
      leaf.daysOfWeek.includes(ctx.now.getDay());
    const inWindow = start <= end ? mins >= start && mins <= end : mins >= start || mins <= end;
    return {
      matched: dayOk && inWindow,
      label: `Időablak ${leaf.startHHMM}-${leaf.endHHMM}`,
      detail: `aktuális=${String(ctx.now.getHours()).padStart(2, '0')}:${String(ctx.now.getMinutes()).padStart(2, '0')}, napOk=${dayOk}`,
    };
  }

  if (leaf.kind === 'solar') {
    const solar = computeSolarTimes(ctx.now, ctx.lat, ctx.lon);
    const offsetMs = Math.max(5, Number(leaf.offsetMinutes ?? 20)) * 60_000;
    let matched = false;
    if (leaf.window === 'daylight') matched = ctx.now >= solar.sunrise && ctx.now <= solar.sunset;
    else if (leaf.window === 'night') matched = ctx.now < solar.sunrise || ctx.now > solar.sunset;
    else if (leaf.window === 'around_sunrise')
      matched = Math.abs(ctx.now.getTime() - solar.sunrise.getTime()) <= offsetMs;
    else if (leaf.window === 'around_sunset')
      matched = Math.abs(ctx.now.getTime() - solar.sunset.getTime()) <= offsetMs;

    return {
      matched,
      label: `Napállás (${leaf.window})`,
      detail: `napkelte=${solar.sunriseLocalHHMM}, napnyugta=${solar.sunsetLocalHHMM}`,
    };
  }

  const holiday = getHungarianPublicHoliday(ctx.now);
  const matched = leaf.mustBeHoliday ? holiday.isHoliday : !holiday.isHoliday;
  return {
    matched,
    label: `HU ünnepnap (${leaf.mustBeHoliday ? 'igen' : 'nem'})`,
    detail: holiday.isHoliday ? `ünnep=${holiday.name}` : 'munkanap/hétvége',
  };
}

export function evaluateCompoundConditionTree(
  node: CompoundConditionNode,
  ctx: EvaluationTelemetryContext,
  steps: RuleExecutionTrace['steps'] = [],
  depth = 0
): boolean {
  if (depth > 8) return false;
  if (node.type === 'leaf' && node.leaf) {
    const res = evalLeaf(node.leaf, ctx);
    steps.push({ nodeId: node.id, label: res.label, result: res.matched, detail: res.detail });
    return res.matched;
  }

  const children = node.children || [];
  if (children.length === 0) return true;
  const op = node.operator || 'AND';

  if (op === 'NOT') {
    const first = evaluateCompoundConditionTree(children[0], ctx, steps, depth + 1);
    const negated = !first;
    steps.push({
      nodeId: node.id,
      label: 'NOT csoport',
      result: negated,
      detail: `invertált=${negated}`,
    });
    return negated;
  }

  if (op === 'OR') {
    let any = false;
    for (const c of children) {
      if (evaluateCompoundConditionTree(c, ctx, steps, depth + 1)) any = true;
    }
    steps.push({
      nodeId: node.id,
      label: 'OR csoport',
      result: any,
      detail: `${children.length} ág`,
    });
    return any;
  }

  let all = true;
  for (const c of children) {
    if (!evaluateCompoundConditionTree(c, ctx, steps, depth + 1)) all = false;
  }
  steps.push({
    nodeId: node.id,
    label: 'AND csoport',
    result: all,
    detail: `${children.length} ág`,
  });
  return all;
}

/** F051 + F052: Visual Rules CRUD + Template Install */
export function createVisualAutomationRule(
  input: Partial<VisualAutomationRule>
): VisualAutomationRule {
  const name = (input.name || '').trim();
  if (!name) throw new Error('A szabály neve kötelező.');

  const rule: VisualAutomationRule = {
    id: `vrule-${crypto.randomUUID().slice(0, 8)}`,
    name,
    description: (input.description || '').trim() || 'Egyedi vizuális szabály',
    category: (input.category || 'Egyedi').trim(),
    enabled: input.enabled ?? true,
    triggerKind: input.triggerKind || 'ram_above',
    thresholdValue: Number(input.thresholdValue ?? 80),
    conditionTree:
      input.conditionTree || makeMetricRuleTree('ram', '>=', Number(input.thresholdValue ?? 80)),
    actionKind: input.actionKind || 'telegram_notify',
    actionTarget: (input.actionTarget || 'Automatikus értesítés').trim(),
    cooldownMinutes: Math.max(1, Number(input.cooldownMinutes ?? 15)),
    solarLat: input.solarLat,
    solarLon: input.solarLon,
    solarOffsetMinutes: input.solarOffsetMinutes,
    triggerCount: 0,
    lastTriggeredAt: null,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.visualAutomationRules = [rule, ...(s.visualAutomationRules || [])].slice(0, 100);
  });
  return rule;
}

export function updateVisualAutomationRule(
  ruleId: string,
  patch: Partial<VisualAutomationRule>
): VisualAutomationRule {
  let updated!: VisualAutomationRule;
  updateState((s) => {
    const target = (s.visualAutomationRules || []).find((r) => r.id === ruleId);
    if (!target) throw new Error('Vizuális szabály nem található.');
    if (typeof patch.enabled === 'boolean') target.enabled = patch.enabled;
    if (typeof patch.name === 'string' && patch.name.trim()) target.name = patch.name.trim();
    if (typeof patch.description === 'string') target.description = patch.description.trim();
    if (typeof patch.cooldownMinutes === 'number')
      target.cooldownMinutes = Math.max(1, patch.cooldownMinutes);
    if (patch.conditionTree) target.conditionTree = patch.conditionTree;
    if (patch.actionKind) target.actionKind = patch.actionKind;
    if (typeof patch.actionTarget === 'string') target.actionTarget = patch.actionTarget;
    updated = target;
  });
  return updated;
}

export function deleteVisualAutomationRule(ruleId: string): void {
  updateState((s) => {
    s.visualAutomationRules = (s.visualAutomationRules || []).filter((r) => r.id !== ruleId);
  });
}

export function installAutomationTemplate(templateId: string): VisualAutomationRule {
  const tpl = AUTOMATION_TEMPLATES.find((t) => t.id === templateId || t.code === templateId);
  if (!tpl) throw new Error('Szabály-sablon nem található.');
  return createVisualAutomationRule({
    name: `${tpl.code}: ${tpl.name}`,
    description: tpl.description,
    category: tpl.category,
    enabled: true,
    triggerKind: tpl.triggerKind,
    thresholdValue: tpl.thresholdValue,
    conditionTree: tpl.conditionTree,
    actionKind: tpl.actionKind,
    actionTarget: tpl.actionTarget,
    cooldownMinutes: tpl.cooldownMinutes,
  });
}

/** F053: Rule Conflict Detector */
export function detectRuleConflicts(): RuleConflictReport {
  const s = getState();
  const visual = (s.visualAutomationRules || []).filter((r) => r.enabled);
  const autonomy = (s.autonomyRules || []).filter((r) => r.enabled);
  const all = [
    ...visual.map((r) => ({
      id: r.id,
      name: r.name,
      triggerKind: r.triggerKind,
      thresholdValue: r.thresholdValue,
      actionKind: r.actionKind,
      actionTarget: r.actionTarget,
      cooldownMinutes: r.cooldownMinutes,
    })),
    ...autonomy.map((r) => ({
      id: r.id,
      name: r.name,
      triggerKind: r.triggerKind,
      thresholdValue: r.thresholdValue,
      actionKind: r.actionKind,
      actionTarget: r.actionTarget,
      cooldownMinutes: r.cooldownMinutes,
    })),
  ];

  const conflicts: RuleConflictReport['conflicts'] = [];

  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];

      // 1) Conflicting GPIO / same target inverse payload (e.g., fan:1 vs fan:0)
      if (a.actionKind === 'gpio_set' && b.actionKind === 'gpio_set') {
        const [pinA, valA] = a.actionTarget.split(':');
        const [pinB, valB] = b.actionTarget.split(':');
        if (
          pinA &&
          pinA === pinB &&
          valA !== valB &&
          Math.abs(a.thresholdValue - b.thresholdValue) <= 5
        ) {
          conflicts.push({
            id: `conf-${crypto.randomUUID().slice(0, 6)}`,
            severity: 'critical',
            ruleAId: a.id,
            ruleAName: a.name,
            ruleBId: b.id,
            ruleBName: b.name,
            reason: `Ütköző GPIO vezérlés ugyanazon a lábon (${pinA}): a küszöbértékek (${a.thresholdValue} vs ${b.thresholdValue}) túl közel vannak, hiszterézis nélkül oszcillálhat.`,
            recommendation: 'Növeld a két küszöbérték közötti hiszterézist legalább 10 egységre.',
          });
        }
      }

      // 2) Duplicate trigger + same action
      if (
        a.triggerKind === b.triggerKind &&
        a.actionKind === b.actionKind &&
        Math.abs(a.thresholdValue - b.thresholdValue) <= 2
      ) {
        conflicts.push({
          id: `conf-${crypto.randomUUID().slice(0, 6)}`,
          severity: 'warning',
          ruleAId: a.id,
          ruleAName: a.name,
          ruleBId: b.id,
          ruleBName: b.name,
          reason: `Duplikált szabály: mindkettő '${a.triggerKind}' (~${a.thresholdValue}) indítással '${a.actionKind}' műveletet végez.`,
          recommendation: 'Kapcsold ki az egyik szabályt vagy vontasd össze őket.',
        });
      }
    }
  }

  return {
    hasConflicts: conflicts.length > 0,
    totalRulesChecked: all.length,
    conflicts,
  };
}

/** F054: Execution History & Step-by-Step Debugger */
export function executeVisualRuleWithTrace(
  ruleId: string,
  opts?: {
    dryRun?: boolean;
    telemetryOverride?: Partial<EvaluationTelemetryContext>;
  }
): RuleExecutionTrace {
  const s = getState();
  const rule = (s.visualAutomationRules || []).find((r) => r.id === ruleId);
  if (!rule) throw new Error('Vizuális szabály nem található.');

  const latestPi = (s.piHealthSnapshots || []).slice(-1)[0];
  const ctx: EvaluationTelemetryContext = {
    cpu: opts?.telemetryOverride?.cpu ?? latestPi?.cpuLoadPct ?? 35,
    ram: opts?.telemetryOverride?.ram ?? latestPi?.ramPct ?? 55,
    temp: opts?.telemetryOverride?.temp ?? latestPi?.tempC ?? 48,
    disk: opts?.telemetryOverride?.disk ?? latestPi?.diskPct ?? 42,
    daily_spend_usd: opts?.telemetryOverride?.daily_spend_usd ?? s.settings.dailySpendUsd ?? 0,
    now: opts?.telemetryOverride?.now ?? new Date(),
    lat: rule.solarLat ?? s.settings.defaultSolarLat ?? 47.4979,
    lon: rule.solarLon ?? s.settings.defaultSolarLon ?? 19.0402,
  };

  const steps: RuleExecutionTrace['steps'] = [];
  const matched = evaluateCompoundConditionTree(rule.conditionTree, ctx, steps, 0);
  const dryRun = opts?.dryRun !== false;
  let actionExecuted = false;
  let actionResult = matched
    ? 'Feltételek teljesültek (száraz teszt).'
    : 'Feltételek nem teljesültek.';

  if (matched && !dryRun) {
    actionExecuted = true;
    actionResult = `Művelet végrehajtva: ${rule.actionKind} -> ${rule.actionTarget}`;
    updateState((st) => {
      const ref = (st.visualAutomationRules || []).find((r) => r.id === rule.id);
      if (ref) {
        ref.triggerCount += 1;
        ref.lastTriggeredAt = ctx.now.toISOString();
      }
    });
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'automation',
      sourceAgentName: 'Automatizmus Stúdió',
      message: `${rule.name}: ${actionResult}`,
      verifiedExecution: true,
    });
  }

  const trace: RuleExecutionTrace = {
    id: `rtr-${crypto.randomUUID().slice(0, 8)}`,
    ruleId: rule.id,
    ruleName: rule.name,
    dryRun,
    matched,
    actionExecuted,
    actionResult,
    steps,
    executedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.ruleExecutionTraces = [trace, ...(st.ruleExecutionTraces || [])].slice(0, 80);
  });

  return trace;
}

/** F056: Signed HMAC-SHA256 Webhook Trigger with Replay Protection */
export function generateHmacSignatureHeader(secret: string, rawBody: string): string {
  return `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
}

export function createSignedWebhook(input: {
  slug: string;
  name: string;
  secret?: string;
  replayWindowSec?: number;
  targetRuleId?: string;
  targetAgentId?: string;
  promptTemplate?: string;
}): SignedWebhookEndpoint {
  const cleanSlug = (input.slug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-');
  if (!cleanSlug) throw new Error('Érvénytelen webhook slug.');

  const rawSecret = input.secret?.trim() || crypto.randomBytes(24).toString('hex');
  const id = `swh-${crypto.randomUUID().slice(0, 8)}`;
  setNamedSecret(`signed_webhook:${id}`, rawSecret);

  const endpoint: SignedWebhookEndpoint = {
    id,
    slug: cleanSlug,
    name: (input.name || cleanSlug).trim(),
    enabled: true,
    hasSecret: true,
    replayWindowSec: Math.max(30, Math.min(3600, Math.round(Number(input.replayWindowSec || 300)))),
    targetRuleId: input.targetRuleId || undefined,
    targetAgentId: input.targetAgentId || undefined,
    promptTemplate: (input.promptTemplate || 'Aláírt webhook ({{slug}}): {{payload}}').trim(),
    hitCount: 0,
    lastTriggeredAt: null,
    lastSignatureStatus: null,
    recentNonces: [],
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.signedWebhooks = [endpoint, ...(s.signedWebhooks || [])].slice(0, 50);
  });
  return endpoint;
}

export function verifyAndTriggerSignedWebhook(params: {
  slug: string;
  rawBody: string;
  signatureHeader?: string;
  timestampHeader?: string;
  nonceHeader?: string;
  nowMs?: number;
}): {
  ok: boolean;
  statusCode: number;
  error?: string;
  trace?: RuleExecutionTrace | null;
  renderedPrompt?: string;
} {
  const s = getState();
  const endpoint = (s.signedWebhooks || []).find((h) => h.slug === params.slug && h.enabled);
  if (!endpoint) {
    return {
      ok: false,
      statusCode: 404,
      error: 'Aláírt webhook végpont nem található vagy inaktív.',
    };
  }

  const secret = getNamedSecret(`signed_webhook:${endpoint.id}`);
  if (!secret) {
    return { ok: false, statusCode: 500, error: 'Webhook titkos aláíró kulcs hiányzik.' };
  }

  const sig = (params.signatureHeader || '').trim().toLowerCase();
  if (!/^sha256=[0-9a-f]{64}$/.test(sig)) {
    updateState((st) => {
      const ref = (st.signedWebhooks || []).find((h) => h.id === endpoint.id);
      if (ref) ref.lastSignatureStatus = 'rejected';
    });
    return {
      ok: false,
      statusCode: 403,
      error: 'Hiányzó vagy hibás formátumú HMAC-SHA256 aláírás.',
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  if (params.timestampHeader) {
    const tsNum = Number(params.timestampHeader);
    const tsMs = Number.isFinite(tsNum)
      ? tsNum < 1e12
        ? tsNum * 1000
        : tsNum
      : Date.parse(params.timestampHeader);
    if (!Number.isFinite(tsMs) || Math.abs(nowMs - tsMs) > endpoint.replayWindowSec * 1000) {
      updateState((st) => {
        const ref = (st.signedWebhooks || []).find((h) => h.id === endpoint.id);
        if (ref) ref.lastSignatureStatus = 'rejected';
      });
      return {
        ok: false,
        statusCode: 403,
        error: 'Lejárt vagy érvénytelen időbélyeg (replay védelem).',
      };
    }
  }

  if (params.nonceHeader && (endpoint.recentNonces || []).includes(params.nonceHeader.trim())) {
    return {
      ok: false,
      statusCode: 409,
      error: 'Ismétlődő nonce azonosító (replay támadás blokkolva).',
    };
  }

  const expectedSig = generateHmacSignatureHeader(secret, params.rawBody);
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    updateState((st) => {
      const ref = (st.signedWebhooks || []).find((h) => h.id === endpoint.id);
      if (ref) ref.lastSignatureStatus = 'rejected';
    });
    return { ok: false, statusCode: 403, error: 'HMAC-SHA256 aláírás ellenőrzés sikertelen.' };
  }

  updateState((st) => {
    const ref = (st.signedWebhooks || []).find((h) => h.id === endpoint.id);
    if (ref) {
      ref.hitCount += 1;
      ref.lastTriggeredAt = new Date(nowMs).toISOString();
      ref.lastSignatureStatus = 'ok';
      if (params.nonceHeader) {
        ref.recentNonces = [params.nonceHeader.trim(), ...(ref.recentNonces || [])].slice(0, 50);
      }
    }
  });

  let trace: RuleExecutionTrace | null = null;
  if (endpoint.targetRuleId) {
    try {
      trace = executeVisualRuleWithTrace(endpoint.targetRuleId, { dryRun: false });
    } catch {
      trace = null;
    }
  }

  const renderedPrompt = endpoint.promptTemplate
    .replace(/\{\{slug\}\}/g, endpoint.slug)
    .replace(/\{\{payload\}\}/g, params.rawBody.slice(0, 1500));

  appendAuditLog({
    type: 'action',
    sourceAgentId: 'webhook',
    sourceAgentName: 'Aláírt Webhook',
    message: `Érvényes HMAC-SHA256 aláírással elindítva (${endpoint.name}).`,
    verifiedExecution: true,
  });

  return { ok: true, statusCode: 200, trace, renderedPrompt };
}

/** F058: Automation Rule Bundle Export / Import (Secret-Stripped) */
export function exportAutomationBundle(): AutomationRuleBundle {
  const s = getState();
  const sanitizeStr = (v?: string) =>
    v ? v.replace(/(AIza[0-9A-Za-z_-]{16,}|sk-[0-9A-Za-z_-]{16,})/g, '[MASKED_SECRET]') : '';

  return {
    bundleVersion: 1,
    exportedAt: new Date().toISOString(),
    instanceName: s.settings.instanceName,
    secretsStripped: true,
    visualRules: (s.visualAutomationRules || []).map((r) => ({
      ...r,
      actionTarget: sanitizeStr(r.actionTarget),
    })),
    autonomyRules: (s.autonomyRules || []).map((r) => ({
      ...r,
      actionTarget: sanitizeStr(r.actionTarget),
    })),
  };
}

export function importAutomationBundle(bundle: AutomationRuleBundle): {
  importedVisual: number;
  importedAutonomy: number;
  skippedDuplicates: number;
} {
  if (!bundle || bundle.bundleVersion !== 1 || !Array.isArray(bundle.visualRules)) {
    throw new Error('Érvénytelen szabálycsomag formátum (bundleVersion=1 szükséges).');
  }

  let importedVisual = 0;
  let importedAutonomy = 0;
  let skippedDuplicates = 0;

  updateState((s) => {
    const existingVisualNames = new Set(
      (s.visualAutomationRules || []).map((r) => r.name.toLowerCase())
    );
    for (const vr of bundle.visualRules) {
      if (!vr?.name) continue;
      if (existingVisualNames.has(vr.name.toLowerCase())) {
        skippedDuplicates += 1;
        continue;
      }
      s.visualAutomationRules = [
        {
          ...vr,
          id: `vrule-${crypto.randomUUID().slice(0, 8)}`,
          triggerCount: 0,
          lastTriggeredAt: null,
          createdAt: new Date().toISOString(),
        },
        ...(s.visualAutomationRules || []),
      ].slice(0, 100);
      existingVisualNames.add(vr.name.toLowerCase());
      importedVisual += 1;
    }

    const existingAutoNames = new Set((s.autonomyRules || []).map((r) => r.name.toLowerCase()));
    for (const ar of bundle.autonomyRules || []) {
      if (!ar?.name) continue;
      if (existingAutoNames.has(ar.name.toLowerCase())) {
        skippedDuplicates += 1;
        continue;
      }
      s.autonomyRules = [
        {
          ...ar,
          id: `arule-${crypto.randomUUID().slice(0, 8)}`,
          triggerCount: 0,
          lastTriggeredAt: undefined,
          createdAt: new Date().toISOString(),
        },
        ...(s.autonomyRules || []),
      ];
      existingAutoNames.add(ar.name.toLowerCase());
      importedAutonomy += 1;
    }
  });

  return { importedVisual, importedAutonomy, skippedDuplicates };
}
