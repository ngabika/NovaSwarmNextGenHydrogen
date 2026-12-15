import type {
  AutomationRuleBundle,
  AutomationTemplateItem,
  CompoundConditionLeaf,
  CompoundConditionNode,
  RuleConflictReport,
  RuleExecutionTrace,
  RuleHealthDiagnostic,
  RuleSimulationReport,
  SignedWebhookEndpoint,
  SolarHolidaySchedulePreview,
  VisualAutomationRule,
} from '../../../shared/types';

export function makeMetricRuleTree(
  field: 'cpu' | 'ram' | 'temp' | 'disk' | 'daily_spend_usd',
  op: '>' | '>=' | '<' | '<=' | '==',
  value: number,
  extraTimeWindow?: { startHHMM: string; endHHMM: string; daysOfWeek?: number[] }
): CompoundConditionNode {
  const leafMetric: CompoundConditionNode = {
    id: `n-m-${field}`,
    type: 'leaf',
    leaf: { kind: 'metric', field, op, value },
  };
  if (!extraTimeWindow) return leafMetric;
  return {
    id: `n-g-${field}`,
    type: 'group',
    operator: 'AND',
    children: [
      leafMetric,
      {
        id: `n-tw-${field}`,
        type: 'leaf',
        leaf: { kind: 'time_window', ...extraTimeWindow },
      },
    ],
  };
}

