export type MainMenuId =
  'chat' | 'agents' | 'tasks' | 'memory' | 'automations' | 'providers' | 'system';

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
  devRef?: string;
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
    id: 'chat',
    labelHu: 'Beszélgetés',
    shortLabelHu: 'Beszélgetés',
    descriptionHu: 'Swarm csapat-chat, hangvezérlés, mai áttekintés, gyors műveletek és Kanban.',
    defaultView: 'swarm',
    shortcut: 'g → c',
  },
  {
    id: 'agents',
    labelHu: 'Ágensek',
    shortLabelHu: 'Ágensek',
    descriptionHu: 'AI csapattagok, szerepkörök, küldetések és személyiség-beállítások.',
    defaultView: 'agents',
    shortcut: 'g → a',
  },
  {
    id: 'tasks',
    labelHu: 'Feladatok',
    shortLabelHu: 'Feladatok',
    descriptionHu: 'Munkapad és küldetések, személyes élet, pénzügy, okosotthon és LAN eszközök.',
    defaultView: 'workbench',
    defaultSubTab: 'missions',
    shortcut: 'g → w',
  },
  {
    id: 'memory',
    labelHu: 'Memória',
    shortLabelHu: 'Memória',
    descriptionHu: 'Tudásgráf, éjszakai álmodás, helyi dokumentumkereső (RAG) és Obsidian Wiki.',
    defaultView: 'memory',
    defaultSubTab: 'memory',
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
    id: 'providers',
    labelHu: 'Szolgáltatók és költségek',
    shortLabelHu: 'Szolgáltatók',
    descriptionHu:
      'AI szolgáltatók, modellek és kulcsok, költségkeret, helyi Ollama, MCP és skillek.',
    defaultView: 'models',
    shortcut: 'g → k',
  },
  {
    id: 'system',
    labelHu: 'Rendszer',
    shortLabelHu: 'Rendszer',
    descriptionHu:
      'Beállítások, autonómia és biztonság, üzemeltetés, terminál, mentés és látható funkciók.',
    defaultView: 'settings',
    shortcut: 'g → t',
  },
];

export const MOBILE_PRIMARY_MENU_IDS: MainMenuId[] = ['chat', 'agents', 'tasks', 'memory'];

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  {
    id: 'mod-today',
    nameHu: 'Ma (Kezdőlap)',
    descriptionHu: 'Rendszerállapot, figyelmet kérő tételek, gyors műveletek és napi összefoglaló.',
    mainMenu: 'chat',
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
    mainMenu: 'memory',
    viewId: 'memory',
  },
  {
    id: 'mod-workbench',
    nameHu: 'Munkapad & Fejlesztőstúdió',
    descriptionHu:
      'Küldetések, saját eszközök, mélykutatás, API/SQL tesztelő, DevOps és kreatív stúdió.',
    mainMenu: 'tasks',
    viewId: 'workbench',
  },
  {
    id: 'mod-terminal',
    nameHu: 'Terminál',
    descriptionHu: 'Élő parancssori munkamenetek, felvételek és kimenet küldése a chatbe.',
    mainMenu: 'system',
    viewId: 'terminal',
  },
  {
    id: 'mod-personal-life',
    nameHu: 'Személyes élet, Pénzügy & Okosotthon',
    descriptionHu:
      'Szokások, kiadások, napló, listák, okmányszéf, árfigyelő, receptek és Home Assistant.',
    mainMenu: 'tasks',
    viewId: 'ecosystem',
    subTab: 'smarthome',
  },
  {
    id: 'mod-automations',
    nameHu: 'Automatizmusok & Csatornák',
    descriptionHu:
      'Munkafolyamatok, webhookok, RSS, e-mail (IMAP/SMTP), naptár, GitHub és figyelők.',
    mainMenu: 'automations',
    viewId: 'ecosystem',
    subTab: 'workflows',
  },
  {
    id: 'mod-models',
    nameHu: 'Modellek, Kulcsok & Ollama',
    descriptionHu: 'AI router, kulcs-pool, kvótafigyelő, helyi Ollama és OpenAI gateway.',
    mainMenu: 'providers',
    viewId: 'models',
  },
  {
    id: 'mod-mcp',
    nameHu: 'MCP Bővítmények, Skillek & Botok',
    descriptionHu:
      'MCP szerverek, Skill Store, webkereső/böngésző, Telegram/Discord/Slack csatornák.',
    mainMenu: 'providers',
    viewId: 'mcp',
  },
  {
    id: 'mod-autonomy',
    nameHu: 'Autonómia & Garanciák',
    descriptionHu:
      'Egységes autonómia-mód választó, LOCKDOWN vészleállító, LAN 12-adapter és szabályok.',
    mainMenu: 'system',
    viewId: 'autonomy',
  },
  {
    id: 'mod-system-ops',
    nameHu: 'Üzemeltetés, Szerver & Eszközlabor',
    descriptionHu:
      'Mentések, frissítések, Docker/SSH fürt, hardver szenzorok, költöztetés és tervezőstúdió.',
    mainMenu: 'system',
    viewId: 'system',
  },
  {
    id: 'mod-settings',
    nameHu: 'Beállítások & Funkciók',
    descriptionHu: 'Rendszerbeállítások, jelszózár, egyszerű/haladó mód és modul-kapcsoló.',
    mainMenu: 'system',
    viewId: 'settings',
    locked: true,
  },
];

export const INTERNAL_SHELL_COMPONENTS = [
  'AppDrawer.tsx',
  'BottomNavBar.tsx',
  'CommandPalette.tsx',
  'InfoHint.tsx',
  'OnboardingWizard.tsx',
  'PWAControls.tsx',
  'SharedPrimitives.tsx',
  'TrustBudgetPanel.tsx',
] as const;
