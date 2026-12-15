import crypto from 'node:crypto';
import type {
  AgentHandoffTask,
  AgentPersonaProfile,
  ArchitectureBlueprint,
  CodeSnippetVaultItem,
  CommunicationDraft,
  DecisionMatrixRun,
  GlossaryTermItem,
  HierarchicalGoalNode,
  IncidentPlaybook,
  MeetingBriefRecord,
  OmniCapabilityEntry,
  ReadingDigestItem,
  RedTeamCritique,
  ScenarioSimulation,
  SmartChecklistTemplate,
  StudyPlanItem,
  TimeBlockSlot,
  UserContextProfile,
  VerifiedFactItem,
  WellnessCheckinItem,
  WritingStyleSample,
} from '../../../shared/types';
import { appendAuditLog, getState, updateState } from '../../state/store';
import {
  analyzeProseQuality,
  createDefaultCodeSnippets,
  createDefaultGlossaryTerms,
  createDefaultIncidentPlaybooks,
} from './part1';

export function createAgentHandoff(title: string, initialNote = ''): AgentHandoffTask {
  const clean = title.trim();
  if (!clean) throw new Error('A feladat címe kötelező.');
  const now = new Date().toISOString();
  const task: AgentHandoffTask = {
    id: `ho-${crypto.randomUUID().slice(0, 8)}`,
    title: clean,
    stage: 'planner',
    notes: [
      {
        stage: 'planner',
        author: 'Tervező Ágens',
        summary: initialNote.trim() || 'Specifikáció és lépéssor előkészítve.',
        at: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  updateState((s) => {
    s.agentHandoffs = [task, ...(s.agentHandoffs || [])].slice(0, 40);
  });
  return task;
}

export function advanceAgentHandoff(handoffId: string, summary = ''): AgentHandoffTask {
  const order: AgentHandoffTask['stage'][] = [
    'planner',
    'builder',
    'reviewer',
    'verifier',
    'completed',
  ];
  const stageAuthors: Record<AgentHandoffTask['stage'], string> = {
    planner: 'Tervező Ágens',
    builder: 'Végrehajtó Ágens',
    reviewer: 'Kód Reviewer',
    verifier: 'Felügyelő Auditor',
    completed: 'Rendszer Lezárás',
  };
  let result!: AgentHandoffTask;
  updateState((s) => {
    const task = (s.agentHandoffs || []).find((h) => h.id === handoffId);
    if (!task) throw new Error('Handoff feladat nem található.');
    const idx = order.indexOf(task.stage);
    const nextStage = order[Math.min(order.length - 1, idx + 1)];
    const now = new Date().toISOString();
    task.stage = nextStage;
    task.updatedAt = now;
    task.notes.push({
      stage: nextStage,
      author: stageAuthors[nextStage],
      summary: summary.trim() || `${nextStage} fázis ellenőrizve és átadva.`,
      at: now,
    });
    result = { ...task, notes: [...task.notes] };
  });
  return result;
}

export function evaluateDecisionMatrix(input: {
  title: string;
  criteria: Array<{ name: string; weight: number }>;
  options: Array<{ name: string; scores: number[] }>;
}): DecisionMatrixRun {
  const title = input.title.trim() || 'Döntési Mátrix';
  if (!input.criteria || input.criteria.length === 0)
    throw new Error('Legalább 1 szempont szükséges.');
  if (!input.options || input.options.length < 2)
    throw new Error('Legalább 2 alternatíva szükséges.');

  const weightSum = input.criteria.reduce((a, c) => a + Math.max(0.1, Number(c.weight) || 1), 0);
  const normalizedCriteria = input.criteria.map((c) => ({
    name: c.name.trim() || 'Szempont',
    weight: Number(((Math.max(0.1, Number(c.weight) || 1) / weightSum) * 100).toFixed(1)),
  }));

  const evaluatedOptions = input.options
    .map((opt) => {
      const scores = normalizedCriteria.map((_, idx) => {
        const raw = Number(opt.scores?.[idx] ?? 5);
        return Math.max(1, Math.min(10, Number.isFinite(raw) ? raw : 5));
      });
      const weightedTotal = Number(
        scores
          .reduce((acc, sc, idx) => acc + sc * (normalizedCriteria[idx].weight / 100), 0)
          .toFixed(2)
      );
      return { name: opt.name.trim() || 'Opció', scores, weightedTotal };
    })
    .sort((a, b) => b.weightedTotal - a.weightedTotal);

  const best = evaluatedOptions[0];
  const second = evaluatedOptions[1];
  const marginPercent =
    second && second.weightedTotal > 0
      ? Number(
          (((best.weightedTotal - second.weightedTotal) / second.weightedTotal) * 100).toFixed(1)
        )
      : 0;

  const run: DecisionMatrixRun = {
    id: `dm-${crypto.randomUUID().slice(0, 8)}`,
    title,
    criteria: normalizedCriteria,
    options: evaluatedOptions,
    winnerName: best.name,
    marginPercent,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.decisionMatrixRuns = [run, ...(s.decisionMatrixRuns || [])].slice(0, 30);
  });
  return run;
}

export function runScenarioSimulation(topic: string): ScenarioSimulation {
  const clean = topic.trim();
  if (!clean) throw new Error('A szimuláció témája kötelező.');
  const sim: ScenarioSimulation = {
    id: `sc-${crypto.randomUUID().slice(0, 8)}`,
    topic: clean,
    optimistic: {
      summary: `${clean}: zökkenőmentes bevezetés, azonnali hatékonyságnövekedés és pozitív visszacsatolás.`,
      probabilityPct: 25,
      triggers: ['Stabil első prototípus 48 órán belül', 'Nincs függőségi vagy kapacitás-szűkület'],
    },
    realistic: {
      summary: `${clean}: 1-2 iterációs finomhangolással és közepes ráfordítással tartósan működő eredmény.`,
      probabilityPct: 55,
      triggers: [
        'Részleges ütközések korai feltárása',
        'Automatizált tesztek és fokozatos átállás',
      ],
    },
    pessimistic: {
      summary: `${clean}: rejtett integrációs hiba, idő/költség csúszás vagy külső API korlátozás.`,
      probabilityPct: 20,
      mitigations: [
        'Előzetes dry-run / sandbox ellenőrzés',
        'Azonnali rollback pillanatkép és offline fallback',
      ],
    },
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.scenarioSimulations = [sim, ...(s.scenarioSimulations || [])].slice(0, 30);
  });
  return sim;
}

export function runRedTeamCritique(proposal: string): RedTeamCritique {
  const clean = proposal.trim();
  if (!clean) throw new Error('A vizsgálandó javaslat/ötlet megadása kötelező.');
  const lower = clean.toLowerCase();

  const blindSpots: string[] = [];
  const failureModes: string[] = [];
  const recommendations: string[] = [];
  let riskScore = 35;

  if (!lower.includes('mentés') && !lower.includes('backup') && !lower.includes('rollback')) {
    blindSpots.push('Hiányzik az explicit visszaállítási (rollback) vagy biztonsági mentési terv.');
    riskScore += 15;
  }
  if (!lower.includes('teszt') && !lower.includes('mérés') && !lower.includes('ellenőrz')) {
    blindSpots.push('Nincs megadva mérhető elfogadási vagy ellenőrzési feltétel.');
    riskScore += 12;
  }
  if (lower.includes('gyors') || lower.includes('azonnal') || lower.includes('minden')) {
    blindSpots.push('A túl tág vagy azonnali bevezetési elvárás növeli a regresszió esélyét.');
    riskScore += 10;
  }
  if (blindSpots.length === 0) {
    blindSpots.push(
      'Külső függőségek (API rate-limit, hálózati kiesés) hatása részletesebben tisztázandó.'
    );
  }

  failureModes.push(
    'Single Point of Failure: ha az elsődleges szolgáltatás vagy hálózati kapcsolat leáll, van-e lokális tartalék?',
    'Karbantartási teher: ki és milyen gyakran ellenőrzi az állapotát 3 hónap múlva?'
  );
  recommendations.push(
    'Futtass először dry-run vagy részleges próbaüzemet.',
    'Állíts be automatikus riasztást a legfőbb hibajelre és tartsd meg a manuális visszaállás lehetőségét.'
  );

  const critique: RedTeamCritique = {
    id: `rt-${crypto.randomUUID().slice(0, 8)}`,
    proposal: clean,
    riskScore: Math.min(95, riskScore),
    blindSpots,
    failureModes,
    recommendations,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.redTeamCritiques = [critique, ...(s.redTeamCritiques || [])].slice(0, 30);
  });
  return critique;
}

