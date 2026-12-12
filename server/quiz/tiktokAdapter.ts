import type { ChatInputEvent, GiftInputEvent } from './engine';
import { publishPlatformEvent } from '../platform/eventBus';

export interface TikTokSocialEvent {
  type: 'follow' | 'like' | 'share' | 'join';
  userId: string;
  username: string;
  displayName?: string;
  count?: number;
  isDemo: boolean;
}

export interface TikTokAdapterCallbacks {
  onChat: (evt: ChatInputEvent) => void;
  onGift: (evt: GiftInputEvent) => void;
  onSocial: (evt: TikTokSocialEvent) => void;
  onStatus: (status: { connected: boolean; viewerCount?: number; error?: string }) => void;
}

/** Swappable connector interface so tiktok-live-connector stays optional & 100% mockable in tests */
export interface TikTokConnectorAdapter {
  readonly name: string;
  connect(username: string, callbacks: TikTokAdapterCallbacks): Promise<void>;
  disconnect(): Promise<void>;
}

/** Exponential backoff with jitter and cap (used by live reconnect & demo 15s reconnect checks) */
export function computeReconnectBackoffMs(params: {
  attempt: number;
  baseMs?: number;
  capMs?: number;
  jitterRatio?: number;
  randomFn?: () => number;
}): number {
  const base = params.baseMs ?? 1500;
  const cap = params.capMs ?? 60_000;
  const jitter = params.jitterRatio ?? 0.25;
  const rand = params.randomFn ?? Math.random;
  const exp = Math.min(cap, base * Math.pow(2, Math.max(0, params.attempt)));
  const spread = exp * jitter;
  const offset = (rand() * 2 - 1) * spread;
  return Math.max(500, Math.min(cap, Math.round(exp + offset)));
}

/** Optional live adapter loading `tiktok-live-connector` dynamically only if installed (--with-quiz-studio) */
export class LiveTikTokConnectorAdapter implements TikTokConnectorAdapter {
  public readonly name = 'tiktok-live-connector';
  private connection: { disconnect?: () => Promise<void> | void } | null = null;

