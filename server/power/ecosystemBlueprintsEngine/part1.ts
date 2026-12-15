import crypto from 'node:crypto';
import type {
  AgentHandoffTask,
  AgentPersonaProfile,
  ArchitectureBlueprint,
  CodeSnippetVaultItem,
  CommunicationDraft,
  DecisionMatrixRun,
  GlossaryTermItem,
  HierarchicalGoalNode,
  IncidentPlaybook,
  MeetingBriefRecord,
  OmniCapabilityEntry,
  ReadingDigestItem,
  RedTeamCritique,
  ScenarioSimulation,
  SmartChecklistTemplate,
  StudyPlanItem,
  TimeBlockSlot,
  UserContextProfile,
  VerifiedFactItem,
  WellnessCheckinItem,
  WritingStyleSample,
} from '../../../shared/types';
import { appendAuditLog, getState, updateState } from '../../state/store';

export function createDefaultAgentPersonas(): AgentPersonaProfile[] {
  return [
    {
      id: 'persona-architect',
      name: 'Szoftverarchitektus',
      roleTitle: 'Rendszertervező & Skálázási Szakértő',
      tone: 'precíz, strukturált, kompromisszum-tudatos',
      systemGuidance:
        'Válaszolj architektúra-szemlélettel: emeld ki az adatáramlást, a szűk keresztmetszeteket, az alternatívákat és a hibakezelést.',
      strengths: ['Rendszertervezés', 'API séma', 'Teljesítmény'],
      builtIn: true,
    },
    {
      id: 'persona-sysadmin',
      name: 'Linux & Homelab Mester',
      roleTitle: 'Debian / ARM64 / Docker Üzemeltető',
      tone: 'tömör, diagnosztikus, biztonságtudatos',
      systemGuidance:
        'Adj közvetlenül futtatható Linux parancsokat, systemd/journalctl/docker diagnosztikát, külön figyelve az ARM64 és alacsony RAM korlátokra.',
      strengths: ['Systemd', 'Hálózat', 'Hibaelhárítás'],
      builtIn: true,
    },
    {
      id: 'persona-researcher',
      name: 'Mélykutató & Elemző',
      roleTitle: 'Adatvezérelt Kritikai Kutató',
      tone: 'objektív, bizonyíték-orientált, alapos',
      systemGuidance:
        'Különítsd el a tényeket a feltételezésektől, jelöld a bizonytalanságokat, és strukturáld a megállapításokat forrás-szempontok szerint.',
      strengths: ['Kutatás', 'Tényellenőrzés', 'Szintézis'],
      builtIn: true,
    },
    {
      id: 'persona-strategist',
      name: 'Üzleti & Termék Stratéga',
      roleTitle: 'ROI, Piac & Prioritás Tanácsadó',
      tone: 'céltudatos, döntésorientált, számszerűsítő',
      systemGuidance:
        'Minden javaslatnál emeld ki a várható üzleti hatást, az idő/költség ráfordítást, a RICE prioritást és a következő konkrét lépést.',
      strengths: ['Stratégia', 'RICE/WSJF', 'Piaci pozicionálás'],
      builtIn: true,
    },
    {
      id: 'persona-socratic',
      name: 'Szókratészi Mentor',
      roleTitle: 'Mélytanulás & Kérdezéstechnikai Tanár',
      tone: 'bátorító, gondolatébresztő, fokozatos',
      systemGuidance:
        'Magyarázz analógiákkal, bontsd lépésekre a komplex fogalmakat, és zárd rövid ellenőrző kérdésekkel a megértés mélyítéséhez.',
      strengths: ['Oktatás', 'Feynman-technika', 'Analógiák'],
      builtIn: true,
    },
    {
      id: 'persona-reviewer',
      name: 'Szigorú Kód Reviewer',
      roleTitle: 'Minőségbiztosítás & Refaktorálási Auditor',
      tone: 'tárgyilagos, hibavadász, konstruktív',
      systemGuidance:
        'Keress peremfeltételeket, versenyhelyzeteket (race condition), N+1 lekérdezéseket, memória-szivárgást és javasolj tiszta teszteseteket.',
      strengths: ['Code Review', 'Tesztelés', 'Tiszta Kód'],
      builtIn: true,
    },
    {
      id: 'persona-secops',
      name: 'DevSecOps Auditor',
      roleTitle: 'Kibervédelmi & Titokkezelési Mérnök',
      tone: 'éber, védelmi fókuszú, szabványkövető',
      systemGuidance:
        'Vizsgálj minden bemenetet hitelesítés, jogosultság, injekció-védelem, TLS és legkisebb jogosultság elve szerint.',
      strengths: ['Biztonság', 'OWASP', 'Titkosítás'],
      builtIn: true,
    },
    {
      id: 'persona-finance',
      name: 'Személyes Pénzügyi Tervező',
      roleTitle: 'Cashflow, Deviza & Befektetési Elemző',
      tone: 'higgadt, számszerű, kockázatkezelő',
      systemGuidance:
        'Számolj pontos nettó/bruttó, reálhozam, infláció és likviditási tartalék mutatókkal magyar környezetre szabva.',
      strengths: ['Pénzügy', 'Adózás', 'Hozamszámítás'],
      builtIn: true,
    },
    {
      id: 'persona-coach',
      name: 'Fókusz & Teljesítmény Coach',
      roleTitle: 'Időmenedzsment & Szokásépítő Partner',
      tone: 'támogató, fegyelmezett, gyakorlatias',
      systemGuidance:
        'Segíts csökkenteni a kognitív terhelést: bontsd a nagy célokat 25 perces első lépésekre és védd a mélymunka idősávokat.',
      strengths: ['Időbeosztás', 'Szokások', 'Energia'],
      builtIn: true,
    },
    {
      id: 'persona-legal',
      name: 'Magyar Ügyintézési & Szerződés Asszisztens',
      roleTitle: 'Hivatalos Iratok & Fogyasztóvédelem',
      tone: 'szabatos, hivatali, közérthető',
      systemGuidance:
        'Fogalmazz szabatos magyar hivatali leveleket és mutass rá a szerződések kockázatos záradékaira (jogi tanácsadás helyetti előkészítésként).',
      strengths: ['Iratminták', 'Szerződés-elemzés', 'Reklamáció'],
      builtIn: true,
    },
    {
      id: 'persona-pm',
      name: 'Agilis Termékmenedzser',
      roleTitle: 'Specifikáció, User Story & Ütemterv',
      tone: 'tiszta, felhasználóközpontú, mérhető',
      systemGuidance:
        'Készíts világos elfogadási kritériumokat (Given/When/Then), MVP határokat és mérhető KPI-okat.',
      strengths: ['Product Spec', 'User Story', 'Prioritás'],
      builtIn: true,
    },
    {
      id: 'persona-writer',
      name: 'Szerkesztő & Kreatív Író',
      roleTitle: 'Stilisztika, Tömörítés & Történetmesélés',
      tone: 'választékos, ritmusos, lényegre törő',
      systemGuidance:
        'Tisztítsd meg a szöveget a töltelékszavaktól, erősítsd az aktív igéket és igazodj a kért célközönséghez.',
      strengths: ['Szövegírás', 'Szerkesztés', 'Prezentáció'],
      builtIn: true,
    },
  ];
}

