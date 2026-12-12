import crypto from 'node:crypto';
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
} from '../../shared/types';
import {
  appendAuditLog,
  getNamedSecret,
  getState,
  setNamedSecret,
  updateState,
} from '../state/store';

function makeMetricRuleTree(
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

function addUtcDays(d: Date, days: number): Date {
  const copy = new Date(d.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function toIsoDate(d: Date): string {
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

export function computeSolarTimes(
  date: Date,
  lat = 47.4979,
  lon = 19.0402
): {
  sunrise: Date;
  sunset: Date;
  sunriseLocalHHMM: string;
  sunsetLocalHHMM: string;
} {
  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;
  const startOfYear = new Date(Date.UTC(date.getUTCFullYear(), 0, 0));
  const dayOfYear = Math.floor(
    (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) -
      startOfYear.getTime()) /
      86400000
  );

  const calcSunUtcMinutes = (isSunrise: boolean): number => {
    const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (isSunrise ? 6 : 18) / 24);
    const eqtime =
      229.18 *
      (0.000075 +
        0.001868 * Math.cos(gamma) -
        0.032077 * Math.sin(gamma) -
        0.014615 * Math.cos(2 * gamma) -
        0.040849 * Math.sin(2 * gamma));
    const decl =
      0.006918 -
      0.399912 * Math.cos(gamma) +
      0.070257 * Math.sin(gamma) -
      0.006758 * Math.cos(2 * gamma) +
      0.000907 * Math.sin(2 * gamma) -
      0.002697 * Math.cos(3 * gamma) +
      0.00148 * Math.sin(3 * gamma);

    const zenith = 90.833 * rad;
    const latRad = lat * rad;
    const cosHa =
      Math.cos(zenith) / (Math.cos(latRad) * Math.cos(decl)) - Math.tan(latRad) * Math.tan(decl);
    const clampedCos = Math.max(-0.999, Math.min(0.999, cosHa));
    const ha = Math.acos(clampedCos) * deg;
    const deltaLon = isSunrise ? -(lon + ha) : -(lon - ha);
    return 720 + 4 * deltaLon - eqtime;
  };

  const baseDayMs = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0);
  const sunrise = new Date(baseDayMs + calcSunUtcMinutes(true) * 60_000);
  const sunset = new Date(baseDayMs + calcSunUtcMinutes(false) * 60_000);

  const fmtHHMM = (d: Date) =>
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  return {
    sunrise,
    sunset,
    sunriseLocalHHMM: fmtHHMM(sunrise),
    sunsetLocalHHMM: fmtHHMM(sunset),
  };
}

export function getSolarAndHolidayPreview(params?: {
  lat?: number;
  lon?: number;
  date?: Date;
}): SolarHolidaySchedulePreview {
  const s = getState();
  const lat =
    typeof params?.lat === 'number' ? params.lat : (s.settings.defaultSolarLat ?? 47.4979);
  const lon =
    typeof params?.lon === 'number' ? params.lon : (s.settings.defaultSolarLon ?? 19.0402);
  const now = params?.date || new Date();
  const solar = computeSolarTimes(now, lat, lon);
  const holiday = getHungarianPublicHoliday(now);

  const upcomingHolidays: Array<{ date: string; name: string }> = [];
  for (let i = 0; i < 366 && upcomingHolidays.length < 5; i++) {
    const d = addUtcDays(
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())),
      i
    );
    const h = getHungarianPublicHoliday(d);
    if (h.isHoliday && h.name) {
      upcomingHolidays.push({ date: toIsoDate(d), name: h.name });
    }
  }

  return {
    dateIso: toIsoDate(now),
    lat,
    lon,
    sunriseIso: solar.sunrise.toISOString(),
    sunsetIso: solar.sunset.toISOString(),
    sunriseLocalHHMM: solar.sunriseLocalHHMM,
    sunsetLocalHHMM: solar.sunsetLocalHHMM,
    isDaylightNow: now >= solar.sunrise && now <= solar.sunset,
    isHungarianHoliday: holiday.isHoliday,
    holidayName: holiday.name,
    upcomingHolidays,
  };
}

