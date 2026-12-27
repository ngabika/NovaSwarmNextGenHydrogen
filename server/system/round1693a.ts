// NovaSwarm integrációs csomag A: Marveen 537 funkció leképezése.
// Saját implementáció a funkcióleltár (marveen.md, 20 csoport, 537 tétel)
// alapján — nem másolt kód. Státuszjelentés:
//  implemented       = NovaSwarmban már él (dashboard, vault, audit,
//                      Telegram, böngésző, fájlok, memória, ágensek,
//                      Kanban, cron, skill/MCP menü stb.)
//  implemented-core  = mag/motor él (ebben a csomagban is), teljes
//                      felület vagy finomítás még hátra van
//  prepared-gated    = előkészítve, de külső fiók/token/engedély kell
//  needs-data        = felhasználói adat/konfiguráció kell hozzá
//  needs-hardware    = hardver/külső eszköz kell hozzá
// A motorok determinisztikusak és mellékhatás nélküliek: döntést adnak,
// veszélyes műveletet (reset, support, bridge) sosem hajtanak végre.

export type MarveenKind = "mcp" | "skill";
export type MarveenStatus = "implemented" | "implemented-core"
  | "prepared-gated" | "needs-data" | "needs-hardware";
export interface MarveenFeature {
  id: string; name: string; group: string;
  kind: MarveenKind; status: MarveenStatus; desc: string;
}

