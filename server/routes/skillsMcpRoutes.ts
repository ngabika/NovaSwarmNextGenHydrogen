import { type McpAuthType, type McpPendingInstall, type McpTransport } from '../../shared/types';
import { evaluateMcpRoiAndDiscover } from '../agents/autonomyOrchestrator';
import { auditRecentCycle } from '../agents/engine';
import {
  type CatalogTemplate,
  autonomousDiscoverAndInstallMcp,
  buildGoogleOAuthUrl,
  decideMcpInstall,
  exchangeGoogleOAuthCode,
  fetchExternalCatalogWithOrigin,
  listMcpTools,
  loadLocalMcpCatalog,
  registerMcpServer,
  resolvePendingMcpInstall,
  testMcpConnection,
  uninstallMcpServer,
  updateMcpCredentials,
} from '../mcp/manager';
import { runDestructiveSandboxProof } from '../sandbox/supervisorSandbox';
import { hasValidHumanSessionCookie } from '../security/auth';
import { redactLeakedSecrets } from '../security/egressAndCrypto';
import {
  addSkillPitfall,
  createAndValidateSkill,
  deleteSkill,
  executeSkillInSandbox,
  exportSkillsBundle,
  importSkillsBundle,
  runSkillSelfTest,
  searchRelevantSkills,
  updateSkill,
} from '../skills/loader';
import {
  appendAuditLog,
  createApprovalRequest,
  getState,
  hasWebAuthPassword,
  updateState,
  verifyAuditJsonlChain,
  verifyAuditLogChain,
} from '../state/store';
import {
  CORE_EXTENSIONS,
  listCoreExtensions,
  normalizeEnabledExtensions,
} from '../core/extensions';
import { listAutoExtensions } from '../core/autoExtensions';
import { handleApiError } from './routeError';
import express from 'express';
import crypto from 'node:crypto';

