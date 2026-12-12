import crypto from 'node:crypto';
import type {
  CalendarInviteRecord,
  ChannelRoutingRule,
  KanbanCard,
  NotificationQueueItem,
  NotificationSeverity,
  NotificationTargetChannel,
  ScheduledDailyDigestConfig,
  TelegramQuickButton,
  TelegramTopicRoute,
  VoiceToTaskRecord,
} from '../../shared/types';
import {
  generateDailyBriefingText,
  parseIcsCalendarText,
  sendEmailViaSmtp,
} from '../integrations/ecosystem';
import { invokeWithFailover } from '../providers/router';
import { appendAuditLog, getState, getTelegramTokenSecret, updateState } from '../state/store';
import { sendTelegramMessage } from '../telegram/bot';
import { sendToChannelConnector } from './connectors';
import { dispatchWebPushNotification } from './webPush';

const SEVERITY_RANK: Record<NotificationSeverity, number> = {
  info: 1,
  warning: 2,
  critical: 3,
  emergency: 4,
};

/** F091: Telegram topic / thread routing */
export function upsertTelegramTopicRoute(input: {
  id?: string;
  topicName: string;
  category: TelegramTopicRoute['category'];
  messageThreadId: number;
  chatIdOverride?: string;
  enabled?: boolean;
}): TelegramTopicRoute {
  const route: TelegramTopicRoute = {
    id: input.id?.trim() || `topic-${crypto.randomUUID().slice(0, 8)}`,
    topicName: input.topicName.trim() || 'Téma',
    category: input.category,
    messageThreadId: Math.max(1, Math.round(input.messageThreadId || 1)),
    chatIdOverride: input.chatIdOverride?.trim() || undefined,
    enabled: input.enabled ?? true,
  };
  updateState((s) => {
    s.telegramTopicRoutes = [
      route,
      ...(s.telegramTopicRoutes || []).filter((x) => x.id !== route.id),
    ].slice(0, 30);
  });
  return route;
}

