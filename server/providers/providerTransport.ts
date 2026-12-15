import { safeFetch } from '../security/safeFetch';

export const PROVIDER_ALLOWED_HOSTS = [
  'generativelanguage.googleapis.com',
  'api.openai.com',
  'api.anthropic.com',
  'openrouter.ai',
];

export const __routerCloudFetch = (
  u: string | URL,
  init?: RequestInit,
  extraAllowedHosts: string[] = []
) =>
  safeFetch(u, {
    ...(init as any),
    profile: 'fixed-host',
    allowedHosts:
      extraAllowedHosts.length > 0
        ? [...PROVIDER_ALLOWED_HOSTS, ...extraAllowedHosts]
        : PROVIDER_ALLOWED_HOSTS,
    caller: 'routerCloud',
  });
export const __routerOllamaFetch = (u: string | URL, init?: RequestInit) =>
  safeFetch(u, { ...(init as any), profile: 'lan', caller: 'routerOllama' });

/** Mutable provider runtime state, owned by this module. */
export const providerRuntimeState = {
  lastQueueTelegramAlertMs: 0,
  lastOllamaActivityMs: 0,
  ollamaMutexTail: Promise.resolve() as Promise<void>,
};