/** F051: 50 Curated Hungarian Rule Templates */
const BASE_TEMPLATE_SPECS: Array<{
  category: string;
  name: string;
  description: string;
  triggerKind: VisualAutomationRule['triggerKind'];
  thresholdValue: number;
  actionKind: VisualAutomationRule['actionKind'];
  actionTarget: string;
  cooldownMinutes: number;
  tree: CompoundConditionNode;
}> = [
  {
    category: 'Rendszer & Pi',
    name: 'Magas RAM takarítás (85% felett)',
    description: 'Automatikusan üríti a gyorsítótárat és felszabadítja a memóriát 85% RAM felett.',
    triggerKind: 'ram_above',
    thresholdValue: 85,
    actionKind: 'ram_cleanup',
    actionTarget: 'system',
    cooldownMinutes: 15,
    tree: makeMetricRuleTree('ram', '>=', 85),
  },
  {
    category: 'Rendszer & Pi',
    name: 'Pi processzor hővédelem (78 °C)',
    description: 'Telegram riasztás és hűtés jelzés, ha a SoC hőmérséklete eléri a 78 °C-ot.',
    triggerKind: 'temp_above',
    thresholdValue: 78,
    actionKind: 'telegram_notify',
    actionTarget: 'Riasztás: magas Pi hőmérséklet (>78 °C)!',
    cooldownMinutes: 20,
    tree: makeMetricRuleTree('temp', '>=', 78),
  },
  {
    category: 'Rendszer & Pi',
    name: 'SD-kártya / lemez megtelés figyelő (90%)',
    description: 'Értesítést küld, ha a root fájlrendszer foglaltsága 90% fölé emelkedik.',
    triggerKind: 'disk_above',
    thresholdValue: 90,
    actionKind: 'telegram_notify',
    actionTarget: 'Lemezterület kritikus (>90%)!',
    cooldownMinutes: 120,
    tree: makeMetricRuleTree('disk', '>=', 90),
  },
  {
    category: 'Rendszer & Pi',
    name: 'Extrém CPU terhelés nappal (92%)',
    description: 'Nappali CPU csúcs esetén felülvizsgálja a futó háttérfolyamatokat.',
    triggerKind: 'cpu_above',
    thresholdValue: 92,
    actionKind: 'telegram_notify',
    actionTarget: 'CPU terhelési csúcs észlelve (>92%).',
    cooldownMinutes: 15,
    tree: makeMetricRuleTree('cpu', '>=', 92, { startHHMM: '08:00', endHHMM: '22:00' }),
  },
  {
    category: 'Rendszer & Pi',
    name: 'Éjszakai csendes RAM optimalizálás',
    description: 'Éjjel 02:00–04:00 között finom memória-tisztítást végez.',
    triggerKind: 'ram_above',
    thresholdValue: 72,
    actionKind: 'ram_cleanup',
    actionTarget: 'night-sweep',
    cooldownMinutes: 180,
    tree: makeMetricRuleTree('ram', '>=', 72, { startHHMM: '02:00', endHHMM: '04:00' }),
  },
  {
    category: 'Biztonság & Hálózat',
    name: 'Ismeretlen LAN MAC eszköz riasztás',
    description: 'Azonnali értesítés új hálózati eszköz csatlakozásakor.',
    triggerKind: 'new_lan_mac',
    thresholdValue: 1,
    actionKind: 'telegram_notify',
    actionTarget: 'Új ismeretlen eszköz jelent meg a helyi hálózaton!',
    cooldownMinutes: 10,
    tree: makeMetricRuleTree('cpu', '>=', 0),
  },
  {
    category: 'Biztonság & Hálózat',
    name: 'Szolgáltatás kimaradás Docker önjavítás',
    description: 'Uptime leálláskor megkísérli az érintett konténerek újraindítását.',
    triggerKind: 'uptime_down',
    thresholdValue: 1,
    actionKind: 'docker_heal',
    actionTarget: 'auto-containers',
    cooldownMinutes: 10,
    tree: makeMetricRuleTree('cpu', '>=', 0),
  },
  {
    category: 'Okosotthon & Napállás',
    name: 'Napnyugta előtti esti előkészítés',
    description: 'Napnyugta körül elindítja az esti okosotthon jelenetet.',
    triggerKind: 'solar_sunset',
    thresholdValue: 0,
    actionKind: 'run_agent_prompt',
    actionTarget: 'Készíts rövid esti helyzetjelentést és ellenőrizd a lámpákat.',
    cooldownMinutes: 720,
    tree: {
      id: 'n-sunset',
      type: 'leaf',
      leaf: { kind: 'solar', window: 'around_sunset', offsetMinutes: 20 },
    },
  },
  {
    category: 'Okosotthon & Napállás',
    name: 'Napkeltei reggeli ébresztő eligazítás',
    description: 'Napkelte körül összefoglalja a mai naptárat és időjárást.',
    triggerKind: 'solar_sunrise',
    thresholdValue: 0,
    actionKind: 'run_agent_prompt',
    actionTarget: 'Állítsd össze a reggeli napindító összefoglalót.',
    cooldownMinutes: 720,
    tree: {
      id: 'n-sunrise',
      type: 'leaf',
      leaf: { kind: 'solar', window: 'around_sunrise', offsetMinutes: 20 },
    },
  },
  {
    category: 'Ünnepnap & Időzítés',
    name: 'Magyar munkaszüneti nap csendes mód',
    description:
      'Magyar ünnepnapokon visszafogja a reggeli értesítéseket és csendes profilt aktivál.',
    triggerKind: 'holiday_hu',
    thresholdValue: 1,
    actionKind: 'telegram_notify',
    actionTarget: 'Boldog ünnepet! A mai napon csendes ünnepi időzítés aktív.',
    cooldownMinutes: 1440,
    tree: {
      id: 'n-hol-hu',
      type: 'leaf',
      leaf: { kind: 'holiday', country: 'HU', mustBeHoliday: true },
    },
  },
];

const EXTRA_TEMPLATE_SEEDS: Array<
  [
    string,
    string,
    string,
    VisualAutomationRule['triggerKind'],
    number,
    VisualAutomationRule['actionKind'],
    string,
    number,
  ]
