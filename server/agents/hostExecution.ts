import { type Agent } from '../../shared/types';
import {
  detectSudoPasswordError,
  formatExecTimeoutMessage,
  formatSudoMissingNopasswdMessage,
  getExecTimeoutForCommand,
  isExecTimeoutError,
  rewriteSudoNonInteractive,
  runTrackedHostCommand,
} from '../security/autonomyProfile';
import {
  assertHostPermission,
  detectDestructiveOperation,
  parseSafeAllowlistedHostCommand,
  requireDestructiveApproval,
  shouldRequireDangerousExecApproval,
} from '../security/permissionGate';
import { appendAuditLog, getState, updateState } from '../state/store';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export function executeHostCommandForAgent(
  agent: Agent,
  command: string
): {
  executed: boolean;
  pendingApproval?: boolean;
  approvalId?: string;
  stdout: string;
  stderr: string;
} {
  assertHostPermission(`exec:${command}`, agent.id);
  const currentSettings = getState().settings;
  const { timeoutSec, timeoutMs } = getExecTimeoutForCommand(command, currentSettings);

  const safeCmd = parseSafeAllowlistedHostCommand(command);
  if (safeCmd.allowed) {
    try {
      const out = execFileSync(safeCmd.bin, safeCmd.args, {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: timeoutMs,
        shell: false,
      });
      const prefix = String(out || '')
        .trim()
        .slice(0, 180);
      appendAuditLog({
        type: 'action',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `[${new Date().toISOString()}] Parancs (allowlist, shell:false, timeout: ${timeoutSec}s) végrehajtva: ${safeCmd.bin} ${safeCmd.args.join(' ')}${prefix ? ` | Kimenet: ${prefix}` : ''}`,
        verifiedExecution: true,
      });
      return { executed: true, stdout: out, stderr: '' };
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const msg = isExecTimeoutError(err) ? formatExecTimeoutMessage(timeoutSec) : rawMsg;
      appendAuditLog({
        type: 'action',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `[${new Date().toISOString()}] Parancs sikertelen (${command}): ${msg.slice(0, 180)}`,
        verifiedExecution: true,
      });
      return { executed: false, stdout: '', stderr: msg };
    }
  }

  const destructive = detectDestructiveOperation(command);
  if (shouldRequireDangerousExecApproval()) {
    const actionType = destructive.type || 'destructive_shell';
    const actionTitle =
      destructive.title || `Nem engedélylistás parancs futtatása (${safeCmd.reason})`;
    const req = requireDestructiveApproval(actionType, actionTitle, command, agent.name);
    void import('../telegram/bot').then((m) => m.notifyApprovalToTelegram(req)).catch(() => {});
    return {
      executed: false,
      pendingApproval: true,
      approvalId: req.id,
      stdout: '',
      stderr: `Jóváhagyás szükséges a parancs futtatása előtt (${actionTitle}). Jóváhagyási azonosító: ${req.id}`,
    };
  }

  const effectiveCommand = rewriteSudoNonInteractive(command);
  const startedAt = new Date().toISOString();
  appendAuditLog({
    type: 'security',
    sourceAgentId: agent.id,
    sourceAgentName: agent.name,
    message: `[VESZÉLYES ZÓNA] [${startedAt}] Jóváhagyás nélküli parancsvégrehajtás indítva (timeout=${timeoutSec}s): ${effectiveCommand}`,
    verifiedExecution: true,
  });

  try {
    const out = execFileSync('sh', ['-c', effectiveCommand], {
      cwd: process.cwd(),
      encoding: 'utf8',
      timeout: timeoutMs,
      shell: false,
    });
    const prefix = String(out || '')
      .trim()
      .slice(0, 180);
    appendAuditLog({
      type: 'action',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `[${new Date().toISOString()}] Parancs (Veszélyes Zóna) végrehajtva: ${effectiveCommand}${prefix ? ` | Kimenet: ${prefix}` : ''}`,
      verifiedExecution: true,
    });
    return { executed: true, stdout: out, stderr: '' };
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const stderrText =
      err && typeof err === 'object' && 'stderr' in err
        ? String((err as { stderr?: unknown }).stderr ?? '')
        : '';
    const msg = isExecTimeoutError(err)
      ? formatExecTimeoutMessage(timeoutSec)
      : detectSudoPasswordError(stderrText || rawMsg)
        ? `${formatSudoMissingNopasswdMessage()}\nRészlet: ${(stderrText || rawMsg).slice(0, 200)}`
        : rawMsg;
    appendAuditLog({
      type: 'action',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `[${new Date().toISOString()}] Parancs sikertelen (${effectiveCommand}): ${msg.slice(0, 180)}`,
      verifiedExecution: true,
    });
    return { executed: false, stdout: '', stderr: msg };
  }
}

