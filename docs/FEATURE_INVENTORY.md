# NovaSwarm Funkcióleltár (0. fázis — Migrációs ellenőrzőlista)

Ez a dokumentum a `FEATURES.md`, a `src/featureManifest.ts` (**361 manifest bejegyzés**) és a tényleges kódbázis (**236 405 sor**, **63 fájl 1000 sor felett**) alapján készült, **funkcióvesztés nélküli** migrációs ellenőrzőlista.

## Alapállapot-metrikák

| Metrika | Jelenlegi érték | Cél az újratervezés után |
|---|---|---|
| Összes TS/TSX kódsor (`server`, `src`, `shared`, `scripts`) | `236 405` | Moduláris, rétegzett |
| 1000 sor feletti fájlok száma | `63` | `0` (a generált nyelvi fájlok kivételével vagy feldarabolva) |
| Legnagyobb kód-fájlok | `featureManifest.ts` (6445), `shared/types.ts` (6217), `server/routes/api.ts` (4994), `server/providers/router.ts` (3546), `server/state/store.ts` (3415) | Minden fájl `< 1000` sor |
| `server/` almappák | `42` | `7` fő réteg (`core`, `providers`, `tools`, `channels`, `memory`, `automation`, `platform`) |
| `batch*` / `universal*` nevű forrásfájlok | `batch4PiHardwareAndNet.ts`, `universalConnectors.ts`, `universalSuite.ts` + `createBatch*`/`createUniversalV*` router-aliasok | Funkció szerinti tiszta nevek |
| Fő UI csomag (`dist/assets/index-*.js`) | ~`1.6 MB gzip` | `< 500 KB gzip` + lazy-load |
| Tesztfájlok (`tests/*.test.ts`) | `52` | Minden fázis végén bővítve és zöldben tartva |
| Kiinduló tesztlefedettség (mag) | Lines `70.49%`, Branches `49.13%`, Functions `22.80%` | Növekvő áglefedettség |

---

## (a) Magfunkciók (Core — nem veszíthetők el, 1–2. fázisban átültetve)

| Funkciócsoport | Jelenlegi hely | Új réteg | Új UI szekció (max. 2 kattintás) |
|---|---|---|---|
| Ágens-csapat, szerepkörök, delegálás, önreflexió, küldetések | `server/agents/*`, `src/components/OrgAgentsView.tsx`, `AgentRolesCollabPanel.tsx`, `AgentIntelligencePanel.tsx` | `core/agents` | **Ágensek** |
| Központi AI router (Gemini, OpenAI, Anthropic, OpenRouter, **Amazon Bedrock**, Ollama), kulcspool, rotáció, kvóta, költségkövetés, failover | `server/providers/router.ts`, `smartRouting.ts`, `modelIntelligenceSuite.ts`, `src/components/ModelsRouterView.tsx` | `providers/` | **Szolgáltatók és költségek** |
| OpenAI-kompatibilis gateway (`/v1`), válasz-cache, guardrail | `server/gateway/openaiProxy.ts` | `providers/gateway` | **Szolgáltatók és költségek** |
| Beszélgetés, streaming, gyorsművelet-kártyák, ágens-tanács | `src/components/SwarmChatView.tsx`, `server/routes/api.ts` | `channels/web` + `core/chat` | **Beszélgetés** |
| Kanban tábla, GTD feladatok, ötletláda, ütemezett háttérmunka (Night Shift) | `server/agents/engine.ts`, `server/productivity/*`, `AgendaProductivityPanel.tsx` | `core/tasks` + `automation/` | **Feladatok** |
| Tartós memória, álmodás/konszolidáció, RAG tudástár (dokumentum/URL-emésztés + forrásmegjelölés), Obsidian-stílusú markdown jegyzetek | `server/memory/*`, `server/dreaming/*`, `server/rag/*`, `KnowledgeHubPanel.tsx`, `MemoryDreamingView.tsx` | `memory/` | **Memória** |
| Append-only SHA-256 hash-láncos audit log (`chattr +a`), vészleállítás (`/stop`, `novaswarm lockdown`, `LOCKDOWN`), biztonsági pillanatkép/visszaállítás, watchdog, megszakító | `server/security/totalAutonomy.ts`, `server/state/store.ts` | `core/security` | **Rendszer** (Trust & Biztonság) |
| Fail-closed hitelesítés, titkosított Vault (`.secrets.vault.json`), SSRF-védett `safeFetch`, rate limit | `server/security/auth.ts`, `safeFetch.ts`, `rateLimit.ts`, `egressAndCrypto.ts` | `core/security` | **Rendszer** |
| Izolált kódfuttatás (`bubblewrap` / Docker — sandbox nélkül tiltva), shell/terminál | `server/sandbox/*`, `server/terminal/*`, `TerminalView.tsx` | `tools/sandbox` + `tools/shell` | **Rendszer** / **Beszélgetés** |
| Beépített vezérelhető böngésző (DOM-kivonat, jelszó-maszkolás, emberi átvétel, Sentinel jóváhagyás, opcionális Playwright adapter) | `server/muse/browserController.ts`, `agentStudioExtensions.ts`, `AgentStudioPanel.tsx` | `tools/browser` | **Feladatok** / **Automatizmusok** |
| MCP-szerver felfedezés és bizalmi szabályok, Skill-könyvtár | `server/mcp/*`, `server/skills/*`, `McpSkillsView.tsx` | `tools/mcp` + `tools/skills` | **Ágensek** / **Rendszer** |
| Szabálymotor, webhookok, időzítők, összekapcsolt automatizációs receptek, proaktív napi brief | `server/automation/*`, `server/muse/agentStudioExtensions.ts`, `AutomationStudioPanel.tsx` | `automation/` | **Automatizmusok** |
| Telegram bot, Web Push, mobil bekötési API (`/api/v1`, `/.well-known/novaswarm.json`, Ed25519 QR-párosítás, RBAC, step-up, `remote doctor`) | `server/telegram/*`, `server/channels/*`, `server/remote/*`, `RemoteAccessPanel.tsx` | `channels/` + `core/remote` | **Rendszer** / **Automatizmusok** |
| Egységes SQLite + állapotkezelés, biztonsági mentések és visszaállítás | `server/state/store.ts`, `server/infra/externalBackup.ts` | `core/storage` | **Rendszer** |
| Verziózott Plugin API, feature flagek, OpenAPI leírás | `server/platform/*`, `PlatformFoundationsPanel.tsx` | `core/plugins` | **Rendszer** |

