export {
  AGENT_TOOLS_INSTRUCTION,
  buildDynamicToolsInstruction,
  normalizeKanbanStatus,
  parseAllToolCallsFromResponse,
  parseToolCallFromResponse,
  stripToolCallTags,
} from './toolInstructionParsing';
export type { ParsedToolCall } from './toolInstructionParsing';

import { type Agent, type SessionIsolationMode, type ToolExecutionStep } from '../../shared/types';
import { executeDynamicTool } from '../power/universalSuite';
import { KillSwitchActiveError } from '../security/permissionGate';
import { evaluateUntrustedActionGuard, isSystemLockedDown } from '../security/totalAutonomy';
import {
  extensionNotInstalledAnswer,
  isExtensionEnabled,
  type CoreExtensionId,
} from '../core/extensions';
import { getState } from '../state/store';
import { formatHonestToolError } from './intentResponse';
import { handleHostFileTool } from './hostFileTools';
import { handleKanbanSubagentTool } from './kanbanSubagentTools';
import { handleMcpMediaSandboxTool } from './mcpMediaSandboxTools';
import { handleNetworkResearchTool } from './networkResearchTools';
import { handleSettingsDeviceTool } from './settingsDeviceTools';
import { handleStatusNewsTool } from './statusNewsTools';
import type { AgentToolContext } from './toolContext';
import { handleUtilityFinanceTool } from './utilityFinanceTools';
import { handleWebMemoryTool } from './webMemoryTools';

export async function executeAgentTool(params: {
  agent: Agent;
  toolName: string;
  args: Record<string, unknown>;
  isolationMode: SessionIsolationMode;
  hasUntrustedContext?: boolean;
}): Promise<{ step: ToolExecutionStep; observation: string; createdArtifactId?: string }> {
  const { agent, toolName, args, isolationMode, hasUntrustedContext = false } = params;
  const isSandboxed = isolationMode === 'sandboxed' || !agent.hostExecutionEnabled;

  try {
    if (isSystemLockedDown()) {
      throw new KillSwitchActiveError();
    }

    const untrustedCheck = evaluateUntrustedActionGuard({
      hasUntrustedContext,
      actionName: toolName,
      actionArgsText: JSON.stringify(args || {}),
      sourcePromptOrContext: '',
    });
    if (!untrustedCheck.allowed) {
      throw new Error(untrustedCheck.reason || 'Kritikus Felülvizsgáló blokkolta a műveletet.');
    }

    // Normalized MCP tool name (P4): " search_messages " / case variants
    // must not slip past the extension gate the handler then trims into.
    const mcpToolName = String(args.toolName || '')
      .trim()
      .toLowerCase();
    const gatedTool: CoreExtensionId | null =
      toolName === 'tippmix_ticket'
        ? 'tippmix'
        : toolName === 'smart_home'
          ? 'home-assistant'
          : toolName === 'mcp_call' && ['search_messages', 'get_message'].includes(mcpToolName)
            ? 'email'
            : toolName === 'mcp_call' && mcpToolName.includes('calendar')
              ? 'calendar'
              : toolName === 'mcp_call' &&
                  mcpToolName === 'search_drive_files' &&
                  !isExtensionEnabled(getState().settings, 'email') &&
                  !isExtensionEnabled(getState().settings, 'calendar')
                ? 'email'
                : null;
    if (gatedTool && !isExtensionEnabled(getState().settings, gatedTool)) {
      const text = extensionNotInstalledAnswer(gatedTool);
      return {
        step: { tool: toolName, args, ok: false, sandboxed: isSandboxed, outputPreview: text },
        observation: text,
      };
    }
    const ctx: AgentToolContext = {
      agent,
      toolName,
      args,
      isolationMode,
      hasUntrustedContext,
      isSandboxed,
    };
    for (const handler of [
      handleHostFileTool,
      handleWebMemoryTool,
      handleKanbanSubagentTool,
      handleMcpMediaSandboxTool,
      handleNetworkResearchTool,
      handleUtilityFinanceTool,
      handleSettingsDeviceTool,
      handleStatusNewsTool,
    ]) {
      const handled = await handler(ctx);
      if (handled) return handled;
    }

    /** B2: Dynamic User-Registered Runtime Tool Dispatch */
    const cleanDynName = toolName.replace(/^dyn:/, '');
    const dynDef = getState().dynamicTools.find((d) => d.enabled && d.name === cleanDynName);
    if (dynDef) {
      const out = await executeDynamicTool(dynDef, args);
      return {
        step: {
          tool: toolName,
          args,
          ok: out.ok,
          sandboxed: dynDef.kind === 'sandbox_js',
          outputPreview: out.output.slice(0, 180),
        },
        observation: out.output.slice(0, 3500),
      };
    }

    throw new Error(`Ismeretlen eszköz: ${toolName}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      step: {
        tool: toolName,
        args,
        ok: false,
        sandboxed: isSandboxed,
        outputPreview: msg.slice(0, 200),
      },
      observation: formatHonestToolError(toolName, msg),
    };
  }
}