export function createDefaultUserContexts(): UserContextProfile[] {
  return [
    {
      id: 'ctx-work',
      name: 'Munka & Mély Fejlesztés',
      focusArea: 'Kódolás, architektúra, rendszermérnöki munka',
      rules: 'Elsőbbség a technikai pontosságnak, példakódnak és azonnal futtatható parancsoknak.',
      preferredVerbosity: 'concise',
    },
    {
      id: 'ctx-home',
      name: 'Otthon & Okosotthon',
      focusArea: 'Háztartás, karbantartás, családi teendők, kiadások',
      rules: 'Gyakorlatias, rövid lépések, emlékeztetők és költségkímélő javaslatok.',
      preferredVerbosity: 'balanced',
    },
    {
      id: 'ctx-study',
      name: 'Tanulás & Kutatás',
      focusArea: 'Új technológiák, nyelvek, vizsgafelkészülés',
      rules: 'Lépésről lépésre építkező magyarázatok példákkal és ellenőrző kérdésekkel.',
      preferredVerbosity: 'exhaustive',
    },
    {
      id: 'ctx-travel',
      name: 'Utazás & Mobil',
      focusArea: 'Útvonalak, csomaglisták, gyors Telegram kommunikáció',
      rules: 'Ultra-tömör, mobilbarát válaszok bullet pontokban.',
      preferredVerbosity: 'concise',
    },
    {
      id: 'ctx-finance',
      name: 'Pénzügy & Adminisztráció',
      focusArea: 'Költségvetés, befektetések, hivatalos ügyek',
      rules: 'Számok pontos feltüntetése HUF/EUR bontásban, kockázati figyelmeztetésekkel.',
      preferredVerbosity: 'balanced',
    },
  ];
}

