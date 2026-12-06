export type MainMenuId =
  | 'today'
  | 'chat'
  | 'agents'
  | 'tools_home'
  | 'automations'
  | 'models_keys'
  | 'system_security';

export type ViewRouteId =
  | 'overview'
  | 'swarm'
  | 'agents'
  | 'memory'
  | 'workbench'
  | 'terminal'
  | 'ecosystem'
  | 'models'
  | 'mcp'
  | 'autonomy'
  | 'system'
  | 'settings'
  | 'modules';

export interface MainMenuDefinition {
  id: MainMenuId;
  labelHu: string;
  shortLabelHu: string;
  descriptionHu: string;
  defaultView: ViewRouteId;
  defaultSubTab?: string;
  shortcut?: string;
}

export interface ModuleDefinition {
  id: string;
  nameHu: string;
  descriptionHu: string;
  mainMenu: MainMenuId;
  viewId: ViewRouteId;
  subTab?: string;
  locked?: boolean;
}

export interface FeatureManifestEntry {
  id: string;
  name: string;
  keywords: string[];
  description: string;
  component: string;
  oldLocation: string;
  newLocation: string;
  mainMenu: MainMenuId;
  targetView: ViewRouteId;
  targetSubTab?: string;
  targetInnerTab?: string;
  moduleId: string;
  clickDepth: 0 | 1 | 2 | 3;
  legacyAliases?: string[];
  isAdvanced?: boolean;
}

export const MAIN_MENUS: MainMenuDefinition[] = [
  {
    id: 'today',
    labelHu: 'Ma',
    shortLabelHu: 'Ma',
    descriptionHu: 'Rendszerállapot, teendők, gyors műveletek, éjszakai jelentés és napi keret.',
    defaultView: 'overview',
    shortcut: 'g → o',
  },
  {
    id: 'chat',
    labelHu: 'Beszélgetés',
    shortLabelHu: 'Beszélgetés',
    descriptionHu: 'Swarm csapat-chat, hangvezérlés, gyors műveleti kártyák, Kanban és ötletek.',
    defaultView: 'swarm',
    shortcut: 'g → c',
  },
  {
    id: 'agents',
    labelHu: 'Ágensek',
    shortLabelHu: 'Ágensek',
    descriptionHu: 'AI csapattagok, memória és tudástár, küldetések és személyiség-beállítások.',
    defaultView: 'agents',
    shortcut: 'g → a',
  },
  {
    id: 'tools_home',
    labelHu: 'Eszközök és otthon',
    shortLabelHu: 'Eszközök',
    descriptionHu: 'Okosotthon és LAN eszközök, munkapad, terminál, valamint személyes napló és pénzügy.',
    defaultView: 'workbench',
    defaultSubTab: 'missions',
    shortcut: 'g → w',
  },
  {
    id: 'automations',
    labelHu: 'Automatizmusok',
    shortLabelHu: 'Automatizmusok',
    descriptionHu: 'Munkafolyamatok, szabálymotor, e-mail, naptár, RSS, webhookok és rutinok.',
    defaultView: 'ecosystem',
    defaultSubTab: 'workflows',
  },
  {
    id: 'models_keys',
    labelHu: 'Modellek és kulcsok',
    shortLabelHu: 'Modellek',
    descriptionHu: 'AI router, kulcs-pool és Google Cloud kvóták, helyi Ollama, MCP és skillek.',
    defaultView: 'models',
    shortcut: 'g → k',
  },
  {
    id: 'system_security',
    labelHu: 'Rendszer és biztonság',
    shortLabelHu: 'Rendszer',
    descriptionHu: 'Autonómia-vezérlő, beállítások, üzemeltetés, infrastruktúra és látható funkciók.',
    defaultView: 'autonomy',
    shortcut: 'g → t',
  },
];

export const MOBILE_PRIMARY_MENU_IDS: MainMenuId[] = ['today', 'chat', 'agents', 'tools_home'];

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  {
    id: 'mod-today',
    nameHu: 'Ma (Kezdőlap)',
    descriptionHu: 'Rendszerállapot, figyelmet kérő tételek, gyors műveletek és napi összefoglaló.',
    mainMenu: 'today',
    viewId: 'overview',
    locked: true,
  },
  {
    id: 'mod-chat',
    nameHu: 'Beszélgetés & Kanban',
    descriptionHu: 'Több-ágens Swarm chat, hangbevitel, Kanban feladatok, ötletláda és műtermékek.',
    mainMenu: 'chat',
    viewId: 'swarm',
  },
  {
    id: 'mod-agents-roster',
    nameHu: 'Ágensek & Szervezet',
    descriptionHu: 'Ágens-csapat, szerepkörök, láncmodellek, benchmarkok és mesh hálózat.',
    mainMenu: 'agents',
    viewId: 'agents',
  },
  {
    id: 'mod-memory',
    nameHu: 'Memória, RAG & Wiki',
    descriptionHu: 'Tudásgráf, éjszakai álmodás, helyi dokumentumkereső (RAG) és Obsidian Wiki.',
    mainMenu: 'agents',
    viewId: 'memory',
  },
  {
    id: 'mod-workbench',
    nameHu: 'Munkapad & Fejlesztőstúdió',
    descriptionHu: 'Küldetések, saját eszközök, mélykutatás, API/SQL tesztelő, DevOps és kreatív stúdió.',
    mainMenu: 'tools_home',
    viewId: 'workbench',
  },
  {
    id: 'mod-terminal',
    nameHu: 'Terminál',
    descriptionHu: 'Élő parancssori munkamenetek, felvételek és kimenet küldése a chatbe.',
    mainMenu: 'tools_home',
    viewId: 'terminal',
  },
  {
    id: 'mod-personal-life',
    nameHu: 'Személyes élet, Pénzügy & Okosotthon',
    descriptionHu: 'Szokások, kiadások, napló, listák, okmányszéf, árfigyelő, receptek és Home Assistant.',
    mainMenu: 'tools_home',
    viewId: 'ecosystem',
    subTab: 'smarthome',
  },
  {
    id: 'mod-automations',
    nameHu: 'Automatizmusok & Csatornák',
    descriptionHu: 'Munkafolyamatok, webhookok, RSS, e-mail (IMAP/SMTP), naptár, GitHub és figyelők.',
    mainMenu: 'automations',
    viewId: 'ecosystem',
    subTab: 'workflows',
  },
  {
    id: 'mod-models',
    nameHu: 'Modellek, Kulcsok & Ollama',
    descriptionHu: 'AI router, kulcs-pool, kvótafigyelő, helyi Ollama és OpenAI gateway.',
    mainMenu: 'models_keys',
    viewId: 'models',
  },
  {
    id: 'mod-mcp',
    nameHu: 'MCP Bővítmények, Skillek & Botok',
    descriptionHu: 'MCP szerverek, Skill Store, webkereső/böngésző, Telegram/Discord/Slack csatornák.',
    mainMenu: 'models_keys',
    viewId: 'mcp',
  },
  {
    id: 'mod-autonomy',
    nameHu: 'Autonómia & Garanciák',
    descriptionHu: 'Egységes autonómia-mód választó, LOCKDOWN vészleállító, LAN 12-adapter és szabályok.',
    mainMenu: 'system_security',
    viewId: 'autonomy',
  },
  {
    id: 'mod-system-ops',
    nameHu: 'Üzemeltetés, Szerver & Eszközlabor',
    descriptionHu: 'Mentések, frissítések, Docker/SSH fürt, hardver szenzorok, költöztetés és tervezőstúdió.',
    mainMenu: 'system_security',
    viewId: 'system',
  },
  {
    id: 'mod-settings',
    nameHu: 'Beállítások & Funkciók',
    descriptionHu: 'Rendszerbeállítások, jelszózár, egyszerű/haladó mód és modul-kapcsoló.',
    mainMenu: 'system_security',
    viewId: 'settings',
    locked: true,
  },
];

export const INTERNAL_SHELL_COMPONENTS = [
  'CommandPalette.tsx',
  'InfoHint.tsx',
  'OnboardingWizard.tsx',
  'PWAControls.tsx',
  'SharedPrimitives.tsx',
] as const;

