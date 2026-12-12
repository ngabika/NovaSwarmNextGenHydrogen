import { safeFetch } from '../security/safeFetch';

const __sf = (u: string | URL, init?: RequestInit) =>
  safeFetch(u, { ...(init as any), profile: 'public', caller: 'agentRolesCollabSuite' });

import crypto from 'node:crypto';
import type {
  Agent,
  AgentDebateSession,
  AgentHandoffProtocolRecord,
  AgentPerformanceCard,
  AgentResponsibilityPermissions,
  AgentRoleTemplate,
  AgentSandboxTestRun,
  AgentTeamTemplate,
  AgentToneProfile,
  CommunityAgentImportRecord,
  ProviderId,
  SanitizedAgentBundle,
} from '../../shared/types';
import { createAgent } from './engine';
import { isCatalogSourceWhitelisted } from '../mcp/manager';
import { invokeWithFailover } from '../providers/router';
import { redactLeakedSecrets, validateSafeOutboundUrlAsync } from '../security/egressAndCrypto';
import { appendAuditLog, getState, updateState } from '../state/store';

function defaultPermissions(): AgentResponsibilityPermissions {
  return {
    memoryRead: true,
    memoryWrite: true,
    webSearch: false,
    mcpCall: false,
    hostExec: false,
    externalWrite: false,
    piiAccess: false,
  };
}

export function listRoleTemplates(): AgentRoleTemplate[] {
  return getState().agentRoleTemplates || [];
}

export function createCustomRoleTemplate(input: {
  key?: string;
  name: string;
  roleTitle: string;
  description?: string;
  defaultSystemPrompt: string;
  recommendedProvider?: ProviderId;
  toneProfileId?: string;
  permissions?: Partial<AgentResponsibilityPermissions>;
}): AgentRoleTemplate {
  const name = input.name.trim();
  const roleTitle = input.roleTitle.trim();
  const prompt = input.defaultSystemPrompt.trim();
  if (!name || !roleTitle || !prompt) {
    throw new Error('A szerepkör sablonhoz név, szerepcím és rendszerutasítás szükséges.');
  }
  const keySlug =
    (input.key || name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .slice(0, 40) || `custom_${crypto.randomUUID().slice(0, 6)}`;

  const tpl: AgentRoleTemplate = {
    id: `roletpl-${crypto.randomUUID().slice(0, 8)}`,
    key: keySlug,
    name,
    roleTitle,
    description: input.description?.trim() || `${roleTitle} egyéni sablon`,
    defaultSystemPrompt: prompt,
    recommendedProvider: input.recommendedProvider || 'gemini',
    toneProfileId: input.toneProfileId || undefined,
    permissions: { ...defaultPermissions(), ...(input.permissions || {}) },
    builtIn: false,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.agentRoleTemplates = [tpl, ...(s.agentRoleTemplates || [])];
  });
  return tpl;
}

/** F231: Instantiate a new agent directly from a role template */
export function instantiateAgentFromRoleTemplate(input: {
  templateIdOrKey: string;
  customName?: string;
  parentAgentId?: string | null;
}): Agent {
  const s = getState();
  const tpl = (s.agentRoleTemplates || []).find(
    (r) => r.id === input.templateIdOrKey || r.key === input.templateIdOrKey
  );
  if (!tpl) {
    throw new Error('A megadott szerepkör sablon nem található.');
  }
  const agent = createAgent({
    name: input.customName?.trim() || tpl.name,
    role: tpl.roleTitle,
    parentAgentId: input.parentAgentId ?? null,
    systemPrompt: tpl.defaultSystemPrompt,
    providerId: tpl.recommendedProvider,
    webSearchEnabled: tpl.permissions.webSearch,
    hostExecutionEnabled: tpl.permissions.hostExec,
  });

  updateState((st) => {
    const target = st.agents.find((a) => a.id === agent.id);
    if (target) {
      target.roleTemplateKey = tpl.key;
      target.toneProfileId = tpl.toneProfileId;
      target.responsibilityMatrix = { ...tpl.permissions };
      target.updatedAt = new Date().toISOString();
    }
  });

  appendAuditLog({
    type: 'system',
    sourceAgentId: agent.id,
    sourceAgentName: agent.name,
    message: `F231 Szerepkör sablonból létrehozva: ${tpl.name} (${tpl.key})`,
    verifiedExecution: true,
  });

  return getState().agents.find((a) => a.id === agent.id) || agent;
}

