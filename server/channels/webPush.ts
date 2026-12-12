import crypto from 'node:crypto';
import type { WebPushSubscriptionRecord } from '../../shared/types';
import { validateSafeOutboundUrl } from '../security/egressAndCrypto';
import {
  appendAuditLog,
  getNamedSecret,
  getState,
  setNamedSecret,
  updateState,
} from '../state/store';

function toBase64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function ensureVapidKeys(): { publicKey: string; privateKeyPem: string } {
  const existingPub = getNamedSecret('vapid_public_key');
  const existingPriv = getNamedSecret('vapid_private_pem');
  if (existingPub && existingPriv) {
    return { publicKey: existingPub, privateKeyPem: existingPriv };
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = publicKey.export({ format: 'jwk' }) as { x?: string; y?: string };
  const xBuf = Buffer.from(jwk.x || '', 'base64url');
  const yBuf = Buffer.from(jwk.y || '', 'base64url');
  const uncompressed = Buffer.concat([Buffer.from([0x04]), xBuf, yBuf]);
  const pubB64Url = toBase64Url(uncompressed);
  const privPem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();

  setNamedSecret('vapid_public_key', pubB64Url);
  setNamedSecret('vapid_private_pem', privPem);
  return { publicKey: pubB64Url, privateKeyPem: privPem };
}

function buildVapidAuthHeader(
  endpoint: string,
  privateKeyPem: string,
  publicKeyB64: string
): string {
  const origin = new URL(endpoint).origin;
  const header = toBase64Url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payload = toBase64Url(
    Buffer.from(
      JSON.stringify({
        aud: origin,
        exp: Math.floor(Date.now() / 1000) + 12 * 3600,
        sub: 'mailto:admin@novaswarm.local',
      })
    )
  );
  const unsigned = `${header}.${payload}`;
  const sig = crypto.sign('sha256', Buffer.from(unsigned), {
    key: privateKeyPem,
    dsaEncoding: 'ieee-p1363',
  });
  return `vapid t=${unsigned}.${toBase64Url(sig)}, k=${publicKeyB64}`;
}

export function saveWebPushSubscription(input: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string;
}): WebPushSubscriptionRecord {
  const urlCheck = validateSafeOutboundUrl(input.endpoint);
  if (!urlCheck.ok) {
    throw new Error(urlCheck.reason || 'Érvénytelen Web Push végpont URL.');
  }
  if (!input.keys?.p256dh?.trim() || !input.keys?.auth?.trim()) {
    throw new Error('Hiányzó Web Push titkosítási kulcsok (p256dh / auth).');
  }

  const now = new Date().toISOString();
  const id = `push-${crypto.createHash('sha256').update(input.endpoint).digest('hex').slice(0, 10)}`;
  const rec: WebPushSubscriptionRecord = {
    id,
    endpoint: input.endpoint.trim(),
    keys: {
      p256dh: input.keys.p256dh.trim(),
      auth: input.keys.auth.trim(),
    },
    userAgent: input.userAgent?.slice(0, 160),
    createdAt: now,
  };

  updateState((s) => {
    const filtered = (s.webPushSubscriptions || []).filter((x) => x.endpoint !== rec.endpoint);
    s.webPushSubscriptions = [rec, ...filtered].slice(0, 30);
  });

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'web-push',
    sourceAgentName: 'Web Push Értesítések',
    message: `Mobil/böngésző Web Push feliratkozás rögzítve (${new URL(rec.endpoint).hostname})`,
    verifiedExecution: true,
  });

  return rec;
}

export function removeWebPushSubscription(endpointOrId: string): boolean {
  const before = (getState().webPushSubscriptions || []).length;
  updateState((s) => {
    s.webPushSubscriptions = (s.webPushSubscriptions || []).filter(
      (x) => x.id !== endpointOrId && x.endpoint !== endpointOrId
    );
  });
  return (getState().webPushSubscriptions || []).length < before;
}

export async function dispatchWebPushNotification(
  payload: { title: string; body: string; tag?: string },
  opts?: { fetchFn?: typeof fetch; broadcastEvent?: (type: string, payload?: unknown) => void }
): Promise<{
  attempted: number;
  delivered: number;
  failedEndpoints: string[];
  disabled?: boolean;
}> {
  const s = getState();
  if (s.settings.webPushEnabled === false) {
    return { attempted: 0, delivered: 0, failedEndpoints: [], disabled: true };
  }

  opts?.broadcastEvent?.('push:notification', payload);

  const subs = s.webPushSubscriptions || [];
  if (subs.length === 0) {
    return { attempted: 0, delivered: 0, failedEndpoints: [] };
  }

  const { publicKey, privateKeyPem } = ensureVapidKeys();
  const fetchFn = opts?.fetchFn || fetch;
  let delivered = 0;
  const failedEndpoints: string[] = [];
  const staleIds: string[] = [];

  for (const sub of subs) {
    const check = validateSafeOutboundUrl(sub.endpoint);
    if (!check.ok) {
      failedEndpoints.push(sub.endpoint);
      continue;
    }
    try {
      const authHeader = buildVapidAuthHeader(sub.endpoint, privateKeyPem, publicKey);
      const res = await fetchFn(sub.endpoint, {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          TTL: '60',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok || res.status === 201 || res.status === 202) {
        delivered += 1;
      } else if (res.status === 404 || res.status === 410) {
        staleIds.push(sub.id);
        failedEndpoints.push(sub.endpoint);
      } else {
        failedEndpoints.push(sub.endpoint);
      }
    } catch {
      failedEndpoints.push(sub.endpoint);
    }
  }

  if (staleIds.length > 0) {
    updateState((draft) => {
      draft.webPushSubscriptions = (draft.webPushSubscriptions || []).filter(
        (x) => !staleIds.includes(x.id)
      );
    });
  }

  return { attempted: subs.length, delivered, failedEndpoints };
}
