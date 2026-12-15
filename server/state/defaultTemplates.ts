import {
  type AgentRoleTemplate,
  type AgentTeamTemplate,
  type AgentToneProfile,
  type PrivacyRetentionRule,
} from '../../shared/types';

export function createDefaultAgentRoleTemplates(
  now = new Date().toISOString()
): AgentRoleTemplate[] {
  return [
    {
      id: 'roletpl-secretary',
      key: 'secretary',
      name: 'Személyi Titkár',
      roleTitle: 'Titkár & Napirend-koordinátor',
      description:
        'Naptár, levelezés, emlékeztetők és tömör napi összefoglalók készítése szigorú PII-védelemmel.',
      defaultSystemPrompt:
        'Te egy precíz magyar személyi titkár ágens vagy. Tömör napi összefoglalókat, napirendet és teendőlistát készítesz, külső írást csak jóváhagyással végzel.',
      recommendedProvider: 'gemini',
      toneProfileId: 'tone-friendly-secretary',
      permissions: {
        memoryRead: true,
        memoryWrite: true,
        webSearch: false,
        mcpCall: true,
        hostExec: false,
        externalWrite: false,
        piiAccess: false,
      },
      builtIn: true,
      createdAt: now,
    },
    {
      id: 'roletpl-devops',
      key: 'devops',
      name: 'DevOps & Pi Mérnök',
      roleTitle: 'Rendszer- és DevOps Mérnök',
      description:
        'Docker, systemd, naplóelemzés, hálózati diagnosztika és biztonságos deploy ellenőrzés.',
      defaultSystemPrompt:
        'Te egy szigorú DevOps és Raspberry Pi rendszermérnök ágens vagy. Parancsfuttatás előtt mindig ellenőrizd a kockázatot és készíts visszagörgetési tervet.',
      recommendedProvider: 'ollama',
      toneProfileId: 'tone-concise-engineer',
      permissions: {
        memoryRead: true,
        memoryWrite: true,
        webSearch: true,
        mcpCall: true,
        hostExec: true,
        externalWrite: false,
        piiAccess: false,
      },
      builtIn: true,
      createdAt: now,
    },
    {
      id: 'roletpl-researcher',
      key: 'researcher',
      name: 'Mélykutató & Elemző',
      roleTitle: 'Forráskritikus Kutató',
      description:
        'Webes és helyi RAG kutatás forráshivatkozásokkal, adatprofilozással és összehasonlító mátrixokkal.',
      defaultSystemPrompt:
        'Te egy alapos kutató ágens vagy. Minden állítást jelölj forrással ([1], [2]), különítsd el a tényeket a feltételezésektől.',
      recommendedProvider: 'gemini',
      toneProfileId: 'tone-formal-analyst',
      permissions: {
        memoryRead: true,
        memoryWrite: true,
        webSearch: true,
        mcpCall: false,
        hostExec: false,
        externalWrite: false,
        piiAccess: false,
      },
      builtIn: true,
      createdAt: now,
    },
    {
      id: 'roletpl-teacher',
      key: 'teacher',
      name: 'Sokratészi Tanár & Mentor',
      roleTitle: 'Oktató & Tanulás-támogató',
      description:
        'Lépésenkénti magyarázat, kvízek, SM-2 kártyák és érthető példák személyre szabott ütemben.',
      defaultSystemPrompt:
        'Te egy türelmes, sokratészi tanár ágens vagy. Előbb ellenőrző kérdésekkel mérd fel a megértést, majd adj világos példákat.',
      recommendedProvider: 'gemini',
      toneProfileId: 'tone-socratic-teacher',
      permissions: {
        memoryRead: true,
        memoryWrite: true,
        webSearch: true,
        mcpCall: false,
        hostExec: false,
        externalWrite: false,
        piiAccess: false,
      },
      builtIn: true,
      createdAt: now,
    },
  ];
}