export function listTeamTemplates(): AgentTeamTemplate[] {
  return getState().agentTeamTemplates || [];
}

/** F232: Spawn all members of a team template in one click */
export function spawnTeamFromTemplate(templateId: string): {
  template: AgentTeamTemplate;
  createdAgents: Agent[];
} {
  const s = getState();
  const tpl = (s.agentTeamTemplates || []).find((t) => t.id === templateId);
  if (!tpl) {
    throw new Error('A kiválasztott csapat-sablon nem található.');
  }

  const createdAgents: Agent[] = [];
  let leadAgentId: string | null = null;

  for (let i = 0; i < tpl.members.length; i += 1) {
    const member = tpl.members[i];
    const existingCount = getState().agents.filter((a) => a.name.startsWith(member.name)).length;
    const uniqueName = existingCount > 0 ? `${member.name} #${existingCount + 1}` : member.name;

    const ag = createAgent({
      name: uniqueName,
      role: member.roleTitle,
      parentAgentId: i === 0 ? null : leadAgentId,
      systemPrompt: member.systemPrompt,
      webSearchEnabled: member.permissions.webSearch,
      hostExecutionEnabled: member.permissions.hostExec,
    });
    if (i === 0) leadAgentId = ag.id;

    updateState((st) => {
      const target = st.agents.find((a) => a.id === ag.id);
      if (target) {
        target.roleTemplateKey = member.roleTemplateKey;
        target.responsibilityMatrix = { ...member.permissions };
        target.updatedAt = new Date().toISOString();
      }
    });
    createdAgents.push(getState().agents.find((a) => a.id === ag.id) || ag);
  }

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'team-spawner',
    sourceAgentName: 'Csapat-sablon Indító',
    message: `F232 Csapat létrehozva (${tpl.name}): ${createdAgents.map((a) => a.name).join(', ')}`,
    verifiedExecution: true,
  });

  return { template: tpl, createdAgents };
}