// [id, név, csoport, kind, status, leírás]
const ROWS: [string, string, string, MarveenKind, MarveenStatus, string][] = [
  ["marveen-001-agens-keretrendszer-alap","Ágens-keretrendszer alap","Alap, telepítés, platform, életciklus","skill","implemented","Claude Code-ra épülő, önállóan futó AI-csapat keretrendszer, MIT, Node>=22, TypeScript ESM"],
  ["marveen-002-linux-telepito","Linux telepítő","Alap, telepítés, platform, életciklus","skill","implemented-core","függőség, Claude login, csatorna, szolgáltatás beállítása; --port/--non-interactive alias WEB_PORT"],
  ["marveen-003-macos-telepito","macOS telepítő","Alap, telepítés, platform, életciklus","skill","prepared-gated","Homebrew-prefix felismerés, launchd szolgáltatások"],
  ["marveen-004-windows-wsl-telepito","Windows/WSL telepítő","Alap, telepítés, platform, életciklus","skill","prepared-gated","PowerShell wrapper WSL+Ubuntu telepítéssel, közvetlen Linux fallback"],
  ["marveen-005-altalanos-install-sh","Általános install.sh","Alap, telepítés, platform, életciklus","skill","implemented","OS-detekció és továbbítás Linux/macOS telepítőre"],
  ["marveen-006-docker-compose-futtatas","Docker Compose futtatás","Alap, telepítés, platform, életciklus","skill","prepared-gated","127.0.0.1 dashboard, Bridge/SSH tunnel vagy saját domain TLS profillal"],
  ["marveen-007-docker-first-boot-entrypoint-supervisord","Docker first-boot/entrypoint/supervisord","Alap, telepítés, platform, életciklus","skill","prepared-gated","konténer inicializálás, kód-szinkron, dashboard link"],
  ["marveen-008-hostinger-docker-varians","Hostinger Docker variáns","Alap, telepítés, platform, életciklus","skill","prepared-gated","Hostinger-specifikus compose és router provider"],
  ["marveen-009-branding","Branding","Alap, telepítés, platform, életciklus","skill","implemented","BOT_NAME (fő ágens) és BRAND_NAME (termék) független; MAIN_AGENT_ID/SERVICE_ID slug"],
  ["marveen-010-onboarding-wizard","Onboarding wizard","Alap, telepítés, platform, életciklus","skill","implemented","tulajdonos, nyelv, Claude auth, csatorna, indítás dashboardról"],
  ["marveen-011-setup-cli","Setup CLI","Alap, telepítés, platform, életciklus","skill","implemented-core","interaktív alapbeállítás"],
  ["marveen-012-start-stop-scriptek","Start/stop scriptek","Alap, telepítés, platform, életciklus","skill","implemented","szolgáltatások indítása/leállítása"],
  ["marveen-013-status-cli","Status CLI","Alap, telepítés, platform, életciklus","skill","implemented","futási állapot lekérdezése"],
  ["marveen-014-doctor","Doctor","Alap, telepítés, platform, életciklus","skill","implemented-core","diagnosztika/telepítési hibakeresés"],
  ["marveen-015-build-inditas-fejlesztoi-mod","Build/indítás/fejlesztői mód","Alap, telepítés, platform, életciklus","skill","implemented","tsc build + built-commit, dist/index.js start, tsx dev"],
  ["marveen-016-sqlite-adattar","SQLite adattár","Alap, telepítés, platform, életciklus","skill","implemented-core","better-sqlite3, FTS5+vektor, WAL/checkpoint kezelés backupban"],
  ["marveen-017-pino-naplozas","Pino naplózás","Alap, telepítés, platform, életciklus","skill","implemented","strukturált log, pretty mód"],
  ["marveen-018-process-lock-port-reclaim","Process lock / port reclaim","Alap, telepítés, platform, életciklus","skill","implemented-core","dupla indítás és foglalt port kezelése"],
  ["marveen-019-platform-absztrakcio","Platform absztrakció","Alap, telepítés, platform, életciklus","skill","implemented-core","macOS/Linux eltérések, launchd/systemd unit nevek"],
  ["marveen-020-fleet-python-venv","Fleet Python venv","Alap, telepítés, platform, életciklus","skill","needs-data","közös Python környezet ágenseknek, prefix scriptek"],
  ["marveen-021-nativ-modul-avx-javitas","Natív modul / AVX javítás","Alap, telepítés, platform, életciklus","skill","needs-data","better-sqlite3 és CPU-kompatibilitás telepítési segédek"],
  ["marveen-022-swap-ram-figyelmeztetes-vps-en","Swap/RAM figyelmeztetés VPS-en","Alap, telepítés, platform, életciklus","skill","needs-data","kis RAM esetén telepítői figyelmeztetés/swap felajánlás (README szerint)"],
  ["marveen-023-attekinto-oldal","Áttekintő oldal","Dashboard (Mission Control) UI","skill","implemented","összesítő állapot, kvóta-sáv, avatar"],
  ["marveen-024-kanban-oldal","Kanban oldal","Dashboard (Mission Control) UI","skill","implemented","feladattábla (részletek 7. csoport)"],
  ["marveen-025-jegyzetek-oldal","Jegyzetek oldal","Dashboard (Mission Control) UI","skill","implemented","csapat-jegyzetek"],
  ["marveen-026-projektek-oldal","Projektek oldal","Dashboard (Mission Control) UI","skill","implemented","kanban-projektek összesítése"],
  ["marveen-027-jovahagyasok-oldal","Jóváhagyások oldal","Dashboard (Mission Control) UI","skill","implemented-core","jóváhagyási sor kezelése"],
  ["marveen-028-agensek-csapat-oldal","Ágensek / Csapat oldal","Dashboard (Mission Control) UI","skill","implemented","ágensek listája, létrehozás, szerkesztés, avatar"],
  ["marveen-029-agens-katalogus-oldal","Ágens-katalógus oldal","Dashboard (Mission Control) UI","skill","implemented-core","telepíthető ágens-csomag katalógus"],
  ["marveen-030-uzenetek-oldal","Üzenetek oldal","Dashboard (Mission Control) UI","skill","implemented","inter-agent üzenetek, szálak, backlog"],
  ["marveen-031-feladatok-utemezesek-oldal","Feladatok / Ütemezések oldal","Dashboard (Mission Control) UI","skill","implemented","lista, napi idővonal, heti nézet (alias timeline/week)"],
  ["marveen-032-hatterfeladatok-oldal","Háttérfeladatok oldal","Dashboard (Mission Control) UI","skill","implemented","hosszú háttérfeladatok állapota"],
  ["marveen-033-memoriak-oldal","Memóriák oldal","Dashboard (Mission Control) UI","skill","implemented","memória keresés/kezelés, gráf nézet"],
  ["marveen-034-naplo-oldal","Napló oldal","Dashboard (Mission Control) UI","skill","implemented","audit/action log nézet (alias naplo)"],
  ["marveen-035-skillek-oldal","Skillek oldal","Dashboard (Mission Control) UI","skill","implemented","skill lista, pending jóváhagyás, import/export"],
  ["marveen-036-research-kutatas-oldal","Research / Kutatás oldal","Dashboard (Mission Control) UI","skill","implemented-core","kutatási feladatok/eredmények"],
  ["marveen-037-ideas-ideabox-oldal","Ideas / Ideabox oldal","Dashboard (Mission Control) UI","skill","implemented","ötletek, kategóriák, feltöltés, auto-bontás"],
  ["marveen-038-koltsegek-oldal","Költségek oldal","Dashboard (Mission Control) UI","skill","implemented","költségösszesítő, források, büdzsék"],
  ["marveen-039-tokenhasznalat-oldal","Tokenhasználat oldal","Dashboard (Mission Control) UI","skill","implemented","token idősor, modell-eloszlás, tool-statisztika"],
  ["marveen-040-statusz-oldal","Státusz oldal","Dashboard (Mission Control) UI","skill","implemented","rendszer/Anthropic állapot"],
  ["marveen-041-frissitesek-oldal","Frissítések oldal","Dashboard (Mission Control) UI","skill","implemented","frissítés ellenőrzés/alkalmazás/diagnózis"],
  ["marveen-042-beallitasok-oldal","Beállítások oldal","Dashboard (Mission Control) UI","skill","implemented","registry-alapú beállítások, providerek, csatornák"],
  ["marveen-043-vault-titoktar-oldal","Vault (titoktár) oldal","Dashboard (Mission Control) UI","skill","implemented","titkok, kötések, import/scan/sync"],
  ["marveen-044-kapcsolatok-oldal","Kapcsolatok oldal","Dashboard (Mission Control) UI","skill","implemented","MCP szerverek, GitHub repók, külső útvonalak"],
  ["marveen-045-cli-eszkozok-oldal","CLI eszközök oldal","Dashboard (Mission Control) UI","skill","implemented-core","Printing-Press és egyéb CLI nyilvántartás"],
  ["marveen-046-foderacio-oldal","Föderáció oldal","Dashboard (Mission Control) UI","skill","prepared-gated","társ Marveen példányok kezelése"],
  ["marveen-047-koltoztetes-oldal","Költöztetés oldal","Dashboard (Mission Control) UI","skill","prepared-gated","költöztetés scan/run"],
  ["marveen-048-dokumentacio-oldal","Dokumentáció oldal","Dashboard (Mission Control) UI","skill","implemented","beépített dokumentáció böngészése"],
  ["marveen-049-aktivitas-nezet","Aktivitás nézet","Dashboard (Mission Control) UI","skill","implemented","ágensek aktivitása, háttér-ágens sorok"],
  ["marveen-050-csapatgraf","Csapatgráf","Dashboard (Mission Control) UI","skill","implemented-core","ágensek kapcsolati gráfja"],
  ["marveen-051-kollega-felulet","Kolléga felület","Dashboard (Mission Control) UI","skill","prepared-gated","külön bejelentkezés kollégáknak, saját vault"],
  ["marveen-052-operator-felulet","Operátor felület","Dashboard (Mission Control) UI","skill","prepared-gated","külön operátor bejelentkezés/állapot/vault"],
  ["marveen-053-video-review-felulet","Videó-review felület","Dashboard (Mission Control) UI","skill","prepared-gated","videók listája, lejátszás, review küldés"],
  ["marveen-054-pwa-manifest-service-worker","PWA manifest + service worker","Dashboard (Mission Control) UI","skill","implemented-core","telepíthető dashboard, ikonok"],
  ["marveen-055-ketnyelvu-ui-hu-en","Kétnyelvű UI (HU/EN)","Dashboard (Mission Control) UI","skill","implemented","nyelvi fájlok, DASHBOARD_LANG"],
  ["marveen-056-tema-egyedi-tema","Téma + egyedi téma","Dashboard (Mission Control) UI","skill","implemented","világos/sötét és store/custom-theme.css harmadik téma"],
  ["marveen-057-avatar-galeria","Avatar galéria","Dashboard (Mission Control) UI","skill","implemented-core","20 beépített pixel-art avatar + saját feltöltés"],
  ["marveen-058-mobil-dashboard","Mobil dashboard","Dashboard (Mission Control) UI","skill","implemented","reszponzív/mobil nézet dokumentálva"],
  ["marveen-059-tobb-agens-sajat-szemelyiseg","Több ágens, saját személyiség","Ágens-flotta és ágens-életciklus","skill","implemented","SOUL.md + CLAUDE.md + memória + skillek ágensenként"],
  ["marveen-060-fo-agens","Fő ágens","Ágens-flotta és ágens-életciklus","skill","implemented","külön session, csatorna, modell/auth kezelés"],
  ["marveen-061-sub-agensek-letrehozasa-dashboardrol","Sub-ágensek létrehozása dashboardról","Ágens-flotta és ágens-életciklus","skill","implemented","scaffold HU/EN, konfiguráció, autostart"],
  ["marveen-062-agens-letrehozas-jovahagyassal","Ágens létrehozás jóváhagyással","Ágens-flotta és ágens-életciklus","skill","implemented-core","ágens kérheti, gazda hagyja jóvá, hash-elt spec, alapból KI"],
  ["marveen-063-gromzo-agens-letrehozas","Gromzo ágens-létrehozás","Ágens-flotta és ágens-életciklus","skill","prepared-gated","Gromzo csatornán keresztüli létrehozási út"],
  ["marveen-064-agens-inditas-leallitas-ujrainditas","Ágens indítás/leállítás/újraindítás","Ágens-flotta és ágens-életciklus","skill","implemented","tmux session kezelés, restart policy, desired-state"],
  ["marveen-065-automatikus-ujrainditas","Automatikus újraindítás","Ágens-flotta és ágens-életciklus","skill","implemented-core","ütemezett/állapot-alapú újraindítás ágensenként"],
  ["marveen-066-agens-allapot-aktivitas","Ágens állapot/aktivitás","Ágens-flotta és ágens-életciklus","skill","implemented","futás, pane állapot, taskstate, transcript"],
  ["marveen-067-agens-beszelgetes-nezet","Ágens beszélgetés nézet","Ágens-flotta és ágens-életciklus","skill","implemented","conversation route és UI adat"],
  ["marveen-068-agens-terminal","Ágens terminál","Ágens-flotta és ágens-életciklus","skill","implemented","terminál input küldése dashboardról"],
  ["marveen-069-agens-konfiguracio-szerkesztes","Ágens konfiguráció szerkesztés","Ágens-flotta és ágens-életciklus","skill","implemented","modell, provider, csatorna, tokenek, mező-validáció"],
  ["marveen-070-agens-export-import","Ágens export/import","Ágens-flotta és ágens-életciklus","skill","implemented-core","egyes és export-all/import csomag"],
  ["marveen-071-agens-csomag-agent-package","Ágens-csomag (agent package)","Ágens-flotta és ágens-életciklus","skill","implemented-core","katalógus, telepítés, frissítés, verifikáció, credential"],
  ["marveen-072-agens-profilok-permission-template","Ágens profilok (permission template)","Ágens-flotta és ágens-életciklus","skill","implemented-core","default/developer-junior/senior/marketer/researcher/applier/sub-dev"],
  ["marveen-073-quarantine-reader-sub-agent-sablon","Quarantine-reader sub-agent sablon","Ágens-flotta és ágens-életciklus","skill","implemented-core","korlátozott olvasó ágens sablon"],
  ["marveen-074-csapat-becenevek","Csapat becenevek","Ágens-flotta és ágens-életciklus","skill","implemented-core","team nicknames konfiguráció"],
  ["marveen-075-agens-azonositas-api","Ágens azonosítás API","Ágens-flotta és ágens-életciklus","skill","implemented-core","ágens identitás fejléc/ellenőrzés"],
  ["marveen-076-agens-tokenek-per-agens","Ágens tokenek per ágens","Ágens-flotta és ágens-életciklus","skill","implemented-core","AGENT_TOKENS / AGENT_TOKENS_FOR, token előkészítés"],
  ["marveen-077-worker-agensek","Worker ágensek","Ágens-flotta és ágens-életciklus","skill","implemented-core","gyors/olcsó worker modell, külön OAuth token fájl"],
  ["marveen-078-spawn-broker-inditas-kozvetito","Spawn broker (indítás-közvetítő)","Ágens-flotta és ágens-életciklus","skill","implemented-core","ágens/subagent indítás közvetítő, források"],
  ["marveen-079-kontextus-or","Kontextus-őr","Ágens-flotta és ágens-életciklus","skill","implemented-core","kontextus telítettség figyelés, restart gate, resume"],
  ["marveen-080-beakadt-bemenet-eszkoz-figyelo","Beakadt bemenet/eszköz figyelő","Ágens-flotta és ágens-életciklus","skill","implemented-core","beakadt pane/eszközhívás észlelés"],
  ["marveen-081-session-control-clear-new","Session control /clear /new","Ágens-flotta és ágens-életciklus","skill","implemented","kontextus ürítés, új session parancsok"],
  ["marveen-082-folytatas-ujrainditas-helyreallitas","Folytatás/újraindítás-helyreállítás","Ágens-flotta és ágens-életciklus","skill","implemented-core","újraindítás utáni folytatás, brief, wake"],
  ["marveen-083-flotta-fagyasztas-piros-gomb","Flotta-fagyasztás (piros gomb)","Ágens-flotta és ágens-életciklus","skill","implemented-core","flotta fagyasztása: tool-tiltás, háttérciklus stop, csak gazda oldhat"],
  ["marveen-084-flotta-export-import-atadas","Flotta export/import/átadás","Ágens-flotta és ágens-életciklus","skill","implemented-core","flotta költöztetés, token-swap restart"],
  ["marveen-085-agens-monitor","Ágens-monitor","Ágens-flotta és ágens-életciklus","skill","needs-hardware","összes tmux session egy monitor sessionbe, iTerm2 -CC"],
  ["marveen-086-agens-bongeszo","Ágens böngésző","Ágens-flotta és ágens-életciklus","mcp","implemented-core","ágens böngésző (Playwright) vezérlés"],
  ["marveen-087-agens-egress-env-sandbox-env","Ágens egress env / sandbox env","Ágens-flotta és ágens-életciklus","skill","implemented-core","kimenő hálózat és környezeti változók ágensenként"],
  ["marveen-088-persona-write-guard","Persona-write guard","Ágens-flotta és ágens-életciklus","skill","implemented-core","személyiségfájl módosítás jelzése/engedélyezése"],
  ["marveen-089-on-atnevezes-skill","Ön-átnevezés skill","Ágens-flotta és ágens-életciklus","skill","implemented-core","ágens saját átnevezési folyamata"],
  ["marveen-090-claude-code-motor","Claude Code motor","Modell, provider, Claude/Codex auth","skill","prepared-gated","fő futtató, Claude Agent SDK függőség"],
  ["marveen-091-claude-modellvalaszto","Claude modellválasztó","Modell, provider, Claude/Codex auth","skill","implemented-core","Fable/Opus/Sonnet stb. lista, min CLI verzió gate"],
  ["marveen-092-modell-javaslat-upgrade-jelzes","Modell javaslat/upgrade jelzés","Modell, provider, Claude/Codex auth","skill","implemented-core","újabb modell észlelés, értesítés, suggest jelek"],
  ["marveen-093-modell-tartalek-fallback","Modell-tartalék (fallback)","Modell, provider, Claude/Codex auth","skill","implemented-core","hiba/limit esetén tartalék modell, runner+store"],
  ["marveen-094-model-profile-tier-ek","Model profile tier-ek","Modell, provider, Claude/Codex auth","skill","implemented-core","premium_reasoning/build_strong/analysis_efficient/routine_lowcost leképezés"],
  ["marveen-095-model-choices-konfiguracio","Model choices konfiguráció","Modell, provider, Claude/Codex auth","skill","implemented-core","választható modellek fájlból"],
  ["marveen-096-effort-erofeszites-szint","Effort (erőfeszítés) szint","Modell, provider, Claude/Codex auth","skill","implemented-core","Claude effort beállítás ágensenként/fő ágensre"],
  ["marveen-097-claude-auth-5-forras","Claude auth 5 forrás","Modell, provider, Claude/Codex auth","skill","prepared-gated","OAuth token, API kulcs, credentials.json, store token, Keychain"],
  ["marveen-098-setup-token-bejelentkezes","Setup-token bejelentkezés","Modell, provider, Claude/Codex auth","skill","prepared-gated","claude setup-token headless/VPS út, PTY segéd"],
  ["marveen-099-claude-plan-rotacio","Claude plan rotáció","Modell, provider, Claude/Codex auth","skill","prepared-gated","több Claude előfizetés/plan váltása kvóta alapján, fleet/subagent"],
  ["marveen-100-claude-plan-login-dashboardrol","Claude plan login dashboardról","Modell, provider, Claude/Codex auth","skill","prepared-gated","login start/code/cancel/status"],
  ["marveen-101-claude-plan-readiness-model-limits","Claude plan readiness/model-limits","Modell, provider, Claude/Codex auth","skill","prepared-gated","plan állapot és modell-limitek"],
  ["marveen-102-kvota-gate-notice","Kvóta gate/notice","Modell, provider, Claude/Codex auth","skill","implemented-core","használati limit figyelés, értesítés, dry-run"],
  ["marveen-103-rate-limit-olvasas","Rate-limit olvasás","Modell, provider, Claude/Codex auth","skill","implemented-core","statusline és transcript alapú limitjelzés"],
  ["marveen-104-codex-motor","Codex motor","Modell, provider, Claude/Codex auth","skill","prepared-gated","Codex CLI ágensek, telepítés dashboardról"],
  ["marveen-105-codex-login-modellek","Codex login/modellek","Modell, provider, Claude/Codex auth","skill","prepared-gated","Codex home models_cache olvasása, effort lista"],
  ["marveen-106-codex-telegram-csatorna-relay","Codex Telegram csatorna/relay","Modell, provider, Claude/Codex auth","skill","prepared-gated","Codex ágens Telegramon, MCP shim relay"],
  ["marveen-107-codex-pilot-konfiguracio","Codex pilot konfiguráció","Modell, provider, Claude/Codex auth","skill","prepared-gated","kísérleti Codex beállítás példa"],
  ["marveen-108-egyedi-provider","Egyedi provider","Modell, provider, Claude/Codex auth","skill","implemented-core","Anthropic Messages API-kompatibilis végpont, x-api-key/Bearer/none auth"],
  ["marveen-109-openrouter-provider","OpenRouter provider","Modell, provider, Claude/Codex auth","skill","implemented-core","auto tier / manuális modell, heti katalógusfrissítés"],
  ["marveen-110-deepseek-ag","DeepSeek ág","Modell, provider, Claude/Codex auth","skill","prepared-gated","OpenRouter/Anthropic-kompatibilis úton (kódban említve)"],
  ["marveen-111-hostinger-ai-router","Hostinger AI Router","Modell, provider, Claude/Codex auth","skill","prepared-gated","csak fő ágens, csak Hostinger telepítésen, nem alapértelmezett"],
  ["marveen-112-ollama-embedding","Ollama embedding","Modell, provider, Claude/Codex auth","skill","implemented-core","nomic-embed-text lokális vektor, OLLAMA_URL/EMBED_*"],
  ["marveen-113-embedding-api-alternativa","Embedding API alternatíva","Modell, provider, Claude/Codex auth","skill","implemented-core","EMBED_API_KEY/EMBED_URL külső embedding végpont"],
  ["marveen-114-main-auth-switch","Main auth switch","Modell, provider, Claude/Codex auth","skill","prepared-gated","fő ágens auth/provider váltás egy úton"],
  ["marveen-115-izoltalt-fo-agens-config-dir","Izoltált fő-ágens config dir","Modell, provider, Claude/Codex auth","skill","prepared-gated","MAIN_AGENT_ISOLATED_CONFIG, per-user config dir"],
  ["marveen-116-worker-oauth-token-fajlok","Worker OAuth token fájlok","Modell, provider, Claude/Codex auth","skill","prepared-gated","worker/fast worker külön token"],
  ["marveen-117-csatorna-provider-absztrakcio","Csatorna-provider absztrakció","Csatornák és üzenetküldés","mcp","implemented-core","telegram/slack/discord/googlechat/teams/gromzo egységes interfész"],
  ["marveen-118-telegram-csatorna","Telegram csatorna","Csatornák és üzenetküldés","mcp","implemented","Bot API küldés, fotó, token validáció, plugin telegram@claude-plugins-official"],
  ["marveen-119-telegram-topicok","Telegram topicok","Csatornák és üzenetküldés","mcp","implemented-core","forum topic létrehozás, /topic new"],
  ["marveen-120-telegram-progress-indicator","Telegram progress indicator","Csatornák és üzenetküldés","mcp","implemented","élő haladásjelző, módok"],
  ["marveen-121-telegram-reply-guard-enforcement","Telegram reply guard/enforcement","Csatornák és üzenetküldés","mcp","implemented","válasz kötelezővé tétele, fallback küldés"],
  ["marveen-122-telegram-reakciok","Telegram reakciók","Csatornák és üzenetküldés","mcp","implemented-core","emoji reakció plugin + beállítás"],
  ["marveen-123-telegram-reply-gombok","Telegram reply gombok","Csatornák és üzenetküldés","mcp","implemented","válaszgombok, max életkor"],
  ["marveen-124-telegram-inbound-replay","Telegram inbound replay","Csatornák és üzenetküldés","mcp","implemented-core","bejövő üzenet újrajátszás/wake"],
  ["marveen-125-telegram-relay-api","Telegram relay API","Csatornák és üzenetküldés","mcp","implemented-core","reply/typing relay végpontok"],
  ["marveen-126-telegram-bot-menu-parancsok","Telegram bot menü/parancsok","Csatornák és üzenetküldés","mcp","implemented","setMyCommands generálás registryből, set-bot-menu script"],
  ["marveen-127-telegram-avatar-kuldes","Telegram avatar küldés","Csatornák és üzenetküldés","mcp","prepared-gated","pixel avatar generálás/küldés BotFather beállításhoz"],
  ["marveen-128-slack-csatorna","Slack csatorna","Csatornák és üzenetküldés","mcp","prepared-gated","Socket Mode, bot/app token, scope ellenőrzés"],
  ["marveen-129-slack-progress-indicator","Slack progress indicator","Csatornák és üzenetküldés","mcp","prepared-gated","haladásjelző Slacken"],
  ["marveen-130-slack-ertesites","Slack értesítés","Csatornák és üzenetküldés","mcp","prepared-gated","notify Slack célra, riasztási cél"],
  ["marveen-131-discord-csatorna","Discord csatorna","Csatornák és üzenetküldés","mcp","prepared-gated","bot token, MESSAGE CONTENT intent, plugin discord@claude-plugins-official"],
  ["marveen-132-discord-bovitmenyek","Discord bővítmények","Csatornák és üzenetküldés","mcp","prepared-gated","backfill, channel policy, admin actions, group bootstrap"],
  ["marveen-133-discord-voice","Discord voice","Csatornák és üzenetküldés","mcp","needs-hardware","hangcsatorna, wake word, TTS, barge-in, merge/end-silence"],
  ["marveen-134-google-chat-csatorna","Google Chat csatorna","Csatornák és üzenetküldés","mcp","prepared-gated","provider típus + thread guard hook"],
  ["marveen-135-microsoft-teams-csatorna","Microsoft Teams csatorna","Csatornák és üzenetküldés","mcp","prepared-gated","Teams küldés, credential validáció, approval kártyák"],
  ["marveen-136-gromzo-csatorna","Gromzo csatorna","Csatornák és üzenetküldés","mcp","prepared-gated","saját üzenetküldő felület, owner QR, relay, mxd integráció"],
  ["marveen-137-gromzo-marketplace","Gromzo marketplace","Csatornák és üzenetküldés","mcp","prepared-gated","Gromzo piactér/ágens katalógus kapcsolat"],
  ["marveen-138-extra-csatornak-agensenkent","Extra csatornák ágensenként","Csatornák és üzenetküldés","mcp","implemented-core","fő csatorna mellett további csatornák, liveness"],
  ["marveen-139-csatorna-koordinator","Csatorna-koordinátor","Csatornák és üzenetküldés","mcp","implemented-core","bejövő üzenetek ingest, liveness, provider poller illesztés"],
  ["marveen-140-csatorna-felugyelo-monitor","Csatorna-felügyelő/monitor","Csatornák és üzenetküldés","mcp","implemented-core","csatorna folyamatok felügyelete, health/intake monitor"],
  ["marveen-141-csatorna-watchdog-keepalive","Csatorna watchdog/keepalive","Csatornák és üzenetküldés","mcp","implemented-core","watchdog timer, keepalive probe, outage alarm"],
  ["marveen-142-channel-plugin-unlock-reconnect","Channel plugin unlock/reconnect","Csatornák és üzenetküldés","mcp","implemented-core","MCP plugin feloldás, reconnect, duplicate socket kezelés"],
  ["marveen-143-csatorna-konfliktus-drop-guard","Csatorna konfliktus/drop guard","Csatornák és üzenetküldés","mcp","implemented-core","dupla poller, üzenetvesztés elleni védelem"],
  ["marveen-144-kezbesitesi-orok","Kézbesítési őrök","Csatornák és üzenetküldés","mcp","implemented-core","kézbesítés integritás, progress evidence, refusal banner, hold"],
  ["marveen-145-inbox-delivery-receipts-lease","Inbox delivery receipts/lease","Csatornák és üzenetküldés","mcp","implemented-core","kézbesítési nyugták, lease, nudge watcher"],
  ["marveen-146-uzenet-formazas-darabolas","Üzenet formázás/darabolás","Csatornák és üzenetküldés","mcp","implemented","Telegram/Slack formátum, hosszú üzenet split"],
  ["marveen-147-kepkezeles-csatornan","Képkezelés csatornán","Csatornák és üzenetküldés","mcp","implemented-core","kép resize hook Telegram/Slack/Discord"],
  ["marveen-148-companion-recipients","Companion recipients","Csatornák és üzenetküldés","mcp","implemented-core","társ címzettek API"],
  ["marveen-149-owner-chat-alert-relay","Owner chat/alert relay","Csatornák és üzenetküldés","mcp","implemented","gazda értesítések, alert formátum, routine alert"],
  ["marveen-150-ertesitesi-rendszer","Értesítési rendszer","Csatornák és üzenetküldés","mcp","implemented","Telegram/Slack/Gromzo értesítés, fallback"],
  ["marveen-151-agensek-kozti-uzenetsor","Ágensek közti üzenetsor","Inter-agent kommunikáció, parancsok","skill","implemented","ágensek delegálnak egymásnak DB üzenetsoron"],
  ["marveen-152-agent-msg-cli","Agent-msg CLI","Inter-agent kommunikáció, parancsok","skill","implemented-core","üzenet küldés/lekérés/inbox parancssorból"],
  ["marveen-153-uzenet-utvalaszto","Üzenet-útválasztó","Inter-agent kommunikáció, parancsok","skill","implemented-core","üzenet irányítás, ablak, prioritás, seen-sweep"],
  ["marveen-154-batch-inject","Batch inject","Inter-agent kommunikáció, parancsok","skill","implemented-core","több üzenet egyben beadása ágensnek"],
  ["marveen-155-mid-turn-parancsok","Mid-turn parancsok","Inter-agent kommunikáció, parancsok","skill","implemented-core","futó kör közbeni parancsok"],
  ["marveen-156-urgent-uzenet-device-key-jel","Urgent üzenet device-key-jel","Inter-agent kommunikáció, parancsok","skill","prepared-gated","busy pane-be író sürgős sor, csak engedélyezett eszközkulcs"],
  ["marveen-157-system-sender-id-k","System sender ID-k","Inter-agent kommunikáció, parancsok","skill","implemented-core","SYSTEM_SENDER_IDS külső rendszer feladók"],
  ["marveen-158-sender-role-gate","Sender-role gate","Inter-agent kommunikáció, parancsok","skill","implemented-core","feladó szerep ellenőrzés"],
  ["marveen-159-homoglyph-vedelem","Homoglyph védelem","Inter-agent kommunikáció, parancsok","skill","implemented-core","hasonló kinézetű karakterekkel történő megszemélyesítés észlelése"],
  ["marveen-160-inbound-signature-log","Inbound signature log","Inter-agent kommunikáció, parancsok","skill","implemented-core","bejövő üzenet aláírás napló"],
  ["marveen-161-slash-parancs-regiszter","Slash parancs regiszter","Inter-agent kommunikáció, parancsok","skill","implemented","/help és Telegram menü generálása, read/write/planned típus"],
  ["marveen-162-status-parancs","/status parancs","Inter-agent kommunikáció, parancsok","skill","implemented","rendszer+Anthropic állapot modellkör nélkül"],
  ["marveen-163-model-parancs","/model parancs","Inter-agent kommunikáció, parancsok","skill","implemented","modell állapot, details, váltás, effort"],
  ["marveen-164-context-clear-new-clear","/context clear, /new, /clear","Inter-agent kommunikáció, parancsok","skill","implemented","kontextus/session ürítés"],
  ["marveen-165-queue-runs-jobs","/queue, /runs, /jobs","Inter-agent kommunikáció, parancsok","skill","implemented","sor, futások, ütemezett feladatok listája"],
  ["marveen-166-board-parancs","/board parancs","Inter-agent kommunikáció, parancsok","skill","implemented","kanban állapot parancsból, státusz aliasok p/w stb."],
  ["marveen-167-approvals-parancs","/approvals parancs","Inter-agent kommunikáció, parancsok","skill","implemented","jóváhagyások listája"],
  ["marveen-168-usage-parancs","/usage parancs","Inter-agent kommunikáció, parancsok","skill","implemented","tokenhasználat napra"],
  ["marveen-169-stop-indok","/stop <indok>","Inter-agent kommunikáció, parancsok","skill","implemented-core","flotta fagyasztás parancsból (fleet-freeze alias)"],
  ["marveen-170-options-discord","/options (Discord)","Inter-agent kommunikáció, parancsok","skill","prepared-gated","Discord opciók szövege"],
  ["marveen-171-egyedi-parancsok","Egyedi parancsok","Inter-agent kommunikáció, parancsok","skill","implemented-core","gazda által definiált parancsok, import/export, validáció"],
  ["marveen-172-command-dispatch-api","Command dispatch API","Inter-agent kommunikáció, parancsok","skill","implemented-core","hook -> POST /api/commands/dispatch, menu, turn-ended"],
  ["marveen-173-approval-consume-cli","Approval consume CLI","Inter-agent kommunikáció, parancsok","skill","implemented-core","jóváhagyás felhasználása parancssorból"],
  ["marveen-174-igeret-rendszer","Ígéret-rendszer","Inter-agent kommunikáció, parancsok","skill","implemented-core","ígéretek nyilvántartása, runner, stale nudge"],
  ["marveen-175-nyitott-kerdesek-kezelese","Nyitott kérdések kezelése","Inter-agent kommunikáció, parancsok","skill","implemented-core","nyitott kérdések követése"],
  ["marveen-176-kanban-tabla","Kanban tábla","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented","planned/in_progress/testing/waiting/done oszlopok"],
  ["marveen-177-kanban-kartya-crud","Kanban kártya CRUD","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented","létrehozás, szerkesztés, mozgatás, törlés, komment"],
  ["marveen-178-ai-auto-breakdown","AI auto-breakdown","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","kártya LLM-es részfeladat-bontása, részfeladat beágyazás"],
  ["marveen-179-swimlane-savos-nezet","Swimlane (sávos nézet)","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","csoportosítás felelős/prioritás szerint, alapértelmezés+szín"],
  ["marveen-180-wip-limit","WIP limit","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","oszloponkénti limit, warn százalék és színek"],
  ["marveen-181-kartya-oregedes-jelzes","Kártya-öregedés jelzés","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","beakadt kártya jelzés warn/caution/critical küszöbökkel"],
  ["marveen-182-kanban-kiosztas-dispatch","Kanban kiosztás (dispatch)","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","kártya ágenshez rendelése/indítása, claim lock, skip lista"],
  ["marveen-183-kanban-blockerek","Kanban blockerek","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","kártya függőségek, ciklusvédelem, unblock"],
  ["marveen-184-cimkek","Címkék","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented","címke CRUD, színpaletta, kártyához rendelés"],
  ["marveen-185-kanban-projektek","Kanban projektek","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented","projekt összesítő, leírás"],
  ["marveen-186-archivalt-kartyak","Archivált kártyák","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","done archiválás napok után, max sor, visszaállítás"],
  ["marveen-187-kanban-summary-heartbeat-summary","Kanban summary/heartbeat-summary","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented","összesítők heartbeathez és dashboardra"],
  ["marveen-188-board-api-report","Board API/report","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented","due_today/overdue/in_progress/waiting/planned jelentés"],
  ["marveen-189-board-access","Board access","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","tábla hozzáférés szabályozás"],
  ["marveen-190-kanban-write-gate","Kanban write gate","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","kártyaírás ellenőrző hook"],
  ["marveen-191-kartya-ertesites-script","Kartya értesítés script","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","kártya esemény értesítés"],
  ["marveen-192-kanban-audit-seed-feladat","Kanban audit seed feladat","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","napi 4x audit ütemezve"],
  ["marveen-193-otletdoboz-ideabox","Ötletdoboz (Ideabox)","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented","ötlet rögzítés, kategória, státusz napló, komment, melléklet"],
  ["marveen-194-idea-breakdown","Idea breakdown","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","ötletből részfeladatok, max subtask, stale napok"],
  ["marveen-195-csapatjegyzetek","Csapatjegyzetek","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented","csapat jegyzetek API"],
  ["marveen-196-kutatasi-feladatok","Kutatási feladatok","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","kutatási munka nyilvántartás"],
  ["marveen-197-review-action","Review action","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","review művelet API"],
  ["marveen-198-pr-ledger","PR ledger","Kanban, board, projektek, ötletek, jegyzetek","skill","implemented-core","pull request nyilvántartás gyűjtés+API"],
  ["marveen-199-github-pr-monitor","GitHub PR monitor","Kanban, board, projektek, ötletek, jegyzetek","skill","prepared-gated","PR figyelés script"],
  ["marveen-200-haromszintu-memoria","Háromszintű memória","Memória, napló, dream, intel","skill","implemented","hot/warm/cold + shared tier ágensenként"],
  ["marveen-201-hibrid-kereses","Hibrid keresés","Memória, napló, dream, intel","skill","implemented","FTS5 full-text + vektor, RRF fúzió súlyokkal"],
  ["marveen-202-fontossag-csokkenes-decay","Fontosság-csökkenés (decay)","Memória, napló, dream, intel","skill","implemented-core","régi memóriák halványulása törlés nélkül, ütemezés"],
  ["marveen-203-memoria-crud-import-stats","Memória CRUD/import/stats","Memória, napló, dream, intel","skill","implemented","mentés, szerkesztés, törlés, retract, import, backfill"],
  ["marveen-204-memoria-verziok-supersede","Memória verziók/supersede","Memória, napló, dream, intel","skill","implemented-core","verziótörténet, felülírás lánc"],
  ["marveen-205-memoria-dedup-boundary","Memória dedup/boundary","Memória, napló, dream, intel","skill","implemented-core","duplikátum szűrés, ágens határok"],
  ["marveen-206-memoria-hasznalat-kovetes","Memória használat követés","Memória, napló, dream, intel","skill","implemented-core","memory_uses, touch, statisztika"],
  ["marveen-207-memoria-graf-nezet","Memória gráf nézet","Memória, napló, dream, intel","skill","implemented-core","kapcsolatok vizualizáció dashboardon"],
  ["marveen-208-precompact-mentes","PreCompact mentés","Memória, napló, dream, intel","skill","implemented-core","kontextus tömörítés előtt fontos döntések mentése"],
  ["marveen-209-memoria-frontmatter-gate","Memória frontmatter gate","Memória, napló, dream, intel","skill","implemented-core","memóriafájl formátum ellenőrzés hookok"],
  ["marveen-210-memoria-index-link-audit","Memória index/link audit","Memória, napló, dream, intel","skill","implemented-core","index és link ellenőrzés"],
  ["marveen-211-memoria-tartalom-szuro","Memória tartalom szűrő","Memória, napló, dream, intel","skill","implemented-core","strict commands szűrő beállítás"],
  ["marveen-212-napi-naplo","Napi napló","Memória, napló, dream, intel","skill","implemented","napi bejegyzés, dátum lista, backfill memóriákból"],
  ["marveen-213-visszakereses-recall","Visszakeresés (recall)","Memória, napló, dream, intel","skill","implemented-core","dátumtartomány és keresés múltbeli naplókban"],
  ["marveen-214-beszelgetes-naplo","Beszélgetés-napló","Memória, napló, dream, intel","skill","implemented","beszélgetés napló, retention"],
  ["marveen-215-alom-motor-dream","Álom-motor (dream)","Memória, napló, dream, intel","skill","implemented","éjszakai tudáskonszolidáció 02:07, reggeli prioritások"],
  ["marveen-216-memoria-heartbeat","Memória heartbeat","Memória, napló, dream, intel","skill","implemented-core","15 percenkénti memória ellenőrzés precheckkel"],
  ["marveen-217-memoria-konzisztencia","Memória konzisztencia","Memória, napló, dream, intel","skill","implemented-core","memória vs szabályfájlok összevetése (egyszeri/ütemezett)"],
  ["marveen-218-intel-registry","Intel registry","Memória, napló, dream, intel","skill","implemented-core","óránkénti gyűjtő + napi brief, tény-életciklus, dedup"],
  ["marveen-219-reggeli-napindito","Reggeli napindító","Memória, napló, dream, intel","skill","implemented","07:30 napi indító feladat"],
  ["marveen-220-nap-zaro","Nap-záró","Memória, napló, dream, intel","skill","implemented","21:47 napi zárás, catch-up ablak"],
  ["marveen-221-ledger-live-drain","Ledger live drain","Memória, napló, dream, intel","skill","implemented-core","2 percenkénti ledger ürítés precheckkel"],
  ["marveen-222-conversation-continuity","Conversation continuity","Memória, napló, dream, intel","skill","implemented-core","beszélgetés folytonosság újraindítás után"],
  ["marveen-223-cron-utemezo","Cron ütemező","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented","cron kifejezés, következő futás számítás cron-parserrel"],
  ["marveen-224-utemezett-feladatok-crud","Ütemezett feladatok CRUD","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented","lista, létrehozás, szerkesztés, pause/resume, törlés"],
  ["marveen-225-task-tipusok","Task típusok","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented","task/heartbeat/command/dream-engine típusok"],
  ["marveen-226-schedule-runner","Schedule runner","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented","futás, skipIfBusy, preCheck, timeout, failThreshold, catch-up"],
  ["marveen-227-schedule-registry","Schedule registry","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","DB nyilvántartás, drift scan, átírás CLI"],
  ["marveen-228-task-run-history","Task run history","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented","futási előzmények, last-run"],
  ["marveen-229-pending-retry","Pending retry","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","sikertelen kézbesítés újrapróbálása"],
  ["marveen-230-utemezett-kezbesitesi-csatorna","Ütemezett kézbesítési csatorna","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","SCHEDULED_DELIVERY_CHANNEL provider:chat formátum"],
  ["marveen-231-schedule-change-approval","Schedule change approval","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","ütemezés módosítás jóváhagyással, spec/detail"],
  ["marveen-232-prompt-expand","Prompt expand","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","ütemezett prompt/kérdések kibontása API"],
  ["marveen-233-heartbeat-monitor","Heartbeat monitor","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented","csendes háttérellenőrzés: naptár, email, kanban; csak fontosnál szól"],
  ["marveen-234-heartbeat-idoablak-kalendar","Heartbeat időablak/kalendár","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","start/end óra, kalendár fiók/ID, mail check parancs"],
  ["marveen-235-fokozatos-autonomia","Fokozatos autonómia","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","kategóriánként jelez/javasol/autonóm (1/2/3)"],
  ["marveen-236-hatterfeladatok","Háttérfeladatok","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented","leválasztott hosszú feladatok, értesítés, orphan kezelés"],
  ["marveen-237-heavy-job-gate","Heavy-job gate","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","egyszerre egy nehéz feladat, memória padló, cgroup keret, Linux opt-in"],
  ["marveen-238-idle-agent-round","Idle-agent round","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","tétlen ágens kör 5 percenként, alapból KI"],
  ["marveen-239-folyamatos-ellenorzes-sablon","Folyamatos ellenőrzés sablon","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","30 percenkénti heartbeat sablon, alapból KI"],
  ["marveen-240-usage-collect-feladat","Usage-collect feladat","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","15 percenkénti kvóta pillanatkép, alapból KI"],
  ["marveen-241-auto-update-seed-feladat","Auto-update seed feladat","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","heti frissítés, csak AUTO_UPDATE_ENABLED=1 esetén"],
  ["marveen-242-bumblebee-hygiene-scan","Bumblebee hygiene scan","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","heti biztonsági higiénia scan threat-intel listákkal"],
  ["marveen-243-post-rollback-diagnose","Post-rollback diagnose","Ütemezés, heartbeat, háttérfeladat, autonómia","skill","implemented-core","frissítés rollback utáni diagnózis gombbal, nem cron"],
  ["marveen-244-skill-rendszer","Skill rendszer","Skillek, pluginok, MCP, CLI eszközök","skill","implemented","újrahasználható képességek, progressive disclosure 3 szint"],
  ["marveen-245-skill-factory-ontanulas","Skill-factory öntanulás","Skillek, pluginok, MCP, CLI eszközök","skill","implemented-core","komplex feladat/hiba után skill írás és patch"],
  ["marveen-246-skill-crud-import-export","Skill CRUD/import/export","Skillek, pluginok, MCP, CLI eszközök","skill","implemented","lista, local, export/import, propose"],
  ["marveen-247-skill-pending-jovahagyas","Skill pending jóváhagyás","Skillek, pluginok, MCP, CLI eszközök","skill","implemented","javasolt skillek jóváhagyása, batch approve"],
  ["marveen-248-skill-karanten","Skill karantén","Skillek, pluginok, MCP, CLI eszközök","skill","implemented-core","karantén kapcsoló új skillekre"],
  ["marveen-249-skill-usage-statisztika","Skill usage statisztika","Skillek, pluginok, MCP, CLI eszközök","skill","implemented","használat rögzítés és statisztika"],
  ["marveen-250-skill-cli","Skill CLI","Skillek, pluginok, MCP, CLI eszközök","skill","implemented-core","skill kezelés parancssorból, lint, index, leírás"],
  ["marveen-251-skill-atvizsgalas","Skill átvizsgálás","Skillek, pluginok, MCP, CLI eszközök","skill","implemented-core","skill biztonsági átvizsgálás"],
  ["marveen-252-seed-skillek-terjesztese","Seed skillek terjesztése","Skillek, pluginok, MCP, CLI eszközök","skill","implemented","idempotens seed, testreszabás megőrzése"],
  ["marveen-253-seed-skill-ai-fleet-project-execution","Seed skill: ai-fleet-project-execution","Skillek, pluginok, MCP, CLI eszközök","skill","implemented-core","flotta projekt végrehajtás"],
  ["marveen-254-seed-skill-approval-request-handling","Seed skill: approval-request-handling","Skillek, pluginok, MCP, CLI eszközök","skill","implemented-core","jóváhagyás kérési folyamat"],
  ["marveen-255-seed-skill-bridge-szolgaltatas-lapok","Seed skill: bridge-szolgaltatas-lapok","Skillek, pluginok, MCP, CLI eszközök","skill","prepared-gated","Bridge szolgáltatás lapok"],
  ["marveen-256-seed-skill-fleet-helper","Seed skill: fleet-helper","Skillek, pluginok, MCP, CLI eszközök","skill","implemented-core","flotta segéd scriptek, mail triage"],
  ["marveen-257-seed-skill-fleet-hygiene","Seed skill: fleet-hygiene","Skillek, pluginok, MCP, CLI eszközök","skill","implemented-core","flotta higiénia"],
  ["marveen-258-seed-skill-github-pr-rebase-merge","Seed skill: github-pr-rebase-merge","Skillek, pluginok, MCP, CLI eszközök","skill","prepared-gated","PR rebase/merge folyamat"],
  ["marveen-259-seed-skill-handoff","Seed skill: handoff","Skillek, pluginok, MCP, CLI eszközök","skill","implemented-core","átadás másik ágensnek/sessionnek"],
  ["marveen-260-seed-skill-retrospective","Seed skill: retrospective","Skillek, pluginok, MCP, CLI eszközök","skill","implemented-core","retrospektív tanulás"],
  ["marveen-261-seed-skill-skill-management","Seed skill: skill-management","Skillek, pluginok, MCP, CLI eszközök","skill","implemented-core","skill életciklus kezelés"],
  ["marveen-262-kulso-skill-katalogus","Külső skill katalógus","Skillek, pluginok, MCP, CLI eszközök","skill","prepared-gated","külső skillek forrása/kezelése"],
  ["marveen-263-plugin-agent-state-observer","Plugin: agent-state-observer","Skillek, pluginok, MCP, CLI eszközök","mcp","implemented-core","ágens állapot megfigyelő hook plugin"],
  ["marveen-264-plugin-telegram-reaction","Plugin: telegram-reaction","Skillek, pluginok, MCP, CLI eszközök","mcp","prepared-gated","Telegram reakció hook plugin"],
  ["marveen-265-plugin-worksource","Plugin: worksource","Skillek, pluginok, MCP, CLI eszközök","mcp","prepared-gated","munkaforrás MCP-szerű szerver + verify"],
  ["marveen-266-mcp-connector-kezeles","MCP connector kezelés","Skillek, pluginok, MCP, CLI eszközök","mcp","implemented","MCP szerverek telepítése/állapota/frissítése dashboardról"],
  ["marveen-267-mcp-orokles-agensekre","MCP öröklés ágensekre","Skillek, pluginok, MCP, CLI eszközök","mcp","implemented-core","AGENT_INHERITED_MCP_SERVERS, inline MCP parancs"],
  ["marveen-268-mcp-lista-csatorna-plugin","MCP lista csatorna plugin","Skillek, pluginok, MCP, CLI eszközök","mcp","implemented-core","/mcp lista kezelés dokumentálva"],
  ["marveen-269-printing-press-cli-generalas","Printing-Press CLI generálás","Skillek, pluginok, MCP, CLI eszközök","mcp","implemented-core","API nélküli oldalakhoz agent-natív CLI"],
  ["marveen-270-skool-cli","Skool CLI","Skillek, pluginok, MCP, CLI eszközök","mcp","prepared-gated","közösségi platform parancssorból"],
  ["marveen-271-cli-leltar","CLI leltár","Skillek, pluginok, MCP, CLI eszközök","mcp","implemented-core","manifest alapú CLI leltár, bináris leíró futtatás gazda-jóváhagyással"],
  ["marveen-272-nyilt-forrasu-leltar","Nyílt forrású leltár","Skillek, pluginok, MCP, CLI eszközök","mcp","implemented-core","nyílt forrású projektek leltára"],
  ["marveen-273-gitnexus-integracio","GitNexus integráció","Skillek, pluginok, MCP, CLI eszközök","mcp","prepared-gated","kódgráf eszköz telepítés/auto-rebuild"],
  ["marveen-274-google-drive-mcp","Google Drive MCP","Külső integrációk","mcp","implemented-core","fájlkezelés, megosztás (katalógus)"],
  ["marveen-275-gmail-mcp","Gmail MCP","Külső integrációk","mcp","implemented-core","email küldés/olvasás/keresés/címke/szűrő"],
  ["marveen-276-gmail-v2-fork-mcp","Gmail v2 fork MCP","Külső integrációk","mcp","prepared-gated","vendorolt fork, v2_ tool prefix, párhuzamos próba"],
  ["marveen-277-google-calendar-mcp","Google Calendar MCP","Külső integrációk","mcp","implemented-core","események, meghívók"],
  ["marveen-278-notion-mcp","Notion MCP","Külső integrációk","mcp","prepared-gated","oldalak, adatbázisok, kommentek (remote)"],
  ["marveen-279-slack-mcp","Slack MCP","Külső integrációk","mcp","prepared-gated","üzenetek, csatornák, canvas (remote)"],
  ["marveen-280-brave-search-mcp","Brave Search MCP","Külső integrációk","mcp","prepared-gated","webes keresés API kulccsal"],
  ["marveen-281-filesystem-mcp","Filesystem MCP","Külső integrációk","mcp","implemented","fájlrendszer műveletek"],
  ["marveen-282-github-mcp","GitHub MCP","Külső integrációk","mcp","implemented-core","repók, issue-k, PR-ek"],
  ["marveen-283-fal-ai-mcp","Fal.ai MCP","Külső integrációk","mcp","prepared-gated","kép/videó generálás, háttér eltávolítás"],
  ["marveen-284-billingo-mcp","Billingo MCP","Külső integrációk","mcp","prepared-gated","magyar számlázás"],
  ["marveen-285-wise-mcp","Wise MCP","Külső integrációk","mcp","prepared-gated","átutalás, árfolyam, egyenleg"],
  ["marveen-286-elevenlabs-mcp","ElevenLabs MCP","Külső integrációk","mcp","prepared-gated","TTS, hangklónozás, effektek"],
  ["marveen-287-fireflies-mcp","Fireflies MCP","Külső integrációk","mcp","prepared-gated","meeting átiratok (katalógus)"],
  ["marveen-288-playwright-mcp","Playwright MCP","Külső integrációk","mcp","implemented","böngészővezérlés"],
  ["marveen-289-connectors-hu-atjaro","connectors.hu átjáró","Külső integrációk","mcp","prepared-gated","NAV, Billingo, Wise, fal.ai MCP-n, token env"],
  ["marveen-290-google-consent-egy-jovahagyas","Google consent egy jóváhagyás","Külső integrációk","mcp","implemented-core","egy refresh token Gmail/Calendar/Drive fogyasztóknak"],
  ["marveen-291-google-api-scriptek","Google API scriptek","Külső integrációk","mcp","implemented-core","gdocs/gdrive, service account Calendar/Drive"],
  ["marveen-292-microsoft-graph-mail","Microsoft Graph mail","Külső integrációk","mcp","prepared-gated","mail olvasás/küldés, delta szinkron"],
  ["marveen-293-microsoft-graph-calendar-files","Microsoft Graph calendar/files","Külső integrációk","mcp","prepared-gated","naptár és fájlok, office konvertálás"],
  ["marveen-294-meta-graph-olvaso","Meta Graph olvasó","Külső integrációk","mcp","prepared-gated","csak GET Facebook/Instagram, token store-ból, pause fájl"],
  ["marveen-295-github-repo-integracio-dashboardrol","GitHub repo integráció dashboardról","Külső integrációk","mcp","implemented-core","repo telepítés, env vault kötéssel, script-futtatási választás"],
  ["marveen-296-sms-kuldes-seeme","SMS küldés (SeeMe)","Külső integrációk","mcp","prepared-gated","SMS script"],
  ["marveen-297-supabase-lekerdezes-log","Supabase lekérdezés/log","Külső integrációk","mcp","prepared-gated","supabase-q és logs scriptek"],
  ["marveen-298-garmin-run-gate","Garmin run gate","Külső integrációk","mcp","prepared-gated","Garmin futás adat kapu"],
  ["marveen-299-mio-feed-post","Mio feed post","Külső integrációk","mcp","prepared-gated","feed posztolás script"],
  ["marveen-300-youtube-ingest","YouTube ingest","Külső integrációk","mcp","implemented-core","yt-dlp alapú videó ingest/olvasás, YT_DLP_INGEST_ONLY"],
  ["marveen-301-fetch-budget","Fetch budget","Külső integrációk","mcp","implemented-core","lekérdezési költségkeret script"],
  ["marveen-302-uptime-monitor","Uptime monitor","Külső integrációk","mcp","implemented-core","célpontok figyelése, systemd timer"],
  ["marveen-303-anthropic-status","Anthropic status","Külső integrációk","mcp","implemented-core","status.claude.com lekérdezés /status-ba"],
  ["marveen-304-vault-titkositas","Vault titkosítás","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented","AES-256-GCM, master key Keychain/fájl fallback"],
  ["marveen-305-vault-referenciak","Vault referenciák","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented",".mcp.json-ban vault:SECRET_ID, plaintext nélkül"],
  ["marveen-306-vault-kereses-import-scan-sync","Vault keresés/import/scan/sync","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","plaintext kulcsok felderítése és importálása"],
  ["marveen-307-vault-hozzaferes-szabalyozas-acl","Vault hozzáférés-szabályozás (ACL)","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","hozzáférés szabályozás módok ágensenként"],
  ["marveen-308-vault-program-login","Vault program login","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","prepared-gated","programozott bejelentkezés vaultból"],
  ["marveen-309-vault-web-logins","Vault web logins","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","prepared-gated","webes bejelentkezések tárolása/kitöltése"],
  ["marveen-310-vault-ssh-szerverek-kulcsok","Vault SSH szerverek/kulcsok","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","prepared-gated","SSH szerver és kulcs nyilvántartás, import"],
  ["marveen-311-vault-env-wrapper-headers-helper","Vault env wrapper/headers helper","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","titok env-be/fejlécbe adása futáskor"],
  ["marveen-312-vault-resolve-cli","Vault resolve CLI","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","titok feloldás parancssorból"],
  ["marveen-313-jovahagyasi-rendszer","Jóváhagyási rendszer","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented","approval sor, események, envelope, lejárat/megújítás"],
  ["marveen-314-jovahagyas-telegramon","Jóváhagyás Telegramon","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","prepared-gated","bot, owner ID, posztok állapota"],
  ["marveen-315-jovahagyas-slacken","Jóváhagyás Slacken","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","prepared-gated","reakciók/válaszok jóváhagyásként"],
  ["marveen-316-jovahagyas-teams-kartyan","Jóváhagyás Teams kártyán","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","prepared-gated","Adaptive Card akciók"],
  ["marveen-317-jovahagyas-gromzon","Jóváhagyás Gromzón","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","prepared-gated","Gromzo poszt alapú jóváhagyás"],
  ["marveen-318-internal-approvals-mod","Internal approvals mód","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","INTERNAL_APPROVALS=log belső jóváhagyás naplózással"],
  ["marveen-319-approver-szerepkor-scope","Approver szerepkör/scope","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","jóváhagyó felhasználók hatókörrel"],
  ["marveen-320-setting-change-approval","Setting change approval","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","beállítás módosítás jóváhagyással"],
  ["marveen-321-drive-folder-allow-approval","Drive folder allow approval","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","prepared-gated","Drive mappa engedély jóváhagyással"],
  ["marveen-322-permission-change-spec","Permission change spec","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","engedély módosítás specifikáció"],
  ["marveen-323-bash-sandbox-agensenkent","Bash sandbox ágensenként","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented","Claude sandbox, egress host allowlist + helyi hálózat"],
  ["marveen-324-egress-gate-drift-scan","Egress gate/drift scan","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","kimenő forgalom kapu és drift ellenőrzés"],
  ["marveen-325-rombolo-parancs-kapu","Romboló parancs kapu","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented","romboló parancsok kapuja"],
  ["marveen-326-hitelesitoadat-kapu","Hitelesítőadat kapu","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented","hitelesítő adatok kiszivárgásának kapuja"],
  ["marveen-327-titok-kapu","Titok kapu","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented","titok commit/kiküldés elleni kapu, CI workflow"],
  ["marveen-328-szemelyesadat-pii-kapu","Személyesadat (PII) kapu","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","személyes adat kapu"],
  ["marveen-329-email-kuldesi-kapu","Email küldési kapu","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","email küldés jóváhagyási kapu"],
  ["marveen-330-calendar-invite-gate","Calendar invite gate","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","naptármeghívó kapu"],
  ["marveen-331-google-cli-gate","Google CLI gate","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","Google CLI hívások kapuja"],
  ["marveen-332-db-write-gate","DB write gate","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","közvetlen DB írás kapuja"],
  ["marveen-333-download-exec-gate","Download-exec gate","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","letöltött kód futtatásának kapuja"],
  ["marveen-334-provenance-digest-gate","Provenance/digest gate","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","forrás-eredet és összefoglaló kapu"],
  ["marveen-335-recipient-ledger-gate","Recipient ledger gate","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","címzett nyilvántartás emailhez"],
  ["marveen-336-second-reviewer-gate","Second reviewer gate","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","második ellenőrző kapu"],
  ["marveen-337-review-gate-pre-pr","Review gate (pre-PR)","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","PR előtti review kapu, reviewer/trace szó"],
  ["marveen-338-commit-identity-gate","Commit identity gate","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","commit identitás ellenőrzés"],
  ["marveen-339-git-guard-prod-tree-guard","Git guard / prod tree guard","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","git művelet és prod fa védelme"],
  ["marveen-340-readonly-repo-gate","Readonly repo gate","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","csak olvasható repó kikényszerítés"],
  ["marveen-341-npm-symlink-gate","NPM symlink gate","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","npm symlink támadás elleni kapu"],
  ["marveen-342-browser-content-notice","Browser content notice","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","böngésző tartalom figyelmeztetés (injection védelem)"],
  ["marveen-343-prompt-biztonsag-rejtett-prompt","Prompt biztonság / rejtett prompt","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented","rejtett prompt kezelés, sanitize"],
  ["marveen-344-hook-fail-closed-metadata","Hook fail-closed/metadata","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","hook hibák zárt kezelése, metadata oldalfájl, CI ellenőrzés"],
  ["marveen-345-hook-failure-report","Hook failure report","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","hook hibák listázása CLI"],
  ["marveen-346-security-hardening","Security hardening","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","keményítési leírás és beállítások"],
  ["marveen-347-csrf-origin-vedelem","CSRF/origin védelem","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented","dashboard kérések eredet ellenőrzése"],
  ["marveen-348-bejelentkezes-korlatozas","Bejelentkezés-korlátozás","Vault, biztonság, jóváhagyások, kapuk (gate-ek)","skill","implemented-core","bejelentkezési próbálkozások korlátozása"],
  ["marveen-349-dashboard-token-auth","Dashboard token auth","Auth, felhasználók, távoli elérés, föderáció, support","skill","implemented","Bearer token minden /api hívásra, store/.dashboard-token"],
  ["marveen-350-dashboard-felhasznalok","Dashboard felhasználók","Auth, felhasználók, távoli elérés, föderáció, support","skill","implemented-core","add/remove/list, jelszó, hozzáférés"],
  ["marveen-351-totp-ketfaktoros-hitelesites","TOTP kétfaktoros hitelesítés","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","setup/enable/disable, login totp"],
  ["marveen-352-session-kezeles","Session kezelés","Auth, felhasználók, távoli elérés, föderáció, support","skill","implemented","bejelentkezések listája, logout, logout-all"],
  ["marveen-353-jelszo-reset-kod","Jelszó reset kód","Auth, felhasználók, távoli elérés, föderáció, support","skill","implemented-core","reset request/complete, értesítés gazdának"],
  ["marveen-354-security-reset-panikgomb","security:reset pánikgomb","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","HTTP-független vészreset CLI, eszközkulcs visszavonás"],
  ["marveen-355-eszkozkulcsok","Eszközkulcsok","Auth, felhasználók, távoli elérés, föderáció, support","skill","implemented-core","eszközkulcsok, scope-ok, visszavonás"],
  ["marveen-356-bridge-device-key-cli","Bridge device key CLI","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","Bridge eszközkulcs generálás"],
  ["marveen-357-remote-enroll-ssh","Remote enroll (SSH)","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","korlátozott authorized_keys, port-forward csak 3420-ra, bundle"],
  ["marveen-358-bridge-service-ports","Bridge service ports","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","Bridge szolgáltatás portok API, min/max korlát"],
  ["marveen-359-bridge-regisztracio-enroll-api","Bridge regisztráció (enroll) API","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","biztonsági bridge regisztráció"],
  ["marveen-360-public-access-lan-lock","Public access / LAN lock","Auth, felhasználók, távoli elérés, föderáció, support","skill","implemented-core","nyilvános elérés és kolléga LAN zárolás"],
  ["marveen-361-colleague-fiokok","Colleague fiókok","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","kolléga fiók CLI, session, saját vault"],
  ["marveen-362-operator-hozzaferes","Operator hozzáférés","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","operátor fiók, gate, health facts"],
  ["marveen-363-tamogatasi-hozzaferes","Támogatási hozzáférés","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","támogatási hozzáférés enable/disable, consent, token, SSH"],
  ["marveen-364-support-standby","Support standby","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","készenléti támogatási mód, enable CLI, lock"],
  ["marveen-365-support-kit","Support kit","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","támogatási csomag telepítés/források, hash ellenőrzés"],
  ["marveen-366-support-mail","Support mail","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","támogatási levelezés olvasás/küldés/entitlement"],
  ["marveen-367-support-password-gate","Support password gate","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","támogatási jelszó kapu"],
  ["marveen-368-foderacio","Föderáció","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","több Marveen összekötése HTTPS híddal, per-társ token, opt-in fail-closed"],
  ["marveen-369-foderacios-cimzes","Föderációs címzés","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","teodor/backend-dev rendszer-minősített címzés"],
  ["marveen-370-foderacios-capability-routing","Föderációs capability routing","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","képesség-alapú auto-routing LLM katalógussal, auto-drain, rollback"],
  ["marveen-371-foderacios-onboarding-poller","Föderációs onboarding/poller","Auth, felhasználók, távoli elérés, föderáció, support","skill","prepared-gated","társ felkészítés, poller, outbound scrub"],
  ["marveen-372-desktop-lock","Desktop lock","Auth, felhasználók, távoli elérés, föderáció, support","skill","implemented-core","asztal zárolás API/állapot"],
  ["marveen-373-ssh-tmux","SSH tmux","Auth, felhasználók, távoli elérés, föderáció, support","skill","needs-hardware","távoli tmux elérés SSH-n"],
  ["marveen-374-sshd-streamlocal-statusz","SSHD streamlocal státusz","Auth, felhasználók, távoli elérés, föderáció, support","skill","needs-hardware","sshd beállítás ellenőrzés CLI"],
  ["marveen-375-hang-stt-tts-agensenkent","Hang STT/TTS ágensenként","Hang, videó, böngésző, PDF","skill","implemented","helyi beszédfelismerés és felolvasás Telegramon, mód ágensenként"],
  ["marveen-376-whisper-beallitas","Whisper beállítás","Hang, videó, böngésző, PDF","skill","needs-hardware","modell, nyelv, eszköz, compute type"],
  ["marveen-377-voice-daemon","Voice daemon","Hang, videó, böngésző, PDF","skill","needs-hardware","hang démon, canary teszt, kiejtési szótár HU"],
  ["marveen-378-voice-install","Voice install","Hang, videó, böngésző, PDF","skill","needs-hardware","hangrendszer telepítése"],
  ["marveen-379-voice-modality-directive","Voice modality/directive","Hang, videó, böngésző, PDF","skill","implemented-core","hang mód váltás, direktíva API"],
  ["marveen-380-voice-action-approval","Voice action approval","Hang, videó, böngésző, PDF","skill","implemented-core","hanggal kezdeményezett művelet jóváhagyása"],
  ["marveen-381-live-voice-provider","Live voice provider","Hang, videó, böngésző, PDF","skill","prepared-gated","ElevenLabs/OpenAI/Gemini élő hang, vault kulcsok, hangválasztás"],
  ["marveen-382-voice-call-script-style","Voice call script/style","Hang, videó, böngésző, PDF","skill","implemented-core","hívás forgatókönyv és stílus"],
  ["marveen-383-hangcsatorna-azonosito","Hangcsatorna azonosító","Hang, videó, böngésző, PDF","skill","implemented-core","VOICE_CHANNEL_ID (alap hanna), ütközésvédelem"],
  ["marveen-384-video-review","Videó-review","Hang, videó, böngésző, PDF","skill","prepared-gated","videó lista/fájl/review/ticket/küldés, root+ágens config"],
  ["marveen-385-pdf-rendereles","PDF renderelés","Hang, videó, böngésző, PDF","skill","implemented-core","PDF renderelés API, méretkorlát"],
  ["marveen-386-agens-bongeszo-playwright","Ágens böngésző (Playwright)","Hang, videó, böngésző, PDF","mcp","implemented","böngésző vezérlés ágensnek, verify teszt"],
  ["marveen-387-browser-content-log","Browser content log","Hang, videó, böngésző, PDF","skill","implemented-core","böngésző tartalom napló méretkorláttal"],
  ["marveen-388-koltsegkeretek-agensenkent","Költségkeretek ágensenként","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented","ágensenkénti havi keret, warning/hard riasztás (nem állít le)"],
  ["marveen-389-cost-ledger-forrasok","Cost ledger/források","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented","költség tételek és források"],
  ["marveen-390-tokenhasznalat-gyujtes","Tokenhasználat gyűjtés","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented","használat rögzítés, collect végpont, retention"],
  ["marveen-391-token-timeline-model-dist-tool-stats","Token timeline/model-dist/tool-stats","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","idősor, modell eloszlás, eszköz statisztika"],
  ["marveen-392-llm-breakdown","LLM breakdown","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","modellhívások bontása"],
  ["marveen-393-heti-koltes","Heti költés","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","weekly spent számítás"],
  ["marveen-394-usage-collect-script","Usage collect script","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","kvóta pillanatkép gyűjtés"],
  ["marveen-395-limit-monitor","Limit monitor","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","limit figyelő script"],
  ["marveen-396-audit-naplo","Audit napló","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented","műveleti napló, retention/max entries"],
  ["marveen-397-eszkozhivas-naplo","Eszközhívás napló","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","eszközhívás napló, analyze/prune"],
  ["marveen-398-otel-spans-traces","OTel spans/traces","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","span nyitás/zárás, trace lista/fa, retention"],
  ["marveen-399-rendszerstatusz","Rendszerstátusz","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented","CPU/memória/disk/ágens állapot formázva"],
  ["marveen-400-event-loop-lag-monitor","Event loop lag monitor","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","eseményhurok késés figyelés"],
  ["marveen-401-host-resource-heartbeat","Host resource heartbeat","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","gazdagép erőforrás heartbeat"],
  ["marveen-402-disk-space-guard-free-watch","Disk space guard/free watch","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","lemezterület őr, riasztás, reap"],
  ["marveen-403-ram-emergency-brake","RAM emergency brake","Költség, token, kvóta, megfigyelhetőség, audit","skill","needs-hardware","memória vészfék systemd egység"],
  ["marveen-404-naploforgatas","Naplóforgatás","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented","napló forgatás"],
  ["marveen-405-store-watcher","Store watcher","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","store fájlok figyelése, kizárási lista"],
  ["marveen-406-config-change-log","Config change log","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","konfiguráció változások naplója"],
  ["marveen-407-action-lookup","Action lookup","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","művelet keresés projektekben"],
  ["marveen-408-dash-audit-scan","Dash audit scan","Költség, token, kvóta, megfigyelhetőség, audit","skill","implemented-core","dashboard audit átvizsgálás"],
  ["marveen-409-frissito-script","Frissítő script","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented","frissítés, restart, health-check, rollback"],
  ["marveen-410-frissites-ellenorzo-statusz","Frissítés-ellenőrző/státusz","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented","frissítés elérhetőség és állapot API"],
  ["marveen-411-cli-update","CLI update","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","Claude/Codex CLI frissítés dashboardról"],
  ["marveen-412-update-preflight-conflict-guard","Update preflight/conflict guard","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","frissítés előellenőrzés, konfliktus kezelés"],
  ["marveen-413-update-rebase-plan-approve","Update rebase plan/approve","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","rebase terv és jóváhagyás"],
  ["marveen-414-auto-update-opt-in","Auto-update opt-in","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented","AUTO_UPDATE_ENABLED kapcsoló"],
  ["marveen-415-upstream-ledger-new","Upstream ledger/new","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","upstream változások nyilvántartása"],
  ["marveen-416-install-drift-repair","Install drift repair","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","telepítési eltérés javítása"],
  ["marveen-417-boot-hook-prune","Boot hook prune","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","indítási hook takarítás"],
  ["marveen-418-hook-sync","Hook sync","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","hookok szinkronizálása"],
  ["marveen-419-koltoztetes-scan-run","Költöztetés scan/run","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","költöztetés másik gépre/flottára"],
  ["marveen-420-main-agent-id-migracio","Main agent ID migráció","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","fő ágens azonosító átnevezés/migráció"],
  ["marveen-421-mentes-backup","Mentés (backup)","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented","mentés készítése, nightly backup, keep darabszám"],
  ["marveen-422-pre-modify-backup","Pre-modify backup","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented","módosítás előtti mentés"],
  ["marveen-423-watchdog-orszem","Watchdog (őrszem)","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","fő watchdog, inbound prober, userbot login"],
  ["marveen-424-host-restart-watchdog","Host restart watchdog","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","gazdagép újraindítás figyelés"],
  ["marveen-425-channel-keepalive-outage","Channel keepalive/outage","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","csatorna életben tartás és kiesés riasztás"],
  ["marveen-426-main-inbox-observer","Main inbox observer","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","fő inbox figyelő systemd timerrel"],
  ["marveen-427-sleep-wake-detector","Sleep/wake detector","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","alvás/ébredés észlelés és helyreállítás"],
  ["marveen-428-reauth-healer-detect","Reauth healer/detect","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","lejárt auth észlelése és gyógyítása"],
  ["marveen-429-channel-mcp-reconnect-healer","Channel MCP reconnect healer","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","MCP újracsatlakozás javítás"],
  ["marveen-430-remote-disk-watch","Remote disk watch","Frissítés, migráció, backup, watchdog, önjavítás","skill","needs-hardware","távoli lemez figyelés"],
  ["marveen-431-wait-for-seged","Wait-for segéd","Frissítés, migráció, backup, watchdog, önjavítás","skill","implemented-core","feltételre várakozás script"],
  ["marveen-432-npm-scriptek","npm scriptek","CLI parancsok, scriptek, hookok, systemd","skill","implemented","build/start/dev/setup/status/hook-failures/remote-enroll/bridge-device-key/dashboard-user/colleague-account/test/typecheck/syntax-check/smoke/skill/browser-verify/test:affected"],
  ["marveen-433-marveen-api-cli-wrapper","Marveen API CLI wrapper","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","API hívás parancssorból tokennel"],
  ["marveen-434-auth-script","Auth script","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","hitelesítés segéd"],
  ["marveen-435-notify-cli","Notify CLI","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","értesítés küldés parancssorból"],
  ["marveen-436-agent-inbox-msg-cli","Agent inbox/msg CLI","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","lásd 6. csoport (alias)"],
  ["marveen-437-skill-cli","Skill CLI","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","lásd 10. csoport (alias)"],
  ["marveen-438-graph-cli-k","Graph CLI-k","CLI parancsok, scriptek, hookok, systemd","skill","prepared-gated","graph-mail/calendar/files/delta parancssorból"],
  ["marveen-439-google-consent-cli","Google consent CLI","CLI parancsok, scriptek, hookok, systemd","skill","prepared-gated","Google jóváhagyás parancssorból"],
  ["marveen-440-credential-gate-cli","Credential gate CLI","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","hitelesítő kapu CLI"],
  ["marveen-441-claude-plan-rotate-check-cli","Claude plan rotate check CLI","CLI parancsok, scriptek, hookok, systemd","skill","prepared-gated","plan rotáció ellenőrzés"],
  ["marveen-442-settings-env-check-cli","Settings env check CLI","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","beállítás/env ellenőrzés"],
  ["marveen-443-schedule-registry-cli","Schedule registry CLI","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","ütemezés nyilvántartás CLI"],
  ["marveen-444-reconnect-cli","Reconnect CLI","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","újracsatlakozás segéd"],
  ["marveen-445-hostinger-router-env-cli","Hostinger router env CLI","CLI parancsok, scriptek, hookok, systemd","skill","prepared-gated","router env beállítás"],
  ["marveen-446-support-standby-cli","Support standby CLI","CLI parancsok, scriptek, hookok, systemd","skill","prepared-gated","támogatási készenlét CLI"],
  ["marveen-447-dashboard-user-cli","Dashboard user CLI","CLI parancsok, scriptek, hookok, systemd","skill","prepared-gated","lásd 13. csoport (alias)"],
  ["marveen-448-colleague-account-cli","Colleague account CLI","CLI parancsok, scriptek, hookok, systemd","skill","prepared-gated","lásd 13. csoport (alias)"],
  ["marveen-449-remote-enroll-cli","Remote enroll CLI","CLI parancsok, scriptek, hookok, systemd","skill","prepared-gated","lásd 13. csoport (alias)"],
  ["marveen-450-hookok-pretooluse","Hookok: PreToolUse","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","eszközhívás előtti kapuk (gate-ek többsége)"],
  ["marveen-451-hookok-posttooluse","Hookok: PostToolUse","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","eszközhívás utáni naplózás/ellenőrzés"],
  ["marveen-452-hookok-userpromptsubmit","Hookok: UserPromptSubmit","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","parancs dispatch, inbox drain"],
  ["marveen-453-hookok-sessionstart-end","Hookok: SessionStart/End","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","session életciklus"],
  ["marveen-454-hookok-stop-subagentstop","Hookok: Stop/SubagentStop","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","kör vége, ledger, progress clear"],
  ["marveen-455-hookok-precompact","Hookok: PreCompact","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","memória mentés tömörítés előtt"],
  ["marveen-456-hook-metadata-switches","Hook metadata/switches","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","hook kikapcsolás env-ből (naplózó igen, kapu nem)"],
  ["marveen-457-extra-hookok","Extra hookok","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","EXTRA_HOOKS_MAIN_AGENT_WRITE, extra hook entries"],
  ["marveen-458-systemd-egysegek","Systemd egységek","CLI parancsok, scriptek, hookok, systemd","skill","needs-hardware","channels, watchdog, disk-guard, hook-load, inbox-observer, uptime, notify@, ram-brake"],
  ["marveen-459-launchd-egysegek","Launchd egységek","CLI parancsok, scriptek, hookok, systemd","skill","needs-hardware","macOS szolgáltatás címkék/unitok"],
  ["marveen-460-git-hook-pre-push","Git hook pre-push","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","review gate push előtt"],
  ["marveen-461-self-pace-gate","Self-pace gate","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","önütemezés kapu"],
  ["marveen-462-guard-run","Guard-run","CLI parancsok, scriptek, hookok, systemd","skill","implemented-core","kapu futtató keret"],
  ["marveen-463-konfiguracio-regiszter","Konfiguráció-regiszter","Konfiguráció, env, feature flag (csoportosítva","skill","implemented","157 regisztrált beállítás kulcs, validáció, alapérték"],
  ["marveen-464-settings-overrides-reteg","Settings overrides réteg","Konfiguráció, env, feature flag (csoportosítva","skill","implemented","config-overrides.json > .env > alapérték; overrides-only biztonsági kulcsok"],
  ["marveen-465-dashboard-settings-fajl","Dashboard settings fájl","Konfiguráció, env, feature flag (csoportosítva","skill","needs-data","GitHub repók, külső projekt útvonalak"],
  ["marveen-466-store-futasideju-fajlok","Store futásidejű fájlok","Konfiguráció, env, feature flag (csoportosítva","skill","needs-data","token, vault, federation, autonomy, desired, auto-restart stb."],
  ["marveen-467-kanban-flagok","Kanban flagok","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","WIP/aging/swimlane/archive/dispatch/claim kulcsok"],
  ["marveen-468-memoria-embedding-flagok","Memória/embedding flagok","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","OLLAMA/EMBED/RRF/vector küszöbök"],
  ["marveen-469-heartbeat-autonomia-flagok","Heartbeat/autonómia flagok","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","időablak, kalendár, agent enabled"],
  ["marveen-470-vault-acl-flagok","Vault/ACL flagok","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","VAULT_ACL_*, VAULT_PROGRAM_LOGIN, VAULT_KEY_STORE"],
  ["marveen-471-csatorna-flagok","Csatorna flagok","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","Telegram topics/reactions/buttons, Discord voice/policy, Slack approval"],
  ["marveen-472-ertesites-flagok","Értesítés flagok","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","NOTIFY_TELEGRAM/SLACK/GROMZO/ROUTINE"],
  ["marveen-473-jovahagyas-flagok","Jóváhagyás flagok","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","AGENT_CREATE_VIA_APPROVAL, INTERNAL_APPROVALS, APPROVAL_*"],
  ["marveen-474-modell-flagok","Modell flagok","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","DEFAULT_AGENT_MODEL, MAIN_AGENT_MODEL, worker modellek, rotáció"],
  ["marveen-475-kvota-flagok","Kvóta flagok","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","QUOTA_GATE_HARD_AT_PERCENT, QUOTA_NOTICE*"],
  ["marveen-476-voice-flagok","Voice flagok","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","VOICE_TRANSCRIBE_INBOUND, whisper, VOICE_LIVE_*"],
  ["marveen-477-retention-flagok","Retention flagok","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","token/conversation/otel/message/tool-log/audit megőrzés"],
  ["marveen-478-biztonsagi-flagok","Biztonsági flagok","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","BASH_SANDBOX_AGENTS, egress allow, disallowed tools, skill quarantine"],
  ["marveen-479-inventory-flagok","Inventory flagok","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","CLI_INVENTORY_DIRS, OSS_INVENTORY_* (alapból üres=ki)"],
  ["marveen-480-branding-identitas-env","Branding/identitás env","Konfiguráció, env, feature flag (csoportosítva","skill","implemented","BOT_NAME, BRAND_NAME, MAIN_AGENT_ID, SERVICE_ID, OWNER_NAME"],
  ["marveen-481-csatorna-token-env","Csatorna token env","Konfiguráció, env, feature flag (csoportosítva","skill","prepared-gated","TELEGRAM_BOT_TOKEN, SLACK_*, DISCORD_*, CHANNEL_PROVIDER"],
  ["marveen-482-auth-env","Auth env","Konfiguráció, env, feature flag (csoportosítva","skill","prepared-gated","CLAUDE_CODE_OAUTH_TOKEN, ANTHROPIC_API_KEY (érték nélkül)"],
  ["marveen-483-web-env","Web env","Konfiguráció, env, feature flag (csoportosítva","skill","implemented","WEB_PORT, WEB_HOST, DASHBOARD_TOKEN, DASHBOARD_PUBLIC_URL"],
  ["marveen-484-feature-flag-jellegu-kapcsolok","Feature flag jellegű kapcsolók","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","AUTO_UPDATE_ENABLED, TELEGRAM_TOPICS_ENABLED, DISCORD_VOICE, CLAUDE_ROTATION_ENABLED stb."],
  ["marveen-485-marveen-env-kornyezet","MARVEEN_ENV / környezet","Konfiguráció, env, feature flag (csoportosítva","skill","implemented-core","környezet jelölés"],
  ["marveen-486-idozona","Időzóna","Konfiguráció, env, feature flag (csoportosítva","skill","implemented","SCHEDULER_TZ, APP_TZ/MARVEEN_TZ (kódban)"],
  ["marveen-487-seed-utemezett-feladatok","Seed ütemezett feladatok","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented","8 seed feladat idempotens terjesztése"],
  ["marveen-488-seed-skillek","Seed skillek","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented","12 seed skill terjesztése"],
  ["marveen-489-seed-config","Seed config","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","autonomy alapkonfiguráció"],
  ["marveen-490-scheduled-tasks-beepitett","Scheduled tasks (beépített)","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented","dream, ledger, memoria, reggeli, usage"],
  ["marveen-491-claude-soul-sablonok-hu-en","CLAUDE/SOUL sablonok HU/EN","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented","ágens utasítás és személyiség sablon"],
  ["marveen-492-settings-sablon","Settings sablon","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","Claude settings hookokkal"],
  ["marveen-493-profil-sablonok","Profil sablonok","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","7 permission profil"],
  ["marveen-494-egress-vendor-hosts-sablon","Egress vendor hosts sablon","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","engedélyezett vendor hosztok"],
  ["marveen-495-retired-sections-prompts","Retired sections/prompts","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","kivezetett CLAUDE.md szakaszok és hook promptok"],
  ["marveen-496-i18n-en","i18n EN","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","angol fordítások seed/skills/tasks/templates alá"],
  ["marveen-497-dokumentacio-hu","Dokumentáció HU","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented","104 docs fájl, funkciólapok"],
  ["marveen-498-dokumentacio-en","Dokumentáció EN","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","részleges angol docs"],
  ["marveen-499-rebuild-prompt-v3","REBUILD_PROMPT_V3","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","újraépítési specifikáció dokumentum"],
  ["marveen-500-security-contributing-attributions","SECURITY/CONTRIBUTING/ATTRIBUTIONS","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","biztonsági irányelv, közreműködés, attribúció"],
  ["marveen-501-unit-tesztek","Unit tesztek","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented","1924 test.ts fájl src alatt (vitest)"],
  ["marveen-502-script-tesztek","Script tesztek","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","shell/python tesztek scripts alatt"],
  ["marveen-503-smoke-browser-tesztek","Smoke/browser tesztek","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","Playwright smoke és browser verify"],
  ["marveen-504-support-kit-standby-tesztek","Support kit/standby tesztek","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","prepared-gated","támogatási tesztek"],
  ["marveen-505-test-affected","Test-affected","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","érintett tesztek kiválasztása"],
  ["marveen-506-safe-vitest-sandbox","Safe vitest sandbox","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","homokozós tesztfuttatás"],
  ["marveen-507-ci-workflow-teszt","CI workflow: teszt","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","prepared-gated","teszt CI"],
  ["marveen-508-ci-workflow-docker-image","CI workflow: docker-image","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","prepared-gated","Docker kép CI"],
  ["marveen-509-ci-workflow-linux-installer","CI workflow: linux-installer","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","prepared-gated","telepítő CI"],
  ["marveen-510-ci-workflow-secret-gate","CI workflow: secret-gate","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","titok kapu CI"],
  ["marveen-511-pr-sablon","PR sablon","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","pull request template"],
  ["marveen-512-agents-claude-konyvtarak",".agents/.claude könyvtárak","Seed, sablon, i18n, dokumentáció, teszt, CI","skill","implemented-core","repo szintű ágens/Claude konfiguráció"],
  ["marveen-513-security-reset-panikgomb","security:reset pánikgomb","Rejtett, debug, admin, tervezett (planned) funkciók","skill","prepared-gated","rejtett admin vészreset, lásd 13. csoport"],
  ["marveen-514-operator-felulet","Operator felület","Rejtett, debug, admin, tervezett (planned) funkciók","skill","prepared-gated","nem főmenüs operátor oldal"],
  ["marveen-515-colleague-felulet","Colleague felület","Rejtett, debug, admin, tervezett (planned) funkciók","skill","prepared-gated","nem főmenüs kolléga oldal"],
  ["marveen-516-video-review-oldal","Video-review oldal","Rejtett, debug, admin, tervezett (planned) funkciók","skill","prepared-gated","különálló review felület"],
  ["marveen-517-homoglyphs-api","Homoglyphs API","Rejtett, debug, admin, tervezett (planned) funkciók","skill","implemented-core","debug/admin: homoglyph találatok"],
  ["marveen-518-spans-traces-api","Spans/traces API","Rejtett, debug, admin, tervezett (planned) funkciók","skill","implemented-core","debug: OTel trace böngészés"],
  ["marveen-519-tool-log-analyze-prune","Tool-log analyze/prune","Rejtett, debug, admin, tervezett (planned) funkciók","skill","implemented-core","admin: eszköz napló elemzés/takarítás"],
  ["marveen-520-pr-ledger-api","PR-ledger API","Rejtett, debug, admin, tervezett (planned) funkciók","skill","implemented-core","admin: PR nyilvántartás"],
  ["marveen-521-opensource-cli-inventory-api","Opensource/CLI inventory API","Rejtett, debug, admin, tervezett (planned) funkciók","mcp","implemented-core","admin leltárak, alapból kikapcsolva lehet"],
  ["marveen-522-updates-diagnose","Updates diagnose","Rejtett, debug, admin, tervezett (planned) funkciók","skill","implemented-core","admin diagnózis rollback után, jóváhagyással"],
  ["marveen-523-flotta-fagyasztas-feloldas-api","Flotta fagyasztás/feloldás API","Rejtett, debug, admin, tervezett (planned) funkciók","skill","implemented-core","admin vészleállítás"],
  ["marveen-524-migrate-scan-run-api","Migrate scan/run API","Rejtett, debug, admin, tervezett (planned) funkciók","skill","implemented-core","admin költöztetés"],
  ["marveen-525-bridge-enroll-service-ports","Bridge enroll/service-ports","Rejtett, debug, admin, tervezett (planned) funkciók","skill","prepared-gated","admin távoli elérés"],
  ["marveen-526-tamogatasi-hozzaferes-be-ki","Támogatási hozzáférés be/ki","Rejtett, debug, admin, tervezett (planned) funkciók","skill","prepared-gated","admin támogatási hozzáférés"],
  ["marveen-527-desktop-lock-api","Desktop lock API","Rejtett, debug, admin, tervezett (planned) funkciók","skill","needs-hardware","admin asztal zárolás"],
  ["marveen-528-runs-stop-nonce-planned","/runs stop <nonce> PLANNED","Rejtett, debug, admin, tervezett (planned) funkciók","skill","implemented-core","tervezett, nem megvalósított írás parancs"],
  ["marveen-529-jobs-on","/jobs on","Rejtett, debug, admin, tervezett (planned) funkciók","skill","implemented-core","off"],
  ["marveen-530-approvals-approve","/approvals approve","Rejtett, debug, admin, tervezett (planned) funkciók","skill","implemented-core","reject"],
  ["marveen-531-model-details","/model details","Rejtett, debug, admin, tervezett (planned) funkciók","skill","implemented-core","debug részletek (config forrás, mérési idő)"],
  ["marveen-532-debug-env-kapcsolok","Debug env kapcsolók","Rejtett, debug, admin, tervezett (planned) funkciók","skill","implemented-core","DEBUG és *_DRY_RUN/*_ALERT_DRYRUN jellegű kapcsolók kódban"],
  ["marveen-533-test-run-marker","Test-run marker","Rejtett, debug, admin, tervezett (planned) funkciók","skill","implemented-core","tesztfutás jelölés üzeneteken"],
  ["marveen-534-mxd-dash-gromzo-belso","MXD dash / Gromzo belső","Rejtett, debug, admin, tervezett (planned) funkciók","skill","prepared-gated","mxdctl kapcsolat, belső dashboard segéd"],
  ["marveen-535-worksource-plugin-verify","Worksource plugin verify","Rejtett, debug, admin, tervezett (planned) funkciók","skill","prepared-gated","belső munkaforrás ellenőrző"],
  ["marveen-536-gmail-v2-parhuzamos-proba","Gmail v2 párhuzamos próba","Rejtett, debug, admin, tervezett (planned) funkciók","mcp","prepared-gated","rejtett/béta MCP fork v2_ prefixszel"],
  ["marveen-537-codex-pilot","Codex pilot","Rejtett, debug, admin, tervezett (planned) funkciók","skill","prepared-gated","kísérleti konfiguráció"],
];
export const MARVEEN_FEATURES: MarveenFeature[] = ROWS.map(
  ([id, name, group, kind, status, desc]) => ({ id, name, group, kind, status, desc }));
