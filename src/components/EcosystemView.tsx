import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  Compass,
  CreditCard,
  Download,
  Eye,
  GitBranch,
  Globe,
  HeartPulse,
  Home,
  ListChecks,
  Mail,
  Mic,
  Package,
  Play,
  Plus,
  RefreshCw,
  Reply,
  Rss,
  Share2,
  Sliders,
  Timer,
  Trash2,
  Upload,
  Users,
  Wallet,
  Webhook,
  Workflow,
  Youtube,
} from 'lucide-react';
import type { NovaSwarmState, ScheduleAwareness, WorkflowStep } from '../../shared/types';
import { useLocale } from '../locales/translations';
import { InfoHint } from './InfoHint';
import { EcosystemViewSection1 } from './EcosystemView/EcosystemViewSection1';
import { EcosystemViewSection2 } from './EcosystemView/EcosystemViewSection2';
import { EcosystemViewSection3 } from './EcosystemView/EcosystemViewSection3';
import { EcosystemViewSection4 } from './EcosystemView/EcosystemViewSection4';
import { EcosystemViewSection5 } from './EcosystemView/EcosystemViewSection5';
import { EcosystemViewSection6 } from './EcosystemView/EcosystemViewSection6';
import { EcosystemViewSection7 } from './EcosystemView/EcosystemViewSection7';
import { EcosystemViewSection8 } from './EcosystemView/EcosystemViewSection8';
import { EcosystemViewSection9 } from './EcosystemView/EcosystemViewSection9';
import { EcosystemViewSection10 } from './EcosystemView/EcosystemViewSection10';
import { EcosystemViewSection11 } from './EcosystemView/EcosystemViewSection11';
import { EcosystemViewPart1 } from './EcosystemView/EcosystemViewPart1';

const LifePortalLabPanel = lazy(() =>
  import('./LifePortalLabPanel').then((m) => ({ default: m.LifePortalLabPanel }))
);
const LifeAutopilotLabPanel = lazy(() =>
  import('./LifeAutopilotLabPanel').then((m) => ({ default: m.LifeAutopilotLabPanel }))
);
const AutomationStudioPanel = lazy(() =>
  import('./AutomationStudioPanel').then((m) => ({ default: m.AutomationStudioPanel }))
);
const SmartHomeStudioPanel = lazy(() =>
  import('./SmartHomeStudioPanel').then((m) => ({ default: m.SmartHomeStudioPanel }))
);
const CommunicationHubPanel = lazy(() =>
  import('./CommunicationHubPanel').then((m) => ({ default: m.CommunicationHubPanel }))
);
const AgendaProductivityPanel = lazy(() =>
  import('./AgendaProductivityPanel').then((m) => ({ default: m.AgendaProductivityPanel }))
);
const PersonalFinancePanel = lazy(() =>
  import('./PersonalFinancePanel').then((m) => ({ default: m.PersonalFinancePanel }))
);
const HealthLifestylePanel = lazy(() =>
  import('./HealthLifestylePanel').then((m) => ({ default: m.HealthLifestylePanel }))
);
const TravelLocalPanel = lazy(() =>
  import('./TravelLocalPanel').then((m) => ({ default: m.TravelLocalPanel }))
);
const FamilyHomePanel = lazy(() =>
  import('./FamilyHomePanel').then((m) => ({ default: m.FamilyHomePanel }))
);
const BusinessSuitePanel = lazy(() =>
  import('./BusinessSuitePanel').then((m) => ({ default: m.BusinessSuitePanel }))
);
const IntegrationsHubPanel = lazy(() =>
  import('./IntegrationsHubPanel').then((m) => ({ default: m.IntegrationsHubPanel }))
);
const VoiceSpeechPanel = lazy(() =>
  import('./VoiceSpeechPanel').then((m) => ({ default: m.VoiceSpeechPanel }))
);
const FileShareHubPanel = lazy(() =>
  import('./FileShareHubPanel').then((m) => ({ default: m.FileShareHubPanel }))
);
const AgentStudioPanel = lazy(() =>
  import('./AgentStudioPanel').then((m) => ({ default: m.AgentStudioPanel }))
);

interface Props {
  state: NovaSwarmState;
  requestedSubTab?: { id: string; nonce: number } | null;
  onRefreshState: () => Promise<void>;
}