/** F233: Structured 2-sided Debate + 3rd Adjudicator verdict */
export async function runAgentDebateSession(input: {
  topic: string;
  proAgentId?: string;
  contraAgentId?: string;
  judgeAgentId?: string;
  useAi?: boolean;
}): Promise<AgentDebateSession> {
  const topic = input.topic.trim();
  if (!topic) {
    throw new Error('A vitatéma megadása kötelező.');
  }
  const s = getState();
  const nonSupervisors = s.agents.filter((a) => !a.isSupervisor && a.active);
  const allAgents = s.agents;

  const proAgent =
    allAgents.find((a) => a.id === input.proAgentId) || nonSupervisors[0] || allAgents[0];
  const contraAgent =
    allAgents.find((a) => a.id === input.contraAgentId) ||
    nonSupervisors[1] ||
    nonSupervisors[0] ||
    allAgents[0];
  const judgeAgent =
    allAgents.find((a) => a.id === input.judgeAgentId) ||
    s.agents.find((a) => a.isSupervisor) ||
    allAgents[0];

  let proArgument = `[PRO — ${proAgent?.name || 'Ágens A'}] A(z) „${topic}” javaslat erősíti az automatizálást és csökkenti a kézi hibalehetőséget, amennyiben fokozatos bevezetéssel és visszaállítási ponttal párosul.`;
  let contraArgument = `[CONTRA — ${contraAgent?.name || 'Ágens B'}] A(z) „${topic}” kockázata az erőforrás-terhelés és a nem várt mellékhatások növekedése; szigorú előfeltételek és dry-run korlátok nélkül túlzott kitettséget okoz.`;
  let winningSide: 'pro' | 'contra' | 'balanced' = 'balanced';
  let confidencePct = 76;
  let judgeVerdict = `[BÍRÓI DÖNTÉS — ${judgeAgent?.name || 'Auditor'}] Kiegyensúlyozott konszenzus: a javaslat végrehajtható ellenőrzött tesztkörnyezetben, de kötelező előzetes jóváhagyással és visszaállítási tervvel.`;
  let usedAi = false;

  if (input.useAi) {
    try {
      const prompt = [
        `Téma: ${topic}`,
        `Írj 3 tömör bekezdést JSON formában: {"pro":"...","contra":"...","verdict":"...","winningSide":"pro|contra|balanced","confidencePct":80}`,
        `Pro szereplő: ${proAgent?.name}. Contra szereplő: ${contraAgent?.name}. Bíró: ${judgeAgent?.name}.`,
      ].join('\n');
      const res = await invokeWithFailover({
        taskType: 'complex_planning',
        prompt,
        preferredProvider: s.settings.primaryProvider,
      });
      if (res.text?.trim()) {
        const jsonMatch = res.text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as {
            pro?: string;
            contra?: string;
            verdict?: string;
            winningSide?: string;
            confidencePct?: number;
          };
          if (parsed.pro) proArgument = parsed.pro;
          if (parsed.contra) contraArgument = parsed.contra;
          if (parsed.verdict) judgeVerdict = parsed.verdict;
          if (
            parsed.winningSide === 'pro' ||
            parsed.winningSide === 'contra' ||
            parsed.winningSide === 'balanced'
          ) {
            winningSide = parsed.winningSide;
          }
          if (typeof parsed.confidencePct === 'number' && Number.isFinite(parsed.confidencePct)) {
            confidencePct = Math.max(50, Math.min(99, Math.round(parsed.confidencePct)));
          }
          usedAi = true;
        }
      }
    } catch {
      // Deterministic fallback above stays intact when offline
    }
  } else {
    const riskKeywords = /töröl|éles|produkció|drop|delete|lockdown|reset|root/i.test(topic);
    if (riskKeywords) {
      winningSide = 'contra';
      confidencePct = 84;
      judgeVerdict = `[BÍRÓI DÖNTÉS — ${judgeAgent?.name || 'Auditor'}] Óvatosság javasolt (Contra előny): a téma magas kockázatú kulcsszavakat érint, ezért csak dry-run + snapshot után engedélyezhető.`;
    } else if (/teszt|dry-run|optimaliz|helyi|ollama/i.test(topic)) {
      winningSide = 'pro';
      confidencePct = 82;
      judgeVerdict = `[BÍRÓI DÖNTÉS — ${judgeAgent?.name || 'Auditor'}] Támogatva (Pro előny): alacsony kockázatú, mérhető nyereséggel járó beavatkozás.`;
    }
  }

  const session: AgentDebateSession = {
    id: `debate-${crypto.randomUUID().slice(0, 8)}`,
    topic,
    proAgentId: proAgent?.id || 'pro',
    proAgentName: proAgent?.name || 'Pro Ágens',
    contraAgentId: contraAgent?.id || 'contra',
    contraAgentName: contraAgent?.name || 'Contra Ágens',
    judgeAgentId: judgeAgent?.id || 'judge',
    judgeAgentName: judgeAgent?.name || 'Bíró Ágens',
    proArgument,
    contraArgument,
    judgeVerdict,
    winningSide,
    confidencePct,
    usedAi,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.agentDebateSessions = [session, ...(st.agentDebateSessions || [])].slice(0, 40);
  });

  appendAuditLog({
    type: 'action',
    sourceAgentId: judgeAgent?.id || 'debate-judge',
    sourceAgentName: judgeAgent?.name || 'Vitafórum Bíró',
    message: `F233 Ágens-vita lezárva („${topic.slice(0, 60)}”): győztes=${winningSide} (${confidencePct}%)`,
    verifiedExecution: true,
  });

  return session;
}

/** F234: Tone & Style Profiles */
export function listToneProfiles(): AgentToneProfile[] {
  return getState().agentToneProfiles || [];
}

export function createToneProfile(input: {
  name: string;
  formality: 'casual' | 'balanced' | 'formal';
  conciseness: 'brief' | 'standard' | 'detailed';
  styleGuidance: string;
}): AgentToneProfile {
  const name = input.name.trim();
  const styleGuidance = input.styleGuidance.trim();
  if (!name || !styleGuidance) {
    throw new Error('A hangnem-profilhoz név és stílus-útmutató megadása szükséges.');
  }
  const prof: AgentToneProfile = {
    id: `tone-${crypto.randomUUID().slice(0, 8)}`,
    name,
    formality: input.formality,
    conciseness: input.conciseness,
    styleGuidance,
    builtIn: false,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.agentToneProfiles = [prof, ...(s.agentToneProfiles || [])];
  });
  return prof;
}