export const MARVEEN_GROUPS: string[] =
  [...new Set(MARVEEN_FEATURES.map((f) => f.group))];

/* ------------------------------------------------------------------ */
/* Determinisztikus motorok (saját implementáció, mellékhatás nélkül)  */
/* ------------------------------------------------------------------ */

export function normalizeHu1693a(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ").trim();
}
const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

/* 1. Ágens-flotta állapot és terhelés-elosztási döntés */
export interface FleetAgent {
  id: string; status: "running" | "idle" | "stopped" | "error" | "frozen";
  loadPct: number; queue: number; contextPct: number;
  capabilities: string[]; costPerTaskUsd?: number;
}
export function fleetHealth(agents: FleetAgent[]): {
  total: number; running: number; idle: number; stopped: number;
  error: number; frozen: number; avgLoadPct: number; overloaded: string[];
  verdict: "ok" | "figyelmeztetes" | "kritikus";
} {
  const c = { running: 0, idle: 0, stopped: 0, error: 0, frozen: 0 };
  let load = 0; const overloaded: string[] = [];
  for (const a of agents) {
    c[a.status]++; load += clamp(a.loadPct, 0, 100);
    if (a.loadPct >= 90 || a.queue >= 10 || a.contextPct >= 95) overloaded.push(a.id);
  }
  const avg = agents.length ? Math.round(load / agents.length) : 0;
  const verdict = c.error > 0 || overloaded.length > agents.length / 2
    ? "kritikus" : overloaded.length > 0 || avg >= 80 ? "figyelmeztetes" : "ok";
  return { total: agents.length, ...c, avgLoadPct: avg, overloaded, verdict };
}
export function fleetAssign(agents: FleetAgent[], task: {
  capability?: string; heavy?: boolean; maxCostUsd?: number;
}): { agentId: string | null; reason: string; score: number | null } {
  let best: FleetAgent | null = null; let bestScore = -Infinity;
  for (const a of agents) {
    if (a.status === "stopped" || a.status === "error" || a.status === "frozen") continue;
    if (task.capability && !a.capabilities.includes(task.capability)) continue;
    if (task.maxCostUsd !== undefined && (a.costPerTaskUsd ?? 0) > task.maxCostUsd) continue;
    if (task.heavy && (a.loadPct >= 80 || a.contextPct >= 90)) continue;
    const score = 100 - clamp(a.loadPct, 0, 100) * 0.6 - a.queue * 4
      - clamp(a.contextPct, 0, 100) * 0.3 + (a.status === "idle" ? 10 : 0);
    if (score > bestScore) { bestScore = score; best = a; }
  }
  if (!best) return { agentId: null, score: null,
    reason: "Nincs alkalmas ágens (állapot/képesség/költség/terhelés miatt); feladat sorba áll vagy gazda dönt." };
  return { agentId: best.id, score: Math.round(bestScore * 10) / 10,
    reason: `Legkisebb terhelésű alkalmas ágens: ${best.id} (terhelés ${best.loadPct}%, sor ${best.queue}, kontextus ${best.contextPct}%).` };
}

