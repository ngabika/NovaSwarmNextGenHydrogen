import { safeFetch } from '../../security/safeFetch';
import crypto from 'node:crypto';
import path from 'node:path';
import {
  appendAuditLog,
  getAgentTelegramTokenSecret,
  getState,
  getTelegramTokenSecret,
  updateState,
  verifyAuditLogChain,
} from '../../state/store';
import { captureQuickItem, isFocusGuardCurrentlyActive } from '../../productivity/agendaSuite';

const __tgFetch = (u: string | URL, init?: RequestInit) =>
  safeFetch(u, {
    ...(init as any),
    profile: 'fixed-host',
    allowedHosts: ['api.telegram.org'],
    caller: 'telegramBot',
  });

export let pollingActive = false;
export function setPollingActive(value: boolean): void {
  pollingActive = value;
}
export const botOffsets = new Map<string, number>();
let commandsSyncedToken: string | null = null;

/** M304: Safe HTML escaping for Telegram HTML parse_mode */
export function escapeTelegramHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** M309: Send transient emoji reaction to acknowledge incoming Telegram messages */
export async function setTelegramReaction(
  token: string,
  chatId: string | number,
  messageId: number,
  emoji = '👀'
): Promise<void> {
  try {
    await __tgFetch(`https://api.telegram.org/bot${token}/setMessageReaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        reaction: [{ type: 'emoji', emoji }],
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // non-fatal on older Telegram clients
  }
}

/** M183: Split long Telegram replies safely without breaking triple-backtick code fences */
export function splitTelegramMessageSafe(text: string, maxLen = 3900): string[] {
  const clean = text.trim();
  if (clean.length <= maxLen) return [clean];

  const chunks: string[] = [];
  let current = '';
  let insideFence = false;

  for (const line of clean.split('\n')) {
    const fenceToggles = (line.match(/```/g) || []).length % 2 === 1;
    if ((current + '\n' + line).length > maxLen && current.length > 0) {
      chunks.push(insideFence ? `${current}\n\`\`\`` : current);
      current = insideFence ? `\`\`\`\n${line}` : line;
    } else {
      current = current ? `${current}\n${line}` : line;
    }
    if (fenceToggles) insideFence = !insideFence;
  }
  if (current) chunks.push(current);
  return chunks;
}

