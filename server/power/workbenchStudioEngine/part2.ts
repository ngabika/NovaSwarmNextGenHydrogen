import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ApiMockEndpoint,
  DocumentSafeItem,
  EphemeralNote,
  HostedMiniApp,
  KanbanCard,
  LifeGoalOkr,
  MissionCheckpoint,
  PriceWatchItem,
  SwarmDebateRun,
  UserXpProfile,
} from '../../../shared/types';
import { constantTimeEqual, validateSafeOutboundUrl } from '../../security/egressAndCrypto';
import { searchWalFullText } from '../../state/sqliteWal';
import { appendAuditLog, getState, updateState } from '../../state/store';
import { checkExpiringDocuments } from './part1';

// ============================================================================
// M219 & Ú227: LoRA / ShareGPT JSONL Exporter
// ============================================================================

export function exportChatAsJsonl(): string {
  const msgs = getState().messages;
  const pairs: string[] = [];
  for (let i = 0; i < msgs.length - 1; i++) {
    if (msgs[i].senderType === 'user' && msgs[i + 1].senderType === 'agent') {
      pairs.push(
        JSON.stringify({
          conversations: [
            { from: 'human', value: msgs[i].content },
            { from: 'gpt', value: msgs[i + 1].content },
          ],
          model: msgs[i + 1].modelUsed || 'novaswarm',
        })
      );
    }
  }
  return pairs.join('\n');
}

// ============================================================================
// Ú232: Vector SVG Logo & Banner Generator
// ============================================================================

export function generateVectorLogoSvg(input: {
  title: string;
  subtitle?: string;
  primaryColor?: string;
  accentColor?: string;
  shape?: 'shield' | 'hexagon' | 'circle';
}): string {
  const esc = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const title = esc(input.title.trim() || 'NovaSwarm');
  const sub = esc(input.subtitle?.trim() || 'Autonóm AI Rendszer');
  const p = /^#[0-9a-f]{3,8}$/i.test(input.primaryColor || '') ? input.primaryColor! : '#0f172a';
  const a = /^#[0-9a-f]{3,8}$/i.test(input.accentColor || '') ? input.accentColor! : '#10b981';

  const emblem =
    input.shape === 'circle'
      ? `<circle cx="70" cy="70" r="36" fill="${a}" opacity="0.9"/><circle cx="70" cy="70" r="18" fill="#ffffff"/>`
      : input.shape === 'shield'
        ? `<path d="M70 30 L104 45 V72 C104 94 70 112 70 112 C70 112 36 94 36 72 V45 Z" fill="${a}"/><path d="M58 70 L67 79 L84 60" stroke="#ffffff" stroke-width="5" fill="none" stroke-linecap="round"/>`
        : `<polygon points="70,32 103,51 103,89 70,108 37,89 37,51" fill="${a}"/><circle cx="70" cy="70" r="12" fill="#ffffff"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="140" viewBox="0 0 520 140">
  <rect width="520" height="140" rx="18" fill="${p}" />
  ${emblem}
  <text x="132" y="68" fill="#ffffff" font-family="system-ui,sans-serif" font-size="28" font-weight="700">${title}</text>
  <text x="132" y="96" fill="#94a3b8" font-family="system-ui,sans-serif" font-size="14">${sub}</text>
</svg>`;
}

// ============================================================================
// Ú234: Safe Mathematical Function Evaluator & SVG Coordinate Plotter
// ============================================================================

type MathToken =
  | { kind: 'num'; val: number }
  | { kind: 'id'; val: string }
  | { kind: 'op'; val: string }
  | { kind: 'paren'; val: '(' | ')' }
  | { kind: 'comma' };