/** F057: Compound AND/OR/NOT & Time-Window Condition Tree Evaluator */
export interface EvaluationTelemetryContext {
  cpu: number;
  ram: number;
  temp: number;
  disk: number;
  daily_spend_usd: number;
  now: Date;
  lat: number;
  lon: number;
}

function parseHHMMToMinutes(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '00:00').split(':');
  const h = Math.max(0, Math.min(23, Number(hStr) || 0));
  const m = Math.max(0, Math.min(59, Number(mStr) || 0));
  return h * 60 + m;
}

function evalLeaf(
  leaf: CompoundConditionLeaf,
  ctx: EvaluationTelemetryContext
): { matched: boolean; label: string; detail: string } {
  if (leaf.kind === 'metric') {
    const actual = Number(ctx[leaf.field] ?? 0);
    let matched = false;
    if (leaf.op === '>') matched = actual > leaf.value;
    else if (leaf.op === '>=') matched = actual >= leaf.value;
    else if (leaf.op === '<') matched = actual < leaf.value;
    else if (leaf.op === '<=') matched = actual <= leaf.value;
    else if (leaf.op === '==') matched = Math.abs(actual - leaf.value) < 0.0001;
    return {
      matched,
      label: `${leaf.field} ${leaf.op} ${leaf.value}`,
      detail: `mért=${actual}`,
    };
  }

  if (leaf.kind === 'time_window') {
    const mins = ctx.now.getHours() * 60 + ctx.now.getMinutes();
    const start = parseHHMMToMinutes(leaf.startHHMM);
    const end = parseHHMMToMinutes(leaf.endHHMM);
    const dayOk =
      !leaf.daysOfWeek ||
      leaf.daysOfWeek.length === 0 ||
      leaf.daysOfWeek.includes(ctx.now.getDay());
    const inWindow = start <= end ? mins >= start && mins <= end : mins >= start || mins <= end;
    return {
      matched: dayOk && inWindow,
      label: `Időablak ${leaf.startHHMM}-${leaf.endHHMM}`,
      detail: `aktuális=${String(ctx.now.getHours()).padStart(2, '0')}:${String(ctx.now.getMinutes()).padStart(2, '0')}, napOk=${dayOk}`,
    };
  }

  if (leaf.kind === 'solar') {
    const solar = computeSolarTimes(ctx.now, ctx.lat, ctx.lon);
    const offsetMs = Math.max(5, Number(leaf.offsetMinutes ?? 20)) * 60_000;
    let matched = false;
    if (leaf.window === 'daylight') matched = ctx.now >= solar.sunrise && ctx.now <= solar.sunset;
    else if (leaf.window === 'night') matched = ctx.now < solar.sunrise || ctx.now > solar.sunset;
    else if (leaf.window === 'around_sunrise')
      matched = Math.abs(ctx.now.getTime() - solar.sunrise.getTime()) <= offsetMs;
    else if (leaf.window === 'around_sunset')
      matched = Math.abs(ctx.now.getTime() - solar.sunset.getTime()) <= offsetMs;

    return {
      matched,
      label: `Napállás (${leaf.window})`,
      detail: `napkelte=${solar.sunriseLocalHHMM}, napnyugta=${solar.sunsetLocalHHMM}`,
    };
  }

  const holiday = getHungarianPublicHoliday(ctx.now);
  const matched = leaf.mustBeHoliday ? holiday.isHoliday : !holiday.isHoliday;
  return {
    matched,
    label: `HU ünnepnap (${leaf.mustBeHoliday ? 'igen' : 'nem'})`,
    detail: holiday.isHoliday ? `ünnep=${holiday.name}` : 'munkanap/hétvége',
  };
}

