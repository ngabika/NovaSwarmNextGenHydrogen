import { safeFetch } from '../../security/safeFetch';
import type { ApprovalRequest } from '../../../shared/types';
import {
  generateWeeklyTimeCapsule,
  handleUserTurn,
  resolveTargetAgent,
  runNightShiftCycle,
} from '../../agents/engine';
import { buildInlineKeyboardFromConfig } from '../../channels/communicationHubSuite';
import { invokeWithFailover } from '../../providers/router';
import {
  appendAuditLog,
  getAgentTelegramTokenSecret,
  getState,
  getTelegramTokenSecret,
  updateState,
  verifyAuditLogChain,
} from '../../state/store';
import { saveLanDropFile } from '../../infra/batch4PiHardwareAndNet';
import {
  buildProactiveBrief,
  captureCameraSnapshot,
  captureWebScreenshotOrDom,
  printDocumentViaCups,
  readOrWriteGpioPin,
  routeTelegramPhotoIntent,
  runEmailInboxTriage,
  runSelfHealingDaemonTick,
  speakHostSpeakerAnnouncement,
  synthesizeTelegramVoiceOgg,
} from '../../power/autonomySchedulerEngine';
import {
  botOffsets,
  flushTelegramOutbox,
  pollingActive,
  setPollingActive,
  sendTelegramMessage,
  sendTelegramVoice,
  setTelegramReaction,
  syncTelegramBotCommands,
} from './part1';
import { processTelegramInput } from './part2';

const __tgFetch = (u: string | URL, init?: RequestInit) =>
  safeFetch(u, {
    ...(init as any),
    profile: 'fixed-host',
    allowedHosts: ['api.telegram.org'],
    caller: 'telegramBot',
  });

async function downloadTelegramFileBase64(
  token: string,
  fileId: string,
  fallbackMime: string
): Promise<{ dataBase64: string; mimeType: string } | null> {
  try {
    const infoRes = await __tgFetch(
      `https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (!infoRes.ok) return null;
    const infoJson = (await infoRes.json()) as { ok?: boolean; result?: { file_path?: string } };
    const filePath = infoJson.result?.file_path;
    if (!filePath) return null;

    const fileRes = await __tgFetch(`https://api.telegram.org/file/bot${token}/${filePath}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!fileRes.ok) return null;
    const buf = Buffer.from(await fileRes.arrayBuffer());
    const mimeType = filePath.endsWith('.png')
      ? 'image/png'
      : filePath.endsWith('.webp')
        ? 'image/webp'
        : filePath.endsWith('.ogg') || filePath.endsWith('.oga')
          ? 'audio/ogg'
          : filePath.endsWith('.mp3')
            ? 'audio/mpeg'
            : fallbackMime;
    return { dataBase64: buf.toString('base64'), mimeType };
  } catch {
    return null;
  }
}

export function buildTelegramStatusInlineKeyboard() {
  const configured = buildInlineKeyboardFromConfig();
  if (configured.length > 0) return configured;
  return [
    [
      { text: 'Állapot frissítése', callback_data: '/statusz' },
      { text: 'Kanban tábla', callback_data: '/kanban' },
    ],
    [
      { text: 'Éjszakai Műszak', callback_data: '/nightshift' },
      { text: 'Időkapszula', callback_data: '/kapszula' },
    ],
    [
      { text: 'Memória', callback_data: '/memoria' },
      { text: 'Vészleállító', callback_data: '/stop' },
    ],
  ];
}

export function buildApprovalInlineKeyboard(approvalId: string) {
  const shortId = approvalId.slice(0, 8);
  return [
    [
      { text: 'Jóváhagyás', callback_data: `/approve ${shortId}` },
      { text: 'Elutasítás', callback_data: `/elutasit ${shortId}` },
    ],
  ];
}

/** M49: Push destructive approval requests directly to Telegram with 1-tap inline buttons */
export async function notifyApprovalToTelegram(
  req: ApprovalRequest
): Promise<{ sent: boolean; reason?: string }> {
  return sendTelegramMessage(
    `Jóváhagyás szükséges:\n• Művelet: ${req.title}\n• Célpont: ${req.commandOrTarget}\n• Kérte: ${req.requestedBy}\n• ID: ${req.id.slice(0, 8)}`,
    { inlineButtons: buildApprovalInlineKeyboard(req.id) }
  );
}

async function answerTelegramCallbackQuery(
  token: string,
  callbackQueryId: string,
  text?: string
): Promise<void> {
  try {
    await __tgFetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ callback_query_id: callbackQueryId, text: text?.slice(0, 180) }),
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // ignore transient error
  }
}

