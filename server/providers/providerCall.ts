import {
  type ExecutionPreset,
  type NovaSwarmState,
  type ProviderId,
  type TaskType,
} from '../../shared/types';
import {
  buildBedrockAllowedHosts,
  normalizeBedrockModelId,
  parseBedrockKeyAndRegion,
} from './bedrock';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import crypto from 'node:crypto';
import { estimateTokens } from './modelPricing';
import { __routerCloudFetch, __routerOllamaFetch } from './providerTransport';

export interface InlineMediaInput {
  mimeType: string;
  dataBase64: string;
}

export interface OpenAiToolDefinition {
  type: 'function';
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
}

export interface OpenAiToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface LlmInvokeRequest {
  prompt: string;
  systemInstruction?: string;
  complexity?: 'simple' | 'complex';
  taskType?: TaskType;
  preset?: ExecutionPreset;
  preferredProvider?: ProviderId;
  preferredModel?: string;
  agentId?: string;
  bypassCache?: boolean;
  images?: InlineMediaInput[];
  audio?: InlineMediaInput;
  tools?: OpenAiToolDefinition[];
  toolChoice?: unknown;
  responseMimeType?: string;
  jsonSchema?: Record<string, unknown>;
  jsonMode?: boolean;
  /** Per-call output token cap (dreaming run cap, P9). */
  maxOutputTokens?: number;
  /** Per-call cost cap in USD, checked by the caller on the result. */
  maxCostUsd?: number;
}

export interface LlmInvokeResult {
  text: string;
  provider: ProviderId;
  model: string;
  keyId: string;
  keyLabel?: string;
  maskedKey?: string;
  taskType?: TaskType;
  switchReason?: string;
  degradedMode?: boolean;
  strictVerificationRequired?: boolean;
  queued?: boolean;
  queueId?: string;
  errorSummary?: string;
  costUsd: number;
  inputTokens?: number;
  outputTokens?: number;
  cached?: boolean;
  toolCalls?: OpenAiToolCall[];
  attempts: Array<{
    provider: ProviderId;
    model: string;
    keyId: string;
    ok: boolean;
    error?: string;
  }>;
}

export interface ProviderCallParams {
  provider: ProviderId;
  model: string;
  apiKey: string;
  prompt: string;
  systemInstruction?: string;
  ollamaUrl: string;
  ollamaNumCtx?: number;
  ollamaKeepAlive?: string;
  preset?: ExecutionPreset;
  images?: InlineMediaInput[];
  audio?: InlineMediaInput;
  tools?: OpenAiToolDefinition[];
  toolChoice?: unknown;
  responseMimeType?: string;
  jsonSchema?: Record<string, unknown>;
  jsonMode?: boolean;
  maxOutputTokens?: number;
  onChunk?: (delta: string) => void;
}

export interface ProviderCallOutput {
  text: string;
  inputTokens: number;
  outputTokens: number;
  headers?: Headers;
  toolCalls?: OpenAiToolCall[];
}

export interface RouterDependencies {
  callProvider?: (params: ProviderCallParams) => Promise<ProviderCallOutput>;
  sleep?: (ms: number) => Promise<void>;
  resolveSecret?: (keyId: string) => string;
}

export function selectModelForProvider(
  provider: ProviderId,
  complexity: 'simple' | 'complex',
  state: NovaSwarmState,
  explicitModel?: string
): string {
  if (explicitModel) {
    if (provider === 'gemini' && explicitModel.startsWith('gemini-')) return explicitModel;
    if (provider === 'openai' && /^(gpt-|o1|o3|o4)/.test(explicitModel)) return explicitModel;
    if (provider === 'anthropic' && explicitModel.startsWith('claude-')) return explicitModel;
    if (provider === 'openrouter' && explicitModel.includes('/')) return explicitModel;
    if (
      provider === 'bedrock' &&
      /^(us\.|eu\.|ap\.)?(amazon|anthropic|meta|mistral|cohere|deepseek)\./.test(explicitModel)
    ) {
      return explicitModel;
    }
    if (provider === 'ollama') return explicitModel;
  }
  const manual = state.settings.manualModelPriority[provider];
  if (manual && manual.length > 0) {
    return manual[0];
  }
  if (provider === 'ollama') {
    return state.settings.ollamaModel;
  }
  const providerModels = state.discoveredModels.filter((m) => m.provider === provider);
  if (providerModels.length > 0) {
    if (complexity === 'simple' && state.settings.autoTaskRouting) {
      const freeOrBudget =
        providerModels.find((m) => m.isFree) ||
        providerModels.find((m) => m.tier === 'budget') ||
        providerModels[0];
      return freeOrBudget.id;
    }
    const flagship =
      providerModels.find((m) => m.tier === 'flagship' || m.tier === 'standard') ||
      providerModels[0];
    return flagship.id;
  }

  return '';
}