/** M182: Automatically register all Hungarian Telegram bot commands with BotFather API */
export async function syncTelegramBotCommands(token: string): Promise<void> {
  if (!token || commandsSyncedToken === token) return;
  commandsSyncedToken = token;
  try {
    await __tgFetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        commands: [
          { command: 'statusz', description: 'Rendszer állapot, hőmérséklet és költség' },
          { command: 'autopilot', description: 'Autopilot 24/7 főagy összefoglaló' },
          { command: 'mission', description: 'Autonóm küldetés indítása' },
          { command: 'nightshift', description: 'Éjszakai Műszak futtatása' },
          { command: 'top', description: 'CPU, RAM, ZRAM és szenzorok' },
          { command: 'search', description: 'Mindent-Kereső (Omnisearch)' },
          { command: 'bash', description: 'Bash Copilot (magyar -> parancs)' },
          { command: 'vita', description: 'Több-ágenses Pro/Kontra vita' },
          { command: 'behatolo', description: 'Ismeretlen LAN MAC eszközök' },
          { command: 'okmany', description: 'Lejáró garanciák és okmányok' },
          { command: 'arfigyelo', description: 'Webshop árfigyelő állapot' },
          { command: 'recept', description: 'Receptek a kamra készletből' },
          { command: 'xp', description: 'Saját RPG szint és széria' },
          { command: 'hiba', description: 'Automatikus Post-Mortem diagnosztika' },
          { command: 'frissites', description: 'Rendszer és csomagfrissítések' },
          { command: 'lista', description: 'Bevásárlólista / tétel hozzáadás' },
          { command: 'kanban', description: 'Aktív Kanban kártyák' },
          { command: 'screenshot', description: 'Weboldal képernyőkép (/screenshot url)' },
          { command: 'cam', description: 'USB/Pi kamera pillanatkép' },
          { command: 'gpio', description: 'GPIO tüske olvasás/vezérlés' },
          { command: 'brief', description: 'Reggeli/Esti főnöki összefoglaló' },
          { command: 'hwopt', description: 'Hardver-adaptív auto-optimalizálás' },
          { command: 'heal', description: 'Öngyógyító démon & RAM őrszem' },
          { command: 'korkep', description: 'Forenzikus gazdagép folyamat & OOM kórkép' },
          {
            command: 'emlekezteto',
            description: 'Időzített emlékeztető (/emlekezteto 15m szöveg)',
          },
          { command: 'makro', description: '1-kattintásos makró futtatása (/makro takaritas)' },
          { command: 'mesh', description: 'Swarm Mesh GPU/node feladatkiadás' },
          { command: 'dockerfix', description: 'Docker konténer Watchtower önjavítás' },
          { command: 'sebesseg', description: 'LAN őrszem & internet sebességmérés' },
          { command: 'arfolyam', description: 'Élő EUR/USD/HUF árfolyamok' },
          { command: 'mod', description: 'Üzemmód váltás (normal/focus/travel/emergency/chill)' },
          { command: 'lanmap', description: 'Hálózati nyitott portok vizsgálata' },
          { command: 'varlog', description: 'Rendszernapló anomália & OOM kiugrás' },
          { command: 'ha', description: 'Természetes magyar szabály vagy időzítő' },
          { command: 'omni', description: '200+ képességű Omni-katalógus keresése' },
          { command: 'persona', description: 'Aktív szakértő persona váltása' },
          { command: 'kontextus', description: 'Élethelyzet/kontextus profil váltása' },
          { command: 'redteam', description: 'Vakfolt és kockázatelemző kritika' },
          { command: 'szamol', description: 'Statisztika vagy mértékegység-átváltás' },
          { command: 'atalakit', description: 'Szöveg hangnem-átalakító (BLUF/hivatalos)' },
          { command: 'anonimizal', description: 'PII és API kulcs anonimizáló' },
          { command: 'teendok', description: 'Akciópontok kinyerése szövegből' },
          { command: 'v8riport', description: 'Omni vezetői Markdown riport' },
          { command: 'sudo', description: 'Jelszó nélküli sudo (NOPASSWD) ellenőrzése' },
          { command: 'kulcsok', description: 'API kulcsok, mátrix, kvóták és várólista' },
          { command: 'rogzit', description: 'Gyorsrögzítés GTD feladatkánt vagy ötletként' },
          { command: 'todo', description: 'GTD teendő gyors rögzítése' },
          { command: 'otlet', description: 'Ötlet gyors mentése az Ötletládába' },
          { command: 'stop', description: 'Vészleállító (Kill-Switch)' },
        ],
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // non-fatal
  }
}

/** M193: Flush queued offline Telegram messages when connectivity returns */
export async function flushTelegramOutbox(): Promise<number> {
  const s = getState();
  if (!s.settings.telegramEnabled || s.telegramOutbox.length === 0) return 0;
  const token = getTelegramTokenSecret();
  if (!token) return 0;

  let delivered = 0;
  const remaining = [...s.telegramOutbox];
  for (const item of [...s.telegramOutbox]) {
    const res = await sendTelegramMessage(item.text, {
      chatIdOverride: item.chatId,
      skipOutboxQueue: true,
    });
    if (res.sent) {
      delivered += 1;
      const idx = remaining.findIndex((x) => x.id === item.id);
      if (idx >= 0) remaining.splice(idx, 1);
    } else {
      const target = remaining.find((x) => x.id === item.id);
      if (target) {
        target.attempts += 1;
        target.lastError = res.reason;
      }
      break; // Network still unreachable
    }
  }
  if (delivered > 0 || remaining.length !== s.telegramOutbox.length) {
    updateState((draft) => {
      draft.telegramOutbox = remaining.slice(0, 50);
    });
  }
  return delivered;
}

