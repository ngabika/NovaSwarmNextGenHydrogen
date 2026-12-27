// NovaSwarm integrációs csomag C (0.9.33): OpenClaw 351 funkció saját
// implementációban. Forrásleltár: projekt-funkcioleltar-20261227/openclaw.md
// (dokumentáció alapú statikus leltár, 2026-12-27). Semmilyen OpenClaw-kód
// nincs átvéve: a regiszter és a motorok NovaSwarm-saját logika.
//
// Státuszok őszintén:
// - implemented: NovaSwarmban ma is él (Telegram, WebChat/WebUI, Bedrock,
//   Gemini, Ollama, heartbeat, TTS/STT, skill-rendszer, időjárás).
// - implemented-core: a mag NovaSwarm-megfelelője megvan (gateway/session/
//   tool/memória/cron/config/slash/debug logika), csatorna- vagy
//   szolgáltató-specifikus bekötés nélkül.
// - prepared-gated: előkészítve, de fiók/token/API-kulcs/OAuth Gábor lépése
//   (WhatsApp, Slack, Discord, Signal, iMessage, Matrix, Teams és a többi
//   csatorna, a legtöbb modellszolgáltató, piacterek).
// - needs-data: élő adatra/forrásra vár (pl. címtár, helykeresés adat).
// - needs-hardware: eszköz kell hozzá (Mac/iPhone/Android node, kamera,
//   képernyő, GPS, Apple-alkalmazások).
//
// A motorok tiszták és determinisztikusak: hálózat, fájlrendszer és
// folyamatindítás nélkül döntenek/terveznek, a végrehajtás a hívó dolga.

export type OpenClawFeatureStatus =
  | "implemented" | "implemented-core" | "prepared-gated"
  | "needs-data" | "needs-hardware";
export type OpenClawFeatureKind = "mcp" | "skill";

export interface OpenClawFeature {
  id: string;
  sourceNo: number;
  name: string;
  group: string;
  kind: OpenClawFeatureKind;
  status: OpenClawFeatureStatus;
  description: string;
}