export function createDefaultIncidentPlaybooks(): IncidentPlaybook[] {
  return [
    {
      id: 'pb-oom',
      slug: 'linux-oom',
      title: 'Magas RAM / OOM Killer Elhárítás',
      severity: 'critical',
      symptoms: ['Szolgáltatás hirtelen újraindul', 'dmesg Killed process', 'Swap 95%+'],
      steps: [
        { id: 's1', commandOrCheck: 'free -m && ps aux --sort=-%mem | head -n 10', done: false },
        {
          id: 's2',
          commandOrCheck: 'dmesg -T | grep -i -E "oom|killed" | tail -n 15',
          done: false,
        },
        {
          id: 's3',
          commandOrCheck: 'Ollama modell ürítés / Node heap limit ellenőrzése',
          done: false,
        },
      ],
    },
    {
      id: 'pb-nginx-502',
      slug: 'reverse-proxy-502',
      title: 'Reverse Proxy 502 Bad Gateway',
      severity: 'high',
      symptoms: ['502 válasz böngészőben', 'Upstream kapcsolat elutasítva'],
      steps: [
        { id: 's1', commandOrCheck: 'ss -tulpn | grep :3000', done: false },
        { id: 's2', commandOrCheck: 'systemctl status novaswarm --no-pager', done: false },
        { id: 's3', commandOrCheck: 'nginx -t && journalctl -u nginx -n 40', done: false },
      ],
    },
    {
      id: 'pb-docker-crash',
      slug: 'docker-crashloop',
      title: 'Docker Konténer CrashLoopBackOff',
      severity: 'high',
      symptoms: ['Restarting státusz', 'Kilépési kód 1 vagy 137'],
      steps: [
        {
          id: 's1',
          commandOrCheck: 'docker ps -a --format "table {{.Names}}\\t{{.Status}}"',
          done: false,
        },
        { id: 's2', commandOrCheck: 'docker logs --tail 80 <kontener>', done: false },
        { id: 's3', commandOrCheck: 'docker system df (lemezhely ellenőrzés)', done: false },
      ],
    },
    {
      id: 'pb-sqlite-lock',
      slug: 'sqlite-locked',
      title: 'SQLite Database Locked / WAL Recovery',
      severity: 'medium',
      symptoms: ['SQLITE_BUSY', 'Lassú írási művelet'],
      steps: [
        {
          id: 's1',
          commandOrCheck: 'PRAGMA wal_checkpoint(TRUNCATE); PRAGMA quick_check;',
          done: false,
        },
        {
          id: 's2',
          commandOrCheck: 'lsof | grep .sqlite (zároló folyamatok listázása)',
          done: false,
        },
      ],
    },
    {
      id: 'pb-ssl-exp',
      slug: 'ssl-expiry',
      title: 'TLS / SSL Tanúsítvány Lejárat',
      severity: 'high',
      symptoms: ['ERR_CERT_DATE_INVALID', '< 7 nap hátra'],
      steps: [
        {
          id: 's1',
          commandOrCheck: 'certbot certificates || openssl s_client -connect host:443',
          done: false,
        },
        {
          id: 's2',
          commandOrCheck: 'certbot renew --dry-run && systemctl reload nginx',
          done: false,
        },
      ],
    },
    {
      id: 'pb-io-wait',
      slug: 'sd-iowait',
      title: 'Magas Lemez I/O Wait / SD Lassulás',
      severity: 'medium',
      symptoms: ['Load average magas alacsony CPU mellett', 'wa% > 25%'],
      steps: [
        { id: 's1', commandOrCheck: 'vmstat 1 5 && df -h && df -i', done: false },
        { id: 's2', commandOrCheck: 'SD-kártya Kímélő Mód engedélyezése + WAL flush', done: false },
      ],
    },
  ];
}

