import {
  buildSvgChartArtifact,
  runSandboxedCodeInterpreter,
} from '../automation/workflowsAndProductivity';
import {
  callHomeAssistantService,
  formatHomeAssistantStates,
  publishMqttMessage,
  queryHomeAssistantStates,
} from '../integrations/ecosystem';
import { callMcpTool, listMcpTools } from '../mcp/manager';
import { generateImageArtifactWithGemini } from '../providers/router';
import { extensionNotInstalledAnswer, isExtensionEnabled } from '../core/extensions';
import { getState } from '../state/store';
import type { AgentToolContext, AgentToolResult } from './toolContext';
import { isMcpAllowedForAgent } from './toolInstructionParsing';

export async function handleMcpMediaSandboxTool(
  ctx: AgentToolContext
): Promise<AgentToolResult | null> {
  const { agent, toolName, args, isolationMode, hasUntrustedContext, isSandboxed } = ctx;
  if (toolName === 'mcp_list_tools') {
    const mcpId = String(args.mcpId || '').trim();
    if (!mcpId) {
      const list = getState()
        .mcpServers.filter((m) => isMcpAllowedForAgent(agent, m.id))
        .map((m) => `- ${m.id}: ${m.name} (${m.transport || 'http'}, status=${m.status})`)
        .join('\n');
      return {
        step: {
          tool: 'mcp_list_tools',
          args: {},
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: 'MCP lista visszaadva',
        },
        observation: list || 'Nincs ehhez az ágenshez engedélyezett MCP szerver.',
      };
    }
    if (!isMcpAllowedForAgent(agent, mcpId)) {
      throw new Error(
        `Jogosultsági korlát: ${agent.name} nem férhet hozzá ehhez az MCP szerverhez (${mcpId}).`
      );
    }
    const res = await listMcpTools(mcpId);
    const summary =
      res.tools.map((t) => `- ${t.name}: ${t.description || ''}`).join('\n') ||
      'Nincs deklarált eszköz.';
    return {
      step: {
        tool: 'mcp_list_tools',
        args: { mcpId },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${res.tools.length} eszköz`,
      },
      observation: `MCP [${res.mcpName}] eszközei:\n${summary}`,
    };
  }

  if (toolName === 'mcp_call') {
    const mcpId = String(args.mcpId || '').trim();
    const mcpToolName = String(args.toolName || '').trim();
    const mcpArgs = (args.args && typeof args.args === 'object' ? args.args : {}) as Record<
      string,
      unknown
    >;
    if (!mcpId || !mcpToolName)
      throw new Error('mcpId és toolName kötelező az mcp_call eszközhöz.');
    if (!isMcpAllowedForAgent(agent, mcpId)) {
      throw new Error(
        `Jogosultsági korlát: ${agent.name} nem hívhatja meg ezt az MCP szervert (${mcpId}).`
      );
    }
    const outcome = await callMcpTool(mcpId, mcpToolName, mcpArgs);
    return {
      step: {
        tool: 'mcp_call',
        args: { mcpId, toolName: mcpToolName },
        ok: outcome.ok,
        sandboxed: isSandboxed,
        outputPreview: outcome.output.slice(0, 200),
      },
      observation: outcome.output,
    };
  }

  /** Ú4: AI Image Generation Tool */
  if (toolName === 'generate_image') {
    const prompt = String(args.prompt || '').trim();
    const title = String(args.title || prompt.slice(0, 50) || 'Generált kép');
    if (!prompt) throw new Error('Kép prompt kötelező.');
    try {
      const art = await generateImageArtifactWithGemini({ prompt, agentId: agent.id });
      return {
        step: {
          tool: 'generate_image',
          args: { title },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: art.id,
        },
        observation: `Kép legenerálva és elmentve az Erőforrástárba (ID: ${art.id}, cím: ${art.title}).`,
        createdArtifactId: art.id,
      };
    } catch (imgErr) {
      const rawMsg = imgErr instanceof Error ? imgErr.message : String(imgErr);
      if (/\b(429|quota|limit|resource_exhausted|kvóta)\b/i.test(rawMsg)) {
        return {
          step: {
            tool: 'generate_image',
            args: { title },
            ok: false,
            sandboxed: isSandboxed,
            outputPreview: 'Gemini kvóta kimerült',
          },
          observation: `A képgenerálás jelenleg nem sikerült, mert a Gemini képgenerálási kvóta kimerült (${rawMsg.slice(0, 140)}). Alternatív lehetőségek: (1) OpenAI (gpt-image-1) vagy OpenRouter képgeneráló modell beállítása a Szolgáltatóknál, (2) SVG diagram / grafika készítése (create_svg_chart), (3) próba később a kvóta újraindulása után.`,
        };
      }
      throw imgErr;
    }
  }

  /** Ú18: Sandboxed Code Interpreter */
  if (toolName === 'run_code_sandbox') {
    const language = String(args.language || 'javascript') === 'python' ? 'python' : 'javascript';
    const code = String(args.code || '').trim();
    if (!code) throw new Error('Futtatandó kód kötelező.');
    const res = runSandboxedCodeInterpreter({ language, code });
    const obs = `Sandbox (${language}, ${res.isolationMode}, ${res.durationMs}ms):\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`;
    return {
      step: {
        tool: 'run_code_sandbox',
        args: { language },
        ok: res.passed,
        sandboxed: true,
        outputPreview: (res.stdout || res.stderr).slice(0, 180),
      },
      observation: obs,
    };
  }

  /** Ú18: SVG Chart Artifact */
  if (toolName === 'create_svg_chart') {
    const title = String(args.title || 'Diagram');
    const labels = Array.isArray(args.labels) ? args.labels.map(String) : [];
    const values = Array.isArray(args.values) ? args.values.map(Number) : [];
    const unit = args.unit ? String(args.unit) : '';
    const art = buildSvgChartArtifact({ title, labels, values, unit });
    return {
      step: {
        tool: 'create_svg_chart',
        args: { title },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: art.id,
      },
      observation: `SVG oszlopdiagram elkészült (${art.id}): ${title}`,
      createdArtifactId: art.id,
    };
  }

  /** Ú13: Smart Home Tool */
  if (toolName === 'smart_home') {
    if (!isExtensionEnabled(getState().settings, 'home-assistant')) {
      const text = extensionNotInstalledAnswer('home-assistant');
      return {
        step: {
          tool: 'smart_home',
          args: {},
          ok: false,
          sandboxed: isSandboxed,
          outputPreview: text,
        },
        observation: text,
      };
    }
    const mode = String(args.mode || 'ha_states');
    if (mode === 'ha_states') {
      const res = await queryHomeAssistantStates();
      const obs = res.ok
        ? formatHomeAssistantStates(res.states)
        : res.error || 'Home Assistant nem elérhető';
      return {
        step: {
          tool: 'smart_home',
          args: { mode },
          ok: res.ok,
          sandboxed: isSandboxed,
          outputPreview: `${res.states.length} entitás`,
        },
        observation: obs,
      };
    }
    if (mode === 'ha_service') {
      const res = await callHomeAssistantService(
        String(args.domain || 'light'),
        String(args.service || 'toggle'),
        String(args.entityId || ''),
        fetch,
        args.data && typeof args.data === 'object' && !Array.isArray(args.data)
          ? (args.data as Record<string, unknown>)
          : undefined
      );
      return {
        step: {
          tool: 'smart_home',
          args: { mode, entityId: args.entityId },
          ok: res.ok,
          sandboxed: isSandboxed,
          outputPreview: res.message,
        },
        observation: res.message,
      };
    }
    if (mode === 'mqtt') {
      const cfg = getState().settings;
      if (!cfg.mqttBrokerHost) throw new Error('MQTT bróker nincs konfigurálva a Beállításokban.');
      const res = await publishMqttMessage(
        cfg.mqttBrokerHost,
        cfg.mqttBrokerPort || 1883,
        String(args.topic || 'novaswarm/cmd'),
        String(args.payload || 'ping')
      );
      return {
        step: {
          tool: 'smart_home',
          args: { mode, topic: args.topic },
          ok: res.ok,
          sandboxed: isSandboxed,
          outputPreview: res.message,
        },
        observation: res.message,
      };
    }
    throw new Error(`Ismeretlen smart_home mód: ${mode}`);
  }

  /** Ú15: SSH Fleet Execution */
  return null;
}