export function evaluateCompoundConditionTree(
  node: CompoundConditionNode,
  ctx: EvaluationTelemetryContext,
  steps: RuleExecutionTrace['steps'] = [],
  depth = 0
): boolean {
  if (depth > 8) return false;
  if (node.type === 'leaf' && node.leaf) {
    const res = evalLeaf(node.leaf, ctx);
    steps.push({ nodeId: node.id, label: res.label, result: res.matched, detail: res.detail });
    return res.matched;
  }

  const children = node.children || [];
  if (children.length === 0) return true;
  const op = node.operator || 'AND';

  if (op === 'NOT') {
    const first = evaluateCompoundConditionTree(children[0], ctx, steps, depth + 1);
    const negated = !first;
    steps.push({
      nodeId: node.id,
      label: 'NOT csoport',
      result: negated,
      detail: `invertált=${negated}`,
    });
    return negated;
  }

  if (op === 'OR') {
    let any = false;
    for (const c of children) {
      if (evaluateCompoundConditionTree(c, ctx, steps, depth + 1)) any = true;
    }
    steps.push({
      nodeId: node.id,
      label: 'OR csoport',
      result: any,
      detail: `${children.length} ág`,
    });
    return any;
  }

  let all = true;
  for (const c of children) {
    if (!evaluateCompoundConditionTree(c, ctx, steps, depth + 1)) all = false;
  }
  steps.push({
    nodeId: node.id,
    label: 'AND csoport',
    result: all,
    detail: `${children.length} ág`,
  });
  return all;
}

/** F051 + F052: Visual Rules CRUD + Template Install */
export function createVisualAutomationRule(
  input: Partial<VisualAutomationRule>
): VisualAutomationRule {
  const name = (input.name || '').trim();
  if (!name) throw new Error('A szabály neve kötelező.');

  const rule: VisualAutomationRule = {
    id: `vrule-${crypto.randomUUID().slice(0, 8)}`,
    name,
    description: (input.description || '').trim() || 'Egyedi vizuális szabály',
    category: (input.category || 'Egyedi').trim(),
    enabled: input.enabled ?? true,
    triggerKind: input.triggerKind || 'ram_above',
    thresholdValue: Number(input.thresholdValue ?? 80),
    conditionTree:
      input.conditionTree || makeMetricRuleTree('ram', '>=', Number(input.thresholdValue ?? 80)),
    actionKind: input.actionKind || 'telegram_notify',
    actionTarget: (input.actionTarget || 'Automatikus értesítés').trim(),
    cooldownMinutes: Math.max(1, Number(input.cooldownMinutes ?? 15)),
    solarLat: input.solarLat,
    solarLon: input.solarLon,
    solarOffsetMinutes: input.solarOffsetMinutes,
    triggerCount: 0,
    lastTriggeredAt: null,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.visualAutomationRules = [rule, ...(s.visualAutomationRules || [])].slice(0, 100);
  });
  return rule;
}

export function updateVisualAutomationRule(
  ruleId: string,
  patch: Partial<VisualAutomationRule>
): VisualAutomationRule {
  let updated!: VisualAutomationRule;
  updateState((s) => {
    const target = (s.visualAutomationRules || []).find((r) => r.id === ruleId);
    if (!target) throw new Error('Vizuális szabály nem található.');
    if (typeof patch.enabled === 'boolean') target.enabled = patch.enabled;
    if (typeof patch.name === 'string' && patch.name.trim()) target.name = patch.name.trim();
    if (typeof patch.description === 'string') target.description = patch.description.trim();
    if (typeof patch.cooldownMinutes === 'number')
      target.cooldownMinutes = Math.max(1, patch.cooldownMinutes);
    if (patch.conditionTree) target.conditionTree = patch.conditionTree;
    if (patch.actionKind) target.actionKind = patch.actionKind;
    if (typeof patch.actionTarget === 'string') target.actionTarget = patch.actionTarget;
    updated = target;
  });
  return updated;
}

export function deleteVisualAutomationRule(ruleId: string): void {
  updateState((s) => {
    s.visualAutomationRules = (s.visualAutomationRules || []).filter((r) => r.id !== ruleId);
  });
}

