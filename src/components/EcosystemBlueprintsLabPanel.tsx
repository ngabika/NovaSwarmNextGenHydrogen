import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Check,
  CheckSquare,
  Code2,
  Cpu,
  Download,
  FileText,
  GitBranch,
  HeartPulse,
  Layers,
  Lock,
  Network,
  Plus,
  Scale,
  Search,
  ShieldAlert,
  Sliders,
  Trash2,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { InfoHint } from './InfoHint';
import { useLocale } from '../locales/translations';
import type { PhraseKey } from '../locales/phraseKeys';
import type {
  AgentPersonaProfile,
  ArchitectureBlueprint,
  CommunicationDraft,
  HierarchicalGoalNode,
  NovaSwarmState,
  OmniCapabilityEntry,
  StudyPlanItem,
  TimeBlockSlot,
  UserContextProfile,
} from '../../shared/types';
import { EcosystemBlueprintsLabPanelSection1 } from './EcosystemBlueprintsLabPanel/EcosystemBlueprintsLabPanelSection1';
import { EcosystemBlueprintsLabPanelSection2 } from './EcosystemBlueprintsLabPanel/EcosystemBlueprintsLabPanelSection2';
import { EcosystemBlueprintsLabPanelSection3 } from './EcosystemBlueprintsLabPanel/EcosystemBlueprintsLabPanelSection3';
import { EcosystemBlueprintsLabPanelPart1 } from './EcosystemBlueprintsLabPanel/EcosystemBlueprintsLabPanelPart1';

interface Props {
  state?: NovaSwarmState;
  requestedInnerTab?: { id: string; nonce: number } | null;
  onRefreshState: () => Promise<void>;
}

type B8TabId = 'persona_style' | 'cognitive' | 'studio_dev' | 'analytics_catalog';

