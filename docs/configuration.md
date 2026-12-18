# NovaSwarm konfiguráció

Egyetlen dokumentált konfigurációs forrás: `server/core/config.ts`
(`NovaSwarmConfigSchema`, Zod-validációval). A futásidejű beállítások
(.state.json) ettől külön élnek; titkok csak a titkosított vaultban és a
`.env` fájlban (600-as jogosultsággal) lehetnek, commitba soha nem kerülnek.

## Biztonságos alapértékek

| Beállítás | Alapérték | Jelentés |
| --- | --- | --- |
| `passwordRequired` | `true` | Webes jelszó kötelező. Az installer alapból generált jelszót állít be; jelszó nélküli LAN mód csak a kifejezett `--no-password` kapcsolóval. |
| `lanOnly` | `true` | Csak helyi hálózatról érhető el; internetre ne tedd ki, távoli eléréshez VPN (pl. Tailscale) kell. |
| `allowNopasswdSudo` | `false` | NOPASSWD sudo csak a kifejezett `--with-nopasswd-sudo` installer kapcsolóval kerül telepítésre. |
| `sandboxRequired` | `true` | Kódvégrehajtás csak bubblewrap/Docker sandboxban; sandbox nélkül a végrehajtás megtagadva. |
| `remoteAccessEnabled` | `false` | Távoli elérés alapból ki; párosítással, Ed25519 eszköz-aláírással kapcsolható. |
| `host` | `127.0.0.1` (kód) / LAN cím (installer `--host`) | Kötési cím. |
| `port` | `3000` | Web UI / API port. |
| `awsBedrockRegion` | `us-east-1` | Bedrock régió, formátum-validálva. |
| `ollamaUrl` | `http://127.0.0.1:11434` | Helyi Ollama végpont. |

## Környezeti változók (.env)

A `.env.example` a teljes lista; a fontosabbak:

- Szolgáltatói kulcsok: `GEMINI_API_KEYS`, `OPENAI_API_KEYS`,
  `ANTHROPIC_API_KEYS`, `OPENROUTER_API_KEYS`, `BEDROCK_API_KEYS`
  (vagy `AWS_BEARER_TOKEN_BEDROCK`), `AWS_BEDROCK_REGION`.
- Google: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
  (Gmail/Naptár/Drive OAuth; scope-ok: `shared/googleScopes.ts`).
- Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.
- `NOVASWARM_ALLOWED_HOSTS`: engedélyezett Host fejlécek (DNS-rebinding védelem).
- Biztonsági kapcsolók (csak kifejezett opt-in):
  `NOVASWARM_ALLOW_PASSWORDLESS_LAN=true`,
  `NOVASWARM_ALLOW_NOPASSWD_SUDO=true`,
  `NOVASWARM_WITH_REMOTE_ACCESS=1`, `NOVASWARM_LAN_ONLY=false`.

## Külső integrációkhoz szükséges adatok (Gábortól)

Ezek nélkül a funkció őszintén „nincs beállítva" állapotot jelez, kulccsal működik:

- Home Assistant: LAN cím + long-lived access token (vaultba).
- Router-adapter (Telekom Sagemcom/OpenWrt/UniFi/MikroTik/általános
  típusfelismerés): LAN cím + felhasználónév/jelszó a WebUI-ban
  (Rendszer → Beállítások → „Hang, Telegram és integrációk" →
  „Router-adapter (csak LAN)"), jelszó csak vaultba. Olvasás mindig;
  beállítás-módosítás autonóm módon csak bekapcsolt WebUI írási
  engedéllyel (alapból ki), audit naplóval, visszaolvasással és hiba
  esetén visszaállítással. Veszélyes művelet (firmware, gyári
  visszaállítás, WAN/PPPoE, távoli elérés) soha nem automatikus.
- Google újraengedélyezés a bővített scope-okhoz (`drive.readonly`,
  `calendar.events`): MCP panel → „Újraengedélyezés (Google OAuth2)".
- Képgenerálás: Gemini kulcs és kvóta; TTS: Piper/espeak-ng a gazdagépen.