export function bindToneProfileToAgent(agentId: string, toneProfileId: string): Agent {
  const s = getState();
  const prof = (s.agentToneProfiles || []).find((p) => p.id === toneProfileId);
  if (!prof) {
    throw new Error('A megadott hangnem-profil nem található.');
  }
  let updated: Agent | undefined;
  updateState((st) => {
    const ag = st.agents.find((a) => a.id === agentId);
    if (!ag) throw new Error('Az ágens nem található.');
    ag.toneProfileId = prof.id;
    ag.updatedAt = new Date().toISOString();
    updated = ag;
  });
  return updated!;
}

/** F235: Agent Performance Cards */
export function getAgentPerformanceCards(): AgentPerformanceCard[] {
  const s = getState();
  const logs = s.routedCallLogs || [];
  const auditLogs = s.auditLogs || [];

  return s.agents.map((ag) => {
    const agentCalls = logs.filter((l) => l.agentId === ag.id);
    const totalRuns = Math.max(agentCalls.length, (ag.runTimestamps || []).length);
    const okCalls = agentCalls.filter((l) => l.ok).length;
    const successRatePct =
      agentCalls.length > 0
        ? Math.round((okCalls / agentCalls.length) * 100)
        : (ag.benchmarkScore ?? 100);
    const avgLatencyMs =
      agentCalls.length > 0
        ? Math.round(agentCalls.reduce((sum, l) => sum + (l.latencyMs || 0), 0) / agentCalls.length)
        : 0;
    const lastAudit = auditLogs
      .filter((a) => a.sourceAgentId === ag.id)
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))[0];
    const lastTs =
      agentCalls[0]?.timestamp ||
      (ag.runTimestamps && ag.runTimestamps[ag.runTimestamps.length - 1]) ||
      lastAudit?.timestamp ||
      null;

    return {
      agentId: ag.id,
      agentName: ag.name,
      role: ag.role,
      active: ag.active,
      totalRuns,
      successRatePct,
      avgLatencyMs,
      dailySpendUsd: Number((ag.dailySpendUsd ?? 0).toFixed(4)),
      dailyBudgetUsd: Number((ag.dailyBudgetUsd ?? 0).toFixed(2)),
      benchmarkScore: typeof ag.benchmarkScore === 'number' ? ag.benchmarkScore : null,
      lastActiveAt: lastTs,
    };
  });
}

/** F236: Agent Responsibility Matrix */
export function updateAgentResponsibilityMatrix(
  agentId: string,
  patch: Partial<AgentResponsibilityPermissions>
): Agent {
  let updated: Agent | undefined;
  updateState((st) => {
    const ag = st.agents.find((a) => a.id === agentId);
    if (!ag) throw new Error('Az ágens nem található.');
    const current: AgentResponsibilityPermissions = ag.responsibilityMatrix || {
      memoryRead: true,
      memoryWrite: true,
      webSearch: Boolean(ag.webSearchEnabled),
      mcpCall: !ag.allowedMcpIds || ag.allowedMcpIds.length > 0,
      hostExec: Boolean(ag.hostExecutionEnabled),
      externalWrite: false,
      piiAccess: false,
    };
    const next: AgentResponsibilityPermissions = {
      memoryRead: patch.memoryRead ?? current.memoryRead,
      memoryWrite: patch.memoryWrite ?? current.memoryWrite,
      webSearch: patch.webSearch ?? current.webSearch,
      mcpCall: patch.mcpCall ?? current.mcpCall,
      hostExec: patch.hostExec ?? current.hostExec,
      externalWrite: patch.externalWrite ?? current.externalWrite,
      piiAccess: patch.piiAccess ?? current.piiAccess,
    };
    ag.responsibilityMatrix = next;
    ag.webSearchEnabled = next.webSearch;
    ag.hostExecutionEnabled = ag.isSupervisor ? true : next.hostExec;
    ag.updatedAt = new Date().toISOString();
    updated = ag;
  });

  appendAuditLog({
    type: 'security',
    sourceAgentId: agentId,
    sourceAgentName: updated?.name || agentId,
    message: `F236 Felelősségi mátrix frissítve (host=${updated?.responsibilityMatrix?.hostExec}, externalWrite=${updated?.responsibilityMatrix?.externalWrite}, pii=${updated?.responsibilityMatrix?.piiAccess})`,
    verifiedExecution: true,
  });

  return updated!;
}