export async function executeHostCommandForAgentAsync(
  agent: Agent,
  command: string
): Promise<{
  executed: boolean;
  pendingApproval?: boolean;
  approvalId?: string;
  stdout: string;
  stderr: string;
}> {
  assertHostPermission(`exec:${command}`, agent.id);
  const safeCmd = parseSafeAllowlistedHostCommand(command);
  if (safeCmd.allowed) {
    const { timeoutSec } = getExecTimeoutForCommand(command, getState().settings);
    const res = await runTrackedHostCommand({
      bin: safeCmd.bin,
      args: safeCmd.args,
      timeoutSec,
    });
    const outPrefix = (res.stdout || res.stderr || '').trim().slice(0, 180);
    appendAuditLog({
      type: 'action',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `[${new Date().toISOString()}] Parancs (allowlist, shell:false) ${res.ok ? 'végrehajtva' : 'sikertelen'}: ${safeCmd.bin} ${safeCmd.args.join(' ')}${outPrefix ? ` | Kimenet: ${outPrefix}` : ''}`,
      verifiedExecution: true,
    });
    return { executed: res.ok, stdout: res.stdout, stderr: res.ok ? '' : res.stderr };
  }

  const destructive = detectDestructiveOperation(command);
  if (shouldRequireDangerousExecApproval()) {
    const actionType = destructive.type || 'destructive_shell';
    const actionTitle =
      destructive.title || `Nem engedélylistás parancs futtatása (${safeCmd.reason})`;
    const req = requireDestructiveApproval(actionType, actionTitle, command, agent.name);
    void import('../telegram/bot').then((m) => m.notifyApprovalToTelegram(req)).catch(() => {});
    return {
      executed: false,
      pendingApproval: true,
      approvalId: req.id,
      stdout: '',
      stderr: `Jóváhagyás szükséges a parancs futtatása előtt (${actionTitle}). Jóváhagyási azonosító: ${req.id}`,
    };
  }

  const effectiveCommand = rewriteSudoNonInteractive(command);
  const { timeoutSec } = getExecTimeoutForCommand(effectiveCommand, getState().settings);
  const res = await runTrackedHostCommand({
    bin: 'sh',
    args: ['-c', effectiveCommand],
    timeoutSec,
  });
  const outPrefix = (res.stdout || res.stderr || '').trim().slice(0, 180);
  appendAuditLog({
    type: 'security',
    sourceAgentId: agent.id,
    sourceAgentName: agent.name,
    message: `[VESZÉLYES ZÓNA] [${new Date().toISOString()}] Parancs=${effectiveCommand} | Állapot=${res.ok ? 'OK' : 'HIBA'} | Kimenet=${outPrefix || '(üres)'}`,
    verifiedExecution: true,
  });
  return { executed: res.ok, stdout: res.stdout, stderr: res.ok ? '' : res.stderr };
}

export const AGENT_BLOCKED_PATH_RE =
  /(^|\/)(\.env(\..*)?|\.secrets(\.[^/]+)?|\.state\.json.*|\.config\.json|novaswarm\.sqlite.*|\.git(\/|$)|backups(\/|$))/i;