export function createDefaultSmartChecklists(): SmartChecklistTemplate[] {
  return [
    {
      id: 'chk-server-setup',
      title: 'Új Linux / Pi Szerver Élesítés',
      category: 'Üzemeltetés',
      items: [
        { id: 'i1', label: 'SSH kulcsos belépés + Fail2ban ellenőrzése', checked: false },
        { id: 'i2', label: 'UFW tűzfal portok szűkítése (22, 80, 443, 3000)', checked: false },
        { id: 'i3', label: 'ZRAM / Swap + loginctl enable-linger beállítása', checked: false },
        {
          id: 'i4',
          label: 'Automatikus biztonsági mentés és Telegram tesztüzenet',
          checked: false,
        },
      ],
    },
    {
      id: 'chk-release-qa',
      title: 'Kódkiadás Előtti Minőség-Ellenőrzés',
      category: 'Fejlesztés',
      items: [
        { id: 'i1', label: 'npm run lint és npm run build zöld', checked: false },
        { id: 'i2', label: 'Teljes unit tesztcsomag futtatása (0 fail)', checked: false },
        { id: 'i3', label: 'Titkos kulcsok (.env / vault) gitignore ellenőrzése', checked: false },
        { id: 'i4', label: 'Changelog frissítése és rollback tag létrehozása', checked: false },
      ],
    },
    {
      id: 'chk-travel',
      title: 'Utazás Indulási Ellenőrzőlista',
      category: 'Élet-OS',
      items: [
        { id: 'i1', label: 'Személyi / Útlevél, bankkártya, biztosítás', checked: false },
        { id: 'i2', label: 'Töltők, powerbank, adapter, fülhallgató', checked: false },
        { id: 'i3', label: 'NovaSwarm "Utazás" üzemmód bekapcsolása', checked: false },
      ],
    },
    {
      id: 'chk-security-audit',
      title: 'Havi Otthoni Hálózat & Adatvédelem Audit',
      category: 'Biztonság',
      items: [
        { id: 'i1', label: 'LAN ismeretlen MAC-címek ellenőrzése', checked: false },
        { id: 'i2', label: 'Kiszivárgott jelszavak (HIBP) és API kulcs rotáció', checked: false },
        { id: 'i3', label: 'Offline biztonsági mentés visszaállítási próba', checked: false },
      ],
    },
    {
      id: 'chk-weekly-reset',
      title: 'Heti Vasárnapi Rendszerezés (GTD)',
      category: 'Produktivitás',
      items: [
        { id: 'i1', label: 'Kanban kártyák és lejárt határidők átnézése', checked: false },
        { id: 'i2', label: 'Havi fix kiadások és előfizetések ellenőrzése', checked: false },
        { id: 'i3', label: 'Következő hét Top 3 céljának rögzítése', checked: false },
      ],
    },
  ];
}

export function createDefaultCodeSnippets(): CodeSnippetVaultItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'snip-systemd-tail',
      title: 'Systemd élő hibakereső napló',
      language: 'bash',
      code: 'journalctl -u {{service}} -n {{lines}} -f --no-pager',
      tags: ['linux', 'systemd', 'debug'],
      useCount: 0,
      createdAt: now,
    },
    {
      id: 'snip-docker-cleanup',
      title: 'Biztonságos Docker lemezfelszabadítás',
      language: 'bash',
      code: 'docker image prune -af --filter "until={{hours}}h" && docker builder prune -f',
      tags: ['docker', 'cleanup'],
      useCount: 0,
      createdAt: now,
    },
    {
      id: 'snip-sqlite-backup',
      title: 'Online SQLite konzisztens mentés',
      language: 'bash',
      code: 'sqlite3 {{db_path}} ".backup \'{{out_path}}\'"',
      tags: ['sqlite', 'backup'],
      useCount: 0,
      createdAt: now,
    },
  ];
}

export function createDefaultGlossaryTerms(): GlossaryTermItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'gl-rrf',
      term: 'RRF (Reciprocal Rank Fusion)',
      domain: 'AI Memória',
      definition:
        'Több keresőalgoritmus (pl. vektoros + BM25 kulcsszavas) rangsorát egyesítő robusztus pontozási eljárás: sum(1 / (k + rank)).',
      example: 'A NovaSwarm hibrid memóriakeresője RRF-fel rangsorolja a találatokat.',
      createdAt: now,
    },
    {
      id: 'gl-mmr',
      term: 'MMR (Maximal Marginal Relevance)',
      domain: 'Információ-visszakeresés',
      definition:
        'Olyan szűrési stratégia, amely a relevancia mellett bünteti a túl hasonló (redundáns) találatokat a változatos kontextus érdekében.',
      createdAt: now,
    },
  ];
}