/* 2. Csatorna-útválasztás */
export interface ChannelState {
  id: string; kind: string; healthy: boolean; latencyMs: number;
  supportsButtons?: boolean; supportsVoice?: boolean; lastErrorMinAgo?: number;
}
export function channelRoute(channels: ChannelState[], msg: {
  needsButtons?: boolean; needsVoice?: boolean; urgent?: boolean;
  preferred?: string;
}): { channelId: string | null; fallbacks: string[]; reason: string } {
  const usable = channels.filter((ch) => ch.healthy
    && (!msg.needsButtons || ch.supportsButtons)
    && (!msg.needsVoice || ch.supportsVoice));
  const ranked = [...usable].sort((a, b) => {
    const pa = a.id === msg.preferred ? -100000 : 0;
    const pb = b.id === msg.preferred ? -100000 : 0;
    return (pa + a.latencyMs) - (pb + b.latencyMs);
  });
  const first = ranked[0];
  if (!first) return { channelId: null, fallbacks: [],
    reason: "Nincs egészséges, a kívánt képességet tudó csatorna; üzenet sorba áll, nem vész el." };
  return { channelId: first.id, fallbacks: ranked.slice(1).map((c) => c.id),
    reason: msg.urgent
      ? `Sürgős: leggyorsabb egészséges csatorna (${first.id}, ${first.latencyMs} ms), tartalékokkal.`
      : `Kiválasztva: ${first.id} (${first.latencyMs} ms), tartalék: ${ranked.slice(1).map((c) => c.id).join(", ") || "nincs"}.` };
}

