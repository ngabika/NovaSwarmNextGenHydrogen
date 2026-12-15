import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  Compass,
  CreditCard,
  Download,
  Eye,
  GitBranch,
  Globe,
  HeartPulse,
  Home,
  ListChecks,
  Mail,
  Mic,
  Package,
  Play,
  Plus,
  RefreshCw,
  Reply,
  Rss,
  Share2,
  Sliders,
  Timer,
  Trash2,
  Upload,
  Users,
  Wallet,
  Webhook,
  Workflow,
  Youtube,
} from 'lucide-react';
import type { NovaSwarmState, ScheduleAwareness, WorkflowStep } from '../../../shared/types';
import { useLocale } from '../../locales/translations';
import { InfoHint } from '../InfoHint';

export function EcosystemViewSection4(props: { ctx: Record<string, any> }) {
  const {
    emBody,
    emImapHost,
    emImapPort,
    emInReplyTo,
    emPass,
    emSmtpHost,
    emSmtpPort,
    emSubject,
    emTo,
    emUser,
    loadingEmailUid,
    onRefreshState,
    selectedEmail,
    setEmBody,
    setEmImapHost,
    setEmImapPort,
    setEmInReplyTo,
    setEmPass,
    setEmSmtpHost,
    setEmSmtpPort,
    setEmSubject,
    setEmTo,
    setEmUser,
    setLoadingEmailUid,
    setSelectedEmail,
    setStatusMsg,
    state,
    tab,
    tx,
  } = props.ctx;
  return (
    <>
      {tab === 'email' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-white text-xs">
            <span className="font-semibold text-slate-800">{tx('E-mail biztonsági védelem')}</span>
            <span
              className={`px-2.5 py-0.5 rounded font-mono font-semibold border ${
                state.settings.emailCalendarWriteEnabled
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              {state.settings.emailCalendarWriteEnabled
                ? tx('Írási mód engedélyezve')
                : tx('Csak olvasható mód (írás letiltva)')}
            </span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">
                {tx('IMAP Beállítás & Beérkező E-mailek')}
              </h2>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <input
                  type="text"
                  value={emImapHost}
                  onChange={(e: any) => setEmImapHost(e.target.value)}
                  placeholder={tx('IMAP host (pl. imap.gmail.com)')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded"
                />
                <input
                  type="number"
                  value={emImapPort}
                  onChange={(e: any) => setEmImapPort(Number(e.target.value))}
                  placeholder="993"
                  className="px-2.5 py-1.5 font-mono border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={emSmtpHost}
                  onChange={(e: any) => setEmSmtpHost(e.target.value)}
                  placeholder={tx('SMTP host (pl. smtp.gmail.com)')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded"
                />
                <input
                  type="number"
                  value={emSmtpPort}
                  onChange={(e: any) => setEmSmtpPort(Number(e.target.value))}
                  placeholder="465"
                  className="px-2.5 py-1.5 font-mono border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={emUser}
                  onChange={(e: any) => setEmUser(e.target.value)}
                  placeholder={tx('E-mail / felhasználónév')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded"
                />
                <input
                  type="password"
                  value={emPass}
                  onChange={(e: any) => setEmPass(e.target.value)}
                  placeholder={
                    state.emailConfig.hasPassword ? tx('App jelszó (tárolva)') : tx('App jelszó')
                  }
                  className="px-2.5 py-1.5 border border-slate-300 rounded"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/email/config', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        enabled: true,
                        imapHost: emImapHost,
                        imapPort: emImapPort,
                        smtpHost: emSmtpHost,
                        smtpPort: emSmtpPort,
                        username: emUser,
                        password: emPass || undefined,
                        tls: true,
                      }),
                    });
                    setEmPass('');
                    setStatusMsg(tx('Email beállítások mentve a titkosított tárolóba.'));
                    await onRefreshState();
                  }}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded"
                >
                  {tx('Konfig Mentése')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/email/sync', { method: 'POST' });
                    const d = (await r.json()) as {
                      ok: boolean;
                      error?: string;
                      emails: unknown[];
                    };
                    setStatusMsg(
                      d.ok
                        ? tx('IMAP szinkron kész: {0} levél.', d.emails.length)
                        : tx('IMAP hiba: {0}', d.error ?? '')
                    );
                    await onRefreshState();
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
                >
                  {tx('IMAP Szinkron')}
                </button>
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pt-2">
                {state.emailConfig.recentEmails.map((em: any) => (
                  <button
                    key={em.uid}
                    type="button"
                    onClick={async () => {
                      setLoadingEmailUid(em.uid);
                      try {
                        const r = await fetch(`/api/email/body/${em.uid}`);
                        const d = (await r.json()) as {
                          ok?: boolean;
                          body?: string;
                          error?: string;
                        };
                        setSelectedEmail({
                          uid: em.uid,
                          subject: em.subject,
                          from: em.from,
                          date: em.date,
                          body: d.ok
                            ? d.body || tx('(üres levéltörzs)')
                            : d.error || tx('Nem sikerült betölteni a levelet.'),
                        });
                      } finally {
                        setLoadingEmailUid(null);
                      }
                    }}
                    className="w-full text-start p-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-xs transition-colors"
                  >
                    <div className="font-semibold truncate flex items-center justify-between gap-2">
                      <span className="truncate">{em.subject}</span>
                      {loadingEmailUid === em.uid && (
                        <span className="font-mono text-[10px] text-slate-500">
                          {tx('Betöltés...')}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {em.from} · {em.date}
                    </div>
                  </button>
                ))}
              </div>
              {selectedEmail && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">
                        {selectedEmail.subject}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {selectedEmail.from} · {selectedEmail.date}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const angleMatch = selectedEmail.from.match(/<([^>]+)>/);
                        setEmTo(angleMatch ? angleMatch[1] : selectedEmail.from);
                        setEmSubject(
                          selectedEmail.subject.startsWith('Re:')
                            ? selectedEmail.subject
                            : `Re: ${selectedEmail.subject}`
                        );
                        setEmInReplyTo(`uid-${selectedEmail.uid}`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
                    >
                      <Reply className="h-3 w-3" />
                      {tx('Válasz')}
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-slate-700 max-h-40 overflow-y-auto">
                    {selectedEmail.body}
                  </pre>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">
                {tx('E-mail Küldés (SMTP · Jóváhagyással)')}
              </h2>
              <input
                type="email"
                value={emTo}
                onChange={(e: any) => setEmTo(e.target.value)}
                placeholder={tx('Címzett e-mail...')}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded"
              />
              <input
                type="text"
                value={emSubject}
                onChange={(e: any) => setEmSubject(e.target.value)}
                placeholder={tx('Tárgy...')}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded"
              />
              {emInReplyTo && (
                <div className="text-[11px] font-mono text-slate-500 flex items-center justify-between">
                  <span>{tx('Válasz hivatkozás: {0}', emInReplyTo)}</span>
                  <button type="button" onClick={() => setEmInReplyTo('')} className="underline">
                    {tx('Törlés')}
                  </button>
                </div>
              )}
              <textarea
                rows={5}
                value={emBody}
                onChange={(e: any) => setEmBody(e.target.value)}
                placeholder={tx('Üzenet...')}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded"
              />
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/email/send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      to: emTo,
                      subject: emSubject,
                      text: emBody,
                      inReplyTo: emInReplyTo || undefined,
                      requireApproval: false,
                    }),
                  });
                  const d = (await r.json()) as { message?: string; error?: string };
                  setStatusMsg(d.message || d.error || tx('Küldve'));
                  setEmInReplyTo('');
                }}
                className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                {tx('Küldés SMTP-vel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
