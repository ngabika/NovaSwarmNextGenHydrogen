import { runInSupervisorSandbox } from '../sandbox/supervisorSandbox';
import {
  getExecTimeoutForCommand,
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
import { createSecuritySnapshot, runSecurityWatchdog } from '../security/totalAutonomy';
import { assertNotForbiddenModificationZone } from '../selfmod/gitGuard';
import { appendAuditLog } from '../state/store';
import fs from 'node:fs';
import path from 'node:path';
import type { AgentToolContext, AgentToolResult } from './toolContext';

export async function handleHostFileTool(ctx: AgentToolContext): Promise<AgentToolResult | null> {
  const { agent, toolName, args, isolationMode, hasUntrustedContext, isSandboxed } = ctx;
  if (toolName === 'exec_shell') {
    const command = String(args.command || '').trim();
    if (!command) throw new Error('Parancs hiányzik.');

    if (isSandboxed) {
      const res = runInSupervisorSandbox({ scriptOrCommand: command, isNodeScript: false });
      const out = `SANDBOX (${res.isolationMode}, exit=${res.exitCode}):\n${res.stdout || res.stderr}`;
      return {
        step: {
          tool: 'exec_shell',
          args: { command },
          ok: res.passed,
          sandboxed: true,
          outputPreview: out.slice(0, 240),
        },
        observation: out,
      };
    }

    assertHostPermission(`exec:${command}`, agent.id);
    const { timeoutSec } = getExecTimeoutForCommand(command);
    const safeCmd = parseSafeAllowlistedHostCommand(command);
    if (safeCmd.allowed) {
      const execRes = await runTrackedHostCommand({
        bin: safeCmd.bin,
        args: safeCmd.args,
        timeoutSec,
      });
      const combined = execRes.ok
        ? execRes.stdout
        : execRes.errorMessage || execRes.stderr || 'Parancs sikertelen.';
      const outputPrefix = combined.replace(/\s+/g, ' ').trim().slice(0, 140) || '(üres kimenet)';
      appendAuditLog({
        type: 'action',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `Tool exec_shell (allowlist, shell:false, ${new Date().toISOString()}): ${safeCmd.bin} ${safeCmd.args.join(' ')} | kimenet: ${outputPrefix}`,
        verifiedExecution: execRes.ok,
      });
      return {
        step: {
          tool: 'exec_shell',
          args: { command },
          ok: execRes.ok,
          sandboxed: false,
          outputPreview: combined.slice(0, 240),
        },
        observation: combined.slice(0, 3000) || '(üres kimenet)',
      };
    }

    const destructive = detectDestructiveOperation(command);
    if (shouldRequireDangerousExecApproval()) {
      const actionType = destructive.type || 'destructive_shell';
      const actionTitle =
        destructive.title || `Nem engedélylistás parancs futtatása (${safeCmd.reason})`;
      const req = requireDestructiveApproval(actionType, actionTitle, command, agent.name);
      void import('../telegram/bot').then((m) => m.notifyApprovalToTelegram(req)).catch(() => {});
      const msg = `Jóváhagyási sorba téve (${req.id}): ${actionTitle}`;
      return {
        step: {
          tool: 'exec_shell',
          args: { command },
          ok: false,
          sandboxed: false,
          outputPreview: msg,
        },
        observation: msg,
      };
    }

    const execCommand = rewriteSudoNonInteractive(command);
    const startedAtIso = new Date().toISOString();
    appendAuditLog({
      type: 'security',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `[VESZÉLYES ZÓNA] Jóváhagyás nélküli exec_shell végrehajtás (${startedAtIso}, timeout=${timeoutSec}s): ${execCommand}`,
      verifiedExecution: true,
    });
    const execRes = await runTrackedHostCommand({
      bin: 'sh',
      args: ['-c', execCommand],
      timeoutSec,
    });
    const combined = execRes.ok
      ? execRes.stdout
      : execRes.errorMessage || execRes.stderr || 'Parancs végrehajtása sikertelen.';
    const outputPrefix = combined.replace(/\s+/g, ' ').trim().slice(0, 140) || '(üres kimenet)';
    appendAuditLog({
      type: 'action',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `Tool exec_shell (Veszélyes Zóna, ${new Date().toISOString()}): ${execCommand} | státusz=${execRes.ok ? 'OK' : 'HIBA'} | kimenet: ${outputPrefix}`,
      verifiedExecution: execRes.ok,
    });
    return {
      step: {
        tool: 'exec_shell',
        args: { command },
        ok: execRes.ok,
        sandboxed: false,
        outputPreview: combined.slice(0, 240),
      },
      observation: combined.slice(0, 3000) || '(üres kimenet)',
    };
  }

  if (toolName === 'read_file') {
    const rel = String(args.path || '').trim();
    if (!rel) throw new Error('Fájlútvonal hiányzik.');
    if (isSandboxed) throw new Error('Elszigetelt (sandboxed) szálban a host fájlolvasás tiltva.');
    assertHostPermission(`read_file:${rel}`, agent.id);
    const cleanRel = assertNotForbiddenModificationZone(rel);
    const abs = path.resolve(process.cwd(), cleanRel);
    const content = fs.readFileSync(abs, 'utf8').slice(0, 4000);
    appendAuditLog({
      type: 'action',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `Tool read_file: ${cleanRel}`,
      verifiedExecution: true,
    });
    return {
      step: {
        tool: 'read_file',
        args: { path: cleanRel },
        ok: true,
        sandboxed: false,
        outputPreview: content.slice(0, 180),
      },
      observation: content,
    };
  }

  if (toolName === 'write_file') {
    const rel = String(args.path || '').trim();
    const content = String(args.content ?? '');
    if (!rel) throw new Error('Fájlútvonal hiányzik.');
    if (isSandboxed) throw new Error('Elszigetelt (sandboxed) szálban a host fájlírás tiltva.');
    assertHostPermission(`write_file:${rel}`, agent.id);
    const cleanRel = assertNotForbiddenModificationZone(rel);
    const abs = path.resolve(process.cwd(), cleanRel);
    const snap = createSecuritySnapshot(`write_file előtti mentés (${cleanRel})`, agent.id);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, 'utf8');
    const wd = await runSecurityWatchdog({
      snapshotId: snap.id,
      changeLabel: `write_file:${cleanRel}`,
    });
    appendAuditLog({
      type: 'action',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `Tool write_file: ${cleanRel} (Snapshot: ${snap.id}, Watchdog: ${wd.healthy ? 'OK' : 'ROLLBACK'})`,
      verifiedExecution: true,
    });
    return {
      step: {
        tool: 'write_file',
        args: { path: cleanRel },
        ok: wd.healthy,
        sandboxed: false,
        outputPreview: `Written ${content.length} bytes`,
      },
      observation: `Sikeres fájlírás: ${cleanRel} (${content.length} bájt). ${wd.message}`,
    };
  }

  /** M8: Surgical File Patch Tool */
  if (toolName === 'patch_file') {
    const rel = String(args.path || '').trim();
    const search = String(args.search ?? '');
    const replace = String(args.replace ?? '');
    if (!rel || !search) throw new Error('path és search paraméterek kötelezőek.');
    if (isSandboxed)
      throw new Error('Elszigetelt (sandboxed) szálban a host fájlmódosítás tiltva.');
    assertHostPermission(`patch_file:${rel}`, agent.id);
    const cleanRel = assertNotForbiddenModificationZone(rel);
    const abs = path.resolve(process.cwd(), cleanRel);
    if (!fs.existsSync(abs)) throw new Error(`Fájl nem található: ${cleanRel}`);
    const original = fs.readFileSync(abs, 'utf8');
    if (!original.includes(search)) {
      throw new Error(`A keresett szövegrészlet nem található a fájlban (${cleanRel}).`);
    }
    const snap = createSecuritySnapshot(`patch_file előtti mentés (${cleanRel})`, agent.id);
    const next = original.replace(search, replace);
    fs.writeFileSync(abs, next, 'utf8');
    const wd = await runSecurityWatchdog({
      snapshotId: snap.id,
      changeLabel: `patch_file:${cleanRel}`,
    });
    appendAuditLog({
      type: 'action',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `Tool patch_file: ${cleanRel} (Snapshot: ${snap.id}, Watchdog: ${wd.healthy ? 'OK' : 'ROLLBACK'})`,
      verifiedExecution: true,
    });
    return {
      step: {
        tool: 'patch_file',
        args: { path: cleanRel },
        ok: wd.healthy,
        sandboxed: false,
        outputPreview: `Patched ${cleanRel}`,
      },
      observation: `Sikeres célzott fájl-patch: ${cleanRel}. ${wd.message}`,
    };
  }

  /** M7 + M114: Upgraded HTML->Markdown Reader with SSRF URL safety check */
  return null;
}