/* 3. Vault / biztonsági pontozás */
export function vaultSecurityScore(f: {
  encryptedAtRest: boolean; masterKeyInKeychainOrFile600: boolean;
  aclEnabled: boolean; plaintextSecretsFound: number; staleSecrets: number;
  totalSecrets: number; auditLogOn: boolean; loginThrottleOn: boolean;
  totpEnabled: boolean; csrfProtectionOn: boolean;
}): { score: number; grade: "kivalo" | "jo" | "kozepes" | "gyenge";
  findings: string[] } {
  let score = 0; const findings: string[] = [];
  const add = (ok: boolean, pts: number, bad: string): void => {
    if (ok) score += pts; else findings.push(bad);
  };
  add(f.encryptedAtRest, 25, "Vault nincs titkosítva nyugalomban.");
  add(f.masterKeyInKeychainOrFile600, 15, "Master kulcs tárolása nem biztonságos (keychain vagy 600-as fájl kell).");
  add(f.aclEnabled, 15, "Vault ACL kikapcsolva: minden ágens minden titkot elérhet.");
  add(f.auditLogOn, 10, "Audit napló kikapcsolva.");
  add(f.loginThrottleOn, 10, "Bejelentkezés-korlátozás kikapcsolva.");
  add(f.totpEnabled, 10, "TOTP kétfaktor nincs bekapcsolva.");
  add(f.csrfProtectionOn, 5, "CSRF/origin védelem hiányzik.");
  const plainPenalty = Math.min(10, f.plaintextSecretsFound * 2);
  score += 10 - plainPenalty;
  if (f.plaintextSecretsFound > 0)
    findings.push(`${f.plaintextSecretsFound} plaintext titok található fájlokban; importálandó a vaultba.`);
  if (f.totalSecrets > 0 && f.staleSecrets / f.totalSecrets > 0.3)
    findings.push(`Titkok ${Math.round(100 * f.staleSecrets / f.totalSecrets)}%-a elavult; rotáció javasolt.`);
  score = clamp(Math.round(score), 0, 100);
  const grade = score >= 90 ? "kivalo" : score >= 70 ? "jo"
    : score >= 45 ? "kozepes" : "gyenge";
  return { score, grade, findings };
}

