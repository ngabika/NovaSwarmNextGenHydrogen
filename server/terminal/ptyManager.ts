import { spawn as cpSpawn } from 'node:child_process';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import type { WebSocket } from 'ws';
import { assertHostPermission } from '../security/permissionGate';
import { appendAuditLog } from '../state/store';

interface PtyLikeProcess {
  onData: (cb: (data: string) => void) => void;
  onExit: (cb: (ev: { exitCode: number }) => void) => void;
  write: (data: string) => void;
  resize: (cols: number, rows: number) => void;
  kill: () => void;
}

type NodePtyModule = {
  spawn: (
    file: string,
    args: string[],
    opts: { name: string; cols: number; rows: number; cwd: string; env: Record<string, string> }
  ) => PtyLikeProcess;
};

let cachedNodePty: NodePtyModule | null | undefined;

function getNodePty(): NodePtyModule | null {
  if (cachedNodePty !== undefined) return cachedNodePty;
  try {
    const req = createRequire(import.meta.url);
    cachedNodePty = req('node-pty') as NodePtyModule;
  } catch (err) {
    console.warn(
      '[NovaSwarm PTY] node-pty natív modul nem tölthető be, pipe-shell fallback aktív:',
      err instanceof Error ? err.message : String(err)
    );
    cachedNodePty = null;
  }
  return cachedNodePty;
}

function spawnFallbackShell(shell: string, cwd: string): PtyLikeProcess {
  const child = cpSpawn(shell, ['-i'], {
    cwd,
    env: { ...process.env, TERM: 'xterm-256color' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const dataListeners: Array<(data: string) => void> = [];
  const exitListeners: Array<(ev: { exitCode: number }) => void> = [];

  const emitData = (chunk: Buffer | string) => {
    const text = chunk.toString().replace(/\r?\n/g, '\r\n');
    for (const cb of dataListeners) cb(text);
  };
  child.stdout?.on('data', emitData);
  child.stderr?.on('data', emitData);
  child.on('exit', (code) => {
    for (const cb of exitListeners) cb({ exitCode: code ?? 0 });
  });

  setTimeout(() => {
    emitData('[NovaSwarm: pipe-shell fallback aktív (node-pty natív modul nélkül)]\n');
  }, 50);

  return {
    onData: (cb) => {
      dataListeners.push(cb);
    },
    onExit: (cb) => {
      exitListeners.push(cb);
    },
    write: (data) => {
      if (child.stdin?.writable) {
        child.stdin.write(data.replace(/\r/g, '\n'));
      }
    },
    resize: () => {
      // No-op in pipe fallback mode
    },
    kill: () => {
      child.kill('SIGTERM');
    },
  };
}

export interface TerminalSessionInfo {
  id: string;
  initiator: string;
  createdAt: string;
  cols: number;
  rows: number;
  shell: string;
}

export interface TerminalRecordingFrame {
  offsetMs: number;
  dir: 'in' | 'out';
  data: string;
}

export interface TerminalRecording {
  sessionId: string;
  initiator: string;
  shell: string;
  createdAt: string;
  frames: TerminalRecordingFrame[];
}

interface InternalPtySession {
  info: TerminalSessionInfo;
  ptyProcess: PtyLikeProcess;
  clients: Set<WebSocket>;
  lineBuffer: string;
  outputLines: string[];
  partialLine: string;
  startedAtMs: number;
  frames: TerminalRecordingFrame[];
}

const sessions = new Map<string, InternalPtySession>();
const archivedRecordings = new Map<string, TerminalRecording>();

export function listTerminalSessions(): TerminalSessionInfo[] {
  return Array.from(sessions.values()).map((s) => s.info);
}

export function getTerminalRecording(sessionId: string): TerminalRecording | null {
  const active = sessions.get(sessionId);
  if (active) {
    return {
      sessionId: active.info.id,
      initiator: active.info.initiator,
      shell: active.info.shell,
      createdAt: active.info.createdAt,
      frames: active.frames,
    };
  }
  return archivedRecordings.get(sessionId) ?? null;
}

export function listTerminalRecordings(): Array<
  Omit<TerminalRecording, 'frames'> & { frameCount: number; active: boolean }
> {
  const activeList = Array.from(sessions.values()).map((s) => ({
    sessionId: s.info.id,
    initiator: s.info.initiator,
    shell: s.info.shell,
    createdAt: s.info.createdAt,
    frameCount: s.frames.length,
    active: true,
  }));
  const pastList = Array.from(archivedRecordings.values()).map((r) => ({
    sessionId: r.sessionId,
    initiator: r.initiator,
    shell: r.shell,
    createdAt: r.createdAt,
    frameCount: r.frames.length,
    active: false,
  }));
  return [...activeList, ...pastList];
}

/** M24: Read last N lines from a terminal session's rolling circular buffer (ANSI stripped) */
export function getTerminalBuffer(sessionId: string, lines = 50): string {
  const session = sessions.get(sessionId);
  if (!session) throw new Error(`Terminál session nem található: ${sessionId}`);
  const combined = session.partialLine
    ? [...session.outputLines, session.partialLine]
    : session.outputLines;
  const sliced = combined.slice(-Math.max(1, Math.min(150, lines)));
  return sliced
    .join('\n')
    .replace(/\x1B\[[0-9;?]*[ -/]*[@-~]/g, '')
    .trim();
}

export function createTerminalSession(params: {
  initiator: string;
  agentId?: string;
  cols?: number;
  rows?: number;
  cwd?: string;
}): TerminalSessionInfo {
  // Enforce the exact same unified Host Permission Gate
  assertHostPermission('terminal_create_session', params.agentId);

  const id = `pty-${crypto.randomUUID().slice(0, 8)}`;
  const shell = process.env.SHELL || '/bin/bash';
  const cols = params.cols ?? 100;
  const rows = params.rows ?? 30;
  const cwd = params.cwd || process.cwd();

  const ptyMod = getNodePty();
  let ptyProcess: PtyLikeProcess;
  if (ptyMod) {
    try {
      ptyProcess = ptyMod.spawn(shell, [], {
        name: 'xterm-256color',
        cols,
        rows,
        cwd,
        env: process.env as Record<string, string>,
      });
    } catch {
      ptyProcess = spawnFallbackShell(shell, cwd);
    }
  } else {
    ptyProcess = spawnFallbackShell(shell, cwd);
  }

  const info: TerminalSessionInfo = {
    id,
    initiator: params.initiator,
    createdAt: new Date().toISOString(),
    cols,
    rows,
    shell,
  };

  const session: InternalPtySession = {
    info,
    ptyProcess,
    clients: new Set(),
    lineBuffer: '',
    outputLines: [],
    partialLine: '',
    startedAtMs: Date.now(),
    frames: [],
  };

  ptyProcess.onData((data) => {
    session.frames.push({
      offsetMs: Date.now() - session.startedAtMs,
      dir: 'out',
      data: data.slice(0, 2000),
    });
    if (session.frames.length > 500) {
      session.frames = session.frames.slice(-500);
    }

    const normalized = data.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const parts = (session.partialLine + normalized).split('\n');
    session.partialLine = parts.pop() ?? '';
    for (const ln of parts) {
      session.outputLines.push(ln);
    }
    if (session.outputLines.length > 150) {
      session.outputLines = session.outputLines.slice(-150);
    }

    for (const ws of session.clients) {
      if (ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'output', sessionId: id, data }));
      }
    }
  });

  ptyProcess.onExit(({ exitCode }) => {
    archivedRecordings.set(id, {
      sessionId: id,
      initiator: info.initiator,
      shell: info.shell,
      createdAt: info.createdAt,
      frames: [...session.frames],
    });
    if (archivedRecordings.size > 15) {
      const oldest = archivedRecordings.keys().next().value;
      if (oldest) archivedRecordings.delete(oldest);
    }
    for (const ws of session.clients) {
      if (ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'exit', sessionId: id, exitCode }));
      }
    }
    sessions.delete(id);
  });

  sessions.set(id, session);

  appendAuditLog({
    type: 'terminal',
    sourceAgentId: params.agentId || 'user',
    sourceAgentName: params.initiator,
    message: `Interaktív terminál session indítva (${id}, shell: ${shell})`,
    verifiedExecution: true,
  });

  return info;
}