/* ============================================================================
 * 2. Persona, Context, Style Fingerprint, Fact Vault & Tone Tools (Ú361–Ú385)
 * ============================================================================ */

export function setActivePersona(personaIdOrName: string): AgentPersonaProfile {
  const s = getState();
  const personas =
    s.agentPersonas && s.agentPersonas.length > 0 ? s.agentPersonas : createDefaultAgentPersonas();
  const q = personaIdOrName.trim().toLowerCase();
  const found =
    personas.find((p) => p.id.toLowerCase() === q) ||
    personas.find((p) => p.name.toLowerCase().includes(q)) ||
    personas.find((p) => p.roleTitle.toLowerCase().includes(q));
  if (!found) throw new Error(`Nem található ilyen persona: ${personaIdOrName}`);

  updateState((draft) => {
    if (!draft.agentPersonas || draft.agentPersonas.length === 0) {
      draft.agentPersonas = personas;
    }
    draft.settings.activePersonaId = found.id;
  });
  return found;
}

export function createAgentPersona(input: {
  name: string;
  roleTitle: string;
  tone: string;
  systemGuidance: string;
  strengths?: string[];
}): AgentPersonaProfile {
  const name = input.name.trim();
  if (!name) throw new Error('A persona neve kötelező.');
  const item: AgentPersonaProfile = {
    id: `persona-${crypto.randomUUID().slice(0, 8)}`,
    name,
    roleTitle: input.roleTitle.trim() || 'Egyedi Asszisztens Szakértő',
    tone: input.tone.trim() || 'tárgyilagos, segítőkész',
    systemGuidance: input.systemGuidance.trim() || `Viselkedj úgy, mint ${name}.`,
    strengths: (input.strengths || []).filter(Boolean).slice(0, 6),
    builtIn: false,
  };
  updateState((s) => {
    const base =
      s.agentPersonas && s.agentPersonas.length > 0
        ? s.agentPersonas
        : createDefaultAgentPersonas();
    s.agentPersonas = [item, ...base].slice(0, 40);
    s.settings.activePersonaId = item.id;
  });
  return item;
}

export function setActiveUserContext(contextIdOrName: string): UserContextProfile {
  const s = getState();
  const contexts =
    s.userContextProfiles && s.userContextProfiles.length > 0
      ? s.userContextProfiles
      : createDefaultUserContexts();
  const q = contextIdOrName.trim().toLowerCase();
  const found =
    contexts.find((c) => c.id.toLowerCase() === q) ||
    contexts.find((c) => c.name.toLowerCase().includes(q));
  if (!found) throw new Error(`Ismeretlen kontextus profil: ${contextIdOrName}`);
  updateState((draft) => {
    if (!draft.userContextProfiles || draft.userContextProfiles.length === 0) {
      draft.userContextProfiles = contexts;
    }
    draft.settings.activeUserContextId = found.id;
    draft.settings.adaptiveVerbosity = found.preferredVerbosity;
  });
  return found;
}

export function analyzeWritingStyle(label: string, sampleText: string): WritingStyleSample {
  const clean = sampleText.trim();
  if (clean.length < 20)
    throw new Error('Adj meg legalább 20 karakteres szövegmintát az elemzéshez.');
  const sentences = clean
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const words = clean.toLowerCase().match(/[\p{L}\p{N}-]+/gu) || [];
  const uniqueWords = new Set(words);
  const avgSentenceWords = Number((words.length / Math.max(1, sentences.length)).toFixed(1));
  const lexicalDiversity = Number((uniqueWords.size / Math.max(1, words.length)).toFixed(2));

  const formalMarkers = [
    'tisztelt',
    'kérem',
    'tájékoztatom',
    'amennyiben',
    'szíveskedjen',
    'üdvözlettel',
    'hivatkozással',
  ];
  const informalMarkers = ['szia', 'köszi', 'helló', 'oké', 'szuper', 'üdv', 'haha', 'amúgy'];
  const lower = clean.toLowerCase();
  let formalityScore = 50;
  for (const m of formalMarkers) if (lower.includes(m)) formalityScore += 10;
  for (const m of informalMarkers) if (lower.includes(m)) formalityScore -= 10;
  if (avgSentenceWords > 16) formalityScore += 8;
  formalityScore = Math.max(0, Math.min(100, formalityScore));

  // Extract 2-word frequent bigrams as signature phrases
  const bigramCounts = new Map<string, number>();
  for (let i = 0; i < words.length - 1; i++) {
    if (words[i].length < 3 || words[i + 1].length < 3) continue;
    const bg = `${words[i]} ${words[i + 1]}`;
    bigramCounts.set(bg, (bigramCounts.get(bg) || 0) + 1);
  }
  const signaturePhrases = Array.from(bigramCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([p]) => p);

  const sample: WritingStyleSample = {
    id: `style-${crypto.randomUUID().slice(0, 8)}`,
    label: label.trim() || 'Saját Stílusminta',
    avgSentenceWords,
    lexicalDiversity,
    formalityScore,
    signaturePhrases,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.writingStyleSamples = [sample, ...(s.writingStyleSamples || [])].slice(0, 20);
  });
  return sample;
}