export const FEATURE_MANIFEST: FeatureManifestEntry[] = [
  // =========================================================================
  // 1. MA (overview)
  // =========================================================================
  {
    id: 'today-system-status',
    name: 'Ma: Rendszer- és szolgáltatás állapotjelzők',
    keywords: ['ma', 'áttekintő', 'állapot', 'ollama', 'kulcsok', 'tárhely', 'hőmérséklet', 'overview', 'status'],
    description: 'Zöld/piros jelzések a szolgáltatásról, helyi Ollamáról, AI kulcsokról, tárhelyről és hőmérsékletről.',
    component: 'src/components/OverviewDashboard.tsx',
    oldLocation: 'Áttekintő > Gép Állapota',
    newLocation: 'Ma > Rendszerállapot sáv',
    mainMenu: 'today',
    targetView: 'overview',
    moduleId: 'mod-today',
    clickDepth: 0,
    legacyAliases: ['overview', 'home', 'today'],
  },
  {
    id: 'today-attention-list',
    name: 'Ma: Mi kér figyelmet (jóváhagyások, hibák, riasztások)',
    keywords: ['figyelem', 'jóváhagyás', 'hiba', 'riasztás', 'lockdown', 'pending', 'approvals'],
    description: 'Azonnal intézendő jóváhagyások, MCP telepítési kérelmek, phoenix mentés és figyelmeztetések.',
    component: 'src/components/OverviewDashboard.tsx',
    oldLocation: 'Áttekintő + Rendszer',
    newLocation: 'Ma > Mi kér figyelmet',
    mainMenu: 'today',
    targetView: 'overview',
    moduleId: 'mod-today',
    clickDepth: 0,
  },
  {
    id: 'today-quick-actions',
    name: 'Ma: Átrendezhető gyors műveletek',
    keywords: ['gyors művelet', 'küldetés', 'gyorsjavító', 'doctor', 'mentor', 'actions'],
    description: 'Testreszabható és átrendezhető gyorsgombok (új küldetés, gyorsjavító, chat, mentés, Ollama).',
    component: 'src/components/OverviewDashboard.tsx',
    oldLocation: 'Áttekintő fejléc gombok',
    newLocation: 'Ma > Gyors műveletek',
    mainMenu: 'today',
    targetView: 'overview',
    moduleId: 'mod-today',
    clickDepth: 0,
  },
  {
    id: 'today-autonomy-summary',
    name: 'Ma: Autonómia összegző és vészleállító',
    keywords: ['autonómia', 'vészleállító', 'lockdown', 'garanciák', 'stop'],
    description: 'Aktív autonómia-szint, a 3 sérthetetlen garancia állapota és gyors vészleállító gomb.',
    component: 'src/components/OverviewDashboard.tsx',
    oldLocation: 'Állapotszalag + Autonómia Központ',
    newLocation: 'Ma > Autonómia összegző',
    mainMenu: 'today',
    targetView: 'overview',
    moduleId: 'mod-today',
    clickDepth: 0,
  },
  {
    id: 'today-nightshift-morning',
    name: 'Ma: Reggeli „Mit csinált az éjjel” jelentés',
    keywords: ['éjszaka', 'reggeli', 'jelentés', 'visszavonás', 'nightshift', 'morning report'],
    description: 'Az éjszakai automatikus feladatok összefoglalója és egykattintásos visszavonási lehetőségek.',
    component: 'src/components/OverviewDashboard.tsx',
    oldLocation: 'Áttekintő > Mit csinált az éjjel',
    newLocation: 'Ma > Éjszakai műszak jelentés',
    mainMenu: 'today',
    targetView: 'overview',
    moduleId: 'mod-today',
    clickDepth: 0,
  },
  {
    id: 'today-budget-activity',
    name: 'Ma: Költségkeret, előrejelzés és legutóbbi tevékenységek',
    keywords: ['költség', 'keret', 'dollár', 'tevékenység', 'napló', 'budget', 'spend'],
    description: 'Napi és havi várható AI költés, megtakarítás és a legutóbbi rendszeresemények.',
    component: 'src/components/OverviewDashboard.tsx',
    oldLocation: 'Áttekintő > AI Költségkeret',
    newLocation: 'Ma > Költségek és aktivitás',
    mainMenu: 'today',
    targetView: 'overview',
    moduleId: 'mod-today',
    clickDepth: 0,
  },
  {
    id: 'today-omnisearch-xp-widgets',
    name: 'Ma: Mindent-kereső, XP profil, Időjárás, Uptime, Szokások, RSS, Álom és Időkapszula',
    keywords: ['mindent-kereső', 'omnisearch', 'xp', 'időjárás', 'uptime', 'ssl', 'rss', 'álom', 'időkapszula', 'widget'],
    description: 'Globális kereső, napi XP sáv, helyi időjárás és biztonsági pontszám, uptime/SSL, RSS briefing, szokások, álom digest és saját állapotdobozok.',
    component: 'src/components/OverviewDashboard.tsx',
    oldLocation: 'Áttekintő > Kártyák és Mindent-kereső',
    newLocation: 'Ma > Részletes napi kártyák',
    mainMenu: 'today',
    targetView: 'overview',
    moduleId: 'mod-today',
    clickDepth: 1,
    isAdvanced: true,
  },

  // =========================================================================
  // 2. BESZÉLGETÉS (swarm)
  // =========================================================================
  {
    id: 'chat-swarm-threads',
    name: 'Swarm Csapat-beszélgetés, szálak és hangvezérlés',
    keywords: ['chat', 'swarm', 'beszélgetés', 'üzenet', 'hang', 'mikrofon', 'tts', 'kép', 'szál', 'tanács'],
    description: 'Több szálas chat mappákkal, Összegzett/Csapat-szoba nézettel, tanács-vitával, kép/hang csatolmánnyal és TTS-sel.',
    component: 'src/components/SwarmChatView.tsx',
    oldLocation: 'Swarm Chat',
    newLocation: 'Beszélgetés > Csapat-beszélgetés',
    mainMenu: 'chat',
    targetView: 'swarm',
    moduleId: 'mod-chat',
    clickDepth: 1,
    legacyAliases: ['swarm', 'chat'],
  },
  {
    id: 'chat-action-cards',
    name: 'Chat műveleti kártyák (Kvóták, Eszközök, Állapot)',
    keywords: ['műveleti kártya', 'gyors kártya', 'okosotthon', 'kvóta', 'státusz', 'slash'],
    description: 'Strukturált inline műveleti kártyák a beszélgetésben meglévő API-k alapján (kulcs-kvóták, okosotthon kapcsoló, rendszerjelentés).',
    component: 'src/components/SwarmChatView.tsx',
    oldLocation: 'Új képesség (Swarm Chat)',
    newLocation: 'Beszélgetés > Beépített műveleti kártyák',
    mainMenu: 'chat',
    targetView: 'swarm',
    moduleId: 'mod-chat',
    clickDepth: 1,
  },
  {
    id: 'chat-kanban-ideas-artifacts',
    name: 'Kanban feladattábla, Ötletláda és Média műtermékek',
    keywords: ['kanban', 'feladat', 'ötletláda', 'média', 'kép', 'worker', 'swimlane', 'sprint'],
    description: 'Jobb oldali panel: Kanban oszlopok és automata munkás, pontozott Ötletláda és generált Média galéria.',
    component: 'src/components/SwarmChatView.tsx',
    oldLocation: 'Swarm Chat > Jobb oldali fiók',
    newLocation: 'Beszélgetés > Feladatok, Ötletek és Média',
    mainMenu: 'chat',
    targetView: 'swarm',
    targetSubTab: 'kanban',
    moduleId: 'mod-chat',
    clickDepth: 2,
  },

  // =========================================================================
  // 3. ÁGENSEK (agents, memory, workbench missions/research, system personas)
  // =========================================================================
  {
    id: 'agents-roster-org',
    name: 'Ágensek, Szervezeti fa, Modell-lánc és Benchmark',
    keywords: ['ágens', 'szervezet', 'csapat', 'modell lánc', 'benchmark', 'főnök', 'mesh', 'hierarchia'],
    description: 'Ágensek létrehozása és szerkesztése, tartalék modell-lánc, hangmód, MCP hozzáférés, benchmark rangsor és éjszakai futások.',
    component: 'src/components/OrgAgentsView.tsx',
    oldLocation: 'Ágensek & Szervezet',
    newLocation: 'Ágensek > Csapat és Szervezet',
    mainMenu: 'agents',
    targetView: 'agents',
    moduleId: 'mod-agents-roster',
    clickDepth: 1,
    legacyAliases: ['agents', 'org'],
  },
  {
    id: 'agents-memory-graph',
    name: 'Memória és Tudásgráf',
    keywords: ['memória', 'tudásgráf', 'vector', 'hibrid kereső', 'graph', 'memory'],
    description: 'Hibrid szemantikus emléktár, háromszintű memória (forró/meleg/hideg) és interaktív tudásgráf.',
    component: 'src/components/MemoryDreamingView.tsx',
    oldLocation: 'Memória, Álmodás & RAG > Memória & Tudásgráf',
    newLocation: 'Ágensek > Memória és Tudásgráf',
    mainMenu: 'agents',
    targetView: 'memory',
    targetSubTab: 'memory',
    moduleId: 'mod-memory',
    clickDepth: 2,
    legacyAliases: ['memory'],
  },
  {
    id: 'agents-dreaming-evolution',
    name: 'Éjszakai Álmodás (REM), SkillDraft és Reflexion',
    keywords: ['álmodás', 'rem', 'dream', 'skilldraft', 'reflexion', 'önjavítás'],
    description: 'Éjszakai memóriakonszolidáció, automatikus skill-vázlatok és ágens önreflexiós javaslatok.',
    component: 'src/components/MemoryDreamingView.tsx',
    oldLocation: 'Memória, Álmodás & RAG > Álmodás, SkillDraft & Reflexion',
    newLocation: 'Ágensek > Álmodás és Önfejlődés',
    mainMenu: 'agents',
    targetView: 'memory',
    targetSubTab: 'evolution',
    moduleId: 'mod-memory',
    clickDepth: 2,
  },
  {
    id: 'agents-local-rag-wiki',
    name: 'Lokális Dokumentumtár (RAG) és Obsidian Wiki Vault',
    keywords: ['rag', 'dokumentum', 'obsidian', 'wiki', 'jegyzet', 'backlink', 'daily note'],
    description: 'Helyi PDF/Markdown indexelő tudástár és kétirányú linkelt Obsidian Wiki napi jegyzettel.',
    component: 'src/components/MemoryDreamingView.tsx',
    oldLocation: 'Memória, Álmodás & RAG > Lokális RAG & Obsidian Wiki',
    newLocation: 'Ágensek > Tudástár (RAG) és Wiki',
    mainMenu: 'agents',
    targetView: 'memory',
    targetSubTab: 'rag',
    moduleId: 'mod-memory',
    clickDepth: 2,
  },
  {
    id: 'agents-obsidian-wiki',
    name: 'Obsidian Wiki Vault és Napi Jegyzet',
    keywords: ['obsidian', 'wiki', 'vault', 'jegyzet', 'markdown'],
    description: 'Markdown tudásbázis szerkesztő, visszahivatkozások és automatikus napi jegyzet.',
    component: 'src/components/MemoryDreamingView.tsx',
    oldLocation: 'Memória, Álmodás & RAG > Obsidian Wiki',
    newLocation: 'Ágensek > Tudástár és Wiki > Obsidian Wiki',
    mainMenu: 'agents',
    targetView: 'memory',
    targetSubTab: 'wiki',
    moduleId: 'mod-memory',
    clickDepth: 3,
  },
  {
    id: 'agents-personas-cognitive',
    name: 'Személyiségek (Persona), Ténybank, Célfák és Tervezőstúdió',
    keywords: ['persona', 'személyiség', 'ténybank', 'fact vault', 'célfa', 'döntési mátrix', 'rice', 'pert', 'handoff', 'kognitív'],
    description: 'Stílusujjlenyomat, személyes ténybank, hierarchikus célfák, döntési mátrixok, vörös csapat teszt és ügynök-átadási csővezeték.',
    component: 'src/components/Batch8SingularityPanel.tsx',
    oldLocation: 'Rendszer & Üzemeltetés > Tudás & Tervező Stúdió (Batch 8)',
    newLocation: 'Ágensek > Személyiségek és Tervezőstúdió',
    mainMenu: 'agents',
    targetView: 'system',
    targetSubTab: 'b8_omni',
    targetInnerTab: 'persona_style',
    moduleId: 'mod-agents-roster',
    clickDepth: 2,
  },

  // =========================================================================
  // 4. ESZKÖZÖK ÉS OTTHON (workbench, terminal, smarthome, personal life)
  // =========================================================================
  {
    id: 'tools-missions',
    name: 'Küldetések és Folyamat-felügyelet',
    keywords: ['küldetés', 'mission', 'munkapad', 'feladat', 'lépés'],
    description: 'Többlépéses autonóm küldetések indítása, követése és ellenőrzése.',
    component: 'src/components/WorkbenchView.tsx',
    oldLocation: 'Munkapad & Küldetések > Küldetések',
    newLocation: 'Eszközök és otthon > Munkapad > Küldetések',
    mainMenu: 'tools_home',
    targetView: 'workbench',
    targetSubTab: 'missions',
    moduleId: 'mod-workbench',
    clickDepth: 1,
    legacyAliases: ['workbench'],
  },
  {
    id: 'tools-dynamic-tools',
    name: 'Saját Eszközök (Sandbox JS / Python / Shell Builder)',
    keywords: ['saját eszköz', 'dynamic tool', 'sandbox_js', 'eszköz készítő'],
    description: 'Dinamikus egyedi eszközök létrehozása, tesztelése izolált sandboxban és ágensekhez rendelése.',
    component: 'src/components/WorkbenchView.tsx',
    oldLocation: 'Munkapad & Küldetések > Saját Eszközök',
    newLocation: 'Eszközök és otthon > Munkapad > Saját Eszközök',
    mainMenu: 'tools_home',
    targetView: 'workbench',
    targetSubTab: 'tools',
    moduleId: 'mod-workbench',
    clickDepth: 3,
  },
  {
    id: 'tools-deep-research',
    name: 'Mélykutatás (Deep Research)',
    keywords: ['mélykutatás', 'research', 'források', 'elemzés', 'riport'],
    description: 'Többlépcsős internetes és belső adatbázis-kutatás hivatkozott jelentéssel.',
    component: 'src/components/WorkbenchView.tsx',
    oldLocation: 'Munkapad & Küldetések > Mélykutatás',
    newLocation: 'Eszközök és otthon > Munkapad > Mélykutatás',
    mainMenu: 'tools_home',
    targetView: 'workbench',
    targetSubTab: 'research',
    moduleId: 'mod-workbench',
    clickDepth: 3,
  },
  {
    id: 'tools-api-sql',
    name: 'API Tesztelő & Helyi SQLite Adatbázis Böngésző',
    keywords: ['api', 'rest', 'sql', 'sqlite', 'adatbázis', 'lekérdezés'],
    description: 'HTTP végpont tesztelő és biztonságos helyi SQLite lekérdezés-futtató.',
    component: 'src/components/WorkbenchView.tsx',
    oldLocation: 'Munkapad & Küldetések > API & Adatbázis',
    newLocation: 'Eszközök és otthon > Munkapad > API és Adatbázis',
    mainMenu: 'tools_home',
    targetView: 'workbench',
    targetSubTab: 'api_sql',
    moduleId: 'mod-workbench',
    clickDepth: 3,
  },
  {
    id: 'tools-diff-pr-review',
    name: 'Kód-összehasonlító & PR Átnéző',
    keywords: ['diff', 'pr', 'kód', 'review', 'összehasonlítás'],
    description: 'Két kódváltozat soronkénti összehasonlítása és AI alapú kódellenőrzés.',
    component: 'src/components/WorkbenchView.tsx',
    oldLocation: 'Munkapad & Küldetések > Kód-összehasonlító',
    newLocation: 'Eszközök és otthon > Munkapad > Kód-összehasonlító',
    mainMenu: 'tools_home',
    targetView: 'workbench',
    targetSubTab: 'diff_review',
    moduleId: 'mod-workbench',
    clickDepth: 3,
  },
  {
    id: 'tools-lang-flashcards',
    name: 'Nyelvtanulás & SM-2 Tanulókártyák',
    keywords: ['nyelv', 'tanulókártya', 'flashcard', 'sm-2', 'ismétlés'],
    description: 'Időzített ismétlésű tanulókártyák és nyelvi gyakorló modul.',
    component: 'src/components/WorkbenchView.tsx',
    oldLocation: 'Munkapad & Küldetések > Nyelv & Tanulókártyák',
    newLocation: 'Eszközök és otthon > Munkapad > Tanulókártyák',
    mainMenu: 'tools_home',
    targetView: 'workbench',
    targetSubTab: 'lang_learn',
    moduleId: 'mod-workbench',
    clickDepth: 3,
  },
  {
    id: 'tools-model-arena',
    name: 'Modell-összehasonlító Aréna',
    keywords: ['aréna', 'modell összehasonlító', 'arena', 'benchmark', 'prompt'],
    description: 'Ugyanazon prompt párhuzamos futtatása több modellen az eredmények összevetéséhez.',
    component: 'src/components/WorkbenchView.tsx',
    oldLocation: 'Munkapad & Küldetések > Modell-összehasonlító',
    newLocation: 'Eszközök és otthon > Munkapad > Modell-aréna',
    mainMenu: 'tools_home',
    targetView: 'workbench',
    targetSubTab: 'arena',
    moduleId: 'mod-workbench',
    clickDepth: 3,
  },
  {
    id: 'tools-devops-xray',
    name: 'Fejlesztői Ellenőrző (Röntgen, CVE, Regex/Cron, Terhelés, DB, SEO)',
    keywords: ['devops', 'cve', 'röntgen', 'regex', 'cron', 'terhelésteszt', 'dockerfile', 'seo', 'batch3'],
    description: 'Kódbázis függőségi gráf, csomag sebezhetőség (CVE), regex/cron generátor, web terhelésteszt, DB/Docker lint és SEO elemző.',
    component: 'src/components/Batch3DevOpsPanel.tsx',
    oldLocation: 'Munkapad & Küldetések > Fejlesztői Ellenőrző (Batch 3)',
    newLocation: 'Eszközök és otthon > Munkapad > Fejlesztői Ellenőrző',
    mainMenu: 'tools_home',
    targetView: 'workbench',
    targetSubTab: 'devops',
    moduleId: 'mod-workbench',
    clickDepth: 3,
  },
  {
    id: 'tools-data-creative',
    name: 'Adat, QR, Grafikonszerkesztő & Színkontraszt Stúdió',
    keywords: ['adat', 'qr', 'grafikon', 'svg', 'json', 'sql', 'jwt', 'base64', 'kontraszt', 'exif', 'batch3'],
    description: 'Táblázat-elemző és SVG grafikon, offline QR kód és EXIF tisztító, JSON/SQL/JWT átalakító, WCAG kontraszt és digitális aláírás.',
    component: 'src/components/Batch3DataCreativePanel.tsx',
    oldLocation: 'Munkapad & Küldetések > Adat, QR & Képek (Batch 3)',
    newLocation: 'Eszközök és otthon > Munkapad > Adat, QR és Képek',
    mainMenu: 'tools_home',
    targetView: 'workbench',
    targetSubTab: 'data_creative',
    moduleId: 'mod-workbench',
    clickDepth: 3,
  },
  {
    id: 'tools-omni-studio',
    name: 'Kreatív & Okos Eszközök (Mini-App, Mock API, Vita, Matematikai grafikon, Diák)',
    keywords: ['mini-app', 'mock api', 'vita', 'matematika', 'logó', 'svg', 'bank csv', 'titkos üzenet', 'burn note', 'dia', 'batch4'],
    description: 'Önkiszolgáló Mini-App készítő, Live API Mock szerver, Több-ágens Vitaszínház, függvényrajzoló, banki CSV, egyszeri üzenet és diasor.',
    component: 'src/components/Batch4OmniWorkbenchPanel.tsx',
    oldLocation: 'Munkapad & Küldetések > Kreatív & Okos Eszközök (Batch 4)',
    newLocation: 'Eszközök és otthon > Munkapad > Kreatív és Okos Eszközök',
    mainMenu: 'tools_home',
    targetView: 'workbench',
    targetSubTab: 'omni_b4',
    moduleId: 'mod-workbench',
    clickDepth: 3,
  },
  {
    id: 'tools-terminal-pty',
    name: 'Webes Terminál (PTY), Munkamenetek és Felvételek',
    keywords: ['terminál', 'shell', 'parancssor', 'pty', 'bash', 'felvétel'],
    description: 'Interaktív webes parancssor, munkamenet-felvételek és az utolsó 50 sor küldése a Swarm chatbe.',
    component: 'src/components/TerminalView.tsx',
    oldLocation: 'Terminál',
    newLocation: 'Eszközök és otthon > Terminál',
    mainMenu: 'tools_home',
    targetView: 'terminal',
    moduleId: 'mod-terminal',
    clickDepth: 2,
    legacyAliases: ['terminal'],
  },
  {
    id: 'home-smarthome-ha',
    name: 'Okosotthon (Home Assistant REST & MQTT) & Szobatérkép',
    keywords: ['okosotthon', 'home assistant', 'mqtt', 'lámpa', 'kapcsoló', 'szoba', 'iot', 'smarthome'],
    description: 'Home Assistant entitások és MQTT vezérlése, szobákhoz rendelt eszközök és szokástanuló javaslatok.',
    component: 'src/components/EcosystemView.tsx',
    oldLocation: 'Automatizálás & Hub > Okosotthon',
    newLocation: 'Eszközök és otthon > Okosotthon',
    mainMenu: 'tools_home',
    targetView: 'ecosystem',
    targetSubTab: 'smarthome',
    moduleId: 'mod-personal-life',
    clickDepth: 2,
    legacyAliases: ['smarthome'],
  },
  {
    id: 'life-habits-focus',
    name: 'Napi Szokások & Pomodoro Fókuszidőzítő',
    keywords: ['szokás', 'habit', 'pomodoro', 'fókusz', 'időzítő'],
    description: 'Napi jó szokások követése, széria számláló és Pomodoro fókuszidőzítő.',
    component: 'src/components/EcosystemView.tsx',
    oldLocation: 'Automatizálás & Hub > Szokások & Fókusz',
    newLocation: 'Eszközök és otthon > Mindennapi élet > Szokások és Fókusz',
    mainMenu: 'tools_home',
    targetView: 'ecosystem',
    targetSubTab: 'habits',
    moduleId: 'mod-personal-life',
    clickDepth: 3,
  },
  {
    id: 'life-expenses-csv',
    name: 'Személyes Kiadáskövető & Banki CSV Import',
    keywords: ['kiadás', 'költség', 'pénzügy', 'csv', 'bank', 'kategória'],
    description: 'Napi költések rögzítése, kategória-összesítés és banki CSV import.',
    component: 'src/components/EcosystemView.tsx',
    oldLocation: 'Automatizálás & Hub > Kiadások & CSV',
    newLocation: 'Eszközök és otthon > Mindennapi élet > Kiadások',
    mainMenu: 'tools_home',
    targetView: 'ecosystem',
    targetSubTab: 'expenses',
    moduleId: 'mod-personal-life',
    clickDepth: 3,
  },
  {
    id: 'life-daily-journal',
    name: 'Napi Napló (Hangulat & Energiaszint)',
    keywords: ['napló', 'journal', 'hangulat', 'energia'],
    description: 'Személyes napi reflexiók, hangulat- és energiapontok rögzítése.',
    component: 'src/components/EcosystemView.tsx',
    oldLocation: 'Automatizálás & Hub > Napi Napló',
    newLocation: 'Eszközök és otthon > Mindennapi élet > Napi Napló',
    mainMenu: 'tools_home',
    targetView: 'ecosystem',
    targetSubTab: 'journal',
    moduleId: 'mod-personal-life',
    clickDepth: 3,
  },
  {
    id: 'life-lists-subs',
    name: 'Bevásárlólista, Közös Listák & Előfizetések',
    keywords: ['bevásárlólista', 'lista', 'előfizetés', 'garancia', 'subscriptions'],
    description: 'Telegrammal szinkronizált közös listák és havi előfizetés-/garancia-figyelő.',
    component: 'src/components/EcosystemView.tsx',
    oldLocation: 'Automatizálás & Hub > Bevásárlólista & Előfizetések',
    newLocation: 'Eszközök és otthon > Mindennapi élet > Listák és Előfizetések',
    mainMenu: 'tools_home',
    targetView: 'ecosystem',
    targetSubTab: 'lists_subs',
    moduleId: 'mod-personal-life',
    clickDepth: 3,
  },
  {
    id: 'life-portal-contacts-fx',
    name: 'Ismerősök, Csomagkövetés, Heti Étrend, Deviza & ÁFA',
    keywords: ['névjegy', 'ismerős', 'csomag', 'étrend', 'deviza', 'árfolyam', 'áfa', 'batch3'],
    description: 'Személyes névjegyzék, csomagkövető és megosztó linkek, heti menüszinkron és pénzügyi kalkulátorok.',
    component: 'src/components/Batch3LifePortalPanel.tsx',
    oldLocation: 'Automatizálás & Hub > Ismerősök, Csomagok & Valuta (Batch 3)',
    newLocation: 'Eszközök és otthon > Mindennapi élet > Névjegyek és Csomagok',
    mainMenu: 'tools_home',
    targetView: 'ecosystem',
    targetSubTab: 'life_portal',
    moduleId: 'mod-personal-life',
    clickDepth: 3,
  },
  {
    id: 'life-docsafe-price-recipes',
    name: 'Okmányszéf, Webshop Árfigyelő, Kamra Receptek & Életiránytű (OKR)',
    keywords: ['okmányszéf', 'garancia', 'árfigyelő', 'recept', 'kamra', 'okr', 'életiránytű', 'xp', 'batch4'],
    description: 'Titkosított irat- és garanciaszéf, webáruház árfigyelő, receptajánló a kamra alapján és OKR célkövető.',
    component: 'src/components/Batch4LifeAndAutopilotPanel.tsx',
    oldLocation: 'Automatizálás & Hub > Okmányszéf, Árfigyelő & Receptek (Batch 4)',
    newLocation: 'Eszközök és otthon > Mindennapi élet > Okmányszéf és Receptek',
    mainMenu: 'tools_home',
    targetView: 'ecosystem',
    targetSubTab: 'life_os_b4',
    moduleId: 'mod-personal-life',
    clickDepth: 3,
  },

  // =========================================================================
  // 5. AUTOMATIZMUSOK (ecosystem automation tabs + autonomy rules + routines)
  // =========================================================================
  {
    id: 'auto-workflows',
    name: 'Automatizált Munkafolyamatok (Trigger → Feltétel → Lépések)',
    keywords: ['munkafolyamat', 'workflow', 'trigger', 'automatizálás', 'pipeline', 'csővezeték'],
    description: 'Többlépcsős ütemezett és eseményvezérelt munkafolyamat-építő.',
    component: 'src/components/EcosystemView.tsx',
    oldLocation: 'Automatizálás & Hub > Munkafolyamatok',
    newLocation: 'Automatizmusok > Munkafolyamatok',
    mainMenu: 'automations',
    targetView: 'ecosystem',
    targetSubTab: 'workflows',
    moduleId: 'mod-automations',
    clickDepth: 1,
    legacyAliases: ['ecosystem', 'workflows', 'automations'],
  },
  {
    id: 'auto-webhooks',
    name: 'Egyéni Bejövő Webhookok (/hooks/:slug)',
    keywords: ['webhook', 'http trigger', 'hooks', 'külső hívás'],
    description: 'Egyedi végpontok létrehozása külső rendszerek eseményeinek fogadására.',
    component: 'src/components/EcosystemView.tsx',
    oldLocation: 'Automatizálás & Hub > Webhookok',
    newLocation: 'Automatizmusok > Webhookok',
    mainMenu: 'automations',
    targetView: 'ecosystem',
    targetSubTab: 'webhooks',
    moduleId: 'mod-automations',
    clickDepth: 2,
  },
  {
    id: 'auto-rss-briefing',
    name: 'RSS / Atom Hírfigyelő & Napi Összefoglaló',
    keywords: ['rss', 'atom', 'hír', 'briefing', 'hírfolyam'],
    description: 'Hírforrások figyelése és automatikus reggeli hírösszefoglaló készítése.',
    component: 'src/components/EcosystemView.tsx',
    oldLocation: 'Automatizálás & Hub > RSS & Briefing',
    newLocation: 'Automatizmusok > RSS és Hírek',
    mainMenu: 'automations',
    targetView: 'ecosystem',
    targetSubTab: 'rss',
    moduleId: 'mod-automations',
    clickDepth: 2,
  },
  {
    id: 'auto-email-imap-smtp',
    name: 'E-mail (IMAP Bejövő & SMTP Küldés jóváhagyással)',
    keywords: ['email', 'e-mail', 'imap', 'smtp', 'levél', 'postafiók'],
    description: 'Postafiók figyelése, automatikus levélfeldolgozás és jóváhagyáshoz kötött SMTP válaszadás.',
    component: 'src/components/EcosystemView.tsx',
    oldLocation: 'Automatizálás & Hub > E-mail (IMAP/SMTP)',
    newLocation: 'Automatizmusok > E-mail',
    mainMenu: 'automations',
    targetView: 'ecosystem',
    targetSubTab: 'email',
    moduleId: 'mod-automations',
    clickDepth: 2,
  },
  {
    id: 'auto-calendar-ics',
    name: 'Naptár Események, Emlékeztetők & ICS / CalDAV Szinkron',
    keywords: ['naptár', 'calendar', 'caldav', 'ics', 'emlékeztető', 'esemény'],
    description: 'Napi események, riasztások, CalDAV szinkron és ICS fájlok importálása.',
    component: 'src/components/EcosystemView.tsx',
    oldLocation: 'Automatizálás & Hub > Naptár & Emlékeztetők',
    newLocation: 'Automatizmusok > Naptár és Emlékeztetők',
    mainMenu: 'automations',
    targetView: 'ecosystem',
    targetSubTab: 'calendar',
    moduleId: 'mod-automations',
    clickDepth: 2,
  },
  {
    id: 'auto-github-repos',
    name: 'Figyelt GitHub Repository-k',
    keywords: ['github', 'repo', 'repository', 'commit', 'issue', 'figyelés'],
    description: 'Kiválasztott GitHub projektek commitjainak és állapotának követése.',
    component: 'src/components/EcosystemView.tsx',
    oldLocation: 'Automatizálás & Hub > GitHub Repo Figyelő',
    newLocation: 'Automatizmusok > GitHub Figyelő',
    mainMenu: 'automations',
    targetView: 'ecosystem',
    targetSubTab: 'repos',
    moduleId: 'mod-automations',
    clickDepth: 2,
  },
  {
    id: 'auto-web-watchdog-media',
    name: 'Weboldal-változás Figyelő, Podcast & YouTube Elemző',
    keywords: ['weboldal figyelő', 'watchdog', 'youtube', 'podcast', 'hang', 'fejezet', 'tanulókártya'],
    description: 'Weblapok tartalmi változásának figyelése, hanganyag fejezetek és YouTube videó elemzés.',
    component: 'src/components/EcosystemView.tsx',
    oldLocation: 'Automatizálás & Hub > Weboldal-figyelő & Hang/YouTube',
    newLocation: 'Automatizmusok > Webfigyelő és Média',
    mainMenu: 'automations',
    targetView: 'ecosystem',
    targetSubTab: 'watchdog_media',
    moduleId: 'mod-automations',
    clickDepth: 2,
  },
  {
    id: 'auto-bundle-export',
    name: 'Ágens, Skill & Workflow Adatmentés (Export / Import)',
    keywords: ['export', 'import', 'csomag', 'bundle', 'mentés'],
    description: 'Teljes konfigurációs csomagok, ágensek és munkafolyamatok JSON exportja és importja.',
    component: 'src/components/EcosystemView.tsx',
    oldLocation: 'Automatizálás & Hub > Adatmentés Export/Import',
    newLocation: 'Automatizmusok > Adatcsomag Export/Import',
    mainMenu: 'automations',
    targetView: 'ecosystem',
    targetSubTab: 'bundle',
    moduleId: 'mod-automations',
    clickDepth: 2,
  },
  {
    id: 'auto-life-modes-routines',
    name: 'Üzemmód-profilok, Gyors Automaták, Makrók & Életmód Segédek',
    keywords: ['fókusz', 'utazás', 'pihenő', 'makró', 'időzítő', 'top 3', 'árfolyam', 'hivatalos levél', 'batch7', 'universe'],
    description: 'Üzemmódok (Normál/Fókusz/Utazás/Vész/Pihenő), természetes nyelvű rutinok, QR, portszkenner, pénzügy és hivatalos levélíró.',
    component: 'src/components/Batch7UniverseLabPanel.tsx',
    oldLocation: 'Rendszer & Üzemeltetés > Életvitel & Automaták (Batch 7)',
    newLocation: 'Automatizmusok > Életmód és Gyors Automaták',
    mainMenu: 'automations',
    targetView: 'system',
    targetSubTab: 'b7_universe',
    moduleId: 'mod-automations',
    clickDepth: 2,
  },

  // =========================================================================
  // 6. MODELLEK ÉS KULCSOK (models, mcp)
  // =========================================================================
  {
    id: 'models-router-pool',
    name: 'AI Router, Kulcs-Pool & Google Cloud Projekt-kvóták',
    keywords: ['modell', 'kulcs', 'api key', 'kvóta', 'gemini', 'openai', 'anthropic', 'openrouter', 'mátrix', 'failover', 'router'],
    description: 'Központi AI router, többkulcsos pool, Google Cloud projekt-kvóta figyelő, kulcs × modell mátrix és feladat-alapú routing.',
    component: 'src/components/ModelsRouterView.tsx',
    oldLocation: 'Modellek & Kulcs-Router',
    newLocation: 'Modellek és kulcsok > Modellek és Útválasztó',
    mainMenu: 'models_keys',
    targetView: 'models',
    moduleId: 'mod-models',
    clickDepth: 1,
    legacyAliases: ['models', 'router', 'keys'],
  },
  {
    id: 'models-ollama-local',
    name: 'Helyi Ollama Modellek & Hardver-érzékeny Választó',
    keywords: ['ollama', 'helyi modell', 'offline', 'ram', 'vram', 'bemelegítés', 'kitöltés'],
    description: 'Helyi AI modellek listázása, hardver-alapú ajánlás, előmelegítés és memória felszabadítás.',
    component: 'src/components/ModelsRouterView.tsx',
    oldLocation: 'Modellek & Kulcs-Router > Ollama',
    newLocation: 'Modellek és kulcsok > Modellek és Útválasztó',
    mainMenu: 'models_keys',
    targetView: 'models',
    moduleId: 'mod-models',
    clickDepth: 1,
  },
  {
    id: 'models-gateway-cache',
    name: 'OpenAI-kompatibilis Gateway, Virtuális Kulcsok & Szemantikus Cache',
    keywords: ['gateway', 'virtuális kulcs', 'openai proxy', 'cache', 'költség', 'sorban álló', 'blocklist'],
    description: 'Külső appokhoz virtuális API kulcsok, hívási napló, válasz-gyorsítótár és modell tiltólista.',
    component: 'src/components/ModelsRouterView.tsx',
    oldLocation: 'Modellek & Kulcs-Router > OpenAI Gateway & Cache',
    newLocation: 'Modellek és kulcsok > Modellek és Útválasztó',
    mainMenu: 'models_keys',
    targetView: 'models',
    moduleId: 'mod-models',
    clickDepth: 1,
    isAdvanced: true,
  },
  {
    id: 'models-mcp-servers',
    name: 'MCP Bővítmény Szerverek & Autonóm Felfedezés (Jóváhagyással)',
    keywords: ['mcp', 'stdio', 'http', 'katalógus', 'bővítmény', 'felfedezés'],
    description: 'MCP szerverek kezelése (stdio/HTTP), fehérlistás katalógus és jóváhagyásra váró új MCP telepítések.',
    component: 'src/components/McpSkillsView.tsx',
    oldLocation: 'MCP, Skillek & Csatornák > MCP Szerverek',
    newLocation: 'Modellek és kulcsok > Bővítmények (MCP) és Skillek',
    mainMenu: 'models_keys',
    targetView: 'mcp',
    moduleId: 'mod-mcp',
    clickDepth: 2,
    legacyAliases: ['mcp', 'skills'],
  },
  {
    id: 'models-skills-browser-channels',
    name: 'Skill Store, GitHub Import, Web Böngésző & Csatorna Botok',
    keywords: ['skill', 'github', 'böngésző', 'keresés', 'telegram', 'discord', 'slack', 'whatsapp', 'párosítás'],
    description: 'Sandboxolt Skillek, statikus biztonsági vizsgálattal ellátott GitHub Skill import, Headless böngésző és többcsatornás bot csatlakozók.',
    component: 'src/components/McpSkillsView.tsx',
    oldLocation: 'MCP, Skillek & Csatornák',
    newLocation: 'Modellek és kulcsok > Bővítmények (MCP) és Skillek',
    mainMenu: 'models_keys',
    targetView: 'mcp',
    moduleId: 'mod-mcp',
    clickDepth: 2,
  },

  // =========================================================================
  // 7. RENDSZER ÉS BIZTONSÁG (autonomy, settings, system ops, modules)
  // =========================================================================
  {
    id: 'sec-autonomy-selector',
    name: 'Egységes Autonómia-mód Választó (Biztonságos / Önálló / Teljes)',
    keywords: ['autonómia mód', 'biztonságos', 'önálló', 'teljes', 'egyéni', 'profil', 'jelszó'],
    description: 'Háromállású vezérlő az önállósági profilok közötti biztonságos váltáshoz (jelszavas megerősítéssel).',
    component: 'src/components/AutonomyModeSelector.tsx',
    oldLocation: 'Beállítások > Külön kapcsolók (Host, Önálló, Veszélyes Zóna, Teljes profil)',
    newLocation: 'Rendszer és biztonság > Autonómia és Védelem',
    mainMenu: 'system_security',
    targetView: 'autonomy',
    moduleId: 'mod-autonomy',
    clickDepth: 1,
  },
  {
    id: 'sec-autonomy-guarantees-lockdown',
    name: 'Totális Autonómia 3 Sérthetetlen Garancia & LOCKDOWN',
    keywords: ['totális autonómia', 'garancia', 'audit', 'telegram anchor', 'lockdown', 'stop', 'visszaállítás', 'circuit breaker'],
    description: 'Hamisításbiztos audit lánc, többcsatornás /stop LOCKDOWN és automatikus rollback pillanatképek kezelése.',
    component: 'src/components/AutonomyCenterView.tsx',
    oldLocation: 'Autonómia Központ',
    newLocation: 'Rendszer és biztonság > Autonómia és Védelem',
    mainMenu: 'system_security',
    targetView: 'autonomy',
    moduleId: 'mod-autonomy',
    clickDepth: 1,
    legacyAliases: ['autonomy'],
  },
  {
    id: 'sec-autonomy-lan-12adapters',
    name: '12-Adapteres LAN Felderítés, Eszközvezérlés & Szabálymotor',
    keywords: ['lan', 'felderítés', 'ssh', 'mqtt', 'proxmox', 'synology', 'openwrt', 'shelly', 'hue', 'wol', 'ha akkor', 'energia'],
    description: 'Helyi hálózati eszközök felderítése 12 protokollal, visszavonható eszközvezérlés, „ha ... akkor” szabálymotor és energia/költség monitor.',
    component: 'src/components/AutonomyCenterView.tsx',
    oldLocation: 'Autonómia Központ > LAN Eszközvezérlés & Szabályok',
    newLocation: 'Rendszer és biztonság > Autonómia és Védelem',
    mainMenu: 'system_security',
    targetView: 'autonomy',
    moduleId: 'mod-autonomy',
    clickDepth: 1,
  },
  {
    id: 'sec-autonomy-decisions-goals',
    name: 'Önálló Célciklus, Világmodell & Döntési Napló',
    keywords: ['célciklus', 'világmodell', 'döntési napló', 'kivétel', 'értékelés'],
    description: 'Kereshető autonóm döntési napló, világmodell gráf és célvégrehajtási ciklusok.',
    component: 'src/components/AutonomyCenterView.tsx',
    oldLocation: 'Autonómia Központ > Célciklus & Döntési Napló',
    newLocation: 'Rendszer és biztonság > Autonómia és Védelem',
    mainMenu: 'system_security',
    targetView: 'autonomy',
    moduleId: 'mod-autonomy',
    clickDepth: 1,
    isAdvanced: true,
  },
  {
    id: 'sec-settings-basic',
    name: 'Alap Beállítások (Nyelv, Téma, Költséglimit, Telegram, Jelszózár)',
    keywords: ['beállítások', 'nyelv', 'téma', 'sötét mód', 'költséglimit', 'telegram', 'jelszó', 'privát', 'kávézó mód', 'settings'],
    description: 'A leggyakrabban használt alapbeállítások és a hálózati operátori jelszózár.',
    component: 'src/components/SettingsView.tsx',
    oldLocation: 'Beállítások',
    newLocation: 'Rendszer és biztonság > Beállítások > Alap',
    mainMenu: 'system_security',
    targetView: 'settings',
    moduleId: 'mod-settings',
    clickDepth: 2,
    legacyAliases: ['settings'],
  },
  {
    id: 'sec-settings-advanced',
    name: 'Haladó Beállítások (Hang/TTS, Föderáció, Sandbox JS, MCP Whitelist, AES Mentés)',
    keywords: ['haladó beállítások', 'sandbox', 'bubblewrap', 'docker', 'tts', 'piper', 'caldav', 'rsync', 'backup', 'tdp', 'reset', 'phoenix'],
    description: 'Részletes finomhangolás: Sandbox izoláció, hangvezérlés, föderáció, MCP fehérlisták, titkosított külső mentés és visszaállítás.',
    component: 'src/components/SettingsView.tsx',
    oldLocation: 'Beállítások (teljes űrlap)',
    newLocation: 'Rendszer és biztonság > Beállítások > Haladó (összecsukható + kereshető)',
    mainMenu: 'system_security',
    targetView: 'settings',
    targetSubTab: 'advanced',
    moduleId: 'mod-settings',
    clickDepth: 2,
    isAdvanced: true,
  },
  {
    id: 'sec-ops-backup-uptime',
    name: 'Üzemeltetés, Jóváhagyások, Uptime/SSL & Biztonsági Mentés',
    keywords: ['üzemeltetés', 'mentés', 'backup', 'uptime', 'ssl', 'jóváhagyás', 'audit', 'system'],
    description: 'Függő műveleti jóváhagyások, uptime és SSL monitorozás, biztonsági mentések és audit.',
    component: 'src/components/SystemOpsView.tsx',
    oldLocation: 'Rendszer & Üzemeltetés > Üzemeltetés & Mentés',
    newLocation: 'Rendszer és biztonság > Üzemeltetés és Infra > Üzemeltetés',
    mainMenu: 'system_security',
    targetView: 'system',
    targetSubTab: 'ops',
    moduleId: 'mod-system-ops',
    clickDepth: 2,
    legacyAliases: ['system', 'ops'],
  },
  {
    id: 'sec-ops-selfmod-ota',
    name: 'Önfejlesztés, Diff Patch & GitHub OTA Frissítés',
    keywords: ['önfejlesztés', 'frissítés', 'ota', 'github', 'diff', 'patch', 'selfmod'],
    description: 'Rendszer frissítések ellenőrzése és telepítése, valamint ellenőrzött diff patch önmódosítási napló.',
    component: 'src/components/SystemOpsView.tsx',
    oldLocation: 'Rendszer & Üzemeltetés > Önfejlesztés & Frissítés',
    newLocation: 'Rendszer és biztonság > Üzemeltetés és Infra > Frissítés és Önmódosítás',
    mainMenu: 'system_security',
    targetView: 'system',
    targetSubTab: 'selfmod',
    moduleId: 'mod-system-ops',
    clickDepth: 3,
    isAdvanced: true,
  },
  {
    id: 'sec-ops-infra-cluster',
    name: 'Szerver, Konténerek (Docker), Systemd, SSH Flotta, Tűzfal & Fürt',
    keywords: ['docker', 'systemd', 'ssh', 'tűzfal', 'vpn', 'wireguard', 'wol', 'fürt', 'cluster', 'proxy', 'compose', 'batch3'],
    description: 'Docker és Systemd felügyelet, SSH flotta parancsfuttatás, Linux tűzfal, Reverse Proxy, WireGuard/WOL és többgépes AI fürt.',
    component: 'src/components/Batch3InfraClusterPanel.tsx',
    oldLocation: 'Rendszer & Üzemeltetés > Szerver & Konténerek (SystemOps + Batch 3)',
    newLocation: 'Rendszer és biztonság > Üzemeltetés és Infra > Szerver és Konténerek',
    mainMenu: 'system_security',
    targetView: 'system',
    targetSubTab: 'infra',
    moduleId: 'mod-system-ops',
    clickDepth: 3,
    isAdvanced: true,
  },
  {
    id: 'sec-ops-diagnostics-env',
    name: 'Diagnosztika, Biztonsági Pontszám, Auto-Doctor, .env & Ütemező',
    keywords: ['diagnosztika', 'hardening', 'pontszám', 'doctor', 'hibp', 'jelszó', '.env', 'cron', 'audit export'],
    description: 'Rendszer-diagnosztika, biztonsági erősítési pontszám, Auto-Doctor, maszkolt .env kezelő és ütemezett feladatok.',
    component: 'src/components/SystemOpsView.tsx',
    oldLocation: 'Rendszer & Üzemeltetés > Diagnosztika & Naplók',
    newLocation: 'Rendszer és biztonság > Üzemeltetés és Infra > Diagnosztika',
    mainMenu: 'system_security',
    targetView: 'system',
    targetSubTab: 'diagnostics',
    moduleId: 'mod-system-ops',
    clickDepth: 3,
    isAdvanced: true,
  },
  {
    id: 'sec-ops-pi-hardware-files',
    name: 'Hardver Szenzorok, Behatolás-szűrő, Okosmérő, LAN Drop & Fájlkezelő',
    keywords: ['raspberry pi', 'hardver', 'szenzor', 'hőmérséklet', 'mac szűrő', 'okosmérő', 'lan drop', 'fájlkezelő', 'bash copilot', 'batch4'],
    description: 'Pi/Linux mélységi hardveradatok, MAC behatolásjelző, energiafogyasztás, helyi fájlküldés (LAN Drop) és kétpaneles webes fájlkezelő.',
    component: 'src/components/Batch4HardwareNetPanel.tsx',
    oldLocation: 'Rendszer & Üzemeltetés > Hardver & Fájlok (Batch 4)',
    newLocation: 'Rendszer és biztonság > Üzemeltetés és Infra > Hardver és Fájlok',
    mainMenu: 'system_security',
    targetView: 'system',
    targetSubTab: 'pi_hw_b4',
    moduleId: 'mod-system-ops',
    clickDepth: 3,
    isAdvanced: true,
  },
  {
    id: 'sec-ops-migrator-autotuner',
    name: 'SSH Költöztető, Hardver-Önhangoló, Proaktív Második Én & Böngészőfigyelő',
    keywords: ['költöztetés', 'ssh migrator', 'önhangoló', 'sd kímélő', 'második én', 'inbox triage', 'vizuális figyelő', 'batch5'],
    description: 'Egykattintásos szerverköltöztetés SSH-n, hardver-adaptív RAM/CPU optimalizáló és vizuális webfigyelő.',
    component: 'src/components/Batch5MigrationAndAutoPanel.tsx',
    oldLocation: 'Rendszer & Üzemeltetés > Költöztető & Önhangolás (Batch 5)',
    newLocation: 'Rendszer és biztonság > Üzemeltetés és Infra > Költöztető és Önhangolás',
    mainMenu: 'system_security',
    targetView: 'system',
    targetSubTab: 'b5_migrate',
    moduleId: 'mod-system-ops',
    clickDepth: 3,
    isAdvanced: true,
  },
  {
    id: 'sec-ops-network-failover-apex',
    name: 'Swarm Mesh Offload, LAN Őrszem, Sebességteszt, Watchtower & Körkép',
    keywords: ['mesh', 'őrszem', 'speedtest', 'watchtower', 'körkép', 'makró', 'emlékeztető', 'szabály', 'batch6'],
    description: 'Fürt feladat-elosztás, hálózati őrszem, sebességmérő, Docker Watchtower és gyökérok-elemző Körkép.',
    component: 'src/components/Batch6ApexLabPanel.tsx',
    oldLocation: 'Rendszer & Üzemeltetés > Hálózat & Tartalék (Batch 6)',
    newLocation: 'Rendszer és biztonság > Üzemeltetés és Infra > Hálózat és Tartalék',
    mainMenu: 'system_security',
    targetView: 'system',
    targetSubTab: 'b6_apex',
    moduleId: 'mod-system-ops',
    clickDepth: 3,
    isAdvanced: true,
  },
  {
    id: 'sec-studio-singularity-catalog',
    name: 'Tudás, Tervező Stúdió, Pénzügyi/Matematikai Kalkulátorok & Képességkatalógus',
    keywords: ['stúdió', 'kognitív', 'megbeszélés', 'tanulási terv', 'kérdés', 'sql audit', 'pii', 'kamat', 'világóra', 'képességkatalógus', 'batch8'],
    description: 'Megbeszélés-feldolgozó, tanulási terv, SQL/Infra ellenőr, PII szűrő, pénzügyi mérnöki számoló és kereshető képességkatalógus.',
    component: 'src/components/Batch8SingularityPanel.tsx',
    oldLocation: 'Rendszer & Üzemeltetés > Tudás & Tervező Stúdió (Batch 8)',
    newLocation: 'Rendszer és biztonság > Üzemeltetés és Infra > Tudás és Tervező Stúdió',
    mainMenu: 'system_security',
    targetView: 'system',
    targetSubTab: 'b8_omni',
    moduleId: 'mod-system-ops',
    clickDepth: 3,
    isAdvanced: true,
  },
  {
    id: 'sec-modules-visibility',
    name: 'Funkciók (Modulok megjelenítése és elrejtése a menüben)',
    keywords: ['funkciók', 'modulok', 'elrejtés', 'megjelenítés', 'menü', 'testreszabás', 'modules'],
    description: 'Választható modulok ki- és bekapcsolása a navigációban (az elrejtett modulok a keresőből továbbra is elérhetők).',
    component: 'src/components/ModulesPage.tsx',
    oldLocation: 'Új oldal',
    newLocation: 'Rendszer és biztonság > Funkciók',
    mainMenu: 'system_security',
    targetView: 'modules',
    moduleId: 'mod-settings',
    clickDepth: 2,
    legacyAliases: ['modules', 'funkciok', 'features'],
  },
];