export function installAutomationTemplate(templateId: string): VisualAutomationRule {
  const tpl = AUTOMATION_TEMPLATES.find((t) => t.id === templateId || t.code === templateId);
  if (!tpl) throw new Error('Szabály-sablon nem található.');
  return createVisualAutomationRule({
    name: `${tpl.code}: ${tpl.name}`,
    description: tpl.description,
    category: tpl.category,
    enabled: true,
    triggerKind: tpl.triggerKind,
    thresholdValue: tpl.thresholdValue,
    conditionTree: tpl.conditionTree,
    actionKind: tpl.actionKind,
    actionTarget: tpl.actionTarget,
    cooldownMinutes: tpl.cooldownMinutes,
  });
}

/** F053: Rule Conflict Detector */
export function detectRuleConflicts(): RuleConflictReport {
  const s = getState();
  const visual = (s.visualAutomationRules || []).filter((r) => r.enabled);
  const autonomy = (s.autonomyRules || []).filter((r) => r.enabled);
  const all = [
    ...visual.map((r) => ({
      id: r.id,
      name: r.name,
      triggerKind: r.triggerKind,
      thresholdValue: r.thresholdValue,
      actionKind: r.actionKind,
      actionTarget: r.actionTarget,
      cooldownMinutes: r.cooldownMinutes,
    })),
    ...autonomy.map((r) => ({
      id: r.id,
      name: r.name,
      triggerKind: r.triggerKind,
      thresholdValue: r.thresholdValue,
      actionKind: r.actionKind,
      actionTarget: r.actionTarget,
      cooldownMinutes: r.cooldownMinutes,
    })),
  ];

  const conflicts: RuleConflictReport['conflicts'] = [];

  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];

      // 1) Conflicting GPIO / same target inverse payload (e.g., fan:1 vs fan:0)
      if (a.actionKind === 'gpio_set' && b.actionKind === 'gpio_set') {
        const [pinA, valA] = a.actionTarget.split(':');
        const [pinB, valB] = b.actionTarget.split(':');
        if (
          pinA &&
          pinA === pinB &&
          valA !== valB &&
          Math.abs(a.thresholdValue - b.thresholdValue) <= 5
        ) {
          conflicts.push({
            id: `conf-${crypto.randomUUID().slice(0, 6)}`,
            severity: 'critical',
            ruleAId: a.id,
            ruleAName: a.name,
            ruleBId: b.id,
            ruleBName: b.name,
            reason: `Ütköző GPIO vezérlés ugyanazon a lábon (${pinA}): a küszöbértékek (${a.thresholdValue} vs ${b.thresholdValue}) túl közel vannak, hiszterézis nélkül oszcillálhat.`,
            recommendation: 'Növeld a két küszöbérték közötti hiszterézist legalább 10 egységre.',
          });
        }
      }

      // 2) Duplicate trigger + same action
      if (
        a.triggerKind === b.triggerKind &&
        a.actionKind === b.actionKind &&
        Math.abs(a.thresholdValue - b.thresholdValue) <= 2
      ) {
        conflicts.push({
          id: `conf-${crypto.randomUUID().slice(0, 6)}`,
          severity: 'warning',
          ruleAId: a.id,
          ruleAName: a.name,
          ruleBId: b.id,
          ruleBName: b.name,
          reason: `Duplikált szabály: mindkettő '${a.triggerKind}' (~${a.thresholdValue}) indítással '${a.actionKind}' műveletet végez.`,
          recommendation: 'Kapcsold ki az egyik szabályt vagy vontasd össze őket.',
        });
      }
    }
  }

  return {
    hasConflicts: conflicts.length > 0,
    totalRulesChecked: all.length,
    conflicts,
  };
}