/* 4. Skill/MCP kockázatértékelés */
export function skillMcpRisk(item: {
  kind: "mcp" | "skill"; permissions: string[]; source: "builtin" | "seed" | "external" | "unknown";
  runsCode: boolean; networkAccess: boolean; writesFiles: boolean;
  accessesSecrets: boolean; signedOrVerified?: boolean;
}): { score: number; level: "alacsony" | "kozepes" | "magas" | "kritikus";
  gate: "auto" | "karanten" | "gazda-jovahagyas" | "tiltott"; reasons: string[] } {
  let score = 0; const reasons: string[] = [];
  const bump = (cond: boolean, pts: number, why: string): void => {
    if (cond) { score += pts; reasons.push(why); }
  };
  bump(item.runsCode, 25, "Kódot futtat.");
  bump(item.networkAccess, 20, "Hálózati hozzáférés.");
  bump(item.writesFiles, 15, "Fájlt ír.");
  bump(item.accessesSecrets, 30, "Titkokhoz fér hozzá.");
  bump(item.source === "external", 15, "Külső forrás.");
  bump(item.source === "unknown", 25, "Ismeretlen forrás.");
  bump(item.permissions.some((p) => /admin|root|sudo|delete|payment|transfer/i.test(p)),
    25, "Magas jogosultságú engedély (admin/törlés/fizetés).");
  if (item.signedOrVerified) { score -= 15; reasons.push("Aláírt/ellenőrzött forrás (-15)."); }
  if (item.source === "builtin") { score -= 10; reasons.push("Beépített (-10)."); }
  score = clamp(score, 0, 100);
  const level = score >= 75 ? "kritikus" : score >= 50 ? "magas"
    : score >= 25 ? "kozepes" : "alacsony";
  const gate = level === "kritikus" ? "tiltott" : level === "magas"
    ? "gazda-jovahagyas" : level === "kozepes" ? "karanten" : "auto";
  return { score, level, gate, reasons };
}

