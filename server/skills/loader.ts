import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Skill } from '../../shared/types';
import { runInSupervisorSandbox } from '../sandbox/supervisorSandbox';
import { appendAuditLog, getState, updateState } from '../state/store';

function getSkillsDir(): string {
  return path.join(process.cwd(), 'skills');
}

function toSafeSlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'skill';
}

export function buildDefaultSkillTestCode(skillName: string, skillCode: string): string {
  const exportsRun = /\bexport\s+(async\s+)?function\s+run\b|\bmodule\.exports\b|\bfunction\s+run\b/.test(skillCode);
  return [
    `// Automatikus Skill egységteszt (${skillName})`,
    exportsRun
      ? `if (typeof run === 'function') { const res = await Promise.resolve(run('teszt-bemenet')); if (res === undefined || res === null) { throw new Error('A run() visszatérési értéke üres'); } if (typeof res === 'object' && 'ok' in res && res.ok === false) { throw new Error('A run() ok=false értékkel tért vissza'); } }`
      : `// Kimenet és futási stabilitás ellenőrzése`,
    `console.log('SKILL_TEST_OK:${toSafeSlug(skillName)}');`,
  ].join('\n');
}

function combineSkillAndTestForSandbox(code: string, testCode: string): string {
  const sanitizedCode = code.replace(/\bexport\s+(?=(async\s+)?function\s+|const\s+|let\s+)/g, '');
  const sanitizedTest = testCode.replace(/\bexport\s+/g, '');
  return `'use strict';\n(async () => {\n${sanitizedCode}\n;\n${sanitizedTest}\n})().catch((err) => { console.error(err && err.stack ? err.stack : String(err)); process.exit(1); });`;
}

function normalizeTags(tags?: string[], name = '', description = ''): string[] {
  const clean = new Set<string>();
  for (const t of tags || []) {
    const norm = String(t).trim().toLowerCase();
    if (norm) clean.add(norm);
  }
  if (clean.size === 0) {
    const tokens = `${name} ${description}`
      .toLowerCase()
      .split(/[^a-z0-9áéíóöőúüű_-]+/i)
      .filter((w) => w.length >= 4);
    for (const tok of tokens.slice(0, 5)) clean.add(tok);
  }
  return Array.from(clean);
}

export interface CreateSkillInput {
  name: string;
  description: string;
  code: string;
  testCode?: string;
  createdByAgentId: string;
  pitfalls?: string[];
  whenToUse?: string;
  steps?: string[];
  inputSchema?: Record<string, string>;
  exampleInput?: string;
  exampleOutput?: string;
  tags?: string[];
  sourceTaskHash?: string;
}