async function pollSingleBot(botKey: string, token: string, forcedAgentId?: string): Promise<void> {
  const offset = botOffsets.get(botKey) ?? 0;
  try {
    const res = await __tgFetch(
      `https://api.telegram.org/bot${token}/getUpdates?offset=${offset + 1}&timeout=8`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) return;
    const data = (await res.json()) as {
      ok: boolean;
      result?: Array<{
        update_id: number;
        message?: {
          message_id?: number;
          chat: { id: number };
          text?: string;
          caption?: string;
          reply_to_message?: { text?: string; caption?: string };
          photo?: Array<{ file_id: string; width?: number; height?: number }>;
          voice?: { file_id: string; mime_type?: string };
          audio?: { file_id: string; mime_type?: string };
          document?: { file_id: string; file_name?: string; mime_type?: string };
        };
        callback_query?: { id: string; message?: { chat: { id: number } }; data?: string };
      }>;
    };
    for (const upd of data.result || []) {
      botOffsets.set(botKey, Math.max(botOffsets.get(botKey) ?? 0, upd.update_id));
      const chatId = upd.message?.chat?.id ?? upd.callback_query?.message?.chat?.id;
      const chatStr = chatId ? String(chatId) : undefined;
      if (!isTelegramChatAllowed(chatStr)) {
        continue;
      }

      // 1. Telegram Photo (Multimodal Vision + Receipt/Warranty/Error Auto-Classifier)
      if (upd.message?.photo && upd.message.photo.length > 0) {
        const largest = upd.message.photo[upd.message.photo.length - 1];
        const file = await downloadTelegramFileBase64(token, largest.file_id, 'image/jpeg');
        if (file) {
          const state = getState();
          const caption =
            upd.message.caption?.trim() ||
            'Elemezd a mellékelt képet (blokk, garancia, hibaképernyő vagy általános).';
          const addressed = forcedAgentId
            ? (state.agents.find((a) => a.id === forcedAgentId) ?? null)
            : resolveTargetAgent(caption);
          const turn = await handleUserTurn({
            threadId: state.threads[0]?.id || 'thread-main',
            content: caption,
            channel: 'telegram',
            targetAgentId: addressed?.id ?? null,
            attachments: [{ kind: 'image', mimeType: file.mimeType, dataBase64: file.dataBase64 }],
          });
          const routed = routeTelegramPhotoIntent({
            caption,
            aiReplyText: turn.coordinatorReply.content,
          });
          const suffix = routed.autoSavedNote ? `\n\n[${routed.autoSavedNote}]` : '';
          await sendTelegramMessage(
            `[${turn.coordinatorReply.senderName}]: ${turn.coordinatorReply.content}${suffix}`,
            {
              tokenOverride: token,
              chatIdOverride: chatStr,
            }
          );
          continue;
        }
      }

      // 1b. Telegram Document Attachment -> Save to LAN Drop
      if (upd.message?.document?.file_id) {
        const doc = upd.message.document;
        const file = await downloadTelegramFileBase64(
          token,
          doc.file_id,
          doc.mime_type || 'application/octet-stream'
        );
        if (file) {
          const saved = saveLanDropFile(doc.file_name || 'telegram-file.bin', file.dataBase64);
          await sendTelegramMessage(
            `Fájl mentve a LAN Drop tárba: ${saved.fileName} (${Math.round(saved.sizeBytes / 1024)} KB)${upd.message.caption ? `\nMegjegyzés: ${upd.message.caption}` : ''}`,
            { tokenOverride: token, chatIdOverride: chatStr }
          );
          continue;
        }
      }

      // 2. Telegram Voice / Audio Note (STT -> Agent Turn -> Optional Walkie-Talkie Opus Voice Reply)
      const voiceObj = upd.message?.voice || upd.message?.audio;
      if (voiceObj?.file_id) {
        const file = await downloadTelegramFileBase64(
          token,
          voiceObj.file_id,
          voiceObj.mime_type || 'audio/ogg'
        );
        if (file) {
          try {
            const stt = await invokeWithFailover({
              prompt:
                'Írd le pontosan, amit a hangüzenetben hallasz. Csak a tiszta átiratot add vissza.',
              audio: { mimeType: file.mimeType, dataBase64: file.dataBase64 },
              complexity: 'simple',
              bypassCache: true,
            });
            const transcript = stt.text.trim();
            if (transcript) {
              const reply = await processTelegramInput(transcript, forcedAgentId);
              await sendTelegramMessage(`(Hangüzenet: "${transcript}")\n${reply}`, {
                tokenOverride: token,
                chatIdOverride: chatStr,
              });
              if (getState().settings.telegramVoiceReplyEnabled !== false) {
                const tts = synthesizeTelegramVoiceOgg(reply);
                if (tts.ok && tts.oggBuffer) {
                  await sendTelegramVoice(tts.oggBuffer, '', {
                    tokenOverride: token,
                    chatIdOverride: chatStr,
                  });
                }
              }
            } else {
              await sendTelegramMessage('A hangüzenet átírása üres eredményt adott.', {
                tokenOverride: token,
                chatIdOverride: chatStr,
              });
            }
          } catch (err) {
            await sendTelegramMessage(
              `Hangüzenet feldolgozás sikertelen (multimodális audio kulcs szükséges): ${err instanceof Error ? err.message : String(err)}`,
              { tokenOverride: token, chatIdOverride: chatStr }
            );
          }
          continue;
        }
      }

      const incoming = upd.message?.text ?? upd.callback_query?.data;
      if (incoming) {
        if (upd.callback_query?.id) {
          void answerTelegramCallbackQuery(token, upd.callback_query.id, 'Parancs feldolgozva');
        }
        if (upd.message?.message_id && chatStr) {
          void setTelegramReaction(token, chatStr, upd.message.message_id, '👀');
        }
        const replyQuote =
          upd.message?.reply_to_message?.text || upd.message?.reply_to_message?.caption;
        const reply = await processTelegramInput(incoming, forcedAgentId, replyQuote);
        const trimmedCmd = incoming.trim();
        const useInline = getState().settings.telegramInlineButtons !== false;
        const inlineButtons =
          useInline &&
          (trimmedCmd === '/statusz' ||
            trimmedCmd === '/status' ||
            trimmedCmd === '/kanban' ||
            trimmedCmd === '/nightshift')
            ? buildTelegramStatusInlineKeyboard()
            : useInline && !trimmedCmd.startsWith('/')
              ? [
                  [
                    { text: '🔊 Felolvasás', callback_data: '/tts_last' },
                    { text: '📌 Memóriába', callback_data: '/pin_last' },
                  ],
                ]
              : undefined;
        await sendTelegramMessage(reply, {
          tokenOverride: token,
          chatIdOverride: chatStr,
          inlineButtons,
        });
      }
    }
  } catch {
    // transient polling error ignored
  }
}

