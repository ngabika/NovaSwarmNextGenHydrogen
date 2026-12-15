import { type Agent, type SessionIsolationMode, type ToolExecutionStep } from '../../shared/types';
import { safeFetch } from '../security/safeFetch';

export const __sf = (u: string | URL, init?: RequestInit) =>
  safeFetch(u, { ...(init as any), profile: 'public', caller: 'tools' });

export interface AgentToolContext {
  agent: Agent;
  toolName: string;
  args: Record<string, unknown>;
  isolationMode: SessionIsolationMode;
  hasUntrustedContext: boolean;
  isSandboxed: boolean;
}

export interface AgentToolResult {
  step: ToolExecutionStep;
  observation: string;
  createdArtifactId?: string;
}