export function upsertFactVault(input: {
  category?: string;
  factKey: string;
  factValue: string;
  confidence?: number;
}): VerifiedFactItem {
  const factKey = input.factKey.trim();
  const factValue = input.factValue.trim();
  if (!factKey || !factValue) throw new Error('A tény kulcsa és értéke is kötelező.');
  const now = new Date().toISOString();
  let saved!: VerifiedFactItem;
  updateState((s) => {
    const list = [...(s.factVault || [])];
    const existingIdx = list.findIndex((f) => f.factKey.toLowerCase() === factKey.toLowerCase());
    if (existingIdx >= 0) {
      saved = {
        ...list[existingIdx],
        category: input.category?.trim() || list[existingIdx].category,
        factValue,
        confidence: input.confidence ?? 1.0,
        updatedAt: now,
      };
      list[existingIdx] = saved;
    } else {
      saved = {
        id: `fact-${crypto.randomUUID().slice(0, 8)}`,
        category: input.category?.trim() || 'Általános',
        factKey,
        factValue,
        confidence: input.confidence ?? 1.0,
        updatedAt: now,
      };
      list.unshift(saved);
    }
    s.factVault = list.slice(0, 200);
  });
  return saved;
}

export function queryFactVault(query = ''): VerifiedFactItem[] {
  const q = query.trim().toLowerCase();
  const list = getState().factVault || [];
  if (!q) return list;
  return list.filter(
    (f) =>
      f.factKey.toLowerCase().includes(q) ||
      f.factValue.toLowerCase().includes(q) ||
      f.category.toLowerCase().includes(q)
  );
}

