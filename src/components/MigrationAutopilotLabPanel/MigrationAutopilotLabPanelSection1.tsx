import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Camera,
  CheckCircle2,
  Cpu,
  Eye,
  Gauge,
  Globe,
  HardDrive,
  HeartPulse,
  MailCheck,
  Monitor,
  Play,
  Printer,
  RefreshCw,
  Server,
  ShieldAlert,
  Sparkles,
  Volume2,
  Wrench,
} from 'lucide-react';
import type {
  HardwareAdaptiveProfile,
  MigrationRunRecord,
  NovaSwarmState,
  VisualWatchItem,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';

export function MigrationAutopilotLabPanelSection1(props: { ctx: Record<string, any> }) {
  const {
    camResult,
    deviceMsg,
    gpioOut,
    gpioPin,
    onRefreshState,
    printText,
    setCamResult,
    setDeviceMsg,
    setGpioOut,
    setGpioPin,
    setPrintText,
    setShotResult,
    setShotUrl,
    setSpeakText,
    setWatchName,
    setWatchUrl,
    shotResult,
    shotUrl,
    speakText,
    tx,
    visualItems,
    watchName,
    watchUrl,
  } = props.ctx;
  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Monitor className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Headless Screenshot & Vizuális Oldalváltozás-Figyelő')}
          </h3>
          <div className="flex gap-2 text-xs">
            <input
              type="url"
              value={shotUrl}
              onChange={(e: any) => setShotUrl(e.target.value)}
              placeholder="https://example.com"
              className="flex-1 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
            />
            <button
              type="button"
              onClick={async () => {
                const r = await fetch('/api/v5/screenshot', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ url: shotUrl }),
                });
                if (r.ok) setShotResult(await r.json());
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white rounded font-medium whitespace-nowrap"
            >
              <Globe className="h-3.5 w-3.5" />
              {tx('Képernyőkép')}
            </button>
          </div>
          {shotResult && (
            <div className="p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs space-y-2">
              {shotResult.screenshotBase64 ? (
                <img
                  src={`data:image/png;base64,${shotResult.screenshotBase64}`}
                  alt={tx('Webes képernyőkép')}
                  className="max-h-40 rounded border border-slate-300"
                />
              ) : (
                <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 max-h-24 overflow-auto">
                  {shotResult.textPreview || shotResult.error}
                </div>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={watchName}
                onChange={(e: any) => setWatchName(e.target.value)}
                placeholder={tx('Figyelt oldal neve')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
              />
              <input
                type="url"
                value={watchUrl}
                onChange={(e: any) => setWatchUrl(e.target.value)}
                placeholder="https://..."
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-transparent"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!watchUrl.trim()) return;
                  await fetch('/api/v5/visual-watch', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: watchName, url: watchUrl }),
                  });
                  setWatchName('');
                  setWatchUrl('');
                  await onRefreshState();
                }}
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50"
              >
                <Eye className="h-3.5 w-3.5" />
                {tx('+ Vizuális Figyelő')}
              </button>
            </div>
            {visualItems.map((vw: any) => (
              <div
                key={vw.id}
                className="flex items-center justify-between gap-2 p-2 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded"
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">{vw.name}</div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">
                    {vw.lastStatusNote} · {tx('változás: {0}x', vw.changeCount)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/v5/visual-watch/check', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ id: vw.id }),
                    });
                    await onRefreshState();
                  }}
                  className="px-2.5 py-1 bg-slate-900 text-white rounded text-[11px] shrink-0"
                >
                  {tx('Ellenőrzés')}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Fizikai Világ: Kamera · GPIO · CUPS Nyomtató · Hangszóró TTS')}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2">
              <div className="font-semibold flex items-center gap-1.5">
                <Camera className="h-3.5 w-3.5" />
                {tx('USB / Pi Kamera (/cam)')}
              </div>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/v5/camera/capture', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sendTelegram: false }),
                  });
                  if (r.ok) setCamResult(await r.json());
                }}
                className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium"
              >
                {tx('Kamera Pillanatkép')}
              </button>
              {camResult && (
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                  {camResult.ok
                    ? tx('Kép elkészült ({0})', camResult.toolUsed || '')
                    : camResult.error}
                </div>
              )}
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2">
              <div className="font-semibold">{tx('GPIO Tüske Vezérlő (0–53)')}</div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={53}
                  value={gpioPin}
                  onChange={(e: any) => setGpioPin(Number(e.target.value))}
                  aria-label={tx('GPIO Pin')}
                  className="w-16 px-2 py-1 font-mono border border-slate-300 rounded bg-white dark:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v5/gpio/read', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ pin: gpioPin }),
                    });
                    const d = (await r.json()) as { message?: string; error?: string };
                    setGpioOut(d.message || d.error || '');
                  }}
                  className="px-2 py-1 border border-slate-300 rounded bg-white dark:bg-slate-900"
                >
                  {tx('Olvas')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v5/gpio/set', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ pin: gpioPin, value: 1 }),
                    });
                    const d = (await r.json()) as { message?: string; error?: string };
                    setGpioOut(d.message || d.error || '');
                  }}
                  className="px-2 py-1 bg-slate-900 text-white rounded"
                >
                  HIGH (1)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v5/gpio/set', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ pin: gpioPin, value: 0 }),
                    });
                    const d = (await r.json()) as { message?: string; error?: string };
                    setGpioOut(d.message || d.error || '');
                  }}
                  className="px-2 py-1 border border-slate-300 rounded"
                >
                  LOW (0)
                </button>
              </div>
              {gpioOut && (
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                  {gpioOut}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex gap-2">
              <input
                type="text"
                value={printText}
                onChange={(e: any) => setPrintText(e.target.value)}
                aria-label={tx('CUPS nyomtatandó szöveg')}
                className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
              />
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/v5/print', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ textContent: printText }),
                  });
                  const d = (await r.json()) as { message?: string; error?: string };
                  setDeviceMsg(d.message || d.error || '');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                {tx('Nyomtatás')}
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={speakText}
                onChange={(e: any) => setSpeakText(e.target.value)}
                aria-label={tx('Hangszóró szöveg')}
                className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
              />
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/v5/speak', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text: speakText }),
                  });
                  const d = (await r.json()) as { detail?: string; error?: string };
                  setDeviceMsg(d.detail || d.error || '');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap"
              >
                <Volume2 className="h-3.5 w-3.5" />
                {tx('Hangos Bemondás')}
              </button>
            </div>
            {deviceMsg && (
              <div className="p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono text-[11px]">
                {deviceMsg}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
