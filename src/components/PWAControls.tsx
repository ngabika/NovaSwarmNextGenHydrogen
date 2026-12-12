import React, { useEffect, useState } from 'react';
import { Bell, Download, RefreshCw, WifiOff } from 'lucide-react';
import { useLocale } from '../locales/translations';
import { flushOfflineQueue, getOfflineQueue } from '../utils/offlineQueue';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface Props {
  webPushEnabled?: boolean;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export const PWAControls: React.FC<Props> = ({ webPushEnabled = true }) => {
  const { t, tx } = useLocale();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [notifPerm, setNotifPerm] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushEndpoint, setPushEndpoint] = useState<string | null>(null);
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const [offlineQueueCount, setOfflineQueueCount] = useState<number>(
    () => getOfflineQueue().length
  );

  const isSecurePushOrigin =
    typeof window !== 'undefined' &&
    (window.isSecureContext ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  useEffect(() => {
    const syncQueueCount = () => setOfflineQueueCount(getOfflineQueue().length);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onOnline = () => {
      setIsOnline(true);
      void flushOfflineQueue().then((res) => {
        setOfflineQueueCount(res.remaining.length);
        if (res.sent > 0) {
          setPushMsg(tx('Offline várólista szinkronizálva ({0} művelet).', res.sent));
        }
      });
    };
    const onOffline = () => {
      setIsOnline(false);
      syncQueueCount();
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('storage', syncQueueCount);

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && isSecurePushOrigin) {
      void navigator.serviceWorker.ready
        .then((reg) => reg.pushManager?.getSubscription())
        .then((sub) => {
          if (sub) {
            setPushSubscribed(true);
            setPushEndpoint(sub.endpoint);
          }
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('storage', syncQueueCount);
    };
  }, [isSecurePushOrigin, tx]);

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      return;
    }
    setShowIosHelp((v) => !v);
  };

  const handleEnableNotifs = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
  };

  const handleToggleWebPush = async () => {
    setPushMsg(null);
    if (!isSecurePushOrigin) {
      setPushMsg(
        tx(
          'Web Push csak HTTPS vagy localhost alatt érhető el a böngészőben; sima HTTP LAN-on Telegram vagy Tailscale/SSH tunnel javasolt.'
        )
      );
      return;
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setPushMsg(tx('A böngésző nem támogatja a Push API-t ezen az oldalon.'));
      return;
    }
    try {
      const reg = await navigator.serviceWorker.ready;
      if (pushSubscribed) {
        const existing = await reg.pushManager.getSubscription();
        const endpoint = existing?.endpoint || pushEndpoint;
        if (existing) await existing.unsubscribe();
        if (endpoint) {
          await fetch('/api/push/unsubscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpointOrId: endpoint }),
          });
        }
        setPushSubscribed(false);
        setPushEndpoint(null);
        return;
      }
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        const perm = await Notification.requestPermission();
        setNotifPerm(perm);
        if (perm !== 'granted') return;
      }
      const keyRes = await fetch('/api/push/vapid-public-key');
      const keyData = (await keyRes.json()) as { publicKey: string };
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyData.publicKey) as unknown as BufferSource,
      });
      const rawJson = sub.toJSON();
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: sub.endpoint,
          keys: rawJson.keys,
          userAgent: navigator.userAgent,
        }),
      });
      setPushSubscribed(true);
      setPushEndpoint(sub.endpoint);
      setPushMsg(tx('Push feliratkozás aktív.'));
    } catch (err) {
      setPushMsg(err instanceof Error ? err.message : tx('Push hiba'));
    }
  };

  const handleSendTestPush = async () => {
    setPushMsg(null);
    try {
      const res = await fetch('/api/push/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as { sent?: number; skippedReason?: string; error?: string };
      if (!res.ok) {
        setPushMsg(data.error || tx('Push hiba'));
      } else if (data.skippedReason) {
        setPushMsg(data.skippedReason);
      } else {
        setPushMsg(tx('Teszt értesítés elküldve ({0} sikeres).', data.sent ?? 0));
      }
    } catch (err) {
      setPushMsg(err instanceof Error ? err.message : tx('Push hiba'));
    }
  };

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true);

  return (
    <div className="relative flex items-center gap-1.5 shrink-0">
      {!isOnline && (
        <span
          className="inline-flex items-center gap-1 text-xs font-mono text-amber-700 whitespace-nowrap"
          title={t('pwaOfflineTitle')}
        >
          <WifiOff className="h-3.5 w-3.5" />
          {t('pwaOffline')}
        </span>
      )}

      {offlineQueueCount > 0 && (
        <button
          type="button"
          onClick={() => {
            void flushOfflineQueue().then((res) => {
              setOfflineQueueCount(res.remaining.length);
              setPushMsg(tx('Offline várólista szinkronizálva ({0} művelet).', res.sent));
            });
          }}
          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono border border-amber-300 bg-amber-50 text-amber-900 rounded-lg whitespace-nowrap shrink-0"
          title={tx('Sor újraküldése')}
        >
          <RefreshCw className="h-3 w-3" />
          {offlineQueueCount}
        </button>
      )}

      {offlineQueueCount > 0 && (
        <button
          type="button"
          onClick={() => {
            void flushOfflineQueue().then((res) => {
              setOfflineQueueCount(res.remaining.length);
              setPushMsg(tx('Offline várólista szinkronizálva ({0} művelet).', res.sent));
            });
          }}
          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono border border-amber-300 bg-amber-50 text-amber-900 rounded-lg whitespace-nowrap shrink-0"
          title={tx('Sor újraküldése')}
        >
          <RefreshCw className="h-3 w-3" />
          {offlineQueueCount}
        </button>
      )}

      {notifPerm === 'default' && typeof Notification !== 'undefined' && isSecurePushOrigin && (
        <button
          type="button"
          onClick={() => void handleEnableNotifs()}
          title={t('pwaNotificationsTitle')}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Bell className="h-3.5 w-3.5" />
          {t('pwaNotifications')}
        </button>
      )}

      {webPushEnabled && (
        <>
          <button
            type="button"
            onClick={() => void handleToggleWebPush()}
            title={
              isSecurePushOrigin
                ? tx('Web Push értesítés bekapcsolása')
                : tx(
                    'Web Push csak HTTPS vagy localhost alatt érhető el a böngészőben; sima HTTP LAN-on Telegram vagy Tailscale/SSH tunnel javasolt.'
                  )
            }
            className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium border rounded-lg whitespace-nowrap shrink-0 ${
              pushSubscribed
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            {pushSubscribed ? tx('Push BE') : tx('Push KI')}
          </button>
          {pushSubscribed && (
            <button
              type="button"
              onClick={() => void handleSendTestPush()}
              className="px-2 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {tx('Teszt Push')}
            </button>
          )}
        </>
      )}

      {!isStandalone && (
        <div className="relative">
          <button
            type="button"
            onClick={() => void handleInstall()}
            title={t('pwaInstallTitle')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            PWA
          </button>
          {showIosHelp && (
            <div className="absolute end-0 mt-2 w-64 p-3 bg-white border border-slate-200 rounded-lg shadow-lg text-xs text-slate-700 z-40">
              <div className="font-semibold text-slate-900 mb-1">{t('pwaHelpTitle')}</div>
              <p>{t('pwaHelpBody')}</p>
            </div>
          )}
        </div>
      )}

      {pushMsg && (
        <div className="absolute end-0 top-full mt-2 w-72 p-2.5 bg-white border border-slate-200 rounded-lg shadow-lg text-[11px] text-slate-800 z-40">
          <div className="flex items-start justify-between gap-2">
            <span>{pushMsg}</span>
            <button
              type="button"
              onClick={() => setPushMsg(null)}
              className="text-slate-400 hover:text-slate-700 font-mono"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