---

## (b) Kiegészítők (Lazy-loaded modulok — megmaradnak, 2–4. fázisban rendszerezve)

| Kiegészítő modul | Jelenlegi hely | Új UI szekció |
|---|---|---|
| Személyes pénzügyek | `server/finance/*`, `PersonalFinancePanel.tsx` | **Feladatok** (Kiegészítők) |
| Egészség és életmód (nem orvosi tanács, helyi adat) | `server/wellness/*`, `HealthLifestylePanel.tsx` | **Feladatok** (Kiegészítők) |
| Tanulás és kártyák | `server/learning/*`, `LearningContentPanel.tsx` | **Memória** (Kiegészítők) |
| Média és kreatív eszközök | `server/media/*`, `MediaCreativePanel.tsx` | **Memória** / **Feladatok** |
| Utazás és helyi HU információk | `server/travel/*`, `TravelLocalPanel.tsx` | **Feladatok** (Kiegészítők) |
| Családi szervezés | `server/family/*`, `FamilyHomePanel.tsx` | **Feladatok** (Kiegészítők) |
| Kisvállalkozói / CRM eszközök | `server/business/*`, `BusinessSuitePanel.tsx` | **Feladatok** (Kiegészítők) |
| Adatelemzés és vizualizáció | `server/data/*`, `DataAnalyticsPanel.tsx` | **Memória** (Kiegészítők) |
| Irodai dokumentumok és sablonok | `server/office/*`, `DocumentOfficePanel.tsx` | **Memória** (Kiegészítők) |
| Fájlmegosztás, LAN drop, duplikátum-kereső | `server/fileshare/*`, `FileShareHubPanel.tsx` | **Memória** / **Rendszer** |
| Hangfeldolgozás és hangparancs-értelmező | `server/voice/*`, `VoiceSpeechPanel.tsx`, `AgentStudioProSection.tsx` | **Beszélgetés** |
| Fejlesztői eszközök, Git/repo figyelés, kódáttekintés | `server/devtools/*`, `DevToolsStudioPanel.tsx` | **Feladatok** / **Rendszer** |
| Okosotthon és LAN-eszközök (privát RFC1918) | `server/network/*`, `SmartHomeStudioPanel.tsx`, `NetworkDevicesStudioPanel.tsx` | **Automatizmusok** |
| Raspberry Pi egészség, szenzorok, migrációs labor | `server/infra/*`, `PiOpsPanel.tsx`, `HardwareNetLabPanel.tsx`, `MigrationAutopilotLabPanel.tsx` | **Rendszer** |
| Többmodelles konszenzus elemzés | `server/muse/agentStudioExtensions.ts`, `AgentStudioProSection.tsx` | **Szolgáltatók és költségek** |
| Adatvédelmi és megfelelőségi riportok | `server/security/privacyComplianceSuite.ts`, `PrivacyCompliancePanel.tsx` | **Rendszer** |
| Önfejlesztés, OTA frissítés, önteszt | `server/selfmod/*`, `server/qa/*`, `TestingQualityPanel.tsx` | **Rendszer** |
| Többnyelvűség (11 nyelv) | `src/locales/*` | **Rendszer** (Beállítások) |