> = [
  [
    'Költség & Modellek',
    'Napi API költség 80% figyelmeztetés',
    'Jelzi, ha a napi AI kiadás közelít a kerethez.',
    'schedule',
    0.8,
    'telegram_notify',
    'Napi AI költés elérte a küszöböt.',
    120,
  ],
  [
    'Költség & Modellek',
    'Hétvégi takarékos Ollama átállás',
    'Hétvégén alacsony prioritású köröket helyi modellre irányít.',
    'schedule',
    0,
    'log_only',
    'weekend-eco',
    720,
  ],
  [
    'Rendszer & Pi',
    'Kritikus CPU túlmelegedés (83 °C)',
    'Hangos és Telegram riasztás vészhelyzeti hőfokon.',
    'temp_above',
    83,
    'speak_tts',
    'Figyelem, kritikus processzor hőmérséklet!',
    10,
  ],
  [
    'Rendszer & Pi',
    'Korai RAM előtisztítás (78%)',
    'Megelőző gyorsítótár tisztítás 78% memóriánál.',
    'ram_above',
    78,
    'ram_cleanup',
    'preemptive',
    25,
  ],
  [
    'Rendszer & Pi',
    'Munkanapi reggeli rendszer-ellenőrzés',
    'Hétköznap 08:00–09:00 között rövid állapotjelentés.',
    'schedule',
    0,
    'run_agent_prompt',
    'Ellenőrizd a szolgáltatások és az adatbázis épségét.',
    1440,
  ],
  [
    'Okosotthon & Napállás',
    'Nappali zsaluzia / világítás ellenőrzés',
    'Nappali fényviszonyok mellett ellenőrzi a felesleges lámpákat.',
    'solar_sunrise',
    0,
    'run_agent_prompt',
    'Ellenőrizd, maradt-e égve lámpa nappal.',
    360,
  ],
  [
    'Okosotthon & Napállás',
    'Éjszakai biztonsági körkép',
    'Sötétedés után összegzi a hálózati és szenzor állapotot.',
    'solar_sunset',
    0,
    'telegram_notify',
    'Éjszakai biztonsági ellenőrzés lefutott.',
    720,
  ],
  [
    'Hálózat & Homelab',
    'NAS / munkaállomás reggeli Wake-on-LAN',
    'Munkanapon reggel felébreszti a fő munkagépet.',
    'schedule',
    0,
    'wol_wake',
    'main-workstation',
    1440,
  ],
  [
    'Hálózat & Homelab',
    'Szolgáltatás leállás azonnali riasztás',
    'Uptime cél hibánál azonnal értesít.',
    'uptime_down',
    1,
    'telegram_notify',
    'Leállt egy megfigyelt belső szolgáltatás!',
    10,
  ],
  [
    'Hálózat & Homelab',
    'Konténer állapot-helyreállítás este',
    'Esti ablakban megkísérli az inaktív konténerek javítását.',
    'uptime_down',
    1,
    'docker_heal',
    'evening-containers',
    60,
  ],
  [
    'Ünnepnap & Időzítés',
    'Munkanapi esti összefoglaló (nem ünnepnap)',
    'Csak normál munkanapokon küld 19:00-kor napi lezárást.',
    'schedule',
    0,
    'run_agent_prompt',
    'Foglald össze a mai elvégzett feladatokat.',
    1440,
  ],
  [
    'Ünnepnap & Időzítés',
    'Ünnepnapi tartalék mentés',
    'Magyar ünnepnap délelőtt automatikus biztonsági mentés-ellenőrzés.',
    'holiday_hu',
    1,
    'run_agent_prompt',
    'Ellenőrizd az utolsó biztonsági mentés épségét.',
    1440,
  ],
  [
    'Biztonság & Hálózat',
    'Aláírt GitHub webhook feladatindítás',
    'Külső aláírt webhook eseményre elemzést indít.',
    'signed_webhook',
    1,
    'run_agent_prompt',
    'Elemezd a beérkezett aláírt webhook eseményt.',
    2,
  ],
  [
    'Biztonság & Hálózat',
    'Éjszakai ismeretlen MAC riasztás',
    'Éjfél és 05:00 között szigorú riasztás új LAN kliensre.',
    'new_lan_mac',
    1,
    'speak_tts',
    'Figyelem, éjszakai új eszköz a hálózaton!',
    15,
  ],
  [
    'Biztonság & Hálózat',
    'Éjszakai port- és biztonsági audit',
    'Éjjel 03:00 körül ellenőrzi a kritikus biztonsági jelzőket.',
    'schedule',
    0,
    'run_agent_prompt',
    'Futtass gyors biztonsági naplóellenőrzést.',
    1440,
  ],
  [
    'Ágensek & Munka',
    'Kanban torlódás figyelmeztetés',
    'Magas terhelés mellett átrendezi a függő feladatokat.',
    'cpu_above',
    88,
    'log_only',
    'kanban-throttle',
    30,
  ],
  [
    'Ágensek & Munka',
    'Heti önreflexió emlékeztető',
    'Péntek délután emlékeztet a heti tanulságok rögzítésére.',
    'schedule',
    0,
    'telegram_notify',
    'Idő a heti önreflexiók és célfa frissítésére!',
    1440,
  ],
  [
    'Ágensek & Munka',
    'Hosszú távú cél ellenőrzés hétfőn',
    'Hétfő reggel áttekinti az aktív célfák állapotát.',
    'schedule',
    0,
    'run_agent_prompt',
    'Ellenőrizd az aktív célfák függőségeit.',
    1440,
  ],
  [
    'Rendszer & Pi',
    'Ventilátor GPIO indítás (65 °C)',
    'Bekapcsolja a Pi hűtőventilátorát 65 °C felett.',
    'temp_above',
    65,
    'gpio_set',
    'fan:1',
    5,
  ],
  [
    'Rendszer & Pi',
    'Ventilátor GPIO leállítás (48 °C)',
    'Hűvös állapotban takarékos üzembe állítja a ventilátort.',
    'temp_above',
    48,
    'gpio_set',
    'fan:0',
    10,
  ],
  [
    'Rendszer & Pi',
    'Lemez figyelmeztető jelzés (82%)',
    'Korai figyelmeztetés napló- és backup-tisztításhoz.',
    'disk_above',
    82,
    'telegram_notify',
    'Lemezhasználat elérte a 82%-ot.',
    240,
  ],
  [
    'Rendszer & Pi',
    'Hétvégi karbantartási ablak',
    'Vasárnap hajnalban rendszertisztítást végez.',
    'schedule',
    0,
    'ram_cleanup',
    'sunday-maint',
    1440,
  ],
  [
    'Költség & Modellek',
    'Költségplafon közeli riasztás',
    'Szól, ha a napi költés meghaladja a 0.75 USD-t.',
    'schedule',
    0.75,
    'telegram_notify',
    'Napi AI költség meghaladta a 0.75 USD-t.',
    180,
  ],
  [
    'Költség & Modellek',
    'Gyors gyorsítótár állapotjelentés',
    'Esténként rögzíti a gyorsítótár megtakarítást.',
    'schedule',
    0,
    'log_only',
    'cache-audit',
    1440,
  ],
  [
    'Okosotthon & Napállás',
    'Napnyugtai külső világítás jelzés',
    'Sötétedéskor jelzést küld a kinti fényekhez.',
    'solar_sunset',
    0,
    'gpio_set',
    'porch:1',
    720,
  ],
  [
    'Okosotthon & Napállás',
    'Napkeltei fény lekapcsolás',
    'Pirkadatkor lekapcsolja az éjszakai fényt.',
    'solar_sunrise',
    0,
    'gpio_set',
    'porch:0',
    720,
  ],
  [
    'Okosotthon & Napállás',
    'Hétvégi késői ébredés üdvözlés',
    'Szombat/vasárnap 09:30-kor hétvégi brief.',
    'schedule',
    0,
    'run_agent_prompt',
    'Készíts laza hétvégi híreket és tervet.',
    1440,
  ],
  [
    'Hálózat & Homelab',
    'Külső aláírt CI/CD build értesítő',
    'Webhook hívásra összegzi a build kimenetét.',
    'signed_webhook',
    1,
    'telegram_notify',
    'Aláírt CI/CD webhook esemény érkezett.',
    1,
  ],
  [
    'Hálózat & Homelab',
    'Hálózati router figyelés',
    'Uptime hiba esetén megpróbálja a helyi hálózati diagnosztikát.',
    'uptime_down',
    1,
    'run_agent_prompt',
    'Ellenőrizd a LAN átjáró és DNS állapotát.',
    30,
  ],
  [
    'Hálózat & Homelab',
    'Kritikus memória vészleállító tisztítás (93%)',
    'Utolsó védelmi lépés OOM kill megelőzésére.',
    'ram_above',
    93,
    'ram_cleanup',
    'emergency-oom',
    5,
  ],
  [
    'Ünnepnap & Időzítés',
    'Munkaszüneti nap délutáni emlékeztető',
    'Ünnepnap 14:00 körül pihenő/detox javaslat.',
    'holiday_hu',
    1,
    'telegram_notify',
    'Ünnepnap van — javasolt a digitális pihenő!',
    1440,
  ],
  [
    'Ünnepnap & Időzítés',
    'Munkanap délutáni fókusz lezárás',
    'Hétköznap 17:30-kor összegzi a nyitott Kanban tételeket.',
    'schedule',
    0,
    'run_agent_prompt',
    'Nézd át a folyamatban lévő Kanban kártyákat zárás előtt.',
    1440,
  ],
  [
    'Biztonság & Hálózat',
    'Aláírt riasztó webhook hangos jelzés',
    'Aláírt biztonsági webhooknál hangos figyelmeztetés.',
    'signed_webhook',
    1,
    'speak_tts',
    'Aláírt biztonsági riasztás érkezett!',
    2,
  ],
  [
    'Biztonság & Hálózat',
    'Hétköznapi belépési napló áttekintés',
    'Este ellenőrzi az új bejelentkező eszközöket.',
    'schedule',
    0,
    'run_agent_prompt',
    'Ellenőrizd a mai belépési előzményeket.',
    1440,
  ],
  [
    'Ágensek & Munka',
    'Bizonytalan művelet audit összegzés',
    'Napi jelzés a jóváhagyásra váró műveletekről.',
    'schedule',
    0,
    'telegram_notify',
    'Ellenőrizd a jóváhagyási sort és a post-mortemeket.',
    720,
  ],
  [
    'Ágensek & Munka',
    'Reggeli prioritás-rendezés (Eisenhower)',
    '08:30-kor frissíti a sürgős/fontos mátrixot.',
    'schedule',
    0,
    'run_agent_prompt',
    'Rendezd az aktív feladatokat Eisenhower mátrixba.',
    1440,
  ],
  [
    'Rendszer & Pi',
    'Magas swap / RAM védelem este (80%)',
    'Esti film/munka mellett kíméletes RAM felszabadítás.',
    'ram_above',
    80,
    'ram_cleanup',
    'evening-guard',
    30,
  ],
  [
    'Rendszer & Pi',
    'Nappali stabilitási logolás (70% CPU)',
    'Statisztikai naplóbejegyzés tartós 70%+ CPU esetén.',
    'cpu_above',
    70,
    'log_only',
    'cpu-trend',
    60,
  ],
  [
    'Költség & Modellek',
    'Éjszakai modell-egészség ellenőrzés',
    'Ellenőrzi az API kulcsok és kvóták állapotát.',
    'schedule',
    0,
    'run_agent_prompt',
    'Ellenőrizd a kulcsok napi kvóta előrejelzését.',
    1440,
  ],
  [
    'Hálózat & Homelab',
    'Munkahét előkészítő vasárnap este',
    'Vasárnap 20:00-kor összesíti a következő hét teendőit.',
    'schedule',
    0,
    'run_agent_prompt',
    'Készítsd elő a hétfői prioritáslistát és határidőket.',
    1440,
  ],
];