export function registerSkillsMcpRoutes(
  router: express.Router,
  broadcastEvent: (type: string, payload?: unknown) => void,
  handleErr: typeof handleApiError
): void {
  // Supervisor & Sandbox
  router.post('/supervisor/audit', (_req, res) => {
    const report = auditRecentCycle();
    broadcastEvent('state:updated');
    res.json(report);
  });

  router.post('/supervisor/destructive-proof', (_req, res) => {
    const proof = runDestructiveSandboxProof();
    broadcastEvent('state:updated');
    res.json(proof);
  });

  router.get('/core/status', (_req, res) => {
    const s = getState();
    res.json({
      core: true,
      language: s.settings.language,
      primaryProvider: s.settings.primaryProvider,
      dailySpendUsd: s.settings.dailySpendUsd,
      dailyCostLimitUsd: s.settings.dailyCostLimitUsd,
      memoryCount: (s.memories || []).length,
      extensions: listCoreExtensions(s.settings),
    });
  });
  router.post('/core/extensions/:id', (req, res) => {
    // Extension toggles are security-critical (P5): agent/tool callers
    // never, humans only with a valid WebUI session when a password
    // exists (loopback first-setup exception mirrors settings PATCH).
    if (req.headers['x-novaswarm-tool'] || req.headers.authorization) {
      return res.status(403).json({
        error: 'Ágens vagy külső eszköz nem módosíthatja a bővítményeket.',
        code: 'AGENT_PRIVILEGE_BOUNDARY',
      });
    }
    const loopbackSetup =
      !hasWebAuthPassword() &&
      /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(req.socket?.remoteAddress || '');
    if (!loopbackSetup && hasWebAuthPassword() && !hasValidHumanSessionCookie(req.headers)) {
      return res.status(403).json({
        error: 'Bővítmény csak érvényes emberi Web UI munkamenettel módosítható.',
        code: 'HUMAN_SESSION_REQUIRED',
      });
    }
    const id = String(req.params.id || '');
    if (!CORE_EXTENSIONS.some((e) => e.id === id))
      return res.status(404).json({ error: 'Ismeretlen bővítmény.' });
    const enabled = Boolean((req.body || {}).enabled);
    updateState((st) => {
      const current = new Set(normalizeEnabledExtensions(st.settings.enabledExtensions));
      if (enabled) current.add(id as (typeof CORE_EXTENSIONS)[number]['id']);
      else current.delete(id as (typeof CORE_EXTENSIONS)[number]['id']);
      st.settings.enabledExtensions = [...current];
    });
    appendAuditLog({
      type: 'security',
      sourceAgentId: 'user',
      sourceAgentName: 'Core',
      message: `Bővítmény ${id} ${enabled ? 'bekapcsolva' : 'kikapcsolva'}.`,
      verifiedExecution: true,
    });
    broadcastEvent('state:updated');
    res.json({ extensions: listCoreExtensions(getState().settings) });
  });

  router.get('/core/auto-extensions', (_req, res) => {
    res.json({ autoExtensions: listAutoExtensions(getState()) });
  });

  // Skills Factory & MCP
  router.post('/skills', (req, res) => {
    try {
      const { name, description, code, testCode, createdByAgentId, pitfalls } = req.body as {
        name: string;
        description: string;
        code: string;
        testCode?: string;
        createdByAgentId?: string;
        pitfalls?: string[];
      };
      if (!name?.trim() || !code?.trim()) {
        return res.status(400).json({ error: 'Skill név és kód kötelező.' });
      }
      const skill = createAndValidateSkill({
        name,
        description: description || '',
        code,
        testCode,
        createdByAgentId: createdByAgentId || 'user',
        pitfalls,
      });
      broadcastEvent('state:updated');
      res.json({ skill });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/skills/:id/test', (req, res) => {
    try {
      const { testCode } = (req.body || {}) as { testCode?: string };
      const skill = runSkillSelfTest(req.params.id, testCode);
      if (!skill) return res.status(404).json({ error: 'Skill nem található.' });
      broadcastEvent('state:updated');
      res.json({ skill });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/skills/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 10;
    res.json({ skills: searchRelevantSkills(q, Number.isFinite(limit) ? limit : 10) });
  });

  router.get('/skills/export', (_req, res) => {
    res.json(exportSkillsBundle());
  });

  router.post('/skills/import', (req, res) => {
    try {
      const items = Array.isArray(req.body?.skills)
        ? req.body.skills
        : Array.isArray(req.body)
          ? req.body
          : [];
      const result = importSkillsBundle(items);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/skills/:id', (req, res) => {
    try {
      const updated = updateSkill(req.params.id, req.body || {});
      if (!updated) return res.status(404).json({ error: 'Skill nem található.' });
      broadcastEvent('state:updated');
      res.json({ skill: updated });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/skills/:id', (req, res) => {
    const ok = deleteSkill(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Skill nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/skills/:id/run', (req, res) => {
    try {
      const { input } = (req.body || {}) as { input?: unknown };
      const result = executeSkillInSandbox(req.params.id, input);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/skills/:id/pitfalls', (req, res) => {
    const { pitfall } = req.body as { pitfall: string };
    if (!pitfall?.trim()) return res.status(400).json({ error: 'Buktató leírás kötelező.' });
    const skill = addSkillPitfall(req.params.id, pitfall);
    if (!skill) return res.status(404).json({ error: 'Skill nem található.' });
    broadcastEvent('state:updated');
    res.json({ skill });
  });

  router.post('/mcp', (req, res) => {
    try {
      const {
        name,
        description,
        endpointUrl,
        authType,
        transport,
        command,
        args,
        requestedPermissions,
        riskLevel,
      } = (req.body || {}) as {
        name: string;
        description?: string;
        endpointUrl?: string;
        authType?: McpAuthType;
        transport?: McpTransport;
        command?: string;
        args?: string[] | string;
        requestedPermissions?: string[];
        riskLevel?: 'low' | 'medium' | 'high';
      };
      const isStdio = transport === 'stdio';
      if (!name?.trim() || (!isStdio && !endpointUrl?.trim()) || (isStdio && !command?.trim())) {
        return res
          .status(400)
          .json({ error: 'MCP név és végpont URL (vagy stdio parancs) kötelező.' });
      }
      const parsedArgs = Array.isArray(args)
        ? args.map((a) => String(a).trim()).filter(Boolean)
        : typeof args === 'string'
          ? args.split(/\s+/).filter(Boolean)
          : undefined;

      const template: CatalogTemplate = {
        name: name.trim(),
        description: (description || '').trim(),
        endpointUrl: (endpointUrl || (isStdio ? `stdio://${command?.trim() || ''}` : '')).trim(),
        authType: authType || 'none',
        transport: transport || 'http',
        command: command?.trim() || undefined,
        args: parsedArgs,
        kind: 'mcp',
        requestedPermissions,
        riskLevel,
      };
      const decision = decideMcpInstall(template, 'manual', { mode: 'manual_register' });

      if (decision.action !== 'install') {
        const approval = createApprovalRequest({
          type: 'sensitive_selfmod',
          title: `Kézi MCP jóváhagyás: ${template.name}`,
          commandOrTarget: redactLeakedSecrets(
            `${template.name} (${isStdio ? `${template.command} ${(parsedArgs || []).join(' ')}` : template.endpointUrl})`
          ).redacted,
          requestedBy: 'manual-mcp-api',
          impactSummary: `Kézi MCP regisztráció jóváhagyást igényel: ${decision.decisionReason}`,
        });
        const pending: McpPendingInstall = {
          id: `mcppend-${crypto.randomUUID().slice(0, 8)}`,
          approvalId: approval.id,
          name: template.name,
          description: template.description,
          endpointUrl: template.endpointUrl,
          transport: template.transport || 'http',
          command: template.command,
          args: template.args,
          authType: template.authType,
          sourceOrigin: 'manual',
          requestedPermissions: decision.evaluation.requestedPermissions,
          riskLevel: decision.evaluation.riskLevel,
          estimatedCostNote: decision.evaluation.estimatedCostNote,
          worthIt: decision.evaluation.worthIt,
          rationale: decision.evaluation.rationale,
          status: 'pending',
          commandHash: decision.commandHash,
          decisionReason: decision.decisionReason,
          createdAt: new Date().toISOString(),
        };
        updateState((s) => {
          s.mcpPendingInstalls = [pending, ...(s.mcpPendingInstalls || [])].slice(0, 50);
        });
        appendAuditLog({
          type: 'security',
          sourceAgentId: 'mcp-manager',
          sourceAgentName: 'MCP Jóváhagyási Kapu',
          message: redactLeakedSecrets(
            `Kézi MCP jóváhagyási sorba téve (${template.name}, kockázat=${decision.evaluation.riskLevel}, parancs=${template.command || '-'} ${(parsedArgs || []).join(' ')}): ${decision.decisionReason}`
          ).redacted,
          verifiedExecution: true,
        });
        broadcastEvent('state:updated');
        return res.status(202).json({
          requiresApproval: true,
          pending,
          message: decision.decisionReason,
        });
      }

      const server = registerMcpServer(
        {
          name: template.name,
          description: template.description,
          endpointUrl: template.endpointUrl,
          transport: template.transport,
          command: template.command,
          args: template.args,
          authType: template.authType,
          requestedPermissions: decision.evaluation.requestedPermissions,
          riskLevel: decision.evaluation.riskLevel,
          decisionReason: decision.decisionReason,
          approvedCommandHash: decision.commandHash,
        },
        decision
      );
      broadcastEvent('state:updated');
      res.json({ server });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/mcp/:id', (req, res) => {
    const ok = uninstallMcpServer(req.params.id);
    if (!ok) return res.status(404).json({ error: 'MCP szerver nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.get('/mcp/catalog', (_req, res) => {
    res.json({ items: loadLocalMcpCatalog() });
  });

  router.get('/mcp/pending', (_req, res) => {
    res.json({ pending: getState().mcpPendingInstalls || [] });
  });

  router.post('/mcp/pending/:id/resolve', async (req, res) => {
    try {
      const { decision, autoTest } = (req.body || {}) as {
        decision?: 'approved' | 'rejected';
        autoTest?: boolean;
      };
      if (decision !== 'approved' && decision !== 'rejected') {
        return res.status(400).json({ error: 'Érvényes decision szükséges: approved | rejected.' });
      }
      const out = await resolvePendingMcpInstall(req.params.id, decision, Boolean(autoTest));
      if (!out.pending)
        return res.status(404).json({ error: 'Függő MCP telepítés nem található.' });
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/mcp/:id/credentials', (req, res) => {
    const creds = req.body as Record<string, string>;
    const updated = updateMcpCredentials(req.params.id, creds);
    if (!updated) return res.status(404).json({ error: 'MCP szerver nem található.' });
    broadcastEvent('state:updated');
    res.json({ server: updated });
  });

  router.post('/mcp/:id/test', async (req, res) => {
    try {
      const server = await testMcpConnection(req.params.id);
      broadcastEvent('state:updated');
      res.json({ server });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/mcp/:id/toggle', (req, res) => {
    const { enabled } = (req.body || {}) as { enabled?: boolean };
    let found = false;
    let toggledName = '';
    let nextEnabled = false;
    updateState((s) => {
      const m = s.mcpServers.find((x) => x.id === req.params.id);
      if (m) {
        found = true;
        m.enabled = typeof enabled === 'boolean' ? enabled : m.enabled === false;
        toggledName = m.name;
        nextEnabled = m.enabled;
      }
    });
    if (!found) return res.status(404).json({ error: 'MCP szerver nem található.' });
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'mcp-manager',
      sourceAgentName: 'MCP Kezelő',
      message: `MCP szerver állapot módosítva: ${toggledName} (${req.params.id}) -> ${nextEnabled ? 'engedélyezve' : 'letiltva'}`,
      verifiedExecution: true,
    });
    broadcastEvent('state:updated');
    res.json({ ok: true, server: getState().mcpServers.find((x) => x.id === req.params.id) });
  });

  router.get('/mcp/:id/tools', async (req, res) => {
    try {
      const result = await listMcpTools(req.params.id);
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/mcp/import-catalog', async (req, res) => {
    try {
      const { catalogUrl } = req.body as { catalogUrl: string };
      if (!catalogUrl?.trim()) return res.status(400).json({ error: 'Katalógus URL kötelező.' });
      const { items, resolvedOrigin } = await fetchExternalCatalogWithOrigin(catalogUrl.trim());
      res.json({ items, resolvedOrigin });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/mcp/autonomous-discover', async (req, res) => {
    try {
      const { capabilityQuery, catalogUrl, catalogPath, catalogItems, autoTest } = (req.body ||
        {}) as {
        capabilityQuery?: string;
        catalogUrl?: string;
        catalogPath?: string;
        catalogItems?: CatalogTemplate[];
        autoTest?: boolean;
      };
      if (!capabilityQuery?.trim()) {
        return res.status(400).json({ error: 'capabilityQuery megadása kötelező.' });
      }
      // Security: request body sourceOrigin is strictly ignored
      const result = await autonomousDiscoverAndInstallMcp({
        capabilityQuery: capabilityQuery.trim(),
        catalogUrl,
        catalogPath,
        catalogItems,
        autoTest,
      });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/mcp/evaluate-roi', async (req, res) => {
    try {
      const { capabilityQuery, catalogUrl, catalogPath, catalogItems, autoTest } = (req.body ||
        {}) as {
        capabilityQuery?: string;
        catalogUrl?: string;
        catalogPath?: string;
        catalogItems?: CatalogTemplate[];
        autoTest?: boolean;
      };
      // Security: request body sourceOrigin is strictly ignored
      const result = await evaluateMcpRoiAndDiscover({
        capabilityQuery,
        catalogUrl,
        catalogPath,
        catalogItems,
        autoTest,
      });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/audit/chain-verify', (_req, res) => {
    const stateChain = verifyAuditLogChain();
    const jsonlChain = verifyAuditJsonlChain();
    res.json({ stateChain, jsonlChain });
  });

  router.get('/mcp/google-oauth-url', (req, res) => {
    const origin = `${req.protocol}://${req.get('host')}`;
    const info = buildGoogleOAuthUrl(`${origin}/api/mcp/google-oauth-callback`);
    res.json(info);
  });

  router.get('/mcp/google-oauth-callback', async (req, res) => {
    const wantsJson = String(req.headers.accept || '').includes('application/json');
    const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
    const oauthErrorDesc =
      typeof req.query.error_description === 'string' ? req.query.error_description : '';

    if (oauthError) {
      const message = `Google OAuth2 megszakítva: ${oauthErrorDesc || oauthError}`;
      if (wantsJson) return res.status(400).json({ ok: false, status: 'error', message });
      return res
        .status(400)
        .type('html')
        .send(
          `<!doctype html><html lang="hu"><body style="font-family:sans-serif;padding:2rem;"><h2>Google csatlakozás sikertelen</h2><p>${message.replace(/</g, '&lt;')}</p><a href="/">Vissza a NovaSwarmhoz</a></body></html>`
        );
    }

    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    if (!code) {
      const message = 'Hiányzó OAuth2 code paraméter.';
      if (wantsJson) return res.status(400).json({ ok: false, status: 'error', message });
      return res
        .status(400)
        .type('html')
        .send(
          `<!doctype html><html lang="hu"><body style="font-family:sans-serif;padding:2rem;"><h2>Google csatlakozás sikertelen</h2><p>${message}</p><a href="/">Vissza a NovaSwarmhoz</a></body></html>`
        );
    }

    const origin = `${req.protocol}://${req.get('host')}`;
    const result = await exchangeGoogleOAuthCode({
      code,
      redirectUri: `${origin}/api/mcp/google-oauth-callback`,
    });
    if (result.ok) {
      broadcastEvent('state:updated');
    }
    if (wantsJson) {
      return res.status(result.ok ? 200 : 400).json(result);
    }
    return res
      .status(result.ok ? 200 : 400)
      .type('html')
      .send(
        `<!doctype html><html lang="hu"><body style="font-family:sans-serif;padding:2rem;"><h2>${result.ok ? 'Google Workspace csatlakoztatva' : 'Google csatlakozás sikertelen'}</h2><p>${result.message.replace(/</g, '&lt;')}</p><a href="/">Vissza a NovaSwarmhoz</a></body></html>`
      );
  });
}