export function resolveAgentSafePath(filePath: string): string {
  const rootReal = fs.realpathSync(process.cwd());
  const abs = path.resolve(rootReal, filePath);
  const rel = path.relative(rootReal, abs).replace(/\\/g, '/');
  if (!rel || rel === '..' || rel.startsWith('../') || path.isAbsolute(rel)) {
    throw new Error(
      `Hozzáférés megtagadva: a munkakönyvtáron kívüli útvonal nem érhető el (${filePath}).`
    );
  }
  if (AGENT_BLOCKED_PATH_RE.test(rel)) {
    throw new Error(`Védett titkos vagy rendszerfájl nem érhető el ágens által: ${rel}`);
  }
  if (fs.existsSync(abs)) {
    const realTarget = fs.realpathSync(abs);
    if (realTarget !== rootReal && !realTarget.startsWith(rootReal + path.sep)) {
      throw new Error(`Symlink kilépés blokkolva: ${filePath}`);
    }
  } else {
    let probe = path.dirname(abs);
    while (probe && !fs.existsSync(probe)) {
      const parent = path.dirname(probe);
      if (parent === probe) break;
      probe = parent;
    }
    if (fs.existsSync(probe)) {
      const realParent = fs.realpathSync(probe);
      if (realParent !== rootReal && !realParent.startsWith(rootReal + path.sep)) {
        throw new Error(`Symlink kilépés blokkolva a szülőkönyvtárban: ${filePath}`);
      }
    }
  }
  return abs;
}

export function hostReadFileForAgent(agentId: string, filePath: string): string {
  assertHostPermission(`read_file:${filePath}`, agentId);
  const abs = resolveAgentSafePath(filePath);
  return fs.readFileSync(abs, 'utf8');
}

export function hostWriteFileForAgent(agentId: string, filePath: string, content: string): void {
  assertHostPermission(`write_file:${filePath}`, agentId);
  const abs = resolveAgentSafePath(filePath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
  appendAuditLog({
    type: 'action',
    sourceAgentId: agentId,
    sourceAgentName: agentId,
    message: `Fájl írva: ${filePath}`,
    verifiedExecution: true,
  });
}

export function auditRecentCycle(): {
  status: 'nominal' | 'warning' | 'alert';
  discrepancies: string[];
  summary: string;
} {
  const state = getState();
  const recentLogs = state.auditLogs.slice(-25);
  const recentMessages = state.messages.slice(-10).filter((m) => m.senderType === 'agent');

  const verifiedActions = new Set(
    recentLogs
      .filter(
        (l) =>
          l.verifiedExecution === true &&
          (l.type === 'action' || l.type === 'terminal' || l.type === 'kanban')
      )
      .map((l) => l.sourceAgentId)
  );

  const discrepancies: string[] = [];
  const claimRegex =
    /\b(telepítettem|lefuttattam|létrehoztam a fájlt|módosítottam a rendszert|installed|executed command|created file)\b/i;

  for (const msg of recentMessages) {
    const hasToolProof =
      (msg.toolTrace && msg.toolTrace.some((t) => t.ok)) || verifiedActions.has(msg.senderId);
    if (claimRegex.test(msg.content) && !hasToolProof) {
      discrepancies.push(
        `Eltérés (${msg.senderName}): végrehajtást állított ("${msg.content.slice(0, 70)}..."), de nem található igazolt parancs/fájl végrehajtási napló.`
      );
    }
  }

  const status: 'nominal' | 'warning' | 'alert' = discrepancies.length > 0 ? 'warning' : 'nominal';
  const summary =
    discrepancies.length > 0
      ? `${discrepancies.length} eltérés észlelve az utolsó körben.`
      : 'Minden rendben — az állítások összhangban vannak a végrehajtási naplókkal.';

  updateState((s) => {
    s.supervisor.lastAuditAt = new Date().toISOString();
    s.supervisor.status = status;
    s.supervisor.lastSummary = summary;
    s.supervisor.discrepanciesFound += discrepancies.length;
  });

  if (discrepancies.length > 0) {
    for (const d of discrepancies) {
      appendAuditLog({
        type: 'supervisor',
        sourceAgentId: 'supervisor-auditor',
        sourceAgentName: 'Felügyelő Auditor',
        message: d,
        verifiedExecution: true,
      });
    }
  }

  return { status, discrepancies, summary };
}
