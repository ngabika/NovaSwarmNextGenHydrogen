import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CalendarPlus,
  Languages,
  Mail,
  MessageSquare,
  Mic,
  Moon,
  Send,
  Sliders,
} from 'lucide-react';
import type {
  CalendarInviteRecord,
  ChannelConnector,
  ChannelRoutingRule,
  NotificationQueueItem,
  NotificationSeverity,
  ScheduledDailyDigestConfig,
  TelegramQuickButton,
  TelegramTopicRoute,
  VoiceToTaskRecord,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface CommsOverview {
  topicRoutes: TelegramTopicRoute[];
  quickButtons: TelegramQuickButton[];
  inlineKeyboardPreview: Array<Array<{ text: string; callback_data: string }>>;
  dailyEmailDigestConfig: ScheduledDailyDigestConfig;
  notificationQueue: NotificationQueueItem[];
  pendingDigestCount: number;
  voiceToTaskRecords: VoiceToTaskRecord[];
  calendarInvites: CalendarInviteRecord[];
  channelRoutingRules: ChannelRoutingRule[];
  channelConnectors: ChannelConnector[];
  quietHours: { enabled: boolean; startHHMM: string; endHHMM: string; activeNow: boolean };
  multilingualAutoReplyEnabled: boolean;
  calendarInviteEnabled: boolean;
}

type CommsTab = 'telegram' | 'email_quiet_digest' | 'voice_lang_ics';

export const CommunicationHubPanel: React.FC<{ onRefreshState: () => Promise<void> }> = ({
  onRefreshState,
}) => {
  const { tx } = useLocale();
  const [tab, setTab] = useState<CommsTab>('telegram');
  const [data, setData] = useState<CommsOverview | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // F091 Topic
  const [topicName, setTopicName] = useState('Riasztások');
  const [topicCategory, setTopicCategory] = useState<TelegramTopicRoute['category']>('alerts');
  const [topicThreadId, setTopicThreadId] = useState(2);

  // F092 Quick button
  const [btnLabel, setBtnLabel] = useState('Rendszer Doktor');
  const [btnCmd, setBtnCmd] = useState('/doctor');

  // F093 Email Digest
  const [digestEmail, setDigestEmail] = useState('');
  const [digestTime, setDigestTime] = useState('07:30');

  // F095+F096 Quiet Hours + Dispatch
  const [quietStart, setQuietStart] = useState('23:00');
  const [quietEnd, setQuietEnd] = useState('07:00');
  const [dispTitle, setDispTitle] = useState('Rendszer teszt értesítés');
  const [dispSeverity, setDispSeverity] = useState<NotificationSeverity>('warning');

  // F097 Voice to Kanban
  const [voiceTranscript, setVoiceTranscript] = useState(
    'Ellenőrizd holnap reggel a hűtési görbét.'
  );

  // F098 Multilingual
  const [multiInput, setMultiInput] = useState('Hello, please check system status!');
  const [multiPreview, setMultiPreview] = useState<string | null>(null);

  // F099 Calendar Invite
  const [invTitle, setInvTitle] = useState('Heti rendszeráttekintés');
  const [invEmail, setInvEmail] = useState('operator@example.local');

  const load = useCallback(async () => {
    const r = await fetch('/api/batch04/comms/overview', { cache: 'no-store' });
    if (r.ok) {
      const d = (await r.json()) as CommsOverview;
      setData(d);
      setDigestEmail(d.dailyEmailDigestConfig?.recipientEmail || '');
      setDigestTime(d.dailyEmailDigestConfig?.sendTimeHHMM || '07:30');
      setQuietStart(d.quietHours.startHHMM || '23:00');
      setQuietEnd(d.quietHours.endHHMM || '07:00');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const sections: Array<{ id: CommsTab; label: string; icon: React.ReactNode }> = [
    {
      id: 'telegram',
      label: tx('Telegram Topic & Gyorsgombok'),
      icon: <MessageSquare className="h-3.5 w-3.5" />,
    },
    {
      id: 'email_quiet_digest',
      label: tx('SMTP Jelentés, Csendes Órák & Digest'),
      icon: <Moon className="h-3.5 w-3.5" />,
    },
    {
      id: 'voice_lang_ics',
      label: tx('Hang→Ügy, Többnyelvű & Naptár (.ics)'),
      icon: <CalendarPlus className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Bell className="h-4 w-4 text-slate-600" />
            {tx('Kommunikáció és Értesítési Központ')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              'Telegram témák és gombok, SMTP napi jelentés, Matrix/Discord/Slack, csendes órák, digest, többnyelvű válasz és .ics meghívók.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setTab(s.id);
                setStatusMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ${
                tab === s.id
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              {s.icon}
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
          {statusMsg}
        </div>
      )}

      {tab === 'telegram' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold">
              {tx('Telegram Topic útválasztás (thread ID)')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/batch04/comms/topics', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    topicName,
                    category: topicCategory,
                    messageThreadId: Number(topicThreadId),
                  }),
                });
                setStatusMsg(tx('Topic útvonal mentve.'));
                await load();
              }}
              className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs"
            >
              <input
                type="text"
                value={topicName}
                onChange={(e) => setTopicName(e.target.value)}
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <select
                value={topicCategory}
                onChange={(e) => setTopicCategory(e.target.value as TelegramTopicRoute['category'])}
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              >
                <option value="alerts">{tx('Riasztások')}</option>
                <option value="kanban">Kanban</option>
                <option value="smarthome">{tx('Okosotthon')}</option>
                <option value="costs">{tx('Költségek')}</option>
                <option value="reports">{tx('Jelentések')}</option>
              </select>
              <input
                type="number"
                min="1"
                value={topicThreadId}
                onChange={(e) => setTopicThreadId(Number(e.target.value))}
                placeholder="Thread ID"
                className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <button
                type="submit"
                className="px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
              >
                {tx('+ Útvonal')}
              </button>
            </form>
            <div className="space-y-1.5">
              {(data?.topicRoutes || []).map((tr) => (
                <div
                  key={tr.id}
                  className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs flex justify-between"
                >
                  <span>
                    {tr.topicName} ({tr.category})
                  </span>
                  <span className="font-mono">thread #{tr.messageThreadId}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold">
              {tx('Szerkeszthető Telegram inline gyorsgombok')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/batch04/comms/quick-buttons', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ label: btnLabel, callbackCommand: btnCmd, row: 1 }),
                });
                setStatusMsg(tx('Inline gyorsgomb hozzáadva.'));
                await load();
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
            >
              <input
                type="text"
                value={btnLabel}
                onChange={(e) => setBtnLabel(e.target.value)}
                placeholder={tx('Gomb felirat')}
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <input
                type="text"
                value={btnCmd}
                onChange={(e) => setBtnCmd(e.target.value)}
                placeholder="/statusz"
                className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <button
                type="submit"
                className="px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
              >
                {tx('+ Gyorsgomb')}
              </button>
            </form>
            <div className="space-y-1.5">
              {(data?.quickButtons || []).map((b) => (
                <div
                  key={b.id}
                  className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs flex justify-between items-center"
                >
                  <span>
                    {b.label}{' '}
                    <span className="font-mono text-slate-500">({b.callbackCommand})</span>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/batch04/comms/quick-buttons/${encodeURIComponent(b.id)}`, {
                        method: 'DELETE',
                      });
                      await load();
                    }}
                    className="text-red-600 text-[11px]"
                  >
                    {tx('Törlés')}
                  </button>
                </div>
              ))}
            </div>
            <div className="text-[11px] text-slate-500">
              {tx('Matrix / Discord / Slack csatlakozók')}:{' '}
              {(data?.channelConnectors || []).filter((c) => c.enabled).length} {tx('aktív')}
            </div>
          </div>
        </div>
      )}

      {tab === 'email_quiet_digest' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Mail className="h-4 w-4 text-slate-600" />
              {tx('Napi e-mail (SMTP) jelentés')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <input
                type="email"
                value={digestEmail}
                onChange={(e) => setDigestEmail(e.target.value)}
                placeholder="operator@example.com"
                className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <input
                type="text"
                value={digestTime}
                onChange={(e) => setDigestTime(e.target.value)}
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/batch04/comms/email-digest/config', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      enabled: true,
                      recipientEmail: digestEmail,
                      sendTimeHHMM: digestTime,
                    }),
                  });
                  setStatusMsg(tx('Napi e-mail jelentés mentve.'));
                  await load();
                }}
                className="px-3 py-1.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-900"
              >
                {tx('Ütemezés mentése')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/batch04/comms/email-digest/send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ recipientEmail: digestEmail }),
                  });
                  const d = (await r.json()) as { message?: string };
                  setStatusMsg(d.message || tx('Napi jelentés futtatva.'));
                  await load();
                }}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
              >
                <Send className="h-3.5 w-3.5" />
                {tx('Küldés most (SMTP kapuval)')}
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Sliders className="h-4 w-4 text-slate-600" />
                {tx('Csendes órák, Sürgősségi áttörés & Digest')}
              </h3>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/batch04/comms/digest/flush', { method: 'POST' });
                  const d = (await r.json()) as { flushedCount: number };
                  setStatusMsg(tx('Digest ürítve ({0} tétel).', d.flushedCount));
                  await load();
                }}
                className="px-2.5 py-1 text-xs font-semibold border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-900"
              >
                {tx('Digest ürítése')} ({data?.pendingDigestCount ?? 0})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(data?.quietHours.enabled)}
                  onChange={async (e) => {
                    await fetch('/api/settings', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        quietHoursEnabled: e.target.checked,
                        quietHoursStart: quietStart,
                        quietHoursEnd: quietEnd,
                      }),
                    });
                    await Promise.all([load(), onRefreshState()]);
                  }}
                />
                <span>{tx('Csendes órák aktívak')}</span>
              </label>
              <input
                type="text"
                value={quietStart}
                onChange={(e) => setQuietStart(e.target.value)}
                className="w-16 px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <span>–</span>
              <input
                type="text"
                value={quietEnd}
                onChange={(e) => setQuietEnd(e.target.value)}
                className="w-16 px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
            </div>

            <div className="flex gap-1.5 text-xs">
              <input
                type="text"
                value={dispTitle}
                onChange={(e) => setDispTitle(e.target.value)}
                className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <select
                value={dispSeverity}
                onChange={(e) => setDispSeverity(e.target.value as NotificationSeverity)}
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              >
                <option value="info">Info</option>
                <option value="warning">{tx('Figyelmeztetés')}</option>
                <option value="critical">{tx('Kritikus')}</option>
                <option value="emergency">{tx('Vészhelyzet (áttör)')}</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/batch04/comms/dispatch', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      title: dispTitle,
                      body: 'Batch 04 szabályozott teszt',
                      severity: dispSeverity,
                    }),
                  });
                  const d = (await r.json()) as {
                    heldForDigestCount: number;
                    emergencyBreakthrough: boolean;
                  };
                  setStatusMsg(
                    tx(
                      'Értesítés kiküldve (digestben: {0}, áttörés: {1}).',
                      d.heldForDigestCount,
                      d.emergencyBreakthrough ? 'IGEN' : 'NEM'
                    )
                  );
                  await load();
                }}
                className="px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
              >
                {tx('Küldés teszt')}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'voice_lang_ics' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Mic className="h-4 w-4 text-slate-600" />
              {tx('Hangüzenet → Kanban ügy')}
            </h3>
            <textarea
              rows={2}
              value={voiceTranscript}
              onChange={(e) => setVoiceTranscript(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
            />
            <button
              type="button"
              onClick={async () => {
                const r = await fetch('/api/batch04/comms/voice-to-task', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ transcript: voiceTranscript, createKanban: true }),
                });
                const d = (await r.json()) as { record?: VoiceToTaskRecord };
                setStatusMsg(
                  d.record
                    ? tx(
                        'Kanban ügy létrehozva ({0}): {1}',
                        d.record.detectedLanguage,
                        d.record.extractedTitle
                      )
                    : 'OK'
                );
                await Promise.all([load(), onRefreshState()]);
              }}
              className="w-full px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded"
            >
              {tx('Ügy létrehozása')}
            </button>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Languages className="h-4 w-4 text-slate-600" />
              {tx('Többnyelvű válasz-automatika (HU / EN / DE)')}
            </h3>
            <input
              type="text"
              value={multiInput}
              onChange={(e) => setMultiInput(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
            />
            <button
              type="button"
              onClick={async () => {
                const r = await fetch('/api/batch04/comms/multilingual-reply', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ incomingText: multiInput, allowAiRouter: false }),
                });
                const d = (await r.json()) as { detectedLanguage: string; replyText: string };
                setMultiPreview(`[${d.detectedLanguage.toUpperCase()}] ${d.replyText}`);
              }}
              className="w-full px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded"
            >
              {tx('Nyelv felismerése & Válasz')}
            </button>
            {multiPreview && (
              <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs">
                {multiPreview}
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <CalendarPlus className="h-4 w-4 text-slate-600" />
              {tx('Naptári meghívó (.ics) küldés/olvasás')}
            </h3>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(data?.calendarInviteEnabled)}
                onChange={async (e) => {
                  await fetch('/api/settings', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ calendarInviteEnabled: e.target.checked }),
                  });
                  await Promise.all([load(), onRefreshState()]);
                }}
              />
              <span>{tx('Naptári meghívó kapcsoló (alapból KI)')}</span>
            </label>
            <input
              type="text"
              value={invTitle}
              onChange={(e) => setInvTitle(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
            />
            <input
              type="email"
              value={invEmail}
              onChange={(e) => setInvEmail(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
            />
            <button
              type="button"
              onClick={async () => {
                const r = await fetch('/api/batch04/comms/calendar-invites', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    title: invTitle,
                    startAt: new Date(Date.now() + 86400_000).toISOString(),
                    attendeeEmail: invEmail,
                  }),
                });
                const d = (await r.json()) as { message?: string };
                setStatusMsg(d.message || 'OK');
                await load();
              }}
              className="w-full px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded"
            >
              {tx('.ics meghívó létrehozása')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