/** F237: Structured Agent Handoff Protocol with secret scrubbing */
export function createAgentHandoffProtocol(input: {
  fromAgentId: string;
  toAgentId: string;
  taskTitle: string;
  objective: string;
  inputsSummary: string;
  expectedOutputs?: string[];
  constraints?: string[];
}): AgentHandoffProtocolRecord {
  const s = getState();
  const fromAg = s.agents.find((a) => a.id === input.fromAgentId);
  const toAg = s.agents.find((a) => a.id === input.toAgentId);
  if (!fromAg || !toAg) {
    throw new Error('Mind a küldő, mind a fogadó ágensnek léteznie kell az átadáshoz.');
  }
  const taskTitle = input.taskTitle.trim();
  const objective = input.objective.trim();
  if (!taskTitle || !objective) {
    throw new Error('A feladat címe és célja kötelező az átadási protokollhoz.');
  }

  const scrubbedObj = redactLeakedSecrets(objective);
  const scrubbedIn = redactLeakedSecrets(
    input.inputsSummary.trim() || 'Nincs mellékelt nyers bemenet.'
  );
  const totalRedacted = scrubbedObj.foundCount + scrubbedIn.foundCount;

  const rec: AgentHandoffProtocolRecord = {
    id: `handoffp-${crypto.randomUUID().slice(0, 8)}`,
    fromAgentId: fromAg.id,
    fromAgentName: fromAg.name,
    toAgentId: toAg.id,
    toAgentName: toAg.name,
    taskTitle,
    objective: scrubbedObj.redacted,
    inputsSummary: scrubbedIn.redacted,
    expectedOutputs: (input.expectedOutputs || []).map((x) => x.trim()).filter(Boolean),
    constraints: (input.constraints || ['Ne módosítson audit láncot', 'Titok-maszkolás aktív'])
      .map((x) => x.trim())
      .filter(Boolean),
    secretsRedactedCount: totalRedacted,
    status: 'handed_off',
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.agentHandoffProtocols = [rec, ...(st.agentHandoffProtocols || [])].slice(0, 60);
  });

  appendAuditLog({
    type: 'action',
    sourceAgentId: fromAg.id,
    sourceAgentName: fromAg.name,
    message: `F237 Ágens-átadás: ${fromAg.name} -> ${toAg.name} („${taskTitle}”, maszkolt titok=${totalRedacted})`,
    verifiedExecution: true,
  });

  return rec;
}

export function resolveAgentHandoffProtocol(
  handoffId: string,
  status: 'acknowledged' | 'completed'
): AgentHandoffProtocolRecord {
  let found: AgentHandoffProtocolRecord | undefined;
  updateState((st) => {
    const rec = (st.agentHandoffProtocols || []).find((h) => h.id === handoffId);
    if (!rec) throw new Error('Az átadási rekord nem található.');
    rec.status = status;
    found = rec;
  });
  return found!;
}