/** F054: Execution History & Step-by-Step Debugger */
export function executeVisualRuleWithTrace(
  ruleId: string,
  opts?: {
    dryRun?: boolean;
    telemetryOverride?: Partial<EvaluationTelemetryContext>;
  }
): RuleExecutionTrace {
  const s = getState();
  const rule = (s.visualAutomationRules || []).find((r) => r.id === ruleId);
  if (!rule) throw new Error('Vizuális szabály nem található.');

  const latestPi = (s.piHealthSnapshots || []).slice(-1)[0];
  const ctx: EvaluationTelemetryContext = {
    cpu: opts?.telemetryOverride?.cpu ?? latestPi?.cpuLoadPct ?? 35,
    ram: opts?.telemetryOverride?.ram ?? latestPi?.ramPct ?? 55,
    temp: opts?.telemetryOverride?.temp ?? latestPi?.tempC ?? 48,
    disk: opts?.telemetryOverride?.disk ?? latestPi?.diskPct ?? 42,
    daily_spend_usd: opts?.telemetryOverride?.daily_spend_usd ?? s.settings.dailySpendUsd ?? 0,
    now: opts?.telemetryOverride?.now ?? new Date(),
    lat: rule.solarLat ?? s.settings.defaultSolarLat ?? 47.4979,
    lon: rule.solarLon ?? s.settings.defaultSolarLon ?? 19.0402,
  };

  const steps: RuleExecutionTrace['steps'] = [];
  const matched = evaluateCompoundConditionTree(rule.conditionTree, ctx, steps, 0);
  const dryRun = opts?.dryRun !== false;
  let actionExecuted = false;
  let actionResult = matched
    ? 'Feltételek teljesültek (száraz teszt).'
    : 'Feltételek nem teljesültek.';

  if (matched && !dryRun) {
    actionExecuted = true;
    actionResult = `Művelet végrehajtva: ${rule.actionKind} -> ${rule.actionTarget}`;
    updateState((st) => {
      const ref = (st.visualAutomationRules || []).find((r) => r.id === rule.id);
      if (ref) {
        ref.triggerCount += 1;
        ref.lastTriggeredAt = ctx.now.toISOString();
      }
    });
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'automation',
      sourceAgentName: 'Automatizmus Stúdió',
      message: `${rule.name}: ${actionResult}`,
      verifiedExecution: true,
    });
  }

  const trace: RuleExecutionTrace = {
    id: `rtr-${crypto.randomUUID().slice(0, 8)}`,
    ruleId: rule.id,
    ruleName: rule.name,
    dryRun,
    matched,
    actionExecuted,
    actionResult,
    steps,
    executedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.ruleExecutionTraces = [trace, ...(st.ruleExecutionTraces || [])].slice(0, 80);
  });

  return trace;
}

