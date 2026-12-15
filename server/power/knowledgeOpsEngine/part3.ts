import { execFile, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import type {
  AutonomyRule,
  AutonomyRuleActionKind,
  AutonomyRuleTriggerKind,
  CountdownTimerItem,
  CurrencyRatesSnapshot,
  DailyTop3State,
  DecisionLogEntry,
  DropShareToken,
  FixedExpenseItem,
  FuelLogRecord,
  HostedMiniApp,
  LanPortScanResult,
  LentItemRecord,
  MediaBacklogItem,
  MedicationReminder,
  OperatingModeId,
  QuoteDeckItem,
  SavingsGoalItem,
  SmartReminder,
  TripPlanItem,
  WebhookReplayRecord,
} from '../../../shared/types';
import { appendAuditLog, getState, updateState } from '../../state/store';

export function addMediaBacklogItem(input: {
  title: string;
  kind?: MediaBacklogItem['kind'];
  note?: string;
}): MediaBacklogItem {
  if (!input.title?.trim()) throw new Error('Cím megadása kötelező.');
  const item: MediaBacklogItem = {
    id: `medb-${crypto.randomUUID().slice(0, 8)}`,
    title: input.title.trim(),
    kind: input.kind || 'book',
    status: 'queued',
    note: input.note?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.mediaBacklog = [item, ...(s.mediaBacklog || [])];
  });
  return item;
}

export function updateMediaBacklogStatus(
  id: string,
  status: MediaBacklogItem['status'],
  rating?: number
) {
  updateState((s) => {
    s.mediaBacklog = (s.mediaBacklog || []).map((m) =>
      m.id === id ? { ...m, status, ...(rating !== undefined ? { rating } : {}) } : m
    );
  });
}

export function addSavingsGoal(input: {
  title: string;
  targetAmount: number;
  currency?: string;
  deadline?: string;
}): SavingsGoalItem {
  if (
    !input.title?.trim() ||
    !Number.isFinite(Number(input.targetAmount)) ||
    Number(input.targetAmount) <= 0
  ) {
    throw new Error('Cél neve és pozitív célösszeg kötelező.');
  }
  const item: SavingsGoalItem = {
    id: `sav-${crypto.randomUUID().slice(0, 8)}`,
    title: input.title.trim(),
    targetAmount: Number(input.targetAmount),
    currentAmount: 0,
    currency: input.currency || getState().settings.defaultCurrency || 'HUF',
    deadline: input.deadline?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.savingsGoals = [item, ...(s.savingsGoals || [])];
  });
  return item;
}

export function contributeSavingsGoal(id: string, deltaAmount: number) {
  updateState((s) => {
    s.savingsGoals = (s.savingsGoals || []).map((g) =>
      g.id === id
        ? { ...g, currentAmount: Math.max(0, g.currentAmount + Number(deltaAmount || 0)) }
        : g
    );
  });
}

export function setDailyTop3(
  texts: string[],
  date = new Date().toISOString().slice(0, 10)
): DailyTop3State {
  const clean = texts
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 3);
  const top3: DailyTop3State = {
    date,
    items: clean.map((t) => ({ id: crypto.randomUUID().slice(0, 6), text: t, done: false })),
  };
  updateState((s) => {
    s.dailyTop3 = top3;
  });
  return top3;
}

export function toggleDailyTop3Item(itemId: string): DailyTop3State | null {
  let out: DailyTop3State | null = null;
  updateState((s) => {
    if (!s.dailyTop3) return;
    s.dailyTop3 = {
      ...s.dailyTop3,
      items: s.dailyTop3.items.map((it) => (it.id === itemId ? { ...it, done: !it.done } : it)),
    };
    out = s.dailyTop3;
  });
  return out;
}