/* 5. Integráció-egészség */
export function integrationHealth(checks: {
  id: string; configured: boolean; tokenValid?: boolean;
  lastOkMinAgo?: number; errorRatePct?: number;
}[]): { overall: "ok" | "reszleges" | "hiba"; perIntegration:
  { id: string; state: "ok" | "nem-konfiguralt" | "token-hibas" | "elavult" | "hibas" }[];
  summary: string } {
  const per = checks.map((c) => {
    let state: "ok" | "nem-konfiguralt" | "token-hibas" | "elavult" | "hibas" = "ok";
    if (!c.configured) state = "nem-konfiguralt";
    else if (c.tokenValid === false) state = "token-hibas";
    else if ((c.errorRatePct ?? 0) >= 50) state = "hibas";
    else if ((c.lastOkMinAgo ?? 0) > 1440) state = "elavult";
    return { id: c.id, state };
  });
  const bad = per.filter((p) => p.state === "token-hibas" || p.state === "hibas").length;
  const warn = per.filter((p) => p.state === "elavult" || p.state === "nem-konfiguralt").length;
  const overall = bad > 0 && bad >= per.length / 2 ? "hiba"
    : bad + warn > 0 ? "reszleges" : "ok";
  return { overall, perIntegration: per,
    summary: `${per.filter((p) => p.state === "ok").length}/${per.length} integráció rendben, ${bad} hibás, ${warn} figyelmeztetés.` };
}