export async function sendTelegramToTopic(
  input: { category?: TelegramTopicRoute['category']; routeId?: string; text: string },
  fetchImpl: typeof fetch = fetch
): Promise<{ sent: boolean; messageThreadId?: number; reason?: string }> {
  const s = getState();
  const route = (s.telegramTopicRoutes || []).find(
    (r) => r.enabled && (input.routeId ? r.id === input.routeId : r.category === input.category)
  );
  const token = getTelegramTokenSecret();
  const chatId = route?.chatIdOverride || s.settings.telegramChatId?.trim();
  if (!token || !chatId || !s.settings.telegramEnabled) {
    return {
      sent: false,
      messageThreadId: route?.messageThreadId,
      reason: 'Telegram nincs konfigurálva (token vagy chat ID hiányzik)',
    };
  }
  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: input.text.slice(0, 3900),
        ...(route?.messageThreadId ? { message_thread_id: route.messageThreadId } : {}),
      }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok
      ? { sent: true, messageThreadId: route?.messageThreadId }
      : { sent: false, messageThreadId: route?.messageThreadId, reason: `HTTP ${res.status}` };
  } catch (err) {
    return {
      sent: false,
      messageThreadId: route?.messageThreadId,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

/** F092: Telegram editable inline quick buttons */
export function upsertTelegramQuickButton(input: {
  id?: string;
  label: string;
  callbackCommand: string;
  row?: number;
  enabled?: boolean;
}): TelegramQuickButton {
  const btn: TelegramQuickButton = {
    id: input.id?.trim() || `tgbtn-${crypto.randomUUID().slice(0, 8)}`,
    label: input.label.trim().slice(0, 40) || 'Művelet',
    callbackCommand: input.callbackCommand.trim().slice(0, 64) || '/statusz',
    row: Math.max(0, Math.min(4, Math.round(input.row ?? 0))),
    enabled: input.enabled ?? true,
  };
  updateState((s) => {
    s.telegramQuickButtons = [
      btn,
      ...(s.telegramQuickButtons || []).filter((x) => x.id !== btn.id),
    ].slice(0, 16);
  });
  return btn;
}

export function deleteTelegramQuickButton(id: string): boolean {
  let removed = false;
  updateState((s) => {
    const before = (s.telegramQuickButtons || []).length;
    s.telegramQuickButtons = (s.telegramQuickButtons || []).filter((b) => b.id !== id);
    removed = s.telegramQuickButtons.length < before;
  });
  return removed;
}

export function buildInlineKeyboardFromConfig(): Array<
  Array<{ text: string; callback_data: string }>
> {
  const btns = (getState().telegramQuickButtons || []).filter((b) => b.enabled);
  const rows = new Map<number, Array<{ text: string; callback_data: string }>>();
  for (const b of btns) {
    const r = rows.get(b.row) || [];
    r.push({ text: b.label, callback_data: b.callbackCommand });
    rows.set(b.row, r);
  }
  return Array.from(rows.entries())
    .sort(([a], [b]) => a - b)
    .map(([, items]) => items);
}

/** F093: Scheduled / manual Daily Email (SMTP) report */
export function updateDailyEmailDigestConfig(
  patch: Partial<ScheduledDailyDigestConfig>
): ScheduledDailyDigestConfig {
  let updated!: ScheduledDailyDigestConfig;
  updateState((s) => {
    const prev = s.dailyEmailDigestConfig || {
      enabled: false,
      recipientEmail: '',
      sendTimeHHMM: '07:30',
      includeSections: ['kanban', 'health', 'costs', 'alerts', 'smarthome'],
    };
    updated = {
      ...prev,
      ...patch,
      recipientEmail:
        typeof patch.recipientEmail === 'string'
          ? patch.recipientEmail.trim()
          : prev.recipientEmail,
      sendTimeHHMM:
        typeof patch.sendTimeHHMM === 'string' && /^\d{2}:\d{2}$/.test(patch.sendTimeHHMM)
          ? patch.sendTimeHHMM
          : prev.sendTimeHHMM,
    };
    s.dailyEmailDigestConfig = updated;
  });
  return updated;
}

export async function sendDailyEmailDigestNow(
  recipientOverride?: string
): Promise<{ ok: boolean; blockedReadOnly?: boolean; previewText: string; message: string }> {
  const s = getState();
  const cfg = s.dailyEmailDigestConfig || {
    enabled: false,
    recipientEmail: '',
    sendTimeHHMM: '07:30',
    includeSections: ['kanban', 'health', 'costs', 'alerts', 'smarthome'],
  };
  const recipient = (
    recipientOverride ||
    cfg.recipientEmail ||
    s.emailConfig.username ||
    ''
  ).trim();
  const brief = await generateDailyBriefingText();
  const costLine = `Mai költés: $${(s.settings.dailySpendUsd || 0).toFixed(4)} / $${(s.settings.dailyCostLimitUsd || 1).toFixed(2)}`;
  const previewText = `${brief}\n\n${costLine}`;

  if (!recipient) {
    return { ok: false, previewText, message: 'Címzett e-mail cím nincs megadva.' };
  }

  const smtpRes = await sendEmailViaSmtp({
    to: recipient,
    subject: `NovaSwarm Napi Jelentés — ${new Date().toISOString().slice(0, 10)}`,
    text: previewText,
  });

  updateState((draft) => {
    if (draft.dailyEmailDigestConfig) {
      draft.dailyEmailDigestConfig.lastSentAt = new Date().toISOString();
      draft.dailyEmailDigestConfig.lastStatus = smtpRes.sent ? 'Elküldve' : smtpRes.message;
    }
  });

  return {
    ok: smtpRes.sent,
    blockedReadOnly: smtpRes.blockedReadOnly,
    previewText,
    message: smtpRes.message,
  };
}

/** F095: Quiet hours evaluator (supports overnight wrap like 23:00 -> 07:00) */
export function isWithinQuietHours(
  nowDate = new Date(),
  override?: { enabled?: boolean; startHHMM?: string; endHHMM?: string }
): boolean {
  const s = getState();
  const enabled = override?.enabled ?? s.settings.quietHoursEnabled ?? false;
  if (!enabled) return false;

  const startStr = override?.startHHMM || s.settings.quietHoursStart || '23:00';
  const endStr = override?.endHHMM || s.settings.quietHoursEnd || '07:00';
  const parseMin = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map((x) => Number(x) || 0);
    return Math.max(0, Math.min(1439, h * 60 + m));
  };
  const startMin = parseMin(startStr);
  const endMin = parseMin(endStr);
  const currentMin = nowDate.getHours() * 60 + nowDate.getMinutes();

  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  return currentMin >= startMin || currentMin < endMin;
}

/** F095 + F096 + F100: Rule-based severity notification dispatcher with Quiet Hours breakthrough & Digest batching */
export function upsertChannelRoutingRule(input: {
  id?: string;
  name: string;
  minSeverity: NotificationSeverity;
  channels: NotificationTargetChannel[];
  enabled?: boolean;
  bypassQuietHoursOnEmergency?: boolean;
}): ChannelRoutingRule {
  const rule: ChannelRoutingRule = {
    id: input.id?.trim() || `crule-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim() || 'Értesítési szabály',
    minSeverity: input.minSeverity,
    channels: Array.from(new Set(input.channels)),
    enabled: input.enabled ?? true,
    bypassQuietHoursOnEmergency: input.bypassQuietHoursOnEmergency ?? true,
  };
  updateState((s) => {
    s.channelRoutingRules = [
      rule,
      ...(s.channelRoutingRules || []).filter((r) => r.id !== rule.id),
    ].slice(0, 40);
  });
  return rule;
}

export async function dispatchNotificationWithRules(input: {
  title: string;
  body: string;
  severity: NotificationSeverity;
  nowDate?: Date;
  forceChannels?: NotificationTargetChannel[];
}): Promise<{
  queuedItems: NotificationQueueItem[];
  quietHoursActive: boolean;
  emergencyBreakthrough: boolean;
  deliveredCount: number;
  heldForDigestCount: number;
}> {
  const s = getState();
  const quietHoursActive = isWithinQuietHours(input.nowDate || new Date());
  const matchingRules = (s.channelRoutingRules || []).filter(
    (r) => r.enabled && SEVERITY_RANK[input.severity] >= SEVERITY_RANK[r.minSeverity]
  );

  const channels = new Set<NotificationTargetChannel>(
    input.forceChannels && input.forceChannels.length > 0
      ? input.forceChannels
      : matchingRules.flatMap((r) => r.channels)
  );
  if (channels.size === 0) channels.add('digest');

  const emergencyBreakthrough =
    input.severity === 'emergency' &&
    (matchingRules.some((r) => r.bypassQuietHoursOnEmergency) || input.severity === 'emergency');

  const queuedItems: NotificationQueueItem[] = [];
  let deliveredCount = 0;
  let heldForDigestCount = 0;

  for (const ch of channels) {
    const holdForDigest = ch === 'digest' || (quietHoursActive && !emergencyBreakthrough);

    let dispatched = false;
    let dispatchDetail = '';

    if (holdForDigest) {
      heldForDigestCount += 1;
      dispatchDetail = quietHoursActive
        ? 'Csendes órák alatt várólistára téve (digest)'
        : 'Digest kötegbe gyűjtve';
    } else {
      if (ch === 'telegram') {
        const res = await sendTelegramMessage(
          `[${input.severity.toUpperCase()}] ${input.title}\n${input.body}`
        );
        dispatched = res.sent;
        dispatchDetail = res.sent ? 'Telegram elküldve' : res.reason || 'Telegram inaktív';
      } else if (ch === 'push') {
        const res = await dispatchWebPushNotification({
          title: input.title,
          body: input.body,
        }).catch(() => ({ delivered: 0 }));
        dispatched = res.delivered > 0;
        dispatchDetail = `Web Push (${res.delivered} eszköz)`;
      } else if (ch === 'email') {
        const to = s.dailyEmailDigestConfig?.recipientEmail || s.emailConfig.username || '';
        const res = to
          ? await sendEmailViaSmtp({ to, subject: input.title, text: input.body })
          : { sent: false, message: 'Hiányzó e-mail cím' };
        dispatched = res.sent;
        dispatchDetail = res.message;
      } else if (ch === 'matrix' || ch === 'discord' || ch === 'slack') {
        const conn = s.channelConnectors.find((c) => c.enabled && c.type === ch);
        if (conn) {
          const res = await sendToChannelConnector(
            conn.id,
            `[${input.severity.toUpperCase()}] ${input.title}: ${input.body}`
          );
          dispatched = res.sent;
          dispatchDetail = res.sent ? `${ch} elküldve` : res.reason || 'Küldés hiba';
        } else {
          dispatchDetail = `Nincs aktív ${ch} csatlakozó`;
        }
      }
      if (dispatched) deliveredCount += 1;
    }

    queuedItems.push({
      id: `notif-${crypto.randomUUID().slice(0, 8)}`,
      title: input.title,
      body: input.body,
      severity: input.severity,
      targetChannel: ch,
      heldByQuietHours: holdForDigest && quietHoursActive,
      dispatched,
      dispatchedAt: dispatched ? new Date().toISOString() : null,
      dispatchDetail,
      createdAt: new Date().toISOString(),
    });
  }

  updateState((draft) => {
    draft.notificationQueue = [...queuedItems, ...(draft.notificationQueue || [])].slice(0, 150);
  });

  return {
    queuedItems,
    quietHoursActive,
    emergencyBreakthrough,
    deliveredCount,
    heldForDigestCount,
  };
}

/** F096: Flush notification digest batch */
export async function flushNotificationDigestQueue(): Promise<{
  flushedCount: number;
  digestSummary: string;
  deliveredToTelegram: boolean;
}> {
  const s = getState();
  const pending = (s.notificationQueue || []).filter((n) => !n.dispatched);
  if (pending.length === 0) {
    return {
      flushedCount: 0,
      digestSummary: 'Nincs várakozó értesítés a digest sorban.',
      deliveredToTelegram: false,
    };
  }

  const lines = pending
    .slice(0, 20)
    .map(
      (item, i) =>
        `${i + 1}. [${item.severity.toUpperCase()}] ${item.title} — ${item.body.slice(0, 100)}`
    );
  const digestSummary = `Összevont Értesítési Digest (${pending.length} tétel):\n${lines.join('\n')}`;

  const tgRes = await sendTelegramMessage(digestSummary);
  const now = new Date().toISOString();
  updateState((draft) => {
    for (const n of draft.notificationQueue || []) {
      if (!n.dispatched) {
        n.dispatched = true;
        n.dispatchedAt = now;
        n.dispatchDetail = tgRes.sent ? 'Digest Telegramon kézbesítve' : 'Digest helyben lezárva';
      }
    }
  });

  return {
    flushedCount: pending.length,
    digestSummary,
    deliveredToTelegram: tgRes.sent,
  };
}

/** F098: Multilingual language detection & reply helper */
export function detectLanguageHeuristic(text: string): 'hu' | 'en' | 'de' | 'other' {
  const lower = text.toLowerCase();
  const huScore =
    (/[őűáéíóú]/.test(lower) ? 2 : 0) +
    (
      lower.match(
        /\b(szia|kérlek|állapot|segíts|köszönöm|miért|hogyan|mikor|rendszer|hiba|rendeld|új)\b/gi
      ) || []
    ).length *
      2;
  const deScore =
    (/[äöß]/.test(lower) ? 2 : 0) +
    (
      lower.match(
        /\b(hallo|bitte|danke|status|hilfe|warum|heute|system|fehler|prüfe|das|und|ist)\b/gi
      ) || []
    ).length *
      2;
  const enScore =
    (
      lower.match(
        /\b(hello|please|thanks|status|help|why|how|today|system|error|check|the|and|is)\b/gi
      ) || []
    ).length * 2;

  if (huScore > deScore && huScore >= enScore && huScore > 0) return 'hu';
  if (deScore > huScore && deScore >= enScore && deScore > 0) return 'de';
  if (enScore > 0) return 'en';
  if (/[őűáéíóú]/.test(lower)) return 'hu';
  if (/[äöß]/.test(lower)) return 'de';
  return 'other';
}

export async function generateMultilingualAutoReply(input: {
  incomingText: string;
  allowAiRouter?: boolean;
}): Promise<{
  detectedLanguage: 'hu' | 'en' | 'de' | 'other';
  replyText: string;
  usedAi: boolean;
}> {
  const lang = detectLanguageHeuristic(input.incomingText);
  if (input.allowAiRouter) {
    try {
      const targetLangName = lang === 'en' ? 'English' : lang === 'de' ? 'German' : 'Hungarian';
      const out = await invokeWithFailover({
        complexity: 'simple',
        prompt: `Reply briefly in ${targetLangName} to this user message: "${input.incomingText}"`,
      });
      if (out.text?.trim()) {
        return { detectedLanguage: lang, replyText: out.text.trim(), usedAi: true };
      }
    } catch {
      // fall through to deterministic reply
    }
  }

  const s = getState();
  const agentsActive = s.agents.filter((a) => a.active).length;
  const openTasks = s.kanban.filter((k) => !k.archived && k.status !== 'done').length;

  const fallbackByLang: Record<typeof lang, string> = {
    hu: `Szia! Rendszer rendben (${agentsActive} aktív ágens, ${openTasks} nyitott feladat). Üzenet feldolgozva.`,
    en: `Hi! System nominal (${agentsActive} active agents, ${openTasks} open tasks). Your message has been received.`,
    de: `Hallo! System betriebsbereit (${agentsActive} aktive Agenten, ${openTasks} offene Aufgaben). Nachricht verarbeitet.`,
    other: `System nominal (${agentsActive} agents, ${openTasks} open tasks).`,
  };
  return {
    detectedLanguage: lang,
    replyText: fallbackByLang[lang],
    usedAi: false,
  };
}

/** F097: Voice note -> text -> structured Kanban task */
export async function processVoiceTranscriptToTask(input: {
  source?: VoiceToTaskRecord['source'];
  transcript?: string;
  audioBase64?: string;
  mimeType?: string;
  createKanban?: boolean;
}): Promise<VoiceToTaskRecord> {
  let transcript = (input.transcript || '').trim();
  if (!transcript && input.audioBase64) {
    const stt = await invokeWithFailover({
      prompt: 'Írd le pontosan, amit a hangüzenetben hallasz.',
      audio: { mimeType: input.mimeType || 'audio/ogg', dataBase64: input.audioBase64 },
      complexity: 'simple',
      bypassCache: true,
    });
    transcript = stt.text.trim();
  }
  if (!transcript) {
    throw new Error('Átirat vagy hangfelvétel megadása kötelező.');
  }

  const lang = detectLanguageHeuristic(transcript);
  const extractedTitle = transcript.replace(/[.!?]+$/, '').slice(0, 90);
  let createdKanbanId: string | undefined;

  if (input.createKanban !== false) {
    const card: KanbanCard = {
      id: `kbn-v-${crypto.randomUUID().slice(0, 6)}`,
      title: extractedTitle,
      description: `Hangüzenetből létrehozva (${lang}): "${transcript}"`,
      status: 'todo',
      priority: 'medium',
      assignedAgentId: null,
      subtasks: [],
      blockedBy: [],
      archived: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    createdKanbanId = card.id;
    updateState((s) => {
      s.kanban.unshift(card);
    });
  }

  const record: VoiceToTaskRecord = {
    id: `vtask-${crypto.randomUUID().slice(0, 8)}`,
    source: input.source || 'manual_transcript',
    transcript,
    detectedLanguage: lang,
    extractedTitle,
    createdKanbanId,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.voiceToTaskRecords = [record, ...(s.voiceToTaskRecords || [])].slice(0, 50);
  });

  appendAuditLog({
    type: 'action',
    sourceAgentId: 'voice-intake',
    sourceAgentName: 'Hangüzenet Ügykezelő',
    message: `Hangüzenetből ügy készült: "${extractedTitle}" (${lang})`,
    verifiedExecution: true,
  });

  return record;
}

/** F099: Calendar invite (.ics) creation/reading with dedicated Calendar Invite switch */
export function buildIcsInvitePayload(input: {
  title: string;
  startAt: string;
  endAt?: string;
  location?: string;
  organizerEmail?: string;
  attendeeEmail?: string;
}): string {
  const fmtIcsDate = (iso: string) =>
    new Date(iso)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');
  const start = fmtIcsDate(input.startAt);
  const end = fmtIcsDate(
    input.endAt || new Date(Date.parse(input.startAt) + 3600_000).toISOString()
  );
  const uid = `novaswarm-${crypto.randomUUID()}@local`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NovaSwarm//CommsHub//HU',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${fmtIcsDate(new Date().toISOString())}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${input.title.replace(/[\r\n]/g, ' ')}`,
    ...(input.location ? [`LOCATION:${input.location.replace(/[\r\n]/g, ' ')}`] : []),
    ...(input.organizerEmail ? [`ORGANIZER:mailto:${input.organizerEmail}`] : []),
    ...(input.attendeeEmail ? [`ATTENDEE;RSVP=TRUE:mailto:${input.attendeeEmail}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.join('\r\n');
}

export async function createOrSendCalendarInviteGuarded(input: {
  title: string;
  startAt: string;
  endAt?: string;
  location?: string;
  attendeeEmail?: string;
  sendViaSmtp?: boolean;
}): Promise<{
  ok: boolean;
  blockedBySwitch?: boolean;
  record: CalendarInviteRecord;
  message: string;
}> {
  const s = getState();
  const icsPayload = buildIcsInvitePayload({
    title: input.title,
    startAt: input.startAt,
    endAt: input.endAt,
    location: input.location,
    organizerEmail: s.emailConfig.username || 'novaswarm@local',
    attendeeEmail: input.attendeeEmail,
  });

  if (s.settings.calendarInviteEnabled !== true) {
    const blocked: CalendarInviteRecord = {
      id: `cinv-${crypto.randomUUID().slice(0, 8)}`,
      title: input.title.trim(),
      startAt: input.startAt,
      endAt: input.endAt || new Date(Date.parse(input.startAt) + 3600_000).toISOString(),
      location: input.location,
      attendeeEmail: input.attendeeEmail,
      icsPayload,
      status: 'blocked_switch',
      createdAt: new Date().toISOString(),
    };
    updateState((draft) => {
      draft.calendarInvites = [blocked, ...(draft.calendarInvites || [])].slice(0, 40);
    });
    return {
      ok: false,
      blockedBySwitch: true,
      record: blocked,
      message: 'A Naptári meghívó funkció (F099) alapból ki van kapcsolva a dedikált kapcsolóval.',
    };
  }

  let status: CalendarInviteRecord['status'] = 'draft';
  let message = '.ics meghívó létrehozva.';

  if (input.sendViaSmtp && input.attendeeEmail) {
    const smtpRes = await sendEmailViaSmtp({
      to: input.attendeeEmail,
      subject: `Meghívó: ${input.title}`,
      text: `Naptári meghívó (${input.title} — ${input.startAt})\n\n${icsPayload}`,
    });
    if (smtpRes.sent) {
      status = 'sent';
      message = `Meghívó elküldve (${input.attendeeEmail}).`;
    } else {
      message = smtpRes.message;
    }
  }

  const record: CalendarInviteRecord = {
    id: `cinv-${crypto.randomUUID().slice(0, 8)}`,
    title: input.title.trim(),
    startAt: input.startAt,
    endAt: input.endAt || new Date(Date.parse(input.startAt) + 3600_000).toISOString(),
    location: input.location,
    attendeeEmail: input.attendeeEmail,
    icsPayload,
    status,
    createdAt: new Date().toISOString(),
  };
  updateState((draft) => {
    draft.calendarInvites = [record, ...(draft.calendarInvites || [])].slice(0, 40);
  });
  return { ok: true, record, message };
}

export function importCalendarInviteIcsGuarded(icsText: string): {
  ok: boolean;
  blockedBySwitch?: boolean;
  importedCount: number;
  message: string;
} {
  if (getState().settings.calendarInviteEnabled !== true) {
    return {
      ok: false,
      blockedBySwitch: true,
      importedCount: 0,
      message: 'A Naptári meghívó funkció (F099) ki van kapcsolva a külön kapcsolóval.',
    };
  }
  const events = parseIcsCalendarText(icsText);
  if (events.length === 0) {
    return {
      ok: false,
      importedCount: 0,
      message: 'Nem található érvényes VEVENT az .ics szövegben.',
    };
  }
  updateState((s) => {
    s.calendarEvents = [...events, ...s.calendarEvents].slice(0, 120);
  });
  return { ok: true, importedCount: events.length, message: `${events.length} meghívó beolvasva.` };
}
