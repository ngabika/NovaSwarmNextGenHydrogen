import crypto from 'node:crypto';
import type { ScopedApiTokenRecord, ScopedApiTokenScope } from '../../shared/types';
import { buildOpenApiSpec } from '../power/devOpsStudio';
import { constantTimeEqual } from '../security/egressAndCrypto';
import {
  appendAuditLog,
  deleteScopedApiTokenHash,
  getState,
  listScopedApiTokenHashes,
  setScopedApiTokenHash,
  updateState,
} from '../state/store';

const ALLOWED_READ_PATH_SCOPES: Array<{ prefix: string; requiredScope: ScopedApiTokenScope }> = [
  { prefix: '/openapi.json', requiredScope: 'read:openapi' },
  { prefix: '/platform/status', requiredScope: 'read:status' },
  { prefix: '/platform/service-graph', requiredScope: 'read:platform' },
  { prefix: '/platform/plugins', requiredScope: 'read:platform' },
  { prefix: '/platform/flags', requiredScope: 'read:platform' },
  { prefix: '/platform/jobs', requiredScope: 'read:platform' },
  { prefix: '/platform/profiler', requiredScope: 'read:platform' },
  { prefix: '/platform/cache', requiredScope: 'read:platform' },
  { prefix: '/platform/migrations', requiredScope: 'read:platform' },
  { prefix: '/platform/events', requiredScope: 'read:platform' },
  { prefix: '/state', requiredScope: 'read:state' },
];

const STRICTLY_DENIED_PREFIXES = [
  '/auth',
  '/settings',
  '/autonomy-profile',
  '/total-autonomy',
  '/system/ops',
  '/system/terminal',
  '/network/devices',
  '/mcp',
];

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createScopedApiToken(input: { label: string; scopes: ScopedApiTokenScope[] }): {
  rawToken: string;
  record: ScopedApiTokenRecord;
} {
  const validScopes = new Set<ScopedApiTokenScope>([
    'read:status',
    'read:platform',
    'read:openapi',
    'read:state',
  ]);
  const scopes = (input.scopes || []).filter((s): s is ScopedApiTokenScope => validScopes.has(s));
  if (scopes.length === 0) {
    throw new Error('Legalább egy érvényes olvasási jogosultság (scope) kötelező.');
  }

  const id = `tok-${crypto.randomUUID().slice(0, 8)}`;
  const rawSecret = crypto.randomBytes(24).toString('hex');
  const rawToken = `nsw_${id}_${rawSecret}`;
  const maskedPrefix = `nsw_${id}_****${rawSecret.slice(-4)}`;
  const record: ScopedApiTokenRecord = {
    id,
    label: input.label.trim() || 'Külső API token',
    maskedPrefix,
    scopes,
    enabled: true,
    createdAt: new Date().toISOString(),
    lastUsedAt: null,
  };

  setScopedApiTokenHash(id, hashToken(rawToken));
  updateState((s) => {
    s.scopedApiTokens = [record, ...(s.scopedApiTokens || [])];
  });
  appendAuditLog({
    type: 'security',
    sourceAgentId: 'openapi-auth',
    sourceAgentName: 'Külső Token Kezelő',
    message: `Korlátozott API token létrehozva: ${record.label} (${scopes.join(', ')}).`,
    verifiedExecution: true,
  });
  return { rawToken, record };
}

export function revokeScopedApiToken(tokenId: string): boolean {
  let removed = false;
  updateState((s) => {
    const before = (s.scopedApiTokens || []).length;
    s.scopedApiTokens = (s.scopedApiTokens || []).filter((t) => t.id !== tokenId);
    removed = s.scopedApiTokens.length < before;
  });
  deleteScopedApiTokenHash(tokenId);
  if (removed) {
    appendAuditLog({
      type: 'security',
      sourceAgentId: 'openapi-auth',
      sourceAgentName: 'Külső Token Kezelő',
      message: `Korlátozott API token visszavonva (${tokenId}).`,
      verifiedExecution: true,
    });
  }
  return removed;
}

