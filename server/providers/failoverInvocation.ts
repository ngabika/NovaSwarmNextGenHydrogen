import { type ProviderId, type QueuedRequestSummary } from '../../shared/types';
import { appendAuditLog, getState, updateState } from '../state/store';
import { recordProviderSpend } from './budget';
import {
  classifyProviderError,
  classifyTaskType,
  rankModelsForTask,
  selectLeastLoadedKeysForModel,
} from './smartRouting';
import crypto from 'node:crypto';
import { findEarliestReadyAtIso } from './llmQueue';
import { applyContextDiet, classifyModelPricing, estimateTokens } from './modelPricing';
import { buildCompactLocalSystemPrompt, withOllamaMutex } from './ollamaRuntime';
import { defaultCallProvider, selectModelForProvider } from './providerCall';
import type { LlmInvokeRequest, LlmInvokeResult, RouterDependencies } from './providerCall';
import { GuardrailBlockedError, evaluateGuardrails } from './providerGuardrails';
import {
  acquireKeySlot,
  activeKeyConcurrency,
  extractQuotaFromHeaders,
  keyCursors,
  keyRpmUsage,
  keyTpmUsage,
  pendingLlmQueue,
  recordKeyUsage,
  releaseKeySlot,
  resolveEffectiveKeySecret,
  resolveEffectiveOllamaUrl,
} from './providerKeyPool';
import { providerRuntimeState } from './providerTransport';
import {
  MAX_CACHE_ENTRIES,
  computeTrigramFreq,
  findSemanticCacheHit,
  makeCacheKey,
  responseCache,
} from './responseCache';
import { appendRoutedCallLog } from './routedCallLog';