export const EcosystemBlueprintsLabPanel: React.FC<Props> = ({
  state,
  requestedInnerTab,
  onRefreshState,
}) => {
  const { tx } = useLocale();
  const [tab, setTab] = useState<B8TabId>('persona_style');

  useEffect(() => {
    if (!requestedInnerTab?.id) return;
    if (
      requestedInnerTab.id === 'persona_style' ||
      requestedInnerTab.id === 'cognitive' ||
      requestedInnerTab.id === 'studio_dev' ||
      requestedInnerTab.id === 'analytics_catalog'
    ) {
      setTab(requestedInnerTab.id);
    }
  }, [requestedInnerTab]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tab 1: Persona, Context, Style, Fact Vault, Tone/Prose, Framework
  const [newPersonaName, setNewPersonaName] = useState('');
  const [newPersonaRole, setNewPersonaRole] = useState('');
  const [newPersonaTone, setNewPersonaTone] = useState(() => tx('tárgyilagos, precíz'));
  const [newPersonaGuidance, setNewPersonaGuidance] = useState('');
  const [styleLabel, setStyleLabel] = useState(() => tx('Saját Minta'));
  const [styleSampleText, setStyleSampleText] = useState(() =>
    tx(
      'Kérlek vizsgáljuk meg a rendszer terhelését és a memória-használatot. Ha szükséges, állítsuk át a kontextust tömörebb módba a gyorsabb válaszidő érdekében.'
    )
  );
  const [factCategory, setFactCategory] = useState(() => tx('Projekt'));
  const [factKey, setFactKey] = useState('');
  const [factValue, setFactValue] = useState('');
  const [factQuery, setFactQuery] = useState('');
  const [toneText, setToneText] = useState(() =>
    tx(
      'Szia! Köszi a segítséget, légyszi nézz rá a szerver naplókra mert talán lassult a válaszidő.'
    )
  );
  const [targetTone, setTargetTone] = useState<
    'formal' | 'casual' | 'assertive' | 'empathetic' | 'bullet_executive'
  >('formal');
  const [toneResult, setToneResult] = useState<{
    transformed: string;
    changesApplied: string[];
  } | null>(null);
  const [proseResult, setProseResult] = useState<{
    wordCount: number;
    sentenceCount: number;
    avgWordsPerSentence: number;
    estimatedReadMinutes: number;
    estimatedSpeakSeconds: number;
    readabilityScore: number;
    suggestions: string[];
  } | null>(null);
  const [frameworkKind, setFrameworkKind] = useState<
    'adr' | 'rfc' | 'swot' | '5whys' | 'star' | 'postmortem' | 'eisenhower' | 'bluf'
  >('adr');
  const [frameworkTopic, setFrameworkTopic] = useState(() =>
    tx('SQLite WAL vs PostgreSQL választás Raspberry Pi csomóponton')
  );
  const [frameworkOut, setFrameworkOut] = useState<string | null>(null);

  // Tab 2: Cognitive Planner: Goal Tree, Handoff, Decision Matrix, Scenario, Red Team, PERT/RICE
  const [goalTitle, setGoalTitle] = useState('');
  const [goalHorizon, setGoalHorizon] = useState<HierarchicalGoalNode['horizon']>('quarterly');
  const [goalMilestones, setGoalMilestones] = useState(() =>
    tx('Követelmények tisztázása\nPrototípus elkészítése\nÉles ellenőrzés')
  );
  const [handoffTitle, setHandoffTitle] = useState('');
  const [handoffNote, setHandoffNote] = useState('');
  const [matrixTitle, setMatrixTitle] = useState(() => tx('Szerver üzemeltetési opció'));
  const [matrixCriteriaRaw, setMatrixCriteriaRaw] = useState(() =>
    tx('Megbízhatóság:5, Költség:3, Karbantartás:4')
  );
  const [matrixOptARaw, setMatrixOptARaw] = useState(() => tx('Helyi ARM64 Pi|9,9,7'));
  const [matrixOptBRaw, setMatrixOptBRaw] = useState(() => tx('Felhő VPS|8,5,9'));
  const [scenarioTopic, setScenarioTopic] = useState(() =>
    tx('Önálló AI Gateway bevezetése irodai hálózaton')
  );
  const [redTeamProposal, setRedTeamProposal] = useState(() =>
    tx('Azonnali élesítés minden külső szolgáltatásnál párhuzamosan.')
  );
  const [pertO, setPertO] = useState(4);
  const [pertM, setPertM] = useState(8);
  const [pertP, setPertP] = useState(16);
  const [pertReach, setPertReach] = useState(10);
  const [pertImpact, setPertImpact] = useState(3);
  const [pertRes, setPertRes] = useState<{
    pertExpectedHours: number;
    pertStdDevHours: number;
    safeUpperBound95Hours: number;
    riceScore: number;
  } | null>(null);

  // Tab 3: Meeting, Study, Glossary, Concept Graph, Snippets, Blueprint, Playbooks, SQL/Infra, Converters, PII
  const [meetingTitle, setMeetingTitle] = useState(() => tx('Heti Architektúra Egyeztetés'));
  const [meetingRaw, setMeetingRaw] = useState(() =>
    tx(
      '- [ ] Docker memóriakorlát beállítása @Gábor holnap\n- [ ] SQLite backup ellenőrzése @Anna péntek\nMikor történik a külső kulcs rotáció?'
    )
  );
  const [meetingImportInfo, setMeetingImportInfo] = useState<string | null>(null);
  const [digestTitle, setDigestTitle] = useState(() => tx('Rendszer Összefoglaló'));
  const [digestRaw, setDigestRaw] = useState(() =>
    tx(
      'A helyi elsődleges futtatás csökkenti a késleltést és megóvja a bizalmas adatokat. A hibrid router automatikusan vált tartalék szolgáltatóra hiba esetén. A rendszeres pillanatkép garantálja a gyors helyreállítást.'
    )
  );
  const [studyTopic, setStudyTopic] = useState(() =>
    tx('Docker cgroups és Linux memória menedzsment')
  );
  const [studyLevel, setStudyLevel] = useState<StudyPlanItem['level']>('intermediate');
  const [glTerm, setGlTerm] = useState('');
  const [glDomain, setGlDomain] = useState(() => tx('Infrastruktúra'));
  const [glDef, setGlDef] = useState('');
  const [conceptGraph, setConceptGraph] = useState<{
    mermaid: string;
    nodeCount: number;
    edgeCount: number;
  } | null>(null);
  const [snipTitle, setSnipTitle] = useState('');
  const [snipLang, setSnipLang] = useState('bash');
  const [snipCode, setSnipCode] = useState('');
  const [snipVarsRaw] = useState('service=novaswarm');
  const [snipRendered, setSnipRendered] = useState<string | null>(null);
  const [bpName, setBpName] = useState(() => tx('Otthoni Hibrid Szerver'));
  const [bpPattern, setBpPattern] = useState<ArchitectureBlueprint['pattern']>('iot_edge');
  const [sqlInput, setSqlInput] = useState('SELECT * FROM users WHERE active = 1;');
  const [sqlOut, setSqlOut] = useState<{
    riskLevel: string;
    findings: string[];
    recommendations: string[];
  } | null>(null);
  const [infraInput, setInfraInput] = useState(
    'services:\n  app:\n    image: node:latest\n    privileged: true'
  );
  const [infraOut, setInfraOut] = useState<{
    issueCount: number;
    issues: Array<{ severity: string; message: string }>;
  } | null>(null);
  const [convMode, setConvMode] = useState<
    'json_to_ts' | 'csv_to_markdown' | 'jwt_decode' | 'env_mask'
  >('json_to_ts');
  const [convPayload, setConvPayload] = useState(
    '{"host": "192.168.1.10", "port": 3000, "active": true}'
  );
  const [convOut, setConvOut] = useState<string | null>(null);
  const [piiText, setPiiText] = useState(() =>
    tx(
      'Ügyfél: teszt.user@example.com, telefon: +36 30 123 4567, IP: 192.168.1.44, kulcs: sk-testtoken1234567890abcdef'
    )
  );
  const [piiOut, setPiiOut] = useState<{
    sanitized: string;
    redactionsCount: number;
    categoriesFound: string[];
  } | null>(null);

  // Tab 4: Analytics, Finance, Units, Timeblocks, Checklists, Wellness, Drafts, Report & 200+ Catalog
  const [statsInput, setStatsInput] = useState('10, 12, 11, 13, 12, 95, 11, 12');
  const [statsOut, setStatsOut] = useState<{
    count: number;
    sum: number;
    mean: number;
    median: number;
    stdDev: number;
    min: number;
    max: number;
    p95: number;
    trendSlope: number;
    anomalies: Array<{ index: number; value: number; zScore: number }>;
  } | null>(null);
  const [finMode, setFinMode] = useState<'compound' | 'loan' | 'vat_hu'>('vat_hu');
  const [finPrincipal, setFinPrincipal] = useState(127000);
  const [finRate, setFinRate] = useState(8);
  const [finYears, setFinYears] = useState(10);
  const [finMonthly] = useState(50000);
  const [finVat, setFinVat] = useState(27);
  const [finOut, setFinOut] = useState<{
    summary: string;
    finalAmount: number;
    totalInterestOrTax: number;
  } | null>(null);
  const [unitVal, setUnitVal] = useState(100);
  const [unitFrom, setUnitFrom] = useState('mbps');
  const [unitTo, setUnitTo] = useState('mb/s');
  const [unitOut, setUnitOut] = useState<{
    formatted: string;
    worldClocks: Array<{ city: string; time: string }>;
  } | null>(null);
  const [tbStart, setTbStart] = useState('09:00');
  const [tbEnd, setTbEnd] = useState('11:00');
  const [tbTitle, setTbTitle] = useState(() => tx('Mély fókusz fejlesztés'));
  const [tbKind, setTbKind] = useState<TimeBlockSlot['kind']>('deep_work');
  const [tbConflictMsg, setTbConflictMsg] = useState<string | null>(null);
  const [wellSleep, setWellSleep] = useState(7.5);
  const [wellWater, setWellWater] = useState(2200);
  const [wellEnergy, setWellEnergy] = useState(8);
  const [wellMove, setWellMove] = useState(40);
  const [draftPurpose, setDraftPurpose] = useState(() => tx('Ütemterv jóváhagyás kérése'));
  const [draftTone, setDraftTone] = useState<CommunicationDraft['tone']>('formal');
  const [draftPoints] = useState(() =>
    tx('Első mérföldkő kész; tesztek sikeresek; pénteki élesítés javasolt.')
  );
  const [execReportMd, setExecReportMd] = useState<string | null>(null);

  // 200+ Capability Catalog state
  const [capQuery, setCapQuery] = useState('');
  const [capCategory, setCapCategory] = useState('');
  const [catalogData, setCatalogData] = useState<{
    totalCount: number;
    categories: string[];
    items: OmniCapabilityEntry[];
  } | null>(null);

  const postJson = async <T,>(url: string, body?: unknown): Promise<T> => {
    setErrorMsg(null);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json()) as T & { ok?: boolean; error?: string };
    if (!res.ok || data?.ok === false) {
      const msg = data?.error || `HTTP ${res.status}`;
      setErrorMsg(msg);
      throw new Error(msg);
    }
    return data;
  };

  const loadCatalog = async (q = capQuery, category = capCategory) => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (category.trim()) params.set('category', category.trim());
    const r = await fetch(`/api/v8/capabilities?${params.toString()}`);
    if (r.ok) {
      const d = (await r.json()) as {
        totalCount: number;
        categories: string[];
        items: OmniCapabilityEntry[];
      };
      setCatalogData(d);
    }
  };

  useEffect(() => {
    if (tab === 'analytics_catalog') {
      void loadCatalog();
    }
  }, [tab]);

  const personas: AgentPersonaProfile[] = state?.agentPersonas || [];
  const contexts: UserContextProfile[] = state?.userContextProfiles || [];
  const facts = useMemo(() => {
    const all = state?.factVault || [];
    const q = factQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (f) =>
        f.factKey.toLowerCase().includes(q) ||
        f.factValue.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
    );
  }, [state?.factVault, factQuery]);

  return (
    <EcosystemBlueprintsLabPanelPart1
      ctx={{
        bpName,
        bpPattern,
        capCategory,
        capQuery,
        catalogData,
        conceptGraph,
        contexts,
        convMode,
        convOut,
        convPayload,
        digestRaw,
        digestTitle,
        draftPoints,
        draftPurpose,
        draftTone,
        errorMsg,
        execReportMd,
        factCategory,
        factKey,
        factQuery,
        factValue,
        facts,
        finMode,
        finMonthly,
        finOut,
        finPrincipal,
        finRate,
        finVat,
        finYears,
        frameworkKind,
        frameworkOut,
        frameworkTopic,
        glDef,
        glDomain,
        glTerm,
        goalHorizon,
        goalMilestones,
        goalTitle,
        handoffNote,
        handoffTitle,
        infraInput,
        infraOut,
        loadCatalog,
        matrixCriteriaRaw,
        matrixOptARaw,
        matrixOptBRaw,
        matrixTitle,
        meetingImportInfo,
        meetingRaw,
        meetingTitle,
        newPersonaGuidance,
        newPersonaName,
        newPersonaRole,
        newPersonaTone,
        onRefreshState,
        personas,
        pertImpact,
        pertM,
        pertO,
        pertP,
        pertReach,
        pertRes,
        piiOut,
        piiText,
        postJson,
        proseResult,
        redTeamProposal,
        scenarioTopic,
        setBpName,
        setBpPattern,
        setCapCategory,
        setCapQuery,
        setConceptGraph,
        setConvMode,
        setConvOut,
        setConvPayload,
        setDigestRaw,
        setDigestTitle,
        setDraftPurpose,
        setDraftTone,
        setErrorMsg,
        setExecReportMd,
        setFactCategory,
        setFactKey,
        setFactQuery,
        setFactValue,
        setFinMode,
        setFinOut,
        setFinPrincipal,
        setFinRate,
        setFinVat,
        setFinYears,
        setFrameworkKind,
        setFrameworkOut,
        setFrameworkTopic,
        setGlDef,
        setGlDomain,
        setGlTerm,
        setGoalHorizon,
        setGoalMilestones,
        setGoalTitle,
        setHandoffNote,
        setHandoffTitle,
        setInfraInput,
        setInfraOut,
        setMatrixCriteriaRaw,
        setMatrixOptARaw,
        setMatrixOptBRaw,
        setMatrixTitle,
        setMeetingImportInfo,
        setMeetingRaw,
        setMeetingTitle,
        setNewPersonaGuidance,
        setNewPersonaName,
        setNewPersonaRole,
        setNewPersonaTone,
        setPertImpact,
        setPertM,
        setPertO,
        setPertP,
        setPertReach,
        setPertRes,
        setPiiOut,
        setPiiText,
        setProseResult,
        setRedTeamProposal,
        setScenarioTopic,
        setSnipCode,
        setSnipLang,
        setSnipRendered,
        setSnipTitle,
        setSqlInput,
        setSqlOut,
        setStatsInput,
        setStatsOut,
        setStatusMsg,
        setStudyLevel,
        setStudyTopic,
        setStyleLabel,
        setStyleSampleText,
        setTab,
        setTargetTone,
        setTbConflictMsg,
        setTbEnd,
        setTbKind,
        setTbStart,
        setTbTitle,
        setToneResult,
        setToneText,
        setUnitFrom,
        setUnitOut,
        setUnitTo,
        setUnitVal,
        setWellEnergy,
        setWellMove,
        setWellSleep,
        setWellWater,
        snipCode,
        snipLang,
        snipRendered,
        snipTitle,
        snipVarsRaw,
        sqlInput,
        sqlOut,
        state,
        statsInput,
        statsOut,
        statusMsg,
        studyLevel,
        studyTopic,
        styleLabel,
        styleSampleText,
        tab,
        targetTone,
        tbConflictMsg,
        tbEnd,
        tbKind,
        tbStart,
        tbTitle,
        toneResult,
        toneText,
        tx,
        unitFrom,
        unitOut,
        unitTo,
        unitVal,
        wellEnergy,
        wellMove,
        wellSleep,
        wellWater,
      }}
    />
  );
};
