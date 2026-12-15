import { type MediaArtifact, type ProviderId, type ProviderKeyEntry } from '../../shared/types';
import { appendAuditLog, getState, updateState } from '../state/store';
import { classifyProviderError, selectLeastLoadedKeysForModel } from './smartRouting';
import { GoogleGenAI } from '@google/genai';
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { estimateTokens } from './modelPricing';
import {
  acquireKeySlot,
  activeKeyConcurrency,
  keyCursors,
  keyRpmUsage,
  keyTpmUsage,
  recordKeyUsage,
  releaseKeySlot,
  resolveEffectiveKeySecret,
  updateProviderKeyConfig,
} from './providerKeyPool';
import { __routerOllamaFetch } from './providerTransport';
import { appendRoutedCallLog } from './routedCallLog';

export function selectCloudKeyForMedia(
  provider: ProviderId
): { entry: ProviderKeyEntry; secret: string } | null {
  const state = getState();
  const pool = state.settings.providerKeys[provider] || [];
  const candidates = selectLeastLoadedKeysForModel({
    provider,
    modelId: '',
    keys: pool,
    matrix: state.keyModelMatrix || [],
    concurrencyMap: activeKeyConcurrency,
    rpmUsageMap: keyRpmUsage,
    tpmUsageMap: keyTpmUsage,
    cursor: keyCursors[provider],
  });
  for (const c of candidates) {
    const secret = resolveEffectiveKeySecret(c.key.id);
    if (secret) {
      keyCursors[provider] = (keyCursors[provider] + 1) % Math.max(1, pool.length);
      return { entry: c.key, secret };
    }
  }
  return null;
}

