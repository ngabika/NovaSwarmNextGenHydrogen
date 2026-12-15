import {
  type Agent,
  type ExecutionPreset,
  type SessionIsolationMode,
  type ToolExecutionStep,
} from '../../shared/types';
import { applyIdentifierMasking, ensureSampleLabel } from '../memory/preferences';
import {
  type InlineMediaInput,
  type RouterDependencies,
  invokeStreamWithFailover,
  invokeWithFailover,
  reportModelVerificationOutcome,
} from '../providers/router';
import { appendAuditLog, getState } from '../state/store';
import {
  buildRefinementPrompt,
  classifyIntent,
  fixTranslationOutput,
  stripEngineeringFooter,
} from './intentResponse';
import { executeAgentTool, parseAllToolCallsFromResponse, stripToolCallTags } from './tools';
import {
  buildDynamicAgentSystemPrompt,
  isSuspiciousOrTemplateResponse,
  obsBlocksText,
} from './agentPrompting';

export function resolveTargetAgent(prompt: string, explicitAgentId?: string | null): Agent | null {
  const state = getState();
  const userAgents = state.agents.filter((a) => !a.isSupervisor && a.active);
  if (userAgents.length === 0) return null;

  if (explicitAgentId) {
    const found = userAgents.find((a) => a.id === explicitAgentId);
    if (found) return found;
  }

  const lower = prompt.toLowerCase();
  for (const agent of userAgents) {
    const nameLower = agent.name.toLowerCase();
    if (
      lower.startsWith(`@${nameLower}`) ||
      lower.startsWith(`${nameLower}:`) ||
      lower.includes(`@${nameLower}`)
    ) {
      return agent;
    }
  }

  return userAgents.find((a) => a.parentAgentId === null) || userAgents[0];
}

/**
 * Multi-step bounded tool-calling loop with parallel tool execution (M2 & M3),
 * execution presets (M4), and optional streaming delta callback (M1).
 */