export function startTelegramPolling(): void {
  if (pollingActive) return;
  setPollingActive(true);

  const poll = async () => {
    if (!pollingActive) return;
    const state = getState();

    if (!state.settings.killSwitchActive) {
      const mainToken = getTelegramTokenSecret();
      if (state.settings.telegramEnabled && mainToken) {
        void syncTelegramBotCommands(mainToken);
        void flushTelegramOutbox();
        await pollSingleBot('main', mainToken);
      }

      // Poll each agent's own dedicated Telegram Bot independently
      for (const ag of state.agents) {
        if (!ag.active || ag.isSupervisor || !ag.telegramBotEnabled || !ag.telegramHasToken)
          continue;
        const agToken = getAgentTelegramTokenSecret(ag.id);
        if (agToken && agToken !== mainToken) {
          await pollSingleBot(ag.id, agToken, ag.id);
        }
      }
    }

    if (pollingActive) {
      setTimeout(poll, 4000);
    }
  };

  setTimeout(poll, 2000);
}

/** Fail-closed Telegram chat ID allowlist check: denies all incoming updates when allowlist & primary chatId are empty */
export function isTelegramChatAllowed(chatId?: string | number): boolean {
  const s = getState().settings;
  const allow = (s.telegramAllowedChatIds || []).map((id) => String(id).trim()).filter(Boolean);
  const primary = (s.telegramChatId || '').trim();
  const effective = allow.length > 0 ? allow : primary ? [primary] : [];
  if (effective.length === 0 || chatId === undefined || chatId === null) {
    return false;
  }
  return effective.includes(String(chatId).trim());
}

export function stopTelegramPolling(): void {
  setPollingActive(false);
}
