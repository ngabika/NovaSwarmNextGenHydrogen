# Funkció-leképezés (felhasználói név ↔ belső azonosító)

Összes bejegyzés: **337**

| Felhasználói név | Belső ID | Dev ref | Főmenü | Modul | Komponens | Kattintási mélység |
|---|---|---|---|---|---|---|
| Ma: Rendszer- és szolgáltatás állapotjelzők | `today-system-status` | `—` | `today` | `mod-today` | `src/components/OverviewDashboard.tsx` | 0 |
| Ma: Mi kér figyelmet (jóváhagyások, hibák, riasztások) | `today-attention-list` | `—` | `today` | `mod-today` | `src/components/OverviewDashboard.tsx` | 0 |
| Ma: Átrendezhető gyors műveletek | `today-quick-actions` | `—` | `today` | `mod-today` | `src/components/OverviewDashboard.tsx` | 0 |
| Ma: Autonómia összegző és vészleállító | `today-autonomy-summary` | `—` | `today` | `mod-today` | `src/components/OverviewDashboard.tsx` | 0 |
| Ma: Reggeli „Mit csinált az éjjel” jelentés | `today-nightshift-morning` | `—` | `today` | `mod-today` | `src/components/OverviewDashboard.tsx` | 0 |
| Ma: Költségkeret, előrejelzés és legutóbbi tevékenységek | `today-budget-activity` | `—` | `today` | `mod-today` | `src/components/OverviewDashboard.tsx` | 0 |
| Ma: Mindent-kereső, XP profil, Időjárás, Uptime, Szokások, RSS, Álom és Időkapszula | `today-omnisearch-xp-widgets` | `—` | `today` | `mod-today` | `src/components/OverviewDashboard.tsx` | 1 |
| Swarm Csapat-beszélgetés, szálak és hangvezérlés | `chat-swarm-threads` | `—` | `chat` | `mod-chat` | `src/components/SwarmChatView.tsx` | 1 |
| Chat műveleti kártyák (Kvóták, Eszközök, Állapot) | `chat-action-cards` | `—` | `chat` | `mod-chat` | `src/components/SwarmChatView.tsx` | 1 |
| Kanban feladattábla, Ötletláda és Média műtermékek | `chat-kanban-ideas-artifacts` | `—` | `chat` | `mod-chat` | `src/components/SwarmChatView.tsx` | 2 |
| Ágensek, Szervezeti fa, Modell-lánc és Benchmark | `agents-roster-org` | `—` | `agents` | `mod-agents-roster` | `src/components/OrgAgentsView.tsx` | 1 |
| Memória és Tudásgráf | `agents-memory-graph` | `—` | `agents` | `mod-memory` | `src/components/MemoryDreamingView.tsx` | 2 |
| Éjszakai Álmodás (REM), SkillDraft és Reflexion | `agents-dreaming-evolution` | `—` | `agents` | `mod-memory` | `src/components/MemoryDreamingView.tsx` | 2 |
| Lokális Dokumentumtár (RAG) és Obsidian Wiki Vault | `agents-local-rag-wiki` | `—` | `agents` | `mod-memory` | `src/components/MemoryDreamingView.tsx` | 2 |
| Obsidian Wiki Vault és Napi Jegyzet | `agents-obsidian-wiki` | `—` | `agents` | `mod-memory` | `src/components/MemoryDreamingView.tsx` | 3 |
| Személyiségek (Persona), Ténybank, Célfák és Tervezőstúdió | `agents-personas-cognitive` | `—` | `agents` | `mod-agents-roster` | `src/components/EcosystemBlueprintsLabPanel.tsx` | 2 |
| Küldetések és Folyamat-felügyelet | `tools-missions` | `—` | `tools_home` | `mod-workbench` | `src/components/WorkbenchView.tsx` | 1 |
| Saját Eszközök (Sandbox JS / Python / Shell Builder) | `tools-dynamic-tools` | `—` | `tools_home` | `mod-workbench` | `src/components/WorkbenchView.tsx` | 3 |
| Mélykutatás (Deep Research) | `tools-deep-research` | `—` | `tools_home` | `mod-workbench` | `src/components/WorkbenchView.tsx` | 3 |
| API Tesztelő & Helyi SQLite Adatbázis Böngésző | `tools-api-sql` | `—` | `tools_home` | `mod-workbench` | `src/components/WorkbenchView.tsx` | 3 |
| Kód-összehasonlító & PR Átnéző | `tools-diff-pr-review` | `—` | `tools_home` | `mod-workbench` | `src/components/WorkbenchView.tsx` | 3 |
| Nyelvtanulás & SM-2 Tanulókártyák | `tools-lang-flashcards` | `—` | `tools_home` | `mod-workbench` | `src/components/WorkbenchView.tsx` | 3 |
| Modell-összehasonlító Aréna | `tools-model-arena` | `—` | `tools_home` | `mod-workbench` | `src/components/WorkbenchView.tsx` | 3 |
| Fejlesztői Ellenőrző (Röntgen, CVE, Regex/Cron, Terhelés, DB, SEO) | `tools-devops-xray` | `—` | `tools_home` | `mod-workbench` | `src/components/DevOpsLabPanel.tsx` | 3 |
| Adat, QR, Grafikonszerkesztő & Színkontraszt Stúdió | `tools-data-creative` | `—` | `tools_home` | `mod-workbench` | `src/components/DataCreativeLabPanel.tsx` | 3 |
| Kreatív & Okos Eszközök (Mini-App, Mock API, Vita, Matematikai grafikon, Diák) | `tools-omni-studio` | `—` | `tools_home` | `mod-workbench` | `src/components/OmniWorkbenchLabPanel.tsx` | 3 |
| Webes Terminál (PTY), Munkamenetek és Felvételek | `tools-terminal-pty` | `—` | `tools_home` | `mod-terminal` | `src/components/TerminalView.tsx` | 2 |
| Okosotthon (Home Assistant REST & MQTT) & Szobatérkép | `home-smarthome-ha` | `—` | `tools_home` | `mod-personal-life` | `src/components/EcosystemView.tsx` | 2 |
| Napi Szokások & Pomodoro Fókuszidőzítő | `life-habits-focus` | `—` | `tools_home` | `mod-personal-life` | `src/components/EcosystemView.tsx` | 3 |
| Személyes Kiadáskövető & Banki CSV Import | `life-expenses-csv` | `—` | `tools_home` | `mod-personal-life` | `src/components/EcosystemView.tsx` | 3 |
| Napi Napló (Hangulat & Energiaszint) | `life-daily-journal` | `—` | `tools_home` | `mod-personal-life` | `src/components/EcosystemView.tsx` | 3 |
| Bevásárlólista, Közös Listák & Előfizetések | `life-lists-subs` | `—` | `tools_home` | `mod-personal-life` | `src/components/EcosystemView.tsx` | 3 |
| Ismerősök, Csomagkövetés, Heti Étrend, Deviza & ÁFA | `life-portal-contacts-fx` | `—` | `tools_home` | `mod-personal-life` | `src/components/LifePortalLabPanel.tsx` | 3 |
| Okmányszéf, Webshop Árfigyelő, Kamra Receptek & Életiránytű (OKR) | `life-docsafe-price-recipes` | `—` | `tools_home` | `mod-personal-life` | `src/components/LifeAutopilotLabPanel.tsx` | 3 |
| Automatizált Munkafolyamatok (Trigger → Feltétel → Lépések) | `auto-workflows` | `—` | `automations` | `mod-automations` | `src/components/EcosystemView.tsx` | 1 |
| Egyéni Bejövő Webhookok (/hooks/:slug) | `auto-webhooks` | `—` | `automations` | `mod-automations` | `src/components/EcosystemView.tsx` | 2 |
| RSS / Atom Hírfigyelő & Napi Összefoglaló | `auto-rss-briefing` | `—` | `automations` | `mod-automations` | `src/components/EcosystemView.tsx` | 2 |
| E-mail (IMAP Bejövő & SMTP Küldés jóváhagyással) | `auto-email-imap-smtp` | `—` | `automations` | `mod-automations` | `src/components/EcosystemView.tsx` | 2 |
| Naptár Események, Emlékeztetők & ICS / CalDAV Szinkron | `auto-calendar-ics` | `—` | `automations` | `mod-automations` | `src/components/EcosystemView.tsx` | 2 |
| Figyelt GitHub Repository-k | `auto-github-repos` | `—` | `automations` | `mod-automations` | `src/components/EcosystemView.tsx` | 2 |
| Weboldal-változás Figyelő, Podcast & YouTube Elemző | `auto-web-watchdog-media` | `—` | `automations` | `mod-automations` | `src/components/EcosystemView.tsx` | 2 |
| Ágens, Skill & Workflow Adatmentés (Export / Import) | `auto-bundle-export` | `—` | `automations` | `mod-automations` | `src/components/EcosystemView.tsx` | 2 |
| Üzemmód-profilok, Gyors Automaták, Makrók & Életmód Segédek | `auto-life-modes-routines` | `—` | `automations` | `mod-automations` | `src/components/KnowledgeOpsLabPanel.tsx` | 2 |
| AI Router, Kulcs-Pool & Google Cloud Projekt-kvóták | `models-router-pool` | `—` | `models_keys` | `mod-models` | `src/components/ModelsRouterView.tsx` | 1 |
| Helyi Ollama Modellek & Hardver-érzékeny Választó | `models-ollama-local` | `—` | `models_keys` | `mod-models` | `src/components/ModelsRouterView.tsx` | 1 |
| OpenAI-kompatibilis Gateway, Virtuális Kulcsok & Szemantikus Cache | `models-gateway-cache` | `—` | `models_keys` | `mod-models` | `src/components/ModelsRouterView.tsx` | 1 |
| MCP Bővítmény Szerverek & Autonóm Felfedezés (Jóváhagyással) | `models-mcp-servers` | `—` | `models_keys` | `mod-mcp` | `src/components/McpSkillsView.tsx` | 2 |
| Skill Store, GitHub Import, Web Böngésző & Csatorna Botok | `models-skills-browser-channels` | `—` | `models_keys` | `mod-mcp` | `src/components/McpSkillsView.tsx` | 2 |
| Egységes Autonómia-mód Választó (Biztonságos / Önálló / Teljes) | `sec-autonomy-selector` | `—` | `system_security` | `mod-autonomy` | `src/components/AutonomyModeSelector.tsx` | 1 |
| Totális Autonómia 3 Sérthetetlen Garancia & LOCKDOWN | `sec-autonomy-guarantees-lockdown` | `—` | `system_security` | `mod-autonomy` | `src/components/AutonomyCenterView.tsx` | 1 |
| 12-Adapteres LAN Felderítés, Eszközvezérlés & Szabálymotor | `sec-autonomy-lan-12adapters` | `—` | `system_security` | `mod-autonomy` | `src/components/AutonomyCenterView.tsx` | 1 |
| Önálló Célciklus, Világmodell & Döntési Napló | `sec-autonomy-decisions-goals` | `—` | `system_security` | `mod-autonomy` | `src/components/AutonomyCenterView.tsx` | 1 |
| Alap Beállítások (Nyelv, Téma, Költséglimit, Telegram, Jelszózár) | `sec-settings-basic` | `—` | `system_security` | `mod-settings` | `src/components/SettingsView.tsx` | 2 |
| Haladó Beállítások (Hang/TTS, Föderáció, Sandbox JS, MCP Whitelist, AES Mentés) | `sec-settings-advanced` | `—` | `system_security` | `mod-settings` | `src/components/SettingsView.tsx` | 2 |
| Üzemeltetés, Jóváhagyások, Uptime/SSL & Biztonsági Mentés | `sec-ops-backup-uptime` | `—` | `system_security` | `mod-system-ops` | `src/components/SystemOpsView.tsx` | 2 |
| Önfejlesztés, Diff Patch & GitHub OTA Frissítés | `sec-ops-selfmod-ota` | `—` | `system_security` | `mod-system-ops` | `src/components/SystemOpsView.tsx` | 3 |
| Szerver, Konténerek (Docker), Systemd, SSH Flotta, Tűzfal & Fürt | `sec-ops-infra-cluster` | `—` | `system_security` | `mod-system-ops` | `src/components/InfraClusterLabPanel.tsx` | 3 |
| Diagnosztika, Biztonsági Pontszám, Auto-Doctor,.env & Ütemező | `sec-ops-diagnostics-env` | `—` | `system_security` | `mod-system-ops` | `src/components/SystemOpsView.tsx` | 3 |
| Hardver Szenzorok, Behatolás-szűrő, Okosmérő, LAN Drop & Fájlkezelő | `sec-ops-pi-hardware-files` | `—` | `system_security` | `mod-system-ops` | `src/components/HardwareNetLabPanel.tsx` | 3 |
| SSH Költöztető, Hardver-Önhangoló, Proaktív Második Én & Böngészőfigyelő | `sec-ops-migrator-autotuner` | `—` | `system_security` | `mod-system-ops` | `src/components/MigrationAutopilotLabPanel.tsx` | 3 |
| Swarm Mesh Offload, LAN Őrszem, Sebességteszt, Watchtower & Körkép | `sec-ops-network-failover-apex` | `—` | `system_security` | `mod-system-ops` | `src/components/AutonomyRulesLabPanel.tsx` | 3 |
| Tudás, Tervező Stúdió, Pénzügyi/Matematikai Kalkulátorok & Képességkatalógus | `sec-studio-singularity-catalog` | `—` | `system_security` | `mod-system-ops` | `src/components/EcosystemBlueprintsLabPanel.tsx` | 3 |
| Funkciók (Modulok megjelenítése és elrejtése a menüben) | `sec-modules-visibility` | `—` | `system_security` | `mod-settings` | `src/components/ModulesPage.tsx` | 2 |
| Platform & Modul-áruház (Sandbox Pluginok, Feature Flagek & Pi 2GB RAM Védő) | `sec-platform-store` | `—` | `system_security` | `mod-system-ops` | `src/components/PlatformFoundationsPanel.tsx` | 3 |
| Platform Megbízhatóság, Önteszt, Rollback, SQLite Migrációk & Konfig Export | `sec-platform-reliability` | `—` | `system_security` | `mod-system-ops` | `src/components/PlatformFoundationsPanel.tsx` | 3 |
| Szolgáltatás-gráf (DAG), Prioritásos Feladatsor, Profiler, Cache, Event Bus & OpenAPI Tokenek | `sec-platform-architecture` | `—` | `system_security` | `mod-system-ops` | `src/components/PlatformFoundationsPanel.tsx` | 3 |
| „Mit tud?” Képességkatalógus, Változásnapló & Nyelvi Bővítő | `today-capabilities-changelog` | `—` | `system_security` | `mod-system-ops` | `src/components/PlatformFoundationsPanel.tsx` | 3 |
| Belépési Előzmények & Új Eszköz Riasztás | `sec-defense-login-history` | `F081` | `system_security` | `mod-autonomy` | `src/components/SecurityDefensePanel.tsx` | 2 |
| Kulcs- és Titok-Csere Emlékeztető | `sec-defense-secret-rotation` | `F082` | `system_security` | `mod-autonomy` | `src/components/SecurityDefensePanel.tsx` | 2 |
| Automatizált Támadásszimulációs Tesztsor | `sec-defense-attack-sim` | `F083` | `system_security` | `mod-autonomy` | `src/components/SecurityDefensePanel.tsx` | 2 |
| Részletes Biztonsági Pontszám & Kockázatértékelés | `sec-defense-score-risk` | `F084` | `system_security` | `mod-autonomy` | `src/components/SecurityDefensePanel.tsx` | 2 |
| Ágens Művelet-Kockázat Besorolás | `sec-defense-action-risk` | `F085` | `system_security` | `mod-autonomy` | `src/components/SecurityDefensePanel.tsx` | 2 |
| Titok-maszkoló Naplókban & Kimenetekben | `sec-defense-secret-masker` | `F086` | `system_security` | `mod-autonomy` | `src/components/SecurityDefensePanel.tsx` | 2 |
| Kimenő Eszközforgalmi Engedélylista | `sec-defense-outbound-allowlist` | `F087` | `system_security` | `mod-autonomy` | `src/components/SecurityDefensePanel.tsx` | 2 |
| Audit Kereső, JSON/CSV Export & Kettős Lánc Hitelesítés | `sec-defense-audit-export` | `F088` | `system_security` | `mod-autonomy` | `src/components/SecurityDefensePanel.tsx` | 2 |
| Sebezhető Csomagok Ellenőrzése | `sec-defense-vuln-packages` | `F089` | `system_security` | `mod-autonomy` | `src/components/SecurityDefensePanel.tsx` | 2 |
| Automatikus Ideiglenes Mentés-Visszaállítási Próba | `sec-defense-backup-test` | `F090` | `system_security` | `mod-autonomy` | `src/components/SecurityDefensePanel.tsx` | 2 |
| SD/SSD Elhasználódás & Írási Mennyiség Figyelő | `pi-storage-wear` | `F071` | `system_security` | `mod-system-ops` | `src/components/PiOpsPanel.tsx` | 2 |
| Hőmérséklet- & Feszültségesés Előrejelzés | `pi-thermal-voltage` | `F072` | `system_security` | `mod-system-ops` | `src/components/PiOpsPanel.tsx` | 2 |
| Karbantartási Ablakos Biztonsági Frissítés & Rollback | `pi-security-updates` | `F073` | `system_security` | `mod-system-ops` | `src/components/PiOpsPanel.tsx` | 2 |
| Szolgáltatás Öngyógyítás Függőségi Sorrendben | `pi-service-selfheal` | `F074` | `system_security` | `mod-system-ops` | `src/components/PiOpsPanel.tsx` | 2 |
| Lemezterület-tisztító Előnézettel | `pi-disk-cleaner` | `F075` | `system_security` | `mod-system-ops` | `src/components/PiOpsPanel.tsx` | 2 |
| Indítás Utáni Önteszt & Ütemezett Újraindítás | `pi-boot-reboot` | `F076` | `system_security` | `mod-system-ops` | `src/components/PiOpsPanel.tsx` | 2 |
| NUT Szünetmentes Táp (UPS) Integráció & Védelem | `pi-nut-ups` | `F077` | `system_security` | `mod-system-ops` | `src/components/PiOpsPanel.tsx` | 2 |
| Hardverhez Igazított Teljesítményprofil & ZRAM | `pi-perf-profile` | `F078` | `system_security` | `mod-system-ops` | `src/components/PiOpsPanel.tsx` | 2 |
| 30 Napos Rendszer-egészségi Történet & Grafikon | `pi-health-history-30d` | `F079` | `system_security` | `mod-system-ops` | `src/components/PiOpsPanel.tsx` | 2 |
| Egykattintásos Anonimizált Diagnosztikai Csomag | `pi-diagnostic-bundle` | `F080` | `system_security` | `mod-system-ops` | `src/components/PiOpsPanel.tsx` | 2 |
| Többformátumú Dokumentum Betöltő (PDF, DOCX, MD, TXT — ) | `knowledge-doc-loader` | `F011` | `agents` | `mod-memory` | `src/components/KnowledgeHubPanel.tsx` | 2 |
| Weboldal Mentő Kereshető Szövegként | `knowledge-web-saver` | `F012` | `agents` | `mod-memory` | `src/components/KnowledgeHubPanel.tsx` | 2 |
| Személyes Ténybank — „Tények rólam” | `knowledge-fact-vault` | `F013` | `agents` | `mod-memory` | `src/components/KnowledgeHubPanel.tsx` | 2 |
| Memória Lejárat & Ellenőrzési Munkafolyamat | `knowledge-memory-expiration` | `F014` | `agents` | `mod-memory` | `src/components/KnowledgeHubPanel.tsx` | 2 |
| Kérdezz-Felelek Saját Dokumentumokból Forrásjelöléssel | `knowledge-doc-qa` | `F015` | `agents` | `mod-memory` | `src/components/KnowledgeHubPanel.tsx` | 2 |
| Automatikus Napi / Heti Jegyzet-összefoglaló | `knowledge-note-summaries` | `F016` | `agents` | `mod-memory` | `src/components/KnowledgeHubPanel.tsx` | 2 |
| Saját Fogalomtár & Rövidítések | `knowledge-glossary` | `F017` | `agents` | `mod-memory` | `src/components/KnowledgeHubPanel.tsx` | 2 |
| Gazdag Tudásgráf: Személyek, Eszközök, Projektek | `knowledge-rich-graph` | `F018` | `agents` | `mod-memory` | `src/components/KnowledgeHubPanel.tsx` | 2 |
| Duplikáció & Ellentmondás Detektor Memóriában | `knowledge-conflict-detector` | `F019` | `agents` | `mod-memory` | `src/components/KnowledgeHubPanel.tsx` | 2 |
| Tudásbázis Export / Import Titkosítással | `knowledge-export-import` | `F020` | `agents` | `mod-memory` | `src/components/KnowledgeHubPanel.tsx` | 2 |
| Modell A/B Összehasonlító | `models-ab-comparator` | `F021` | `models_keys` | `mod-models` | `src/components/ModelIntelligencePanel.tsx` | 2 |
| Kulcs-egészség és Kvóta-kimerülés Előrejelzés | `models-key-forecast` | `F022` | `models_keys` | `mod-models` | `src/components/ModelIntelligencePanel.tsx` | 2 |
| Prompt-gyorsítótár (TTL) és Megtakarítás | `models-prompt-cache-ttl` | `F023` | `models_keys` | `mod-models` | `src/components/ModelIntelligencePanel.tsx` | 2 |
| Válasz-minőség Pontozó Modellenként | `models-quality-scorer` | `F024` | `models_keys` | `mod-models` | `src/components/ModelIntelligencePanel.tsx` | 2 |
| Megszakadt Válasz Folytatása Másik Modellel | `models-resume-interrupted` | `F025` | `models_keys` | `mod-models` | `src/components/ModelIntelligencePanel.tsx` | 2 |
| Hívás előtti Token- és Költségkeret-becslő | `models-budget-estimator` | `F026` | `models_keys` | `mod-models` | `src/components/ModelIntelligencePanel.tsx` | 2 |
| Modell-profil Kártyák | `models-profile-cards` | `F027` | `models_keys` | `mod-models` | `src/components/ModelIntelligencePanel.tsx` | 2 |
| Helyi Ollama Modellkezelő és Kvantálási Tanácsadó | `models-ollama-inventory` | `F028` | `models_keys` | `mod-models` | `src/components/ModelIntelligencePanel.tsx` | 2 |
| Takarékos / Kiegyensúlyozott / Max Minőség Előbeállítások | `models-routing-presets` | `F029` | `models_keys` | `mod-models` | `src/components/ModelIntelligencePanel.tsx` | 2 |
| Szolgáltatói Kimaradás-figyelő és Kikerülés | `models-outage-monitor` | `F030` | `models_keys` | `mod-models` | `src/components/ModelIntelligencePanel.tsx` | 2 |
| Hierarchikus Célfa Függőségekkel | `agents-goal-tree` | `F001` | `agents` | `mod-agents-roster` | `src/components/AgentIntelligencePanel.tsx` | 2 |
| Feladat Utáni Önreflexió Memóriába Mentve | `agents-self-reflection` | `F002` | `agents` | `mod-agents-roster` | `src/components/AgentIntelligencePanel.tsx` | 2 |
| Bizonytalanság-jelzés és Előellenőrzés | `agents-uncertainty-flagging` | `F003` | `agents` | `mod-agents-roster` | `src/components/AgentIntelligencePanel.tsx` | 2 |
| Tanuló Feladat-időbecslő Becsült vs Valós | `agents-duration-estimator` | `F004` | `agents` | `mod-agents-roster` | `src/components/AgentIntelligencePanel.tsx` | 2 |
| Automatikus Post-Mortem Jelentés | `agents-post-mortem` | `F005` | `agents` | `mod-agents-roster` | `src/components/AgentIntelligencePanel.tsx` | 2 |
| Eisenhower Prioritás-mátrix és Kanban Szinkron | `agents-eisenhower-matrix` | `F006` | `agents` | `mod-agents-roster` | `src/components/AgentIntelligencePanel.tsx` | 2 |
| Tokenkeretes Kontextus-csomagoló | `agents-context-packer` | `F007` | `agents` | `mod-agents-roster` | `src/components/AgentIntelligencePanel.tsx` | 2 |
| Alternatív Megoldások A/B Terv Verifikációval | `agents-ab-plan` | `F008` | `agents` | `mod-agents-roster` | `src/components/AgentIntelligencePanel.tsx` | 2 |
| „Kérdezz, ha kell” Hiányzó Információ Elemző | `agents-clarify-questions` | `F009` | `agents` | `mod-agents-roster` | `src/components/AgentIntelligencePanel.tsx` | 2 |
| Ágensek Közti Átadások Naplója | `agents-handoff-log` | `F010` | `agents` | `mod-agents-roster` | `src/components/AgentIntelligencePanel.tsx` | 2 |
| 50 Magyar Szabály-Sablon Katalógus | `automations-50-templates` | `F051` | `automations` | `mod-automations` | `src/components/AutomationStudioPanel.tsx` | 2 |
| Vizuális Összetett Szabályszerkesztő | `automations-visual-editor` | `F052` | `automations` | `mod-automations` | `src/components/AutomationStudioPanel.tsx` | 2 |
| Szabály-ütközés Észlelő | `automations-conflict-detector` | `F053` | `automations` | `mod-automations` | `src/components/AutomationStudioPanel.tsx` | 2 |
| Szabály-futási Előzmények és Lépésenkénti Hibakereső | `automations-execution-trace` | `F054` | `automations` | `mod-automations` | `src/components/AutomationStudioPanel.tsx` | 2 |
| Napkelte/Napnyugta és Magyar Ünnepnap Időzítő | `automations-solar-holidays` | `F055` | `automations` | `mod-automations` | `src/components/AutomationStudioPanel.tsx` | 2 |
| Aláírt HMAC-SHA256 Webhookok Replay Védelemmel | `automations-signed-webhooks` | `F056` | `automations` | `mod-automations` | `src/components/AutomationStudioPanel.tsx` | 2 |
| Összetett AND / OR / NOT Feltétel-fa Kiértékelő | `automations-compound-conditions` | `F057` | `automations` | `mod-automations` | `src/components/AutomationStudioPanel.tsx` | 2 |
| Szabálycsomagok Export / Import Titkok Nélkül | `automations-bundle-export-import` | `F058` | `automations` | `mod-automations` | `src/components/AutomationStudioPanel.tsx` | 2 |
| Szimulációs Mód: „Mi történt volna a múlt héten?” | `automations-7day-simulation` | `F059` | `automations` | `mod-automations` | `src/components/AutomationStudioPanel.tsx` | 2 |
| Szabály-egészség Diagnosztika | `automations-rule-health` | `F060` | `automations` | `mod-automations` | `src/components/AutomationStudioPanel.tsx` | 2 |
| Okosotthon Jelenetek (Reggel/Este/Távozás) Dry-Run & Visszavonással | `smarthome-scenes-undo` | `F041` | `tools_home` | `mod-personal-life` | `src/components/SmartHomeStudioPanel.tsx` | 2 |
| Okoskonnektor Energiafogyasztás & HUF/kWh Költségszámoló | `smarthome-plug-energy-cost` | `F042` | `tools_home` | `mod-personal-life` | `src/components/SmartHomeStudioPanel.tsx` | 2 |
| Jelenlét-alapú Automatika Telefon Wifi/LAN Alapján | `smarthome-presence-wifi-lan` | `F043` | `tools_home` | `mod-personal-life` | `src/components/SmartHomeStudioPanel.tsx` | 2 |
| Tanuló Előmelegítésű Klíma-időprogram | `smarthome-climate-preheat-learn` | `F044` | `tools_home` | `mod-personal-life` | `src/components/SmartHomeStudioPanel.tsx` | 2 |
| Ablak / Ajtó Nyitva Figyelmeztetés Aktív Fűtésnél | `smarthome-open-window-alert` | `F045` | `tools_home` | `mod-personal-life` | `src/components/SmartHomeStudioPanel.tsx` | 2 |
| Időjárás-alapú Öntözésvezérlő Fagy- & Esővédelemmel | `smarthome-weather-irrigation` | `F046` | `tools_home` | `mod-personal-life` | `src/components/SmartHomeStudioPanel.tsx` | 2 |
| Víz / Gáz / Villanyóra Anomália-észlelő | `smarthome-utility-meter-anomaly` | `F047` | `tools_home` | `mod-personal-life` | `src/components/SmartHomeStudioPanel.tsx` | 2 |
| Nyaralás Véletlenszerű Világítási Sablon | `smarthome-vacation-lighting` | `F048` | `tools_home` | `mod-personal-life` | `src/components/SmartHomeStudioPanel.tsx` | 2 |
| Hangos Bejelentés Okoshangszórón — TTS + Dry-Run | `smarthome-speaker-tts` | `F049` | `tools_home` | `mod-personal-life` | `src/components/SmartHomeStudioPanel.tsx` | 2 |
| Helyi Kamera-esemény Összefoglaló Privacy Védelemmel | `smarthome-local-camera-summary` | `F050` | `tools_home` | `mod-personal-life` | `src/components/SmartHomeStudioPanel.tsx` | 2 |
| LAN Eszköz-élettörténet Figyelő | `net-device-lifecycle` | `F031` | `system_security` | `mod-autonomy` | `src/components/NetworkDevicesStudioPanel.tsx` | 2 |
| Új Eszköz Megfigyelés & Jóváhagyott Router-tiltás | `net-watch-router-block` | `F032` | `system_security` | `mod-autonomy` | `src/components/NetworkDevicesStudioPanel.tsx` | 2 |
| Ütemezett Sebességmérés & Letöltési/Feltöltési Trend | `net-speedtest-trend` | `F033` | `system_security` | `mod-autonomy` | `src/components/NetworkDevicesStudioPanel.tsx` | 2 |
| Belső DNS / TCP-ping Szolgáltatásfigyelő | `net-internal-dns-tcp-ping` | `F034` | `system_security` | `mod-autonomy` | `src/components/NetworkDevicesStudioPanel.tsx` | 2 |
| OpenWrt / UniFi / MikroTik Router Adapter | `net-router-adapters` | `F035` | `system_security` | `mod-autonomy` | `src/components/NetworkDevicesStudioPanel.tsx` | 2 |
| Wake-on-LAN Ütemezés & Alvó Gép Státusz | `net-wol-schedules` | `F036` | `system_security` | `mod-autonomy` | `src/components/NetworkDevicesStudioPanel.tsx` | 2 |
| Passzív LAN Port-audit — Szigorúan RFC1918 | `net-rfc1918-port-audit` | `F037` | `system_security` | `mod-autonomy` | `src/components/NetworkDevicesStudioPanel.tsx` | 2 |
| LAN Eszköz-csoportok és Címkék | `net-device-groups-tags` | `F038` | `system_security` | `mod-autonomy` | `src/components/NetworkDevicesStudioPanel.tsx` | 2 |
| Csak-olvasás SNMP Metrikák & Sávszélesség Gráf | `net-snmp-readonly` | `F039` | `system_security` | `mod-autonomy` | `src/components/NetworkDevicesStudioPanel.tsx` | 2 |
| Nyomtató Toner & NAS SMART / Kötetfigyelő | `net-printer-nas-smart` | `F040` | `system_security` | `mod-autonomy` | `src/components/NetworkDevicesStudioPanel.tsx` | 2 |
| Telegram Topic Útválasztás (thread ID — ) | `comms-telegram-topics` | `F091` | `automations` | `mod-automations` | `src/components/CommunicationHubPanel.tsx` | 2 |
| Szerkeszthető Telegram Inline Gyorsgombok | `comms-telegram-inline-buttons` | `F092` | `automations` | `mod-automations` | `src/components/CommunicationHubPanel.tsx` | 2 |
| Napi E-mail (SMTP) Jelentés Read-Only Kapuval | `comms-smtp-daily-digest` | `F093` | `automations` | `mod-automations` | `src/components/CommunicationHubPanel.tsx` | 2 |
| Matrix / Discord / Slack Többcsatornás Csatlakozók | `comms-matrix-discord-slack` | `F094` | `automations` | `mod-automations` | `src/components/CommunicationHubPanel.tsx` | 2 |
| Csendes Órák Sürgősségi (Emergency) Áttöréssel | `comms-quiet-hours-emergency` | `F095` | `automations` | `mod-automations` | `src/components/CommunicationHubPanel.tsx` | 2 |
| Értesítés-csoportosítás (Digest Queue & Flush — ) | `comms-notification-digest` | `F096` | `automations` | `mod-automations` | `src/components/CommunicationHubPanel.tsx` | 2 |
| Hangüzenet → Szöveg → Kanban Ügy Folyamat | `comms-voice-to-kanban` | `F097` | `automations` | `mod-automations` | `src/components/CommunicationHubPanel.tsx` | 2 |
| Többnyelvű Válasz-automatika — HU / EN / DE | `comms-multilingual-autoreply` | `F098` | `automations` | `mod-automations` | `src/components/CommunicationHubPanel.tsx` | 2 |
| Naptári Meghívó (.ics) Dedikált Opt-In Kapcsolóval | `comms-ics-calendar-invites` | `F099` | `automations` | `mod-automations` | `src/components/CommunicationHubPanel.tsx` | 2 |
| Csatornánkénti & Súlyossági Értesítési Szabályok | `comms-severity-routing-rules` | `F100` | `automations` | `mod-automations` | `src/components/CommunicationHubPanel.tsx` | 2 |
| Git Integráció: Repó Figyelés & Commit/PR Összefoglaló | `devtools-git-integration` | `F061` | `tools_home` | `mod-workbench` | `src/components/DevToolsStudioPanel.tsx` | 2 |
| Szigorú Sandbox Kódáttekintő — Diff Review | `devtools-sandbox-code-review` | `F062` | `tools_home` | `mod-workbench` | `src/components/DevToolsStudioPanel.tsx` | 2 |
| Engedélylistás Tesztfuttató & Hiba-magyarázó | `devtools-allowlisted-test-runner` | `F063` | `tools_home` | `mod-workbench` | `src/components/DevToolsStudioPanel.tsx` | 2 |
| Függőség-frissítési Javaslat & PR Vázlat | `devtools-deps-pr-advisor` | `F064` | `tools_home` | `mod-workbench` | `src/components/DevToolsStudioPanel.tsx` | 2 |
| Docker & Compose Kezelő (Állapot, Logok, Újraindítás — ) | `devtools-docker-compose-manager` | `F065` | `tools_home` | `mod-workbench` | `src/components/DevToolsStudioPanel.tsx` | 2 |
| Rendszer & Nginx Naplóelemző Anomáliajelzéssel | `devtools-log-anomaly-analyzer` | `F066` | `tools_home` | `mod-workbench` | `src/components/DevToolsStudioPanel.tsx` | 2 |
| Konfig-eltérés Észlelő Titokmaszkolással | `devtools-config-drift-detector` | `F067` | `tools_home` | `mod-workbench` | `src/components/DevToolsStudioPanel.tsx` | 2 |
| Repó Titokkereső Maszkolt Előnézettel | `devtools-repo-secret-scanner` | `F068` | `tools_home` | `mod-workbench` | `src/components/DevToolsStudioPanel.tsx` | 2 |
| Egyszerű Helyi CI a Raspberry Pi-n (Push + HMAC — ) | `devtools-local-pi-ci` | `F069` | `tools_home` | `mod-workbench` | `src/components/DevToolsStudioPanel.tsx` | 2 |
| README & Dokumentáció-vázlat Generátor Kódból | `devtools-docs-generator` | `F070` | `tools_home` | `mod-workbench` | `src/components/DevToolsStudioPanel.tsx` | 2 |
| Reggeli Kezdőcsomag: Időjárás, Naptár, Teendők & Hírek | `agenda-morning-starter-pack` | `F101` | `tools_home` | `mod-personal-life` | `src/components/AgendaProductivityPanel.tsx` | 2 |
| GTD Teendőlista Ismétlődésekkel & Projektekkel | `agenda-gtd-tasks-recurrence` | `F102` | `tools_home` | `mod-personal-life` | `src/components/AgendaProductivityPanel.tsx` | 2 |
| Fókusz-idő Védelem — Csendes Ágens Mód | `agenda-focus-time-guard` | `F103` | `tools_home` | `mod-personal-life` | `src/components/AgendaProductivityPanel.tsx` | 2 |
| Pomodoro Időzítő és Munkaidő-követés | `agenda-pomodoro-tracker` | `F104` | `tools_home` | `mod-personal-life` | `src/components/AgendaProductivityPanel.tsx` | 2 |
| Szokáskövető Széria (Streak) Statisztikák | `agenda-habit-streak-stats` | `F105` | `tools_home` | `mod-personal-life` | `src/components/AgendaProductivityPanel.tsx` | 2 |
| Heti Áttekintés és Top-3 Prioritás Tervező | `agenda-weekly-review-planner` | `F106` | `tools_home` | `mod-personal-life` | `src/components/AgendaProductivityPanel.tsx` | 2 |
| Határidő-figyelő és Kockázati Előrejelzés | `agenda-deadline-forecast` | `F107` | `tools_home` | `mod-personal-life` | `src/components/AgendaProductivityPanel.tsx` | 2 |
| Megbeszélés-előkészítő Dosszié & Akciópont Kinyerő | `agenda-meeting-dossier-prep` | `F108` | `tools_home` | `mod-personal-life` | `src/components/AgendaProductivityPanel.tsx` | 2 |
| Gyorsrögzítés Telegramból (/rogzit, /todo, /otlet) és Felületről | `agenda-quick-capture-telegram-ui` | `F109` | `tools_home` | `mod-personal-life` | `src/components/AgendaProductivityPanel.tsx` | 2 |
| Ötlet-doboz és Későbbi Felidézés (Resurfacing — ) | `agenda-idea-box-resurfacing` | `F110` | `tools_home` | `mod-personal-life` | `src/components/AgendaProductivityPanel.tsx` | 2 |
| Helyi Költség- & Bevételkövető + CSV Import | `finance-local-ledger-csv` | `F111` | `tools_home` | `mod-personal-life` | `src/components/PersonalFinancePanel.tsx` | 2 |
| Számla-határidő és Rezsi-emlékeztetők | `finance-utility-bill-reminders` | `F112` | `tools_home` | `mod-personal-life` | `src/components/PersonalFinancePanel.tsx` | 2 |
| Havi Költségvetés és Kategória Keret-figyelő | `finance-monthly-category-budgets` | `F113` | `tools_home` | `mod-personal-life` | `src/components/PersonalFinancePanel.tsx` | 2 |
| Előfizetés-figyelő Ismétlődő Terhelésekből | `finance-subscription-detector` | `F114` | `tools_home` | `mod-personal-life` | `src/components/PersonalFinancePanel.tsx` | 2 |
| Nyilvános Devizaárfolyamok & Küszöbfigyelő | `finance-huf-fx-alerts` | `F115` | `tools_home` | `mod-personal-life` | `src/components/PersonalFinancePanel.tsx` | 2 |
| Megtakarítási Cél Követő Befizetésekkel | `finance-savings-goals` | `F116` | `tools_home` | `mod-personal-life` | `src/components/PersonalFinancePanel.tsx` | 2 |
| Bevétel-kiadás SVG Grafikonok & Kategória Statisztika | `finance-income-expense-charts` | `F117` | `tools_home` | `mod-personal-life` | `src/components/PersonalFinancePanel.tsx` | 2 |
| Adóév-segéd Bizonylat-gyűjtéshez — Nem Tanácsadás | `finance-tax-year-helper` | `F118` | `tools_home` | `mod-personal-life` | `src/components/PersonalFinancePanel.tsx` | 2 |
| Helyi Számla-OCR Blokk-feldolgozó — Kizárólag Helyben | `finance-local-receipt-ocr` | `F119` | `tools_home` | `mod-personal-life` | `src/components/PersonalFinancePanel.tsx` | 2 |
| Áremelkedés-figyelő Visszatérő Kiadásokon | `finance-price-hike-detector` | `F120` | `tools_home` | `mod-personal-life` | `src/components/PersonalFinancePanel.tsx` | 2 |
| Vitamin- és gyógyszer-emlékeztető | `health-meds-reminders` | `F121` | `tools_home` | `mod-personal-life` | `src/components/HealthLifestylePanel.tsx` | 2 |
| Alvás- és lépésszám-adat import | `health-sleep-steps-import` | `F122` | `tools_home` | `mod-personal-life` | `src/components/HealthLifestylePanel.tsx` | 2 |
| Vízfogyasztás és étkezési napló | `health-water-meals-log` | `F123` | `tools_home` | `mod-personal-life` | `src/components/HealthLifestylePanel.tsx` | 2 |
| Edzésnapló és fejlődési trend | `health-workout-log` | `F124` | `tools_home` | `mod-personal-life` | `src/components/HealthLifestylePanel.tsx` | 2 |
| Heti jóléti összefoglaló — Nem Diagnózis | `health-weekly-summary` | `F125` | `tools_home` | `mod-personal-life` | `src/components/HealthLifestylePanel.tsx` | 2 |
| Receptgyűjtő és hiányzó-alapanyag átemelő | `health-recipes-shopping` | `F126` | `tools_home` | `mod-personal-life` | `src/components/HealthLifestylePanel.tsx` | 2 |
| Hűtő / kamra lejáratfigyelő | `health-fridge-expiry` | `F127` | `tools_home` | `mod-personal-life` | `src/components/HealthLifestylePanel.tsx` | 2 |
| Titkosított Allergia-profil & Étrendtervező | `health-vault-diet-planner` | `F128` | `tools_home` | `mod-personal-life` | `src/components/HealthLifestylePanel.tsx` | 2 |
| Levegőminőség és pollenfigyelő | `health-air-pollen-monitor` | `F129` | `tools_home` | `mod-personal-life` | `src/components/HealthLifestylePanel.tsx` | 2 |
| Lokális hangulat- és energianapló | `health-local-mood-journal` | `F130` | `tools_home` | `mod-personal-life` | `src/components/HealthLifestylePanel.tsx` | 2 |
| Spaced Repetition SM-2 Tanulókártyák | `learning-sm2-flashcards` | `F131` | `tools_home` | `mod-workbench` | `src/components/LearningContentPanel.tsx` | 2 |
| Nyelvgyakorló Beszélgetőtárs CEFR Szinttel | `learning-language-tutor` | `F132` | `tools_home` | `mod-workbench` | `src/components/LearningContentPanel.tsx` | 2 |
| Cikk és Videó Összefoglaló — SSRF-védett | `learning-url-video-summarizer` | `F133` | `tools_home` | `mod-workbench` | `src/components/LearningContentPanel.tsx` | 2 |
| Olvasási Lista & Haladás Követő | `learning-reading-list` | `F134` | `tools_home` | `mod-workbench` | `src/components/LearningContentPanel.tsx` | 2 |
| RSS / Podcast Témakör-szűrő Kivonat | `learning-rss-topic-digest` | `F135` | `tools_home` | `mod-workbench` | `src/components/LearningContentPanel.tsx` | 2 |
| Kvíz-generáló Jegyzetekből Kiértékeléssel | `learning-note-quiz` | `F136` | `tools_home` | `mod-workbench` | `src/components/LearningContentPanel.tsx` | 2 |
| Kettős Fogalom-magyarázó: Egyszerű vs. Szakmai | `learning-dual-explainer` | `F137` | `tools_home` | `mod-workbench` | `src/components/LearningContentPanel.tsx` | 2 |
| Többforrásos Kutatási Dosszié Hivatkozással | `learning-research-dossier` | `F138` | `tools_home` | `mod-workbench` | `src/components/LearningContentPanel.tsx` | 2 |
| Szójegyzék-követő Helyi Fordító | `learning-glossary-translator` | `F139` | `tools_home` | `mod-workbench` | `src/components/LearningContentPanel.tsx` | 2 |
| Heti Tanulási Terv Készítő Mérföldkövekkel | `learning-plan-milestones` | `F140` | `tools_home` | `mod-workbench` | `src/components/LearningContentPanel.tsx` | 2 |
| Hangjegyzet-átírás és Fejezetelő Összegző | `media-voice-chapters` | `F141` | `tools_home` | `mod-workbench` | `src/components/MediaCreativePanel.tsx` | 2 |
| Kép Alt-szöveg & Leíró Generátor — Pi RAM-védett | `media-vision-alt-caption` | `F142` | `tools_home` | `mod-workbench` | `src/components/MediaCreativePanel.tsx` | 2 |
| Helyi Fotógyűjtemény Duplikátum-ellenőrző | `media-photo-dedupe` | `F143` | `tools_home` | `mod-workbench` | `src/components/MediaCreativePanel.tsx` | 2 |
| Biztonságos Kép-méretező & Konvertáló | `media-safe-resizer` | `F144` | `tools_home` | `mod-workbench` | `src/components/MediaCreativePanel.tsx` | 2 |
| Hangulat-alapú.m3u Lejátszási Lista | `media-mood-playlist` | `F145` | `tools_home` | `mod-workbench` | `src/components/MediaCreativePanel.tsx` | 2 |
| Helyi Szövegfelolvasó — Piper / Böngésző TTS | `media-local-tts` | `F146` | `tools_home` | `mod-workbench` | `src/components/MediaCreativePanel.tsx` | 2 |
| Prezentáció-vázlat Generátor — Marp Markdown | `media-marp-slides` | `F147` | `tools_home` | `mod-workbench` | `src/components/MediaCreativePanel.tsx` | 2 |
| Média Fájlnév- és Címke-normalizáló | `media-metadata-normalizer` | `F148` | `tools_home` | `mod-workbench` | `src/components/MediaCreativePanel.tsx` | 2 |
| Biztonságos SVG Képeslap-készítő | `media-svg-greeting-card` | `F149` | `tools_home` | `mod-workbench` | `src/components/MediaCreativePanel.tsx` | 2 |
| Sablonos Szövegírás-asszisztens | `media-copywriting-assistant` | `F150` | `tools_home` | `mod-workbench` | `src/components/MediaCreativePanel.tsx` | 2 |
| Magyarországi Időjárás-előrejelzés & Riasztások | `travel-hu-weather-alerts` | `F151` | `tools_home` | `mod-personal-life` | `src/components/TravelLocalPanel.tsx` | 2 |
| MÁV / BKK / Volán Menetrend & Késés-figyelő | `travel-hu-transit-watch` | `F152` | `tools_home` | `mod-personal-life` | `src/components/TravelLocalPanel.tsx` | 2 |
| Útvonaltervező & Indulási Idő Javaslat | `travel-hu-route-planner` | `F153` | `tools_home` | `mod-personal-life` | `src/components/TravelLocalPanel.tsx` | 2 |
| Magyar Ünnepnap- & Hosszú Hétvége Tervező | `travel-hu-holidays-longweekends` | `F154` | `tools_home` | `mod-personal-life` | `src/components/TravelLocalPanel.tsx` | 2 |
| Üzemanyagár-figyelő | `travel-hu-fuel-watch` | `F155` | `tools_home` | `mod-personal-life` | `src/components/TravelLocalPanel.tsx` | 2 |
| Utazási Csomaglista & Check-in Emlékeztető | `travel-hu-packing-checklist` | `F156` | `tools_home` | `mod-personal-life` | `src/components/TravelLocalPanel.tsx` | 2 |
| Autós Karbantartás & Műszaki Vizsga Figyelő | `travel-hu-vehicle-maintenance` | `F157` | `tools_home` | `mod-personal-life` | `src/components/TravelLocalPanel.tsx` | 2 |
| Helyi Események (Nyilvános RSS / Naptár) | `travel-hu-local-events` | `F158` | `tools_home` | `mod-personal-life` | `src/components/TravelLocalPanel.tsx` | 2 |
| Napkelte/Napnyugta, Holdfázis & Csillagászat | `travel-hu-solar-astronomy` | `F159` | `tools_home` | `mod-personal-life` | `src/components/TravelLocalPanel.tsx` | 2 |
| Úti Költség-osztó & Elszámolási Kalkulátor | `travel-hu-trip-cost-splitter` | `F160` | `tools_home` | `mod-personal-life` | `src/components/TravelLocalPanel.tsx` | 2 |
| Családi Naptár & Rotációs Feladat-megosztás | `family-org-calendar-chores` | `F161` | `tools_home` | `mod-personal-life` | `src/components/FamilyHomePanel.tsx` | 2 |
| Házi Feladat & Tanulási Időbeosztás | `family-org-homework-schedule` | `F162` | `tools_home` | `mod-personal-life` | `src/components/FamilyHomePanel.tsx` | 2 |
| Megosztott Családi Bevásárlólista | `family-org-shared-shopping` | `F163` | `tools_home` | `mod-personal-life` | `src/components/FamilyHomePanel.tsx` | 2 |
| Háztartási Gép Karbantartás-napló | `family-org-appliance-maintenance` | `F164` | `tools_home` | `mod-personal-life` | `src/components/FamilyHomePanel.tsx` | 2 |
| Háziállat-napló — Oltás, Etetés, Súly | `family-org-pet-care-log` | `F165` | `tools_home` | `mod-personal-life` | `src/components/FamilyHomePanel.tsx` | 2 |
| Ajándék- & Születésnap-emlékeztető | `family-org-gift-birthday-tracker` | `F166` | `tools_home` | `mod-personal-life` | `src/components/FamilyHomePanel.tsx` | 2 |
| Szoba / Otthoni Leltár Biztonságos SVG QR-címkével | `family-org-room-qr-inventory` | `F167` | `tools_home` | `mod-personal-life` | `src/components/FamilyHomePanel.tsx` | 2 |
| Garancia-lejárat Figyelő | `family-org-warranty-watch` | `F168` | `tools_home` | `mod-personal-life` | `src/components/FamilyHomePanel.tsx` | 2 |
| Költözés, Közmű-átírás & Vészhelyzeti Checklistek | `family-org-household-checklists` | `F169` | `tools_home` | `mod-personal-life` | `src/components/FamilyHomePanel.tsx` | 2 |
| Családtagi Szerepkörök Korlátozott Nézet-szűréssel | `family-org-role-rbac-views` | `F170` | `tools_home` | `mod-personal-life` | `src/components/FamilyHomePanel.tsx` | 2 |
| Üzleti Ügyfél-nyilvántartás — CRM Light | `business-novarent-crm-light` | `F171` | `tools_home` | `mod-personal-life` | `src/components/BusinessSuitePanel.tsx` | 2 |
| Ajánlat- és Számlasablonok (HUF/ÁFA + PDF Export) | `business-novarent-quote-invoice-pdf` | `F172` | `tools_home` | `mod-personal-life` | `src/components/BusinessSuitePanel.tsx` | 2 |
| Szerződés-határidő & Felmondási Figyelő | `business-novarent-contract-deadlines` | `F173` | `tools_home` | `mod-personal-life` | `src/components/BusinessSuitePanel.tsx` | 2 |
| NovaRent Eszközbérlés — Kiadás, Kaució, Visszavétel | `business-novarent-rental-assets` | `F174` | `tools_home` | `mod-personal-life` | `src/components/BusinessSuitePanel.tsx` | 2 |
| Raktárkészlet-nyilvántartás & Minimum Küszöb Riasztás | `business-novarent-inventory-alerts` | `F175` | `tools_home` | `mod-personal-life` | `src/components/BusinessSuitePanel.tsx` | 2 |
| Ügyfélszolgálati Válasz-vázlatok | `business-novarent-support-drafts` | `F176` | `tools_home` | `mod-personal-life` | `src/components/BusinessSuitePanel.tsx` | 2 |
| Heti Vállalkozási Értékesítési Jelentés | `business-novarent-weekly-report` | `F177` | `tools_home` | `mod-personal-life` | `src/components/BusinessSuitePanel.tsx` | 2 |
| Nyilvános Árfigyelő — robots.txt & SSRF Védelemmel | `business-novarent-price-monitor` | `F178` | `tools_home` | `mod-personal-life` | `src/components/BusinessSuitePanel.tsx` | 2 |
| Marketing Szöveg- & Poszt-ütemező Vázlat | `business-novarent-marketing-scheduler` | `F179` | `tools_home` | `mod-personal-life` | `src/components/BusinessSuitePanel.tsx` | 2 |
| Vállalkozási Kanban Sáv | `business-novarent-kanban-swimlane` | `F180` | `tools_home` | `mod-personal-life` | `src/components/BusinessSuitePanel.tsx` | 2 |
| CSV/Excel (XML) Elemző & Kérdés-Válasz | `data-csv-xml-profiler-qa` | `F181` | `tools_home` | `mod-workbench` | `src/components/DataAnalyticsPanel.tsx` | 2 |
| Biztonságos SVG Grafikon-készítő | `data-safe-svg-charts` | `F182` | `tools_home` | `mod-workbench` | `src/components/DataAnalyticsPanel.tsx` | 2 |
| Csak Olvasható SQLite Adatbázis-lekérdező | `data-readonly-sqlite-explorer` | `F183` | `tools_home` | `mod-workbench` | `src/components/DataAnalyticsPanel.tsx` | 2 |
| Adattisztító & Normalizáló | `data-dataset-cleaner` | `F184` | `tools_home` | `mod-workbench` | `src/components/DataAnalyticsPanel.tsx` | 2 |
| Ütemezett Adatriport Generátor | `data-scheduled-reports` | `F185` | `tools_home` | `mod-workbench` | `src/components/DataAnalyticsPanel.tsx` | 2 |
| Idősor Anomália-észlelés | `data-timeseries-anomaly-detector` | `F186` | `tools_home` | `mod-workbench` | `src/components/DataAnalyticsPanel.tsx` | 2 |
| KPI Kártyák a „Ma” Oldalra | `data-today-kpi-cards` | `F187` | `tools_home` | `mod-workbench` | `src/components/OverviewDashboard.tsx` | 2 |
| Injekcióvédett Adat-Export Többféle Formátumba | `data-multi-format-export` | `F188` | `tools_home` | `mod-workbench` | `src/components/DataAnalyticsPanel.tsx` | 2 |
| Egyszerű Trend-előrejelzés | `data-trend-forecasting` | `F189` | `tools_home` | `mod-workbench` | `src/components/DataAnalyticsPanel.tsx` | 2 |
| Vault-védett REST/CSV Adatforrás-csatlakozók | `data-vault-protected-connectors` | `F190` | `tools_home` | `mod-workbench` | `src/components/DataAnalyticsPanel.tsx` | 2 |
| PDF Összefűzés, Szétvágás & Aláírás-előkészítés | `office-pdf-merge-split-sign` | `F191` | `tools_home` | `mod-workbench` | `src/components/DocumentOfficePanel.tsx` | 2 |
| Dokumentum-sablonok Kitöltése | `office-document-templates` | `F192` | `tools_home` | `mod-workbench` | `src/components/DocumentOfficePanel.tsx` | 2 |
| Levél-szerkesztő & Stílus-javító | `office-letter-style-rewriter` | `F193` | `tools_home` | `mod-workbench` | `src/components/DocumentOfficePanel.tsx` | 2 |
| Hosszú Dokumentumok Összefoglalója | `office-long-doc-summarizer` | `F194` | `tools_home` | `mod-workbench` | `src/components/DocumentOfficePanel.tsx` | 2 |
| Dokumentum-összehasonlítás (LCS Diff) | `office-document-diff-lcs` | `F195` | `tools_home` | `mod-workbench` | `src/components/DocumentOfficePanel.tsx` | 2 |
| Személyes Adatok Anonimizálása / Maszkolása | `office-hu-pii-redactor` | `F196` | `tools_home` | `mod-workbench` | `src/components/DocumentOfficePanel.tsx` | 2 |
| Szabályalapú Mappa-rendező (Workspace Védelemmel) | `office-confined-folder-organizer` | `F197` | `tools_home` | `mod-workbench` | `src/components/DocumentOfficePanel.tsx` | 2 |
| Archiválás & Helyi Teljes Szöveges Keresés | `office-local-archive-search` | `F198` | `tools_home` | `mod-workbench` | `src/components/DocumentOfficePanel.tsx` | 2 |
| QR / Vonalkód (EAN-13, Code128) Generátor & Olvasó | `office-qr-barcode-svg` | `F199` | `tools_home` | `mod-workbench` | `src/components/DocumentOfficePanel.tsx` | 2 |
| Jegyzet-sablonok (Megbeszélés, Projekt, Napló) | `office-note-templates` | `F200` | `tools_home` | `mod-workbench` | `src/components/DocumentOfficePanel.tsx` | 2 |
| Home Assistant Mélyebb Integráció | `integ-home-assistant-deep` | `F221` | `tools_home` | `mod-personal-life` | `src/components/IntegrationsHubPanel.tsx` | 2 |
| MQTT Téma-böngésző (+/#) & Szabály-trigger | `integ-mqtt-topic-trigger` | `F222` | `tools_home` | `mod-personal-life` | `src/components/IntegrationsHubPanel.tsx` | 2 |
| Zigbee2MQTT / Z-Wave Átjáró Integráció | `integ-zigbee2mqtt-zwave` | `F223` | `tools_home` | `mod-personal-life` | `src/components/IntegrationsHubPanel.tsx` | 2 |
| Naptár ICS / CalDAV (OAuth nélkül) | `integ-caldav-ics-calendar` | `F224` | `tools_home` | `mod-personal-life` | `src/components/IntegrationsHubPanel.tsx` | 2 |
| Nextcloud / WebDAV Fájlcsatlakozó | `integ-nextcloud-webdav` | `F225` | `tools_home` | `mod-personal-life` | `src/components/IntegrationsHubPanel.tsx` | 2 |
| Immich / Photoprism Fotókereső | `integ-immich-photoprism` | `F226` | `tools_home` | `mod-personal-life` | `src/components/IntegrationsHubPanel.tsx` | 2 |
| Paperless-ngx OCR & PII-védett Kereső | `integ-paperless-ngx` | `F227` | `tools_home` | `mod-personal-life` | `src/components/IntegrationsHubPanel.tsx` | 2 |
| Plex / Jellyfin Médiaszerver Vezérlés | `integ-plex-jellyfin-media` | `F228` | `tools_home` | `mod-personal-life` | `src/components/IntegrationsHubPanel.tsx` | 2 |
| Pi-hole / AdGuard Home Statisztika & Szűrés | `integ-pihole-adguard-dns` | `F229` | `tools_home` | `mod-personal-life` | `src/components/IntegrationsHubPanel.tsx` | 2 |
| Uptime Kuma / Grafana / Prometheus Csatlakozó | `integ-prometheus-uptime-grafana` | `F230` | `tools_home` | `mod-personal-life` | `src/components/IntegrationsHubPanel.tsx` | 2 |
| Szerepkör-sablon könyvtár | `agent-role-template-library` | `F231` | `agents` | `mod-agents-roster` | `src/components/AgentRolesCollabPanel.tsx` | 2 |
| Csapat-sablonok 1 kattintásra | `agent-team-one-click-templates` | `F232` | `agents` | `mod-agents-roster` | `src/components/AgentRolesCollabPanel.tsx` | 2 |
| Ágens-vitázó mód (Pro / Kontra + Döntőbíró) | `agent-debate-mode-pro-contra-judge` | `F233` | `agents` | `mod-agents-roster` | `src/components/AgentRolesCollabPanel.tsx` | 2 |
| Hangnem és stílus profilok ágensenként | `agent-tone-style-profiles` | `F234` | `agents` | `mod-agents-roster` | `src/components/AgentRolesCollabPanel.tsx` | 2 |
| Ágens teljesítmény-kártya | `agent-performance-cards` | `F235` | `agents` | `mod-agents-roster` | `src/components/AgentRolesCollabPanel.tsx` | 2 |
| Ágens felelősségi mátrix | `agent-responsibility-matrix` | `F236` | `agents` | `mod-agents-roster` | `src/components/AgentRolesCollabPanel.tsx` | 2 |
| Strukturált ágens-átadás (Handoff protokoll) | `agent-structured-handoff-protocol` | `F237` | `agents` | `mod-agents-roster` | `src/components/AgentRolesCollabPanel.tsx` | 2 |
| Ágens sandbox száraz-futás teszt | `agent-sandbox-dry-run-tester` | `F238` | `agents` | `mod-agents-roster` | `src/components/AgentRolesCollabPanel.tsx` | 2 |
| Ágens export/import JSON (titkok nélkül) | `agent-bundle-export-import-clean` | `F239` | `agents` | `mod-agents-roster` | `src/components/AgentRolesCollabPanel.tsx` | 2 |
| Közösségi ágens-sablon import (Whitelist + SSRF védelem) | `agent-community-template-import-whitelist` | `F240` | `agents` | `mod-agents-roster` | `src/components/AgentRolesCollabPanel.tsx` | 2 |
| Személyes adat-leltár (Data Inventory) | `privacy-personal-data-inventory` | `F241` | `system_security` | `mod-autonomy` | `src/components/PrivacyCompliancePanel.tsx` | 2 |
| Elfelejtés joga varázsló (Dry-Run + Audit-lánc védelemmel) | `privacy-right-to-be-forgotten-wizard` | `F242` | `system_security` | `mod-autonomy` | `src/components/PrivacyCompliancePanel.tsx` | 2 |
| Bejövő PII-felismerő és magyar maszkoló | `privacy-inbound-pii-detector-masker` | `F243` | `system_security` | `mod-autonomy` | `src/components/PrivacyCompliancePanel.tsx` | 2 |
| Adatmegőrzési szabályok (Retention) | `privacy-data-retention-rules` | `F244` | `system_security` | `mod-autonomy` | `src/components/PrivacyCompliancePanel.tsx` | 2 |
| Személyes adat-hozzáférési napló | `privacy-personal-access-logs` | `F245` | `system_security` | `mod-autonomy` | `src/components/PrivacyCompliancePanel.tsx` | 2 |
| Kimenő adat-ellenőrző (Outbound Inspector) | `privacy-outbound-data-inspector` | `F246` | `system_security` | `mod-autonomy` | `src/components/PrivacyCompliancePanel.tsx` | 2 |
| Helyi adatvédelmi mód érzékeny PII-hez | `privacy-local-only-sensitive-mode` | `F247` | `system_security` | `mod-autonomy` | `src/components/PrivacyCompliancePanel.tsx` | 2 |
| Titkosított Vault mappák (AES-256-GCM + scrypt) | `privacy-aes-vault-encrypted-folders` | `F248` | `system_security` | `mod-autonomy` | `src/components/PrivacyCompliancePanel.tsx` | 2 |
| Jelszóvédett adat-export és visszafejtés | `privacy-password-protected-exports` | `F249` | `system_security` | `mod-autonomy` | `src/components/PrivacyCompliancePanel.tsx` | 2 |
| Adatvédelmi hatásjegyzetek és adatáramlás áttekintő | `privacy-impact-notes-transparency` | `F250` | `system_security` | `mod-autonomy` | `src/components/PrivacyCompliancePanel.tsx` | 2 |
| Szokásból automatikus szabály javaslatok | `autonomy-habit-to-rule-suggestions` | `F251` | `system_security` | `mod-autonomy` | `src/components/AdvancedAutonomyPanel.tsx` | 2 |
| Öngyógyító szabály-javítások | `autonomy-self-healing-rule-repairs` | `F252` | `system_security` | `mod-autonomy` | `src/components/AdvancedAutonomyPanel.tsx` | 2 |
| A/B kísérleti mód (Experiment Mode) | `autonomy-experiment-ab-mode` | `F253` | `system_security` | `mod-autonomy` | `src/components/AdvancedAutonomyPanel.tsx` | 2 |
| Cselekvési terv előnézet nagy műveletek előtt | `autonomy-action-plan-preview` | `F254` | `system_security` | `mod-autonomy` | `src/components/AdvancedAutonomyPanel.tsx` | 2 |
| Kockázatalapú végrehajtás és utólagos riasztás | `autonomy-risk-based-post-alert-mode` | `F255` | `system_security` | `mod-autonomy` | `src/components/AdvancedAutonomyPanel.tsx` | 2 |
| Napi "Mit tanultál?" összefoglaló | `autonomy-daily-lessons-digest` | `F256` | `system_security` | `mod-autonomy` | `src/components/AdvancedAutonomyPanel.tsx` | 2 |
| Hosszú feladat ellenőrzőpontok és folytatás | `autonomy-long-task-checkpoints-resume` | `F257` | `system_security` | `mod-autonomy` | `src/components/AdvancedAutonomyPanel.tsx` | 2 |
| Erőforrás-tudatos ütemezési kapu (CPU/RAM/Hő) | `autonomy-resource-aware-scheduling` | `F258` | `system_security` | `mod-autonomy` | `src/components/AdvancedAutonomyPanel.tsx` | 2 |
| Költséghatékonysági robotpilóta | `autonomy-cost-efficiency-autopilot` | `F259` | `system_security` | `mod-autonomy` | `src/components/AdvancedAutonomyPanel.tsx` | 2 |
| Heti önértékelő benchmark trend | `autonomy-weekly-self-eval-benchmark-trend` | `F260` | `system_security` | `mod-autonomy` | `src/components/AdvancedAutonomyPanel.tsx` | 2 |
| Helyi ébresztőszó-észlelés | `voice-local-wake-word` | `F261` | `tools_home` | `mod-personal-life` | `src/components/VoiceSpeechPanel.tsx` | 2 |
| Offline beszédfelismerés kis modellel | `voice-offline-stt-model` | `F262` | `tools_home` | `mod-personal-life` | `src/components/VoiceSpeechPanel.tsx` | 2 |
| Magyar felolvasás helyi motorral | `voice-hungarian-local-tts` | `F263` | `tools_home` | `mod-personal-life` | `src/components/VoiceSpeechPanel.tsx` | 2 |
| Hangparancsok az okosotthonhoz | `voice-smarthome-commands` | `F264` | `tools_home` | `mod-personal-life` | `src/components/VoiceSpeechPanel.tsx` | 2 |
| Hangos napi összefoglaló | `voice-spoken-daily-summary` | `F265` | `tools_home` | `mod-personal-life` | `src/components/VoiceSpeechPanel.tsx` | 2 |
| Beszélgetés-mód és LAN/HTTP mikrofon-útmutató | `voice-browser-conversation-mode` | `F266` | `tools_home` | `mod-personal-life` | `src/components/VoiceSpeechPanel.tsx` | 2 |
| Telegram hangüzenet-válasz | `voice-telegram-ogg-reply` | `F267` | `tools_home` | `mod-personal-life` | `src/components/VoiceSpeechPanel.tsx` | 2 |
| Hang-profil (sebesség, hangmagasság, hang) | `voice-profile-speed-pitch` | `F268` | `tools_home` | `mod-personal-life` | `src/components/VoiceSpeechPanel.tsx` | 2 |
| Éjszakai csendes hangmód | `voice-night-quiet-mode` | `F269` | `tools_home` | `mod-personal-life` | `src/components/VoiceSpeechPanel.tsx` | 2 |
| Hang-visszajelzés a műveletekre | `voice-action-feedback-cues` | `F270` | `tools_home` | `mod-personal-life` | `src/components/VoiceSpeechPanel.tsx` | 2 |
| Gyors LAN-fájlmegosztás QR kóddal | `fileshare-lan-qr-share` | `F271` | `tools_home` | `mod-personal-life` | `src/components/FileShareHubPanel.tsx` | 2 |
| Vágólap-szinkron eszközök közt | `fileshare-cross-device-clipboard` | `F272` | `tools_home` | `mod-personal-life` | `src/components/FileShareHubPanel.tsx` | 2 |
| Syncthing integráció | `fileshare-syncthing-integration` | `F273` | `tools_home` | `mod-personal-life` | `src/components/FileShareHubPanel.tsx` | 2 |
| Letöltés-kezelő URL-ből mappába | `fileshare-download-manager` | `F274` | `tools_home` | `mod-personal-life` | `src/components/FileShareHubPanel.tsx` | 2 |
| Fájlkereső név és tartalom alapján | `fileshare-workspace-search` | `F275` | `tools_home` | `mod-personal-life` | `src/components/FileShareHubPanel.tsx` | 2 |
| Duplikált fájl kereső SHA-256 alapon | `fileshare-duplicate-finder` | `F276` | `tools_home` | `mod-personal-life` | `src/components/FileShareHubPanel.tsx` | 2 |
| Mappa-megfigyelő szabálymotor | `fileshare-folder-watcher-rules` | `F277` | `tools_home` | `mod-personal-life` | `src/components/FileShareHubPanel.tsx` | 2 |
| Biztonságos, lejáró ideiglenes linkek | `fileshare-expiring-temp-links` | `F278` | `tools_home` | `mod-personal-life` | `src/components/FileShareHubPanel.tsx` | 2 |
| Helyi kép-feltöltés és metaadat-tisztítás | `fileshare-image-upload-processor` | `F279` | `tools_home` | `mod-personal-life` | `src/components/FileShareHubPanel.tsx` | 2 |
| Letölthető jelentés-csomagok | `fileshare-downloadable-report-bundles` | `F280` | `tools_home` | `mod-personal-life` | `src/components/FileShareHubPanel.tsx` | 2 |
| 300/300 Funkció-önteszt jegyzék | `qa-feature-self-test-registry` | `F291` | `system_security` | `mod-system-ops` | `src/components/TestingQualityPanel.tsx` | 2 |
| Kaosz-teszt szimuláció | `qa-chaos-test-suite` | `F292` | `system_security` | `mod-system-ops` | `src/components/TestingQualityPanel.tsx` | 2 |
| Pi és Host terhelés-benchmark | `qa-pi-load-benchmark` | `F293` | `system_security` | `mod-system-ops` | `src/components/TestingQualityPanel.tsx` | 2 |
| UI-regressziós pillanatkép-ellenőrzés | `qa-ui-regression-snapshot` | `F294` | `system_security` | `mod-system-ops` | `src/components/TestingQualityPanel.tsx` | 2 |
| CI biztonsági tesztcsomag | `qa-security-ci-suite` | `F295` | `system_security` | `mod-system-ops` | `src/components/TestingQualityPanel.tsx` | 2 |
| Offline mock-szolgáltató tesztcsomag | `qa-offline-mock-provider-pack` | `F296` | `system_security` | `mod-system-ops` | `src/components/TestingQualityPanel.tsx` | 2 |
| Nem-romboló frissítés-szimuláció | `qa-upgrade-simulation` | `F297` | `system_security` | `mod-system-ops` | `src/components/TestingQualityPanel.tsx` | 2 |
| Telepítő-tesztmátrix (jelszó/Pi/x64) | `qa-installer-test-matrix` | `F298` | `system_security` | `mod-system-ops` | `src/components/TestingQualityPanel.tsx` | 2 |
| Dokumentáció és CLI parancs-ellenőrző | `qa-documentation-command-verifier` | `F299` | `system_security` | `mod-system-ops` | `src/components/TestingQualityPanel.tsx` | 2 |
| Változás-hatás elemző | `qa-change-impact-analyzer` | `F300` | `system_security` | `mod-system-ops` | `src/components/TestingQualityPanel.tsx` | 2 |
| Beépített Vezérelhető Böngésző | `builtin-browser-controller` | `CORE` | `tools_home` | `mod-personal-life` | `src/components/AgentStudioPanel.tsx` | 2 |
| Google Workspace, Több-AI és Egyedi API Központ | `universal-connector-hub` | `CORE` | `tools_home` | `mod-personal-life` | `src/components/AgentStudioPanel.tsx` | 2 |
| Távoli elérés és telefonok | `remote-access-mobile` | `CORE` | `system_security` | `mod-system-ops` | `src/components/RemoteAccessPanel.tsx` | 2 |
| Automaták, Konszenzus, Tudástár & Napi Brief | `agent-studio-pro-suite` | `CORE` | `tools_home` | `mod-personal-life` | `src/components/AgentStudioProSection.tsx` | 2 |