function runSandboxAndTest(name: string, code: string, customTestCode?: string): {
  status: Skill['status'];
  testCode: string;
  testPassed: boolean;
  sandboxReport: string;
  testReport: string;
} {
  const sandboxRes = runInSupervisorSandbox({
    scriptOrCommand: code,
    isNodeScript: true,
    timeoutMs: 4000,
  });

  const testCode =
    customTestCode && customTestCode.trim() ? customTestCode.trim() : buildDefaultSkillTestCode(name, code);

  const testSandboxRes = runInSupervisorSandbox({
    scriptOrCommand: combineSkillAndTestForSandbox(code, testCode),
    isNodeScript: true,
    timeoutMs: 4000,
  });

  const testPassed = testSandboxRes.passed;
  const bothPassed = sandboxRes.passed && testPassed;
  const status: Skill['status'] = bothPassed ? 'verified' : 'rejected';

  const stdoutText = sandboxRes.stdout.trim() || '(üres)';
  const stderrText = sandboxRes.stderr.trim();
  const sandboxReport = [
    `[${sandboxRes.isolationMode}] exit=${sandboxRes.exitCode} (${sandboxRes.durationMs}ms)`,
    `STDOUT: ${stdoutText}`,
    stderrText ? `STDERR: ${stderrText}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const testReport = [
    `[Skill Teszt / ${testSandboxRes.isolationMode}] ${testPassed ? 'SIKERES ✅' : 'ELBUKOTT ❌'} (exit=${testSandboxRes.exitCode}, ${testSandboxRes.durationMs}ms)`,
    testSandboxRes.stdout.trim() ? `STDOUT: ${testSandboxRes.stdout.trim()}` : '',
    testSandboxRes.stderr.trim() ? `STDERR: ${testSandboxRes.stderr.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { status, testCode, testPassed, sandboxReport, testReport };
}

export function createAndValidateSkill(input: CreateSkillInput): Skill {
  const id = `skill-${crypto.randomUUID().slice(0, 8)}`;
  const fileName = `${toSafeSlug(input.name)}-${id.slice(-4)}.js`;
  const skillsDir = getSkillsDir();
  if (!fs.existsSync(skillsDir)) {
    fs.mkdirSync(skillsDir, { recursive: true });
  }

  const absPath = path.join(skillsDir, path.basename(fileName));
  fs.writeFileSync(absPath, input.code, 'utf8');

  const validated = runSandboxAndTest(input.name, input.code, input.testCode);
  const pitfalls = Array.isArray(input.pitfalls) ? input.pitfalls.map((p) => p.trim()).filter(Boolean) : [];
  const now = new Date().toISOString();

  const skill: Skill = {
    id,
    name: input.name.trim(),
    description: input.description?.trim() || '',
    filePath: path.join('skills', path.basename(fileName)),
    code: input.code,
    testCode: validated.testCode,
    testPassed: validated.testPassed,
    testReport: validated.testReport,
    createdByAgentId: input.createdByAgentId || 'user',
    status: validated.status,
    sandboxReport: validated.sandboxReport,
    pitfalls,
    usageCount: 0,
    createdAt: now,
    updatedAt: now,
    whenToUse: input.whenToUse?.trim() || input.description?.trim() || '',
    steps: Array.isArray(input.steps) ? input.steps.map((s) => s.trim()).filter(Boolean) : [],
    inputSchema: input.inputSchema,
    exampleInput: input.exampleInput,
    exampleOutput: input.exampleOutput,
    version: 1,
    successCount: 0,
    failureCount: 0,
    deprecated: false,
    tags: normalizeTags(input.tags, input.name, input.description),
    sourceTaskHash: input.sourceTaskHash,
  };

  updateState((s) => {
    s.skills.push(skill);
  });

  appendAuditLog({
    type: 'skill',
    sourceAgentId: skill.createdByAgentId,
    sourceAgentName: skill.createdByAgentId,
    message: `Skill ${skill.status === 'verified' ? 'sandboxban és egységteszten jóváhagyva' : 'sandboxban vagy egységteszten elutasítva'}: ${skill.name}`,
    verifiedExecution: skill.status === 'verified',
  });

  return skill;
}

/**
 * A2: Auto-create or deduplicate-upgrade a reusable skill STRICTLY after a verified execution pass.
 */
export function autoCreateSkillFromVerifiedOutcome(params: {
  verified: boolean;
  name: string;
  description: string;
  whenToUse: string;
  steps: string[];
  code: string;
  testCode?: string;
  inputSchema?: Record<string, string>;
  exampleInput?: string;
  exampleOutput?: string;
  tags?: string[];
  createdByAgentId: string;
  sourceTaskKey?: string;
}): Skill | null {
  const state = getState();
  if (state.settings.skillAutoImproveEnabled === false) {
    return null;
  }
  if (!params.verified) {
    return null;
  }

  const slug = toSafeSlug(params.name);
  const sourceTaskHash = crypto
    .createHash('sha256')
    .update((params.sourceTaskKey || slug).toLowerCase())
    .digest('hex')
    .slice(0, 16);

  const validated = runSandboxAndTest(params.name, params.code, params.testCode);
  if (validated.status !== 'verified') {
    appendAuditLog({
      type: 'skill',
      sourceAgentId: params.createdByAgentId || 'skill-factory',
      sourceAgentName: 'Önfejlesztő Skill Tár',
      message: `Automatikus skill előléptetés elvetve (sandbox/teszt sikertelen): ${params.name}`,
      verifiedExecution: false,
    });
    return null;
  }

  const existing = state.skills.find(
    (sk) =>
      (sk.sourceTaskHash && sk.sourceTaskHash === sourceTaskHash) ||
      toSafeSlug(sk.name) === slug
  );

  if (existing) {
    let updatedSkill: Skill | null = null;
    const now = new Date().toISOString();
    const skillsDir = getSkillsDir();
    if (!fs.existsSync(skillsDir)) fs.mkdirSync(skillsDir, { recursive: true });
    const absPath = path.join(process.cwd(), existing.filePath || path.join('skills', `${slug}.js`));
    fs.writeFileSync(absPath, params.code, 'utf8');

    updateState((s) => {
      const target = s.skills.find((sk) => sk.id === existing.id);
      if (!target) return;
      target.description = params.description.trim() || target.description;
      target.whenToUse = params.whenToUse.trim() || target.whenToUse;
      target.steps = params.steps.length > 0 ? params.steps : target.steps;
      target.code = params.code;
      target.testCode = validated.testCode;
      target.testPassed = true;
      target.testReport = validated.testReport;
      target.sandboxReport = validated.sandboxReport;
      target.status = 'verified';
      target.deprecated = false;
      target.deprecatedReason = undefined;
      target.version = (target.version ?? 1) + 1;
      target.inputSchema = params.inputSchema || target.inputSchema;
      target.exampleInput = params.exampleInput || target.exampleInput;
      target.exampleOutput = params.exampleOutput || target.exampleOutput;
      target.tags = Array.from(new Set([...(target.tags || []), ...normalizeTags(params.tags, params.name, params.description)]));
      target.sourceTaskHash = sourceTaskHash;
      target.updatedAt = now;
      updatedSkill = { ...target };
    });

    if (updatedSkill) {
      appendAuditLog({
        type: 'skill',
        sourceAgentId: params.createdByAgentId || 'skill-factory',
        sourceAgentName: 'Önfejlesztő Skill Tár',
        message: `Meglévő skill frissítve és verziózva (v${(updatedSkill as Skill).version}): ${(updatedSkill as Skill).name}`,
        verifiedExecution: true,
      });
    }
    return updatedSkill;
  }

  return createAndValidateSkill({
    name: params.name,
    description: params.description,
    code: params.code,
    testCode: validated.testCode,
    createdByAgentId: params.createdByAgentId,
    whenToUse: params.whenToUse,
    steps: params.steps,
    inputSchema: params.inputSchema,
    exampleInput: params.exampleInput,
    exampleOutput: params.exampleOutput,
    tags: params.tags,
    sourceTaskHash,
  });
}

export function runSkillSelfTest(skillId: string, customTestCode?: string): Skill | null {
  const state = getState();
  const existing = state.skills.find((sk) => sk.id === skillId);
  if (!existing) return null;

  const testCode =
    customTestCode && customTestCode.trim()
      ? customTestCode.trim()
      : existing.testCode?.trim() || buildDefaultSkillTestCode(existing.name, existing.code);

  const res = runInSupervisorSandbox({
    scriptOrCommand: combineSkillAndTestForSandbox(existing.code, testCode),
    isNodeScript: true,
    timeoutMs: 4000,
  });

  const testReport = [
    `[Skill Teszt / ${res.isolationMode}] ${res.passed ? 'SIKERES ✅' : 'ELBUKOTT ❌'} (exit=${res.exitCode}, ${res.durationMs}ms)`,
    res.stdout.trim() ? `STDOUT: ${res.stdout.trim()}` : '',
    res.stderr.trim() ? `STDERR: ${res.stderr.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  let updated: Skill | null = null;
  updateState((s) => {
    const target = s.skills.find((sk) => sk.id === skillId);
    if (!target) return;
    target.testCode = testCode;
    target.testPassed = res.passed;
    target.testReport = testReport;
    target.status = res.passed ? 'verified' : 'rejected';
    target.updatedAt = new Date().toISOString();
    updated = { ...target };
  });

  appendAuditLog({
    type: 'skill',
    sourceAgentId: 'skill-factory',
    sourceAgentName: 'Skill Önteszt',
    message: `Skill egységteszt (${existing.name}): ${res.passed ? 'SIKERES' : 'SIKERTELEN'}`,
    verifiedExecution: res.passed,
  });

  return updated;
}

export function recordSkillExecutionOutcome(skillId: string, ok: boolean, pitfallNote?: string): Skill | null {
  let updated: Skill | null = null;
  let becameDeprecated = false;
  const now = new Date().toISOString();

  updateState((s) => {
    const target = s.skills.find((sk) => sk.id === skillId);
    if (!target) return;
    target.usageCount = (target.usageCount ?? 0) + 1;
    target.lastUsedAt = now;
    target.updatedAt = now;
    if (ok) {
      target.successCount = (target.successCount ?? 0) + 1;
    } else {
      target.failureCount = (target.failureCount ?? 0) + 1;
      if (pitfallNote && pitfallNote.trim()) {
        const clean = pitfallNote.trim().slice(0, 180);
        const existingPitfalls = target.pitfalls || [];
        if (!existingPitfalls.includes(clean)) {
          target.pitfalls = [...existingPitfalls, clean].slice(-12);
        }
      }
      const succ = target.successCount ?? 0;
      const fail = target.failureCount ?? 0;
      if (fail >= 3 && fail > succ && !target.deprecated) {
        target.deprecated = true;
        target.deprecatedReason = `Automatikusan elavultnak jelölve: ${fail} sikertelen vs. ${succ} sikeres futás.`;
        becameDeprecated = true;
      }
    }
    updated = { ...target };
  });

  if (becameDeprecated && updated) {
    appendAuditLog({
      type: 'skill',
      sourceAgentId: 'skill-factory',
      sourceAgentName: 'Skill Minőségőr',
      message: `Skill automatikusan elavultnak jelölve (${(updated as Skill).name}): ${(updated as Skill).deprecatedReason}`,
      verifiedExecution: true,
    });
  }

  return updated;
}

export function executeSkillInSandbox(
  skillId: string,
  input?: unknown
): {
  ok: boolean;
  skillId: string;
  skillName: string;
  stdout: string;
  stderr: string;
  isolationMode: string;
  durationMs: number;
  deprecated: boolean;
} {
  const existing = getState().skills.find((sk) => sk.id === skillId);
  if (!existing) {
    throw new Error(`Skill nem található: ${skillId}`);
  }
  if (existing.deprecated) {
    throw new Error(`A skill elavultnak (deprecated) van jelölve: ${existing.name}`);
  }

  const sanitizedCode = existing.code.replace(/\bexport\s+(?=(async\s+)?function\s+|const\s+|let\s+)/g, '');
  const serializedInput = JSON.stringify(input ?? '');
  const runnerScript = [
    `'use strict';`,
    `(async () => {`,
    sanitizedCode,
    `if (typeof run === 'function') {`,
    `  const __res = await Promise.resolve(run(${serializedInput}));`,
    `  console.log(typeof __res === 'string' ? __res : JSON.stringify(__res));`,
    `}`,
    `})().catch((err) => { console.error(err && err.stack ? err.stack : String(err)); process.exit(1); });`,
  ].join('\n');

  const res = runInSupervisorSandbox({
    scriptOrCommand: runnerScript,
    isNodeScript: true,
    timeoutMs: 5000,
  });

  const updated = recordSkillExecutionOutcome(
    skillId,
    res.passed,
    res.passed ? undefined : (res.stderr || res.stdout || `exit=${res.exitCode}`)
  );

  appendAuditLog({
    type: 'skill',
    sourceAgentId: 'skill-runner',
    sourceAgentName: 'Sandbox Skill Futtató',
    message: `Skill futtatva sandboxban (${existing.name}): ${res.passed ? 'SIKER' : 'HIBA'} (${res.durationMs}ms)`,
    verifiedExecution: res.passed,
  });

  return {
    ok: res.passed,
    skillId: existing.id,
    skillName: existing.name,
    stdout: res.stdout.trim(),
    stderr: res.stderr.trim(),
    isolationMode: res.isolationMode,
    durationMs: res.durationMs,
    deprecated: Boolean(updated?.deprecated),
  };
}

export function searchRelevantSkills(query: string, limit = 5): Skill[] {
  const active = getState().skills.filter((sk) => sk.status === 'verified' && !sk.deprecated);
  if (active.length === 0) return [];
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9áéíóöőúüű_-]+/i)
    .filter((t) => t.length >= 2);

  if (terms.length === 0) {
    return active
      .slice()
      .sort((a, b) => (b.successCount ?? 0) + (b.usageCount ?? 0) - ((a.successCount ?? 0) + (a.usageCount ?? 0)))
      .slice(0, limit);
  }

  const scored = active.map((sk) => {
    const hay = [
      sk.name,
      sk.description,
      sk.whenToUse || '',
      (sk.tags || []).join(' '),
      (sk.steps || []).join(' '),
    ]
      .join(' ')
      .toLowerCase();

    let score = 0;
    for (const term of terms) {
      if (sk.name.toLowerCase().includes(term)) score += 4;
      else if ((sk.tags || []).some((t) => t.toLowerCase().includes(term))) score += 3;
      else if (hay.includes(term)) score += 2;
    }
    const succ = sk.successCount ?? 0;
    const fail = sk.failureCount ?? 0;
    if (succ > fail) score += 0.5;
    return { sk, score };
  });

  return scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.sk);
}

export function updateSkill(
  skillId: string,
  patch: Partial<{
    name: string;
    description: string;
    whenToUse: string;
    steps: string[];
    code: string;
    testCode: string;
    exampleInput: string;
    exampleOutput: string;
    tags: string[];
    deprecated: boolean;
    deprecatedReason: string;
  }>
): Skill | null {
  const existing = getState().skills.find((sk) => sk.id === skillId);
  if (!existing) return null;

  const nextName = patch.name !== undefined ? patch.name.trim() || existing.name : existing.name;
  const nextCode = patch.code !== undefined ? patch.code : existing.code;
  const nextTest = patch.testCode !== undefined ? patch.testCode : existing.testCode;

  let revalidated: ReturnType<typeof runSandboxAndTest> | null = null;
  if (patch.code !== undefined || patch.testCode !== undefined) {
    revalidated = runSandboxAndTest(nextName, nextCode, nextTest);
    const absPath = path.join(process.cwd(), existing.filePath);
    const dir = path.dirname(absPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(absPath, nextCode, 'utf8');
  }

  let updated: Skill | null = null;
  updateState((s) => {
    const target = s.skills.find((sk) => sk.id === skillId);
    if (!target) return;
    target.name = nextName;
    if (patch.description !== undefined) target.description = patch.description.trim();
    if (patch.whenToUse !== undefined) target.whenToUse = patch.whenToUse.trim();
    if (patch.steps !== undefined) target.steps = patch.steps.map((x) => x.trim()).filter(Boolean);
    if (patch.exampleInput !== undefined) target.exampleInput = patch.exampleInput;
    if (patch.exampleOutput !== undefined) target.exampleOutput = patch.exampleOutput;
    if (patch.tags !== undefined) target.tags = normalizeTags(patch.tags, target.name, target.description);
    if (patch.deprecated !== undefined) {
      target.deprecated = patch.deprecated;
      target.deprecatedReason = patch.deprecated ? (patch.deprecatedReason || 'Tulajdonos által elavultnak jelölve') : undefined;
    }
    if (revalidated) {
      target.code = nextCode;
      target.testCode = revalidated.testCode;
      target.testPassed = revalidated.testPassed;
      target.testReport = revalidated.testReport;
      target.sandboxReport = revalidated.sandboxReport;
      target.status = revalidated.status;
      target.version = (target.version ?? 1) + 1;
    }
    target.updatedAt = new Date().toISOString();
    updated = { ...target };
  });

  if (updated) {
    appendAuditLog({
      type: 'skill',
      sourceAgentId: 'skill-store',
      sourceAgentName: 'Skill Tár',
      message: `Skill szerkesztve (${(updated as Skill).name}, v${(updated as Skill).version ?? 1})`,
      verifiedExecution: true,
    });
  }
  return updated;
}

export function deleteSkill(skillId: string): boolean {
  const existing = getState().skills.find((sk) => sk.id === skillId);
  if (!existing) return false;

  updateState((s) => {
    s.skills = s.skills.filter((sk) => sk.id !== skillId);
  });

  try {
    const skillsRoot = path.resolve(getSkillsDir());
    const targetFile = path.resolve(process.cwd(), existing.filePath);
    if (targetFile.startsWith(skillsRoot) && fs.existsSync(targetFile)) {
      fs.unlinkSync(targetFile);
    }
  } catch {
    // non-fatal file cleanup
  }

  appendAuditLog({
    type: 'skill',
    sourceAgentId: 'skill-store',
    sourceAgentName: 'Skill Tár',
    message: `Skill törölve: ${existing.name} (${skillId})`,
    verifiedExecution: true,
  });
  return true;
}

export function exportSkillsBundle(): {
  version: number;
  exportedAt: string;
  skills: Array<Partial<Skill>>;
} {
  const skills = getState().skills.map((sk) => ({
    name: sk.name,
    description: sk.description,
    whenToUse: sk.whenToUse,
    steps: sk.steps,
    inputSchema: sk.inputSchema,
    exampleInput: sk.exampleInput,
    exampleOutput: sk.exampleOutput,
    code: sk.code,
    testCode: sk.testCode,
    tags: sk.tags,
    pitfalls: sk.pitfalls,
    version: sk.version ?? 1,
  }));
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    skills,
  };
}

export function importSkillsBundle(items: Array<Partial<Skill>>): {
  imported: Skill[];
  skipped: string[];
} {
  const imported: Skill[] = [];
  const skipped: string[] = [];

  for (const item of items) {
    if (!item?.name?.trim() || !item?.code?.trim()) {
      skipped.push(item?.name || 'névtelen');
      continue;
    }
    const existingNames = new Set(getState().skills.map((s) => toSafeSlug(s.name)));
    if (existingNames.has(toSafeSlug(item.name))) {
      skipped.push(`${item.name} (már létezik)`);
      continue;
    }
    const created = createAndValidateSkill({
      name: item.name,
      description: item.description || 'Importált skill',
      code: item.code,
      testCode: item.testCode,
      createdByAgentId: 'skill-import',
      pitfalls: item.pitfalls,
      whenToUse: item.whenToUse,
      steps: item.steps,
      inputSchema: item.inputSchema,
      exampleInput: item.exampleInput,
      exampleOutput: item.exampleOutput,
      tags: item.tags,
    });
    imported.push(created);
  }

  return { imported, skipped };
}

export function addSkillPitfall(skillId: string, pitfall: string): Skill | null {
  const clean = pitfall.trim();
  if (!clean) return null;

  let updated: Skill | null = null;
  updateState((s) => {
    const target = s.skills.find((sk) => sk.id === skillId);
    if (!target) return;
    const existing = target.pitfalls || [];
    if (!existing.includes(clean)) {
      target.pitfalls = [...existing, clean];
    }
    updated = { ...target, pitfalls: [...(target.pitfalls || [])] };
  });

  if (updated) {
    appendAuditLog({
      type: 'skill',
      sourceAgentId: 'skill-factory',
      sourceAgentName: 'Skill Gyár',
      message: `Tanult buktató hozzáadva (${(updated as Skill).name}): ${clean}`,
      verifiedExecution: true,
    });
  }

  return updated;
}

export function recordSkillUsage(skillId: string): void {
  updateState((s) => {
    const target = s.skills.find((sk) => sk.id === skillId);
    if (!target) return;
    target.usageCount = (target.usageCount ?? 0) + 1;
    target.lastUsedAt = new Date().toISOString();
  });
}

export function buildProgressiveSkillsIndex(taskHint?: string): string {
  const activeVerified = getState().skills.filter((s) => s.status === 'verified' && !s.deprecated);
  if (activeVerified.length === 0) return '';

  const prioritized = taskHint?.trim() ? searchRelevantSkills(taskHint, 6) : [];
  const prioritizedIds = new Set(prioritized.map((s) => s.id));
  const ordered = [
    ...prioritized,
    ...activeVerified.filter((s) => !prioritizedIds.has(s.id)).slice(0, 10),
  ];

  return ordered
    .map((s) => {
      const pitfallsPart =
        s.pitfalls && s.pitfalls.length > 0 ? ` | Buktatók: ${s.pitfalls.join('; ')}` : '';
      const whenPart = s.whenToUse ? ` | Mikor használd: ${s.whenToUse}` : '';
      const stepsPart = s.steps && s.steps.length > 0 ? ` | Lépések: ${s.steps.slice(0, 4).join(' -> ')}` : '';
      const testBadge = s.testPassed === true ? 'teszt:OK' : s.testPassed === false ? 'teszt:HIBA' : 'teszt:-';
      const scoreBadge = `siker:${s.successCount ?? 0}/hiba:${s.failureCount ?? 0}`;
      return `- ${s.name} (${s.id}, v${s.version ?? 1}): ${s.description || 'Egyedi skill'}${whenPart}${stepsPart} [fájl: ${s.filePath}, használat: ${s.usageCount ?? 0}, ${scoreBadge}, ${testBadge}]${pitfallsPart}`;
    })
    .join('\n');
}
