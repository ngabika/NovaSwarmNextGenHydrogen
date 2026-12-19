import { spawnSync } from 'node:child_process';
import { googleReauthMessage, googleScopeShortName } from '../../shared/googleScopes';
import { getGoogleScopeStatus } from '../mcp/googleWorkspace';
import { getNamedSecret, getState, getTelegramTokenSecret } from '../state/store';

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
  id: 'google' | 'home_assistant' | 'router' | 'gemini_image' | 'tts' | 'telegram' | 'bedrock';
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
      text: 'Google: nincs csatlakoztatva. Szolgáltatók és költségek → MCP & Skillek, a Google Workspace sorában a Google OAuth2 gombbal köthető össze (Gmail, Naptár, Drive).',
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
      text: `Home Assistant: nincs beállítva (hiányzik: ${missing}). Rendszer → Beállítások → „Hang, Telegram és integrációk" csoport → „Home Assistant URL & Token" mezőkben add meg a LAN-címet és a tokent; a token csak a titkosított vaultba kerül. Addig entitást nem listázok és eszközt nem kapcsolok.`,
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
      !kind && 'adapter típus (Telekom Sagemcom/OpenWrt/UniFi/MikroTik/általános)',
      !baseUrl && 'LAN-cím',
      !username && 'felhasználónév',
      !hasPassword && 'jelszó',
    ]
      .filter(Boolean)
      .join(', ');
    return {
      id: 'router',
      configured: false,
      text: `Router-adapter: nincs beállítva (hiányzik: ${missing}). Rendszer → Beállítások → „Hang, Telegram és integrációk" csoport → „Router-adapter" mezőkben add meg; csak LAN, a jelszó csak a vaultba kerül. Addig routerállapotot nem találok ki.`,
    };
  }
  const writeEnabled = Boolean(s.routerWriteEnabled);
  return {
    id: 'router',
    configured: true,
    text: `Router-adapter: beállítva (${kind}, ${baseUrl}), csak LAN, jelszó a vaultban. Írási engedély: ${writeEnabled ? 'bekapcsolva (autonóm módosítás audit naplóval, visszaolvasással)' : 'kikapcsolva (csak olvasás)'}.`,
  };
}