---

## (c) Mock / szimulált / élesben nem ellenőrzött elemek (őszinte lista)

Ezeket a migráció során **nem tüntetjük kész élő integrációnak** — külön `live` / `adapter-mocked` / `experimental` jelölést kapnak:

| Terület | Jelenlegi állapot | Mi szükséges az éles működéshez |
|---|---|---|
| Felhős AI-szolgáltatók (`Gemini`, `OpenAI`, `Anthropic`, `OpenRouter`, `Amazon Bedrock`) | Mockolt egységtesztek; élő hívás csak valós kulccsal | Érvényes API-kulcsok beállítása |
| `Ollama` modellletöltés / benchmark | Mockolva tesztelve | Helyi futó `ollama` szolgáltatás |
| `Telegram` bot (F091 topik routing, polling, webhook) | Mockolva tesztelve | Valós bot token + chat ID |
| `Home Assistant`, `MQTT`, `Zigbee2MQTT/Z-Wave` (F221, F223) | Adapter + offline fallback/mock | Fizikai hub/broker + Vault token |
| `Nextcloud/WebDAV` (F225), `Immich`, `Paperless` | XML-minta / mockolt teszt | Valós szerver végpont + hitelesítés |
| `SMTP` / `IMAP`, `Matrix`, `Prometheus`, `NUT UPS` | Mockolt / adapter szint | Valós infrastruktúra |
| `OpenWrt` / `UniFi` / `MikroTik` router-adapterek | Mockolt teszt | Valós router + hozzáférés |
| `MÁV` / `BKK` / `Open-Meteo` (F129) / `RSS` | SSRF-védett adapter + offline cache fallback | Élő internet + külső API elérhetőség |
| `Docker` / `bubblewrap` konténeres sandbox | CI/helyi környezetfüggő | Telepített `bwrap` vagy `docker` daemon |
| `Google Workspace`, `Slack`, `Discord`, `Notion`, `Linear`, `Spotify`, `WhatsApp` csatlakozók (`universalConnectors.ts`) | **Katalógus + Vault-kulcs tárolás + health probe váz; élő OAuth-folyamat nincs bekötve** | Valós OAuth/API adapterek (és a statikus router-határőr teszt takarítása) |
| PlayWright valódi headless böngésző | **Opcionális adapter; alapból virtuális `safeFetch` + DOM-kinyerés fut** | `playwright` csomag + Chromium bináris |
| Távoli mobil elérés (UPnP, CGNAT, Tailscale, WireGuard, VPS relé, valódi Android app) | Szerveroldali API és biztonsági logika kész & tesztelt; maga az Android app külön projekt | Valódi telefon, router, Tailscale/VPS |
| Káosz-teszt és offline mock-szolgáltató csomag (F292, F296) | Szándékosan szimulált teszteszközök | Nem éles funkciók |

> **Öröklött technikai adósság (jelezve):** `server/muse/universalConnectors.ts` közvetlen szolgáltatói végpont-URL stringeket tartalmaz, ami miatt `tests/smart_routing_and_ollama.test.ts` statikus router-határőr tesztje jelez. A 2. fázisban a csatlakozók URL-katalógusát külön adat-konfigurációba mozgatjuk, minden AI-hívást szigorúan a `providers/` rétegen keresztül vezetve.