export function calculateProjectEstimations(input: {
  optimisticHours: number;
  mostLikelyHours: number;
  pessimisticHours: number;
  reach?: number;
  impact?: number;
  confidencePct?: number;
}): {
  pertExpectedHours: number;
  pertStdDevHours: number;
  safeUpperBound95Hours: number;
  riceScore: number;
} {
  const o = Math.max(0.25, Number(input.optimisticHours) || 1);
  const m = Math.max(o, Number(input.mostLikelyHours) || o);
  const p = Math.max(m, Number(input.pessimisticHours) || m);
  const pertExpectedHours = Number(((o + 4 * m + p) / 6).toFixed(2));
  const pertStdDevHours = Number(((p - o) / 6).toFixed(2));
  const safeUpperBound95Hours = Number((pertExpectedHours + 2 * pertStdDevHours).toFixed(2));

  const reach = Math.max(1, Number(input.reach) || 5);
  const impact = Math.max(0.25, Number(input.impact) || 2);
  const conf = Math.max(0.1, Math.min(1, (Number(input.confidencePct) || 80) / 100));
  const personDays = Math.max(0.5, pertExpectedHours / 8);
  const riceScore = Number(((reach * impact * conf) / personDays).toFixed(2));

  return { pertExpectedHours, pertStdDevHours, safeUpperBound95Hours, riceScore };
}