/* 6. Ütemezés-konfliktus */
export interface ScheduleSlot { id: string; agentId: string; startMin: number; durationMin: number; heavy?: boolean }
export function scheduleConflicts(slots: ScheduleSlot[]): {
  conflicts: { a: string; b: string; reason: string }[]; ok: boolean;
} {
  const conflicts: { a: string; b: string; reason: string }[] = [];
  const sorted = [...slots].sort((x, y) => x.startMin - y.startMin);
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i]!, b = sorted[j]!;
      const overlap = b.startMin < a.startMin + a.durationMin;
      if (!overlap) break;
      if (a.agentId === b.agentId)
        conflicts.push({ a: a.id, b: b.id, reason: `Ugyanaz az ágens (${a.agentId}) átfedő időben.` });
      else if (a.heavy && b.heavy)
        conflicts.push({ a: a.id, b: b.id, reason: "Két nehéz feladat egyszerre (heavy-job kapu: egyszerre egy)." });
    }
  }
  return { conflicts, ok: conflicts.length === 0 };
}

/* 7. Költség/budget őr */
export function budgetGuard(b: {
  spentUsd: number; monthlyLimitUsd: number; projectedTaskUsd: number;
  dayOfMonth: number; daysInMonth: number;
}): { decision: "engedelyezett" | "figyelmeztetes" | "blokkolva";
  usedPct: number; projectedMonthEndUsd: number; reason: string } {
  const usedPct = b.monthlyLimitUsd > 0
    ? Math.round(1000 * b.spentUsd / b.monthlyLimitUsd) / 10 : 100;
  const daily = b.dayOfMonth > 0 ? b.spentUsd / b.dayOfMonth : b.spentUsd;
  const projected = Math.round((daily * b.daysInMonth + b.projectedTaskUsd) * 100) / 100;
  if (b.spentUsd + b.projectedTaskUsd > b.monthlyLimitUsd)
    return { decision: "blokkolva", usedPct, projectedMonthEndUsd: projected,
      reason: `A feladat túllépné a havi keretet (${b.monthlyLimitUsd} USD); gazda-jóváhagyás kell.` };
  if (usedPct >= 80 || projected > b.monthlyLimitUsd)
    return { decision: "figyelmeztetes", usedPct, projectedMonthEndUsd: projected,
      reason: `Keret ${usedPct}%-a elfogyott, hónap végi vetítés ${projected} USD.` };
  return { decision: "engedelyezett", usedPct, projectedMonthEndUsd: projected,
    reason: `Keret ${usedPct}%-a elfogyott, vetítés ${projected} USD.` };
}

/* 8. Riasztási prioritás */
export interface AlertItem { id: string; severity: "info" | "warning" | "critical";
  ageMin: number; dedupeKey: string; acknowledged?: boolean }
export function alertPriority(alerts: AlertItem[]): {
  ordered: string[]; escalate: string[]; suppressedDuplicates: number;
} {
  const seen = new Set<string>(); let suppressed = 0;
  const uniq = alerts.filter((a) => {
    if (seen.has(a.dedupeKey)) { suppressed++; return false; }
    seen.add(a.dedupeKey); return true;
  });
  const weight = { critical: 3, warning: 2, info: 1 } as const;
  const ordered = [...uniq].sort((a, b) =>
    weight[b.severity] - weight[a.severity] || b.ageMin - a.ageMin);
  const escalate = ordered.filter((a) => !a.acknowledged
    && ((a.severity === "critical" && a.ageMin >= 15)
      || (a.severity === "warning" && a.ageMin >= 240))).map((a) => a.id);
  return { ordered: ordered.map((a) => a.id), escalate, suppressedDuplicates: suppressed };
}

/* 9. Bridge enroll állapotgép (fail-closed) */
export type BridgeEnrollState = "idle" | "requested" | "owner-approved"
  | "key-issued" | "active" | "revoked" | "expired";
export function bridgeEnrollTransition(state: BridgeEnrollState,
  event: "request" | "approve" | "issue-key" | "activate" | "revoke" | "expire",
  actor: "owner" | "device" | "system"): {
  next: BridgeEnrollState; allowed: boolean; reason: string;
} {
  const table: Record<string, { to: BridgeEnrollState; actor: string }> = {
    "idle:request": { to: "requested", actor: "device" },
    "requested:approve": { to: "owner-approved", actor: "owner" },
    "owner-approved:issue-key": { to: "key-issued", actor: "system" },
    "key-issued:activate": { to: "active", actor: "device" },
    "active:revoke": { to: "revoked", actor: "owner" },
    "requested:expire": { to: "expired", actor: "system" },
    "key-issued:expire": { to: "expired", actor: "system" },
  };
  const t = table[`${state}:${event}`];
  if (!t) return { next: state, allowed: false,
    reason: `Tiltott átmenet: ${state} + ${event} (fail-closed).` };
  if (t.actor !== actor) return { next: state, allowed: false,
    reason: `Ezt csak a(z) ${t.actor} teheti, nem a(z) ${actor}.` };
  return { next: t.to, allowed: true, reason: `${state} → ${t.to}` };
}

/* 10. Fleet freeze kapu */
export function fleetFreezeGate(f: {
  frozen: boolean; frozenBy?: string; action: "tool-call" | "background-cycle" | "owner-message" | "unfreeze" | "freeze";
  actor: "owner" | "agent" | "system";
}): { allowed: boolean; reason: string } {
  if (f.action === "freeze")
    return f.actor === "owner" || f.actor === "system"
      ? { allowed: true, reason: "Fagyasztás engedélyezett (gazda/rendszer)." }
      : { allowed: false, reason: "Ágens nem fagyaszthatja a flottát." };
  if (!f.frozen) return { allowed: true, reason: "Flotta nincs fagyasztva." };
  if (f.action === "unfreeze")
    return f.actor === "owner"
      ? { allowed: true, reason: "Csak a gazda oldhatja fel — ő kérte." }
      : { allowed: false, reason: "Fagyasztást csak a gazda oldhat fel." };
  if (f.action === "owner-message")
    return { allowed: true, reason: "Gazda üzenete fagyasztás alatt is átmegy." };
  return { allowed: false,
    reason: `Flotta fagyasztva (${f.frozenBy ?? "gazda"}): ${f.action} tiltva.` };
}

/* 11. Support access kapu */
export function supportAccessGate(r: {
  ownerConsent: boolean; consentAgeMin: number; requestedScope: string[];
  allowedScopes: string[]; tokenAgeMin: number; maxTokenAgeMin?: number;
}): { allowed: boolean; reason: string; grantedScopes: string[] } {
  const maxAge = r.maxTokenAgeMin ?? 60;
  if (!r.ownerConsent)
    return { allowed: false, grantedScopes: [], reason: "Nincs gazda-hozzájárulás (consent)." };
  if (r.consentAgeMin > 1440)
    return { allowed: false, grantedScopes: [], reason: "Hozzájárulás 24 óránál régebbi; megújítandó." };
  if (r.tokenAgeMin > maxAge)
    return { allowed: false, grantedScopes: [], reason: `Support token lejárt (${r.tokenAgeMin} > ${maxAge} perc).` };
  const granted = r.requestedScope.filter((s) => r.allowedScopes.includes(s));
  if (granted.length === 0)
    return { allowed: false, grantedScopes: [], reason: "Kért scope-ok egyike sem engedélyezett." };
  return { allowed: true, grantedScopes: granted,
    reason: `Engedélyezve scope-okkal: ${granted.join(", ")}.` };
}

/* 12. Security reset terv (kapu mögött, nem hajt végre) */
export function securityResetPlan(r: {
  confirmedByOwner: boolean; typedPhraseMatches: boolean;
  backupExists: boolean; reason: string;
}): { allowed: boolean; steps: string[]; reason: string } {
  const steps = [
    "1. Minden session és eszközkulcs visszavonása.",
    "2. Dashboard token és jelszó cseréje (új érték csak biztonságos felületen).",
    "3. TOTP újratelepítés és support/bridge hozzáférések letiltása.",
    "4. Audit naplóba bejegyzés, gazda értesítése minden csatornán.",
    "5. Vault kulcsok rotációjának felajánlása (nem automatikus).",
  ];
  if (!r.confirmedByOwner || !r.typedPhraseMatches)
    return { allowed: false, steps,
      reason: "Vészreset csak gazda-megerősítéssel és pontos megerősítő kifejezéssel; terv megmutatva, végrehajtás nincs." };
  if (!r.backupExists)
    return { allowed: false, steps,
      reason: "Nincs mentés: reset előtt mentés készítendő." };
  return { allowed: true, steps,
    reason: `Reset engedélyezett (${r.reason}); a végrehajtást a gazda indítja a felületen/CLI-ben.` };
}

/* 13. Kvóta kapu + modell fallback döntés */
export function quotaGate(q: {
  usedPct: number; hardAtPct?: number; noticeAtPct?: number;
}): { decision: "ok" | "ertesites" | "kemeny-stop"; reason: string } {
  const hard = q.hardAtPct ?? 95, notice = q.noticeAtPct ?? 80;
  if (q.usedPct >= hard) return { decision: "kemeny-stop",
    reason: `Kvóta ${q.usedPct}% ≥ ${hard}%: új körök megállnak, tartalék modell/plan kell.` };
  if (q.usedPct >= notice) return { decision: "ertesites",
    reason: `Kvóta ${q.usedPct}% ≥ ${notice}%: gazda értesítendő.` };
  return { decision: "ok", reason: `Kvóta ${q.usedPct}% rendben.` };
}
export function modelFallbackDecision(models: {
  id: string; healthy: boolean; quotaPct: number; tier: number;
}[], minTier: number): { modelId: string | null; reason: string } {
  const ok = models.filter((m) => m.healthy && m.quotaPct < 95 && m.tier >= minTier)
    .sort((a, b) => a.tier - b.tier || a.quotaPct - b.quotaPct);
  const first = ok[0];
  if (!first) return { modelId: null,
    reason: "Nincs egészséges, kvótán belüli modell a kívánt szinten." };
  return { modelId: first.id,
    reason: `Választva: ${first.id} (tier ${first.tier}, kvóta ${first.quotaPct}%).` };
}

/* ------------------------------------------------------------------ */
/* Összesítő + magyar parancsok                                        */
/* ------------------------------------------------------------------ */

export interface MarveenSummary {
  total: number;
  byStatus: Record<MarveenStatus, number>;
  byKind: Record<MarveenKind, number>;
  groups: { group: string; total: number; implemented: number; core: number;
    gated: number; needsData: number; needsHardware: number }[];
}
export function marveenSummary(): MarveenSummary {
  const byStatus: Record<MarveenStatus, number> = {
    "implemented": 0, "implemented-core": 0, "prepared-gated": 0,
    "needs-data": 0, "needs-hardware": 0 };
  const byKind: Record<MarveenKind, number> = { mcp: 0, skill: 0 };
  const gmap = new Map<string, MarveenSummary["groups"][number]>();
  for (const f of MARVEEN_FEATURES) {
    byStatus[f.status]++; byKind[f.kind]++;
    let g = gmap.get(f.group);
    if (!g) { g = { group: f.group, total: 0, implemented: 0, core: 0,
      gated: 0, needsData: 0, needsHardware: 0 }; gmap.set(f.group, g); }
    g.total++;
    if (f.status === "implemented") g.implemented++;
    else if (f.status === "implemented-core") g.core++;
    else if (f.status === "prepared-gated") g.gated++;
    else if (f.status === "needs-data") g.needsData++;
    else g.needsHardware++;
  }
  return { total: MARVEEN_FEATURES.length, byStatus, byKind,
    groups: [...gmap.values()] };
}

const STATUS_HU: Record<MarveenStatus, string> = {
  "implemented": "megvalósítva", "implemented-core": "mag megvalósítva",
  "prepared-gated": "előkészítve, kapu mögött (fiók/token/engedély kell)",
  "needs-data": "adat kell hozzá", "needs-hardware": "hardver kell hozzá",
};

export function handleRound1693a(text: string): string | null {
  const t = normalizeHu1693a(text);
  if (!t.startsWith("marveen")) return null;
  const s = marveenSummary();
  if (t === "marveen" || t.includes("statusz") || t.includes("osszesito")) {
    return [
      `Marveen integráció: ${s.total} funkció (${s.byKind.skill} skill, ${s.byKind.mcp} MCP).`,
      `Megvalósítva: ${s.byStatus["implemented"]}, mag: ${s.byStatus["implemented-core"]}, ` +
      `kapu mögött: ${s.byStatus["prepared-gated"]}, adat kell: ${s.byStatus["needs-data"]}, ` +
      `hardver kell: ${s.byStatus["needs-hardware"]}.`,
      `Parancsok: "marveen funkciók", "marveen csoportok", "marveen keres <szó>", "marveen hiányzó".`,
    ].join("\n");
  }
  if (t.includes("csoport")) {
    return s.groups.map((g) =>
      `${g.group}: ${g.total} (kész ${g.implemented}, mag ${g.core}, kapu ${g.gated}` +
      `${g.needsData ? `, adat ${g.needsData}` : ""}${g.needsHardware ? `, hardver ${g.needsHardware}` : ""})`)
      .join("\n");
  }
  if (t.includes("hianyzo") || t.includes("kapu")) {
    const list = MARVEEN_FEATURES.filter((f) =>
      f.status === "prepared-gated" || f.status === "needs-data"
      || f.status === "needs-hardware");
    return `Még nem élő (${list.length}):\n` + list.slice(0, 40)
      .map((f) => `- ${f.name} [${STATUS_HU[f.status]}]`).join("\n")
      + (list.length > 40 ? `\n… és további ${list.length - 40} tétel.` : "");
  }
  const keres = t.match(/keres\s+(.+)$/);
  if (keres) {
    const q = keres[1]!;
    const hits = MARVEEN_FEATURES.filter((f) =>
      normalizeHu1693a(`${f.name} ${f.desc} ${f.group}`).includes(q));
    if (!hits.length) return `Nincs találat erre: ${q}`;
    return hits.slice(0, 20).map((f) =>
      `- ${f.name} (${f.group}) [${f.kind}, ${STATUS_HU[f.status]}]: ${f.desc}`).join("\n")
      + (hits.length > 20 ? `\n… és további ${hits.length - 20} találat.` : "");
  }
  if (t.includes("funkcio")) {
    return s.groups.map((g) => {
      const names = MARVEEN_FEATURES.filter((f) => f.group === g.group)
        .map((f) => f.name).join(", ");
      return `${g.group} (${g.total}): ${names}`;
    }).join("\n\n");
  }
  return `Ismeretlen marveen parancs. Próbáld: "marveen státusz", "marveen funkciók", "marveen csoportok", "marveen keres <szó>", "marveen hiányzó".`;
}