type EcoTab =
  | 'workflows'
  | 'automation_studio'
  | 'comms_hub'
  | 'webhooks'
  | 'rss'
  | 'email'
  | 'calendar'
  | 'smarthome'
  | 'repos'
  | 'habits'
  | 'expenses'
  | 'watchdog_media'
  | 'journal'
  | 'lists_subs'
  | 'life_portal'
  | 'life_os_b4'
  | 'agenda_hub'
  | 'finance_studio'
  | 'health_studio'
  | 'travel_local'
  | 'family_home'
  | 'business_suite'
  | 'integrations_hub'
  | 'agent_studio'
  | 'voice_speech'
  | 'file_sharing'
  | 'bundle';

export const EcosystemView: React.FC<Props> = ({ state, requestedSubTab, onRefreshState }) => {
  const { tx, intlLocale } = useLocale();
  const [tab, setTab] = useState<EcoTab>('workflows');
  const [smartHomeSubMode, setSmartHomeSubMode] = useState<'studio' | 'ha'>('studio');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const id = requestedSubTab?.id;
    if (!id) return;
    const valid: EcoTab[] = [
      'workflows',
      'automation_studio',
      'comms_hub',
      'webhooks',
      'rss',
      'email',
      'calendar',
      'smarthome',
      'repos',
      'habits',
      'expenses',
      'watchdog_media',
      'journal',
      'lists_subs',
      'life_portal',
      'life_os_b4',
      'agenda_hub',
      'finance_studio',
      'health_studio',
      'travel_local',
      'family_home',
      'business_suite',
      'integrations_hub',
      'agent_studio',
      'voice_speech',
      'file_sharing',
      'bundle',
    ];
    if (valid.includes(id as EcoTab)) {
      setTab(id as EcoTab);
      setStatusMsg(null);
      if (id === 'lists_subs') {
        void loadSubSummary();
      }
    }
  }, [requestedSubTab]);

  // Workflows (Ú17, M51, M57)
  const [wfName, setWfName] = useState('');
  const [wfTrigger, setWfTrigger] = useState<
    'manual' | 'cron' | 'webhook' | 'uptime_down' | 'feed_item' | 'ha_state'
  >('manual');
  const [wfTrigCfg, setWfTrigCfg] = useState('60');
  const [wfCond, setWfCond] = useState('');
  const [wfAction, setWfAction] = useState<'agent_prompt' | 'kanban_create' | 'notify'>(
    'agent_prompt'
  );
  const [wfPayload, setWfPayload] = useState('');
  const [wfSteps, setWfSteps] = useState<WorkflowStep[]>([]);
  const [stepType, setStepType] = useState<WorkflowStep['type']>('web_search');
  const [stepTarget, setStepTarget] = useState('');
  const [stepPayload, setStepPayload] = useState('');

  // Webhooks (Ú19)
  const [whSlug, setWhSlug] = useState('');
  const [whName, setWhName] = useState('');
  const [whSecret, setWhSecret] = useState('');
  const [whTpl, setWhTpl] = useState(() => tx('Bejövő webhook ({{slug}}): {{payload}}'));

  // RSS (Ú6)
  const [rssName, setRssName] = useState('');
  const [rssUrl, setRssUrl] = useState('');
  const [briefing, setBriefing] = useState<string | null>(null);

  // Email (Ú7)
  const [emImapHost, setEmImapHost] = useState(state.emailConfig.imapHost || '');
  const [emImapPort, setEmImapPort] = useState(state.emailConfig.imapPort || 993);
  const [emSmtpHost, setEmSmtpHost] = useState(state.emailConfig.smtpHost || '');
  const [emSmtpPort, setEmSmtpPort] = useState(state.emailConfig.smtpPort || 465);
  const [emUser, setEmUser] = useState(state.emailConfig.username || '');
  const [emPass, setEmPass] = useState('');
  const [emTo, setEmTo] = useState('');
  const [emSubject, setEmSubject] = useState('');
  const [emBody, setEmBody] = useState('');
  const [emInReplyTo, setEmInReplyTo] = useState('');
  const [selectedEmail, setSelectedEmail] = useState<{
    uid: number;
    subject: string;
    from: string;
    date: string;
    body: string;
  } | null>(null);
  const [loadingEmailUid, setLoadingEmailUid] = useState<number | null>(null);

  // Calendar (Ú8 + B9)
  const [calTitle, setCalTitle] = useState('');
  const [calStart, setCalStart] = useState('');
  const [calRem, setCalRem] = useState(15);
  const [icsText, setIcsText] = useState('');
  const [scheduleAwareness, setScheduleAwareness] = useState<ScheduleAwareness | null>(null);

  useEffect(() => {
    if (tab !== 'calendar') return;
    void fetch('/api/calendar/awareness')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ScheduleAwareness | null) => {
        if (d) setScheduleAwareness(d);
      })
      .catch(() => {});
  }, [tab, state.calendarEvents.length]);

  // Smart Home (Ú13)
  const [shName, setShName] = useState('');
  const [shKind, setShKind] = useState<'home_assistant' | 'mqtt'>('home_assistant');
  const [shEntity, setShEntity] = useState('');
  const [haStates, setHaStates] = useState<Array<{ entity_id: string; state: string }>>([]);
  const [mqttTopic, setMqttTopic] = useState('novaswarm/cmd');
  const [mqttMsg, setMqttMsg] = useState('ping');

  // GitHub Repos (Ú16)
  const [repoSlug, setRepoSlug] = useState('');
  const [repoBranch, setRepoBranch] = useState('main');

  // Habits & Focus (Ú24)
  const [habName, setHabName] = useState('');
  const [habTarget, setHabTarget] = useState(5);
  const [focusLabel, setFocusLabel] = useState(() => tx('Mély fókusz blokk'));
  const [focusMins, setFocusMins] = useState(25);

  // Expenses (Ú25)
  const [expMerchant, setExpMerchant] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCurrency, setExpCurrency] = useState('HUF');
  const [csvText, setCsvText] = useState('');

  // Watchdog & Media (Ú36, Ú43, Ú44)
  const [wpName, setWpName] = useState('');
  const [wpUrl, setWpUrl] = useState('');
  const [audioTitle, setAudioTitle] = useState(() => tx('Hangjegyzet'));
  const [audioSaveVault, setAudioSaveVault] = useState(true);
  const [audioResult, setAudioResult] = useState<{
    transcript: string;
    engine: string;
    summaryMarkdown: string;
    obsidianPath?: string;
  } | null>(null);
  const [audioBusy, setAudioBusy] = useState(false);
  const [ytUrl, setYtUrl] = useState('');
  const [ytCreateCards, setYtCreateCards] = useState(true);
  const [ytResult, setYtResult] = useState<{
    title: string;
    summaryMarkdown: string;
    createdCardsCount: number;
  } | null>(null);
  const [ytBusy, setYtBusy] = useState(false);

  // Daily Journal (Ú50)
  const [jrDate, setJrDate] = useState(new Date().toISOString().slice(0, 10));
  const [jrMood, setJrMood] = useState(4);
  const [jrEnergy, setJrEnergy] = useState(4);
  const [jrGoals, setJrGoals] = useState('');
  const [jrCompleted, setJrCompleted] = useState('');
  const [jrNotes, setJrNotes] = useState('');

  // Shared Lists & Subscriptions (Ú51, Ú52)
  const [listName, setListName] = useState(() => tx('Bevásárlólista'));
  const [listItemText, setListItemText] = useState('');
  const [subName, setSubName] = useState('');
  const [subCategory, setSubCategory] = useState(() => tx('Szoftver'));
  const [subAmount, setSubAmount] = useState('');
  const [subCurrency, setSubCurrency] = useState('HUF');
  const [subCycle, setSubCycle] = useState<'monthly' | 'yearly' | 'once'>('monthly');
  const [subDueDate, setSubDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [subReminderDays, setSubReminderDays] = useState(5);
  const [subNotes, setSubNotes] = useState('');
  const [subSummary, setSubSummary] = useState<{
    monthlyByCurrency: Record<string, number>;
    upcomingRenewals: Array<{
      id: string;
      name: string;
      nextDueDate: string;
      amount: number;
      currency: string;
    }>;
  } | null>(null);

  // Bundle (Ú29)
  const [bundleJson, setBundleJson] = useState('');

  const today = new Date().toISOString().slice(0, 10);

  const loadSubSummary = async () => {
    try {
      const r = await fetch('/api/subscriptions/summary');
      if (r.ok) {
        const d = await r.json();
        setSubSummary(d);
      }
    } catch {
      // ignore
    }
  };

  const tabs: Array<{ id: EcoTab; label: string; icon: React.ReactNode; hint: string }> = [
    {
      id: 'workflows',
      label: tx('Automatizmusok'),
      icon: <Workflow className="h-3.5 w-3.5" />,
      hint: tx(
        '„Ha ez történik, akkor csináld azt” szabályok: időzítőre vagy eseményre automatikus feladatok indítása.'
      ),
    },
    {
      id: 'automation_studio',
      label: tx('Szabálystúdió & 50 Sablon'),
      icon: <Sliders className="h-3.5 w-3.5" />,
      hint: tx(
        '50 magyar szabály-sablon, vizuális feltételszerkesztő, 7 napos szimuláció, napkelte/napnyugta és HMAC webhookok.'
      ),
    },
    {
      id: 'comms_hub',
      label: tx('Kommunikáció & Értesítők'),
      icon: <Bell className="h-3.5 w-3.5" />,
      hint: tx(
        'Telegram topic útvonalak és gyorsgombok, SMTP napi jelentés, csendes órák, digest, többnyelvű válasz és .ics meghívók.'
      ),
    },
    {
      id: 'webhooks',
      label: tx('Külső Értesítők'),
      icon: <Webhook className="h-3.5 w-3.5" />,
      hint: tx(
        'Egyedi webcímek (webhookok), amelyeken külső appok értesíteni tudják a rendszeredet.'
      ),
    },
    {
      id: 'rss',
      label: tx('Hírek & Briefing'),
      icon: <Rss className="h-3.5 w-3.5" />,
      hint: tx('Kedvenc híroldalaid követése és napi összefoglaló készítése a friss cikkekből.'),
    },
    {
      id: 'email',
      label: tx('Email Postafiók'),
      icon: <Mail className="h-3.5 w-3.5" />,
      hint: tx(
        'Bejövő levelek olvasása és válaszok küldése a saját IMAP/SMTP postafiókodon keresztül.'
      ),
    },
    {
      id: 'calendar',
      label: tx('Naptár'),
      icon: <Calendar className="h-3.5 w-3.5" />,
      hint: tx('Események, határidők és emlékeztetők kezelése vagy .ics naptárfájl beolvasása.'),
    },
    {
      id: 'smarthome',
      label: tx('Okosotthon'),
      icon: <Home className="h-3.5 w-3.5" />,
      hint: tx(
        'Home Assistant és MQTT eszközök (lámpák, szenzorok, kapcsolók) állapotának lekérdezése és vezérlése.'
      ),
    },
    {
      id: 'repos',
      label: tx('Kódfigyelő'),
      icon: <GitBranch className="h-3.5 w-3.5" />,
      hint: tx('GitHub projektek követése, hogy azonnal lásd az új változtatásokat.'),
    },
    {
      id: 'watchdog_media',
      label: tx('Weboldal-figyelő & Hang/YouTube'),
      icon: <Eye className="h-3.5 w-3.5" />,
      hint: tx(
        'Weboldalak változásainak figyelése, hangjegyzetek szöveggé alakítása és YouTube videók összegzése.'
      ),
    },
    {
      id: 'journal',
      label: tx('Napi Napló'),
      icon: <BookOpen className="h-3.5 w-3.5" />,
      hint: tx('Hangulat, energiaszint és napi gondolatok feljegyzése.'),
    },
    {
      id: 'lists_subs',
      label: tx('Bevásárlólista & Előfizetések'),
      icon: <ListChecks className="h-3.5 w-3.5" />,
      hint: tx(
        'Közös listák (pl. bevásárlás) és havi előfizetések, lejárati határidők nyomon követése.'
      ),
    },
    {
      id: 'habits',
      label: tx('Szokások & Fókusz'),
      icon: <Timer className="h-3.5 w-3.5" />,
      hint: tx('Napi jó szokások pipálása és fókuszidőzítő (Pomodoro) elindítása.'),
    },
    {
      id: 'expenses',
      label: tx('Kiadások & CSV'),
      icon: <Wallet className="h-3.5 w-3.5" />,
      hint: tx('Napi költések rögzítése vagy banki CSV kivonat gyors összesítése.'),
    },
    {
      id: 'life_portal',
      label: tx('Ismerősök, Csomagok & Valuta'),
      icon: <Package className="h-3.5 w-3.5" />,
      hint: tx(
        'Személyes névjegyek, csomagkövetés, heti étrend, devizaváltó és nyilvános megosztási linkek.'
      ),
    },
    {
      id: 'life_os_b4',
      label: tx('Okmányszéf, Árfigyelő & Receptek'),
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
      hint: tx(
        'Garanciák és iratok lejárati figyelője, webshop árfigyelés, otthoni hozzávalókból receptötletek és céltervező.'
      ),
    },
    {
      id: 'agenda_hub',
      label: tx('Napirend & GTD'),
      icon: <ListChecks className="h-3.5 w-3.5" />,
      hint: tx(
        'Reggeli csomag, ismétlődő GTD teendők, csendes fókuszvédelem, Pomodoro, heti terv és gyorsrögzítés.'
      ),
    },
    {
      id: 'finance_studio',
      label: tx('Pénzügy Stúdió'),
      icon: <CreditCard className="h-3.5 w-3.5" />,
      hint: tx(
        'Kizárólag helyi személyes pénzügyi nyilvántartó, CSV import, rezsi emlékeztetők, keretek, árfolyamok és helyi blokk-OCR.'
      ),
    },
    {
      id: 'health_studio',
      label: tx('Egészség & Életmód'),
      icon: <HeartPulse className="h-3.5 w-3.5" />,
      hint: tx(
        'Nem orvosi, szigorúan helyi vitamin-emlékeztető, víz/étkezés, edzésnapló, hűtő lejárat, titkosított étrend és pollenfigyelő.'
      ),
    },
    {
      id: 'travel_local',
      label: tx('Utazás & Helyi'),
      icon: <Compass className="h-3.5 w-3.5" />,
      hint: tx(
        'Magyar időjárás-előrejelzés, MÁV/BKK/Volán késés-figyelő, útvonal, üzemanyagár, ünnepnapok, csillagászat és úti költségosztó.'
      ),
    },
    {
      id: 'family_home',
      label: tx('Család & Otthon'),
      icon: <Users className="h-3.5 w-3.5" />,
      hint: tx(
        'Helyi-első családi naptár rotációval, házi feladatok, bevásárlólista, háztartási gépek, QR leltár, garancia és szerepkörök.'
      ),
    },
    {
      id: 'business_suite',
      label: tx('Vállalkozás & NovaRent'),
      icon: <Briefcase className="h-3.5 w-3.5" />,
      hint: tx(
        'Ügyfél-CRM, HUF/ÁFA ajánlat és számla (PDF/HTML), eszközbérlés, készletküszöb, szerződések, robots-tiszteletben tartó árfigyelő és üzleti Kanban.'
      ),
    },
    {
      id: 'integrations_hub',
      label: tx('Integrációk Hub'),
      icon: <Sliders className="h-3.5 w-3.5" />,
      hint: tx(
        'Home Assistant, MQTT (+/#), Zigbee2MQTT, CalDAV/ICS, Nextcloud/WebDAV, Immich, Paperless-ngx, Plex/Jellyfin, Pi-hole/AdGuard és Prometheus.'
      ),
    },
    {
      id: 'agent_studio',
      label: 'Böngésző & Csatlakozók',
      icon: <Globe className="h-3.5 w-3.5" />,
      hint: 'Beépített vezérelhető böngésző (Sentinel jóváhagyással), Google Workspace, több-AI híd és egyedi API-generátor.',
    },
    {
      id: 'voice_speech',
      label: tx('Hang & Beszéd'),
      icon: <Mic className="h-3.5 w-3.5" />,
      hint: tx(
        'Helyi ébresztőszó, offline STT, magyar TTS, okosotthon hangparancsok, éjszakai csendes mód és Telegram hangválasz.'
      ),
    },
    {
      id: 'file_sharing',
      label: tx('Fájl- & Adatmegosztás'),
      icon: <Share2 className="h-3.5 w-3.5" />,
      hint: tx(
        'LAN QR fájlmegosztás, vágólap-szinkron, Syncthing, letöltő, kereső, duplikáció, mappamegfigyelő, képfeldolgozó és riportcsomagok.'
      ),
    },
    {
      id: 'bundle',
      label: tx('Adatmentés Export/Import'),
      icon: <Download className="h-3.5 w-3.5" />,
      hint: tx(
        'Beállítások és adatok biztonságos (jelszavak és kulcsok nélküli) mentése vagy áttöltése fájlba.'
      ),
    },
  ];

  return (
    <EcosystemViewPart1
      ctx={{
        audioBusy,
        audioResult,
        audioSaveVault,
        audioTitle,
        briefing,
        bundleJson,
        calRem,
        calStart,
        calTitle,
        csvText,
        emBody,
        emImapHost,
        emImapPort,
        emInReplyTo,
        emPass,
        emSmtpHost,
        emSmtpPort,
        emSubject,
        emTo,
        emUser,
        expAmount,
        expCurrency,
        expMerchant,
        focusLabel,
        focusMins,
        haStates,
        habName,
        habTarget,
        icsText,
        intlLocale,
        jrCompleted,
        jrDate,
        jrEnergy,
        jrGoals,
        jrMood,
        jrNotes,
        listItemText,
        listName,
        loadSubSummary,
        loadingEmailUid,
        mqttMsg,
        mqttTopic,
        onRefreshState,
        repoBranch,
        repoSlug,
        rssName,
        rssUrl,
        scheduleAwareness,
        selectedEmail,
        setAudioBusy,
        setAudioResult,
        setAudioSaveVault,
        setAudioTitle,
        setBriefing,
        setBundleJson,
        setCalRem,
        setCalStart,
        setCalTitle,
        setCsvText,
        setEmBody,
        setEmImapHost,
        setEmImapPort,
        setEmInReplyTo,
        setEmPass,
        setEmSmtpHost,
        setEmSmtpPort,
        setEmSubject,
        setEmTo,
        setEmUser,
        setExpAmount,
        setExpCurrency,
        setExpMerchant,
        setFocusLabel,
        setFocusMins,
        setHaStates,
        setHabName,
        setHabTarget,
        setIcsText,
        setJrCompleted,
        setJrDate,
        setJrEnergy,
        setJrGoals,
        setJrMood,
        setJrNotes,
        setListItemText,
        setListName,
        setLoadingEmailUid,
        setMqttMsg,
        setMqttTopic,
        setRepoBranch,
        setRepoSlug,
        setRssName,
        setRssUrl,
        setSelectedEmail,
        setShEntity,
        setShKind,
        setShName,
        setSmartHomeSubMode,
        setStatusMsg,
        setStepPayload,
        setStepTarget,
        setStepType,
        setSubAmount,
        setSubCategory,
        setSubCurrency,
        setSubCycle,
        setSubDueDate,
        setSubName,
        setSubNotes,
        setSubReminderDays,
        setTab,
        setWfAction,
        setWfCond,
        setWfName,
        setWfPayload,
        setWfSteps,
        setWfTrigCfg,
        setWfTrigger,
        setWhName,
        setWhSecret,
        setWhSlug,
        setWhTpl,
        setWpName,
        setWpUrl,
        setYtBusy,
        setYtCreateCards,
        setYtResult,
        setYtUrl,
        shEntity,
        shKind,
        shName,
        smartHomeSubMode,
        state,
        statusMsg,
        stepPayload,
        stepTarget,
        stepType,
        subAmount,
        subCategory,
        subCurrency,
        subCycle,
        subDueDate,
        subName,
        subNotes,
        subReminderDays,
        subSummary,
        tab,
        tabs,
        today,
        tx,
        wfAction,
        wfCond,
        wfName,
        wfPayload,
        wfSteps,
        wfTrigCfg,
        wfTrigger,
        whName,
        whSecret,
        whSlug,
        whTpl,
        wpName,
        wpUrl,
        ytBusy,
        ytCreateCards,
        ytResult,
        ytUrl,
      }}
    />
  );
};