/* ============================================================================
 * 4. Meeting Processor, Multi-Level Digest, Study & Glossary (Ú416–Ú445)
 * ============================================================================ */

export function processMeetingNotes(title: string, rawNotes: string): MeetingBriefRecord {
  const clean = rawNotes.trim();
  if (!clean) throw new Error('A megbeszélés jegyzete üres.');
  const lines = clean
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const actionItems: MeetingBriefRecord['actionItems'] = [];
  const openQuestions: string[] = [];

  for (const line of lines) {
    if (line.endsWith('?') || /^kérdés:/i.test(line)) {
      openQuestions.push(line);
      continue;
    }
    const isAction =
      /^[-*]\s*\[\s*\]/.test(line) ||
      /^(todo|teendő|akció|feladat):/i.test(line) ||
      /\b(kell|intézi|elkészíti|ellenőrzi|határidő)\b/i.test(line);
    if (isAction) {
      const ownerMatch = line.match(/@([a-zA-Z0-9_áéíóöőúüűÁÉÍÓÖŐÚÜŰ-]+)/);
      const dueMatch = line.match(
        /\b(hétfő|kedd|szerda|csütörtök|péntek|holnap|\d{4}-\d{2}-\d{2})\b/i
      );
      actionItems.push({
        id: `act-${crypto.randomUUID().slice(0, 6)}`,
        text: line
          .replace(/^[-*]\s*\[\s*\]\s*/, '')
          .replace(/^(todo|teendő|akció|feladat):\s*/i, ''),
        owner: ownerMatch?.[1],
        dueHint: dueMatch?.[1],
        exportedToKanban: false,
      });
    }
  }

  if (actionItems.length === 0 && lines.length > 0) {
    actionItems.push({
      id: `act-${crypto.randomUUID().slice(0, 6)}`,
      text: `Következő lépés egyeztetése: ${lines[0].slice(0, 120)}`,
      exportedToKanban: false,
    });
  }

  const record: MeetingBriefRecord = {
    id: `mtg-${crypto.randomUUID().slice(0, 8)}`,
    title: title.trim() || `Megbeszélés (${new Date().toISOString().slice(0, 10)})`,
    summary: `${lines.length} jegyzetsor feldolgozva · ${actionItems.length} teendő · ${openQuestions.length} nyitott kérdés.`,
    actionItems: actionItems.slice(0, 25),
    openQuestions: openQuestions.slice(0, 15),
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.meetingBriefs = [record, ...(s.meetingBriefs || [])].slice(0, 30);
  });
  return record;
}

