import { pingClusterNodes } from '../infra/networkAndCluster';
import { evaluateRegexAndCron, runCveVulnerabilityScan } from '../power/devOpsStudio';
import {
  analyzeNumericSeries,
  auditSqlQuery,
  calculateFinancialModel,
  convertUnitsAndTimezones,
  evaluateDecisionMatrix,
  generateArchitectureBlueprint,
  lintInfraManifest,
  processMeetingNotes,
  queryFactVault,
  runRedTeamCritique,
  runScenarioSimulation,
  sanitizeSensitiveText,
  transformTextTone,
  upsertFactVault,
} from '../power/ecosystemBlueprintsEngine';
import { addCrmContact, convertCurrencyLive, generateQrSvg } from '../power/lifeAndFinanceStudio';
import { notarizeDocumentHash } from '../security/egressAndCrypto';
import { getState, updateState } from '../state/store';
import crypto from 'node:crypto';
import type { AgentToolContext, AgentToolResult } from './toolContext';

export async function handleUtilityFinanceTool(
  ctx: AgentToolContext
): Promise<AgentToolResult | null> {
  const { agent, toolName, args, isolationMode, hasUntrustedContext, isSandboxed } = ctx;
  if (toolName === 'regex_cron_tool') {
    const out = evaluateRegexAndCron({
      pattern: args.pattern ? String(args.pattern) : undefined,
      flags: args.flags ? String(args.flags) : 'g',
      sampleText: args.sampleText ? String(args.sampleText) : undefined,
      cronExpression: args.cronExpression ? String(args.cronExpression) : undefined,
      naturalCronText: args.naturalCronText ? String(args.naturalCronText) : undefined,
    });
    return {
      step: {
        tool: 'regex_cron_tool',
        args,
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: JSON.stringify(out).slice(0, 180),
      },
      observation: JSON.stringify(out, null, 2),
    };
  }

  if (toolName === 'qr_generate') {
    const text = String(args.text || '').trim();
    if (!text) throw new Error('text paraméter kötelező.');
    const svg = generateQrSvg(text, 220);
    const artId = `art-qr-${crypto.randomUUID().slice(0, 6)}`;
    updateState((s) => {
      s.artifacts.unshift({
        id: artId,
        title: `QR: ${text.slice(0, 40)}`,
        kind: 'chart_svg',
        urlOrContent: svg,
        mimeType: 'image/svg+xml',
        createdAt: new Date().toISOString(),
      });
    });
    return {
      step: {
        tool: 'qr_generate',
        args: { text },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: artId,
      },
      observation: `SVG QR-kód elkészült (${artId}).`,
      createdArtifactId: artId,
    };
  }

  if (toolName === 'crm_contact') {
    const action = String(args.action || 'list');
    if (action === 'add') {
      const contact = addCrmContact({
        name: String(args.name || 'Új Kapcsolat'),
        relation: args.relation ? String(args.relation) : 'Partner',
        email: args.email ? String(args.email) : undefined,
        notes: args.notes ? String(args.notes) : undefined,
      });
      return {
        step: {
          tool: 'crm_contact',
          args: { action },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: contact.id,
        },
        observation: `CRM kapcsolat mentve: ${contact.name} (${contact.id})`,
      };
    }
    const list = getState()
      .crmContacts.slice(0, 15)
      .map((c) => `- ${c.name} (${c.relation}) ${c.email || ''}`)
      .join('\n');
    return {
      step: {
        tool: 'crm_contact',
        args: { action },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${getState().crmContacts.length} kapcsolat`,
      },
      observation: list || 'A CRM névjegyzék üres.',
    };
  }

  if (toolName === 'cve_check') {
    const scan = await runCveVulnerabilityScan();
    return {
      step: {
        tool: 'cve_check',
        args: {},
        ok: scan.ok,
        sandboxed: isSandboxed,
        outputPreview: scan.summary,
      },
      observation: `${scan.summary}\n${scan.vulnerabilities
        .slice(0, 10)
        .map((v) => `- [${v.severity}] ${v.name}: ${v.title}`)
        .join('\n')}`,
    };
  }

  if (toolName === 'finance_fx_convert') {
    const fx = await convertCurrencyLive(
      Number(args.amount || 100),
      String(args.from || 'EUR'),
      String(args.to || 'HUF')
    );
    return {
      step: {
        tool: 'finance_fx_convert',
        args,
        ok: fx.ok,
        sandboxed: isSandboxed,
        outputPreview: `${fx.amount} ${fx.from} = ${fx.converted} ${fx.to}`,
      },
      observation: fx.ok
        ? `${fx.amount} ${fx.from} = ${fx.converted} ${fx.to} (árfolyam: ${fx.rate}, forrás: ${fx.source}, dátum: ${fx.date})`
        : `Árfolyam nem érhető el (${fx.from} → ${fx.to}); értéket nem találok ki.`,
    };
  }

  if (toolName === 'hash_notarize') {
    const title = String(args.title || 'Dokumentum');
    const content = String(args.content || '');
    const rec = notarizeDocumentHash({ fileName: title, textContent: content });
    return {
      step: {
        tool: 'hash_notarize',
        args: { title },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: rec.sha256.slice(0, 16),
      },
      observation: `Közjegyzői SHA-256 lenyomat rögzítve (${title}): ${rec.sha256}`,
    };
  }

  if (toolName === 'cluster_status') {
    const nodes = await pingClusterNodes();
    const summary =
      nodes
        .map((n) => `- ${n.name} (${n.role}): ${n.status} (${n.latencyMs ?? '-'}ms)`)
        .join('\n') || 'Nincs regisztrált fürt csomópont.';
    return {
      step: {
        tool: 'cluster_status',
        args: {},
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${nodes.length} csomópont`,
      },
      observation: summary,
    };
  }

  if (toolName === 'omni_toolkit') {
    const mode = String(args.mode || '').trim();
    let payload: unknown;
    if (mode === 'decision_matrix') {
      payload = evaluateDecisionMatrix({
        title: String(args.title || 'Döntési Mátrix'),
        criteria: Array.isArray(args.criteria)
          ? (args.criteria as Array<{ name: string; weight: number }>)
          : [{ name: 'Érték', weight: 1 }],
        options: Array.isArray(args.options)
          ? (args.options as Array<{ name: string; scores: number[] }>)
          : [
              { name: 'A', scores: [7] },
              { name: 'B', scores: [5] },
            ],
      });
    } else if (mode === 'scenario') {
      payload = runScenarioSimulation(String(args.topic || args.text || 'Projekt bevezetés'));
    } else if (mode === 'redteam') {
      payload = runRedTeamCritique(String(args.proposal || args.text || ''));
    } else if (mode === 'meeting_extract') {
      payload = processMeetingNotes(
        String(args.title || 'Megbeszélés'),
        String(args.notes || args.text || '')
      );
    } else if (mode === 'sql_audit') {
      payload = auditSqlQuery(String(args.sql || args.text || ''));
    } else if (mode === 'infra_lint') {
      payload = lintInfraManifest(String(args.manifest || args.text || ''));
    } else if (mode === 'stats') {
      payload = analyzeNumericSeries(String(args.numbers || args.text || ''));
    } else if (mode === 'finance') {
      payload = calculateFinancialModel({
        mode: (args.financeMode as 'compound' | 'loan' | 'vat_hu') || 'compound',
        principal: Number(args.principal || 100000),
        annualRatePct: args.annualRatePct !== undefined ? Number(args.annualRatePct) : undefined,
        years: args.years !== undefined ? Number(args.years) : undefined,
        monthlyContribution:
          args.monthlyContribution !== undefined ? Number(args.monthlyContribution) : undefined,
        vatRatePct: args.vatRatePct !== undefined ? Number(args.vatRatePct) : undefined,
      });
    } else if (mode === 'unit_convert') {
      payload = convertUnitsAndTimezones(
        Number(args.value || 1),
        String(args.from || 'km'),
        String(args.to || 'm')
      );
    } else if (mode === 'tone_rewrite') {
      payload = transformTextTone(
        String(args.text || ''),
        (args.targetTone as
          'formal' | 'casual' | 'assertive' | 'empathetic' | 'bullet_executive') || 'formal'
      );
    } else if (mode === 'blueprint') {
      payload = generateArchitectureBlueprint(
        String(args.name || 'Architektúra'),
        (args.pattern as
          'microservices' | 'iot_edge' | 'rag_pipeline' | 'event_driven' | 'monolith_sqlite') ||
          'monolith_sqlite'
      );
    } else if (mode === 'fact_save') {
      payload = upsertFactVault({
        category: args.category ? String(args.category) : undefined,
        factKey: String(args.key || ''),
        factValue: String(args.value || ''),
      });
    } else if (mode === 'fact_query') {
      payload = queryFactVault(String(args.query || ''));
    } else if (mode === 'sanitize') {
      payload = sanitizeSensitiveText(String(args.text || ''));
    } else {
      throw new Error(`Ismeretlen omni_toolkit mód: ${mode}`);
    }
    const rendered = JSON.stringify(payload, null, 2);
    return {
      step: {
        tool: 'omni_toolkit',
        args: { mode },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${mode}: ${rendered.slice(0, 120)}`,
      },
      observation: rendered.slice(0, 3500),
    };
  }
  return null;
}