export const OPENCLAW_FEATURES: OpenClawFeature[] = [
  {"id": "openclaw-001", "sourceNo": 1, "name": "Local-first Gateway daemon", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Egy hoston futó vezérlősík sessions/channels/tools/events felett."},
  {"id": "openclaw-002", "sourceNo": 2, "name": "Gateway WebSocket+HTTP egy porton", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Alapértelmezett 127.0.0.1:18789."},
  {"id": "openclaw-003", "sourceNo": 3, "name": "WS protokoll v4", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Connect.challenge nonce, connect, hello-ok handshake."},
  {"id": "openclaw-004", "sourceNo": 4, "name": "Operator/node szerepek", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Operator és node role, scope-okkal."},
  {"id": "openclaw-005", "sourceNo": 5, "name": "Operator scope-ok", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Operator.read/write/admin, approvals, pairing."},
  {"id": "openclaw-006", "sourceNo": 6, "name": "Presence/health snapshot", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Hello-ok presence+health, uptime."},
  {"id": "openclaw-007", "sourceNo": 7, "name": "Config hot-reload", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Openclaw.json figyelése, legtöbb változás élő, hybrid reload."},
  {"id": "openclaw-008", "sourceNo": 8, "name": "Pi agent runtime RPC", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Tool streaming + block streaming."},
  {"id": "openclaw-009", "sourceNo": 9, "name": "Multi-agent routing", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Csatorna/account/peer -> izolált agent, workspace, session."},
  {"id": "openclaw-010", "sourceNo": 10, "name": "Izolált agentek", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Saját workspace, session store, auth profiles, sandbox, memory."},
  {"id": "openclaw-011", "sourceNo": 11, "name": "Session modell", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Agent:<id>:<key> kulcsok, per-agent sessions."},
  {"id": "openclaw-012", "sourceNo": 12, "name": "Session compaction", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "/compact, sessions.compact, auto memory flush."},
  {"id": "openclaw-013", "sourceNo": 13, "name": "Subagent spawn", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Sessions_spawn, steer, háttérfeladatok."},
  {"id": "openclaw-014", "sourceNo": 14, "name": "ACP runtime", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "prepared-gated", "description": "Acp CLI / acpx plugin, külső coding agent futtatás."},
  {"id": "openclaw-015", "sourceNo": 15, "name": "A2A protokoll plugin", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "prepared-gated", "description": "Agent-to-Agent v1.0 channel plugin."},
  {"id": "openclaw-016", "sourceNo": 16, "name": "Task ledger / flows", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "needs-data", "description": "Tasks, flows CLI, detached work nyilvántartás."},
  {"id": "openclaw-017", "sourceNo": 17, "name": "Standing orders", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Minden sessionbe injektált tartós utasítás."},
  {"id": "openclaw-018", "sourceNo": 18, "name": "Inferred commitments", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "needs-data", "description": "Heartbeat által kézbesített rövid követések."},
  {"id": "openclaw-019", "sourceNo": 19, "name": "Dreaming memory consolidation", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Opt-in háttér cron, küszöb feletti promote MEMORY.md-be."},
  {"id": "openclaw-020", "sourceNo": 20, "name": "Active Memory plugin", "group": "Alap, Gateway, agent runtime", "kind": "skill", "status": "implemented-core", "description": "Pre-reply retrieval, Remember privát beszélgetésekben."},
  {"id": "openclaw-021", "sourceNo": 21, "name": "setup", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Config+workspace inicializálás."},
  {"id": "openclaw-022", "sourceNo": 22, "name": "onboard", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Interaktív wizard gateway/workspace/channels/skills, --install-daemon."},
  {"id": "openclaw-023", "sourceNo": 23, "name": "configure", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Interaktív config wizard."},
  {"id": "openclaw-024", "sourceNo": 24, "name": "config get/set/unset", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Dot-path olvasás/írás/törlés, JSON5 érték."},
  {"id": "openclaw-025", "sourceNo": 25, "name": "config validate/schema/file/patch", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Validálás, JSON Schema kiírás, patch fájlból."},
  {"id": "openclaw-026", "sourceNo": 26, "name": "doctor", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Health check + quick fix, --deep/--fix."},
  {"id": "openclaw-027", "sourceNo": 27, "name": "dashboard", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Control UI megnyitása tokennel, --no-open."},
  {"id": "openclaw-028", "sourceNo": 28, "name": "tui / chat / terminal", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Terminál UI gateway vagy local embedded módban."},
  {"id": "openclaw-029", "sourceNo": 29, "name": "agent", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Egy agent turn gatewayen át, --message."},
  {"id": "openclaw-030", "sourceNo": 30, "name": "agents list/add/delete", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Izolált agentek kezelése, bindings."},
  {"id": "openclaw-031", "sourceNo": 31, "name": "message send", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Üzenetküldés csatornára --target/--to."},
  {"id": "openclaw-032", "sourceNo": 32, "name": "channels list/status/add", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Csatornák, --probe állapot."},
  {"id": "openclaw-033", "sourceNo": 33, "name": "models list/status/set", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Modellkatalógus, alapmodell."},
  {"id": "openclaw-034", "sourceNo": 34, "name": "models auth add/setup-token", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Provider auth profil."},
  {"id": "openclaw-035", "sourceNo": 35, "name": "gateway run", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Foreground gateway, --port --verbose --tailscale."},
  {"id": "openclaw-036", "sourceNo": 36, "name": "gateway install/uninstall", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Launchd/systemd user service."},
  {"id": "openclaw-037", "sourceNo": 37, "name": "gateway start/stop/restart", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Service lifecycle."},
  {"id": "openclaw-038", "sourceNo": 38, "name": "gateway status/health/probe/discover", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Diagnosztika, felfedezés."},
  {"id": "openclaw-039", "sourceNo": 39, "name": "gateway call <method>", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "RPC hívás CLI-ból JSON paraméterrel."},
  {"id": "openclaw-040", "sourceNo": 40, "name": "gateway usage-cost", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "needs-data", "description": "Használat/költség lekérdezés."},
  {"id": "openclaw-041", "sourceNo": 41, "name": "status / health", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Összállapot, --deep --usage --json."},
  {"id": "openclaw-042", "sourceNo": 42, "name": "sessions", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Session lista/kezelés."},
  {"id": "openclaw-043", "sourceNo": 43, "name": "logs --follow", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Napló követés, --limit --json --plain."},
  {"id": "openclaw-044", "sourceNo": 44, "name": "cron status/list/add/edit/rm/enable/disable/runs/run", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Ütemezett feladatok."},
  {"id": "openclaw-045", "sourceNo": 45, "name": "automations list", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Aktív automatizálások."},
  {"id": "openclaw-046", "sourceNo": 46, "name": "nodes status/list/describe/invoke/run", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Node párosítás és parancsok."},
  {"id": "openclaw-047", "sourceNo": 47, "name": "nodes camera/canvas/screen", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Eszközképességek CLI-ból."},
  {"id": "openclaw-048", "sourceNo": 48, "name": "node run/install/start/stop/status", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Headless node host service."},
  {"id": "openclaw-049", "sourceNo": 49, "name": "devices list/approve/reject/revoke/rotate", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Eszközpárosítás és tokenek."},
  {"id": "openclaw-050", "sourceNo": 50, "name": "pairing", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Új node párosítása."},
  {"id": "openclaw-051", "sourceNo": 51, "name": "skills search/install/update/list/info/check", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Skill kezelés."},
  {"id": "openclaw-052", "sourceNo": 52, "name": "plugins list/inspect/install/uninstall/update/enable/disable/doctor", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Plugin kezelés."},
  {"id": "openclaw-053", "sourceNo": 53, "name": "plugins marketplace list / search", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "prepared-gated", "description": "Plugin piactér."},
  {"id": "openclaw-054", "sourceNo": 54, "name": "memory status/index/search", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Memória index és keresés."},
  {"id": "openclaw-055", "sourceNo": 55, "name": "hooks", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Hook kezelés CLI."},
  {"id": "openclaw-056", "sourceNo": 56, "name": "security audit", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Biztonsági audit, --deep."},
  {"id": "openclaw-057", "sourceNo": 57, "name": "sandbox", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Sandbox kezelés."},
  {"id": "openclaw-058", "sourceNo": 58, "name": "directory", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "needs-data", "description": "Címtár lekérdezés csatornákhoz."},
  {"id": "openclaw-059", "sourceNo": 59, "name": "dns", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "needs-data", "description": "DNS / felfedezés segéd."},
  {"id": "openclaw-060", "sourceNo": 60, "name": "docs", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Élő dokumentáció keresése CLI-ból."},
  {"id": "openclaw-061", "sourceNo": 61, "name": "completion", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Shell completion generálás."},
  {"id": "openclaw-062", "sourceNo": 62, "name": "update --channel stable|beta|dev", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Frissítési csatorna váltás."},
  {"id": "openclaw-063", "sourceNo": 63, "name": "reset --scope config", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Visszaállítás scope szerint."},
  {"id": "openclaw-064", "sourceNo": 64, "name": "daemon (legacy alias)", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Régi gateway service alias."},
  {"id": "openclaw-065", "sourceNo": 65, "name": "globális --profile/--dev/--log-level", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "implemented-core", "description": "Profil izoláció, dev port 19001, log szint."},
  {"id": "openclaw-066", "sourceNo": 66, "name": "plugin top-level parancsok", "group": "CLI parancsok (openclaw ...)", "kind": "skill", "status": "prepared-gated", "description": "Pl. openclaw voicecall pluginből."},
  {"id": "openclaw-067", "sourceNo": 67, "name": "WhatsApp csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Baileys WhatsApp Web, QR pairing, @openclaw/whatsapp."},
  {"id": "openclaw-068", "sourceNo": 68, "name": "Telegram csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "implemented", "description": "BotFather token, grammY, polling/webhook, core."},
  {"id": "openclaw-069", "sourceNo": 69, "name": "Slack csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Socket Mode / HTTP / relay, @openclaw/slack."},
  {"id": "openclaw-070", "sourceNo": 70, "name": "Discord csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Bot token, guild/channel/DM, voice channels, @openclaw/discord."},
  {"id": "openclaw-071", "sourceNo": 71, "name": "Google Chat csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Google Workspace chat csatorna."},
  {"id": "openclaw-072", "sourceNo": 72, "name": "Signal csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Signal-cli daemon, @openclaw/signal."},
  {"id": "openclaw-073", "sourceNo": 73, "name": "iMessage csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Imsg CLI signed-in Macen, @openclaw/imessage."},
  {"id": "openclaw-074", "sourceNo": 74, "name": "BlueBubbles csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "IMessage bridge (újabb verzióban eltávolítva jelölve - verziófüggő)."},
  {"id": "openclaw-075", "sourceNo": 75, "name": "IRC csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "IRC csatorna."},
  {"id": "openclaw-076", "sourceNo": 76, "name": "Microsoft Teams csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Teams csatorna."},
  {"id": "openclaw-077", "sourceNo": 77, "name": "Matrix csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Matrix plugin csatorna."},
  {"id": "openclaw-078", "sourceNo": 78, "name": "Feishu/Lark csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "AppId+appSecret."},
  {"id": "openclaw-079", "sourceNo": 79, "name": "LINE csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "LINE csatorna."},
  {"id": "openclaw-080", "sourceNo": 80, "name": "Mattermost csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Mattermost csatorna."},
  {"id": "openclaw-081", "sourceNo": 81, "name": "Nextcloud Talk csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Nextcloud Talk csatorna."},
  {"id": "openclaw-082", "sourceNo": 82, "name": "Nostr csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Nostr csatorna."},
  {"id": "openclaw-083", "sourceNo": 83, "name": "Synology Chat csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Synology Chat csatorna."},
  {"id": "openclaw-084", "sourceNo": 84, "name": "Tlon csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Tlon/Urbit csatorna."},
  {"id": "openclaw-085", "sourceNo": 85, "name": "Twitch csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Twitch chat csatorna."},
  {"id": "openclaw-086", "sourceNo": 86, "name": "Zalo csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Zalo csatorna."},
  {"id": "openclaw-087", "sourceNo": 87, "name": "Zalo Personal csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Személyes Zalo."},
  {"id": "openclaw-088", "sourceNo": 88, "name": "WeChat/WeCom csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "WeChat, külső plugin jelöléssel is."},
  {"id": "openclaw-089", "sourceNo": 89, "name": "QQ / QQ Bot csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "QQ csatorna."},
  {"id": "openclaw-090", "sourceNo": 90, "name": "WebChat csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "implemented", "description": "Beépített webes chat, core."},
  {"id": "openclaw-091", "sourceNo": 91, "name": "SMS csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Későbbi katalógusban szereplő csatorna."},
  {"id": "openclaw-092", "sourceNo": 92, "name": "X/Twitter csatorna", "group": "Csatornák (channels)", "kind": "mcp", "status": "prepared-gated", "description": "Későbbi katalógusban szereplő csatorna."},
  {"id": "openclaw-093", "sourceNo": 93, "name": "allowFrom / DM pairing", "group": "Csatornák (channels)", "kind": "mcp", "status": "implemented-core", "description": "Engedélyezett feladók, párosítás DM-re."},
  {"id": "openclaw-094", "sourceNo": 94, "name": "Group mention gating", "group": "Csatornák (channels)", "kind": "mcp", "status": "implemented-core", "description": "Csoportban mention/always activation."},
  {"id": "openclaw-095", "sourceNo": 95, "name": "Per-account channel config", "group": "Csatornák (channels)", "kind": "mcp", "status": "implemented-core", "description": "Csatornánkénti több account, külön beállítás."},
  {"id": "openclaw-096", "sourceNo": 96, "name": "Anthropic Claude modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Anthropic/*, API key/OAuth/setup-token."},
  {"id": "openclaw-097", "sourceNo": 97, "name": "OpenAI modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Openai/*, API key."},
  {"id": "openclaw-098", "sourceNo": 98, "name": "OpenAI Codex modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Openai-codex/*, ChatGPT/Codex OAuth."},
  {"id": "openclaw-099", "sourceNo": 99, "name": "Google Gemini modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "implemented", "description": "Google/*, GEMINI_API_KEY/OAuth."},
  {"id": "openclaw-100", "sourceNo": 100, "name": "Amazon Bedrock modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "implemented", "description": "Bedrock/amazon-bedrock/*, AWS credentials, cacheRetention."},
  {"id": "openclaw-101", "sourceNo": 101, "name": "OpenRouter modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Openrouter/<provider>/<model>."},
  {"id": "openclaw-102", "sourceNo": 102, "name": "Ollama local+cloud modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "implemented", "description": "Ollama/* natív /api/chat, ollama-cloud."},
  {"id": "openclaw-103", "sourceNo": 103, "name": "LM Studio modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Lmstudio/* helyi."},
  {"id": "openclaw-104", "sourceNo": 104, "name": "vLLM modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Vllm/* helyi/saját."},
  {"id": "openclaw-105", "sourceNo": 105, "name": "SGLang modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "SGLang provider."},
  {"id": "openclaw-106", "sourceNo": 106, "name": "llama.cpp modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Llama-cpp plugin, GGUF chat/embedding/kép."},
  {"id": "openclaw-107", "sourceNo": 107, "name": "GitHub Copilot modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Github-copilot/* device-flow OAuth."},
  {"id": "openclaw-108", "sourceNo": 108, "name": "xAI Grok modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Xai/*."},
  {"id": "openclaw-109", "sourceNo": 109, "name": "DeepSeek modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Deepseek/*."},
  {"id": "openclaw-110", "sourceNo": 110, "name": "Groq modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Groq provider."},
  {"id": "openclaw-111", "sourceNo": 111, "name": "Mistral modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Mistral provider."},
  {"id": "openclaw-112", "sourceNo": 112, "name": "MiniMax modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "MiniMax provider."},
  {"id": "openclaw-113", "sourceNo": 113, "name": "Moonshot/Kimi modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Moonshot AI provider."},
  {"id": "openclaw-114", "sourceNo": 114, "name": "Qwen / Model Studio modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Qwen provider."},
  {"id": "openclaw-115", "sourceNo": 115, "name": "Z.AI / GLM modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "GLM provider."},
  {"id": "openclaw-116", "sourceNo": 116, "name": "Perplexity modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Perplexity provider."},
  {"id": "openclaw-117", "sourceNo": 117, "name": "Together AI modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Together provider."},
  {"id": "openclaw-118", "sourceNo": 118, "name": "Venice modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Venice provider."},
  {"id": "openclaw-119", "sourceNo": 119, "name": "NVIDIA modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "NVIDIA provider."},
  {"id": "openclaw-120", "sourceNo": 120, "name": "Hugging Face modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "HF provider."},
  {"id": "openclaw-121", "sourceNo": 121, "name": "Cloudflare AI Gateway modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Cloudflare gateway provider."},
  {"id": "openclaw-122", "sourceNo": 122, "name": "Vercel AI Gateway modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "Vercel gateway provider."},
  {"id": "openclaw-123", "sourceNo": 123, "name": "LiteLLM modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "LiteLLM proxy provider."},
  {"id": "openclaw-124", "sourceNo": 124, "name": "Volcengine/Doubao, Qianfan, Xiaomi, Kilocode, OpenCode modellszolgáltató", "group": "Provider / modellek", "kind": "mcp", "status": "prepared-gated", "description": "További indexelt providerek."},
  {"id": "openclaw-125", "sourceNo": 125, "name": "Custom OpenAI-compatible provider", "group": "Provider / modellek", "kind": "mcp", "status": "implemented-core", "description": "Models.providers baseUrl+apiKey+api."},
  {"id": "openclaw-126", "sourceNo": 126, "name": "Primary+fallbacks modell-lánc", "group": "Provider / modellek", "kind": "mcp", "status": "implemented-core", "description": "Agents.defaults.model.primary/fallbacks, failover."},
  {"id": "openclaw-127", "sourceNo": 127, "name": "Image model", "group": "Provider / modellek", "kind": "mcp", "status": "implemented-core", "description": "Agents.defaults.imageModel, vision."},
  {"id": "openclaw-128", "sourceNo": 128, "name": "Model allowlist/alias", "group": "Provider / modellek", "kind": "mcp", "status": "implemented-core", "description": "Agents.defaults.models, /model picker."},
  {"id": "openclaw-129", "sourceNo": 129, "name": "Auth profiles + failover order", "group": "Provider / modellek", "kind": "mcp", "status": "implemented-core", "description": "Auth.profiles/order, ~/.openclaw/agents/<id>/agent/auth-profiles.json."},
  {"id": "openclaw-130", "sourceNo": 130, "name": "Prompt caching", "group": "Provider / modellek", "kind": "mcp", "status": "implemented-core", "description": "CacheRetention providerenként."},
  {"id": "openclaw-131", "sourceNo": 131, "name": "Usage/cost tracking", "group": "Provider / modellek", "kind": "mcp", "status": "needs-data", "description": "Provider quota, per-response token/költség."},
  {"id": "openclaw-132", "sourceNo": 132, "name": "read eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Fájlolvasás lapozással."},
  {"id": "openclaw-133", "sourceNo": 133, "name": "write eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Fájlírás/létrehozás."},
  {"id": "openclaw-134", "sourceNo": 134, "name": "edit eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Részleges fájlszerkesztés."},
  {"id": "openclaw-135", "sourceNo": 135, "name": "apply_patch eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Multi-hunk patch, kísérleti, OpenAI, tools.exec.applyPatch.enabled."},
  {"id": "openclaw-136", "sourceNo": 136, "name": "exec eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Shell parancs workspace-ben, host/node/sandbox target."},
  {"id": "openclaw-137", "sourceNo": 137, "name": "bash eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Runtime csoport alias/eszköz."},
  {"id": "openclaw-138", "sourceNo": 138, "name": "process list/poll/log/write/kill/clear/remove eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Háttér exec sessionök."},
  {"id": "openclaw-139", "sourceNo": 139, "name": "web_search eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Brave/Perplexity/Gemini/Grok/Kimi keresés."},
  {"id": "openclaw-140", "sourceNo": 140, "name": "web_fetch eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "URL -> markdown/text."},
  {"id": "openclaw-141", "sourceNo": 141, "name": "browser eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Dedikált Chromium vezérlés: navigate/click/screenshot."},
  {"id": "openclaw-142", "sourceNo": 142, "name": "canvas present/eval/snapshot/A2UI eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Node Canvas vezérlés."},
  {"id": "openclaw-143", "sourceNo": 143, "name": "nodes eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Párosított eszközök célzása."},
  {"id": "openclaw-144", "sourceNo": 144, "name": "cron tool eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Gateway cron/wakeup kezelés agentből."},
  {"id": "openclaw-145", "sourceNo": 145, "name": "gateway tool eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Gateway újraindítás/config agentből."},
  {"id": "openclaw-146", "sourceNo": 146, "name": "message tool eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Üzenetküldés minden csatornára."},
  {"id": "openclaw-147", "sourceNo": 147, "name": "sessions_list/history/send/spawn eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Session és subagent kezelés."},
  {"id": "openclaw-148", "sourceNo": 148, "name": "session_status eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Session állapot."},
  {"id": "openclaw-149", "sourceNo": 149, "name": "agents_list eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Agentek listája."},
  {"id": "openclaw-150", "sourceNo": 150, "name": "subagents eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Subagent kezelés/steer."},
  {"id": "openclaw-151", "sourceNo": 151, "name": "memory_search eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Szemantikus memória keresés."},
  {"id": "openclaw-152", "sourceNo": 152, "name": "memory_get eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Memóriafájl részlet olvasás."},
  {"id": "openclaw-153", "sourceNo": 153, "name": "image eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Kép elemzés/generálás kapcsolódó eszköz."},
  {"id": "openclaw-154", "sourceNo": 154, "name": "tool_create eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Automation csoportban új eszköz létrehozás (újabb verzió)."},
  {"id": "openclaw-155", "sourceNo": 155, "name": "tool policy profilok eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Minimal/coding/messaging/full, group:* shorthands."},
  {"id": "openclaw-156", "sourceNo": 156, "name": "tools allow/deny eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Eszköz engedélyező/tiltó lista."},
  {"id": "openclaw-157", "sourceNo": 157, "name": "Discord/Slack actions eszköz", "group": "Agent toolok", "kind": "mcp", "status": "implemented-core", "description": "Csatorna-specifikus műveletek eszközként."},
  {"id": "openclaw-158", "sourceNo": 158, "name": "MEMORY.md", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "Kurált hosszú távú memória, main session."},
  {"id": "openclaw-159", "sourceNo": 159, "name": "memory/YYYY-MM-DD.md", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "Napi naplók, ma+tegnap betöltve."},
  {"id": "openclaw-160", "sourceNo": 160, "name": "AGENTS.md", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "Működési utasítások."},
  {"id": "openclaw-161", "sourceNo": 161, "name": "SOUL.md", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "Személyiség/system prompt."},
  {"id": "openclaw-162", "sourceNo": 162, "name": "IDENTITY.md", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "Név, emoji, avatar."},
  {"id": "openclaw-163", "sourceNo": 163, "name": "USER.md", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "Felhasználói profil."},
  {"id": "openclaw-164", "sourceNo": 164, "name": "HEARTBEAT.md", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "Periodikus ellenőrzési lista."},
  {"id": "openclaw-165", "sourceNo": 165, "name": "BOOTSTRAP.md", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "Első futás rituálé, dev módban kihagyható."},
  {"id": "openclaw-166", "sourceNo": 166, "name": "TOOLS.md / workspace fájlok", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "Helyi eszközjegyzetek, bootstrap injection sorrend."},
  {"id": "openclaw-167", "sourceNo": 167, "name": "Vector memory search", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "Embedding alapú szemantikus keresés."},
  {"id": "openclaw-168", "sourceNo": 168, "name": "Memory embedding providerek", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "Külön embedding provider config."},
  {"id": "openclaw-169", "sourceNo": 169, "name": "Compaction memory flush", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "Tömörítés előtt memória kiírás."},
  {"id": "openclaw-170", "sourceNo": 170, "name": "Session-memory hook", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "Session végén összefoglaló memóriába."},
  {"id": "openclaw-171", "sourceNo": 171, "name": "Bootstrap extra files", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "További fájlok betöltése induláskor."},
  {"id": "openclaw-172", "sourceNo": 172, "name": "Per-agent workspace", "group": "Memória és workspace", "kind": "skill", "status": "implemented-core", "description": "~/.openclaw/workspace-<agentId>."},
  {"id": "openclaw-173", "sourceNo": 173, "name": "Cron one-shot (at)", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "Egyszeri időzített feladat."},
  {"id": "openclaw-174", "sourceNo": 174, "name": "Cron interval (every)", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "Ismétlődő intervallum."},
  {"id": "openclaw-175", "sourceNo": 175, "name": "Cron expression + timezone", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "5 mezős cron időzónával."},
  {"id": "openclaw-176", "sourceNo": 176, "name": "Cron isolated session", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "Friss agent turn külön sessionben."},
  {"id": "openclaw-177", "sourceNo": 177, "name": "Cron main-session system event", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "Fő sessionbe esemény."},
  {"id": "openclaw-178", "sourceNo": 178, "name": "Cron delivery announce/none/webhook", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "Kézbesítési módok."},
  {"id": "openclaw-179", "sourceNo": 179, "name": "Cron state/backoff/maxConcurrentRuns", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "Állapot, újrapróbálás, párhuzamosság."},
  {"id": "openclaw-180", "sourceNo": 180, "name": "Heartbeat 30 perc alap", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented", "description": "Periodikus main-session turn, HEARTBEAT_OK csend."},
  {"id": "openclaw-181", "sourceNo": 181, "name": "Heartbeat active hours", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "Aktív időszak ablak."},
  {"id": "openclaw-182", "sourceNo": 182, "name": "Heartbeat per-channel target", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "Csatorna célzás."},
  {"id": "openclaw-183", "sourceNo": 183, "name": "Wake / set-heartbeats / last-heartbeat RPC", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "Heartbeat vezérlés API-ból."},
  {"id": "openclaw-184", "sourceNo": 184, "name": "Internal hooks", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "Command:new/reset/stop, agent:bootstrap, gateway:startup/shutdown, session:compact, message:* események."},
  {"id": "openclaw-185", "sourceNo": 185, "name": "Bundled hooks: boot-md, bootstrap-extra-files, session-memory, command-logger", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "Beépített hookok."},
  {"id": "openclaw-186", "sourceNo": 186, "name": "Plugin hooks 40+ típus", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "Tool/prompt/message/lifecycle intercept."},
  {"id": "openclaw-187", "sourceNo": 187, "name": "Webhooks /hooks/wake", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "prepared-gated", "description": "Külső HTTP ébresztés token authhal."},
  {"id": "openclaw-188", "sourceNo": 188, "name": "Webhooks /hooks/agent", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "prepared-gated", "description": "Külső HTTP izolált agent turn."},
  {"id": "openclaw-189", "sourceNo": 189, "name": "Custom webhook mappings", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "prepared-gated", "description": "Egyedi endpoint leképezés, rate limit, session key policy."},
  {"id": "openclaw-190", "sourceNo": 190, "name": "Polling", "group": "Automatizálás: cron, heartbeat, hooks, webhooks", "kind": "skill", "status": "implemented-core", "description": "Periodikus külső forrás lekérdezés."},
  {"id": "openclaw-191", "sourceNo": 191, "name": "Control UI (web)", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "implemented", "description": "Chat, settings, config tab, approvals, http://127.0.0.1:18789/."},
  {"id": "openclaw-192", "sourceNo": 192, "name": "WebChat UI", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "implemented", "description": "Böngészős chat a gatewayen."},
  {"id": "openclaw-193", "sourceNo": 193, "name": "TUI", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "implemented-core", "description": "Terminál UI, tool cards, session picker, Ctrl+O."},
  {"id": "openclaw-194", "sourceNo": 194, "name": "macOS menu bar app", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "needs-hardware", "description": "Gateway lifecycle, canvas ablakok, TCC engedélyek."},
  {"id": "openclaw-195", "sourceNo": 195, "name": "macOS Voice Wake + push-to-talk", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "needs-hardware", "description": "Ébresztőszó, PTT overlay."},
  {"id": "openclaw-196", "sourceNo": 196, "name": "macOS node mode system.run/system.notify", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "needs-hardware", "description": "Rendszerparancs/értesítés Macen."},
  {"id": "openclaw-197", "sourceNo": 197, "name": "iOS node app", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "needs-hardware", "description": "Canvas, Voice Wake, Talk Mode, camera, screen recording."},
  {"id": "openclaw-198", "sourceNo": 198, "name": "Android node app", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "needs-hardware", "description": "Connect/Chat/Voice tab, Canvas, camera/screen."},
  {"id": "openclaw-199", "sourceNo": 199, "name": "OpenClawKit shared library", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "needs-hardware", "description": "Swift közös node logika, TLS pinning, Bonjour."},
  {"id": "openclaw-200", "sourceNo": 200, "name": "Device pairing QR/setup code", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "implemented-core", "description": "Eszköz jóváhagyás CLI/UI."},
  {"id": "openclaw-201", "sourceNo": 201, "name": "Bonjour/mDNS discovery", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "prepared-gated", "description": "LAN gateway felfedezés."},
  {"id": "openclaw-202", "sourceNo": 202, "name": "Tailscale elérés", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "implemented", "description": "Gateway --tailscale serve, allowTailscale auth."},
  {"id": "openclaw-203", "sourceNo": 203, "name": "Canvas + A2UI", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "implemented-core", "description": "Agent által vezérelt vizuális felület, push/reset/eval/snapshot."},
  {"id": "openclaw-204", "sourceNo": 204, "name": "Camera snap/clip node", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "needs-hardware", "description": "Fotó/videó eszközről."},
  {"id": "openclaw-205", "sourceNo": 205, "name": "Screen record/snapshot node", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "needs-hardware", "description": "Képernyőkép/rögzítés."},
  {"id": "openclaw-206", "sourceNo": 206, "name": "location.get", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "needs-hardware", "description": "GPS hely eszközről."},
  {"id": "openclaw-207", "sourceNo": 207, "name": "Notifications node", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "implemented-core", "description": "Értesítések küldése/olvasása."},
  {"id": "openclaw-208", "sourceNo": 208, "name": "Contacts/calendar/reminders node", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "needs-hardware", "description": "Névjegy/naptár/emlékeztető (iOS/Android)."},
  {"id": "openclaw-209", "sourceNo": 209, "name": "SMS/photos/motion node (Android)", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "needs-hardware", "description": "SMS, fotók, mozgásérzékelők."},
  {"id": "openclaw-210", "sourceNo": 210, "name": "Talk Mode", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "implemented-core", "description": "Folyamatos hangbeszélgetés, ElevenLabs + system TTS fallback."},
  {"id": "openclaw-211", "sourceNo": 211, "name": "TTS /tts parancs", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "implemented", "description": "Provider/limit/summary/audio vezérlés."},
  {"id": "openclaw-212", "sourceNo": 212, "name": "STT / voice transcription", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "implemented", "description": "Hangüzenet átírás, message:transcribed hook."},
  {"id": "openclaw-213", "sourceNo": 213, "name": "Deep link openclaw://", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "needs-hardware", "description": "Külső appból agent kérés macOS-en."},
  {"id": "openclaw-214", "sourceNo": 214, "name": "Share extension (iOS)", "group": "UI, appok, node/device, hang", "kind": "skill", "status": "needs-hardware", "description": "Szöveg/link/média megosztás OpenClawba."},
  {"id": "openclaw-215", "sourceNo": 215, "name": "Skill rendszer SKILL.md", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented", "description": "Prompt utasítás mappában, workspace>~/.openclaw/skills>bundled prioritás."},
  {"id": "openclaw-216", "sourceNo": 216, "name": "ClawHub registry + clawhub install", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "prepared-gated", "description": "Közösségi skill piactér, VirusTotal scan jelölés."},
  {"id": "openclaw-217", "sourceNo": 217, "name": "Plugin API register(api)", "group": "Skills, pluginok, MCP", "kind": "mcp", "status": "implemented-core", "description": "Csatorna/tool/provider/hook/HTTP route regisztráció."},
  {"id": "openclaw-218", "sourceNo": 218, "name": "Plugin inventory: 80 core + 104 official external", "group": "Skills, pluginok, MCP", "kind": "mcp", "status": "implemented-core", "description": "Generált leltár csomag/install route szerint."},
  {"id": "openclaw-219", "sourceNo": 219, "name": "Extensions mappa bundled pluginok", "group": "Skills, pluginok, MCP", "kind": "mcp", "status": "implemented-core", "description": "Source checkoutban extensions/<id> betöltés."},
  {"id": "openclaw-220", "sourceNo": 220, "name": "MCP client stdio", "group": "Skills, pluginok, MCP", "kind": "mcp", "status": "prepared-gated", "description": "Mcp.servers, külső tool serverek agent toolként."},
  {"id": "openclaw-221", "sourceNo": 221, "name": "MCP events plugin", "group": "Skills, pluginok, MCP", "kind": "mcp", "status": "prepared-gated", "description": "MCP eseményekre automatizálás."},
  {"id": "openclaw-222", "sourceNo": 222, "name": "Codex/Claude/Cursor plugin manifest olvasás", "group": "Skills, pluginok, MCP", "kind": "mcp", "status": "implemented-core", "description": ".codex-plugin/.claude-plugin/.cursor-plugin MCP config kinyerés."},
  {"id": "openclaw-223", "sourceNo": 223, "name": "Admin HTTP RPC plugin", "group": "Skills, pluginok, MCP", "kind": "mcp", "status": "prepared-gated", "description": "Admin HTTP RPC endpoint."},
  {"id": "openclaw-224", "sourceNo": 224, "name": "Advisor plugin", "group": "Skills, pluginok, MCP", "kind": "mcp", "status": "prepared-gated", "description": "Folyamatban lévő munka felülvizsgálata, rövid korrekció."},
  {"id": "openclaw-225", "sourceNo": 225, "name": "Azure Speech plugin", "group": "Skills, pluginok, MCP", "kind": "mcp", "status": "prepared-gated", "description": "Azure beszéd provider."},
  {"id": "openclaw-226", "sourceNo": 226, "name": "Cloudflare R2 storage plugin", "group": "Skills, pluginok, MCP", "kind": "mcp", "status": "prepared-gated", "description": "Nevezett storage helyek R2-ben."},
  {"id": "openclaw-227", "sourceNo": 227, "name": "1password beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "prepared-gated", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-228", "sourceNo": 228, "name": "apple-notes beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "needs-hardware", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-229", "sourceNo": 229, "name": "apple-reminders beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "needs-hardware", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-230", "sourceNo": 230, "name": "bear-notes beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "needs-hardware", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-231", "sourceNo": 231, "name": "canvas beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-232", "sourceNo": 232, "name": "clawhub beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "prepared-gated", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-233", "sourceNo": 233, "name": "coding-agent beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-234", "sourceNo": 234, "name": "discord beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "prepared-gated", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-235", "sourceNo": 235, "name": "gemini beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-236", "sourceNo": 236, "name": "gh-issues beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-237", "sourceNo": 237, "name": "github beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-238", "sourceNo": 238, "name": "gog (Google Gmail/Calendar/Drive/Contacts/Sheets/Docs) beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "prepared-gated", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-239", "sourceNo": 239, "name": "goplaces beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "needs-data", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-240", "sourceNo": 240, "name": "healthcheck beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-241", "sourceNo": 241, "name": "himalaya (email) beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "prepared-gated", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-242", "sourceNo": 242, "name": "imsg beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "needs-hardware", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-243", "sourceNo": 243, "name": "mcporter (MCP) beépített skill", "group": "Skills, pluginok, MCP", "kind": "mcp", "status": "prepared-gated", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-244", "sourceNo": 244, "name": "model-usage beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-245", "sourceNo": 245, "name": "notion beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-246", "sourceNo": 246, "name": "obsidian beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-247", "sourceNo": 247, "name": "openai-image-gen beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "prepared-gated", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-248", "sourceNo": 248, "name": "openai-whisper beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-249", "sourceNo": 249, "name": "oracle beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-250", "sourceNo": 250, "name": "peekaboo (macOS UI) beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "needs-hardware", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-251", "sourceNo": 251, "name": "sag (TTS) beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-252", "sourceNo": 252, "name": "session-logs beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-253", "sourceNo": 253, "name": "skill-creator beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-254", "sourceNo": 254, "name": "slack beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "prepared-gated", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-255", "sourceNo": 255, "name": "spotify-player beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "prepared-gated", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-256", "sourceNo": 256, "name": "summarize beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-257", "sourceNo": 257, "name": "things-mac beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "needs-hardware", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-258", "sourceNo": 258, "name": "tmux beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented-core", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-259", "sourceNo": 259, "name": "trello beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "prepared-gated", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-260", "sourceNo": 260, "name": "voice-call beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "prepared-gated", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-261", "sourceNo": 261, "name": "wacli (WhatsApp CLI) beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "prepared-gated", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-262", "sourceNo": 262, "name": "weather beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "implemented", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-263", "sourceNo": 263, "name": "xurl beépített skill", "group": "Skills, pluginok, MCP", "kind": "skill", "status": "prepared-gated", "description": "Beépített skill (~40 közül)."},
  {"id": "openclaw-264", "sourceNo": 264, "name": "RPC chat.send/chat.abort/chat.history", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Chat küldés/megszakítás/történet, idempotencyKey kötelező."},
  {"id": "openclaw-265", "sourceNo": 265, "name": "RPC sessions.* list/create/send/steer/patch/compact/reset/usage", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Session műveletek."},
  {"id": "openclaw-266", "sourceNo": 266, "name": "RPC agent / agent.wait", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Agent turn és várakozás."},
  {"id": "openclaw-267", "sourceNo": 267, "name": "RPC agents.list/create/update/delete/files.get/set", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Agent CRUD és fájlok."},
  {"id": "openclaw-268", "sourceNo": 268, "name": "RPC config.get/set/patch/apply/schema/schema.lookup", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Config API, admin scope íráshoz."},
  {"id": "openclaw-269", "sourceNo": 269, "name": "RPC tools.catalog/effective/invoke", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Eszközkatalógus és hívás policy alatt."},
  {"id": "openclaw-270", "sourceNo": 270, "name": "RPC exec.approval.request/resolve", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Exec jóváhagyás folyamata."},
  {"id": "openclaw-271", "sourceNo": 271, "name": "RPC channels.status", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Csatorna állapot."},
  {"id": "openclaw-272", "sourceNo": 272, "name": "RPC commands.list", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Parancslista."},
  {"id": "openclaw-273", "sourceNo": 273, "name": "RPC agent.identity.get", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Agent identitás."},
  {"id": "openclaw-274", "sourceNo": 274, "name": "RPC doctor.memory.status", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Memória diagnosztika."},
  {"id": "openclaw-275", "sourceNo": 275, "name": "Events: chat, agent, presence, health, tick, sessions.changed", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Szerver->kliens események streaminggel."},
  {"id": "openclaw-276", "sourceNo": 276, "name": "HTTP GET /healthz /health", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Liveness, auth nélkül."},
  {"id": "openclaw-277", "sourceNo": 277, "name": "HTTP GET /startupz /readyz", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Readiness probe-ok."},
  {"id": "openclaw-278", "sourceNo": 278, "name": "HTTP / és /chat", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Control UI/WebChat."},
  {"id": "openclaw-279", "sourceNo": 279, "name": "OpenAI-compatible POST /v1/chat/completions, GET /v1/models", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "prepared-gated", "description": "Alapból kikapcsolva, Bearer auth."},
  {"id": "openclaw-280", "sourceNo": 280, "name": "TypeScript csomagok @openclaw/gateway-client, gateway-protocol", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Hivatalos kliens/protokoll csomagok."},
  {"id": "openclaw-281", "sourceNo": 281, "name": "Scope-gated API, unclassified deny", "group": "Gateway API és HTTP végpontok", "kind": "mcp", "status": "implemented-core", "description": "Ismeretlen metódus alapból tiltva."},
  {"id": "openclaw-282", "sourceNo": 282, "name": "~/.openclaw/openclaw.json JSON5", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Komment, trailing comma, unquoted key."},
  {"id": "openclaw-283", "sourceNo": 283, "name": "Szigorú Zod schema", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Ismeretlen kulcsnál gateway nem indul."},
  {"id": "openclaw-284", "sourceNo": 284, "name": "$include config részletek", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Külső fájl beillesztés, ${VAR} helyettesítés."},
  {"id": "openclaw-285", "sourceNo": 285, "name": "Env var substitution ${VAR}", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Titkok envből configba."},
  {"id": "openclaw-286", "sourceNo": 286, "name": "~/.openclaw/.env auto-load", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Env fájl betöltés induláskor."},
  {"id": "openclaw-287", "sourceNo": 287, "name": "OPENCLAW_CONFIG_PATH", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Config útvonal felülírás."},
  {"id": "openclaw-288", "sourceNo": 288, "name": "OPENCLAW_STATE_DIR / OPENCLAW_PROFILE", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Állapotkönyvtár/profil."},
  {"id": "openclaw-289", "sourceNo": 289, "name": "OPENCLAW_GATEWAY_TOKEN / OPENCLAW_GATEWAY_PASSWORD", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Gateway auth env."},
  {"id": "openclaw-290", "sourceNo": 290, "name": "OPENCLAW_GATEWAY_PORT", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Gateway port env."},
  {"id": "openclaw-291", "sourceNo": 291, "name": "OPENCLAW_LOG_LEVEL", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Log szint env."},
  {"id": "openclaw-292", "sourceNo": 292, "name": "Provider env kulcsok", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY/GOOGLE_API_KEY stb."},
  {"id": "openclaw-293", "sourceNo": 293, "name": "env.shellEnv / env.vars config", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Shell env import, config env változók."},
  {"id": "openclaw-294", "sourceNo": 294, "name": "SecretRef config", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Env/file/exec titokhivatkozás, set-ref."},
  {"id": "openclaw-295", "sourceNo": 295, "name": "gateway.port/bind/mode/auth/reload/tls", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Hálózati és auth beállítások."},
  {"id": "openclaw-296", "sourceNo": 296, "name": "gateway.auth.mode token|password|trusted-proxy", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Auth módok, Tailscale bypass opció."},
  {"id": "openclaw-297", "sourceNo": 297, "name": "channels.* config", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Csatorna token/allowFrom/account beállítások."},
  {"id": "openclaw-298", "sourceNo": 298, "name": "agents.defaults model/workspace/heartbeat/sandbox", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Agent alapbeállítások."},
  {"id": "openclaw-299", "sourceNo": 299, "name": "tools.* exec/web/browser policy", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Eszköz policy, exec mode ask/full."},
  {"id": "openclaw-300", "sourceNo": 300, "name": "cron.enabled/maxConcurrentRuns", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Cron motor beállítás."},
  {"id": "openclaw-301", "sourceNo": 301, "name": "hooks config", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Webhook token és mapping."},
  {"id": "openclaw-302", "sourceNo": 302, "name": "plugins.load.paths / plugins entries", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Plugin betöltési útvonalak és config."},
  {"id": "openclaw-303", "sourceNo": 303, "name": "skills config", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Skill engedélyezés/telepítés."},
  {"id": "openclaw-304", "sourceNo": 304, "name": "session/messages config", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Session izoláció, group mention, reply visibility."},
  {"id": "openclaw-305", "sourceNo": 305, "name": "DM pairing + allowlist", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Ismeretlen feladó párosításra vár."},
  {"id": "openclaw-306", "sourceNo": 306, "name": "Exec approvals", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Parancs jóváhagyás kérése, elevated full megkerüli."},
  {"id": "openclaw-307", "sourceNo": 307, "name": "Sandbox mode off|non-main|all, Docker", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Docker sandbox, env szűrés KEY/SECRET/TOKEN/PASSWORD."},
  {"id": "openclaw-308", "sourceNo": 308, "name": "security audit --deep", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Konfig és kitettség ellenőrzés."},
  {"id": "openclaw-309", "sourceNo": 309, "name": "Log redaction redactSensitive", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Titkok maszkolása logban, pairing/login kódok redaktálva."},
  {"id": "openclaw-310", "sourceNo": 310, "name": "Inbound DM untrusted kezelés", "group": "Konfiguráció, env, biztonság", "kind": "skill", "status": "implemented-core", "description": "Prompt injection elleni figyelmeztetés/modell."},
  {"id": "openclaw-311", "sourceNo": 311, "name": "/help, /commands", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Súgó és parancslista."},
  {"id": "openclaw-312", "sourceNo": 312, "name": "/status, /whoami (/id)", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Állapot provider quotával, feladó azonosító."},
  {"id": "openclaw-313", "sourceNo": 313, "name": "/new [model], /reset", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Új session modellhinttel."},
  {"id": "openclaw-314", "sourceNo": 314, "name": "/compact [instructions]", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Kontextus tömörítés."},
  {"id": "openclaw-315", "sourceNo": 315, "name": "/stop, /restart (commands.restart kell)", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Futás leállítás, gateway restart."},
  {"id": "openclaw-316", "sourceNo": 316, "name": "/think off|minimal|low|medium|high|xhigh", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Gondolkodási szint direktíva."},
  {"id": "openclaw-317", "sourceNo": 317, "name": "/verbose on|full|off, /trace on|off", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Részletes/tool és plugin trace kimenet."},
  {"id": "openclaw-318", "sourceNo": 318, "name": "/reasoning on|off|stream", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Reasoning külön üzenetben/stream."},
  {"id": "openclaw-319", "sourceNo": 319, "name": "/elevated on|off|ask|full", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Exec approval szint."},
  {"id": "openclaw-320", "sourceNo": 320, "name": "/exec direktíva", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Exec beállítás üzenetenként."},
  {"id": "openclaw-321", "sourceNo": 321, "name": "/model, /model list/status/<#>", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Modellválasztó és státusz."},
  {"id": "openclaw-322", "sourceNo": 322, "name": "/queue mode debounce/cap/drop", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Üzenetsor mód."},
  {"id": "openclaw-323", "sourceNo": 323, "name": "/fast on|off", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Gyors mód direktíva."},
  {"id": "openclaw-324", "sourceNo": 324, "name": "/usage off|tokens|full|cost, /cost on|off", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Token/költség footer és összegzés."},
  {"id": "openclaw-325", "sourceNo": 325, "name": "/tts on|off|status|provider|limit|summary|audio", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "TTS vezérlés chatből."},
  {"id": "openclaw-326", "sourceNo": 326, "name": "/activation mention|always", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Csoport aktiválás."},
  {"id": "openclaw-327", "sourceNo": 327, "name": "/dock-telegram / dock-discord stb.", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Válasz csatorna váltása (dock)."},
  {"id": "openclaw-328", "sourceNo": 328, "name": "/steer <id> <message>", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Futó subagent irányítása."},
  {"id": "openclaw-329", "sourceNo": 329, "name": "/btw side chat", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Oldalsó beszélgetés Control UI-ban."},
  {"id": "openclaw-330", "sourceNo": 330, "name": "/fork [title], Fork from here", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Session másolása/elágaztatás."},
  {"id": "openclaw-331", "sourceNo": 331, "name": "! <command>, !poll, !stop", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Host shell chatből, hosszú job kezelés."},
  {"id": "openclaw-332", "sourceNo": 332, "name": "Skill parancsok", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Skill által regisztrált slash parancsok."},
  {"id": "openclaw-333", "sourceNo": 333, "name": "Native commands", "group": "Chat slash parancsok és direktívák", "kind": "skill", "status": "implemented-core", "description": "Discord/Telegram natív parancsregisztráció."},
  {"id": "openclaw-334", "sourceNo": 334, "name": "/debug show|set|unset|reset", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "prepared-gated", "description": "Owner-only runtime config override, commands.debug:true kell, nem ír lemezre."},
  {"id": "openclaw-335", "sourceNo": 335, "name": "OPENCLAW_RAW_STREAM=1 + RAW_STREAM_PATH", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Nyers modell stream JSONL naplózás."},
  {"id": "openclaw-336", "sourceNo": 336, "name": "OPENCLAW_PLUGIN_LIFECYCLE_TRACE=1", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Plugin életciklus fázis bontás stderrre."},
  {"id": "openclaw-337", "sourceNo": 337, "name": "OPENCLAW_TRACE_SYNC_IO=1", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Node sync I/O trace watch módban."},
  {"id": "openclaw-338", "sourceNo": 338, "name": "OPENCLAW_SKIP_CHANNELS", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Csatornák kihagyása indításkor."},
  {"id": "openclaw-339", "sourceNo": 339, "name": "OPENCLAW_THEME=light", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "TUI téma kényszerítés."},
  {"id": "openclaw-340", "sourceNo": 340, "name": "OPENCLAW_SHELL=tui-local", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "TUI local shell env jelölés."},
  {"id": "openclaw-341", "sourceNo": 341, "name": "--dev profil ~/.openclaw-dev port 19001, C3-PO identitás", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Eldobható dev környezet."},
  {"id": "openclaw-342", "sourceNo": 342, "name": "gateway --dev --reset", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Dev config/workspace auto-létrehozás, BOOTSTRAP kihagyás."},
  {"id": "openclaw-343", "sourceNo": 343, "name": "pnpm gateway:watch / gateway:dev (source)", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Fájlfigyelős dev futtatás tmux wrapperrel, OPENCLAW_GATEWAY_WATCH_TMUX."},
  {"id": "openclaw-344", "sourceNo": 344, "name": "/export-trajectory [path] (/trajectory)", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Session JSONL trajectory export."},
  {"id": "openclaw-345", "sourceNo": 345, "name": "doctor --deep --yes auto-fix", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Mély diagnosztika automatikus javítással."},
  {"id": "openclaw-346", "sourceNo": 346, "name": "Admin HTTP RPC plugin endpoint", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "prepared-gated", "description": "Admin felület HTTP-n."},
  {"id": "openclaw-347", "sourceNo": 347, "name": "config schema élő kiírás", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Teljes JSON Schema lekérdezhető."},
  {"id": "openclaw-348", "sourceNo": 348, "name": "hello-ok.features.methods", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Gateway által hirdetett teljes RPC lista lekérdezhető."},
  {"id": "openclaw-349", "sourceNo": 349, "name": "macOS app debug tools", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Companion app debug felület."},
  {"id": "openclaw-350", "sourceNo": 350, "name": "Verbose full / trace plugin diagnosztika", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Active Memory debug összefoglalók."},
  {"id": "openclaw-351", "sourceNo": 351, "name": "Log fájl /tmp/openclaw/openclaw-YYYY-MM-DD.log", "group": "Rejtett / debug / admin funkciók", "kind": "skill", "status": "implemented-core", "description": "Profilonkénti napi log, nincs PID fájl."},
];

/* ------------------------------------------------------------------ */
/* Segédek                                                             */
/* ------------------------------------------------------------------ */

export function normalizeHu1693c(text: string): string {
  return String(text ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim();
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v)
    ? v as Record<string, unknown> : {};
}
function str(v: unknown): string {
  return v === undefined || v === null ? "" : String(v);
}
function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/* ------------------------------------------------------------------ */
/* 1. Csatorna-üzenet normalizálás egységes formára                    */
/* ------------------------------------------------------------------ */

export type ChannelId =
  | "telegram" | "whatsapp" | "slack" | "discord" | "signal" | "imessage"
  | "matrix" | "teams" | "webchat" | "irc" | "google-chat" | "unknown";

export interface NormalizedMedia {
  kind: MediaKind;
  mimeType: string;
  fileName: string;
  sizeBytes: number | null;
  url: string;
}

export interface NormalizedMessage {
  channel: ChannelId;
  messageId: string;
  chatId: string;
  chatType: "dm" | "group" | "channel" | "thread" | "unknown";
  senderId: string;
  senderName: string;
  isBot: boolean;
  text: string;
  media: NormalizedMedia[];
  mentions: string[];
  replyToId: string;
  threadId: string;
  timestampMs: number | null;
  /** A csatorna él-e NovaSwarmban, vagy Gábor bekötésére vár. */
  channelStatus: OpenClawFeatureStatus;
}

const CHANNEL_STATUS: Record<ChannelId, OpenClawFeatureStatus> = {
  telegram: "implemented", webchat: "implemented",
  whatsapp: "prepared-gated", slack: "prepared-gated",
  discord: "prepared-gated", signal: "prepared-gated",
  imessage: "prepared-gated", matrix: "prepared-gated",
  teams: "prepared-gated", irc: "prepared-gated",
  "google-chat": "prepared-gated", unknown: "needs-data",
};

export function channelStatus(channel: string): OpenClawFeatureStatus {
  const key = normalizeHu1693c(channel).replace(/\s+/g, "-") as ChannelId;
  return CHANNEL_STATUS[key] ?? "prepared-gated";
}

function detectChannel(raw: Record<string, unknown>): ChannelId {
  const declared = normalizeHu1693c(str(raw.channel ?? raw.platform ?? raw.source))
    .replace(/\s+/g, "-");
  const known: ChannelId[] = ["telegram", "whatsapp", "slack", "discord",
    "signal", "imessage", "matrix", "teams", "webchat", "irc", "google-chat"];
  if ((known as string[]).includes(declared)) return declared as ChannelId;
  if (raw.update_id !== undefined || raw.message && asRecord(raw.message).chat)
    return "telegram";
  if (raw.team_id !== undefined || raw.event && asRecord(raw.event).channel)
    return "slack";
  if (raw.guild_id !== undefined || raw.author && asRecord(raw.author).username
      && raw.channel_id !== undefined) return "discord";
  if (str(raw.remoteJid).includes("@")
      || str(asRecord(raw.key).remoteJid).includes("@")) return "whatsapp";
  if (str(raw.room_id).startsWith("!")) return "matrix";
  return "unknown";
}

/**
 * Bármely csatorna nyers üzenetét egységes formára hozza. Sosem dob:
 * hiányzó mező üres/null, ismeretlen alak "unknown" csatorna.
 * A prepared-gated csatornák üzenete is normalizálható (tervezés/teszt),
 * de a channelStatus jelzi, hogy élő bekötés Gábor lépése.
 */
export function normalizeChannelMessage(input: unknown): NormalizedMessage {
  const raw = asRecord(input);
  const channel = detectChannel(raw);
  // Telegram: {message:{...}}; Slack: {event:{...}}; egyébként maga a gyökér.
  const msg = channel === "telegram" && raw.message ? asRecord(raw.message)
    : channel === "slack" && raw.event ? asRecord(raw.event) : raw;
  const from = asRecord(msg.from ?? msg.author ?? msg.sender ?? msg.user);
  const chat = asRecord(msg.chat);
  const key = asRecord(msg.key);

  const text = str(msg.text ?? msg.content ?? msg.body ?? msg.caption ?? "");
  const chatId = str(chat.id ?? msg.channel_id ?? msg.channel ?? msg.chatId
    ?? key.remoteJid ?? msg.room_id ?? msg.conversationId ?? "");
  const rawChatType = normalizeHu1693c(str(chat.type ?? msg.chatType
    ?? msg.channel_type ?? ""));
  const chatType: NormalizedMessage["chatType"] =
    rawChatType === "private" || rawChatType === "dm" ? "dm"
    : rawChatType.includes("group") || rawChatType === "supergroup" ? "group"
    : rawChatType === "channel" || msg.guild_id !== undefined ? "channel"
    : msg.thread_ts !== undefined || msg.message_thread_id !== undefined
      ? "thread"
    : chatId.startsWith("-") ? "group" : chatId ? "dm" : "unknown";

  const tsRaw = num(msg.date ?? msg.timestamp ?? msg.ts ?? msg.timestampMs);
  const timestampMs = tsRaw === null ? null
    : tsRaw < 1e12 ? Math.round(tsRaw * 1000) : Math.round(tsRaw);

  const media: NormalizedMedia[] = [];
  const pushMedia = (m: Record<string, unknown>, kindHint: string) => {
    const mime = str(m.mime_type ?? m.mimeType ?? m.content_type ?? "");
    const fileName = str(m.file_name ?? m.filename ?? m.name ?? "");
    media.push({
      kind: classifyMediaMessage({ mimeType: mime, fileName, kindHint }).kind,
      mimeType: mime, fileName,
      sizeBytes: num(m.file_size ?? m.size ?? m.sizeBytes),
      url: str(m.url ?? m.file_url ?? ""),
    });
  };
  for (const [field, hint] of [["photo", "image"], ["voice", "voice"],
      ["audio", "audio"], ["video", "video"], ["document", "document"],
      ["sticker", "sticker"], ["animation", "video"]] as const) {
    const v = msg[field];
    if (Array.isArray(v) && v.length) pushMedia(asRecord(v[v.length - 1]), hint);
    else if (v && typeof v === "object") pushMedia(asRecord(v), hint);
  }
  for (const att of Array.isArray(msg.attachments) ? msg.attachments : [])
    pushMedia(asRecord(att), "");
  for (const f of Array.isArray(msg.files) ? msg.files : [])
    pushMedia(asRecord(f), "");

  const mentions = new Set<string>();
  for (const m of text.matchAll(/@([\p{L}\p{N}_.-]{2,64})/gu))
    mentions.add(m[1] as string);
  for (const u of Array.isArray(msg.mentions) ? msg.mentions : []) {
    const id = str(asRecord(u).id ?? u);
    if (id) mentions.add(id);
  }

  return {
    channel,
    messageId: str(msg.message_id ?? msg.id ?? msg.ts ?? key.id ?? ""),
    chatId, chatType,
    senderId: str(from.id ?? msg.user ?? msg.senderId ?? key.participant ?? ""),
    senderName: str(from.first_name ?? from.username ?? from.name
      ?? from.displayName ?? msg.senderName ?? ""),
    isBot: from.is_bot === true || from.bot === true || msg.bot_id !== undefined,
    text, media, mentions: [...mentions],
    replyToId: str(asRecord(msg.reply_to_message).message_id
      ?? msg.replyToId ?? msg.thread_ts ?? ""),
    threadId: str(msg.message_thread_id ?? msg.thread_ts ?? msg.threadId ?? ""),
    timestampMs,
    channelStatus: CHANNEL_STATUS[channel],
  };
}

/* ------------------------------------------------------------------ */
/* 2. Slash-parancs parser + dispatch terv                             */
/* ------------------------------------------------------------------ */

export interface SlashCommandSpec {
  command: string;
  aliases: string[];
  descriptionHu: string;
  ownerOnly: boolean;
  /** Állapotot módosít / veszélyes: jóváhagyás vagy owner kapu kell. */
  mutating: boolean;
  argHint: string;
}

export const SLASH_COMMANDS: SlashCommandSpec[] = [
  { command: "help", aliases: ["commands"], descriptionHu: "Súgó és parancslista", ownerOnly: false, mutating: false, argHint: "" },
  { command: "status", aliases: ["whoami", "id"], descriptionHu: "Állapot és feladó-azonosító", ownerOnly: false, mutating: false, argHint: "" },
  { command: "new", aliases: ["reset"], descriptionHu: "Új session (opcionális modellhint)", ownerOnly: false, mutating: true, argHint: "[modell]" },
  { command: "compact", aliases: [], descriptionHu: "Kontextus tömörítése", ownerOnly: false, mutating: true, argHint: "[utasítás]" },
  { command: "stop", aliases: [], descriptionHu: "Futó válasz leállítása", ownerOnly: false, mutating: true, argHint: "" },
  { command: "restart", aliases: [], descriptionHu: "Gateway újraindítása", ownerOnly: true, mutating: true, argHint: "" },
  { command: "think", aliases: [], descriptionHu: "Gondolkodási szint", ownerOnly: false, mutating: false, argHint: "off|minimal|low|medium|high|xhigh" },
  { command: "verbose", aliases: ["trace"], descriptionHu: "Részletes kimenet / trace", ownerOnly: true, mutating: false, argHint: "on|full|off" },
  { command: "reasoning", aliases: [], descriptionHu: "Reasoning megjelenítése", ownerOnly: false, mutating: false, argHint: "on|off|stream" },
  { command: "elevated", aliases: [], descriptionHu: "Exec jóváhagyási szint", ownerOnly: true, mutating: true, argHint: "on|off|ask|full" },
  { command: "exec", aliases: [], descriptionHu: "Exec direktíva üzenetenként", ownerOnly: true, mutating: true, argHint: "<beállítás>" },
  { command: "model", aliases: [], descriptionHu: "Modellválasztó és státusz", ownerOnly: false, mutating: true, argHint: "list|status|<szám|név>" },
  { command: "queue", aliases: [], descriptionHu: "Üzenetsor mód", ownerOnly: false, mutating: true, argHint: "<mód>" },
  { command: "fast", aliases: [], descriptionHu: "Gyors mód", ownerOnly: false, mutating: false, argHint: "on|off" },
  { command: "usage", aliases: ["cost"], descriptionHu: "Token/költség megjelenítése", ownerOnly: false, mutating: false, argHint: "off|tokens|full|cost" },
  { command: "tts", aliases: [], descriptionHu: "TTS vezérlés", ownerOnly: false, mutating: true, argHint: "on|off|status|provider|limit|summary|audio" },
  { command: "activation", aliases: [], descriptionHu: "Csoport aktiválás", ownerOnly: true, mutating: true, argHint: "mention|always" },
  { command: "steer", aliases: [], descriptionHu: "Futó subagent irányítása", ownerOnly: true, mutating: true, argHint: "<id> <üzenet>" },
  { command: "btw", aliases: [], descriptionHu: "Oldalsó beszélgetés", ownerOnly: false, mutating: false, argHint: "[kérdés]" },
  { command: "fork", aliases: [], descriptionHu: "Session elágaztatása", ownerOnly: false, mutating: true, argHint: "[cím]" },
  { command: "debug", aliases: [], descriptionHu: "Owner-only runtime override", ownerOnly: true, mutating: true, argHint: "show|set|unset|reset" },
  { command: "export-trajectory", aliases: ["trajectory"], descriptionHu: "Session trajectory export (redaktálva)", ownerOnly: true, mutating: false, argHint: "[útvonal]" },
];

const SLASH_ARG_VALUES: Record<string, string[]> = {
  think: ["off", "minimal", "low", "medium", "high", "xhigh"],
  verbose: ["on", "full", "off"], trace: ["on", "off"],
  reasoning: ["on", "off", "stream"],
  elevated: ["on", "off", "ask", "full"],
  fast: ["on", "off"],
  usage: ["off", "tokens", "full", "cost"], cost: ["on", "off"],
  activation: ["mention", "always"],
  debug: ["show", "set", "unset", "reset"],
  tts: ["on", "off", "status", "provider", "limit", "summary", "audio"],
};

export interface ParsedSlash {
  isCommand: boolean;
  command: string;
  canonical: string;
  args: string[];
  argText: string;
  botSuffix: string;
  known: boolean;
  valid: boolean;
  errorHu: string;
}

export function parseSlashCommand(text: string): ParsedSlash {
  const raw = String(text ?? "").trim();
  const empty: ParsedSlash = { isCommand: false, command: "", canonical: "",
    args: [], argText: "", botSuffix: "", known: false, valid: false,
    errorHu: "" };
  const m = /^\/([a-z][a-z0-9-]*)(?:@([\p{L}\p{N}_]+))?(?:\s+([\s\S]*))?$/u
    .exec(raw);
  if (!m) return empty;
  const command = (m[1] as string).toLowerCase();
  const argText = (m[3] ?? "").trim();
  const args = argText ? argText.split(/\s+/) : [];
  // dock-<csatorna>: válaszcsatorna váltása (327).
  const dock = /^dock-(telegram|discord|slack|whatsapp|signal|matrix|teams)$/
    .exec(command);
  const spec = SLASH_COMMANDS.find((s) => s.command === command
    || s.aliases.includes(command));
  const canonical = dock ? "dock" : spec ? spec.command : command;
  const allowed = SLASH_ARG_VALUES[command];
  let valid = true, errorHu = "";
  if (allowed && args.length && !allowed.includes((args[0] as string).toLowerCase())) {
    valid = false;
    errorHu = `Érvénytelen érték: ${args[0]}. Megengedett: ${allowed.join("|")}.`;
  }
  if (command === "steer" && args.length < 2) {
    valid = false; errorHu = "Használat: /steer <id> <üzenet>.";
  }
  return { isCommand: true, command, canonical, args, argText,
    botSuffix: m[2] ?? "", known: Boolean(spec || dock), valid, errorHu };
}

export interface SlashDispatchPlan {
  action: "execute" | "ask-approval" | "deny" | "unknown" | "invalid";
  command: string;
  target: string;
  reasonHu: string;
  ownerOnly: boolean;
  mutating: boolean;
}

export function planSlashDispatch(parsed: ParsedSlash, ctx: {
  isOwner?: boolean; chatType?: string; botUsername?: string;
} = {}): SlashDispatchPlan {
  if (!parsed.isCommand)
    return { action: "unknown", command: "", target: "", ownerOnly: false,
      mutating: false, reasonHu: "Nem slash-parancs." };
  if (parsed.botSuffix && ctx.botUsername
      && normalizeHu1693c(parsed.botSuffix) !== normalizeHu1693c(ctx.botUsername))
    return { action: "deny", command: parsed.canonical, target: parsed.botSuffix,
      ownerOnly: false, mutating: false,
      reasonHu: "A parancs másik botnak szól, figyelmen kívül hagyva." };
  if (!parsed.known)
    return { action: "unknown", command: parsed.command, target: "",
      ownerOnly: false, mutating: false,
      reasonHu: `Ismeretlen parancs: /${parsed.command}. /help a lista.` };
  const spec = SLASH_COMMANDS.find((s) => s.command === parsed.canonical);
  const ownerOnly = spec?.ownerOnly ?? parsed.canonical === "dock";
  const mutating = spec?.mutating ?? true;
  if (!parsed.valid)
    return { action: "invalid", command: parsed.canonical, target: "",
      ownerOnly, mutating, reasonHu: parsed.errorHu };
  if (ownerOnly && !ctx.isOwner)
    return { action: "deny", command: parsed.canonical, target: "",
      ownerOnly, mutating,
      reasonHu: `A /${parsed.canonical} csak a tulajdonosnak (Gábornak) elérhető.` };
  if (parsed.canonical === "dock") {
    const target = parsed.command.replace(/^dock-/, "");
    return { action: "ask-approval", command: "dock", target, ownerOnly,
      mutating,
      reasonHu: `Válaszcsatorna váltása erre: ${target} ` +
        `(${channelStatus(target)}); bekötés nélkül nem hajtható végre.` };
  }
  return { action: "execute", command: parsed.canonical,
    target: parsed.args[0] ?? "", ownerOnly, mutating,
    reasonHu: spec ? spec.descriptionHu : "Parancs végrehajtásra kész." };
}

/* ------------------------------------------------------------------ */
/* 3. Session / kontextus kezelés döntés                               */
/* ------------------------------------------------------------------ */

export interface SessionDecision {
  sessionKey: string;
  action: "reuse" | "new" | "compact-then-reuse" | "fork";
  flushMemoryBeforeCompact: boolean;
  estimatedTokens: number;
  reasonHu: string;
}

/** Durva tokenbecslés: ~4 karakter/token, magyar ékezetekkel is stabil. */
export function estimateTokens(text: string): number {
  return Math.ceil(String(text ?? "").length / 4);
}

export function decideSessionContext(input: {
  agentId?: string; channel?: string; chatId?: string; chatType?: string;
  senderId?: string; historyChars?: number; historyText?: string;
  contextLimitTokens?: number; command?: string; idleMinutes?: number;
  idleResetMinutes?: number;
} = {}): SessionDecision {
  const agent = normalizeHu1693c(input.agentId || "main").replace(/\s+/g, "-")
    || "main";
  const channel = normalizeHu1693c(input.channel || "webchat")
    .replace(/\s+/g, "-");
  const chatType = input.chatType ?? "dm";
  // DM-ben feladónként, csoportban chatenként izolált session (9-11, 304).
  const peer = chatType === "dm"
    ? (input.senderId || input.chatId || "owner")
    : (input.chatId || "group");
  const sessionKey = `agent:${agent}:${channel}:${chatType}:${peer}`;
  const tokens = input.historyText !== undefined
    ? estimateTokens(input.historyText)
    : Math.ceil((input.historyChars ?? 0) / 4);
  const limit = Math.max(1000, input.contextLimitTokens ?? 120_000);
  const cmd = normalizeHu1693c(input.command ?? "").replace(/^\//, "");

  if (cmd === "new" || cmd === "reset")
    return { sessionKey, action: "new", flushMemoryBeforeCompact: true,
      estimatedTokens: tokens,
      reasonHu: "Új session kérve; előtte memória-flush, hogy semmi ne vesszen." };
  if (cmd === "fork")
    return { sessionKey: `${sessionKey}:fork`, action: "fork",
      flushMemoryBeforeCompact: false, estimatedTokens: tokens,
      reasonHu: "Session elágaztatása másolattal, az eredeti érintetlen." };
  if (cmd === "compact" || tokens >= limit * 0.85)
    return { sessionKey, action: "compact-then-reuse",
      flushMemoryBeforeCompact: true, estimatedTokens: tokens,
      reasonHu: `Kontextus ${tokens}/${limit} token; tömörítés előtt ` +
        "memória-flush (169), utána ugyanaz a session folytatódik." };
  const idleReset = input.idleResetMinutes ?? 0;
  if (idleReset > 0 && (input.idleMinutes ?? 0) >= idleReset)
    return { sessionKey, action: "new", flushMemoryBeforeCompact: true,
      estimatedTokens: tokens,
      reasonHu: `Tétlenség ${input.idleMinutes} perc ≥ ${idleReset}; friss session.` };
  return { sessionKey, action: "reuse", flushMemoryBeforeCompact: false,
    estimatedTokens: tokens,
    reasonHu: `Session folytatódik (${tokens}/${limit} token).` };
}

/* ------------------------------------------------------------------ */
/* 4. Tool-engedélyezési politika (allow / ask / deny)                 */
/* ------------------------------------------------------------------ */

export type ToolProfile = "minimal" | "coding" | "messaging" | "full";
export type ToolDecisionKind = "allow" | "ask" | "deny";

const TOOL_GROUPS: Record<string, string[]> = {
  "group:fs": ["read", "write", "edit", "apply_patch"],
  "group:runtime": ["exec", "bash", "process"],
  "group:web": ["web_search", "web_fetch", "browser"],
  "group:messaging": ["message", "sessions_send"],
  "group:sessions": ["sessions_list", "sessions_history", "sessions_spawn",
    "session_status", "agents_list", "subagents"],
  "group:memory": ["memory_search", "memory_get"],
  "group:automation": ["cron", "gateway", "tool_create"],
  "group:ui": ["canvas", "nodes", "image"],
};
const PROFILE_TOOLS: Record<ToolProfile, string[]> = {
  minimal: ["session_status", "memory_search", "memory_get"],
  coding: ["group:fs", "group:runtime", "group:web", "group:sessions",
    "group:memory", "image"],
  messaging: ["message", "sessions_send", "sessions_list", "session_status",
    "memory_search", "memory_get", "web_search", "web_fetch"],
  full: Object.keys(TOOL_GROUPS),
};
/** Ezek jóváhagyás nélkül sosem futnak, profiltól függetlenül. */
const ALWAYS_ASK = new Set(["exec", "bash", "gateway", "tool_create",
  "sessions_spawn", "message"]);

function expandTools(list: string[] | undefined): Set<string> {
  const out = new Set<string>();
  for (const t of list ?? []) {
    const key = normalizeHu1693c(t);
    if (TOOL_GROUPS[key]) for (const x of TOOL_GROUPS[key]) out.add(x);
    else out.add(key);
  }
  return out;
}

export function toolPermissionDecision(tool: string, policy: {
  profile?: ToolProfile; allow?: string[]; deny?: string[];
  elevated?: "off" | "on" | "ask" | "full"; isOwner?: boolean;
  sandbox?: "off" | "non-main" | "all"; isMainSession?: boolean;
} = {}): { decision: ToolDecisionKind; tool: string; reasonHu: string } {
  const name = normalizeHu1693c(tool).replace(/\s+/g, "_");
  const deny = expandTools(policy.deny);
  if (deny.has(name))
    return { decision: "deny", tool: name,
      reasonHu: `A(z) ${name} tiltólistán van; a deny mindent felülír (156).` };
  const profile = policy.profile ?? "coding";
  const allowed = expandTools([...(PROFILE_TOOLS[profile] ?? []),
    ...(policy.allow ?? [])]);
  if (!allowed.has(name))
    return { decision: "deny", tool: name,
      reasonHu: `A(z) ${name} nincs a(z) ${profile} profilban és allow-listán sem (155).` };
  const sandboxed = policy.sandbox === "all"
    || (policy.sandbox === "non-main" && !policy.isMainSession);
  if (ALWAYS_ASK.has(name)) {
    if (policy.elevated === "full" && policy.isOwner && !sandboxed)
      return { decision: "allow", tool: name,
        reasonHu: "Elevated full tulajdonosi módban jóváhagyás nélkül fut (306)." };
    return { decision: "ask", tool: name,
      reasonHu: `A(z) ${name} következménnyel jár: jóváhagyás kell` +
        (sandboxed ? " (sandboxban fut, 307)." : ".") };
  }
  return { decision: "allow", tool: name,
    reasonHu: `A(z) ${name} engedélyezett a(z) ${profile} profilban.` };
}

/* ------------------------------------------------------------------ */
/* 5. Plugin / skill betöltési terv kockázattal                        */
/* ------------------------------------------------------------------ */

export interface PluginLoadPlan {
  decision: "load" | "ask-owner" | "block";
  riskScore: number; // 0-100
  riskLevel: "alacsony" | "közepes" | "magas" | "kritikus";
  sandboxRequired: boolean;
  reasonsHu: string[];
}

export function planPluginSkillLoad(manifest: {
  name?: string; kind?: "plugin" | "skill" | "mcp";
  source?: "bundled" | "workspace" | "clawhub" | "url" | "unknown";
  permissions?: string[]; registersChannel?: boolean;
  registersTool?: boolean; hooks?: string[]; scanned?: boolean;
  signatureOk?: boolean;
} = {}): PluginLoadPlan {
  const reasons: string[] = [];
  let score = 0;
  const perms = new Set((manifest.permissions ?? []).map(normalizeHu1693c));
  const weights: Record<string, [number, string]> = {
    exec: [35, "shell/parancsfuttatás"], "fs-write": [20, "fájlírás"],
    "fs-read": [8, "fájlolvasás"], network: [15, "hálózati elérés"],
    secrets: [40, "titkokhoz fér hozzá"], env: [25, "környezeti változók"],
    browser: [15, "böngészővezérlés"], message: [15, "üzenetküldés mások nevében"],
  };
  for (const [perm, [w, label]] of Object.entries(weights))
    if (perms.has(perm)) { score += w; reasons.push(`Engedély: ${label} (+${w}).`); }
  if (manifest.registersChannel) {
    score += 20;
    reasons.push("Csatornát regisztrál: fiók/token bekötés Gábor lépése (+20).");
  }
  if (manifest.registersTool) { score += 10; reasons.push("Új toolt regisztrál (+10)."); }
  const hookCount = manifest.hooks?.length ?? 0;
  if (hookCount) {
    const w = Math.min(20, hookCount * 4);
    score += w; reasons.push(`${hookCount} hook intercept (+${w}).`);
  }
  const source = manifest.source ?? "unknown";
  if (source === "url" || source === "unknown") {
    score += 25; reasons.push("Ismeretlen/URL forrás, nincs bizalmi lánc (+25).");
  } else if (source === "clawhub") {
    score += 10; reasons.push("ClawHub közösségi forrás (+10).");
    if (!manifest.scanned) {
      score += 15; reasons.push("Nincs vírusellenőrzési jelölés (+15).");
    }
  } else if (source === "workspace") {
    reasons.push("Workspace forrás: Gábor saját fájlja.");
  } else reasons.push("Bundled (beépített) forrás.");
  if (manifest.signatureOk === false) {
    score += 30; reasons.push("Aláírás-ellenőrzés sikertelen (+30).");
  }
  score = Math.min(100, score);
  const riskLevel = score >= 75 ? "kritikus" : score >= 50 ? "magas"
    : score >= 25 ? "közepes" : "alacsony";
  const sandboxRequired = perms.has("exec") || perms.has("fs-write")
    || source === "clawhub" || source === "url" || source === "unknown";
  const decision = score >= 75 ? "block" : score >= 25 ? "ask-owner" : "load";
  if (decision === "block")
    reasons.push("Döntés: blokkolva, amíg Gábor külön nem engedélyezi és sandboxba nem kerül.");
  else if (decision === "ask-owner")
    reasons.push("Döntés: betöltés csak Gábor jóváhagyásával" +
      (sandboxRequired ? ", sandboxban." : "."));
  else reasons.push("Döntés: betölthető.");
  return { decision, riskScore: score, riskLevel, sandboxRequired, reasonsHu: reasons };
}

/* ------------------------------------------------------------------ */
/* 6. Üzenet-ütemezés / heartbeat döntés                               */
/* ------------------------------------------------------------------ */

export interface ScheduleDecision {
  action: "send-now" | "defer" | "drop" | "silent-ok";
  nextAtMs: number | null;
  reasonHu: string;
}

function hourInWindow(hour: number, start: number, end: number): boolean {
  return start <= end ? hour >= start && hour < end
    : hour >= start || hour < end; // éjfélon átnyúló ablak
}

export function heartbeatDecision(input: {
  nowMs: number; lastHeartbeatMs?: number | null; intervalMinutes?: number;
  activeStartHour?: number; activeEndHour?: number; hourOfDay?: number;
  hasFindings?: boolean; quietHours?: boolean;
}): ScheduleDecision {
  const interval = Math.max(1, input.intervalMinutes ?? 30) * 60_000;
  const hour = input.hourOfDay ?? new Date(input.nowMs).getHours();
  const start = input.activeStartHour ?? 0, end = input.activeEndHour ?? 24;
  if (end !== 24 && !hourInWindow(hour, start, end))
    return { action: "defer", nextAtMs: input.nowMs + interval,
      reasonHu: `Aktív ablakon kívül (${start}–${end} óra, most ${hour}); heartbeat halasztva (181).` };
  const last = input.lastHeartbeatMs ?? null;
  if (last !== null && input.nowMs - last < interval)
    return { action: "defer", nextAtMs: last + interval,
      reasonHu: "Még nem telt le a heartbeat intervallum (180)." };
  if (!input.hasFindings)
    return { action: "silent-ok", nextAtMs: input.nowMs + interval,
      reasonHu: "Nincs jelentendő: HEARTBEAT_OK csend, nem küldünk üzenetet (180)." };
  if (input.quietHours)
    return { action: "defer", nextAtMs: input.nowMs + interval,
      reasonHu: "Csendes időszak: a jelentés reggelre halasztva." };
  return { action: "send-now", nextAtMs: input.nowMs + interval,
    reasonHu: "Heartbeat esedékes és van jelentendő tartalom." };
}

export function messageScheduleDecision(input: {
  nowMs: number; sendAtMs?: number | null; priority?: "low" | "normal" | "high";
  quietHours?: boolean; expiresAtMs?: number | null; channel?: string;
}): ScheduleDecision {
  if (input.expiresAtMs != null && input.nowMs > input.expiresAtMs)
    return { action: "drop", nextAtMs: null,
      reasonHu: "Az üzenet lejárt, nem küldjük el késve." };
  const status = channelStatus(input.channel ?? "telegram");
  if (status !== "implemented" && input.channel)
    return { action: "defer", nextAtMs: null,
      reasonHu: `A(z) ${input.channel} csatorna ${status}: bekötés Gábor lépése, üzenet várakozik.` };
  if (input.sendAtMs != null && input.sendAtMs > input.nowMs)
    return { action: "defer", nextAtMs: input.sendAtMs,
      reasonHu: "Ütemezett küldési idő még nem érkezett el (173-175)." };
  if (input.quietHours && input.priority !== "high")
    return { action: "defer", nextAtMs: null,
      reasonHu: "Csendes időszak és nem magas prioritás: halasztva." };
  return { action: "send-now", nextAtMs: null,
    reasonHu: "Küldhető most." };
}

/* ------------------------------------------------------------------ */
/* 7. Média-üzenet típusfelismerés                                     */
/* ------------------------------------------------------------------ */

export type MediaKind = "image" | "audio" | "voice" | "video" | "document"
  | "sticker" | "location" | "contact" | "unknown";

const EXT_KIND: Record<string, MediaKind> = {
  jpg: "image", jpeg: "image", png: "image", gif: "image", webp: "image",
  heic: "image", mp3: "audio", wav: "audio", m4a: "audio", flac: "audio",
  ogg: "voice", opus: "voice", mp4: "video", mov: "video", mkv: "video",
  webm: "video", pdf: "document", doc: "document", docx: "document",
  xls: "document", xlsx: "document", txt: "document", md: "document",
  zip: "document", tgs: "sticker",
};

export function classifyMediaMessage(input: {
  mimeType?: string; fileName?: string; kindHint?: string;
  sizeBytes?: number | null; hasLocation?: boolean; hasContact?: boolean;
} = {}): { kind: MediaKind; handlingHu: string; needsDownloadGate: boolean } {
  let kind: MediaKind = "unknown";
  const mime = normalizeHu1693c(input.mimeType ?? "");
  const hint = normalizeHu1693c(input.kindHint ?? "");
  if (input.hasLocation) kind = "location";
  else if (input.hasContact) kind = "contact";
  else if (mime.startsWith("image/")) kind = mime.includes("webp") && hint === "sticker" ? "sticker" : "image";
  else if (mime.startsWith("audio/"))
    kind = hint === "voice" || mime.includes("ogg") || mime.includes("opus")
      ? "voice" : "audio";
  else if (mime.startsWith("video/")) kind = "video";
  else if (mime) kind = "document";
  else {
    const ext = normalizeHu1693c(input.fileName ?? "").split(".").pop() ?? "";
    kind = EXT_KIND[ext] ?? (["image", "audio", "voice", "video", "document",
      "sticker"].includes(hint) ? hint as MediaKind : "unknown");
  }
  const handling: Record<MediaKind, string> = {
    image: "Képelemzés/OCR (153), leírás a kontextusba.",
    voice: "Hangüzenet átírása STT-vel (212), szövegként folytatódik.",
    audio: "Audió átírása vagy lejátszási terv.",
    video: "Videó: képkocka + hangsáv átírás terv.",
    document: "Dokumentum szövegkinyerése, méretkapuval.",
    sticker: "Matrica: csak jelzés, nincs tartalmi feldolgozás.",
    location: "Helyadat: koordináta a kontextusba (206).",
    contact: "Névjegy: név/telefon kinyerése, mentés csak jóváhagyással.",
    unknown: "Ismeretlen típus: letöltés nélkül jelölve, Gábor dönt.",
  };
  const needsDownloadGate = (input.sizeBytes ?? 0) > 20 * 1024 * 1024
    || kind === "unknown";
  return { kind, handlingHu: handling[kind], needsDownloadGate };
}

/* ------------------------------------------------------------------ */
/* 8. Csoportos beszélgetés említés-szűrő                              */
/* ------------------------------------------------------------------ */

export function groupMentionFilter(input: {
  text?: string; mentions?: string[]; botNames?: string[];
  mode?: "mention" | "always"; chatType?: string; senderId?: string;
  allowFrom?: string[]; isReplyToBot?: boolean; isCommand?: boolean;
} = {}): { respond: boolean; reasonHu: string } {
  const allow = input.allowFrom ?? [];
  if (allow.length && input.senderId && !allow.includes(input.senderId))
    return { respond: false,
      reasonHu: "A feladó nincs az allowFrom listán (93): csend." };
  if ((input.chatType ?? "group") === "dm")
    return { respond: true, reasonHu: "DM: mindig válaszolunk (párosítás után)." };
  if ((input.mode ?? "mention") === "always")
    return { respond: true, reasonHu: "Activation always: minden csoportüzenetre válasz (94, 326)." };
  if (input.isReplyToBot)
    return { respond: true, reasonHu: "Válasz a bot üzenetére: folytatjuk a szálat." };
  if (input.isCommand)
    return { respond: true, reasonHu: "Slash-parancs csoportban is érvényes." };
  const names = (input.botNames ?? ["novaswarm"]).map(normalizeHu1693c);
  const mentioned = (input.mentions ?? []).map(normalizeHu1693c);
  const text = normalizeHu1693c(input.text ?? "");
  const hit = names.some((n) => mentioned.includes(n)
    || text.includes("@" + n) || new RegExp(`(^|\\s)${n}([,:\\s]|$)`).test(text));
  return hit
    ? { respond: true, reasonHu: "Említés (@név) a csoportban: válaszolunk (94)." }
    : { respond: false, reasonHu: "Nincs említés mention módban: csendben maradunk (94)." };
}

/* ------------------------------------------------------------------ */
/* 9. Export-trajectory formázás titokredaktálással                    */
/* ------------------------------------------------------------------ */

const SECRET_PATTERNS: [RegExp, string][] = [
  [/\b(Bearer)\s+[A-Za-z0-9._~+/=-]{8,}/g, "$1 [REDAKTÁLVA]"],
  [/\b(sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{8,}|xox[baprs]-[A-Za-z0-9-]{8,}|AKIA[0-9A-Z]{16})\b/g, "[REDAKTÁLVA]"],
  [/\b\d{8,10}:[A-Za-z0-9_-]{30,}\b/g, "[REDAKTÁLVA]"], // Telegram bot token alak
  [/((?:api[_-]?key|token|secret|password|passwd|jelszo|authorization)\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi, "$1[REDAKTÁLVA]"],
];

export function redactSecrets1693c(text: string): { text: string; redacted: number } {
  let out = String(text ?? ""), redacted = 0;
  for (const [re, replacement] of SECRET_PATTERNS) {
    out = out.replace(re, (...args: unknown[]) => {
      redacted++;
      const groups = args.slice(1, -2) as string[];
      return replacement.replace(/\$(\d)/g,
        (_m, i: string) => groups[Number(i) - 1] ?? "");
    });
  }
  return { text: out, redacted };
}

export function formatTrajectoryExport(events: unknown[]): {
  jsonl: string; lines: number; redactedCount: number;
} {
  let redactedCount = 0;
  const lines = (events ?? []).map((event, i) => {
    const rec = asRecord(event);
    const safe: Record<string, unknown> = {
      seq: i + 1,
      ts: rec.ts ?? rec.timestamp ?? null,
      role: str(rec.role ?? rec.type ?? "event"),
      channel: str(rec.channel ?? ""),
      sessionKey: str(rec.sessionKey ?? ""),
    };
    const body = redactSecrets1693c(str(rec.text ?? rec.content ?? ""));
    safe.text = body.text;
    redactedCount += body.redacted;
    if (rec.tool) safe.tool = str(rec.tool);
    return JSON.stringify(safe);
  });
  return { jsonl: lines.join("\n") + (lines.length ? "\n" : ""),
    lines: lines.length, redactedCount };
}

/* ------------------------------------------------------------------ */
/* 10. Debug owner-only kapu                                           */
/* ------------------------------------------------------------------ */

export function debugGate(input: {
  isOwner?: boolean; debugEnabled?: boolean; command?: string;
  path?: string;
} = {}): { allowed: boolean; writesToDisk: boolean; reasonHu: string } {
  const cmd = normalizeHu1693c(input.command ?? "show");
  if (!input.debugEnabled)
    return { allowed: false, writesToDisk: false,
      reasonHu: "A /debug ki van kapcsolva (commands.debug kell, 334)." };
  if (!input.isOwner)
    return { allowed: false, writesToDisk: false,
      reasonHu: "A /debug owner-only: csak Gábor használhatja (334)." };
  if (!["show", "set", "unset", "reset"].includes(cmd))
    return { allowed: false, writesToDisk: false,
      reasonHu: `Ismeretlen debug művelet: ${cmd}. show|set|unset|reset.` };
  const path = normalizeHu1693c(input.path ?? "");
  if (cmd === "set" && /(token|secret|password|key|auth)/.test(path))
    return { allowed: false, writesToDisk: false,
      reasonHu: "Titokjellegű config-útvonal runtime override-dal nem írható." };
  return { allowed: true, writesToDisk: false,
    reasonHu: `Debug ${cmd} engedélyezve tulajdonosnak; override csak ` +
      "futásidőben él, lemezre nem íródik (334)." };
}

/* ------------------------------------------------------------------ */
/* Összesítés + magyar parancsok                                       */
/* ------------------------------------------------------------------ */

export interface OpenClawSummary {
  total: number;
  byStatus: Record<OpenClawFeatureStatus, number>;
  byKind: Record<OpenClawFeatureKind, number>;
  byGroup: Record<string, number>;
  channelsImplemented: string[];
  channelsGated: string[];
}

export function openclawSummary(): OpenClawSummary {
  const byStatus: Record<OpenClawFeatureStatus, number> = {
    implemented: 0, "implemented-core": 0, "prepared-gated": 0,
    "needs-data": 0, "needs-hardware": 0,
  };
  const byKind: Record<OpenClawFeatureKind, number> = { mcp: 0, skill: 0 };
  const byGroup: Record<string, number> = {};
  for (const f of OPENCLAW_FEATURES) {
    byStatus[f.status]++; byKind[f.kind]++;
    byGroup[f.group] = (byGroup[f.group] ?? 0) + 1;
  }
  const channels = OPENCLAW_FEATURES.filter((f) => f.sourceNo >= 67
    && f.sourceNo <= 92);
  return { total: OPENCLAW_FEATURES.length, byStatus, byKind, byGroup,
    channelsImplemented: channels.filter((f) => f.status === "implemented")
      .map((f) => f.name),
    channelsGated: channels.filter((f) => f.status === "prepared-gated")
      .map((f) => f.name) };
}

export const summary1693c = openclawSummary;

function listGroup(pred: (f: OpenClawFeature) => boolean, title: string,
    limit = 40): string {
  const rows = OPENCLAW_FEATURES.filter(pred);
  const shown = rows.slice(0, limit).map((f) =>
    `- ${f.sourceNo}. ${f.name} [${f.kind}/${f.status}] — ${f.description}`);
  if (rows.length > limit)
    shown.push(`… és még ${rows.length - limit} tétel.`);
  return [`${title} (${rows.length}):`, ...shown].join("\n");
}

export function handleRound1693c(text: string): string | null {
  const raw = String(text ?? "").trim();
  if (!raw) return null;
  const norm = normalizeHu1693c(raw);
  const s = openclawSummary();

  if (/^openclaw (funkciok|osszesites|statusz|allapot)$/.test(norm)
      || norm === "openclaw") {
    const groups = Object.entries(s.byGroup)
      .map(([g, n]) => `- ${g}: ${n}`).join("\n");
    return [`OpenClaw integráció: ${s.total} funkció (C csomag).`,
      `Státusz: implemented ${s.byStatus.implemented}, ` +
      `implemented-core ${s.byStatus["implemented-core"]}, ` +
      `prepared-gated ${s.byStatus["prepared-gated"]}, ` +
      `needs-data ${s.byStatus["needs-data"]}, ` +
      `needs-hardware ${s.byStatus["needs-hardware"]}.`,
      `Típus: mcp ${s.byKind.mcp}, skill ${s.byKind.skill}.`,
      "Csoportok:", groups,
      "Részletek: „openclaw csatornák”, „openclaw szolgáltatók”, " +
      "„openclaw eszközök”, „openclaw parancsok”, „openclaw keresés <szó>”."]
      .join("\n");
  }
  if (/^(openclaw )?csatornak$/.test(norm))
    return listGroup((f) => f.group.startsWith("Csatornák"),
      "OpenClaw csatornák (Telegram és WebChat él, a többi fiók/token " +
      "bekötésre vár — Gábor lépése)");
  if (/^openclaw (szolgaltatok|providerek|modellek)$/.test(norm))
    return listGroup((f) => f.group.startsWith("Provider"),
      "OpenClaw modellszolgáltatók (Bedrock/Gemini/Ollama él, a többi " +
      "API-kulcsra vár)");
  if (/^openclaw (eszkozok|toolok)$/.test(norm))
    return listGroup((f) => f.group.startsWith("Agent toolok"),
      "OpenClaw agent eszközök");
  if (/^openclaw (parancsok|slash)$/.test(norm))
    return ["Slash-parancsok:", ...SLASH_COMMANDS.map((c) =>
      `- /${c.command}${c.argHint ? " " + c.argHint : ""} — ` +
      `${c.descriptionHu}${c.ownerOnly ? " (owner-only)" : ""}`)].join("\n");
  if (/^openclaw (skillek|pluginok|mcp)$/.test(norm))
    return listGroup((f) => f.group.startsWith("Skills"),
      "OpenClaw skillek, pluginok, MCP");
  const search = /^openclaw kereses (.+)$/.exec(norm);
  if (search) {
    const q = search[1] as string;
    return listGroup((f) => normalizeHu1693c(
      `${f.name} ${f.group} ${f.description}`).includes(q),
      `OpenClaw keresés: „${q}”`, 30);
  }
  return null;
}