export function importMeetingActionsToKanban(meetingId: string): { createdCount: number } {
  let createdCount = 0;
  const now = new Date().toISOString();
  updateState((s) => {
    const m = (s.meetingBriefs || []).find((x) => x.id === meetingId);
    if (!m) throw new Error('Megbeszélés rekord nem található.');
    for (const act of m.actionItems) {
      if (act.exportedToKanban) continue;
      act.exportedToKanban = true;
      s.kanban.unshift({
        id: `card-${crypto.randomUUID().slice(0, 8)}`,
        title: act.text.slice(0, 120),
        description: `Megbeszélésből importálva: ${m.title}${act.owner ? ` | Felelős: ${act.owner}` : ''}${act.dueHint ? ` | Határidő: ${act.dueHint}` : ''}`,
        status: 'todo',
        priority: 'medium',
        assignedAgentId: null,
        createdAt: now,
        updatedAt: now,
        subtasks: [],
        blockedBy: [],
      });
      createdCount++;
    }
  });
  if (createdCount > 0) {
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'meeting-studio',
      sourceAgentName: 'Meeting Asszisztens',
      message: `${createdCount} megbeszélés akciópont importálva a Kanban táblára.`,
      verifiedExecution: true,
    });
  }
  return { createdCount };
}

export function buildMultiLevelDigest(title: string, rawText: string): ReadingDigestItem {
  const clean = rawText.trim();
  if (!clean) throw new Error('A kivonatoláshoz szöveg megadása kötelező.');
  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const quality = analyzeProseQuality(clean);
  const tldrOneLine = sentences[0] || clean.slice(0, 160);
  const bulletPoints =
    sentences.length > 1
      ? sentences.slice(0, 5).map((s) => (s.length > 180 ? `${s.slice(0, 177)}...` : s))
      : [clean.slice(0, 220)];

  const digest: ReadingDigestItem = {
    id: `dig-${crypto.randomUUID().slice(0, 8)}`,
    title: title.trim() || 'Szövegkivonat',
    tldrOneLine,
    bulletPoints,
    wordCount: quality.wordCount,
    estimatedMinutes: Math.max(0.2, quality.estimatedReadMinutes),
    readabilityScore: quality.readabilityScore,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.readingDigests = [digest, ...(s.readingDigests || [])].slice(0, 30);
  });
  return digest;
}

export function createStudyPlan(
  topic: string,
  level: StudyPlanItem['level'] = 'intermediate'
): StudyPlanItem {
  const t = topic.trim();
  if (!t) throw new Error('A tanulási témakör megadása kötelező.');
  const plan: StudyPlanItem = {
    id: `st-${crypto.randomUUID().slice(0, 8)}`,
    topic: t,
    level,
    modules: [
      {
        id: 'm1',
        title: `1. Alapfogalmak és mentális modell: ${t}`,
        keyQuestion: `Hogyan magyaráznád el egy 12 évesnek 3 mondatban, mi az a(z) ${t}?`,
        completed: false,
      },
      {
        id: 'm2',
        title: `2. Gyakorlati architektúra és tipikus hibák (${t})`,
        keyQuestion: `Mi a 3 leggyakoribb buktató ${t} alkalmazásakor, és hogyan előzhető meg?`,
        completed: false,
      },
      {
        id: 'm3',
        title: `3. Önálló mini-projekt és Feynman-ellenőrzés (${t})`,
        keyQuestion: `Készíts egy valós példát vagy döntési érvelést a(z) ${t} témában.`,
        completed: false,
      },
    ],
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.studyPlans = [plan, ...(s.studyPlans || [])].slice(0, 30);
  });
  return plan;
}

export function toggleStudyModule(planId: string, moduleId: string): StudyPlanItem {
  let out!: StudyPlanItem;
  updateState((s) => {
    const plan = (s.studyPlans || []).find((p) => p.id === planId);
    if (!plan) throw new Error('Tanulási terv nem található.');
    const mod = plan.modules.find((m) => m.id === moduleId);
    if (!mod) throw new Error('Modul nem található.');
    mod.completed = !mod.completed;
    out = { ...plan, modules: [...plan.modules] };
  });
  return out;
}

