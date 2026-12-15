import { type ProviderId, type Settings } from '../../shared/types';
import { createAgent } from '../agents/engine';
import { decorateGoogleWorkspaceServers } from '../mcp/googleWorkspace';
import { addPersistentMemory } from '../memory/vectorStore';
import { addProviderKey, discoverModels, getResponseCacheSize } from '../providers/router';
import { detectActiveSandboxBackend, getSandboxCapabilities } from '../sandbox/supervisorSandbox';
import {
  WEB_SESSION_COOKIE_NAME,
  authenticateOperatorPassword,
  checkLoginRateLimit,
  clearLoginFailures,
  consumeOneTimeSetupCode,
  ensureOneTimeSetupCode,
  extractClientIp,
  hasValidHumanSessionCookie,
  isRequestAuthorized,
  issueSessionToken,
  recordLoginFailure,
  verifyOneTimeSetupCode,
} from '../security/auth';
import {
  checkSudoNopasswd,
  getCachedSudoStatus,
  getPhoenixAutonomyStatus,
  maybeRunDailyAutoPhoenixSnapshot,
  toggleFullAutonomyProfile,
} from '../security/autonomyProfile';
import { recordLoginEvent } from '../security/defensiveSuite';
import {
  appendAuditLog,
  getState,
  hasWebAuthPassword,
  normalizePasswordInput,
  setTelegramTokenSecret,
  setWebAuthPassword,
  updateState,
} from '../state/store';
import { collectHardwareMetrics } from '../system/ops';
import { listTerminalSessions } from '../terminal/ptyManager';
import { handleApiError } from './routeError';
import express from 'express';
import path from 'node:path';