export function writeToTerminalSession(
  sessionId: string,
  data: string,
  actor = 'Felhasználó',
  agentId?: string
): void {
  assertHostPermission('terminal_write', agentId);
  const session = sessions.get(sessionId);
  if (!session) {
    throw new Error(`Terminál session nem található: ${sessionId}`);
  }

  // Record executed command lines (not individual keystrokes) into AuditLog (Section 9.5)
  for (const ch of data) {
    if (ch === '\r' || ch === '\n') {
      const cmd = session.lineBuffer.trim();
      session.lineBuffer = '';
      if (cmd.length > 0) {
        appendAuditLog({
          type: 'terminal',
          sourceAgentId: agentId || 'user',
          sourceAgentName: actor,
          message: `[${sessionId}] $ ${cmd}`,
          verifiedExecution: true,
        });
      }
    } else if (ch === '\u007f' || ch === '\b') {
      session.lineBuffer = session.lineBuffer.slice(0, -1);
    } else if (ch >= ' ') {
      session.lineBuffer += ch;
    }
  }

  session.frames.push({
    offsetMs: Date.now() - session.startedAtMs,
    dir: 'in',
    data: data.slice(0, 500),
  });
  if (session.frames.length > 500) {
    session.frames = session.frames.slice(-500);
  }
  session.ptyProcess.write(data);
}

export function resizeTerminalSession(sessionId: string, cols: number, rows: number): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  const safeCols = Math.max(20, Math.min(300, Math.floor(cols)));
  const safeRows = Math.max(5, Math.min(120, Math.floor(rows)));
  session.info.cols = safeCols;
  session.info.rows = safeRows;
  session.ptyProcess.resize(safeCols, safeRows);
}

export function attachWebSocketToSession(sessionId: string, ws: WebSocket): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  session.clients.add(ws);
  ws.on('close', () => {
    session.clients.delete(ws);
  });
}

export function closeTerminalSession(sessionId: string): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  archivedRecordings.set(sessionId, {
    sessionId,
    initiator: session.info.initiator,
    shell: session.info.shell,
    createdAt: session.info.createdAt,
    frames: [...session.frames],
  });
  try {
    session.ptyProcess.kill();
  } catch {
    // ignore already exited
  }
  sessions.delete(sessionId);
}

export function closeAllTerminalSessions(): void {
  for (const id of Array.from(sessions.keys())) {
    closeTerminalSession(id);
  }
}