export function addGlossaryTerm(input: {
  term: string;
  domain?: string;
  definition: string;
  example?: string;
}): GlossaryTermItem {
  const term = input.term.trim();
  const definition = input.definition.trim();
  if (!term || !definition) throw new Error('A fogalom és a definíció is kötelező.');
  const item: GlossaryTermItem = {
    id: `gl-${crypto.randomUUID().slice(0, 8)}`,
    term,
    domain: input.domain?.trim() || 'Általános',
    definition,
    example: input.example?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    const base =
      s.glossaryTerms && s.glossaryTerms.length > 0
        ? s.glossaryTerms
        : createDefaultGlossaryTerms();
    s.glossaryTerms = [item, ...base].slice(0, 200);
  });
  return item;
}

export function buildKnowledgeConceptGraph(): {
  mermaid: string;
  nodeCount: number;
  edgeCount: number;
} {
  const s = getState();
  const lines = ['graph TD'];
  let edgeCount = 0;
  const nodes = new Set<string>();

  for (const m of s.memories.slice(0, 12)) {
    const a = m.entity.replace(/[^a-zA-Z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ_ -]/g, '').slice(0, 24) || 'Memória';
    const b = (m.tags[0] || 'Tudás').replace(/[^a-zA-Z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ_ -]/g, '').slice(0, 20);
    const idA = `M_${crypto.createHash('md5').update(a).digest('hex').slice(0, 5)}`;
    const idB = `T_${crypto.createHash('md5').update(b).digest('hex').slice(0, 5)}`;
    nodes.add(idA);
    nodes.add(idB);
    lines.push(`  ${idA}["${a}"] --> ${idB}["${b}"]`);
    edgeCount++;
  }
  for (const g of (s.glossaryTerms || []).slice(0, 6)) {
    const idG = `G_${g.id.slice(-5)}`;
    const idD = `D_${crypto.createHash('md5').update(g.domain).digest('hex').slice(0, 5)}`;
    nodes.add(idG);
    nodes.add(idD);
    lines.push(`  ${idG}["${g.term.slice(0, 24)}"] -.-> ${idD}["${g.domain}"]`);
    edgeCount++;
  }

  if (edgeCount === 0) {
    lines.push('  Root["NovaSwarm Tudásbázis"] --> Mem["Memóriák"] & Gloss["Szótár"]');
    nodes.add('Root');
    nodes.add('Mem');
    nodes.add('Gloss');
    edgeCount = 2;
  }

  return { mermaid: lines.join('\n'), nodeCount: nodes.size, edgeCount };
}

/* ============================================================================
 * 5. Developer Copilot: Snippets, Architecture Blueprint, Incident Playbooks, SQL & Infra Audit (Ú446–Ú480)
 * ============================================================================ */

export function saveCodeSnippet(input: {
  title: string;
  language: string;
  code: string;
  tags?: string[];
}): CodeSnippetVaultItem {
  const title = input.title.trim();
  const code = input.code.trim();
  if (!title || !code) throw new Error('A kódrészlet címe és tartalma kötelező.');
  const snip: CodeSnippetVaultItem = {
    id: `snip-${crypto.randomUUID().slice(0, 8)}`,
    title,
    language: input.language.trim() || 'bash',
    code,
    tags: (input.tags || []).filter(Boolean),
    useCount: 0,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    const base =
      s.codeSnippets && s.codeSnippets.length > 0 ? s.codeSnippets : createDefaultCodeSnippets();
    s.codeSnippets = [snip, ...base].slice(0, 100);
  });
  return snip;
}

export function renderSnippetWithVars(snippetId: string, vars: Record<string, string>): string {
  let out = '';
  updateState((s) => {
    const base =
      s.codeSnippets && s.codeSnippets.length > 0 ? s.codeSnippets : createDefaultCodeSnippets();
    const found = base.find((x) => x.id === snippetId);
    if (!found) throw new Error('Kódrészlet nem található.');
    found.useCount += 1;
    out = found.code.replace(
      /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
      (_, k: string) => vars[k] ?? `{{${k}}}`
    );
    s.codeSnippets = base;
  });
  return out;
}

