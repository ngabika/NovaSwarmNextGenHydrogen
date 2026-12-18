import { requireWebAuthMiddleware } from '../security/auth';
import { isSystemLockedDown } from '../security/totalAutonomy';
import { createBatch03Router } from './agentAutomationRouter';
import { createUniversalV8Router } from './agentEcosystemLabRouter';
import { createBatch09Router } from './autonomyCollabRouter';
import { createAutonomyOpsRouter } from './autonomyOpsRouter';
import { createUniversalV6Router } from './autonomyRulesLabRouter';
import { createCoreRouter } from './coreRouter';
import { createBatch08Router } from './dataDocsTestingRouter';
import { createBatch05Router } from './devToolsAgendaFinanceRouter';
import { createUniversalV4Router } from './hardwareNetWorkbenchRouter';
import { createUniversalV7Router } from './knowledgeDecisionsLabRouter';
import { createBatch06Router } from './learningHealthMediaRouter';
import { createUniversalV5Router } from './migrationAutopilotRouter';
import { createRemoteAdminRouter } from './mobileApiV1Router';
import { createMuseSuiteRouter } from './museSuiteRouter';
import { createNetworkPushRouter } from './networkPushRouter';
import { createUniversalV3Router } from './nightShiftOpsRouter';
import { createBatch02Router } from './piOpsSecurityRouter';
import { createPlatformRouter } from './platformRouter';
import { handleApiError } from './routeError';
import { createBatch04Router } from './smarthomeNetworkCommsRouter';
import { createBatch07Router } from './travelFamilyBusinessRouter';
import { createBatch10Router } from './voiceFilesIntegrationsRouter';
import express from 'express';
import path from 'node:path';
import { registerAuthOnboardingRoutes } from './authOnboardingRoutes';
import { registerCalendarHomeWorkflowRoutes } from './calendarHomeWorkflowRoutes';
import { registerChannelFederationRoutes } from './channelFederationRoutes';
import { registerChatAgentKanbanRoutes } from './chatAgentKanbanRoutes';
import { registerIdeaMemoryRoutes } from './ideaMemoryRoutes';
import { registerInfraRoutes } from './infraRoutes';
import { registerProductivityResearchRoutes } from './productivityResearchRoutes';
import { registerProviderGatewayRoutes } from './providerGatewayRoutes';
import { registerSettingsRoutes } from './settingsRoutes';
import { registerSkillsMcpRoutes } from './skillsMcpRoutes';
import { registerTerminalOpsRoutes } from './terminalOpsRoutes';

export function createApiRouter(
  broadcastEvent: (type: string, payload?: unknown) => void
): express.Router {
  const router = express.Router();

  router.use(requireWebAuthMiddleware);

  router.use((req, res, next) => {
    if (!isSystemLockedDown() || req.method === 'GET') {
      return next();
    }
    const allowedWhileLocked = new Set([
      '/auth/login',
      '/auth/logout',
      '/auth/status',
      '/total-autonomy/unlock',
      '/total-autonomy/restore',
      '/kill-switch',
    ]);
    if (allowedWhileLocked.has(req.path)) {
      return next();
    }
    return res.status(423).json({
      error:
        'A Vészleállítás (LOCKDOWN) aktív — minden rendszer- és ügynökművelet zárolva van a tulajdonosi feloldásig.',
      code: 'SYSTEM_LOCKED_DOWN',
    });
  });

  const handleErr = handleApiError;

  registerAuthOnboardingRoutes(router, broadcastEvent, handleErr);
  registerSettingsRoutes(router, broadcastEvent, handleErr);
  registerProviderGatewayRoutes(router, broadcastEvent, handleErr);
  registerChatAgentKanbanRoutes(router, broadcastEvent, handleErr);
  registerIdeaMemoryRoutes(router, broadcastEvent, handleErr);
  registerSkillsMcpRoutes(router, broadcastEvent, handleErr);
  registerChannelFederationRoutes(router, broadcastEvent, handleErr);
  registerTerminalOpsRoutes(router, broadcastEvent, handleErr);
  registerInfraRoutes(router, broadcastEvent, handleErr);
  registerCalendarHomeWorkflowRoutes(router, broadcastEvent, handleErr);
  registerProductivityResearchRoutes(router, broadcastEvent, handleErr);

  router.use(createCoreRouter());
  router.use(createAutonomyOpsRouter(broadcastEvent));
  router.use(createNetworkPushRouter(broadcastEvent));

  router.use('/platform', createPlatformRouter(broadcastEvent));
  router.use('/batch02', createBatch02Router(broadcastEvent));
  router.use('/batch03', createBatch03Router(broadcastEvent));
  router.use('/batch04', createBatch04Router(broadcastEvent));
  router.use('/batch05', createBatch05Router(broadcastEvent));
  router.use('/batch06', createBatch06Router(broadcastEvent));
  router.use('/batch07', createBatch07Router(broadcastEvent));
  router.use('/batch08', createBatch08Router(broadcastEvent));
  router.use('/batch09', createBatch09Router(broadcastEvent));
  router.use('/batch10', createBatch10Router(broadcastEvent));
  router.use('/v3', createUniversalV3Router(broadcastEvent));
  router.use('/v4', createUniversalV4Router(broadcastEvent));
  router.use('/v5', createUniversalV5Router(broadcastEvent));
  router.use('/v6', createUniversalV6Router(broadcastEvent));
  router.use('/v7', createUniversalV7Router(broadcastEvent));
  router.use('/v8', createUniversalV8Router(broadcastEvent));
  router.use('/agent-studio', createMuseSuiteRouter(broadcastEvent));
  router.use('/remote', createRemoteAdminRouter(broadcastEvent));

  // Unknown /api/* must be a JSON 404, never the SPA index.html with 200
  // (WebUI audit, 90-round test): API clients cannot tell success from a
  // typo'd path otherwise.
  router.use((req, res) => {
    return res.status(404).json({
      error: `Ismeretlen API végpont: ${req.method} /api${req.path}`,
      code: 'API_NOT_FOUND',
    });
  });

  return router;
}