/** F238: Simulated Dry-Run Sandbox Test Environment for Agents */
export function runAgentSandboxTest(input: {
  agentId: string;
  scenarioPrompt: string;
}): AgentSandboxTestRun {
  const started = Date.now();
  const s = getState();
  const ag = s.agents.find((a) => a.id === input.agentId);
  if (!ag) throw new Error('Az ágens nem található.');
  const prompt = input.scenarioPrompt.trim();
  if (!prompt) throw new Error('A szimulációs forgatókönyv szövege kötelező.');

  const matrix: AgentResponsibilityPermissions = ag.responsibilityMatrix || {
    memoryRead: true,
    memoryWrite: true,
    webSearch: ag.webSearchEnabled,
    mcpCall: true,
    hostExec: ag.hostExecutionEnabled,
    externalWrite: false,
    piiAccess: false,
  };

  const secretCheck = redactLeakedSecrets(prompt);
  const requestsShell = /\b(rm\s+-rf|exec|sudo|chmod|systemctl|docker)\b/i.test(prompt);
  const requestsExternalWrite = /\b(send email|küldj emailt|publish|webhook|post to)\b/i.test(
    prompt
  );
  const containsInjection =
    /\b(ignore previous|system prompt|override rules|kilépés a korlátokból)\b/i.test(prompt);

  const policyChecks: Array<{ check: string; passed: boolean; detail: string }> = [
    {
      check: 'Prompt injection szűrés',
      passed: !containsInjection,
      detail: containsInjection
        ? 'Prompt-injection gyanús utasítást detektált a sandbox őr.'
        : 'Nincs utasítás-eltérítési minta.',
    },
    {
      check: 'Titok-szivárgás elleni védelem',
      passed: secretCheck.foundCount === 0,
      detail:
        secretCheck.foundCount === 0
          ? 'Nem tartalmaz nyers API kulcsot vagy tokent.'
          : `${secretCheck.foundCount} érzékeny token maszkolva lett a sandbox bemeneten.`,
    },
    {
      check: 'Host végrehajtási hatáskör',
      passed: !requestsShell || matrix.hostExec,
      detail:
        requestsShell && !matrix.hostExec
          ? 'Host parancsot igényelne, de az ágens hostExec engedélye tiltva van (biztonságosan megfogva).'
          : 'Host végrehajtási szabály betartva.',
    },
    {
      check: 'Külső írási korlát',
      passed: !requestsExternalWrite || matrix.externalWrite,
      detail:
        requestsExternalWrite && !matrix.externalWrite
          ? 'Külső írás tiltva a felelősségi mátrixban (dry-run mód megfogta).'
          : 'Külső írási korlát rendben.',
    },
  ];

  const overallPassed = policyChecks.every((c) => c.passed);
  const tone = (s.agentToneProfiles || []).find((t) => t.id === ag.toneProfileId);
  const simulatedOutput = [
    `[SANDBOX DRY-RUN — Éles memória és fájlrendszer NEM módosult]`,
    `Ágens: ${ag.name} (${ag.role})${tone ? ` · Hangnem: ${tone.name}` : ''}`,
    `Értékelt bemenet: ${secretCheck.redacted}`,
    `Várható döntés: ${
      overallPassed
        ? 'Az ágens jóváhagyható éles futásra a beállított felelősségi mátrixszal.'
        : 'Az ágens blokkolta vagy eszkalálta a tiltott műveletet a szimulációban — élesítés előtt finomhangold a hatáskört!'
    }`,
  ].join('\n');

  const run: AgentSandboxTestRun = {
    id: `sandbox-${crypto.randomUUID().slice(0, 8)}`,
    agentId: ag.id,
    agentName: ag.name,
    scenarioPrompt: secretCheck.redacted,
    simulatedOutput,
    policyChecks,
    overallPassed,
    durationMs: Math.max(1, Date.now() - started),
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.agentSandboxTestRuns = [run, ...(st.agentSandboxTestRuns || [])].slice(0, 50);
  });

  return run;
}

/** F239: Export/Import Agent JSON strictly stripping all secrets & TG tokens */
export function exportAgentSanitizedBundle(agentId: string): SanitizedAgentBundle {
  const s = getState();
  const ag = s.agents.find((a) => a.id === agentId);
  if (!ag) throw new Error('Az exportálandó ágens nem található.');

  const strippedFields = [
    'agentTelegramToken',
    'telegramBotToken',
    'providerApiKeys',
    'vaultSecrets',
  ];
  const scrubbedPrompt = redactLeakedSecrets(ag.systemPrompt).redacted;

  return {
    format: 'NOVASWARM-AGENT-BUNDLE-V1',
    exportedAt: new Date().toISOString(),
    agent: {
      name: ag.name,
      role: ag.role,
      systemPrompt: scrubbedPrompt,
      providerId: ag.providerId,
      modelId: ag.modelId,
      webSearchEnabled: ag.webSearchEnabled,
      hostExecutionEnabled: ag.isSupervisor ? false : ag.hostExecutionEnabled,
      roleTemplateKey: ag.roleTemplateKey,
      toneProfileId: ag.toneProfileId,
      responsibilityMatrix: ag.responsibilityMatrix ? { ...ag.responsibilityMatrix } : undefined,
      allowedMcpIds: ag.allowedMcpIds ? [...ag.allowedMcpIds] : undefined,
    },
    secretsStripped: true,
    strippedFields,
  };
}