export interface ResolvedRoute {
  mainMenu: MainMenuId;
  targetView: ViewRouteId;
  targetSubTab?: string;
  targetInnerTab?: string;
}

export function getMainMenuForView(targetView: ViewRouteId, targetSubTab?: string): MainMenuId {
  if (targetView === 'overview') return 'today';
  if (targetView === 'swarm') return 'chat';
  if (targetView === 'agents' || targetView === 'memory') return 'agents';
  if (targetView === 'terminal' || targetView === 'workbench') return 'tools_home';
  if (targetView === 'ecosystem') {
    const personalTabs = new Set([
      'smarthome',
      'habits',
      'expenses',
      'journal',
      'lists_subs',
      'life_portal',
      'life_os_b4',
    ]);
    return targetSubTab && personalTabs.has(targetSubTab) ? 'tools_home' : 'automations';
  }
  if (targetView === 'models' || targetView === 'mcp') return 'models_keys';
  if (targetView === 'system' && targetSubTab === 'b7_universe') return 'automations';
  if (targetView === 'system' && targetSubTab === 'b8_omni') return 'system_security';
  return 'system_security';
}

export function resolveLegacyRoute(rawInput: string | null | undefined): ResolvedRoute | null {
  if (!rawInput) return null;
  let cleaned = rawInput.trim();
  if (!cleaned) return null;

  if (cleaned.startsWith('?') || cleaned.includes('tab=')) {
    const qs = new URLSearchParams(cleaned.replace(/^[#?]+/, ''));
    const tabParam = qs.get('tab') || qs.get('view') || qs.get('menu');
    const subParam = qs.get('sub') || qs.get('subTab') || undefined;
    if (tabParam) {
      const base = resolveLegacyRoute(subParam ? `${tabParam}:${subParam}` : tabParam);
      if (base) return base;
    }
  }

  cleaned = cleaned.replace(/^[#?/]+/, '').toLowerCase();
  if (!cleaned) return null;

  // Check exact manifest id or alias
  for (const item of FEATURE_MANIFEST) {
    if (item.id.toLowerCase() === cleaned) {
      return {
        mainMenu: item.mainMenu,
        targetView: item.targetView,
        targetSubTab: item.targetSubTab,
        targetInnerTab: item.targetInnerTab,
      };
    }
    if (item.legacyAliases?.some((a) => a.toLowerCase() === cleaned)) {
      return {
        mainMenu: item.mainMenu,
        targetView: item.targetView,
        targetSubTab: item.targetSubTab,
        targetInnerTab: item.targetInnerTab,
      };
    }
  }

  // Compound format like system:b5_migrate or workbench:devops
  if (cleaned.includes(':')) {
    const [viewPart, subPart] = cleaned.split(':', 2);
    const matching = FEATURE_MANIFEST.find(
      (f) => f.targetView === viewPart && f.targetSubTab === subPart
    );
    if (matching) {
      return {
        mainMenu: matching.mainMenu,
        targetView: matching.targetView,
        targetSubTab: matching.targetSubTab,
        targetInnerTab: matching.targetInnerTab,
      };
    }
  }

  // Legacy top-level view IDs
  const viewFallbackMap: Record<string, ResolvedRoute> = {
    overview: { mainMenu: 'today', targetView: 'overview' },
    today: { mainMenu: 'today', targetView: 'overview' },
    swarm: { mainMenu: 'chat', targetView: 'swarm' },
    chat: { mainMenu: 'chat', targetView: 'swarm' },
    agents: { mainMenu: 'agents', targetView: 'agents' },
    memory: { mainMenu: 'agents', targetView: 'memory', targetSubTab: 'memory' },
    workbench: { mainMenu: 'tools_home', targetView: 'workbench', targetSubTab: 'missions' },
    terminal: { mainMenu: 'tools_home', targetView: 'terminal' },
    smarthome: { mainMenu: 'tools_home', targetView: 'ecosystem', targetSubTab: 'smarthome' },
    ecosystem: { mainMenu: 'automations', targetView: 'ecosystem', targetSubTab: 'workflows' },
    automations: { mainMenu: 'automations', targetView: 'ecosystem', targetSubTab: 'workflows' },
    models: { mainMenu: 'models_keys', targetView: 'models' },
    mcp: { mainMenu: 'models_keys', targetView: 'mcp' },
    autonomy: { mainMenu: 'system_security', targetView: 'autonomy' },
    system: { mainMenu: 'system_security', targetView: 'system', targetSubTab: 'ops' },
    settings: { mainMenu: 'system_security', targetView: 'settings' },
    modules: { mainMenu: 'system_security', targetView: 'modules' },
    batch3: { mainMenu: 'tools_home', targetView: 'workbench', targetSubTab: 'devops' },
    batch4: { mainMenu: 'system_security', targetView: 'system', targetSubTab: 'pi_hw_b4' },
    batch5: { mainMenu: 'system_security', targetView: 'system', targetSubTab: 'b5_migrate' },
    batch6: { mainMenu: 'system_security', targetView: 'system', targetSubTab: 'b6_apex' },
    batch7: { mainMenu: 'automations', targetView: 'system', targetSubTab: 'b7_universe' },
    batch8: { mainMenu: 'system_security', targetView: 'system', targetSubTab: 'b8_omni' },
  };
  return viewFallbackMap[cleaned] || null;
}

export function searchFeatureManifest(query: string): FeatureManifestEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return FEATURE_MANIFEST;
  return FEATURE_MANIFEST.filter(
    (entry) =>
      entry.name.toLowerCase().includes(q) ||
      entry.description.toLowerCase().includes(q) ||
      entry.oldLocation.toLowerCase().includes(q) ||
      entry.newLocation.toLowerCase().includes(q) ||
      entry.component.toLowerCase().includes(q) ||
      entry.targetView.toLowerCase().includes(q) ||
      (entry.legacyAliases || []).some((a) => a.toLowerCase().includes(q)) ||
      entry.keywords.some((k) => k.toLowerCase().includes(q))
  );
}