export async function sendTelegramMessage(
  text: string,
  options?: {
    inlineButtons?: Array<Array<{ text: string; callback_data: string }>>;
    tokenOverride?: string;
    chatIdOverride?: string;
    silent?: boolean;
    skipOutboxQueue?: boolean;
  }
): Promise<{ sent: boolean; reason?: string }> {
  const state = getState();
  const token = options?.tokenOverride || getTelegramTokenSecret();
  const chatId = options?.chatIdOverride || state.settings.telegramChatId?.trim();

  if (!token || !chatId || (!options?.tokenOverride && !state.settings.telegramEnabled)) {
    return { sent: false, reason: 'Telegram nincs konfigurálva (token vagy chat ID hiányzik)' };
  }

  const chunks = splitTelegramMessageSafe(text, 3900);
  const hour = new Date().getHours();
  const disableNotification =
    options?.silent ??
    (isFocusGuardCurrentlyActive() ||
      (Boolean(state.settings.telegramSilentNight) && (hour >= 23 || hour < 7)));

  try {
    for (let i = 0; i < chunks.length; i++) {
      const res = await __tgFetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: chunks[i],
          disable_notification: disableNotification,
          reply_markup:
            i === chunks.length - 1 && options?.inlineButtons
              ? { inline_keyboard: options.inlineButtons }
              : undefined,
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        return { sent: false, reason: `HTTP ${res.status}` };
      }
    }
    return { sent: true };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    if (!options?.skipOutboxQueue) {
      updateState((s) => {
        s.telegramOutbox.push({
          id: `tgq-${crypto.randomUUID().slice(0, 8)}`,
          text: text.slice(0, 3900),
          chatId,
          attempts: 1,
          lastError: reason,
          createdAt: new Date().toISOString(),
        });
        s.telegramOutbox = s.telegramOutbox.slice(-50);
      });
    }
    return { sent: false, reason };
  }
}

export async function sendTelegramPhoto(
  imageBuffer: Buffer,
  caption = '',
  options?: { tokenOverride?: string; chatIdOverride?: string }
): Promise<{ sent: boolean; reason?: string }> {
  const state = getState();
  const token = options?.tokenOverride || getTelegramTokenSecret();
  const chatId = options?.chatIdOverride || state.settings.telegramChatId?.trim();
  if (!token || !chatId) return { sent: false, reason: 'Telegram token vagy chat ID hiányzik.' };
  try {
    const form = new FormData();
    form.append('chat_id', chatId);
    if (caption) form.append('caption', caption.slice(0, 1000));
    form.append(
      'photo',
      new Blob([new Uint8Array(imageBuffer)], { type: 'image/png' }),
      'capture.png'
    );
    const res = await __tgFetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(15000),
    });
    return res.ok ? { sent: true } : { sent: false, reason: `HTTP ${res.status}` };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

export async function sendTelegramDocument(
  fileBuffer: Buffer,
  fileName: string,
  caption = '',
  options?: { tokenOverride?: string; chatIdOverride?: string }
): Promise<{ sent: boolean; reason?: string }> {
  const state = getState();
  const token = options?.tokenOverride || getTelegramTokenSecret();
  const chatId = options?.chatIdOverride || state.settings.telegramChatId?.trim();
  if (!token || !chatId) return { sent: false, reason: 'Telegram token vagy chat ID hiányzik.' };
  try {
    const form = new FormData();
    form.append('chat_id', chatId);
    if (caption) form.append('caption', caption.slice(0, 1000));
    form.append(
      'document',
      new Blob([new Uint8Array(fileBuffer)], { type: 'application/octet-stream' }),
      path.basename(fileName) || 'file.bin'
    );
    const res = await __tgFetch(`https://api.telegram.org/bot${token}/sendDocument`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(20000),
    });
    return res.ok ? { sent: true } : { sent: false, reason: `HTTP ${res.status}` };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

export async function sendTelegramVoice(
  oggBuffer: Buffer,
  caption = '',
  options?: { tokenOverride?: string; chatIdOverride?: string }
): Promise<{ sent: boolean; reason?: string }> {
  const state = getState();
  const token = options?.tokenOverride || getTelegramTokenSecret();
  const chatId = options?.chatIdOverride || state.settings.telegramChatId?.trim();
  if (!token || !chatId) return { sent: false, reason: 'Telegram token vagy chat ID hiányzik.' };
  try {
    const form = new FormData();
    form.append('chat_id', chatId);
    if (caption) form.append('caption', caption.slice(0, 1000));
    form.append('voice', new Blob([new Uint8Array(oggBuffer)], { type: 'audio/ogg' }), 'voice.ogg');
    const res = await __tgFetch(`https://api.telegram.org/bot${token}/sendVoice`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(15000),
    });
    return res.ok ? { sent: true } : { sent: false, reason: `HTTP ${res.status}` };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