export async function defaultCallProvider(params: ProviderCallParams): Promise<ProviderCallOutput> {
  const temperature = params.preset === 'precise' ? 0.1 : params.preset === 'deep' ? 0.45 : 0.7;

  if (params.provider === 'gemini') {
    if (!params.model) {
      throw new Error(
        'Nincs felfedezett Gemini modell ehhez a kulcshoz — futtasd a Modellfelderítést!'
      );
    }
    const ai = new GoogleGenAI({
      apiKey: params.apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const parts: Array<Record<string, unknown>> = [{ text: params.prompt }];
    if (params.images) {
      for (const img of params.images) {
        parts.push({ inlineData: { mimeType: img.mimeType, data: img.dataBase64 } });
      }
    }
    if (params.audio) {
      parts.push({
        inlineData: { mimeType: params.audio.mimeType, data: params.audio.dataBase64 },
      });
    }
    const config: Record<string, unknown> = { temperature };
    if (params.systemInstruction) {
      config.systemInstruction = params.systemInstruction;
    }
    if (params.preset === 'deep' && /gemini-(2\.5|3|4)/i.test(params.model)) {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
    } else if (params.preset === 'fast' && /gemini-(2\.5|3|4)/i.test(params.model)) {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }
    if (params.tools && params.tools.length > 0) {
      config.tools = [
        {
          functionDeclarations: params.tools.map((t) => ({
            name: t.function.name,
            description: t.function.description || '',
            parametersJsonSchema: t.function.parameters || { type: 'object', properties: {} },
          })),
        },
      ];
    }
    if (params.responseMimeType || params.jsonMode) {
      config.responseMimeType = params.responseMimeType || 'application/json';
    }
    if (params.jsonSchema) {
      config.responseJsonSchema = params.jsonSchema;
    }

    if (params.onChunk && (!params.tools || params.tools.length === 0)) {
      const stream = await ai.models.generateContentStream({
        model: params.model,
        contents: parts.length === 1 ? params.prompt : [{ role: 'user', parts }],
        config,
      });
      let acc = '';
      for await (const chunk of stream) {
        if (chunk.text) {
          acc += chunk.text;
          params.onChunk(chunk.text);
        }
      }
      return {
        text: acc,
        inputTokens: estimateTokens(params.prompt),
        outputTokens: estimateTokens(acc),
      };
    }

    const response = await ai.models.generateContent({
      model: params.model,
      contents: parts.length === 1 ? params.prompt : [{ role: 'user', parts }],
      config,
    });

    const fnCalls = response.functionCalls?.map((fc, idx) => ({
      id: `call_gem_${crypto.randomUUID().slice(0, 8)}_${idx}`,
      type: 'function' as const,
      function: {
        name: fc.name || 'tool',
        arguments: JSON.stringify(fc.args ?? {}),
      },
    }));

    if (params.onChunk && response.text) {
      params.onChunk(response.text);
    }

    return {
      text: response.text ?? '',
      inputTokens: response.usageMetadata?.promptTokenCount ?? estimateTokens(params.prompt),
      outputTokens:
        response.usageMetadata?.candidatesTokenCount ?? estimateTokens(response.text ?? ''),
      toolCalls: fnCalls && fnCalls.length > 0 ? fnCalls : undefined,
    };
  }

  if (params.provider === 'ollama') {
    const userMsg: Record<string, unknown> = { role: 'user', content: params.prompt };
    if (params.images && params.images.length > 0) {
      userMsg.images = params.images.map((i) => i.dataBase64);
    }
    const useStream = Boolean(params.onChunk && (!params.tools || params.tools.length === 0));
    const res = await __routerOllamaFetch(`${params.ollamaUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: params.model,
        stream: useStream,
        keep_alive: params.ollamaKeepAlive || '5m',
        options: {
          num_ctx: params.ollamaNumCtx || 2048,
          temperature,
        },
        messages: [
          ...(params.systemInstruction
            ? [{ role: 'system', content: params.systemInstruction }]
            : []),
          userMsg,
        ],
        ...(params.jsonMode || params.responseMimeType === 'application/json'
          ? { format: 'json' }
          : {}),
        ...(params.tools && params.tools.length > 0 ? { tools: params.tools } : {}),
      }),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }

    if (useStream && res.body && params.onChunk) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = '';
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const obj = JSON.parse(line) as { message?: { content?: string } };
            if (obj.message?.content) {
              acc += obj.message.content;
              params.onChunk(obj.message.content);
            }
          } catch {
            // partial JSON line
          }
        }
      }
      return {
        text: acc,
        inputTokens: estimateTokens(params.prompt),
        outputTokens: estimateTokens(acc),
        headers: res.headers,
      };
    }

    const data = (await res.json()) as {
      message?: {
        content?: string;
        tool_calls?: Array<{ function?: { name?: string; arguments?: unknown } }>;
      };
      prompt_eval_count?: number;
      eval_count?: number;
    };
    const ollamaCalls = data.message?.tool_calls?.map((tc, idx) => ({
      id: `call_oll_${crypto.randomUUID().slice(0, 8)}_${idx}`,
      type: 'function' as const,
      function: {
        name: tc.function?.name || 'tool',
        arguments:
          typeof tc.function?.arguments === 'string'
            ? tc.function.arguments
            : JSON.stringify(tc.function?.arguments ?? {}),
      },
    }));
    const textOut = data.message?.content ?? '';
    if (params.onChunk && textOut) params.onChunk(textOut);
    return {
      text: textOut,
      inputTokens: data.prompt_eval_count ?? estimateTokens(params.prompt),
      outputTokens: data.eval_count ?? 100,
      headers: res.headers,
      toolCalls: ollamaCalls && ollamaCalls.length > 0 ? ollamaCalls : undefined,
    };
  }

  if (params.provider === 'openrouter' || params.provider === 'openai') {
    if (!params.model) {
      throw new Error(
        `Nincs felfedezett ${params.provider} modell ehhez a kulcshoz — futtasd a Modellfelderítést!`
      );
    }
    const url =
      params.provider === 'openrouter'
        ? 'https://openrouter.ai/api/v1/chat/completions'
        : 'https://api.openai.com/v1/chat/completions';
    const userContent: unknown =
      params.images && params.images.length > 0
        ? [
            { type: 'text', text: params.prompt },
            ...params.images.map((img) => ({
              type: 'image_url',
              image_url: { url: `data:${img.mimeType};base64,${img.dataBase64}` },
            })),
          ]
        : params.prompt;

    const useStream = Boolean(params.onChunk && (!params.tools || params.tools.length === 0));
    const payload: Record<string, unknown> = {
      model: params.model,
      temperature,
      stream: useStream,
      messages: [
        ...(params.systemInstruction
          ? [{ role: 'system', content: params.systemInstruction }]
          : []),
        { role: 'user', content: userContent },
      ],
    };
    if (params.tools && params.tools.length > 0) {
      payload.tools = params.tools;
      if (params.toolChoice !== undefined) {
        payload.tool_choice = params.toolChoice;
      }
    }

    const res = await __routerCloudFetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }

    if (useStream && res.body && params.onChunk) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = '';
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          const clean = line.replace(/^data:\s*/, '').trim();
          if (!clean || clean === '[DONE]') continue;
          try {
            const parsed = JSON.parse(clean) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              acc += delta;
              params.onChunk(delta);
            }
          } catch {
            // partial
          }
        }
      }
      return {
        text: acc,
        inputTokens: estimateTokens(params.prompt),
        outputTokens: estimateTokens(acc),
        headers: res.headers,
      };
    }

    const data = (await res.json()) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: OpenAiToolCall[];
        };
      }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const msg = data.choices?.[0]?.message;
    const textOut = msg?.content ?? '';
    if (params.onChunk && textOut) params.onChunk(textOut);
    return {
      text: textOut,
      inputTokens: data.usage?.prompt_tokens ?? estimateTokens(params.prompt),
      outputTokens: data.usage?.completion_tokens ?? 100,
      headers: res.headers,
      toolCalls: msg?.tool_calls && msg.tool_calls.length > 0 ? msg.tool_calls : undefined,
    };
  }

  if (params.provider === 'bedrock') {
    const rawModelId = params.model || 'amazon.nova-lite-v1:0';
    const { region, apiKey } = parseBedrockKeyAndRegion(params.apiKey);
    const modelId = normalizeBedrockModelId(rawModelId, region);
    const url = `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(modelId)}/converse`;
    const bedrockPayload: Record<string, unknown> = {
      messages: [
        {
          role: 'user',
          content: [{ text: params.prompt }],
        },
      ],
      inferenceConfig: {
        maxTokens: params.maxOutputTokens ?? 2048,
        temperature,
      },
    };
    if (params.systemInstruction) {
      bedrockPayload.system = [{ text: params.systemInstruction }];
    }

    const res = await __routerCloudFetch(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(bedrockPayload),
      },
      buildBedrockAllowedHosts(region)
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }
    const data = (await res.json()) as {
      output?: { message?: { content?: Array<{ text?: string }> } };
      usage?: { inputTokens?: number; outputTokens?: number };
    };
    const textOut = (data.output?.message?.content || [])
      .filter((c) => typeof c.text === 'string')
      .map((c) => c.text)
      .join('\n');
    if (params.onChunk && textOut) params.onChunk(textOut);
    return {
      text: textOut,
      inputTokens: data.usage?.inputTokens ?? estimateTokens(params.prompt),
      outputTokens: data.usage?.outputTokens ?? estimateTokens(textOut),
      headers: res.headers,
    };
  }

  // Anthropic
  if (!params.model) {
    throw new Error(
      'Nincs felfedezett Anthropic modell ehhez a kulcshoz — futtasd a Modellfelderítést!'
    );
  }
  const anthropicContent: unknown =
    params.images && params.images.length > 0
      ? [
          ...params.images.map((img) => ({
            type: 'image',
            source: { type: 'base64', media_type: img.mimeType, data: img.dataBase64 },
          })),
          { type: 'text', text: params.prompt },
        ]
      : params.prompt;

  const anthropicPayload: Record<string, unknown> = {
    model: params.model,
    max_tokens: params.maxOutputTokens ?? 2048,
    temperature,
    system: params.systemInstruction,
    messages: [{ role: 'user', content: anthropicContent }],
  };
  if (params.tools && params.tools.length > 0) {
    anthropicPayload.tools = params.tools.map((t) => ({
      name: t.function.name,
      description: t.function.description || '',
      input_schema: t.function.parameters || { type: 'object', properties: {} },
    }));
  }

  const res = await __routerCloudFetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': params.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(anthropicPayload),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  }
  const data = (await res.json()) as {
    content?: Array<{ type?: string; text?: string; id?: string; name?: string; input?: unknown }>;
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const textOut = (data.content || [])
    .filter((c) => typeof c.text === 'string')
    .map((c) => c.text)
    .join('\n');
  if (params.onChunk && textOut) params.onChunk(textOut);
  const toolUseCalls = (data.content || [])
    .filter((c) => c.type === 'tool_use' && c.name)
    .map((c, idx) => ({
      id: c.id || `call_ant_${idx}`,
      type: 'function' as const,
      function: {
        name: c.name!,
        arguments: JSON.stringify(c.input ?? {}),
      },
    }));

  return {
    text: textOut,
    inputTokens: data.usage?.input_tokens ?? estimateTokens(params.prompt),
    outputTokens: data.usage?.output_tokens ?? 100,
    headers: res.headers,
    toolCalls: toolUseCalls.length > 0 ? toolUseCalls : undefined,
  };
}