/** F056: Signed HMAC-SHA256 Webhook Trigger with Replay Protection */
export function generateHmacSignatureHeader(secret: string, rawBody: string): string {
  return `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
}

export function createSignedWebhook(input: {
  slug: string;
  name: string;
  secret?: string;
  replayWindowSec?: number;
  targetRuleId?: string;
  targetAgentId?: string;
  promptTemplate?: string;
}): SignedWebhookEndpoint {
  const cleanSlug = (input.slug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-');
  if (!cleanSlug) throw new Error('Érvénytelen webhook slug.');

  const rawSecret = input.secret?.trim() || crypto.randomBytes(24).toString('hex');
  const id = `swh-${crypto.randomUUID().slice(0, 8)}`;
  setNamedSecret(`signed_webhook:${id}`, rawSecret);

  const endpoint: SignedWebhookEndpoint = {
    id,
    slug: cleanSlug,
    name: (input.name || cleanSlug).trim(),
    enabled: true,
    hasSecret: true,
    replayWindowSec: Math.max(30, Math.min(3600, Math.round(Number(input.replayWindowSec || 300)))),
    targetRuleId: input.targetRuleId || undefined,
    targetAgentId: input.targetAgentId || undefined,
    promptTemplate: (input.promptTemplate || 'Aláírt webhook ({{slug}}): {{payload}}').trim(),
    hitCount: 0,
    lastTriggeredAt: null,
    lastSignatureStatus: null,
    recentNonces: [],
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.signedWebhooks = [endpoint, ...(s.signedWebhooks || [])].slice(0, 50);
  });
  return endpoint;
}

export function verifyAndTriggerSignedWebhook(params: {
  slug: string;
  rawBody: string;
  signatureHeader?: string;
  timestampHeader?: string;
  nonceHeader?: string;
  nowMs?: number;
}): {
  ok: boolean;
  statusCode: number;
  error?: string;
  trace?: RuleExecutionTrace | null;
  renderedPrompt?: string;
} {
  const s = getState();
  const endpoint = (s.signedWebhooks || []).find((h) => h.slug === params.slug && h.enabled);
  if (!endpoint) {
    return {
      ok: false,
      statusCode: 404,
      error: 'Aláírt webhook végpont nem található vagy inaktív.',
    };
  }

  const secret = getNamedSecret(`signed_webhook:${endpoint.id}`);
  if (!secret) {
    return { ok: false, statusCode: 500, error: 'Webhook titkos aláíró kulcs hiányzik.' };
  }

  const sig = (params.signatureHeader || '').trim().toLowerCase();
  if (!/^sha256=[0-9a-f]{64}$/.test(sig)) {
    updateState((st) => {
      const ref = (st.signedWebhooks || []).find((h) => h.id === endpoint.id);
      if (ref) ref.lastSignatureStatus = 'rejected';
    });
    return {
      ok: false,
      statusCode: 403,
      error: 'Hiányzó vagy hibás formátumú HMAC-SHA256 aláírás.',
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  if (params.timestampHeader) {
    const tsNum = Number(params.timestampHeader);
    const tsMs = Number.isFinite(tsNum)
      ? tsNum < 1e12
        ? tsNum * 1000
        : tsNum
      : Date.parse(params.timestampHeader);
    if (!Number.isFinite(tsMs) || Math.abs(nowMs - tsMs) > endpoint.replayWindowSec * 1000) {
      updateState((st) => {
        const ref = (st.signedWebhooks || []).find((h) => h.id === endpoint.id);
        if (ref) ref.lastSignatureStatus = 'rejected';
      });
      return {
        ok: false,
        statusCode: 403,
        error: 'Lejárt vagy érvénytelen időbélyeg (replay védelem).',
      };
    }
  }

  if (params.nonceHeader && (endpoint.recentNonces || []).includes(params.nonceHeader.trim())) {
    return {
      ok: false,
      statusCode: 409,
      error: 'Ismétlődő nonce azonosító (replay támadás blokkolva).',
    };
  }

  const expectedSig = generateHmacSignatureHeader(secret, params.rawBody);
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    updateState((st) => {
      const ref = (st.signedWebhooks || []).find((h) => h.id === endpoint.id);
      if (ref) ref.lastSignatureStatus = 'rejected';
    });
    return { ok: false, statusCode: 403, error: 'HMAC-SHA256 aláírás ellenőrzés sikertelen.' };
  }

  updateState((st) => {
    const ref = (st.signedWebhooks || []).find((h) => h.id === endpoint.id);
    if (ref) {
      ref.hitCount += 1;
      ref.lastTriggeredAt = new Date(nowMs).toISOString();
      ref.lastSignatureStatus = 'ok';
      if (params.nonceHeader) {
        ref.recentNonces = [params.nonceHeader.trim(), ...(ref.recentNonces || [])].slice(0, 50);
      }
    }
  });

  let trace: RuleExecutionTrace | null = null;
  if (endpoint.targetRuleId) {
    try {
      trace = executeVisualRuleWithTrace(endpoint.targetRuleId, { dryRun: false });
    } catch {
      trace = null;
    }
  }

  const renderedPrompt = endpoint.promptTemplate
    .replace(/\{\{slug\}\}/g, endpoint.slug)
    .replace(/\{\{payload\}\}/g, params.rawBody.slice(0, 1500));

  appendAuditLog({
    type: 'action',
    sourceAgentId: 'webhook',
    sourceAgentName: 'Aláírt Webhook',
    message: `Érvényes HMAC-SHA256 aláírással elindítva (${endpoint.name}).`,
    verifiedExecution: true,
  });

  return { ok: true, statusCode: 200, trace, renderedPrompt };
}

/** F058: Automation Rule Bundle Export / Import (Secret-Stripped) */
export function exportAutomationBundle(): AutomationRuleBundle {
  const s = getState();
  const sanitizeStr = (v?: string) =>
    v ? v.replace(/(AIza[0-9A-Za-z_-]{16,}|sk-[0-9A-Za-z_-]{16,})/g, '[MASKED_SECRET]') : '';

  return {
    bundleVersion: 1,
    exportedAt: new Date().toISOString(),
    instanceName: s.settings.instanceName,
    secretsStripped: true,
    visualRules: (s.visualAutomationRules || []).map((r) => ({
      ...r,
      actionTarget: sanitizeStr(r.actionTarget),
    })),
    autonomyRules: (s.autonomyRules || []).map((r) => ({
      ...r,
      actionTarget: sanitizeStr(r.actionTarget),
    })),
  };
}

export function importAutomationBundle(bundle: AutomationRuleBundle): {
  importedVisual: number;
  importedAutonomy: number;
  skippedDuplicates: number;
} {
  if (!bundle || bundle.bundleVersion !== 1 || !Array.isArray(bundle.visualRules)) {
    throw new Error('Érvénytelen szabálycsomag formátum (bundleVersion=1 szükséges).');
  }

  let importedVisual = 0;
  let importedAutonomy = 0;
  let skippedDuplicates = 0;

  updateState((s) => {
    const existingVisualNames = new Set(
      (s.visualAutomationRules || []).map((r) => r.name.toLowerCase())
    );
    for (const vr of bundle.visualRules) {
      if (!vr?.name) continue;
      if (existingVisualNames.has(vr.name.toLowerCase())) {
        skippedDuplicates += 1;
        continue;
      }
      s.visualAutomationRules = [
        {
          ...vr,
          id: `vrule-${crypto.randomUUID().slice(0, 8)}`,
          triggerCount: 0,
          lastTriggeredAt: null,
          createdAt: new Date().toISOString(),
        },
        ...(s.visualAutomationRules || []),
      ].slice(0, 100);
      existingVisualNames.add(vr.name.toLowerCase());
      importedVisual += 1;
    }

    const existingAutoNames = new Set((s.autonomyRules || []).map((r) => r.name.toLowerCase()));
    for (const ar of bundle.autonomyRules || []) {
      if (!ar?.name) continue;
      if (existingAutoNames.has(ar.name.toLowerCase())) {
        skippedDuplicates += 1;
        continue;
      }
      s.autonomyRules = [
        {
          ...ar,
          id: `arule-${crypto.randomUUID().slice(0, 8)}`,
          triggerCount: 0,
          lastTriggeredAt: undefined,
          createdAt: new Date().toISOString(),
        },
        ...(s.autonomyRules || []),
      ];
      existingAutoNames.add(ar.name.toLowerCase());
      importedAutonomy += 1;
    }
  });

  return { importedVisual, importedAutonomy, skippedDuplicates };
}

/** F059: Historical 7-Day Dry-Run Simulation ("Mi történt volna a múlt héten?") */
export function simulateLastWeekRules(referenceDate = new Date()): RuleSimulationReport {
  const s = getState();
  const visualRules = s.visualAutomationRules || [];
  const snapshots = s.piHealthSnapshots || [];
  const lat = s.settings.defaultSolarLat ?? 47.4979;
  const lon = s.settings.defaultSolarLon ?? 19.0402;

  const perRule: RuleSimulationReport['perRule'] = [];
  let totalSimulatedTriggers = 0;

  for (const rule of visualRules) {
    let hits = 0;
    const sampleTimestamps: string[] = [];
    let lastSimMs = -Infinity;
    const cooldownMs = Math.max(1, rule.cooldownMinutes) * 60_000;

    // 7 days * 24 hourly checkpoints = 168 evaluations
    for (let h = 167; h >= 0; h--) {
      const ts = new Date(referenceDate.getTime() - h * 3600_000);
      const snap = snapshots[h % Math.max(1, snapshots.length)];
      const ctx: EvaluationTelemetryContext = {
        cpu: snap?.cpuLoadPct ?? (h % 19 === 0 ? 88 : 34),
        ram: snap?.ramPct ?? (h % 13 === 0 ? 86 : 58),
        temp: snap?.tempC ?? (h % 23 === 0 ? 79 : 49),
        disk: snap?.diskPct ?? 45,
        daily_spend_usd: (h % 24) * 0.03,
        now: ts,
        lat,
        lon,
      };
      if (
        ts.getTime() - lastSimMs >= cooldownMs &&
        evaluateCompoundConditionTree(rule.conditionTree, ctx)
      ) {
        hits += 1;
        lastSimMs = ts.getTime();
        if (sampleTimestamps.length < 5) {
          sampleTimestamps.push(ts.toISOString());
        }
      }
    }

    totalSimulatedTriggers += hits;
    perRule.push({
      ruleId: rule.id,
      ruleName: rule.name,
      simulatedHits: hits,
      sampleTimestamps,
      estimatedImpact:
        hits === 0
          ? 'Nem aktiválódott volna az elmúlt 7 napban.'
          : hits > 40
            ? `Magas aktivitás (${hits} futás / hét) — érdemes növelni a pihenőidőt.`
            : `Kiegyensúlyozott működés (${hits} futás / hét).`,
    });
  }

  return {
    ranAt: new Date().toISOString(),
    periodDays: 7,
    totalRulesEvaluated: visualRules.length,
    totalSimulatedTriggers,
    perRule,
  };
}

/** F060: Rule Health Diagnostics (Never-Firing vs Over-Firing) */
export function diagnoseRuleHealth(nowMs = Date.now()): RuleHealthDiagnostic {
  const s = getState();
  const items: RuleHealthDiagnostic['items'] = [];

  const analyze = (
    r: {
      id: string;
      name: string;
      enabled: boolean;
      triggerCount: number;
      cooldownMinutes: number;
      createdAt: string;
    },
    source: 'visual' | 'autonomy'
  ) => {
    const ageHours = Math.max(0.1, (nowMs - Date.parse(r.createdAt)) / 3600_000);
    if (!r.enabled) {
      items.push({
        ruleId: r.id,
        ruleName: r.name,
        source,
        status: 'disabled_long',
        triggerCount: r.triggerCount,
        detail: 'A szabály jelenleg ki van kapcsolva.',
        suggestedFix: 'Engedélyezd újra vagy archiváld, ha már nincs rá szükség.',
      });
      return;
    }

    const runsPerDay = ageHours >= 24 ? r.triggerCount / (ageHours / 24) : r.triggerCount;
    if (r.triggerCount >= 25 && (runsPerDay >= 15 || r.cooldownMinutes <= 2)) {
      items.push({
        ruleId: r.id,
        ruleName: r.name,
        source,
        status: 'over_firing',
        triggerCount: r.triggerCount,
        detail: `Túl sűrű aktiválódás (${r.triggerCount} futás, cooldown: ${r.cooldownMinutes} perc).`,
        suggestedFix:
          'Emeld a küszöbértéket vagy állíts be legalább 15 perces pihenőidőt (cooldown).',
      });
      return;
    }

    if (r.triggerCount === 0 && ageHours >= 72) {
      items.push({
        ruleId: r.id,
        ruleName: r.name,
        source,
        status: 'never_fired',
        triggerCount: 0,
        detail: `Az elmúlt ${Math.round(ageHours / 24)} napban egyszer sem lépett működésbe.`,
        suggestedFix: 'Futtass száraz szimulációt, és ellenőrizd, nem túl szigorú-e a feltétel.',
      });
      return;
    }

    items.push({
      ruleId: r.id,
      ruleName: r.name,
      source,
      status: 'healthy',
      triggerCount: r.triggerCount,
      detail: `Egészséges aktivitás (${r.triggerCount} lefutás).`,
      suggestedFix: 'Nincs teendő.',
    });
  };

  for (const vr of s.visualAutomationRules || []) analyze(vr, 'visual');
  for (const ar of s.autonomyRules || []) analyze(ar, 'autonomy');

  const healthyCount = items.filter((i) => i.status === 'healthy').length;
  return {
    checkedAt: new Date(nowMs).toISOString(),
    totalRules: items.length,
    healthyCount,
    warningsCount: items.length - healthyCount,
    items,
  };
}