export function generateArchitectureBlueprint(
  name: string,
  pattern: ArchitectureBlueprint['pattern']
): ArchitectureBlueprint {
  const cleanName = name.trim() || 'NovaSwarm Rendszerterv';
  const defs: Record<
    ArchitectureBlueprint['pattern'],
    { mermaid: string; components: string[]; capacity: string[] }
  > = {
    microservices: {
      mermaid: `flowchart LR\n  Client --> Gateway[API Gateway / TLS]\n  Gateway --> Auth[Auth Service]\n  Gateway --> Core[Core Worker API]\n  Core --> Queue[Async Job Queue]\n  Core --> DB[(PostgreSQL Primary)]`,
      components: [
        'API Gateway + Rate Limiter',
        'Auth / JWT Middleware',
        'Stateless Worker API',
        'Message Queue',
        'Primary DB',
      ],
      capacity: [
        'Horizontális skálázás worker példányszámmal',
        'Circuit breaker javasolt minden belső HTTP hívásnál',
      ],
    },
    iot_edge: {
      mermaid: `flowchart LR\n  Sensors[ESP32 / Szenzorok] -->|MQTT QoS1| Broker[Mosquitto LAN]\n  Broker --> Edge[Raspberry Pi NovaSwarm]\n  Edge --> LocalDB[(SQLite WAL)]\n  Edge -->|Alert| Telegram[Telegram Bot]`,
      components: [
        'ESP32 / GPIO Szenzorok',
        'MQTT Broker',
        'ARM64 Edge Node',
        'SQLite WAL helyi tár',
        'Telegram értesítő',
      ],
      capacity: [
        'Offline pufferelés hálózatkiesés esetén',
        'SD-kártya kímélő batch flush ajánlott',
      ],
    },
    rag_pipeline: {
      mermaid: `flowchart TB\n  Docs[PDF/MD Dokumentumok] --> Chunker[Syntax-Aware Chunker]\n  Chunker --> Index[BM25 + Embedding Index]\n  Query[Kérdés] --> RRF[Hybrid RRF + MMR]\n  Index --> RRF --> LLM[Helyi / Felhő LLM]`,
      components: [
        'Dokumentum Feldolgozó',
        'Hibrid Vektor+Lexikális Index',
        'RRF + MMR Rangsoroló',
        'LLM Generátor',
      ],
      capacity: [
        'Top-K = 6 javasolt 4096 kontextusablak alatt',
        'Ékezet-normalizáció növeli a magyar találati arányt',
      ],
    },
    event_driven: {
      mermaid: `flowchart LR\n  Producer --> Bus[Event Bus / Webhook]\n  Bus --> RuleEngine[Szabálykiértékelő]\n  RuleEngine --> ActionA[Auto-Heal]\n  RuleEngine --> ActionB[Audit + Értesítés]`,
      components: [
        'Eseményforrás',
        'Aszinkron Eseménybusz',
        'Cooldown-védett Szabálymotor',
        'Idempotens Végrehajtók',
      ],
      capacity: [
        'Minden fogyasztó idempotens kulccsal dolgozzon',
        'Dead-letter napló hibás eseményekhez',
      ],
    },
    monolith_sqlite: {
      mermaid: `flowchart TB\n  Browser[React SPA] -->|REST + WS| Express[Node/Express Monolith]\n  Express --> State[(Atomic JSON + SQLite WAL)]\n  Express --> Ollama[Local Ollama / Cloud API]`,
      components: [
        'React Vite SPA',
        'Express + WebSocket Szerver',
        'SQLite WAL + Atomi Állapottár',
        'Hibrid LLM Router',
      ],
      capacity: ['Zéró külső DB-szerver üzemeltetés', 'Ideális 2–8 GB RAM Pi/VPS csomópontokra'],
    },
  };

  const spec = defs[pattern];
  const bp: ArchitectureBlueprint = {
    id: `bp-${crypto.randomUUID().slice(0, 8)}`,
    name: cleanName,
    pattern,
    mermaidDiagram: spec.mermaid,
    components: spec.components,
    capacityNotes: spec.capacity,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.architectureBlueprints = [bp, ...(s.architectureBlueprints || [])].slice(0, 25);
  });
  return bp;
}

export function toggleIncidentPlaybookStep(playbookId: string, stepId: string): IncidentPlaybook {
  let updated!: IncidentPlaybook;
  updateState((s) => {
    const base =
      s.incidentPlaybooks && s.incidentPlaybooks.length > 0
        ? s.incidentPlaybooks
        : createDefaultIncidentPlaybooks();
    const pb = base.find((p) => p.id === playbookId);
    if (!pb) throw new Error('Playbook nem található.');
    const st = pb.steps.find((x) => x.id === stepId);
    if (!st) throw new Error('Lépés nem található.');
    st.done = !st.done;
    s.incidentPlaybooks = base;
    updated = { ...pb, steps: [...pb.steps] };
  });
  return updated;
}