export async function invokeWithFailoverInternal(
  req: LlmInvokeRequest,
  deps: RouterDependencies = {},
  onChunk?: (delta: string) => void,
  fromQueueRetry = false
): Promise<LlmInvokeResult> {
  const state = getState();
  const callProvider = deps.callProvider ?? defaultCallProvider;
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const resolveSecret = deps.resolveSecret ?? resolveEffectiveKeySecret;

  const effectivePreset = req.preset ?? state.settings.defaultPreset ?? 'fast';
  const taskType = classifyTaskType({
    prompt: req.prompt,
    systemInstruction: req.systemInstruction,
    complexity: req.complexity,
    taskType: req.taskType,
    hasImages: Boolean(req.images && req.images.length > 0),
    hasAudio: Boolean(req.audio),
    hasTools: Boolean(req.tools && req.tools.length > 0),
  });

  // Input Guardrails
  const inputGuard = evaluateGuardrails(req.prompt, 'input', state.settings);
  if (!inputGuard.ok) {
    updateState((s) => {
      s.gatewayAnalytics.guardrailsBlocked += 1;
    });
    appendAuditLog({
      type: 'gateway',
      sourceAgentId: req.agentId || 'guardrails',
      sourceAgentName: 'Gateway Guardrail',
      message: `Bemenet blokkolva guardrail szabály alapján: ${inputGuard.blockedRule}`,
      verifiedExecution: true,
    });
    throw new GuardrailBlockedError(
      inputGuard.blockedRule || 'policy',
      `Guardrail blokkolta a kérést (${inputGuard.blockedRule}).`
    );
  }

  // Per-Agent Daily Budget check
  if (req.agentId) {
    const ag = state.agents.find((a) => a.id === req.agentId);
    if (
      ag &&
      ag.dailyBudgetUsd &&
      ag.dailyBudgetUsd > 0 &&
      (ag.dailySpendUsd ?? 0) >= ag.dailyBudgetUsd
    ) {
      throw new Error(
        `Az ágens (${ag.name}) napi költségkerete elérve ($${(ag.dailySpendUsd ?? 0).toFixed(4)} / $${ag.dailyBudgetUsd.toFixed(2)}). Kérj tulajdonosi jóváhagyással keretemelést a Szolgáltatók és költségek / Jóváhagyások panelen.`
      );
    }
  }

  // Enforce Global Daily Cost Limit (Failover to Local Ollama + Exception Alert)
  let forceOllama = state.settings.ollamaOnlyMode;
  if (state.settings.dailyCostLimitEnabled) {
    const ratio = state.settings.dailySpendUsd / Math.max(0.01, state.settings.dailyCostLimitUsd);
    const shouldFallback =
      state.settings.totalAutonomyEnabled ||
      state.settings.dailyCloudCostFallbackToOllama !== false ||
      state.settings.softDowngradeOnBudget;
    if (ratio >= 1.0) {
      if (shouldFallback && !state.settings.ollamaOnlyMode) {
        forceOllama = true;
        appendAuditLog({
          type: 'security',
          sourceAgentId: 'budget-guard',
          sourceAgentName: 'Költséglimit Őr',
          message: `Napi felhő költséglimit elérve ($${state.settings.dailySpendUsd.toFixed(4)} / $${state.settings.dailyCostLimitUsd.toFixed(2)}) — automatikus átállás lokális Ollama-ra.`,
          verifiedExecution: true,
        });
        const budgetAlertKey = `budget-fallback-${state.settings.dailySpendDate}`;
        if (
          !(state.autonomyDecisions || []).some(
            (d) => d.category === 'budget_failover' && d.decision.includes(budgetAlertKey)
          )
        ) {
          try {
            const ta = await import('../security/totalAutonomy');
            ta.recordAutonomyDecision({
              agentId: 'budget-guard',
              category: 'budget_failover',
              decision: `Automatikus átállás lokális Ollama-ra (${budgetAlertKey})`,
              rationale: `Napi felhő költés ($${state.settings.dailySpendUsd.toFixed(4)}) elérte a keretet ($${state.settings.dailyCostLimitUsd.toFixed(2)}).`,
              rejectedAlternatives: ['További fizetős felhős API hívások indítása'],
              outcome: 'applied',
              highImpact: true,
            });
            await ta.notifyExceptionToTelegram(
              `[Költséglimit Failover] Napi felhő keret elérve ($${state.settings.dailySpendUsd.toFixed(4)} / $${state.settings.dailyCostLimitUsd.toFixed(2)}). A rendszer automatikusan helyi Ollama-ra váltott.`,
              true
            );
          } catch {
            // non-fatal alert/log failure
          }
        }
      } else if (!state.settings.ollamaOnlyMode) {
        forceOllama = true;
      }
    } else if (ratio >= 0.85) {
      forceOllama = true;
      const pct = Math.round(ratio * 100);
      appendAuditLog({
        type: 'system',
        sourceAgentId: 'budget-guard',
        sourceAgentName: 'Költséglimit Őr',
        message: `Napi költséglimit közelében (${pct}%) — automatikus átállás lokális Ollama modellre.`,
      });
      const warnKey = `budget-warn-${state.settings.dailySpendDate}`;
      if (
        !(state.autonomyDecisions || []).some(
          (d) => d.category === 'budget_failover' && d.decision.includes(warnKey)
        )
      ) {
        try {
          const ta = await import('../security/totalAutonomy');
          ta.recordAutonomyDecision({
            agentId: 'budget-guard',
            category: 'budget_failover',
            decision: `Költségkeret figyelmeztetés (${warnKey})`,
            rationale: `Napi felhő költés ($${state.settings.dailySpendUsd.toFixed(4)}) elérte a keret ${pct}%-át ($${state.settings.dailyCostLimitUsd.toFixed(2)}).`,
            rejectedAlternatives: ['További fizetős hívás jelzés nélkül'],
            outcome: 'applied',
            highImpact: false,
          });
          await ta.notifyExceptionToTelegram(
            `[Költségkeret Figyelmeztetés] A napi AI költés elérte a keret ${pct}%-át ($${state.settings.dailySpendUsd.toFixed(4)} / $${state.settings.dailyCostLimitUsd.toFixed(2)}, hátralévő: $${Math.max(0, state.settings.dailyCostLimitUsd - state.settings.dailySpendUsd).toFixed(4)}).`,
            true
          );
        } catch {
          // non-fatal alert failure
        }
      }
    }
  }

  const recordProviderHealth = (
    provider: ProviderId,
    ok: boolean,
    latencyMs: number,
    outputTokens = 0,
    ttftMs?: number
  ) => {
    updateState((s) => {
      s.gatewayAnalytics.providerHealth =
        s.gatewayAnalytics.providerHealth ||
        ({} as NonNullable<typeof s.gatewayAnalytics.providerHealth>);
      const curr = s.gatewayAnalytics.providerHealth[provider] || {
        provider,
        totalCalls: 0,
        failedCalls: 0,
        avgLatencyMs: 0,
        lastLatencyMs: null,
        circuitState: 'closed' as const,
      };
      curr.totalCalls += 1;
      if (!ok) {
        curr.failedCalls += 1;
        curr.lastErrorAt = new Date().toISOString();
        curr.circuitState = curr.failedCalls >= 3 ? 'open' : 'half_open';
      } else {
        curr.lastLatencyMs = latencyMs;
        curr.circuitState = 'closed';
        const okCount = Math.max(1, curr.totalCalls - curr.failedCalls);
        curr.avgLatencyMs = Math.round((curr.avgLatencyMs * (okCount - 1) + latencyMs) / okCount);
        if (typeof ttftMs === 'number') {
          curr.avgTtftMs = Math.round(
            ((curr.avgTtftMs ?? ttftMs) * (okCount - 1) + ttftMs) / okCount
          );
        }
        if (outputTokens > 0 && latencyMs > 0) {
          const tps = Number(((outputTokens / latencyMs) * 1000).toFixed(1));
          curr.avgTokensPerSec = Number(
            (((curr.avgTokensPerSec ?? tps) * (okCount - 1) + tps) / okCount).toFixed(1)
          );
        }
      }
      s.gatewayAnalytics.providerHealth[provider] = curr;
    });
  };

  const agentRef = req.agentId ? state.agents.find((a) => a.id === req.agentId) : undefined;
  const effectivePreferredProvider = forceOllama
    ? 'ollama'
    : req.preferredProvider || agentRef?.providerId || undefined;
  const effectivePreferredModel = forceOllama
    ? state.settings.ollamaModel
    : req.preferredModel || agentRef?.modelId || undefined;

  const estimatedPromptTokens =
    estimateTokens(req.prompt) + estimateTokens(req.systemInstruction || '');
  const rankedModels = rankModelsForTask({
    state: forceOllama
      ? { ...state, settings: { ...state.settings, ollamaOnlyMode: true } }
      : state,
    taskType,
    estimatedPromptTokens,
    preferredProvider: effectivePreferredProvider,
    preferredModel: effectivePreferredModel,
    requiresVision: Boolean(req.images && req.images.length > 0),
    requiresAudio: Boolean(req.audio),
    requiresTools: Boolean(req.tools && req.tools.length > 0),
  });

  const allowCache =
    !onChunk &&
    state.settings.responseCacheEnabled &&
    !req.bypassCache &&
    (!req.images || req.images.length === 0) &&
    !req.audio &&
    (!req.tools || req.tools.length === 0);

  const primaryTop = rankedModels[0] || {
    provider: state.settings.primaryProvider,
    modelId: selectModelForProvider(
      state.settings.primaryProvider,
      req.complexity ?? 'simple',
      state,
      req.preferredModel
    ),
  };

  if (allowCache) {
    const cacheKey = makeCacheKey(
      primaryTop.provider,
      primaryTop.modelId,
      req.prompt,
      req.systemInstruction,
      effectivePreset
    );
    const cached = responseCache.get(cacheKey) || findSemanticCacheHit(req.prompt, effectivePreset);
    if (cached && cached.expiresAt > Date.now()) {
      updateState((s) => {
        s.gatewayAnalytics.cacheHits += 1;
        s.gatewayAnalytics.savedUsd = Number(
          (s.gatewayAnalytics.savedUsd + cached.estimatedCostUsd).toFixed(6)
        );
      });
      appendRoutedCallLog({
        taskType,
        provider: cached.provider,
        modelId: cached.model,
        keyId: 'cache-lru',
        keyLabel: 'LRU Cache',
        maskedKey: 'cache',
        agentId: req.agentId,
        switchReason: 'cache találat',
        degradedMode: false,
        strictVerificationRequired: false,
        cached: true,
        latencyMs: 1,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        ok: true,
      });
      return {
        text: cached.text,
        provider: cached.provider,
        model: cached.model,
        keyId: 'cache-lru',
        keyLabel: 'LRU Cache',
        taskType,
        switchReason: 'cache találat',
        degradedMode: false,
        strictVerificationRequired: false,
        costUsd: 0,
        cached: true,
        attempts: [
          { provider: cached.provider, model: cached.model, keyId: 'cache-lru', ok: true },
        ],
      };
    }
    updateState((s) => {
      s.gatewayAnalytics.cacheMisses += 1;
    });
  }

  const attempts: LlmInvokeResult['attempts'] = [];
  const failureSummaries: string[] = [];
  let switchReason = '';
  let sawCloudAttempt = false;

  // Iterate Model 1 (across all its least-loaded available keys) -> Model 2 (across all keys) -> ... -> Local Ollama fallback
  for (let mIdx = 0; mIdx < rankedModels.length; mIdx++) {
    const cand = rankedModels[mIdx];
    const provider = cand.provider;
    const model =
      cand.modelId ||
      selectModelForProvider(provider, req.complexity ?? 'simple', state, req.preferredModel);
    const pricing = classifyModelPricing(model, provider);
    const contextWin =
      provider === 'ollama'
        ? state.settings.ollamaNumCtx || 2048
        : cand.contextWindow || pricing.contextWindow;
    const diet = applyContextDiet(req.prompt, contextWin);

    if (provider === 'ollama') {
      const t0 = Date.now();
      const compactSys = buildCompactLocalSystemPrompt(
        req.systemInstruction,
        Boolean(state.settings.compactLocalPrompt)
      );
      const isDegradedFallback =
        sawCloudAttempt ||
        state.settings.primaryProvider !== 'ollama' ||
        Boolean(
          state.settings.dailyCostLimitEnabled &&
          state.settings.dailySpendUsd >= state.settings.dailyCostLimitUsd
        );
      const strictVerificationRequired = true;
      try {
        const res = await withOllamaMutex(() =>
          callProvider({
            provider: 'ollama',
            model,
            apiKey: '',
            prompt: diet.trimmedPrompt,
            systemInstruction: compactSys,
            ollamaUrl: resolveEffectiveOllamaUrl(state),
            ollamaNumCtx: state.settings.ollamaNumCtx,
            ollamaKeepAlive: state.settings.ollamaKeepAlive,
            preset: effectivePreset,
            images: req.images,
            audio: req.audio,
            tools: req.tools,
            toolChoice: req.toolChoice,
            responseMimeType: req.responseMimeType,
            jsonSchema: req.jsonSchema,
            jsonMode: req.jsonMode,
            maxOutputTokens: req.maxOutputTokens,
            onChunk,
          })
        );
        providerRuntimeState.lastOllamaActivityMs = Date.now();
        const elapsed = Math.max(1, Date.now() - t0);
        recordProviderHealth(
          'ollama',
          true,
          elapsed,
          res.outputTokens ?? estimateTokens(res.text),
          elapsed
        );
        const outGuard = evaluateGuardrails(res.text, 'output', state.settings);
        attempts.push({ provider, model, keyId: 'local-ollama', ok: true });
        const reasonOut =
          switchReason ||
          (isDegradedFallback ? 'felhő kvóta kimerült -> helyi Ollama (degraded)' : cand.reason);
        appendRoutedCallLog({
          taskType,
          provider,
          modelId: model,
          keyId: 'local-ollama',
          keyLabel: 'Helyi Ollama',
          maskedKey: 'local',
          agentId: req.agentId,
          switchReason: reasonOut,
          degradedMode: isDegradedFallback,
          strictVerificationRequired,
          latencyMs: elapsed,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          costUsd: 0,
          ok: true,
        });
        return {
          text: outGuard.sanitizedText,
          provider,
          model,
          keyId: 'local-ollama',
          keyLabel: 'Helyi Ollama',
          taskType,
          switchReason: reasonOut,
          degradedMode: isDegradedFallback,
          strictVerificationRequired,
          costUsd: 0,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          toolCalls: res.toolCalls,
          attempts,
        };
      } catch (err) {
        recordProviderHealth('ollama', false, Math.max(1, Date.now() - t0));
        const msg = err instanceof Error ? err.message : String(err);
        attempts.push({ provider, model, keyId: 'local-ollama', ok: false, error: msg });
        failureSummaries.push(`[ollama]: ${msg}`);
        switchReason = `ollama hiba -> következő jelölt`;
        continue;
      }
    }

    // Cloud provider: iterate least-loaded available keys for THIS model before switching to next model
    const currentSnapshot = getState();
    const pool = currentSnapshot.settings.providerKeys[provider] || [];
    const orderedKeyCandidates = selectLeastLoadedKeysForModel({
      provider,
      modelId: model,
      keys: pool,
      matrix: currentSnapshot.keyModelMatrix || [],
      concurrencyMap: activeKeyConcurrency,
      rpmUsageMap: keyRpmUsage,
      tpmUsageMap: keyTpmUsage,
      cursor: keyCursors[provider],
    });

    if (orderedKeyCandidates.length === 0) {
      if (pool.filter((k) => k.enabled).length === 0) {
        failureSummaries.push(`[${provider}]: nincs konfigurált aktív API kulcs`);
      } else {
        failureSummaries.push(
          `[${provider}/${model || 'auto'}]: minden kulcs pihenőn / napi limiten`
        );
      }
      continue;
    }

    keyCursors[provider] = (keyCursors[provider] + 1) % Math.max(1, pool.length);

    for (const keyCand of orderedKeyCandidates) {
      const secret = resolveSecret(keyCand.key.id);
      if (!secret) continue;
      if (!acquireKeySlot(keyCand.key.id)) {
        switchReason = `${keyCand.key.label} párhuzamossági sor teli`;
        continue;
      }

      sawCloudAttempt = true;
      let maxRetries5xx = 2;
      let attempt5xx = 0;

      try {
        while (true) {
          const t0 = Date.now();
          try {
            const callStartReason =
              keyCand.preemptivelyThrottled && orderedKeyCandidates.length > 1
                ? 'előrelátó teherelosztás (>=80% RPM/TPM)'
                : switchReason || cand.reason;

            const res = await callProvider({
              provider,
              model,
              apiKey: secret,
              prompt: diet.trimmedPrompt,
              systemInstruction: req.systemInstruction,
              ollamaUrl: currentSnapshot.settings.ollamaUrl,
              preset: effectivePreset,
              images: req.images,
              audio: req.audio,
              tools: req.tools,
              toolChoice: req.toolChoice,
              responseMimeType: req.responseMimeType,
              jsonSchema: req.jsonSchema,
              jsonMode: req.jsonMode,
              maxOutputTokens: req.maxOutputTokens,
              onChunk,
            });

            const latencyMs = Math.max(1, Date.now() - t0);
            recordProviderHealth(provider, true, latencyMs, res.outputTokens, latencyMs);
            recordKeyUsage(
              provider,
              keyCand.key.id,
              model,
              (res.inputTokens || 0) + (res.outputTokens || 0)
            );

            const outGuard = evaluateGuardrails(res.text, 'output', currentSnapshot.settings);
            const costUsd = Number(
              (
                (res.inputTokens / 1_000_000) * (cand.inputCostPer1M || pricing.inputCostPer1M) +
                (res.outputTokens / 1_000_000) * (cand.outputCostPer1M || pricing.outputCostPer1M)
              ).toFixed(6)
            );

            recordProviderSpend(provider, costUsd);
            updateState((s) => {
              s.settings.dailySpendUsd = Number((s.settings.dailySpendUsd + costUsd).toFixed(6));
              s.gatewayAnalytics.spendByProvider[provider] = Number(
                ((s.gatewayAnalytics.spendByProvider[provider] ?? 0) + costUsd).toFixed(6)
              );
              s.gatewayAnalytics.spendByModel[model || 'auto'] = Number(
                ((s.gatewayAnalytics.spendByModel[model || 'auto'] ?? 0) + costUsd).toFixed(6)
              );
              if (req.agentId) {
                const ag = s.agents.find((a) => a.id === req.agentId);
                if (ag) ag.dailySpendUsd = Number(((ag.dailySpendUsd ?? 0) + costUsd).toFixed(6));
              }
              const keyRef = s.settings.providerKeys[provider].find((k) => k.id === keyCand.key.id);
              if (keyRef) {
                keyRef.lastUsedAt = new Date().toISOString();
                keyRef.lastError = undefined;
                keyRef.cooldownUntil = undefined;
              }
              if (res.headers) {
                s.quotas[provider] = extractQuotaFromHeaders(provider, res.headers);
              }
              const mat = s.keyModelMatrix?.find(
                (m) => m.keyId === keyCand.key.id && m.modelId === model
              );
              if (mat) {
                mat.status = 'available';
                mat.cooldownUntil = undefined;
                mat.reason = undefined;
                mat.successCount = (mat.successCount || 0) + 1;
                mat.avgLatencyMs =
                  mat.avgLatencyMs > 0
                    ? Math.round(mat.avgLatencyMs * 0.7 + latencyMs * 0.3)
                    : latencyMs;
              }
            });

            if (allowCache && (!res.toolCalls || res.toolCalls.length === 0)) {
              if (responseCache.size >= MAX_CACHE_ENTRIES) {
                const firstKey = responseCache.keys().next().value;
                if (firstKey) responseCache.delete(firstKey);
              }
              const cacheKey = makeCacheKey(
                primaryTop.provider,
                primaryTop.modelId,
                req.prompt,
                req.systemInstruction,
                effectivePreset
              );
              const normPrompt = (req.prompt || '').trim().replace(/\s+/g, ' ').toLowerCase();
              responseCache.set(cacheKey, {
                text: outGuard.sanitizedText,
                provider,
                model,
                estimatedCostUsd: costUsd,
                expiresAt:
                  Date.now() + Math.max(10, currentSnapshot.settings.responseCacheTtlSec) * 1000,
                normPrompt,
                trigrams: computeTrigramFreq(normPrompt),
                preset: effectivePreset,
                hits: 0,
              });
            }

            attempts.push({ provider, model, keyId: keyCand.key.id, ok: true });
            appendRoutedCallLog({
              taskType,
              provider,
              modelId: model,
              keyId: keyCand.key.id,
              keyLabel: keyCand.key.label,
              maskedKey: keyCand.key.maskedKey,
              projectId: keyCand.key.projectId,
              agentId: req.agentId,
              switchReason: callStartReason,
              degradedMode: false,
              strictVerificationRequired: false,
              latencyMs,
              inputTokens: res.inputTokens,
              outputTokens: res.outputTokens,
              costUsd,
              ok: true,
            });

            return {
              text: outGuard.sanitizedText,
              provider,
              model,
              keyId: keyCand.key.id,
              keyLabel: keyCand.key.label,
              maskedKey: keyCand.key.maskedKey,
              taskType,
              switchReason: callStartReason,
              degradedMode: false,
              strictVerificationRequired: false,
              costUsd,
              inputTokens: res.inputTokens,
              outputTokens: res.outputTokens,
              toolCalls: res.toolCalls,
              attempts,
            };
          } catch (err) {
            const elapsed = Math.max(1, Date.now() - t0);
            const msg = err instanceof Error ? err.message : String(err);
            const maybeStatus = (err as { status?: number })?.status;
            const maybeHeaders = (err as { headers?: Headers | Record<string, string> })?.headers;
            const classified = classifyProviderError(msg, maybeStatus, maybeHeaders);

            if (classified.kind === 'transient_5xx' && attempt5xx < maxRetries5xx) {
              attempt5xx += 1;
              await sleep(250 * attempt5xx);
              continue;
            }

            recordProviderHealth(provider, false, elapsed);

            if (classified.kind === 'auth_invalid') {
              updateState((s) => {
                const keyRef = s.settings.providerKeys[provider].find(
                  (k) => k.id === keyCand.key.id
                );
                if (keyRef) {
                  keyRef.enabled = false;
                  keyRef.failureCount += 1;
                  keyRef.lastError = msg;
                  keyRef.disabledReason = classified.reason;
                }
                for (const m of s.keyModelMatrix || []) {
                  if (m.keyId === keyCand.key.id) {
                    m.status = 'disabled_invalid';
                    m.reason = classified.reason;
                    m.failureCount = (m.failureCount || 0) + 1;
                  }
                }
              });
              appendAuditLog({
                type: 'security',
                sourceAgentId: 'smart-router',
                sourceAgentName: 'AI Router',
                message: `Hibás kulcs automatikusan letiltva: ${provider}/${keyCand.key.label} (${keyCand.key.maskedKey}) — ${classified.reason}`,
                verifiedExecution: true,
              });
              void import('../telegram/bot')
                .then((tg) =>
                  tg.sendTelegramMessage(
                    `🔑 API kulcs automatikusan letiltva (${provider}/${keyCand.key.label} · ${keyCand.key.maskedKey}): ${classified.reason}`
                  )
                )
                .catch(() => {});
              switchReason = `${keyCand.key.label} 401/403 letiltva -> következő kulcs`;
            } else if (classified.kind === 'model_unavailable') {
              const untilIso = new Date(Date.now() + classified.retryAfterMs).toISOString();
              updateState((s) => {
                const keyRef = s.settings.providerKeys[provider].find(
                  (k) => k.id === keyCand.key.id
                );
                if (keyRef) {
                  keyRef.lastError = msg;
                }
                const mat = s.keyModelMatrix?.find(
                  (m) => m.keyId === keyCand.key.id && m.modelId === model
                );
                if (mat) {
                  mat.status = 'rpm_cooldown';
                  mat.cooldownUntil = untilIso;
                  mat.reason = classified.reason;
                  mat.failureCount = (mat.failureCount || 0) + 1;
                }
              });
              switchReason = `${model} nem elérhető (kulcs aktív marad) -> következő modell`;
            } else if (classified.kind === 'daily_exhausted') {
              const resetIso =
                classified.resetAtIso || new Date(Date.now() + 3_600_000).toISOString();
              updateState((s) => {
                const keyRef = s.settings.providerKeys[provider].find(
                  (k) => k.id === keyCand.key.id
                );
                if (keyRef) {
                  keyRef.failureCount += 1;
                  keyRef.lastError = msg;
                }
                const matEntries = (s.keyModelMatrix || []).filter(
                  (m) => m.keyId === keyCand.key.id
                );
                const mat = matEntries.find((m) => m.modelId === model);
                if (mat) {
                  mat.status = 'daily_exhausted';
                  mat.resetAt = resetIso;
                  mat.reason = classified.reason;
                  mat.failureCount = (mat.failureCount || 0) + 1;
                }
                if (
                  matEntries.length === 0 ||
                  matEntries.every((m) => m.status === 'daily_exhausted')
                ) {
                  if (keyRef) keyRef.dailyExhaustedUntil = resetIso;
                }
              });
              switchReason = `${keyCand.key.label} napi kvóta kimerült -> váltás`;
            } else if (classified.kind === 'rpm_cooldown') {
              const untilIso = new Date(Date.now() + classified.retryAfterMs).toISOString();
              updateState((s) => {
                const keyRef = s.settings.providerKeys[provider].find(
                  (k) => k.id === keyCand.key.id
                );
                if (keyRef) {
                  keyRef.failureCount += 1;
                  keyRef.lastError = msg;
                  keyRef.cooldownUntil = untilIso;
                }
                const mat = s.keyModelMatrix?.find(
                  (m) => m.keyId === keyCand.key.id && m.modelId === model
                );
                if (mat) {
                  mat.status = 'rpm_cooldown';
                  mat.cooldownUntil = untilIso;
                  mat.reason = classified.reason;
                  mat.failureCount = (mat.failureCount || 0) + 1;
                }
              });
              switchReason = `${keyCand.key.label} (${classified.reason}) -> váltás`;
            } else if (classified.kind === 'transient_5xx') {
              updateState((s) => {
                const keyRef = s.settings.providerKeys[provider].find(
                  (k) => k.id === keyCand.key.id
                );
                if (keyRef) {
                  keyRef.failureCount += 1;
                  keyRef.lastError = msg;
                }
              });
              switchReason = `${keyCand.key.label} 5xx átmeneti hiba -> következő`;
            } else {
              updateState((s) => {
                const keyRef = s.settings.providerKeys[provider].find(
                  (k) => k.id === keyCand.key.id
                );
                if (keyRef) {
                  keyRef.failureCount += 1;
                  keyRef.lastError = msg;
                }
              });
              switchReason = `${keyCand.key.label} hiba -> váltás`;
            }

            attempts.push({ provider, model, keyId: keyCand.key.id, ok: false, error: msg });
            failureSummaries.push(`[${provider}/${keyCand.key.label}]: ${msg}`);
            break;
          }
        }
      } finally {
        releaseKeySlot(keyCand.key.id);
      }
    }
  }

  // All models, keys & local Ollama exhausted -> Enqueue cleanly instead of throwing unhandled exception!
  const latestState = getState();
  const readyAtIso = findEarliestReadyAtIso(latestState);
  const errorSummary =
    failureSummaries.join(' | ') || 'Minden elérhető AI modell és kulcs ideiglenesen kimerült.';
  const queueId = `llmq-${crypto.randomUUID().slice(0, 8)}`;

  if (!fromQueueRetry) {
    const queueSummary: QueuedRequestSummary = {
      id: queueId,
      taskType,
      promptPreview: req.prompt.slice(0, 120),
      agentId: req.agentId,
      createdAt: new Date().toISOString(),
      readyAt: readyAtIso,
      attempts: attempts.length,
      status: 'queued',
      lastReason: errorSummary.slice(0, 220),
    };
    pendingLlmQueue.push({ summary: queueSummary, req });
    if (pendingLlmQueue.length > 50) pendingLlmQueue.shift();

    updateState((s) => {
      s.queuedLlmRequests = s.queuedLlmRequests || [];
      s.queuedLlmRequests.unshift(queueSummary);
      s.queuedLlmRequests = s.queuedLlmRequests.slice(0, 50);
    });

    appendAuditLog({
      type: 'system',
      sourceAgentId: req.agentId || 'smart-router',
      sourceAgentName: 'AI Router Sor',
      message: `Minden modell és kulcs kimerült; kérés várólistára téve (${queueId}, becsült folytatás: ${readyAtIso}).`,
      verifiedExecution: true,
    });

    if (Date.now() - providerRuntimeState.lastQueueTelegramAlertMs > 300_000) {
      providerRuntimeState.lastQueueTelegramAlertMs = Date.now();
      void import('../telegram/bot')
        .then((tg) =>
          tg.sendTelegramMessage(
            `⏳ [AI Router Várólista] Minden felhő-kulcs és helyi Ollama átmenetileg kimerült. Kérés sorba állítva (${queueId}), automatikus folytatás amint felszabadul a keret (${new Date(readyAtIso).toLocaleTimeString('hu-HU')}).`
          )
        )
        .catch(() => {});
    }
  }

  appendRoutedCallLog({
    taskType,
    provider: primaryTop.provider,
    modelId: primaryTop.modelId || 'queued',
    keyId: 'queue',
    keyLabel: 'Várólista',
    maskedKey: 'queue',
    agentId: req.agentId,
    switchReason: 'minden jelölt kimerült -> sorba állítva',
    degradedMode: true,
    strictVerificationRequired: true,
    queued: true,
    latencyMs: 1,
    inputTokens: estimateTokens(req.prompt),
    outputTokens: 0,
    costUsd: 0,
    ok: false,
    error: errorSummary.slice(0, 240),
  });

  const queuedText = [
    `⏳ A kérés várólistára került (${queueId}), mert minden felhő API kulcs és a helyi tartalék átmenetileg kimerült.`,
    `Automatikus folytatás amint felszabadul a kvóta (becsült időpont: ${readyAtIso}).`,
    `Próbált csatornák: ${errorSummary}`,
  ].join(' ');

  return {
    text: queuedText,
    provider: primaryTop.provider,
    model: primaryTop.modelId || 'queued',
    keyId: 'queue',
    keyLabel: 'Várólista',
    taskType,
    switchReason: 'minden csatorna kimerült -> sorba állítva',
    degradedMode: true,
    strictVerificationRequired: true,
    queued: true,
    queueId,
    errorSummary,
    costUsd: 0,
    inputTokens: estimateTokens(req.prompt),
    outputTokens: 0,
    attempts,
  };
}