export function transformTextTone(
  text: string,
  targetTone: 'formal' | 'casual' | 'assertive' | 'empathetic' | 'bullet_executive'
): { transformed: string; changesApplied: string[] } {
  const raw = text.trim();
  if (!raw) throw new Error('Üres szöveg nem alakítható át.');
  const changesApplied: string[] = [];

  if (targetTone === 'bullet_executive') {
    const sentences = raw
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const tldr = sentences[0] || raw.slice(0, 140);
    const points = sentences.slice(0, 5).map((s) => `- ${s}`);
    changesApplied.push('BLUF összefoglaló + max. 5 végrehajtási pont');
    return {
      transformed: `Lényeg (BLUF): ${tldr}\n\nFő pontok:\n${points.join('\n')}`,
      changesApplied,
    };
  }

  let out = raw;
  if (targetTone === 'formal') {
    out = out
      .replace(/\b[Ss]zia\b[!,.]?\s*/g, 'Tisztelt Címzett!\n\n')
      .replace(/\b[Kk]öszi\b/g, 'Köszönöm szépen')
      .replace(/\b[Ll]égyszi\b/g, 'Kérem szíveskedjen');
    if (!/^(Tisztelt|Kedves)/i.test(out)) out = `Tisztelt Címzett!\n\n${out}`;
    if (!/(Üdvözlettel|Tisztelettel)/i.test(out)) out = `${out}\n\nTisztelettel,\n`;
    changesApplied.push('Hivatali megszólítás és zárás alkalmazva');
  } else if (targetTone === 'casual') {
    out = out
      .replace(/Tisztelt Címzett[,!]?\s*/gi, 'Szia! ')
      .replace(/Tisztelettel[,!]?/gi, 'Üdv,')
      .replace(/\bkérem szíveskedjen\b/gi, 'légyszi nézz rá');
    changesApplied.push('Közvetlen, barátságos megszólításra alakítva');
  } else if (targetTone === 'assertive') {
    out = out
      .replace(/\btalán\b|\besetleg\b|\bha nem gond\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (!out.toLowerCase().includes('határidő')) {
      out = `${out}\n\nKérem a visszajelzést és a következő lépés megerősítését a megbeszélt ütemezés tartása érdekében.`;
    }
    changesApplied.push('Bizonytalan töltelékszavak eltávolítva, határozott lezárás hozzáfűzve');
  } else if (targetTone === 'empathetic') {
    out = `Teljes mértékben megértem a helyzetet és köszönöm a türelmét.\n\n${out}\n\nMindenben segítünk, hogy a lehető leggyorsabban és megnyugtatóan megoldódjon.`;
    changesApplied.push('Empatikus nyitó- és megerősítő zárókeret hozzáadva');
  }
  return { transformed: out, changesApplied };
}

export function analyzeProseQuality(text: string): {
  wordCount: number;
  sentenceCount: number;
  avgWordsPerSentence: number;
  estimatedReadMinutes: number;
  estimatedSpeakSeconds: number;
  fillerHits: string[];
  passiveHits: number;
  readabilityScore: number;
  suggestions: string[];
} {
  const clean = text.trim();
  const words = clean.match(/[\p{L}\p{N}-]+/gu) || [];
  const sentences = clean
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const wordCount = words.length;
  const sentenceCount = Math.max(1, sentences.length);
  const avgWordsPerSentence = Number((wordCount / sentenceCount).toFixed(1));
  const estimatedReadMinutes = Number((wordCount / 210).toFixed(2));
  const estimatedSpeakSeconds = Math.round((wordCount / 135) * 60);

  const fillers = [
    'igazából',
    'gyakorlatilag',
    'valahogy',
    'tulajdonképpen',
    'amúgy',
    'bizonyos mértékig',
    'alapvetően',
  ];
  const lower = clean.toLowerCase();
  const fillerHits = fillers.filter((f) => new RegExp(`\\b${f}\\b`, 'i').test(lower));
  const passiveHits = (clean.match(/\b(került|lett|van|lesz)\s+\p{L}+(va|ve|tva|tve)\b/giu) || [])
    .length;

  const avgWordLen = words.reduce((a, w) => a + w.length, 0) / Math.max(1, wordCount);
  const readabilityScore = Math.max(
    5,
    Math.min(100, Math.round(115 - avgWordsPerSentence * 1.4 - avgWordLen * 4.5))
  );

  const suggestions: string[] = [];
  if (avgWordsPerSentence > 22)
    suggestions.push('Törd ketté a 22 szónál hosszabb mondatokat a gyorsabb áttekinthetőséghez.');
  if (fillerHits.length > 0)
    suggestions.push(`Töltelékszavak csökkentése ajánlott: ${fillerHits.join(', ')}.`);
  if (passiveHits > 1) suggestions.push('Cseréld a passzív szerkezeteket aktív igékre.');
  if (suggestions.length === 0)
    suggestions.push('Kiegyensúlyozott, tiszta és jól olvasható szövegszerkezet.');

  return {
    wordCount,
    sentenceCount,
    avgWordsPerSentence,
    estimatedReadMinutes,
    estimatedSpeakSeconds,
    fillerHits,
    passiveHits,
    readabilityScore,
    suggestions,
  };
}

export function generateStructuredFramework(
  kind: 'adr' | 'rfc' | 'swot' | '5whys' | 'star' | 'postmortem' | 'eisenhower' | 'bluf',
  topic: string
): { kind: string; markdown: string } {
  const t = topic.trim() || 'Kiválasztott Téma';
  const templates: Record<typeof kind, string> = {
    adr: `# ADR: ${t}\n- **Státusz**: Javasolt\n- **Kontextus**: Milyen technikai vagy üzleti kényszer indokolja a döntést?\n- **Döntés**: Mit választottunk és miért?\n- **Alternatívák**: Elvetett opciók és okaik\n- **Következmények**: Karbantartási, költség- és kockázati hatás`,
    rfc: `# RFC: ${t}\n## 1. Összefoglaló\nCélkitűzés és megoldandó probléma.\n## 2. Részletes Tervezés\nAPI szerződések, adatmodell, migráció.\n## 3. Biztonság & Skálázás\nKockázatok és teljesítmény-keret.\n## 4. Visszaállítási Terv (Rollback)\nMit teszünk hiba esetén?`,
    swot: `# SWOT Elemzés — ${t}\n- **Erősségek (S)**: Belső versenyelőny, meglévő tudás\n- **Gyengeségek (W)**: Erőforrás-korlát, hiányzó képesség\n- **Lehetőségek (O)**: Piaci/technológiai trendek\n- **Veszélyek (T)**: Külső kockázatok, költségnövekedés`,
    '5whys': `# 5 Miért (5 Whys) Gyökérok — ${t}\n1. Miért fordult elő? → \n2. Miért nem jelezte az ellenőrzés? → \n3. Miért hiányzott a védelem? → \n4. Miért nem volt automatikus teszt? → \n5. Rendszerszintű gyökérok & megelőző lépés → `,
    star: `# STAR Interjú / Esettanulmány — ${t}\n- **Situation (Helyzet)**: Kiindulási probléma és kontextus\n- **Task (Feladat)**: Saját felelősség és cél\n- **Action (Cselekvés)**: Konkrét technikai/vezetői lépések\n- **Result (Eredmény)**: Számszerűsített hatás és tanulság`,
    postmortem: `# Hibaelemzés (Post-Mortem) — ${t}\n- **Idővonal**: Észlelés → Vizsgálat → Helyreállítás\n- **Gyökérok**: Közvetlen kiváltó ok\n- **Hatás**: Érintett felhasználók / időtartam\n- **Akciópontok**: Megelőző automatizálás felelőssel és határidővel`,
    eisenhower: `# Eisenhower Prioritási Mátrix — ${t}\n1. **Sürgős + Fontos (Azonnal)**: Kritikus elhárítás\n2. **Nem sürgős + Fontos (Ütemezendő)**: Stratégiai építkezés\n3. **Sürgős + Nem fontos (Delegálandó)**: Admin/rutin\n4. **Egyik sem (Elhagyandó)**: Zaj kiszűrése`,
    bluf: `# BLUF Vezetői Összefoglaló — ${t}\n**Alapállítás (1. mondat)**: Fő döntési javaslat.\n**Háttér**: 3 tömör adatpont.\n**Kért jóváhagyás / Következő lépés**: Konkrét határidővel.`,
  };
  return { kind, markdown: templates[kind] };
}

/* ============================================================================
 * 3. Cognitive Planner: Goal Trees, Handoffs, Decision Matrix, Scenarios, Red Team & Estimations (Ú386–Ú415)
 * ============================================================================ */

export function createGoalTree(input: {
  title: string;
  horizon?: HierarchicalGoalNode['horizon'];
  milestones?: string[];
}): HierarchicalGoalNode {
  const title = input.title.trim();
  if (!title) throw new Error('A cél megnevezése kötelező.');
  const rawSteps =
    input.milestones && input.milestones.length > 0
      ? input.milestones.filter(Boolean)
      : [
          `Kutatás és peremfeltételek rögzítése: ${title}`,
          'MVP / első működő prototípus elkészítése',
          'Tesztelés, visszamérés és élesítés',
        ];
  const node: HierarchicalGoalNode = {
    id: `goal-${crypto.randomUUID().slice(0, 8)}`,
    title,
    horizon: input.horizon || 'monthly',
    milestones: rawSteps.map((s) => ({
      id: `ms-${crypto.randomUUID().slice(0, 6)}`,
      title: s.trim(),
      weight: 1,
      done: false,
    })),
    progressPercent: 0,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.goalTrees = [node, ...(s.goalTrees || [])].slice(0, 40);
  });
  return node;
}

export function toggleGoalMilestone(goalId: string, milestoneId: string): HierarchicalGoalNode {
  let updated!: HierarchicalGoalNode;
  updateState((s) => {
    const goal = (s.goalTrees || []).find((g) => g.id === goalId);
    if (!goal) throw new Error('Célfa nem található.');
    const ms = goal.milestones.find((m) => m.id === milestoneId);
    if (!ms) throw new Error('Mérföldkő nem található.');
    ms.done = !ms.done;
    const totalW = goal.milestones.reduce((a, m) => a + (m.weight || 1), 0);
    const doneW = goal.milestones.filter((m) => m.done).reduce((a, m) => a + (m.weight || 1), 0);
    goal.progressPercent = totalW > 0 ? Math.round((doneW / totalW) * 100) : 0;
    updated = { ...goal, milestones: [...goal.milestones] };
  });
  return updated;
}
