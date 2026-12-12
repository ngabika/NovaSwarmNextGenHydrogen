import type express from 'express';
import { HostPermissionDeniedError, KillSwitchActiveError } from '../security/permissionGate';
import {
  CircuitBreakerOpenError,
  InviolableGuaranteeError,
  UntrustedInjectionBlockedError,
} from '../security/totalAutonomy';
import { ForbiddenZoneError, SecretLeakDetectedError } from '../selfmod/gitGuard';

export function handleApiError(res: express.Response, err: unknown): express.Response {
  if (err instanceof HostPermissionDeniedError || err instanceof KillSwitchActiveError) {
    return res.status(403).json({ error: err.message, code: err.code });
  }
  if (
    err instanceof ForbiddenZoneError ||
    err instanceof SecretLeakDetectedError ||
    err instanceof InviolableGuaranteeError ||
    err instanceof UntrustedInjectionBlockedError
  ) {
    return res.status(403).json({ error: err.message, code: err.code });
  }
  if (err instanceof CircuitBreakerOpenError) {
    return res.status(423).json({ error: err.message, code: err.code });
  }
  const msg = err instanceof Error ? err.message : String(err);
  return res.status(400).json({ error: msg });
}