export const AUTOMATION_TEMPLATES: AutomationTemplateItem[] = [
  ...BASE_TEMPLATE_SPECS.map((t, i) => ({
    id: `tpl-${String(i + 1).padStart(3, '0')}`,
    code: `SZ-${String(i + 1).padStart(2, '0')}`,
    category: t.category,
    name: t.name,
    description: t.description,
    triggerKind: t.triggerKind,
    thresholdValue: t.thresholdValue,
    conditionTree: t.tree,
    actionKind: t.actionKind,
    actionTarget: t.actionTarget,
    cooldownMinutes: t.cooldownMinutes,
  })),
  ...EXTRA_TEMPLATE_SEEDS.map(
    (
      [
        category,
        name,
        description,
        triggerKind,
        thresholdValue,
        actionKind,
        actionTarget,
        cooldownMinutes,
      ],
      i
    ) => {
      const idx = i + 11;
      let tree: CompoundConditionNode;
      if (triggerKind === 'ram_above') tree = makeMetricRuleTree('ram', '>=', thresholdValue);
      else if (triggerKind === 'cpu_above') tree = makeMetricRuleTree('cpu', '>=', thresholdValue);
      else if (triggerKind === 'temp_above')
        tree = makeMetricRuleTree('temp', '>=', thresholdValue);
      else if (triggerKind === 'disk_above')
        tree = makeMetricRuleTree('disk', '>=', thresholdValue);
      else if (triggerKind === 'solar_sunrise')
        tree = {
          id: `n-sr-${idx}`,
          type: 'leaf',
          leaf: { kind: 'solar', window: 'around_sunrise', offsetMinutes: 20 },
        };
      else if (triggerKind === 'solar_sunset')
        tree = {
          id: `n-ss-${idx}`,
          type: 'leaf',
          leaf: { kind: 'solar', window: 'around_sunset', offsetMinutes: 20 },
        };
      else if (triggerKind === 'holiday_hu')
        tree = {
          id: `n-hu-${idx}`,
          type: 'leaf',
          leaf: { kind: 'holiday', country: 'HU', mustBeHoliday: true },
        };
      else if (triggerKind === 'schedule' && thresholdValue > 0 && thresholdValue < 5) {
        tree = makeMetricRuleTree('daily_spend_usd', '>=', thresholdValue);
      } else {
        tree = {
          id: `n-tw-${idx}`,
          type: 'leaf',
          leaf: { kind: 'time_window', startHHMM: '00:00', endHHMM: '23:59' },
        };
      }

      return {
        id: `tpl-${String(idx).padStart(3, '0')}`,
        code: `SZ-${String(idx).padStart(2, '0')}`,
        category,
        name,
        description,
        triggerKind,
        thresholdValue,
        conditionTree: tree,
        actionKind,
        actionTarget,
        cooldownMinutes,
      };
    }
  ),
];