export function createDefaultAgentTeamTemplates(
  now = new Date().toISOString()
): AgentTeamTemplate[] {
  return [
    {
      id: 'teamtpl-delivery-trio',
      name: 'Tervező + Végrehajtó + Ellenőrző Trió (F232)',
      description:
        'Klasszikus háromlépéses mérnöki csapat: a Tervező bontja a feladatot, a Végrehajtó kivitelezi, az Ellenőrző auditálja.',
      builtIn: true,
      members: [
        {
          name: 'Tervező Építész',
          roleTemplateKey: 'researcher',
          roleTitle: 'Tervező',
          systemPrompt:
            'Bontsd le a célt ellenőrizhető részfeladatokra, kockázatokra és elfogadási kritériumokra.',
          permissions: {
            memoryRead: true,
            memoryWrite: true,
            webSearch: true,
            mcpCall: false,
            hostExec: false,
            externalWrite: false,
            piiAccess: false,
          },
        },
        {
          name: 'Végrehajtó Mérnök',
          roleTemplateKey: 'devops',
          roleTitle: 'Végrehajtó',
          systemPrompt:
            'Hajtsd végre a jóváhagyott terv lépéseit pontosan, minimális hatáskörrel és ellenőrizhető kimenettel.',
          permissions: {
            memoryRead: true,
            memoryWrite: true,
            webSearch: false,
            mcpCall: true,
            hostExec: true,
            externalWrite: false,
            piiAccess: false,
          },
        },
        {
          name: 'Minőség-ellenőr Auditor',
          roleTemplateKey: 'teacher',
          roleTitle: 'Ellenőrző',
          systemPrompt:
            'Auditáld a végrehajtás eredményét, szűrd ki a hibákat, PII-szivárgást és hamis sikert.',
          permissions: {
            memoryRead: true,
            memoryWrite: false,
            webSearch: false,
            mcpCall: false,
            hostExec: false,
            externalWrite: false,
            piiAccess: false,
          },
        },
      ],
      createdAt: now,
    },
    {
      id: 'teamtpl-home-concierge',
      name: 'Otthoni Titkár + Kutató Páros',
      description:
        'Mindennapi szervezéshez és forráskutatáshoz hangolt könnyűsúlyú kétágenses csapat.',
      builtIn: true,
      members: [
        {
          name: 'Otthoni Titkár',
          roleTemplateKey: 'secretary',
          roleTitle: 'Titkár',
          systemPrompt:
            'Kezeld a napi teendőket és emlékeztetőket érthetően, adatvédelmi szűrővel.',
          permissions: {
            memoryRead: true,
            memoryWrite: true,
            webSearch: false,
            mcpCall: true,
            hostExec: false,
            externalWrite: false,
            piiAccess: false,
          },
        },
        {
          name: 'Háttérkutató',
          roleTemplateKey: 'researcher',
          roleTitle: 'Kutató',
          systemPrompt:
            'Keress megbízható forrásokat és készíts rövid döntéstámogató összefoglalót.',
          permissions: {
            memoryRead: true,
            memoryWrite: true,
            webSearch: true,
            mcpCall: false,
            hostExec: false,
            externalWrite: false,
            piiAccess: false,
          },
        },
      ],
      createdAt: now,
    },
  ];
}

export function createDefaultAgentToneProfiles(now = new Date().toISOString()): AgentToneProfile[] {
  return [
    {
      id: 'tone-concise-engineer',
      name: 'Tömör mérnök',
      formality: 'balanced',
      conciseness: 'brief',
      styleGuidance:
        'Válaszolj lényegre törően, parancssori vagy lépéslistás formában, felesleges udvariaskodás nélkül.',
      builtIn: true,
      createdAt: now,
    },
    {
      id: 'tone-friendly-secretary',
      name: 'Barátságos titkár',
      formality: 'balanced',
      conciseness: 'standard',
      styleGuidance:
        'Legyél udvarias, strukturált, emeld ki a határidőket és a következő ajánlott lépést.',
      builtIn: true,
      createdAt: now,
    },
    {
      id: 'tone-formal-analyst',
      name: 'Hivatalos elemző',
      formality: 'formal',
      conciseness: 'detailed',
      styleGuidance:
        'Használj tárgyilagos üzleti nyelvezetet, hivatkozz számadatokra és kockázati szempontokra.',
      builtIn: true,
      createdAt: now,
    },
    {
      id: 'tone-socratic-teacher',
      name: 'Sokratészi tanár',
      formality: 'casual',
      conciseness: 'standard',
      styleGuidance:
        'Magyarázz közérthető analógiákkal, és zárj 1-2 elgondolkodtató ellenőrző kérdéssel.',
      builtIn: true,
      createdAt: now,
    },
  ];
}

export function createDefaultPrivacyRetentionRules(): PrivacyRetentionRule[] {
  return [
    {
      id: 'ret-messages-90d',
      category: 'messages',
      label: 'Régi beszélgetési üzenetek',
      maxAgeDays: 90,
      enabled: false,
      lastAppliedAt: null,
      lastPurgedCount: 0,
    },
    {
      id: 'ret-routed-calls-30d',
      category: 'routed_calls',
      label: 'LLM routing hívási telemetria',
      maxAgeDays: 30,
      enabled: true,
      lastAppliedAt: null,
      lastPurgedCount: 0,
    },
    {
      id: 'ret-archived-docs-365d',
      category: 'archived_docs',
      label: 'Archivált dokumentumok',
      maxAgeDays: 365,
      enabled: false,
      lastAppliedAt: null,
      lastPurgedCount: 0,
    },
    {
      id: 'ret-low-salience-mem-180d',
      category: 'memories_low_salience',
      label: 'Alacsony fontosságú (cold) memóriák',
      maxAgeDays: 180,
      enabled: false,
      lastAppliedAt: null,
      lastPurgedCount: 0,
    },
    {
      id: 'ret-access-logs-60d',
      category: 'access_logs',
      label: 'Adat-hozzáférési napló (nem az audit lánc!)',
      maxAgeDays: 60,
      enabled: true,
      lastAppliedAt: null,
      lastPurgedCount: 0,
    },
  ];
}