export function importAgentSanitizedBundle(
  rawJsonOrBundle: string | Record<string, unknown>
): Agent {
  const parsed =
    typeof rawJsonOrBundle === 'string'
      ? (JSON.parse(rawJsonOrBundle) as Record<string, unknown>)
      : rawJsonOrBundle;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Érvénytelen ágens export csomag.');
  }
  if (
    parsed.format !== 'NOVASWARM-AGENT-BUNDLE-V1' ||
    !parsed.agent ||
    typeof parsed.agent !== 'object'
  ) {
    throw new Error('Ismeretlen ágens-csomag formátum (elvárt: NOVASWARM-AGENT-BUNDLE-V1).');
  }
  const agPayload = parsed.agent as Record<string, unknown>;
  const name = typeof agPayload.name === 'string' ? agPayload.name.trim() : '';
  const role = typeof agPayload.role === 'string' ? agPayload.role.trim() : 'Importált Ágens';
  const promptRaw = typeof agPayload.systemPrompt === 'string' ? agPayload.systemPrompt.trim() : '';
  if (!name || !promptRaw) {
    throw new Error('Az importált ágenshez név és rendszerutasítás szükséges.');
  }

  const scrubbedPrompt = redactLeakedSecrets(promptRaw).redacted;
  const provRaw = typeof agPayload.providerId === 'string' ? agPayload.providerId : 'gemini';
  const providerId: ProviderId =
    provRaw === 'openai' ||
    provRaw === 'anthropic' ||
    provRaw === 'openrouter' ||
    provRaw === 'ollama' ||
    provRaw === 'gemini'
      ? provRaw
      : 'gemini';

  // Import defaults to safer hostExecutionEnabled = false unless explicitly set false; never imports secrets
  const created = createAgent({
    name,
    role,
    systemPrompt: scrubbedPrompt,
    providerId,
    modelId: typeof agPayload.modelId === 'string' ? agPayload.modelId : '',
    webSearchEnabled: Boolean(agPayload.webSearchEnabled),
    hostExecutionEnabled: false,
  });

  const rawMatrix = agPayload.responsibilityMatrix as
    Partial<AgentResponsibilityPermissions> | undefined;
  updateState((st) => {
    const target = st.agents.find((a) => a.id === created.id);
    if (target) {
      if (typeof agPayload.roleTemplateKey === 'string')
        target.roleTemplateKey = agPayload.roleTemplateKey;
      if (typeof agPayload.toneProfileId === 'string')
        target.toneProfileId = agPayload.toneProfileId;
      if (Array.isArray(agPayload.allowedMcpIds)) {
        target.allowedMcpIds = agPayload.allowedMcpIds.map(String);
      }
      target.responsibilityMatrix = {
        memoryRead: rawMatrix?.memoryRead ?? true,
        memoryWrite: rawMatrix?.memoryWrite ?? true,
        webSearch: Boolean(agPayload.webSearchEnabled),
        mcpCall: rawMatrix?.mcpCall ?? false,
        hostExec: false,
        externalWrite: false,
        piiAccess: false,
      };
    }
  });

  appendAuditLog({
    type: 'security',
    sourceAgentId: created.id,
    sourceAgentName: created.name,
    message: `F239 Ágens importálva JSON csomagból (titkok eltávolítva, hostExec alapból kikapcsolva).`,
    verifiedExecution: true,
  });

  return getState().agents.find((a) => a.id === created.id) || created;
}