  public async connect(username: string, callbacks: TikTokAdapterCallbacks): Promise<void> {
    const cleanUser = username.replace(/^@/, '').trim();
    if (!cleanUser) throw new Error('TikTok felhasználónév kötelező az élő csatlakozáshoz.');

    // Dynamic optional import so core NovaSwarm never depends on unofficial TikTok package
    let mod: Record<string, unknown>;
    try {
      const pkgName = 'tiktok-live-connector';
      mod = (await import(/* @vite-ignore */ pkgName)) as Record<string, unknown>;
    } catch {
      throw new Error(
        'A tiktok-live-connector csomag nincs telepítve. Futtasd az install.sh --with-quiz-studio opcióval, vagy használd a Demo módot.'
      );
    }

    const WebcastPushConnection =
      (mod.WebcastPushConnection as new (u: string, opts?: Record<string, unknown>) => {
        connect: () => Promise<unknown>;
        disconnect: () => void;
        on: (ev: string, fn: (data: Record<string, unknown>) => void) => void;
      }) ||
      ((mod.default as Record<string, unknown> | undefined)?.WebcastPushConnection as new (
        u: string,
        opts?: Record<string, unknown>
      ) => {
        connect: () => Promise<unknown>;
        disconnect: () => void;
        on: (ev: string, fn: (data: Record<string, unknown>) => void) => void;
      });

    if (!WebcastPushConnection) {
      throw new Error('Ismeretlen tiktok-live-connector export formátum.');
    }

    const conn = new WebcastPushConnection(cleanUser, { enableExtendedGiftInfo: true });
    this.connection = conn;

    conn.on('chat', (d) => {
      callbacks.onChat({
        userId: String(d.userId || d.uniqueId || 'anon'),
        username: String(d.uniqueId || 'viewer'),
        displayName: String(d.nickname || d.uniqueId || 'Néző'),
        avatarUrl: typeof d.profilePictureUrl === 'string' ? d.profilePictureUrl : null,
        comment: String(d.comment || ''),
        isDemo: false,
      });
    });

    conn.on('gift', (d) => {
      const giftType = Number(d.giftType || 0);
      const repeatEnd = giftType === 1 ? Boolean(d.repeatEnd) : true;
      const streakId =
        giftType === 1
          ? `${String(d.userId || '')}:${String(d.giftId || '')}:${String(d.groupId || d.msgId || '')}`
          : String(d.msgId || `${String(d.userId || '')}:${String(d.giftId || '')}:${Date.now()}`);
      callbacks.onGift({
        userId: String(d.userId || d.uniqueId || 'anon'),
        username: String(d.uniqueId || 'viewer'),
        displayName: String(d.nickname || d.uniqueId || 'Néző'),
        avatarUrl: typeof d.profilePictureUrl === 'string' ? d.profilePictureUrl : null,
        giftId: String(d.giftId || ''),
        giftName: String(d.giftName || d.describe || 'Gift'),
        repeatCount: Number(d.repeatCount || 1),
        repeatEnd,
        streakId,
        coins: Number(d.diamondCount || 1),
        isDemo: false,
      });
    });

    conn.on('follow', (d) => {
      const evt: TikTokSocialEvent = {
        type: 'follow',
        userId: String(d.userId || d.uniqueId || 'anon'),
        username: String(d.uniqueId || 'viewer'),
        displayName: String(d.nickname || d.uniqueId || 'Néző'),
        isDemo: false,
      };
      callbacks.onSocial(evt);
      publishPlatformEvent('tiktok:follow', 'quizStudio', evt);
    });

    conn.on('like', (d) => {
      const evt: TikTokSocialEvent = {
        type: 'like',
        userId: String(d.userId || d.uniqueId || 'anon'),
        username: String(d.uniqueId || 'viewer'),
        count: Number(d.likeCount || 1),
        isDemo: false,
      };
      callbacks.onSocial(evt);
      publishPlatformEvent('tiktok:like', 'quizStudio', evt);
    });

    conn.on('share', (d) => {
      const evt: TikTokSocialEvent = {
        type: 'share',
        userId: String(d.userId || d.uniqueId || 'anon'),
        username: String(d.uniqueId || 'viewer'),
        isDemo: false,
      };
      callbacks.onSocial(evt);
      publishPlatformEvent('tiktok:share', 'quizStudio', evt);
    });

    conn.on('member', (d) => {
      callbacks.onSocial({
        type: 'join',
        userId: String(d.userId || d.uniqueId || 'anon'),
        username: String(d.uniqueId || 'viewer'),
        isDemo: false,
      });
    });

    conn.on('roomUser', (d) => {
      callbacks.onStatus({ connected: true, viewerCount: Number(d.viewerCount || 0) });
    });

    conn.on('disconnected', () => {
      callbacks.onStatus({ connected: false, error: 'TikTok Live kapcsolat megszakadt.' });
    });

    await conn.connect();
    callbacks.onStatus({ connected: true });
  }

  public async disconnect(): Promise<void> {
    if (this.connection?.disconnect) {
      try {
        await this.connection.disconnect();
      } catch {
        // ignore
      }
    }
    this.connection = null;
  }
}

/** Deterministic Demo / Simulation adapter generating realistic Hungarian TikTok chat & gift events */
export class DemoTikTokConnectorAdapter implements TikTokConnectorAdapter {
  public readonly name = 'demo-simulator';
  private timer: ReturnType<typeof setInterval> | null = null;
  private tickCount = 0;

  private readonly demoPlayers = [
    { userId: 'demo-anna', username: 'anna_hu', displayName: 'Anna' },
    { userId: 'demo-bence', username: 'bence99', displayName: 'Bence' },
    { userId: 'demo-csilla', username: 'csilla_k', displayName: 'Csilla' },
    { userId: 'demo-dávid', username: 'david_live', displayName: 'Dávid' },
  ];

  public async connect(_username: string, callbacks: TikTokAdapterCallbacks): Promise<void> {
    this.tickCount = 0;
    callbacks.onStatus({ connected: true, viewerCount: 42 });
    this.timer = setInterval(() => {
      this.tickCount++;
      const p = this.demoPlayers[this.tickCount % this.demoPlayers.length];
      if (this.tickCount % 7 === 0) {
        callbacks.onGift({
          ...p,
          giftId: '5655',
          giftName: 'Rose',
          repeatCount: 1,
          repeatEnd: true,
          streakId: `demo-streak-${this.tickCount}`,
          coins: 1,
          isDemo: true,
        });
      } else {
        const answers = ['A', 'B', 'C', 'D', 'Igaz', 'Hamis', '1', '2', '3'];
        callbacks.onChat({
          ...p,
          comment: answers[this.tickCount % answers.length],
          isDemo: true,
        });
      }
      if (this.tickCount % 5 === 0) {
        callbacks.onStatus({ connected: true, viewerCount: 38 + (this.tickCount % 25) });
      }
    }, 3500);
  }

  public async disconnect(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