export async function runAgentWithTools(params: {
  agent: Agent;
  prompt: string;
  complexity: 'simple' | 'complex';
  preset?: ExecutionPreset;
  isolationMode: SessionIsolationMode;
  images?: InlineMediaInput[];
  maxSteps?: number;
  onStreamDelta?: (delta: string) => void;
  routerDeps?: RouterDependencies;
}): Promise<{
  text: string;
  model: string;
  provider: Agent['providerId'];
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  toolTrace: ToolExecutionStep[];
  artifactIds: string[];
  degradedMode?: boolean;
}> {
  const startedAt = Date.now();
  const state = getState();
  const systemInstruction = buildDynamicAgentSystemPrompt(
    params.agent,
    params.isolationMode,
    params.prompt
  );
  const maxSteps = Math.max(1, Math.min(20, params.maxSteps ?? state.settings.maxToolSteps ?? 12));
  const preset = params.preset ?? state.settings.defaultPreset ?? 'fast';
  const toolTrace: ToolExecutionStep[] = [];
  const artifactIds: string[] = [];
  let runningPrompt = params.prompt || '';
  let totalCost = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let retryCount = 0;
  let qualityRetryUsed = false;
  let toolFormatRetryUsed = false;
  let lastModel = params.agent.modelId;
  let lastProvider = params.agent.providerId;
  let hasUntrustedContext = runningPrompt.includes('[NEM MEGBÍZHATÓ KÜLSŐ TARTALOM]');

  const stateMessages = getState().messages;
  const previousAgentReply = [...stateMessages]
    .reverse()
    .find((m) => m.senderId === params.agent.id && m.content)?.content;

  for (let step = 0; step < maxSteps; step++) {
    const invokeReq = {
      prompt: runningPrompt,
      systemInstruction,
      complexity: preset === 'deep' ? ('complex' as const) : params.complexity,
      preset,
      preferredProvider: params.agent.providerId,
      preferredModel: params.agent.modelId,
      agentId: params.agent.id,
      images: step === 0 ? params.images : undefined,
      bypassCache: toolTrace.length > 0 || Boolean(params.images?.length) || qualityRetryUsed,
    };

    const res = params.onStreamDelta
      ? await invokeStreamWithFailover(invokeReq, params.onStreamDelta, params.routerDeps)
      : await invokeWithFailover(invokeReq, params.routerDeps);

    totalCost = Number((totalCost + res.costUsd).toFixed(6));
    totalInputTokens += res.inputTokens ?? 0;
    totalOutputTokens += res.outputTokens ?? 0;
    lastModel = res.model;
    lastProvider = res.provider;

    const calls = parseAllToolCallsFromResponse(res.text);
    if (calls.length === 0) {
      let finalText = stripToolCallTags(res.text);
      if (!finalText && /<tool_call>/i.test(res.text)) {
        // Fix 26a: one automatic retry asking for corrected tool-call format
        // instead of rejecting the whole turn without an answer.
        if (!toolFormatRetryUsed && step + 1 < maxSteps && !res.queued) {
          toolFormatRetryUsed = true;
          appendAuditLog({
            type: 'supervisor',
            sourceAgentId: params.agent.id,
            sourceAgentName: params.agent.name,
            message:
              'Hibás formátumú eszközhívás: automatikus újrapróbálás javított formátum kérésével (max egyszer).',
            verifiedExecution: true,
          });
          runningPrompt = buildRefinementPrompt({
            originalPrompt: params.prompt,
            toolObservations: obsBlocksText(toolTrace),
            instruction:
              'Az előző eszközhívásod formátuma hibás volt és nem tudtam végrehajtani. Ismételd meg pontosan ebben a formátumban, érvényes JSON-nal: <tool_call>{"name":"eszköz_neve","args":{...}}</tool_call> — vagy ha nincs szükség eszközre, válaszolj szöveggel.',
          });
          continue;
        }
        finalText =
          'Az eszközhívás formátuma többszöri javítási kísérlet után sem volt végrehajtható, ezért ezt a lépést nem tudtam elvégezni. A kérésedet megértettem; próbáld meg újra, vagy fogalmazd át rövidebben.';
      }
      // Fix 9/24 post-processing: no engineering footer on everyday answers,
      // translation output corrected and footer-free.
      finalText =
        classifyIntent(params.prompt) === 'translation'
          ? fixTranslationOutput(finalText, params.prompt)
          : stripEngineeringFooter(
              finalText,
              params.prompt,
              toolTrace.map((t) => t.tool)
            );
      if (
        !res.queued &&
        !qualityRetryUsed &&
        step + 1 < maxSteps &&
        isSuspiciousOrTemplateResponse(finalText, previousAgentReply, params.prompt)
      ) {
        qualityRetryUsed = true;
        appendAuditLog({
          type: 'supervisor',
          sourceAgentId: params.agent.id,
          sourceAgentName: params.agent.name,
          message:
            'Minőségi újrapróbálás (max egyszer): előző válasz üres/ismétlődő/sablonos/témaelhagyó volt, eredeti kontextussal újrapróbálva.',
          verifiedExecution: true,
        });
        runningPrompt = buildRefinementPrompt({
          originalPrompt: params.prompt,
          previousReply: finalText,
          toolObservations: obsBlocksText(toolTrace),
          instruction:
            'Az előző válasz üres, gyanúsan rövid, sablonos, ismétlődő vagy nem a kérdésre felelt. Tartsd meg az eredeti kérdést és kontextust, szükség esetén használd a memory_search / budget_status / morning_brief_status / github_ci_status eszközt, és adj új, érdemi, rövid, konkrét választ ugyanarra a kérdésre!',
        });
        continue;
      }
      if (!res.queued) {
        const hasToolProof = toolTrace.some((t) => t.ok);
        const claimRe =
          /\b(telepítettem|lefuttattam|létrehoztam a fájlt|módosítottam a rendszert|installed|executed command|created file)\b/i;
        const suspiciousDegradedClaim = Boolean(
          res.strictVerificationRequired && claimRe.test(finalText) && !hasToolProof
        );
        const verificationPassed = finalText.trim().length > 0 && !suspiciousDegradedClaim;
        reportModelVerificationOutcome(lastProvider, lastModel, res.keyId, verificationPassed);
        if (res.degradedMode) {
          appendAuditLog({
            type: 'supervisor',
            sourceAgentId: params.agent.id,
            sourceAgentName: params.agent.name,
            message: `Szigorú verifikáció (helyi Ollama tartalék / degraded mód, modell: ${lastModel}): ${verificationPassed ? 'ÁTMENT' : 'FIGYELMEZTETÉS (igazolatlan műveleti állítás)'}`,
            verifiedExecution: true,
          });
          if (suspiciousDegradedClaim) {
            finalText +=
              '\n\n[Szigorú Degraded Verifikáció]: A tartalék lokális modell végrehajtásra utaló állítást tett eszköz-igazolás nélkül — operátori/eszköz ellenőrzés ajánlott.';
          }
        }
      }
      finalText = applyIdentifierMasking(
        ensureSampleLabel(finalText, params.prompt || ''),
        params.prompt || ''
      );
      return {
        text: finalText,
        model: lastModel,
        provider: lastProvider,
        costUsd: totalCost,
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        latencyMs: Date.now() - startedAt,
        toolTrace,
        artifactIds,
        degradedMode: Boolean(res.degradedMode),
      };
    }

    const stepStartedWithUntrusted = hasUntrustedContext;
    // Függő láncok (pl. kanban_create -> kanban_move -> kanban_list) sorban
    // futnak, hogy minden lépés az előző friss állapotát lássa; független
    // hívások továbbra is párhuzamosak.
    const dependentTools = new Set([
      'kanban_create',
      'kanban_move',
      'kanban_list',
      'memory_save',
      'schedule_reminder',
    ]);
    const runCall = (c: (typeof calls)[number], argsOverride?: Record<string, unknown>) =>
      executeAgentTool({
        agent: params.agent,
        toolName: c.name,
        args: argsOverride || c.args,
        isolationMode: params.isolationMode,
        hasUntrustedContext: stepStartedWithUntrusted,
      });
    let outcomes: Awaited<ReturnType<typeof executeAgentTool>>[];
    if (calls.some((c) => dependentTools.has(c.name))) {
      outcomes = [];
      let lastCreatedCardId = '';
      for (const c of calls) {
        let args = c.args;
        if (c.name === 'kanban_move' && lastCreatedCardId) {
          const ref = String(args.cardId || args.id || '').trim();
          const isPlaceholder = !ref || /^(cardid|card_id|last|\$last|\{\{.*\}\}|<.*>)$/i.test(ref);
          if (isPlaceholder) args = { ...args, cardId: lastCreatedCardId };
        }
        const outcome = await runCall(c, args);
        if (c.name === 'kanban_create' && outcome.step.ok) {
          const createdId = String((outcome.step.args as Record<string, unknown>)?.cardId || '');
          if (createdId) lastCreatedCardId = createdId;
        }
        outcomes.push(outcome);
      }
    } else {
      outcomes = await Promise.all(calls.map((c) => runCall(c)));
    }

    const obsBlocks: string[] = [];
    let anyFailed = false;
    for (let idx = 0; idx < outcomes.length; idx++) {
      const outcome = outcomes[idx];
      const toolName = calls[idx].name;
      if (
        toolName === 'web_fetch' ||
        toolName === 'web_search' ||
        toolName === 'browser_action' ||
        toolName === 'http_request' ||
        toolName === 'deep_research' ||
        outcome.observation.includes('[NEM MEGBÍZHATÓ KÜLSŐ TARTALOM]')
      ) {
        hasUntrustedContext = true;
      }
      toolTrace.push(outcome.step);
      if (!outcome.step.ok) anyFailed = true;
      if (outcome.createdArtifactId) artifactIds.push(outcome.createdArtifactId);
      obsBlocks.push(
        `[Eszköz hívás #${step + 1}.${idx + 1}: ${calls[idx].name}]\n[Eredmény]:\n${outcome.observation}`
      );
    }

    /** M81: Loop-detection guard — break out if identical failing tool call repeats back-to-back */
    if (toolTrace.length >= 2) {
      const last = toolTrace[toolTrace.length - 1];
      const prev = toolTrace[toolTrace.length - 2];
      if (
        !last.ok &&
        !prev.ok &&
        last.tool === prev.tool &&
        JSON.stringify(last.args) === JSON.stringify(prev.args)
      ) {
        return {
          text: `Eszköz-lánc megszakítva (ismétlődő sikertelen hívás: ${last.tool}). Utolsó visszajelzés: ${last.outputPreview}`,
          model: lastModel,
          provider: lastProvider,
          costUsd: totalCost,
          inputTokens: totalInputTokens,
          outputTokens: totalOutputTokens,
          latencyMs: Date.now() - startedAt,
          toolTrace,
          artifactIds,
        };
      }
    }

    /** Kanban többlépéses lánc: létrehozás után a kért mozgatás/listázás is fusson le. */
    let chainHint = '';
    {
      const doneTools = new Set(toolTrace.filter((t) => t.ok).map((t) => t.tool));
      const promptLower = params.prompt.toLowerCase();
      const wantsMove = /mozgat|mozgasd|in_progress|folyamatban|kész|kesz|done/.test(promptLower);
      const wantsList = /listáz|listaz|lista|mutasd/.test(promptLower);
      if (doneTools.has('kanban_create') && wantsMove && !doneTools.has('kanban_move')) {
        chainHint +=
          '\n\n[Kanban lánc]: A kártya létrejött, de a kért mozgatás még nem történt meg. Hívd a kanban_move eszközt a létrehozáskor kapott cardId-val a kért oszlopba, majd kanban_listtel igazold vissza a végső állapotot! Ha egy lépés elakad, jelezd, melyik és miért.';
      } else if (
        (doneTools.has('kanban_create') || doneTools.has('kanban_move')) &&
        wantsList &&
        !doneTools.has('kanban_list')
      ) {
        chainHint +=
          '\n\n[Kanban lánc]: Hívd a kanban_list eszközt, és a friss lista alapján igazold vissza a kártya aktuális oszlopát!';
      }
    }

    /** M35: Self-healing tool retry injection */
    let healHint = '';
    if (anyFailed && retryCount < 2) {
      retryCount += 1;
      healHint = `\n\n[Öngyógyító Tool Figyelmeztetés (${retryCount}/2)]: Egy vagy több eszköz hívás sikertelen volt. Elemezd a pontos hibaüzenetet, javítsd az argumentumokat vagy útvonalat, és próbáld meg újra vagy válassz alternatív eszközt!`;
    }

    runningPrompt = `${runningPrompt}\n\n${obsBlocks.join('\n\n')}${chainHint}${healHint}\n\nFolytasd a feladatot vagy adj végleges választ a felhasználónak.`;
  }

  return {
    text: `Eszköz-lánc befejezve (${toolTrace.length} lépés végrehajtva).`,
    model: lastModel,
    provider: lastProvider,
    costUsd: totalCost,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    latencyMs: Date.now() - startedAt,
    toolTrace,
    artifactIds,
  };
}

/**
 * Processes an explicit user message (Web UI, Telegram, Discord, Slack, Webhook, Federation)
 * with priority over autonomous tasks, session isolation, PreCompact hook, tool loop, streaming, and delegation.
 */