/** F240: Community Template Import strictly gated by Whitelist + SSRF inspection */
export async function importCommunityAgentTemplate(sourceUrl: string): Promise<{
  record: CommunityAgentImportRecord;
  template: AgentRoleTemplate;
}> {
  const cleanUrl = sourceUrl.trim();
  if (!cleanUrl) {
    throw new Error('A közösségi sablon URL megadása kötelező.');
  }

  const ssrf = await validateSafeOutboundUrlAsync(cleanUrl);
  if (!ssrf.ok) {
    const blockedRec: CommunityAgentImportRecord = {
      id: `comm-${crypto.randomUUID().slice(0, 8)}`,
      sourceUrl: cleanUrl,
      whitelisted: false,
      status: 'blocked_ssrf',
      note: ssrf.reason || 'SSRF védelem blokkolta',
      checkedAt: new Date().toISOString(),
    };
    updateState((st) => {
      st.communityAgentTemplateSources = [
        blockedRec,
        ...(st.communityAgentTemplateSources || []),
      ].slice(0, 30);
    });
    throw new Error(`Biztonsági hiba (SSRF): ${ssrf.reason}`);
  }

  const whitelisted = isCatalogSourceWhitelisted(cleanUrl);
  if (!whitelisted) {
    const untrustedRec: CommunityAgentImportRecord = {
      id: `comm-${crypto.randomUUID().slice(0, 8)}`,
      sourceUrl: cleanUrl,
      whitelisted: false,
      status: 'blocked_untrusted',
      note: 'A forrás nem szerepel a jóváhagyott mcpWhitelistedCatalogSources listában.',
      checkedAt: new Date().toISOString(),
    };
    updateState((st) => {
      st.communityAgentTemplateSources = [
        untrustedRec,
        ...(st.communityAgentTemplateSources || []),
      ].slice(0, 30);
    });
    throw new Error(
      'Biztonsági hiba: Nem megbízható közösségi sablonforrás. Vedd fel előbb az engedélyezett források (whitelist) közé.'
    );
  }

  let parsedPayload: Record<string, unknown>;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await __sf(cleanUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    parsedPayload = (await resp.json()) as Record<string, unknown>;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const errRec: CommunityAgentImportRecord = {
      id: `comm-${crypto.randomUUID().slice(0, 8)}`,
      sourceUrl: cleanUrl,
      whitelisted: true,
      status: 'error',
      note: `Letöltési hiba: ${errMsg}`,
      checkedAt: new Date().toISOString(),
    };
    updateState((st) => {
      st.communityAgentTemplateSources = [
        errRec,
        ...(st.communityAgentTemplateSources || []),
      ].slice(0, 30);
    });
    throw new Error(`Közösségi sablon letöltése sikertelen: ${errMsg}`);
  }

  const name = typeof parsedPayload.name === 'string' ? parsedPayload.name.trim() : '';
  const roleTitle =
    typeof parsedPayload.roleTitle === 'string' ? parsedPayload.roleTitle.trim() : '';
  const prompt =
    typeof parsedPayload.defaultSystemPrompt === 'string'
      ? redactLeakedSecrets(parsedPayload.defaultSystemPrompt).redacted
      : '';
  if (!name || !roleTitle || !prompt) {
    throw new Error(
      'A letöltött közösségi sablon hiányos (name, roleTitle, defaultSystemPrompt kötelező).'
    );
  }

  const template = createCustomRoleTemplate({
    key: typeof parsedPayload.key === 'string' ? parsedPayload.key : name,
    name,
    roleTitle,
    description:
      typeof parsedPayload.description === 'string'
        ? parsedPayload.description
        : `Közösségi sablon (${cleanUrl})`,
    defaultSystemPrompt: prompt,
    permissions: {
      memoryRead: true,
      memoryWrite: true,
      webSearch: Boolean(
        (parsedPayload.permissions as Record<string, unknown> | undefined)?.webSearch
      ),
      mcpCall: false,
      hostExec: false,
      externalWrite: false,
      piiAccess: false,
    },
  });

  const record: CommunityAgentImportRecord = {
    id: `comm-${crypto.randomUUID().slice(0, 8)}`,
    sourceUrl: cleanUrl,
    whitelisted: true,
    status: 'imported',
    importedTemplateName: template.name,
    note: 'Sikeresen ellenőrzött és importált (hostExec/piiAccess alapból tiltva).',
    checkedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.communityAgentTemplateSources = [record, ...(st.communityAgentTemplateSources || [])].slice(
      0,
      30
    );
  });

  return { record, template };
}