export function registerAuthOnboardingRoutes(
  router: express.Router,
  broadcastEvent: (type: string, payload?: unknown) => void,
  handleErr: typeof handleApiError
): void {
  // LAN Operator Auth endpoints
  router.get('/auth/status', (req, res) => {
    const s = getState().settings;
    const hasPw = hasWebAuthPassword();
    const missingPasswordState = Boolean(s.webAuthEnabled && !hasPw);
    if (missingPasswordState) {
      ensureOneTimeSetupCode();
    }
    res.json({
      webAuthEnabled: s.webAuthEnabled,
      webAuthHasPassword: hasPw,
      missingPasswordState,
      authClaimRequired: missingPasswordState,
      setupCodeRequired: missingPasswordState,
      authenticated: isRequestAuthorized(req.headers),
      language: s.language,
    });
  });

  router.post('/auth/login', (req, res) => {
    const s = getState().settings;
    const hasPw = hasWebAuthPassword();
    const clientIp = extractClientIp(req);
    const userAgent =
      typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : 'unknown';

    if (!s.webAuthEnabled && !hasPw) {
      recordLoginEvent({ ip: clientIp, userAgent, ok: true, mode: 'passwordless_lan' });
      return res.json({ ok: true, authenticated: true, passwordlessMode: true });
    }
    if (s.webAuthEnabled && !hasPw) {
      recordLoginEvent({
        ip: clientIp,
        userAgent,
        ok: false,
        mode: 'password',
        reason: 'NO_PASSWORD_CONFIGURED',
      });
      return res.status(401).json({
        error:
          "Félbehagyott telepítés: nincs beállított operátori jelszó. Állíts be jelszót helyben vagy a 'novaswarm set-password' paranccsal.",
        code: 'NO_PASSWORD_CONFIGURED',
      });
    }

    const rateCheck = checkLoginRateLimit(clientIp);
    if (!rateCheck.allowed) {
      recordLoginEvent({
        ip: clientIp,
        userAgent,
        ok: false,
        mode: 'password',
        reason: 'AUTH_RATE_LIMITED',
      });
      appendAuditLog({
        type: 'security',
        sourceAgentId: 'web-auth',
        sourceAgentName: 'Web Hitelesítés',
        message: `Blokkolt belépési kísérlet zár alatt (IP: ${clientIp}, hátralevő idő: ${rateCheck.retryAfterSeconds} mp).`,
        verifiedExecution: true,
      });
      res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
      return res.status(429).json({
        error: `Túl sok sikertelen belépési kísérlet. Próbáld újra ${rateCheck.retryAfterSeconds} másodperc múlva.`,
        code: 'AUTH_RATE_LIMITED',
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      });
    }

    const { password } = req.body as { password?: string };
    const normalizedPw = normalizePasswordInput(password || '');
    if (!normalizedPw) return res.status(400).json({ error: 'Jelszó megadása kötelező.' });
    const token = authenticateOperatorPassword(normalizedPw);
    if (!token) {
      const fail = recordLoginFailure(clientIp);
      recordLoginEvent({
        ip: clientIp,
        userAgent,
        ok: false,
        mode: 'password',
        reason: 'INVALID_PASSWORD',
      });
      return res.status(401).json({
        error:
          fail.retryAfterSeconds > 0
            ? `Hibás operátori jelszó. Exponenciális fiókzár aktiválva (${fail.retryAfterSeconds} mp).`
            : 'Hibás operátori jelszó.',
        remainingAttempts: Math.max(0, 5 - fail.failures),
      });
    }
    clearLoginFailures(clientIp);
    const loginMeta = recordLoginEvent({ ip: clientIp, userAgent, ok: true, mode: 'password' });
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie(WEB_SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.json({ ok: true, authenticated: true, isNewDevice: loginMeta.isNewDevice });
  });

  router.post('/auth/logout', (req, res) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.clearCookie(WEB_SESSION_COOKIE_NAME, {
      path: '/',
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
    });
    res.json({ ok: true });
  });

  router.post('/auth/password', (req, res) => {
    const alreadyHasPw = hasWebAuthPassword();
    const currentSettings = getState().settings;
    if (alreadyHasPw && !isRequestAuthorized(req.headers)) {
      return res.status(401).json({
        error:
          'A jelszó módosításához vagy a zár átkapcsolásához meglévő operátori bejelentkezés szükséges.',
        code: 'WEB_AUTH_REQUIRED',
      });
    }

    const { password, enable, setupCode } = req.body as {
      password?: string;
      enable?: boolean;
      setupCode?: string;
    };

    // Only enforce one-time setup code if webAuthEnabled is already locked on without a password;
    // in intentional passwordless LAN mode (!webAuthEnabled), setting an initial password from the banner/settings works directly.
    if (!alreadyHasPw && currentSettings.webAuthEnabled) {
      const clientIp = extractClientIp(req);
      const rateCheck = checkLoginRateLimit(clientIp);
      if (!rateCheck.allowed) {
        res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
        return res.status(429).json({
          error: `Túl sok hibás setup-kód kísérlet. Próbáld újra ${rateCheck.retryAfterSeconds} másodperc múlva.`,
          code: 'AUTH_RATE_LIMITED',
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        });
      }
      if (!verifyOneTimeSetupCode(setupCode)) {
        recordLoginFailure(clientIp, Date.now(), 'Érvénytelen egyszeri setup-kód');
        return res.status(403).json({
          error:
            'Érvénytelen vagy hiányzó egyszeri setup-kód. Olvasd ki a szerver konzolról vagy a .novaswarm-setup.log fájlból!',
          code: 'INVALID_SETUP_CODE',
        });
      }
    }

    const normalizedPw = normalizePasswordInput(typeof password === 'string' ? password : '');
    if (normalizedPw.length > 0) {
      if (normalizedPw.length < 8) {
        return res.status(400).json({ error: 'A jelszónak legalább 8 karakterből kell állnia.' });
      }
      setWebAuthPassword(normalizedPw);
      if (!alreadyHasPw) {
        consumeOneTimeSetupCode();
        appendAuditLog({
          type: 'security',
          sourceAgentId: 'web-auth',
          sourceAgentName: 'Web Hitelesítés',
          message: currentSettings.webAuthEnabled
            ? 'Első operátori jelszó beállítva az egyszeri setup-kód felhasználásával (kód érvénytelenítve).'
            : 'Operátori jelszó beállítva jelszó nélküli LAN módból — LAN webes zár bekapcsolva.',
          verifiedExecution: true,
        });
      } else {
        appendAuditLog({
          type: 'security',
          sourceAgentId: 'web-auth',
          sourceAgentName: 'Web Hitelesítés',
          message: 'Operátori jelszó módosítva.',
          verifiedExecution: true,
        });
      }
    }
    const hasPw = hasWebAuthPassword();
    if (enable && !hasPw) {
      return res
        .status(400)
        .json({ error: 'Előbb állíts be operátori jelszót a LAN zár bekapcsolásához.' });
    }
    updateState((s) => {
      s.settings.webAuthHasPassword = hasPw;
      if (typeof enable === 'boolean') {
        s.settings.webAuthEnabled = enable && hasPw;
      } else if (hasPw && !alreadyHasPw) {
        s.settings.webAuthEnabled = true;
      }
    });
    if (hasPw) {
      res.cookie(WEB_SESSION_COOKIE_NAME, issueSessionToken(), {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    broadcastEvent('state:updated');
    res.json({
      ok: true,
      webAuthEnabled: getState().settings.webAuthEnabled,
      webAuthHasPassword: hasPw,
    });
  });

  router.get('/state', (_req, res) => {
    const rawState = getState();
    // Fill in the non-secret Google scope summary so the UI can warn about a
    // too-narrow old token and offer re-authorization right after an update.
    const state = {
      ...rawState,
      mcpServers: decorateGoogleWorkspaceServers(rawState.mcpServers),
    };
    const hardware = collectHardwareMetrics();
    const terminalSessions = listTerminalSessions();
    const sudoStatus = getCachedSudoStatus() || checkSudoNopasswd();
    const phoenixAutonomy = getPhoenixAutonomyStatus();
    res.json({
      state,
      hardware,
      terminalSessions,
      cacheSize: getResponseCacheSize(),
      sandboxBackend: detectActiveSandboxBackend(),
      sandboxCapabilities: getSandboxCapabilities(),
      sudoStatus,
      phoenixAutonomy,
    });
  });

  router.get('/system/sudo-check', (_req, res) => {
    const status = checkSudoNopasswd();
    res.json({ status });
  });

  router.post('/system/sudo-check', (_req, res) => {
    const status = checkSudoNopasswd();
    broadcastEvent('state:updated');
    res.json({ status });
  });

  router.post('/autonomy-profile', async (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool'] || req.headers.authorization) {
        return res.status(403).json({
          error: 'Ágens vagy Bearer token nem módosíthatja a Teljes autonómia profilt.',
          code: 'AGENT_PRIVILEGE_BOUNDARY',
        });
      }
      if (hasWebAuthPassword() && !hasValidHumanSessionCookie(req.headers)) {
        return res.status(401).json({
          error:
            'A Teljes autonómia profil kapcsolásához érvényes emberi Web UI munkamenet-süti szükséges.',
          code: 'HUMAN_SESSION_REQUIRED',
        });
      }
      const { enabled, password } = req.body as { enabled?: boolean; password?: string };
      if (typeof enabled !== 'boolean') {
        return res.status(400).json({ error: 'Az "enabled" boolean mező kötelező.' });
      }
      const result = await toggleFullAutonomyProfile({
        enabled,
        password,
        clientIp: extractClientIp(req),
      });
      if (result.retryAfterSeconds) {
        res.setHeader('Retry-After', String(result.retryAfterSeconds));
      }
      if (!result.ok) {
        return res.status(result.statusCode).json({
          error: result.error,
          code: result.code,
          retryAfterSeconds: result.retryAfterSeconds,
        });
      }
      if (enabled) {
        maybeRunDailyAutoPhoenixSnapshot();
      }
      broadcastEvent('state:updated');
      return res.json({
        ok: true,
        settings: getState().settings,
        phoenixAutonomy: getPhoenixAutonomyStatus(),
      });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // 6-step Setup Wizard completion (one-time only unless already authenticated)
  router.post('/onboarding/complete', async (req, res) => {
    try {
      const currentState = getState();
      if (currentState.settings.onboardingCompleted) {
        return res.status(403).json({
          error:
            'A kezdeti telepítő varázsló már lezárult; a beállítások a Beállítások menüben módosíthatók.',
          code: 'ONBOARDING_ALREADY_COMPLETED',
        });
      }

      const body = req.body as {
        language: Settings['language'];
        ollamaOnlyMode: boolean;
        primaryProvider: ProviderId;
        apiKeys?: Partial<Record<ProviderId, string>>;
        telegramToken?: string;
        telegramChatId?: string;
        operatorPassword?: string;
        setupCode?: string;
        userProfile: string;
        firstAgent: {
          name: string;
          role: string;
          avatar?: string;
          systemPrompt: string;
          modelId?: string;
          providerId?: ProviderId;
          webSearchEnabled?: boolean;
          hostExecutionEnabled?: boolean;
        };
        hostPermissionsGranted?: boolean;
      };

      if (!body.firstAgent?.name?.trim()) {
        return res.status(400).json({ error: 'Az első ágens neve kötelező.' });
      }
      const normalizedOnboardPw = normalizePasswordInput(body.operatorPassword || '');
      if (normalizedOnboardPw.length > 0) {
        if (!hasWebAuthPassword() && currentState.settings.webAuthEnabled) {
          if (!verifyOneTimeSetupCode(body.setupCode)) {
            return res.status(403).json({
              error:
                'Az operátori jelszó beállításához érvényes egyszeri setup-kód szükséges (szerver konzol / .novaswarm-setup.log).',
              code: 'INVALID_SETUP_CODE',
            });
          }
        }
        if (normalizedOnboardPw.length < 8) {
          return res
            .status(400)
            .json({ error: 'Az operátori jelszónak legalább 8 karakterből kell állnia.' });
        }
        const hadPw = hasWebAuthPassword();
        setWebAuthPassword(normalizedOnboardPw);
        if (!hadPw) {
          consumeOneTimeSetupCode();
        }
      }
      const hasPw = hasWebAuthPassword();

      updateState((s) => {
        s.settings.language = body.language || 'hu';
        s.settings.ollamaOnlyMode = Boolean(body.ollamaOnlyMode);
        s.settings.primaryProvider = body.ollamaOnlyMode
          ? 'ollama'
          : body.primaryProvider || 'gemini';
        s.settings.userProfile = (body.userProfile || '').trim();
        s.settings.hostPermissionsGranted = Boolean(body.hostPermissionsGranted);
        s.settings.webAuthHasPassword = hasPw;
        s.settings.webAuthEnabled = hasPw ? true : s.settings.webAuthEnabled;
        s.settings.telegramChatId = (body.telegramChatId || '').trim();
        const allowed = s.settings.telegramAllowedChatIds || [];
        if (s.settings.telegramChatId && !allowed.includes(s.settings.telegramChatId)) {
          s.settings.telegramAllowedChatIds = [...allowed, s.settings.telegramChatId];
        }
        if (body.telegramToken?.trim()) {
          setTelegramTokenSecret(body.telegramToken.trim());
          s.settings.telegramHasToken = true;
          s.settings.telegramEnabled = Boolean(s.settings.telegramChatId);
        }
        s.settings.onboardingCompleted = true;
      });

      if (body.apiKeys) {
        for (const [prov, key] of Object.entries(body.apiKeys)) {
          if (key && key.trim().length > 4) {
            addProviderKey(prov as ProviderId, key.trim(), 'Kezdő API kulcs');
          }
        }
      }

      updateState((s) => {
        s.agents = s.agents.filter((a) => a.isSupervisor);
        s.kanban = [];
      });

      createAgent({
        name: body.firstAgent.name,
        role: body.firstAgent.role || 'Általános Asszisztens',
        avatar: body.firstAgent.avatar || 'bot',
        parentAgentId: null,
        systemPrompt: body.firstAgent.systemPrompt,
        providerId: body.ollamaOnlyMode
          ? 'ollama'
          : body.firstAgent.providerId || body.primaryProvider || 'gemini',
        modelId: body.firstAgent.modelId,
        webSearchEnabled: body.firstAgent.webSearchEnabled ?? true,
        hostExecutionEnabled:
          Boolean(body.hostPermissionsGranted) && (body.firstAgent.hostExecutionEnabled ?? false),
      });

      if (body.userProfile?.trim()) {
        addPersistentMemory({
          content: `Felhasználói bemutatkozás és kommunikációs elvárás: ${body.userProfile.trim()}`,
          entity: 'Felhasználói Profil',
          tags: ['profile', 'preferences'],
          links: ['Kezdő Ágens'],
          importanceScore: 1.0,
          tier: 'hot',
        });
      }

      if (hasPw) {
        res.cookie(WEB_SESSION_COOKIE_NAME, issueSessionToken(), {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });
      }

      void discoverModels().catch(() => {});
      broadcastEvent('state:updated');
      res.json({ ok: true, state: getState() });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/onboarding/autostart', (_req, res) => {
    const state = getState();
    if (state.settings.onboardingCompleted) {
      return res.status(403).json({
        error: 'A kezdeti telepítő varázsló már lezárult.',
        code: 'ONBOARDING_ALREADY_COMPLETED',
      });
    }
    updateState((s) => {
      s.settings.onboardingCompleted = true;
      s.settings.ollamaOnlyMode = s.settings.providerKeys.gemini.length === 0;
      if (!s.settings.userProfile) {
        s.settings.userProfile = 'Rendszermérnök felhasználó, tömör technikai válaszokat preferál.';
      }
    });
    if (getState().agents.filter((a) => !a.isSupervisor).length === 0) {
      createAgent({
        name: 'Központi Asszisztens',
        role: 'Általános Asszisztens',
        systemPrompt:
          'Precíz személyi AI ágens a jóváhagyási szabályok és biztonsági korlátok betartásával.',
        hostExecutionEnabled: false,
      });
    }
    broadcastEvent('state:updated');
    res.json({ ok: true, state: getState() });
  });
}