/** F055: NOAA Solar Sunrise/Sunset Calculation & Hungarian Public Holidays */
function computeEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=March, 4=April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

export function addUtcDays(d: Date, days: number): Date {
  const copy = new Date(d.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

export function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function getHungarianPublicHoliday(dateInput: Date | string): {
  isHoliday: boolean;
  name: string | null;
} {
  const d =
    typeof dateInput === 'string' ? new Date(`${dateInput.slice(0, 10)}T12:00:00Z`) : dateInput;
  const year = d.getUTCFullYear();
  const iso = toIsoDate(d);
  const mmdd = iso.slice(5);

  const fixed: Record<string, string> = {
    '01-01': 'Újév',
    '03-15': '1848-as forradalom ünnepe',
    '05-01': 'A munka ünnepe',
    '08-20': 'Államalapítás ünnepe (Szent István)',
    '10-23': '1956-os forradalom ünnepe',
    '11-01': 'Mindenszentek',
    '12-25': 'Karácsony első napja',
    '12-26': 'Karácsony második napja',
  };
  if (fixed[mmdd]) return { isHoliday: true, name: fixed[mmdd] };

  const easter = computeEasterSunday(year);
  const goodFriday = toIsoDate(addUtcDays(easter, -2));
  const easterMonday = toIsoDate(addUtcDays(easter, 1));
  const whitMonday = toIsoDate(addUtcDays(easter, 50));

  if (iso === goodFriday) return { isHoliday: true, name: 'Nagypéntek' };
  if (iso === toIsoDate(easter)) return { isHoliday: true, name: 'Húsvétvasárnap' };
  if (iso === easterMonday) return { isHoliday: true, name: 'Húsvéthétfő' };
  if (iso === whitMonday) return { isHoliday: true, name: 'Pünkösdhétfő' };

  return { isHoliday: false, name: null };
}