function tokenizeMath(expr: string): MathToken[] {
  const tokens: MathToken[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let end = i;
      while (end < expr.length && /[0-9.]/.test(expr[end])) end++;
      const numStr = expr.slice(i, end);
      const parsed = Number(numStr);
      if (!Number.isFinite(parsed)) throw new Error(`Érvénytelen szám: ${numStr}`);
      tokens.push({ kind: 'num', val: parsed });
      i = end;
      continue;
    }
    if (/[a-z_]/i.test(ch)) {
      let end = i;
      while (end < expr.length && /[a-z0-9_]/i.test(expr[end])) end++;
      tokens.push({ kind: 'id', val: expr.slice(i, end).toLowerCase() });
      i = end;
      continue;
    }
    if (ch === '*' && expr[i + 1] === '*') {
      tokens.push({ kind: 'op', val: '**' });
      i += 2;
      continue;
    }
    if ('+-*/^%'.includes(ch)) {
      tokens.push({ kind: 'op', val: ch === '^' ? '**' : ch });
      i++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ kind: 'paren', val: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ kind: 'comma' });
      i++;
      continue;
    }
    throw new Error(`Nem megengedett karakter a kifejezésben: ${ch}`);
  }
  return tokens;
}

const SAFE_MATH_FUNCS: Record<string, (...args: number[]) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  log: Math.log,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  pow: Math.pow,
  min: Math.min,
  max: Math.max,
};