export function geminiImageStatusLine(): IntegrationStatusLine {
  const pool = getState().settings.providerKeys?.gemini || [];
  const enabled = pool.filter((k) => k && k.enabled !== false);
  if (enabled.length === 0) {
    return {
      id: 'gemini_image',
      configured: false,
      text: 'Kép-generálás (Gemini): nincs aktív Gemini API kulcs, ezért nem működik. Kulcs a Szolgáltatók és költségek képernyőn adható meg (Google Gemini szolgáltató); kvóta hiba esetén őszintén jelzem, képet nem találok ki.',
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

export function telegramStatusLine(): IntegrationStatusLine {
  const s = getState().settings;
  const hasToken = Boolean(getTelegramTokenSecret()) || Boolean(s.telegramHasToken);
  if (!hasToken) {
    return {
      id: 'telegram',
      configured: false,
      text: 'Telegram: nincs bot token beállítva. Rendszer → Beállítások → „Alap beállítások" csoport → „Telegram Bot Token" mezőben add meg; a token csak a titkosított vaultba kerül.',
    };
  }
  return {
    id: 'telegram',
    configured: true,
    text: `Telegram: bot token a vaultban, csatorna ${s.telegramEnabled ? 'bekapcsolva' : 'kikapcsolva'}.`,
  };
}

export function bedrockStatusLine(): IntegrationStatusLine {
  const pool = getState().settings.providerKeys?.bedrock || [];
  const enabled = pool.filter((k) => k && k.enabled !== false);
  if (enabled.length === 0) {
    return {
      id: 'bedrock',
      configured: false,
      text: 'Amazon Bedrock: nincs aktív Bedrock API kulcs. Szolgáltatók és költségek → „Kulcs-Pool, Projekt-kvóta & Terheléselosztás" panelen add hozzá, szolgáltató: Amazon Bedrock (AWS); nem a Telegram Bot Token mezőbe való.',
    };
  }
  return {
    id: 'bedrock',
    configured: true,
    text: `Amazon Bedrock: ${enabled.length} aktív kulcs van a vaultban (Szolgáltatók és költségek → Kulcs-Pool).`,
  };
}

export function integrationStatusLines(): IntegrationStatusLine[] {
  return [
    googleStatusLine(),
    homeAssistantStatusLine(),
    routerStatusLine(),
    geminiImageStatusLine(),
    ttsStatusLine(),
    telegramStatusLine(),
    bedrockStatusLine(),
  ];
}

export function formatIntegrationStatus(topic?: string, allowedIds?: ReadonlySet<string>): string {
  const lines = integrationStatusLines();
  // No-topic status (P4): only core + enabled-extension integrations,
  // never a dump that implies disabled extensions are live.
  const pool = allowedIds ? lines.filter((l) => allowedIds.has(l.id)) : lines;
  const wanted = topic ? pool.filter((l) => l.id === topic) : pool;
  return (wanted.length ? wanted : pool).map((l) => `- ${l.text}`).join('\n');
}

export type IntegrationSetupTopic = IntegrationStatusLine['id'];

/**
 * Deterministic setup guidance (v0.4.2 live-test fix).
 *
 * Gábor asked on Telegram where to enter the Home Assistant IP/token so
 * NovaSwarm can connect; the LLM sent him to Home Assistant's own
 * configuration.yaml and then claimed it cannot connect to external
 * devices at all. Both are wrong: these integrations exist, and their
 * credentials are entered in NovaSwarm's own WebUI. The locations below
 * name the real UI (checked against src/App.tsx navigation and
 * src/components/settings/SettingsHangTelegramSection.tsx /
 * McpSkillsView): never invent a menu item, never claim the integration
 * cannot connect — report what is missing instead.
 */
const SETUP_GUIDES: Record<IntegrationSetupTopic, string> = {
  home_assistant:
    'Igen, tudok csatlakozni a Home Assistantodhoz — az integráció megvan, csak a címed és a tokened kell hozzá. ' +
    'A NovaSwarm WebUI-ban add meg, nem a Home Assistant configuration.yaml fájljában: ' +
    'Rendszer → Beállítások → „Hang, Telegram és integrációk" csoport → „Home Assistant URL & Token" mezők. ' +
    'Balra a LAN-cím (pl. http://homeassistant.local:8123 vagy http://192.168.1.x:8123), jobbra a hosszú élettartamú (Long-lived) token, majd Mentés. ' +
    'A token a titkosított vaultba kerül; chatbe/Telegramra ne írd be.',
  router:
    'Igen, tudok csatlakozni a routeredhez — csak LAN-on, Telekom Sagemcomhoz is. ' +
    'A NovaSwarm WebUI-ban add meg: Rendszer → Beállítások → „Hang, Telegram és integrációk" csoport → ' +
    '„Router-adapter (csak LAN)" mezők: adapter típus (Telekom Sagemcom / OpenWrt / UniFi / MikroTik / Általános – típusfelismerés), LAN-cím (a router helyi címe, pl. http://192.168.1.1), felhasználónév (Telekom Sagemcomnál jellemzően admin) és jelszó, majd Mentés. ' +
    'A jelszó csak a titkosított vaultba kerül, vissza nem jelenik meg (csak „jelszó beállítva" jelzés látszik); chatbe/Telegramra ne írd be. ' +
    'Olvasni tudok állapotot, Wi-Fi csatornát/sávszélességet, DHCP-t, porttovábbításokat és firmware-t, optimalizálási javaslatokat adok, és ha a WebUI-ban bekapcsolod a router írási engedélyt, a beállításokat autonóm módon módosítom is (Wi-Fi, DHCP, DNS, porttovábbítás, újraindítás) — engedélykérés nélkül, audit naplóval, visszaolvasással és hiba esetén visszaállítással. Veszélyes műveletet (firmware frissítés, gyári visszaállítás, WAN/PPPoE, távoli elérés) autonóm módon soha nem végzek.',
  google:
    'A Google (Gmail, Naptár, Drive) összekötése és újraengedélyezése a NovaSwarm WebUI-ban történik: ' +
    'Szolgáltatók és költségek → MCP & Skillek → a Google Workspace sorában az „Újraengedélyezés (Google OAuth2)" ' +
    '(vagy „Google OAuth2") gomb. A Google felületén engedélyezd az összes kért jogosultságot, különösen a drive.readonly és calendar.events engedélyt. ' +
    'Jelszót chatbe/Telegramra ne írj.',
  gemini_image:
    'A Gemini API kulcsot a NovaSwarm WebUI-ban add meg: Szolgáltatók és költségek képernyő → új kulcs hozzáadása, szolgáltató: Google Gemini. ' +
    'A kulcs titkosítva kerül a vaultba; chatbe/Telegramra ne írd be. A kép-generálás ezután a Gemini kvótától függ.',
  tts:
    'A felolvasás (TTS) beállítása a NovaSwarm WebUI-ban van: Rendszer → Beállítások → „Hang, Telegram és integrációk" csoport. ' +
    'Ott a „Piper Neurális TTS Parancs / Útvonal (opcionális)" mező és a „Gazdagép hangszóró felolvasás (Piper / espeak-ng)" kapcsoló. ' +
    'A Piper vagy espeak-ng motornak a gazdagépen (Pi) kell telepítve lennie; böngészős felolvasás telepítés nélkül is működhet.',
  telegram:
    'A Telegram bot tokent a NovaSwarm WebUI-ban add meg: Rendszer → Beállítások → „Alap beállítások" csoport → ' +
    '„Telegram Bot Token" mező, majd Mentés. A token a titkosított vaultba kerül; chatbe/Telegramra ne írd be, és én sem adom ki.',
  bedrock:
    'Az Amazon Bedrock (AWS) API kulcsot a NovaSwarm WebUI-ban add meg: Szolgáltatók és költségek fő szekció → ' +
    '„Kulcs-Pool, Projekt-kvóta & Terheléselosztás" panel → szolgáltató legördülő: „Amazon Bedrock (AWS)", címke, majd az ' +
    '„API kulcs (titkosítva a szerver vaultban tárolva)..." mező és „Hozzáadás" gomb. Nem a Telegram Bot Token mezőbe való. ' +
    'A kulcs titkosítva kerül a vaultba; chatbe/Telegramra ne írd be.',
};

export function formatIntegrationSetup(topic?: IntegrationSetupTopic): string {
  if (!topic) {
    return [
      'Az integrációk adatait a NovaSwarm saját WebUI-jában kell megadni, nem az eszközök saját konfigurációjában, és titkot (token/jelszó/kulcs) chatbe/Telegramra ne írj.',
      ...integrationStatusLines().map((l) => `- ${SETUP_GUIDES[l.id]}`),
    ].join('\n');
  }
  const status = integrationStatusLines().find((l) => l.id === topic);
  return `${SETUP_GUIDES[topic]}${status ? `\nJelenlegi állapot: ${status.text}` : ''}`;
}