export function authenticateScopedApiToken(
  authorizationHeader: string | undefined,
  method: string,
  apiRelativePath: string
): { isScopedTokenAttempt: boolean; authorized: boolean; reason?: string; tokenId?: string } {
  const auth = (authorizationHeader || '').trim();
  if (!auth.toLowerCase().startsWith('bearer nsw_')) {
    return { isScopedTokenAttempt: false, authorized: false };
  }
  const rawToken = auth.slice(7).trim();
  const s = getState();
  if (!s.settings.scopedApiTokensEnabled) {
    return { isScopedTokenAttempt: true, authorized: false, reason: 'SCOPED_TOKENS_DISABLED' };
  }
  if (method.toUpperCase() !== 'GET') {
    return { isScopedTokenAttempt: true, authorized: false, reason: 'READ_ONLY_SCOPE_ENFORCED' };
  }
  const cleanPath = apiRelativePath.split('?')[0] || '/';
  if (STRICTLY_DENIED_PREFIXES.some((p) => cleanPath === p || cleanPath.startsWith(`${p}/`))) {
    return { isScopedTokenAttempt: true, authorized: false, reason: 'PRIVILEGED_ENDPOINT_BLOCKED' };
  }

  const rule = ALLOWED_READ_PATH_SCOPES.find(
    (r) => cleanPath === r.prefix || cleanPath.startsWith(`${r.prefix}/`)
  );
  if (!rule) {
    return {
      isScopedTokenAttempt: true,
      authorized: false,
      reason: 'PATH_NOT_IN_SCOPED_ALLOWLIST',
    };
  }

  const presentedHash = hashToken(rawToken);
  const hashes = listScopedApiTokenHashes();
  const tokens = s.scopedApiTokens || [];

  for (const tok of tokens) {
    if (!tok.enabled) continue;
    const expectedHash = hashes[tok.id];
    if (!expectedHash) continue;
    if (constantTimeEqual(presentedHash, expectedHash)) {
      if (!tok.scopes.includes(rule.requiredScope)) {
        return { isScopedTokenAttempt: true, authorized: false, reason: 'MISSING_REQUIRED_SCOPE' };
      }
      updateState((draft) => {
        const hit = (draft.scopedApiTokens || []).find((x) => x.id === tok.id);
        if (hit) hit.lastUsedAt = new Date().toISOString();
      });
      return { isScopedTokenAttempt: true, authorized: true, tokenId: tok.id };
    }
  }

  return { isScopedTokenAttempt: true, authorized: false, reason: 'INVALID_SCOPED_TOKEN' };
}

/** F290: Extended OpenAPI 3.1 Spec merging core + Batch 01 Platform endpoints */
export function buildExtendedOpenApiSpec() {
  const base = buildOpenApiSpec();
  return {
    ...base,
    info: {
      ...base.info,
      version: '3.1.0',
      description:
        'NovaSwarm Control Plane, Platform API & AI Gateway OpenAPI 3.1 specifikáció (LAN + opcionális olvasási API token támogatással).',
    },
    components: {
      securitySchemes: {
        scopedBearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description:
            'Opcionális, tulajdonos által létrehozott korlátozott olvasási token (nsw_...).',
        },
      },
    },
    paths: {
      ...base.paths,
      '/openapi.json': { get: { summary: 'OpenAPI 3.1 JSON dokumentáció (read:openapi)' } },
      '/system/doctor': { post: { summary: 'Egységes rendszer-egészség doktor (F220)' } },
      '/platform/status': {
        get: {
          summary:
            'Platform áttekintő állapot, erőforrás-költségvetés és lusta modulok (read:status)',
        },
      },
      '/platform/catalog': {
        get: { summary: 'Helyi és fehérlistás Modul-áruház katalógus (F282)' },
      },
      '/platform/plugins': {
        get: { summary: 'Telepített és függőben lévő 3rd-party modulok (F281)' },
      },
      '/platform/plugins/install': {
        post: {
          summary: 'Plugin telepítése jóváhagyási kapuval és szerveroldali kockázatelemzéssel',
        },
      },
      '/platform/plugins/{id}/execute': {
        post: { summary: 'Plugin futtatása szigorú Docker/bwrap sandboxban' },
      },
      '/platform/flags': { get: { summary: 'Feature-flag rendszer állapota (F213)' } },
      '/platform/service-graph': {
        get: { summary: 'Szolgáltatás-gráf és topológiai indítási sorrend (F283)' },
      },
      '/platform/jobs': { get: { summary: 'Prioritásos háttérfeladat-sor állapota (F284)' } },
      '/platform/quotas': {
        get: { summary: 'Ágensenkénti CPU/RAM/idő/token erőforrás-kvóták (F285)' },
      },
      '/platform/profiler': {
        get: { summary: 'Műveleti teljesítmény-profilozó P50/P95 mutatók (F286)' },
      },
      '/platform/cache': {
        get: { summary: 'Többrétegű cache (model, web, compute) statisztikák (F287)' },
      },
      '/platform/migrations': {
        get: { summary: 'Verziózott SQLite migrációs keretrendszer állapota (F288)' },
      },
      '/platform/events': {
        get: { summary: 'Belső esemény-busz naplógyűrű és feliratkozások (F289)' },
      },
      '/platform/reliability/self-test': {
        post: { summary: 'Alapfunkciók átfogó öntesztje (F212)' },
      },
      '/platform/reliability/db-maintenance': {
        post: { summary: 'SQLite VACUUM + PRAGMA integrity_check karbantartás (F216)' },
      },
      '/platform/reliability/config/export': {
        get: { summary: 'Verziózott konfiguráció-export maszkolt titkokkal (F219)' },
      },
      '/platform/reliability/config/import': {
        post: { summary: 'Verziózott konfiguráció-import védelmi korlátokkal (F219)' },
      },
      '/platform/tokens': { get: { summary: 'Korlátozott külső API tokenek listázása (F290)' } },
    },
  };
}