export function generateHungarianOfficialLetter(input: {
  kind: 'felmondas' | 'reklamacio' | 'kerelem' | 'meghatalmazas';
  senderName: string;
  recipientName: string;
  subject: string;
  keyPoints: string;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const sender = input.senderName.trim() || '[Feladó Neve]';
  const recipient = input.recipientName.trim() || '[Címzett / Szolgáltató Neve]';
  const subject = input.subject.trim() || 'Hivatalos beadvány';
  const points =
    input.keyPoints.trim() || 'Kérem az ügy kivizsgálását és írásbeli visszajelzésüket.';

  const introByKind: Record<typeof input.kind, string> = {
    felmondas: `Ezúton értesítem Önöket, hogy az alábbi szerződést/szolgáltatást rendes felmondással, a jogszabályi és szerződéses határidők betartásával megszüntetem.`,
    reklamacio: `Ezúton hivatalos panaszt és minőségi kifogást nyújtok be az alábbi ügyben, kérve a hiba haladéktalan orvoslását vagy a megfelelő jóváírást.`,
    kerelem: `Tisztelettel fordulok Önökhöz az alábbi kérelem elbírálása és az ügyintézés megindítása érdekében.`,
    meghatalmazas: `Alulírott ${sender} ezúton meghatalmazom a megnevezett képviselőt, hogy nevemben és helyettem az alábbi ügyben teljes jogkörrel eljárjon.`,
  };

  return [
    `Címzett: ${recipient}`,
    `Tárgy: ${subject}`,
    `Kelt: ${today}`,
    '',
    'Tisztelt Hölgyem / Uram!',
    '',
    introByKind[input.kind] || introByKind.kerelem,
    '',
    'Részletek és indoklás:',
    points,
    '',
    'Kérem szíves írásbeli visszajelzésüket a jogszabályi határidőn belül.',
    '',
    'Tisztelettel,',
    sender,
  ].join('\n');
}

export function buildYearInReviewSummary() {
  const s = getState();
  const doneCards = s.kanban.filter((c) => c.status === 'done').length;
  const avgConsumption =
    (s.fuelLogs || []).length > 0
      ? Number(
          (
            (s.fuelLogs || []).reduce((acc, f) => acc + f.consumptionPer100Km, 0) /
            (s.fuelLogs || []).length
          ).toFixed(2)
        )
      : null;

  return {
    generatedAt: new Date().toISOString(),
    metrics: {
      xpLevel: s.userXp.level,
      totalXp: s.userXp.xp,
      streakDays: s.userXp.streakDays,
      memoriesCount: s.memories.length,
      completedKanban: doneCards,
      missionsCount: s.missions.length,
      auditEntries: s.auditLogs.length,
      fuelLogsCount: (s.fuelLogs || []).length,
      avgFuelConsumptionL100km: avgConsumption,
    },
    highlightsMarkdown: [
      `# Éves Összefoglaló — ${s.settings.instanceName}`,
      `- Szint: **${s.userXp.level}** (${s.userXp.xp} XP · ${s.userXp.streakDays} napos széria)`,
      `- Elvégzett Kanban feladatok: **${doneCards}** db · Küldetések: **${s.missions.length}** db`,
      `- Rögzített tartós memóriák: **${s.memories.length}** db`,
      avgConsumption !== null ? `- Átlagos autó fogyasztás: **${avgConsumption} l/100km**` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

/* ============================================================================
 * 8. Shadow Pattern Miner (Ú357), Retro (Ú358), Scaffold (Ú359) & Git Changelog (Ú360)
 * ============================================================================ */

export function analyzeShadowPatterns(): {
  suggestions: Array<{
    pattern: string;
    count: number;
    recommendedAction: string;
    suggestedMacroSlug: string;
  }>;
  scannedEvents: number;
} {
  const s = getState();
  const counts = new Map<string, number>();

  for (const log of s.auditLogs.slice(-250)) {
    const key = log.message.trim().slice(0, 48).toLowerCase();
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  for (const msg of s.messages.filter((m) => m.senderType === 'user').slice(-100)) {
    const firstWords = msg.content.trim().split(/\s+/).slice(0, 4).join(' ').toLowerCase();
    if (firstWords.length >= 5) {
      counts.set(firstWords, (counts.get(firstWords) || 0) + 1);
    }
  }

  const repeated = Array.from(counts.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([pattern, count]) => ({
      pattern,
      count,
      recommendedAction:
        pattern.includes('ram') || pattern.includes('doctor') || pattern.includes('kórkép')
          ? 'Automatikus "takaritas" makró időzítése'
          : '1-kattintásos Gyors Makró létrehozása',
      suggestedMacroSlug: `auto-${pattern.replace(/[^a-z0-9]+/g, '-').slice(0, 14)}`,
    }));

  return {
    suggestions: repeated,
    scannedEvents: s.auditLogs.length + s.messages.length,
  };
}

export function generateWeeklyRetrospective() {
  const s = getState();
  const weekAgo = Date.now() - 7 * 86_400_000;
  const recentAudit = s.auditLogs.filter((a) => Date.parse(a.timestamp) >= weekAgo);
  const errors = recentAudit.filter(
    (a) => a.verifiedExecution === false || a.message.toLowerCase().includes('hiba')
  );
  const doneKanban = s.kanban.filter(
    (c) => c.status === 'done' && Date.parse(c.updatedAt) >= weekAgo
  );
  const recentMissions = s.missions.filter((m) => Date.parse(m.createdAt) >= weekAgo);

  const summaryMarkdown = [
    `## Heti Raj Retrospektív (${new Date().toISOString().slice(0, 10)})`,
    `- Befejezett Kanban kártyák (7 nap): **${doneKanban.length}** db`,
    `- Autonóm küldetések: **${recentMissions.length}** db`,
    `- Audit események: **${recentAudit.length}** (ebből hiba/figyelmeztetés: **${errors.length}**)`,
    `- Aktív tanulási / döntési naplók: **${(s.decisionLogs || []).length}** db`,
    errors.length > 0
      ? `### Javasolt következő lépés\n- Vizsgáld felül a legutóbbi hibát: "${errors[errors.length - 1].message.slice(0, 100)}"`
      : '### Következő lépés\n- A rendszer az elmúlt 7 napban hibamentesen futott; fókuszálhatsz új funkciókra.',
  ].join('\n');

  return {
    doneKanbanCount: doneKanban.length,
    missionsCount: recentMissions.length,
    errorsCount: errors.length,
    summaryMarkdown,
  };
}

export function buildProjectScaffold(
  kind: 'node-ts' | 'react-vite' | 'python-fastapi' | 'esp32',
  projectName: string
): { kind: string; projectName: string; files: Array<{ path: string; content: string }> } {
  const slug =
    projectName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-') || 'nova-project';
  if (kind === 'python-fastapi') {
    return {
      kind,
      projectName: slug,
      files: [
        { path: 'requirements.txt', content: 'fastapi>=0.115.0\nuvicorn>=0.30.0\n' },
        {
          path: 'main.py',
          content: `from fastapi import FastAPI\n\napp = FastAPI(title="${slug}")\n\n@app.get("/health")\ndef health():\n    return {"ok": True, "service": "${slug}"}\n`,
        },
      ],
    };
  }
  if (kind === 'esp32') {
    return {
      kind,
      projectName: slug,
      files: [
        {
          path: 'src/main.cpp',
          content: `#include <Arduino.h>\nvoid setup() { Serial.begin(115200); pinMode(2, OUTPUT); }\nvoid loop() { digitalWrite(2, HIGH); delay(500); digitalWrite(2, LOW); delay(500); }\n`,
        },
        {
          path: 'platformio.ini',
          content: `[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\nframework = arduino\n`,
        },
      ],
    };
  }
  if (kind === 'react-vite') {
    return {
      kind,
      projectName: slug,
      files: [
        {
          path: 'package.json',
          content: JSON.stringify(
            { name: slug, private: true, scripts: { dev: 'vite', build: 'vite build' } },
            null,
            2
          ),
        },
        {
          path: 'src/App.tsx',
          content: `export default function App() {\n  return <main style={{ padding: 24 }}><h1>${slug}</h1></main>;\n}\n`,
        },
      ],
    };
  }
  return {
    kind: 'node-ts',
    projectName: slug,
    files: [
      {
        path: 'package.json',
        content: JSON.stringify(
          { name: slug, type: 'module', scripts: { dev: 'tsx src/index.ts' } },
          null,
          2
        ),
      },
      {
        path: 'src/index.ts',
        content: `console.log('${slug} running on Node.js + TypeScript');\n`,
      },
    ],
  };
}

export function generateGitChangelog(limit = 25): {
  commits: Array<{ hash: string; date: string; message: string; category: string }>;
  markdown: string;
} {
  let raw = '';
  try {
    raw = execFileSync(
      'git',
      [
        'log',
        `-n`,
        String(Math.min(100, Math.max(1, limit))),
        '--pretty=format:%h|%ad|%s',
        '--date=short',
      ],
      { encoding: 'utf8', timeout: 3000 }
    );
  } catch {
    raw = '';
  }

  const commits = raw
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [hash, date, ...rest] = line.split('|');
      const message = rest.join('|');
      const low = message.toLowerCase();
      const category =
        low.startsWith('feat') || low.includes('új')
          ? 'Újdonságok'
          : low.startsWith('fix') || low.includes('javít')
            ? 'Hibajavítások'
            : 'Egyéb módosítások';
      return { hash, date, message, category };
    });

  const mdLines = [`# Változásnapló (${new Date().toISOString().slice(0, 10)})`];
  for (const cat of ['Újdonságok', 'Hibajavítások', 'Egyéb módosítások']) {
    const items = commits.filter((c) => c.category === cat);
    if (items.length === 0) continue;
    mdLines.push(`\n## ${cat}`);
    for (const it of items) {
      mdLines.push(`- \`${it.hash}\` (${it.date}) ${it.message}`);
    }
  }
  if (commits.length === 0) {
    mdLines.push('\n- Nincs elérhető git commit előzmény ebben a környezetben.');
  }
  return { commits, markdown: mdLines.join('\n') };
}