export function evaluateMathExpression(expr: string, xValue: number): number {
  const tokens = tokenizeMath(expr);
  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseAddSub(): number {
    let left = parseMulDiv();
    while (true) {
      const t = peek();
      if (!t || t.kind !== 'op' || (t.val !== '+' && t.val !== '-')) break;
      consume();
      const right = parseMulDiv();
      left = t.val === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseMulDiv(): number {
    let left = parsePower();
    while (true) {
      const t = peek();
      if (!t || t.kind !== 'op' || (t.val !== '*' && t.val !== '/' && t.val !== '%')) break;
      consume();
      const right = parsePower();
      left = t.val === '*' ? left * right : t.val === '/' ? left / right : left % right;
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    const t = peek();
    if (t && t.kind === 'op' && t.val === '**') {
      consume();
      return Math.pow(base, parsePower());
    }
    return base;
  }

  function parseUnary(): number {
    const t = peek();
    if (t && t.kind === 'op' && (t.val === '+' || t.val === '-')) {
      consume();
      const val = parseUnary();
      return t.val === '-' ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error('Váratlan kifejezés-vége.');
    if (tok.kind === 'num') {
      consume();
      return tok.val;
    }
    if (tok.kind === 'paren' && tok.val === '(') {
      consume();
      const inner = parseAddSub();
      const close = consume();
      if (!close || close.kind !== 'paren' || close.val !== ')') {
        throw new Error('Hiányzó záró zárójel.');
      }
      return inner;
    }
    if (tok.kind === 'id') {
      consume();
      if (tok.val === 'x') return xValue;
      if (tok.val === 'pi') return Math.PI;
      if (tok.val === 'e') return Math.E;
      const fn = SAFE_MATH_FUNCS[tok.val];
      if (!fn) throw new Error(`Ismeretlen függvény vagy azonosító: ${tok.val}`);
      const open = consume();
      if (!open || open.kind !== 'paren' || open.val !== '(') {
        throw new Error(`Zárójel szükséges a(z) ${tok.val}() függvényhez.`);
      }
      const args: number[] = [];
      const afterOpen = peek();
      if (!(afterOpen && afterOpen.kind === 'paren' && afterOpen.val === ')')) {
        args.push(parseAddSub());
        while (peek()?.kind === 'comma') {
          consume();
          args.push(parseAddSub());
        }
      }
      const close = consume();
      if (!close || close.kind !== 'paren' || close.val !== ')') {
        throw new Error(`Hiányzó záró zárójel a(z) ${tok.val}() hívásnál.`);
      }
      return fn(...args);
    }
    throw new Error('Nem megengedett matematikai kifejezés.');
  }

  const out = parseAddSub();
  if (pos < tokens.length) {
    throw new Error('Váratlan extra token a matematikai kifejezés végén.');
  }
  return out;
}

export function plotMathFunctionSvg(
  expr: string,
  xMin = -10,
  xMax = 10
): {
  svg: string;
  samples: Array<{ x: number; y: number }>;
} {
  const steps = 80;
  const samples: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const x = xMin + ((xMax - xMin) * i) / steps;
    const y = evaluateMathExpression(expr, x);
    if (Number.isFinite(y) && Math.abs(y) < 1e6) {
      samples.push({ x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) });
    }
  }
  if (samples.length === 0) throw new Error('A függvény ebben a tartományban nem értelmezhető.');

  const yVals = samples.map((s) => s.y);
  const yMin = Math.min(...yVals);
  const yMax = Math.max(...yVals) === yMin ? yMin + 1 : Math.max(...yVals);
  const W = 480;
  const H = 220;
  const pad = 24;

  const pts = samples
    .map((s) => {
      const px = pad + ((s.x - xMin) / (xMax - xMin || 1)) * (W - pad * 2);
      const py = H - pad - ((s.y - yMin) / (yMax - yMin || 1)) * (H - pad * 2);
      return `${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(' ');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" rx="10" fill="#ffffff" stroke="#cbd5e1"/>
  <line x1="${pad}" y1="${H / 2}" x2="${W - pad}" y2="${H / 2}" stroke="#e2e8f0" stroke-dasharray="4 3"/>
  <line x1="${W / 2}" y1="${pad}" x2="${W / 2}" y2="${H - pad}" stroke="#e2e8f0" stroke-dasharray="4 3"/>
  <polyline fill="none" stroke="#2563eb" stroke-width="2.5" points="${pts}"/>
  <text x="12" y="18" font-family="monospace" font-size="11" fill="#0f172a">f(x) = ${expr.replace(/[<>&]/g, '')} [${xMin}..${xMax}]</text>
</svg>`;

  return { svg, samples };
}

// ============================================================================
// Ú237: Gamified Productivity XP & Streak Engine
// ============================================================================

export function awardUserXp(reason: string, points = 10): UserXpProfile {
  const today = new Date().toISOString().slice(0, 10);
  let updated!: UserXpProfile;

  updateState((s) => {
    const profile = s.userXp;
    if (profile.lastAwardDate !== today) {
      if (profile.lastAwardDate) {
        const diffDays = Math.round(
          (Date.parse(today) - Date.parse(profile.lastAwardDate)) / 86_400_000
        );
        profile.streakDays = diffDays === 1 ? profile.streakDays + 1 : 1;
      } else {
        profile.streakDays = 1;
      }
      profile.lastAwardDate = today;
    }

    profile.xp += Math.max(1, points);
    profile.level = Math.max(1, Math.floor(profile.xp / 100) + 1);
    if (profile.level >= 3 && !profile.badges.includes('Haladó Parancsnok')) {
      profile.badges.push('Haladó Parancsnok');
    }
    if (profile.streakDays >= 7 && !profile.badges.includes('7 Napos Széria')) {
      profile.badges.push('7 Napos Széria');
    }
    profile.recentEvents = [
      { reason, points, at: new Date().toISOString() },
      ...profile.recentEvents,
    ].slice(0, 20);
    updated = { ...profile };
  });

  return updated;
}

// ============================================================================
// Ú238 & Ú239: Interactive HTML Slide Deck & Quiz Generator
// ============================================================================

export function generateInteractiveSlideDeck(title: string, rawBullets: string): string {
  const slides = rawBullets
    .split(/\n---\n|\n\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const slideBlocks = (slides.length > 0 ? slides : [rawBullets || 'Első dia']).map(
    (block, idx) => {
      const lines = block.split('\n').filter(Boolean);
      const heading = (lines[0] || `Dia ${idx + 1}`).replace(/^#+\s*/, '');
      const items = lines
        .slice(1)
        .map((l) => `<li>${l.replace(/^[-*]\s*/, '').replace(/[<>&]/g, '')}</li>`)
        .join('');
      return `<section class="slide" style="display:${idx === 0 ? 'flex' : 'none'}"><h1>${heading.replace(/[<>&]/g, '')}</h1><ul>${items}</ul><div class="num">${idx + 1} / ${Math.max(1, slides.length)}</div></section>`;
    }
  );

  return `<!doctype html><html lang="hu"><head><meta charset="utf-8"><title>${title.replace(/[<>&]/g, '')}</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#0f172a;color:#f8fafc;height:100vh;display:flex;align-items:center;justify-content:center}.slide{max-width:780px;width:90%;padding:48px;background:#1e293b;border-radius:18px;flex-direction:column;gap:18px;box-shadow:0 20px 50px rgba(0,0,0,.4)}h1{margin:0;font-size:32px;color:#38bdf8}ul{font-size:20px;line-height:1.6}.num{font-size:13px;color:#94a3b8;text-align:right}.nav{position:fixed;bottom:24px;display:flex;gap:12px}button{padding:10px 18px;border:0;border-radius:8px;background:#38bdf8;color:#0f172a;font-weight:700;cursor:pointer}</style></head>
<body>${slideBlocks.join('')}<div class="nav"><button onclick="go(-1)">Előző</button><button onclick="go(1)">Következő</button></div>
<script>let i=0;const s=[...document.querySelectorAll('.slide')];function go(d){s[i].style.display='none';i=(i+d+s.length)%s.length;s[i].style.display='flex';}document.addEventListener('keydown',e=>{if(e.key==='ArrowRight')go(1);if(e.key==='ArrowLeft')go(-1);});</script></body></html>`;
}

export function generateInteractiveQuizHtml(
  topic: string,
  questions: Array<{ question: string; options: string[]; answerIndex: number }>
): string {
  const payload = JSON.stringify(questions)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  const safeTopic = topic.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!doctype html><html lang="hu"><head><meta charset="utf-8"><title>${safeTopic} — Kvíz</title>
<style>body{font-family:system-ui,sans-serif;max-width:680px;margin:32px auto;padding:16px;background:#f8fafc;color:#0f172a}.card{background:#fff;border:1px solid #cbd5e1;border-radius:12px;padding:18px;margin-bottom:14px}button.opt{display:block;width:100%;text-align:left;padding:10px;margin:6px 0;border:1px solid #cbd5e1;border-radius:8px;background:#fff;cursor:pointer}button.ok{background:#dcfce7;border-color:#16a34a}button.bad{background:#fee2e2;border-color:#dc2626}</style></head>
<body><h2>${safeTopic}</h2><div id="root"></div><h3 id="score"></h3>
<script>const qs=${payload};let score=0;const root=document.getElementById('root');qs.forEach((q,qi)=>{const c=document.createElement('div');c.className='card';const title=document.createElement('b');title.textContent=(qi+1)+'. '+String(q.question||'');c.appendChild(title);(q.options||[]).forEach((o,oi)=>{const b=document.createElement('button');b.className='opt';b.textContent=String(o);b.onclick=()=>{if(c.dataset.done)return;c.dataset.done='1';b.classList.add(oi===q.answerIndex?'ok':'bad');if(oi===q.answerIndex)score++;document.getElementById('score').textContent='Pontszám: '+score+' / '+qs.length;};c.appendChild(b);});root.appendChild(c);});</script></body></html>`;
}

// ============================================================================
// Ú244 & Ú257: Once-Time Secret ("Égő Cetli") & Expiring Temp Vault (/burn/:token)
// ============================================================================

export function createEphemeralNote(input: {
  title: string;
  content: string;
  oneTimeRead?: boolean;
  ttlMinutes?: number;
}): EphemeralNote {
  if (!input.content?.trim()) throw new Error('Titkos tartalom megadása kötelező.');
  const ttlMs = Math.max(1, Math.min(43200, Number(input.ttlMinutes || 60))) * 60_000;
  const note: EphemeralNote = {
    id: `eph-${crypto.randomUUID().slice(0, 8)}`,
    token: crypto.randomBytes(24).toString('base64url'),
    title: input.title?.trim() || 'Égő Cetli',
    content: input.content,
    oneTimeRead: input.oneTimeRead !== false,
    expiresAt: new Date(Date.now() + ttlMs).toISOString(),
    readCount: 0,
    burned: false,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.ephemeralNotes.unshift(note);
  });
  return note;
}

export function consumeEphemeralNote(token: string): {
  ok: boolean;
  title?: string;
  content?: string;
  burnedNow?: boolean;
  reason?: string;
} {
  let outcome: {
    ok: boolean;
    title?: string;
    content?: string;
    burnedNow?: boolean;
    reason?: string;
  } = { ok: false, reason: 'A cetli nem található vagy már törlődött.' };

  updateState((s) => {
    const ref = s.ephemeralNotes.find((n) => constantTimeEqual(n.token, token));
    if (!ref) {
      outcome = { ok: false, reason: 'A cetli nem található vagy már törlődött.' };
      return;
    }
    if (ref.burned) {
      outcome = { ok: false, reason: 'Ez a cetli egyszeri megnyitás után már megsemmisült.' };
      return;
    }
    if (Date.parse(ref.expiresAt) <= Date.now()) {
      ref.burned = true;
      ref.content = '';
      outcome = { ok: false, reason: 'A cetli élettartama lejárt.' };
      return;
    }
    const content = ref.content;
    const title = ref.title;
    const burnedNow = ref.oneTimeRead;
    ref.readCount += 1;
    if (ref.oneTimeRead) {
      ref.burned = true;
      ref.content = '';
    }
    outcome = { ok: true, title, content, burnedNow };
  });

  return outcome;
}

export function pruneExpiredEphemeralNotes(): number {
  const now = Date.now();
  const before = getState().ephemeralNotes.length;
  const active = getState().ephemeralNotes.filter(
    (n) => !n.burned && Date.parse(n.expiresAt) > now
  );
  const removed = before - active.length;
  if (removed > 0) {
    updateState((s) => {
      s.ephemeralNotes = active;
    });
  }
  return removed;
}

// ============================================================================
// Ú254: Life Compass OKR -> Weekly Kanban Breakdown
// ============================================================================

export function createLifeGoalOkrAndKanban(input: {
  title: string;
  quarter: string;
  milestones: string[];
}): LifeGoalOkr {
  if (!input.title?.trim()) throw new Error('Cél megnevezése kötelező.');
  const now = new Date().toISOString();
  const createdMilestones: LifeGoalOkr['milestones'] = [];

  updateState((s) => {
    for (const mTitle of input.milestones.map((x) => x.trim()).filter(Boolean)) {
      const cardId = `card-${crypto.randomUUID().slice(0, 8)}`;
      const card: KanbanCard = {
        id: cardId,
        title: `[${input.quarter || 'OKR'}] ${mTitle}`,
        description: `Élet-Iránytű célból generálva: ${input.title}`,
        status: 'todo',
        assignedAgentId: s.agents.find((a) => !a.isSupervisor && a.active)?.id || null,
        priority: 'medium',
        project: input.title,
        createdAt: now,
        updatedAt: now,
      };
      s.kanban.unshift(card);
      createdMilestones.push({
        id: `ms-${crypto.randomUUID().slice(0, 6)}`,
        title: mTitle,
        done: false,
        kanbanCardId: cardId,
      });
    }
  });

  const goal: LifeGoalOkr = {
    id: `okr-${crypto.randomUUID().slice(0, 8)}`,
    title: input.title.trim(),
    quarter: input.quarter?.trim() || 'Q4',
    progressPercent: 0,
    milestones: createdMilestones,
    createdAt: now,
  };
  updateState((s) => {
    s.lifeGoals.unshift(goal);
  });
  awardUserXp(`Új Élet-Iránytű OKR: ${goal.title}`, 15);
  return goal;
}

// ============================================================================
// Ú259: Global Omnisearch Across ALL Entities + SQLite FTS5
// ============================================================================

export interface OmnisearchHit {
  source: string;
  id: string;
  title: string;
  snippet: string;
}

export function runGlobalOmnisearch(
  query: string,
  limit = 30
): {
  query: string;
  totalHits: number;
  hits: OmnisearchHit[];
} {
  const q = query.trim().toLowerCase();
  if (!q) return { query, totalHits: 0, hits: [] };

  const state = getState();
  const hits: OmnisearchHit[] = [];

  for (const r of searchWalFullText(query, 12)) {
    hits.push({
      source: `sqlite_${r.kind}`,
      id: r.docId,
      title: r.title,
      snippet: r.body.slice(0, 180),
    });
  }

  for (const c of state.kanban) {
    if (`${c.title} ${c.description}`.toLowerCase().includes(q)) {
      hits.push({
        source: 'kanban',
        id: c.id,
        title: c.title,
        snippet: c.description.slice(0, 160),
      });
    }
  }
  for (const m of state.memories) {
    if (`${m.entity} ${m.content} ${m.tags.join(' ')}`.toLowerCase().includes(q)) {
      hits.push({ source: 'memory', id: m.id, title: m.entity, snippet: m.content.slice(0, 160) });
    }
  }
  for (const c of state.crmContacts) {
    if (`${c.name} ${c.relation} ${c.notes || ''}`.toLowerCase().includes(q)) {
      hits.push({
        source: 'crm',
        id: c.id,
        title: c.name,
        snippet: `${c.relation} · ${c.notes || ''}`,
      });
    }
  }
  for (const b of state.bookmarks) {
    if (`${b.title} ${b.url} ${b.archivedExcerpt}`.toLowerCase().includes(q)) {
      hits.push({ source: 'bookmark', id: b.id, title: b.title, snippet: b.url });
    }
  }
  for (const d of state.documentSafe) {
    if (`${d.title} ${d.issuer || ''} ${d.notes || ''}`.toLowerCase().includes(q)) {
      hits.push({
        source: 'document_safe',
        id: d.id,
        title: d.title,
        snippet: `Lejárat: ${d.expiresAt}`,
      });
    }
  }
  for (const msg of state.messages.slice(-150)) {
    if (msg.content.toLowerCase().includes(q)) {
      hits.push({
        source: 'chat',
        id: msg.id,
        title: msg.senderName,
        snippet: msg.content.slice(0, 160),
      });
    }
  }

  // Deduplicate by source+id
  const deduped: OmnisearchHit[] = [];
  const seen = new Set<string>();
  for (const h of hits) {
    const key = `${h.source}:${h.id}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(h);
    }
  }

  return {
    query: query.trim(),
    totalHits: deduped.length,
    hits: deduped.slice(0, limit),
  };
}

// ============================================================================
// M245: Two-Way Standards-Compliant iCal (.ics) Feed Generator
// ============================================================================

export function buildCalendarIcsFeed(): string {
  const events = getState().calendarEvents;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NovaSwarm//Autonomous Calendar//HU',
    'CALSCALE:GREGORIAN',
  ];
  const fmt = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  for (const ev of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.id}@novaswarm.local`,
      `DTSTAMP:${fmt(ev.createdAt)}`,
      `DTSTART:${fmt(ev.startAt)}`,
      ...(ev.endAt ? [`DTEND:${fmt(ev.endAt)}`] : []),
      `SUMMARY:${ev.title.replace(/\r?\n/g, ' ')}`,
      ...(ev.location ? [`LOCATION:${ev.location.replace(/\r?\n/g, ' ')}`] : []),
      ...(ev.notes ? [`DESCRIPTION:${ev.notes.replace(/\r?\n/g, ' ')}`] : []),
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

// ============================================================================
// Ú248 & Ú260: Portable Migration Bundle & Autopilot 24/7 Summary
// ============================================================================

export function buildPortableMigrationBundle(): {
  exportedAt: string;
  schemaVersion: number;
  instanceName: string;
  counts: Record<string, number>;
  payload: Record<string, unknown>;
} {
  const s = getState();
  const safeSettings = {
    ...s.settings,
    providerKeys: { gemini: [], openai: [], anthropic: [], openrouter: [], ollama: [] },
  };
  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: s.settings.schemaVersion,
    instanceName: s.settings.instanceName,
    counts: {
      agents: s.agents.length,
      memories: s.memories.length,
      kanban: s.kanban.length,
      crmContacts: s.crmContacts.length,
      documentSafe: s.documentSafe.length,
      hostedMiniApps: s.hostedMiniApps.length,
    },
    payload: {
      settings: safeSettings,
      agents: s.agents,
      memories: s.memories,
      kanban: s.kanban,
      ideas: s.ideas,
      crmContacts: s.crmContacts,
      documentSafe: s.documentSafe,
      priceWatches: s.priceWatches,
      hostedMiniApps: s.hostedMiniApps,
      lifeGoals: s.lifeGoals,
      sharedLists: s.sharedLists,
      userXp: s.userXp,
    },
  };
}

export function getAutopilotSummary(): {
  fullAutonomousMode: boolean;
  zeroDefaultSecurity: boolean;
  nightShiftEnabled: boolean;
  completedNightTasks: number;
  activeAgents: number;
  openKanban: number;
  memoriesCount: number;
  expiringDocsCount: number;
  xpLevel: number;
  xpTotal: number;
  recentAutonomousActions: string[];
  nextAutonomousPlans: string[];
} {
  const s = getState();
  const completedNightTasks = s.nightShiftRuns.reduce((sum, r) => sum + r.tasksCompleted, 0);
  const openKanban = s.kanban.filter((k) => !k.archived && k.status !== 'done').length;
  const expiringDocsCount = checkExpiringDocuments(30).length;
  const recentAutonomousActions = s.auditLogs
    .slice(-6)
    .reverse()
    .map((l) => `[${l.type}] ${l.sourceAgentName}: ${l.message}`);

  const nextAutonomousPlans: string[] = [];
  if (openKanban > 0)
    nextAutonomousPlans.push(
      `${openKanban} nyitott Kanban feladat automatikus feldolgozása az Éjszakai Műszakban`
    );
  if (expiringDocsCount > 0)
    nextAutonomousPlans.push(`${expiringDocsCount} közelgő okmány/garancia lejárat értesítés`);
  if (s.priceWatches.length > 0)
    nextAutonomousPlans.push(`${s.priceWatches.length} webshop árfigyelő ellenőrzése`);
  if (nextAutonomousPlans.length === 0)
    nextAutonomousPlans.push('Folyamatos LAN/Ollama/Telegram készenlét & memóriakonszolidáció');

  return {
    fullAutonomousMode: s.settings.fullAutonomousMode,
    zeroDefaultSecurity:
      !s.settings.webAuthEnabled &&
      s.settings.hostPermissionsGranted &&
      !s.settings.guardrailsEnabled,
    nightShiftEnabled: s.settings.nightShiftEnabled,
    completedNightTasks,
    activeAgents: s.agents.filter((a) => !a.isSupervisor && a.active).length,
    openKanban,
    memoriesCount: s.memories.length,
    expiringDocsCount,
    xpLevel: s.userXp.level,
    xpTotal: s.userXp.xp,
    recentAutonomousActions,
    nextAutonomousPlans,
  };
}

export function auditBatch4Action(message: string): void {
  appendAuditLog({
    type: 'action',
    sourceAgentId: 'omni-studio',
    sourceAgentName: 'NovaSwarm Omni Stúdió',
    message,
    verifiedExecution: true,
  });
}

// Keep unused fs/path imported cleanly if future direct file snapshot hooks use them
export function ensureTempDir(name: string): string {
  const dir = path.join(process.cwd(), name);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}