/** Ú4: Real Image Generation via Gemini routed through central router pipeline */
export async function generateImageArtifactWithGemini(params: {
  prompt: string;
  aspectRatio?: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
  agentId?: string;
}): Promise<MediaArtifact> {
  const picked = selectCloudKeyForMedia('gemini');
  if (!picked) {
    throw new Error('Képgeneráláshoz legalább egy aktív, nem kimerült Gemini API kulcs szükséges.');
  }

  const imageModelCandidates = getState().discoveredModels.filter(
    (m) => m.provider === 'gemini' && /image/i.test(m.id)
  );
  const chosenModel = imageModelCandidates[0]?.id || 'gemini-2.5-flash-image';

  const t0 = Date.now();
  acquireKeySlot(picked.entry.id);
  try {
    const ai = new GoogleGenAI({
      apiKey: picked.secret,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const response = await ai.models.generateContent({
      model: chosenModel,
      contents: params.prompt,
      config: {
        responseModalities: ['IMAGE', 'TEXT'],
        imageConfig: {
          aspectRatio: params.aspectRatio || '1:1',
        },
      },
    });

    const candidates = response.candidates || [];
    let mimeType = 'image/png';
    let b64 = '';
    for (const c of candidates) {
      for (const part of c.content?.parts || []) {
        if (part.inlineData?.data) {
          b64 = part.inlineData.data;
          mimeType = part.inlineData.mimeType || 'image/png';
          break;
        }
      }
      if (b64) break;
    }

    if (!b64) {
      throw new Error(
        'A Gemini képgeneráló modell nem adott vissza képadatot (ellenőrizd a jogosultságot vagy promptot).'
      );
    }

    recordKeyUsage('gemini', picked.entry.id, chosenModel, estimateTokens(params.prompt));
    appendRoutedCallLog({
      taskType: 'vision',
      provider: 'gemini',
      modelId: chosenModel,
      keyId: picked.entry.id,
      keyLabel: picked.entry.label,
      maskedKey: picked.entry.maskedKey,
      projectId: picked.entry.projectId,
      agentId: params.agentId,
      switchReason: 'képgenerálás (router)',
      degradedMode: false,
      strictVerificationRequired: false,
      latencyMs: Math.max(1, Date.now() - t0),
      inputTokens: estimateTokens(params.prompt),
      outputTokens: 256,
      costUsd: 0,
      ok: true,
    });

    const artifact: MediaArtifact = {
      id: `art-img-${crypto.randomUUID().slice(0, 8)}`,
      kind: 'image',
      title: params.prompt.slice(0, 64),
      mimeType,
      urlOrContent: `data:${mimeType};base64,${b64}`,
      agentId: params.agentId,
      createdAt: new Date().toISOString(),
    };

    updateState((s) => {
      s.artifacts.unshift(artifact);
      s.artifacts = s.artifacts.slice(0, 50);
    });

    appendAuditLog({
      type: 'action',
      sourceAgentId: params.agentId || 'media-studio',
      sourceAgentName: 'Képstúdió',
      message: `Kép generálva (${chosenModel}): "${params.prompt.slice(0, 60)}"`,
      verifiedExecution: true,
    });

    return artifact;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const classified = classifyProviderError(msg);
    if (classified.kind === 'auth_invalid') {
      updateProviderKeyConfig('gemini', picked.entry.id, { enabled: false });
    }
    appendRoutedCallLog({
      taskType: 'vision',
      provider: 'gemini',
      modelId: chosenModel,
      keyId: picked.entry.id,
      keyLabel: picked.entry.label,
      maskedKey: picked.entry.maskedKey,
      projectId: picked.entry.projectId,
      agentId: params.agentId,
      switchReason: classified.reason,
      degradedMode: false,
      strictVerificationRequired: false,
      latencyMs: Math.max(1, Date.now() - t0),
      inputTokens: estimateTokens(params.prompt),
      outputTokens: 0,
      costUsd: 0,
      ok: false,
      error: msg.slice(0, 180),
    });
    throw err;
  } finally {
    releaseKeySlot(picked.entry.id);
  }
}

/** Ú5: Speech-to-Text via local whisper-cli / whisper binary first, then Gemini audio routed centrally */
export async function transcribeAudioBuffer(params: {
  dataBase64: string;
  mimeType: string;
}): Promise<{ text: string; engine: string }> {
  const buf = Buffer.from(params.dataBase64, 'base64');

  // 1. Probe local whisper binary for zero-cost offline transcription
  for (const bin of ['whisper-cli', 'whisper']) {
    try {
      const which = execFileSync('which', [bin], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      if (which) {
        const ext = params.mimeType.includes('wav')
          ? '.wav'
          : params.mimeType.includes('ogg')
            ? '.ogg'
            : '.webm';
        const tmpFile = path.join(os.tmpdir(), `ns-audio-${Date.now()}${ext}`);
        fs.writeFileSync(tmpFile, buf);
        try {
          const out = spawnSync(which, [tmpFile, '--output_format', 'txt'], {
            encoding: 'utf8',
            timeout: 25000,
          });
          if (out.status === 0 && out.stdout?.trim()) {
            return { text: out.stdout.trim(), engine: `local:${bin}` };
          }
        } finally {
          if (fs.existsSync(tmpFile)) fs.rmSync(tmpFile, { force: true });
        }
      }
    } catch {
      // try next
    }
  }

  // 2. Fallback to Gemini cloud multimodal transcription through router pool
  const picked = selectCloudKeyForMedia('gemini');
  if (!picked) {
    throw new Error(
      'Sem lokális whisper bináris, sem aktív Gemini API kulcs nem érhető el a hangátíráshoz.'
    );
  }
  const audioModelCandidates = getState().discoveredModels.filter(
    (m) => m.provider === 'gemini' && (m.capabilities?.audio || /flash/i.test(m.id))
  );
  const chosenModel = audioModelCandidates[0]?.id || 'gemini-2.5-flash';
  const t0 = Date.now();
  acquireKeySlot(picked.entry.id);
  try {
    const ai = new GoogleGenAI({
      apiKey: picked.secret,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const response = await ai.models.generateContent({
      model: chosenModel,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: 'Írd le pontosan szó szerint a hangfelvételt magyarul vagy az elhangzott nyelven. Csak a szöveget add vissza.',
            },
            { inlineData: { mimeType: params.mimeType || 'audio/webm', data: params.dataBase64 } },
          ],
        },
      ],
    });
    const outText = (response.text || '').trim();
    recordKeyUsage('gemini', picked.entry.id, chosenModel, estimateTokens(outText));
    appendRoutedCallLog({
      taskType: 'audio',
      provider: 'gemini',
      modelId: chosenModel,
      keyId: picked.entry.id,
      keyLabel: picked.entry.label,
      maskedKey: picked.entry.maskedKey,
      projectId: picked.entry.projectId,
      switchReason: 'hangátírás (router)',
      degradedMode: false,
      strictVerificationRequired: false,
      latencyMs: Math.max(1, Date.now() - t0),
      inputTokens: 128,
      outputTokens: estimateTokens(outText),
      costUsd: 0,
      ok: true,
    });
    return {
      text: outText,
      engine: chosenModel,
    };
  } finally {
    releaseKeySlot(picked.entry.id);
  }
}

/** F142: Vision alt-text & image caption strictly centralized inside router.ts (local Ollama vision first, optional cloud fallback) */
export async function describeImageWithVisionRouter(params: {
  imageBase64: string;
  mimeType: string;
  prompt?: string;
  allowCloudFallback?: boolean;
}): Promise<{
  altText: string;
  detailedDescription: string;
  tags: string[];
  engine: string;
  localOnly: boolean;
}> {
  const s = getState();
  const visionPrompt =
    params.prompt?.trim() ||
    'Adj egy rövid magyar akadálymentesítési alt-szöveget (1 mondat), majd 2-3 mondatos részletes leírást és vesszővel elválasztott címkéket a képről.';

  const visionModel = s.settings.ollamaVisionModel?.trim();
  const ollamaEndpoint = (s.settings.ollamaUrl || 'http://127.0.0.1:11434').replace(/\/$/, '');

  // 1. Try local Ollama multimodal vision endpoint when configured
  if (visionModel) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const r = await __routerOllamaFetch(`${ollamaEndpoint}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: visionModel,
          prompt: visionPrompt,
          images: [params.imageBase64],
          stream: false,
        }),
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (r.ok) {
        const d = (await r.json()) as { response?: string };
        const raw = (d.response || '').trim();
        if (raw) {
          const lines = raw
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
          const altText = lines[0]?.slice(0, 140) || raw.slice(0, 140);
          return {
            altText,
            detailedDescription: raw,
            tags: ['helyi-vision', visionModel],
            engine: `ollama:${visionModel}`,
            localOnly: true,
          };
        }
      }
    } catch {
      // fall through cleanly
    }
  }

  // 2. Optional Gemini multimodal fallback strictly via router pool
  if (params.allowCloudFallback) {
    const picked = selectCloudKeyForMedia('gemini');
    if (picked) {
      const chosenModel = 'gemini-2.5-flash';
      acquireKeySlot(picked.entry.id);
      try {
        const ai = new GoogleGenAI({
          apiKey: picked.secret,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const response = await ai.models.generateContent({
          model: chosenModel,
          contents: [
            {
              role: 'user',
              parts: [
                { text: visionPrompt },
                {
                  inlineData: {
                    mimeType: params.mimeType || 'image/png',
                    data: params.imageBase64,
                  },
                },
              ],
            },
          ],
        });
        const raw = (response.text || '').trim();
        if (raw) {
          recordKeyUsage('gemini', picked.entry.id, chosenModel, estimateTokens(raw));
          const firstLine = raw.split(/\r?\n/)[0] || raw;
          return {
            altText: firstLine.slice(0, 140),
            detailedDescription: raw,
            tags: ['gemini-vision', 'multimodal'],
            engine: chosenModel,
            localOnly: false,
          };
        }
      } finally {
        releaseKeySlot(picked.entry.id);
      }
    }
  }

  throw new Error(
    'Sem aktív helyi Ollama vision modell, sem felhős tartalék nem adott képleírást.'
  );
}
