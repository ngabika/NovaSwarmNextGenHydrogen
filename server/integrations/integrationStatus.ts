import { spawnSync } from 'node:child_process';
import { googleReauthMessage, googleScopeShortName } from '../../shared/googleScopes';
import { getGoogleScopeStatus } from '../mcp/googleWorkspace';
import { getNamedSecret, getState } from '../state/store';

/**
 * Deterministic integration status (v0.4.0).
 *
 * One honest, secret-free status line per live integration so the agent can
 * never invent a connected Home Assistant / router / image quota / TTS
 * engine. "Configured" only ever means the operator supplied the address
 * and credential; reachability is a separate live check. Tokens and
 * passwords are read from the vault for presence only and never returned.
 */

export interface IntegrationStatusLine {
  id: 'google' | 'home_assistant' | 'router' | 'gemini_image' | 'tts';
  configured: boolean;
  text: string;
}

function binaryPresent(bin: string): boolean {
  try {
    const res = spawnSync('which', [bin], { encoding: 'utf8', timeout: 2000 });
    return res.status === 0 && Boolean(String(res.stdout || '').trim());
  } catch {
    return false;
  }
}

export function googleStatusLine(): IntegrationStatusLine {
  const status = getGoogleScopeStatus();
  if (!status.hasToken) {
    return {
      id: 'google',
      configured: false,
      text: 'Google: nincs csatlakoztatva. Az MCP panelen a Google OAuth2 gombbal köthető össze (Gmail, Naptár, Drive).',
    };
  }
  if (status.reauthRequired) {
    return {
      id: 'google',
      configured: true,
      text: `Google: csatlakoztatva, de ${googleReauthMessage(status.missingScopes)}`,
    };
  }
  const granted = status.grantedScopes.map(googleScopeShortName).join(', ');
  return {
    id: 'google',
    configured: true,
    text: `Google: csatlakoztatva${granted ? `, engedélyek: ${granted}` : ''}. Drive keresés és naptárírás engedélyezett.`,
  };
}

export function homeAssistantStatusLine(): IntegrationStatusLine {
  const s = getState().settings;
  const url = String(s.homeAssistantUrl || '').trim();
  const hasToken = Boolean(getNamedSecret('home_assistant_token'));
  if (!url || !hasToken) {
    const missing = [!url && 'LAN-cím', !hasToken && 'hosszú élettartamú token']
      .filter(Boolean)
      .join(' és ');
    return {
      id: 'home_assistant',
      configured: false,
      text: `Home Assistant: nincs beállítva (hiányzik: ${missing}). A Beállításokban add meg a LAN-címet és a tokent; a token csak a titkosított vaultba kerül. Addig entitást nem listázok és eszközt nem kapcsolok.`,
    };
  }
  return {
    id: 'home_assistant',
    configured: true,
    text: `Home Assistant: beállítva (${url}), token a vaultban. Entitáslista és védett service-hívás elérhető, audit naplóval.`,
  };
}

export function routerStatusLine(): IntegrationStatusLine {
  const s = getState().settings as unknown as Record<string, unknown>;
  const kind = String(s.routerAdapterKind || '').trim();
  const baseUrl = String(s.routerBaseUrl || '').trim();
  const username = String(s.routerUsername || '').trim();
  const hasPassword = Boolean(getNamedSecret('router_adapter_password'));
  if (!kind || !baseUrl || !username || !hasPassword) {
    const missing = [
      !kind && 'adapter típus (OpenWrt/UniFi/MikroTik)',
      !baseUrl && 'LAN-cím',
      !username && 'felhasználónév',
      !hasPassword && 'jelszó',
    ]
      .filter(Boolean)
      .join(', ');
    return {
      id: 'router',
      configured: false,
      text: `Router-adapter: nincs beállítva (hiányzik: ${missing}). Csak LAN, csak olvasó; a jelszó csak a vaultba kerül. Addig routerállapotot nem találok ki.`,
    };
  }
  return {
    id: 'router',
    configured: true,
    text: `Router-adapter: beállítva (${kind}, ${baseUrl}), csak LAN, csak olvasó.`,
  };
}

export function geminiImageStatusLine(): IntegrationStatusLine {
  const pool = getState().settings.providerKeys?.gemini || [];
  const enabled = pool.filter((k) => k && k.enabled !== false);
  if (enabled.length === 0) {
    return {
      id: 'gemini_image',
      configured: false,
      text: 'Kép-generálás (Gemini): nincs aktív Gemini API kulcs, ezért nem működik. Kulcs a Modellek és kulcsok felületen adható meg; kvóta hiba esetén őszintén jelzem, képet nem találok ki.',
    };
  }
  return {
    id: 'gemini_image',
    configured: true,
    text: `Kép-generálás (Gemini): ${enabled.length} aktív kulcs van, a kvóta a szolgáltatótól függ; kvóta hiba (429) esetén őszintén jelzem.`,
  };
}

export function ttsStatusLine(
  probe: (bin: string) => boolean = binaryPresent
): IntegrationStatusLine {
  const piper = probe('piper');
  const espeak = probe('espeak-ng');
  if (!piper && !espeak) {
    return {
      id: 'tts',
      configured: false,
      text: 'Felolvasás (TTS): sem Piper, sem espeak-ng nincs a gazdagépen, ezért a hanggenerálás nem működik; böngészős felolvasás használható. Telepítés: espeak-ng csomag a Pi-n.',
    };
  }
  const engines = [piper && 'Piper', espeak && 'espeak-ng'].filter(Boolean).join(' + ');
  return {
    id: 'tts',
    configured: true,
    text: `Felolvasás (TTS): elérhető (${engines}).${piper ? '' : ' Piper nincs telepítve, az espeak-ng a tartalék motor.'}`,
  };
}

export function integrationStatusLines(): IntegrationStatusLine[] {
  return [
    googleStatusLine(),
    homeAssistantStatusLine(),
    routerStatusLine(),
    geminiImageStatusLine(),
    ttsStatusLine(),
  ];
}

export function formatIntegrationStatus(topic?: string): string {
  const lines = integrationStatusLines();
  const wanted = topic ? lines.filter((l) => l.id === topic) : lines;
  return (wanted.length ? wanted : lines).map((l) => `- ${l.text}`).join('\n');
}