export function auditSqlQuery(sql: string): {
  riskLevel: 'low' | 'medium' | 'high';
  findings: string[];
  recommendations: string[];
} {
  const clean = sql.trim();
  if (!clean) throw new Error('SQL lekérdezés megadása kötelező.');
  const upper = clean.toUpperCase();
  const findings: string[] = [];
  const recommendations: string[] = [];

  if (/\bSELECT\s+\*/i.test(upper)) {
    findings.push('SELECT * használata: felesleges I/O és hálózati adatforgalom.');
    recommendations.push('Sorold fel név szerint csak a szükséges oszlopokat.');
  }
  if (
    (/\bDELETE\s+FROM\b/i.test(upper) || /\bUPDATE\b/i.test(upper)) &&
    !/\bWHERE\b/i.test(upper)
  ) {
    findings.push(
      'KRITIKUS: UPDATE vagy DELETE záradék WHERE feltétel nélkül — az összes sort módosíthatja!'
    );
  }
  if (/\b(DROP|TRUNCATE)\s+(TABLE|DATABASE)\b/i.test(upper)) {
    findings.push('Destruktív DDL művelet (DROP/TRUNCATE) észlelve.');
  }
  if (/(\$\{|\+\s*['"]|'\s*OR\s*'1'='1)/i.test(clean)) {
    findings.push('Potenciális SQL injection / sztring összefűzéses paraméterátadás.');
    recommendations.push('Használj paraméterezett lekérdezést (? vagy $1 helyőrzőkkel).');
  }
  if (/\bLIKE\s+'%/i.test(upper)) {
    findings.push("Vezető wildcard LIKE '%...' nem tud B-Tree indexet használni.");
    recommendations.push('Nagy táblán használj FTS5 vagy pg_trgm indexet.');
  }

  const riskLevel: 'low' | 'medium' | 'high' = findings.some(
    (f) => f.includes('KRITIKUS') || f.includes('injection') || f.includes('DROP')
  )
    ? 'high'
    : findings.length > 0
      ? 'medium'
      : 'low';

  if (findings.length === 0)
    findings.push('Nem található nyilvánvaló SQL hiba vagy biztonsági kockázat.');
  return { riskLevel, findings, recommendations };
}

export function lintInfraManifest(rawManifest: string): {
  issueCount: number;
  issues: Array<{ severity: 'high' | 'medium' | 'info'; message: string }>;
} {
  const clean = rawManifest.trim();
  if (!clean) throw new Error('Konfiguráció vagy Dockerfile/Compose megadása kötelező.');
  const issues: Array<{ severity: 'high' | 'medium' | 'info'; message: string }> = [];

  if (/:latest\b/i.test(clean)) {
    issues.push({
      severity: 'medium',
      message:
        'Rögzítetlen `:latest` image verzió — használj konkrét verzió-tagot a reprodukálhatósághoz.',
    });
  }
  if (/privileged:\s*true/i.test(clean)) {
    issues.push({
      severity: 'high',
      message: '`privileged: true` kritikus biztonsági kockázat — kerüld vagy szűkítsd cap_add-ra.',
    });
  }
  if (/USER\s+root/i.test(clean)) {
    issues.push({
      severity: 'medium',
      message: 'Konténer root felhasználóval fut — ajánlott nem-root USER beállítása.',
    });
  }
  if (/services:/i.test(clean) && !/healthcheck:/i.test(clean)) {
    issues.push({
      severity: 'info',
      message: 'Hiányzó `healthcheck:` definíció a Docker Compose szolgáltatásból.',
    });
  }
  if (/services:/i.test(clean) && !/mem_limit|memory:/i.test(clean)) {
    issues.push({
      severity: 'info',
      message:
        'Nincs memóriakorlát (`mem_limit` / `resources.limits.memory`) megadva — Raspberry Pi-n erősen ajánlott.',
    });
  }
  if (/0\.0\.0\.0:22\b/.test(clean)) {
    issues.push({ severity: 'high', message: 'SSH port publikusan minden interfészre kötve.' });
  }

  return { issueCount: issues.length, issues };
}
