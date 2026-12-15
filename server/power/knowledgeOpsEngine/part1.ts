import { execFile, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import { promisify } from 'node:util';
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
import { createAutonomyRule, createSmartReminder } from '../autonomyRulesEngine';
import { appendAuditLog, getState, updateState } from '../../state/store';

export const execFileAsync = promisify(execFile);

/* ============================================================================
 * 1. Operating Modes (Ú346) & Shared Scratchpad (Ú356)
 * ============================================================================ */

export const OPERATING_MODE_META: Record<
  OperatingModeId,
  { label: string; description: string; heartbeatMinutes: number; silentNight: boolean }
> = {
  normal: {
    label: 'Normál Üzemmód',
    description: 'Kiegyensúlyozott napi működés, szabványos heartbeat és Telegram értesítések.',
    heartbeatMinutes: 15,
    silentNight: false,
  },
  focus: {
    label: 'Mély Fókusz',
    description: 'Csendes értesítések, ritkább heartbeat, zavartalan munka.',
    heartbeatMinutes: 45,
    silentNight: true,
  },
  travel: {
    label: 'Utazás / Távoli',
    description: 'Tömör válaszok, aktív Telegram értesítés, energiatakarékos ütemezés.',
    heartbeatMinutes: 30,
    silentNight: false,
  },
  emergency: {
    label: 'Vészhelyzeti Figyelő',
    description: 'Gyakori (5 perces) heartbeat, teljes riasztási készültség.',
    heartbeatMinutes: 5,
    silentNight: false,
  },
  chill: {
    label: 'Pihenő / Hétvége',
    description: 'Alacsony prioritású háttérfeladatok, nyugodt éjszakai csend.',
    heartbeatMinutes: 60,
    silentNight: true,
  },
};

export function setOperatingMode(mode: OperatingModeId) {
  const meta = OPERATING_MODE_META[mode] || OPERATING_MODE_META.normal;
  updateState((s) => {
    s.settings.operatingMode = mode;
    s.settings.heartbeatIntervalMinutes = meta.heartbeatMinutes;
    s.settings.telegramSilentNight = meta.silentNight;
  });
  appendAuditLog({
    type: 'system',
    sourceAgentId: 'mode-switch',
    sourceAgentName: 'Üzemmód Váltó',
    message: `Üzemmód átállítva: ${meta.label} (${mode})`,
    verifiedExecution: true,
  });
  return { mode, meta };
}

export function updateSharedScratchpad(text: string): { text: string; updatedAt: string } {
  const clean = String(text ?? '').slice(0, 32000);
  updateState((s) => {
    s.sharedScratchpad = clean;
  });
  return { text: clean, updatedAt: new Date().toISOString() };
}

/* ============================================================================
 * 2. Natural Hungarian Automation & Reminder Parser (Ú275) + Multi-Timers (Ú282)
 * ============================================================================ */

export function parseCountdownDurationSec(expr: string): { durationSec: number; label: string } {
  const clean = expr.trim();
  const match = clean.match(/^(\d+)\s*(s|mp|másodperc|m|p|perc|h|óra|ora)\b\s*(.*)$/i);
  if (!match) {
    throw new Error('Érvénytelen időzítő formátum. Példa: "10p tészta" vagy "45mp tea".');
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const label = (match[3] || '').trim() || `Időzítő (${match[1]}${unit})`;
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Az időzítő értéke pozitív szám kell legyen.');
  }
  let mult = 1;
  if (unit.startsWith('m') && unit !== 'mp' && unit !== 'másodperc') {
    mult = 60;
  } else if (unit === 'p' || unit === 'perc') {
    mult = 60;
  } else if (unit === 'h' || unit === 'óra' || unit === 'ora') {
    mult = 3600;
  }
  return { durationSec: Math.min(86400 * 7, value * mult), label };
}

export function createCountdownTimer(
  exprOrLabel: string,
  durationSecOverride?: number
): CountdownTimerItem {
  let durationSec = durationSecOverride ?? 0;
  let label = exprOrLabel.trim();
  if (!durationSec || durationSec <= 0) {
    const parsed = parseCountdownDurationSec(exprOrLabel);
    durationSec = parsed.durationSec;
    label = parsed.label;
  }
  const now = Date.now();
  const timer: CountdownTimerItem = {
    id: `tmr-${crypto.randomUUID().slice(0, 8)}`,
    label: label || 'Visszaszámláló',
    durationSec,
    endsAt: new Date(now + durationSec * 1000).toISOString(),
    completed: false,
    createdAt: new Date(now).toISOString(),
  };
  updateState((s) => {
    s.countdownTimers = [timer, ...(s.countdownTimers || [])].slice(0, 40);
  });
  return timer;
}

export function processDueCountdownTimers(nowMs = Date.now()): {
  completedCount: number;
  completedTimers: CountdownTimerItem[];
} {
  const state = getState();
  const due = (state.countdownTimers || []).filter(
    (t) => !t.completed && Date.parse(t.endsAt) <= nowMs
  );
  if (due.length === 0) return { completedCount: 0, completedTimers: [] };

  const completedAt = new Date(nowMs).toISOString();
  const dueIds = new Set(due.map((d) => d.id));
  updateState((s) => {
    s.countdownTimers = (s.countdownTimers || []).map((t) =>
      dueIds.has(t.id) ? { ...t, completed: true, completedAt } : t
    );
  });
  for (const t of due) {
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'countdown-timer',
      sourceAgentName: 'Időzítő',
      message: `Lejárt időzítő: ${t.label} (${t.durationSec}s)`,
      verifiedExecution: true,
    });
  }
  return {
    completedCount: due.length,
    completedTimers: due.map((t) => ({ ...t, completed: true, completedAt })),
  };
}

export function parseHungarianNaturalAutomation(input: string): {
  kind: 'rule' | 'reminder' | 'timer';
  summary: string;
  rule?: AutonomyRule;
  reminder?: SmartReminder;
  timer?: CountdownTimerItem;
} {
  const raw = input.trim();
  if (!raw) throw new Error('Üres magyar utasítás.');
  const lower = raw.toLowerCase();

  // Case 1: Condition -> Action ("ha a ram 85% felett akkor tisztítás")
  if (lower.startsWith('ha ') || lower.includes(' felett ') || lower.includes('ha a ')) {
    let triggerKind: AutonomyRuleTriggerKind = 'ram_above';
    if (lower.includes('cpu') || lower.includes('processzor')) triggerKind = 'cpu_above';
    else if (
      lower.includes('hő') ||
      lower.includes('ho') ||
      lower.includes('fok') ||
      lower.includes('temp')
    )
      triggerKind = 'temp_above';
    else if (lower.includes('lemez') || lower.includes('tárhely') || lower.includes('disk'))
      triggerKind = 'disk_above';
    else if (lower.includes('leáll') || lower.includes('uptime')) triggerKind = 'uptime_down';
    else if (lower.includes('mac') || lower.includes('behatol') || lower.includes('eszköz'))
      triggerKind = 'new_lan_mac';

    const numMatch = raw.match(/(\d+(?:[.,]\d+)?)/);
    const thresholdValue = numMatch ? Number(numMatch[1].replace(',', '.')) : 85;

    let actionKind: AutonomyRuleActionKind = 'telegram_notify';
    let actionTarget = raw;
    if (lower.includes('tiszt') || lower.includes('takar') || lower.includes('ram')) {
      actionKind = 'ram_cleanup';
      actionTarget = 'Automatikus RAM tisztítás';
    } else if (lower.includes('docker') || lower.includes('konténer')) {
      actionKind = 'docker_heal';
      actionTarget = 'Docker konténer újraindítás';
    } else if (lower.includes('beszél') || lower.includes('hang') || lower.includes('mondd')) {
      actionKind = 'speak_tts';
      actionTarget = `Figyelem: ${raw}`;
    } else if (lower.includes('gpio')) {
      const pinMatch = raw.match(/gpio\s*(\d+)/i);
      actionKind = 'gpio_set';
      actionTarget = `${pinMatch?.[1] || '17'}:1`;
    } else if (
      lower.includes('telegram') ||
      lower.includes('riaszt') ||
      lower.includes('üzen') ||
      lower.includes('értesít')
    ) {
      actionKind = 'telegram_notify';
      actionTarget = `Automatikus riasztás: ${raw}`;
    }

    const rule = createAutonomyRule({
      name: raw.slice(0, 70),
      triggerKind,
      thresholdValue,
      actionKind,
      actionTarget,
      cooldownMinutes: 10,
    });
    return {
      kind: 'rule',
      summary: `Új autonóm szabály létrehozva: ${triggerKind} >= ${thresholdValue} -> ${actionKind}`,
      rule,
    };
  }

  // Case 2: Countdown timer keyword
  const timerMatch = raw.match(
    /^(\d+)\s*(s|mp|másodperc|m|p|perc|h|óra|ora)\s*(?:múlva\s*)?(.*)$/i
  );
  if (timerMatch) {
    const num = Number(timerMatch[1]);
    const unitRaw = timerMatch[2].toLowerCase();
    const msg = (timerMatch[3] || '').trim() || 'Időzített értesítés';
    const isSeconds = unitRaw === 's' || unitRaw === 'mp' || unitRaw === 'másodperc';
    if (isSeconds || lower.includes('időzítő') || lower.includes('stopper')) {
      const timer = createCountdownTimer(
        `${num}${isSeconds ? 'mp' : unitRaw.startsWith('h') || unitRaw.startsWith('ó') ? 'h' : 'p'} ${msg}`
      );
      return {
        kind: 'timer',
        summary: `Visszaszámláló indítva: ${timer.label} (${timer.durationSec} mp)`,
        timer,
      };
    }
    const unitToken = unitRaw.startsWith('h') || unitRaw.startsWith('ó') ? 'h' : 'm';
    const reminder = createSmartReminder({
      timeExpr: `${num}${unitToken}`,
      message: msg,
      channel: 'both',
    });
    return {
      kind: 'reminder',
      summary: `Emlékeztető rögzítve (${num}${unitToken}): ${reminder.message}`,
      reminder,
    };
  }

  // Case 3: Exact HH:MM reminder ("08:30 standup")
  const clockMatch = raw.match(/^(\d{1,2}:\d{2})\s+(.+)$/);
  if (clockMatch) {
    const reminder = createSmartReminder({
      timeExpr: clockMatch[1],
      message: clockMatch[2].trim(),
      channel: 'both',
    });
    return {
      kind: 'reminder',
      summary: `Időzített emlékeztető (${clockMatch[1]}): ${reminder.message}`,
      reminder,
    };
  }

  throw new Error(
    'Nem sikerült értelmezni a természetes magyar parancsot. Próbáld: "ha a ram 85% felett akkor tisztítás" vagy "15 perc múlva öntözés".'
  );
}

/* ============================================================================
 * 3. Pure-TS ISO Reed-Solomon QR Code SVG Generator (Ú284)
 * ============================================================================ */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: number[], ecLen: number): number[] {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Array<number>(data.length + ecLen).fill(0);
  for (let i = 0; i < data.length; i++) res[i] = data[i];
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

interface QrVersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecCodewords: number;
  alignCenters: number[];
}

// EC Level M specs (1 block for v1..v3, plenty for LAN URLs & WiFi QR payloads up to 64 bytes)
const QR_SPECS_M: QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 16, ecCodewords: 10, alignCenters: [] },
  { version: 2, size: 25, dataCodewords: 28, ecCodewords: 16, alignCenters: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, ecCodewords: 26, alignCenters: [6, 22] },
  { version: 4, size: 33, dataCodewords: 64, ecCodewords: 36, alignCenters: [6, 26] },
];

export function encodeQrMatrix(payload: string): {
  matrix: number[][];
  version: number;
  size: number;
} {
  const bytes = Array.from(Buffer.from(payload, 'utf8')).slice(0, 62);
  const neededDataBytes = bytes.length + 2; // 4-bit mode + 8-bit len + 4-bit terminator = 16 bits
  const spec =
    QR_SPECS_M.find((s) => s.dataCodewords >= neededDataBytes) || QR_SPECS_M[QR_SPECS_M.length - 1];
  const maxBytes = spec.dataCodewords - 2;
  const trimmed = bytes.slice(0, maxBytes);

  // Build bitstream: mode 0100 (byte), length 8 bits, data bytes, terminator
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(trimmed.length, 8);
  for (const b of trimmed) pushBits(b, 8);
  const totalDataBits = spec.dataCodewords * 8;
  for (let i = 0; i < 4 && bits.length < totalDataBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  let padToggle = 0;
  while (bits.length < totalDataBits) {
    pushBits(padToggle % 2 === 0 ? 0xec : 0x11, 8);
    padToggle++;
  }

  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    dataCodewords.push(val);
  }
  const ecCodewords = rsComputeEc(dataCodewords, spec.ecCodewords);
  const allBytes = [...dataCodewords, ...ecCodewords];
  const allBits: number[] = [];
  for (const b of allBytes) {
    for (let i = 7; i >= 0; i--) allBits.push((b >> i) & 1);
  }
  // Remainder bits for v2..v4 = 7 zero bits
  if (spec.version >= 2) {
    for (let i = 0; i < 7; i++) allBits.push(0);
  }

  const N = spec.size;
  const grid: number[][] = Array.from({ length: N }, () => new Array<number>(N).fill(-1));
  const reserved: boolean[][] = Array.from({ length: N }, () => new Array<boolean>(N).fill(false));

  const setFixed = (r: number, c: number, val: number) => {
    if (r >= 0 && r < N && c >= 0 && c < N) {
      grid[r][c] = val;
      reserved[r][c] = true;
    }
  };

  const placeFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
        const inBorder = r === -1 || r === 7 || c === -1 || c === 7;
        const isDark =
          !inBorder &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFixed(rr, cc, isDark ? 1 : 0);
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, N - 7);
  placeFinder(N - 7, 0);

  // Alignment patterns for v2+
  if (spec.alignCenters.length > 0) {
    for (const rCenter of spec.alignCenters) {
      for (const cCenter of spec.alignCenters) {
        if (reserved[rCenter]?.[cCenter]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const isDark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFixed(rCenter + dr, cCenter + dc, isDark ? 1 : 0);
          }
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < N - 8; i++) {
    if (!reserved[6][i]) setFixed(6, i, i % 2 === 0 ? 1 : 0);
    if (!reserved[i][6]) setFixed(i, 6, i % 2 === 0 ? 1 : 0);
  }

  // Dark module
  setFixed(N - 8, 8, 1);

  // Reserve format info areas
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][N - 1 - i] = true;
    if (i < 7) reserved[N - 1 - i][8] = true;
  }

  // Zigzag placement + mask 0: (r + c) % 2 === 0
  let bitIdx = 0;
  let goingUp = true;
  for (let col = N - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < N; step++) {
      const r = goingUp ? N - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (reserved[r][c]) continue;
        const rawBit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
        const maskedBit = (r + c) % 2 === 0 ? rawBit ^ 1 : rawBit;
        grid[r][c] = maskedBit;
      }
    }
    goingUp = !goingUp;
  }

  // Format information for EC Level M (00) + Mask 0 (000) -> 5-bit 00000 -> BCH + mask 0x5412 = 0x5412
  //Wait: EC M is 00, mask 0 is 000 -> 15-bit BCH(00000) XOR 101010000010010 = 101010000010010 (0x5412)
  const formatBits = 0x5412;
  const fmtAt = (idx: number) => (formatBits >> idx) & 1;
  // Place format around top-left finder & other finders
  const tlRows = [8, 8, 8, 8, 8, 8, 8, 8, 7, 5, 4, 3, 2, 1, 0];
  const tlCols = [0, 1, 2, 3, 4, 5, 7, 8, 8, 8, 8, 8, 8, 8, 8];
  for (let i = 0; i < 15; i++) {
    const bit = fmtAt(14 - i);
    grid[tlRows[i]][tlCols[i]] = bit;
    if (i < 7) {
      grid[N - 1 - i][8] = bit;
    } else {
      grid[8][N - 15 + i] = bit;
    }
  }

  return { matrix: grid, version: spec.version, size: N };
}

export function generateQrSvg(
  input: string,
  options?: {
    sizePx?: number;
    wifiSsid?: string;
    wifiPassword?: string;
    wifiAuth?: 'WPA' | 'WEP' | 'nopass';
  }
): { payload: string; svg: string; version: number; modules: number } {
  const payload = options?.wifiSsid?.trim()
    ? `WIFI:T:${options.wifiAuth || 'WPA'};S:${options.wifiSsid.trim()};P:${options.wifiPassword || ''};;`
    : input.trim();
  if (!payload) throw new Error('QR kód tartalom vagy Wi-Fi SSID megadása kötelező.');

  const { matrix, version, size } = encodeQrMatrix(payload);
  const quiet = 2;
  const total = size + quiet * 2;
  const sizePx = Math.max(120, Math.min(480, options?.sizePx || 220));
  const rects: string[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (matrix[r][c] === 1) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`);
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" role="img" aria-label="QR kód"><rect width="${total}" height="${total}" fill="#ffffff"/><g fill="#0f172a">${rects.join('')}</g></svg>`;
  return { payload, svg, version, modules: size };
}

/* ============================================================================
 * 4. Homelab, Networking, Replay, Drop Share & Audit (Ú301, Ú305, Ú307, Ú310, Ú314, Ú316)
 * ============================================================================ */

const PORT_SERVICE_NAMES: Record<number, string> = {
  22: 'SSH',
  80: 'HTTP',
  443: 'HTTPS',
  1883: 'MQTT',
  3000: 'NovaSwarm UI',
  5432: 'PostgreSQL',
  8080: 'HTTP-Alt',
  8123: 'Home Assistant',
  11434: 'Ollama API',
};

function probeTcpPort(
  host: string,
  port: number,
  timeoutMs = 450
): Promise<{ port: number; open: boolean; latencyMs: number }> {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = net.createConnection({ host, port });
    let done = false;
    const finish = (open: boolean) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve({ port, open, latencyMs: Math.max(1, Date.now() - start) });
    };
    socket.setTimeout(timeoutMs);
    socket.on('connect', () => finish(true));
    socket.on('timeout', () => finish(false));
    socket.on('error', () => finish(false));
  });
}

export async function scanLanOpenPorts(
  hostInput: string,
  ports: number[] = [22, 80, 443, 1883, 3000, 5432, 8080, 8123, 11434]
): Promise<LanPortScanResult> {
  const host = hostInput.trim() || '127.0.0.1';
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) {
    throw new Error('Érvénytelen gazdagép név vagy IP-cím.');
  }
  const isPrivateOrLocalHost =
    host === 'localhost' ||
    host.endsWith('.local') ||
    host === '127.0.0.1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  if (!isPrivateOrLocalHost) {
    throw new Error(
      'Port-térképezés csak helyi LAN / privát / .local / loopback célpontokra engedélyezett.'
    );
  }
  const cleanPorts = ports.filter((p) => Number.isInteger(p) && p >= 1 && p <= 65535).slice(0, 24);
  const probes = await Promise.all(cleanPorts.map((p) => probeTcpPort(host, p)));
  const openPorts = probes
    .filter((p) => p.open)
    .map((p) => ({
      port: p.port,
      service: PORT_SERVICE_NAMES[p.port] || `TCP/${p.port}`,
      latencyMs: p.latencyMs,
    }));

  const result: LanPortScanResult = {
    id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
    host,
    openPorts,
    scannedAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.lanPortScans = [result, ...(s.lanPortScans || [])].slice(0, 20);
  });
  return result;
}

export function detectJournalAnomalies(linesCount = 120): {
  source: string;
  linesInspected: number;
  anomalyCount: number;
  counts: { oom: number; error: number; failed: number; kernelOrThermal: number };
  samples: string[];
} {
  let raw = '';
  let source = 'journalctl';
  try {
    raw = execFileSync(
      'journalctl',
      ['-n', String(Math.min(400, Math.max(20, linesCount))), '--no-pager', '-o', 'short-iso'],
      {
        encoding: 'utf8',
        timeout: 3000,
      }
    );
  } catch {
    try {
      if (fs.existsSync('/var/log/syslog')) {
        source = '/var/log/syslog';
        raw = fs.readFileSync('/var/log/syslog', 'utf8').split('\n').slice(-linesCount).join('\n');
      } else {
        source = 'node_runtime_audit';
        const audits = getState().auditLogs.slice(-linesCount);
        raw = audits
          .map((a) => `${a.timestamp} [${a.type}] ${a.sourceAgentName}: ${a.message}`)
          .join('\n');
      }
    } catch {
      source = 'node_runtime_fallback';
      raw = '';
    }
  }

  const lines = raw.split('\n').filter(Boolean);
  let oom = 0;
  let error = 0;
  let failed = 0;
  let kernelOrThermal = 0;
  const samples: string[] = [];

  for (const line of lines) {
    const l = line.toLowerCase();
    let hit = false;
    if (l.includes('out of memory') || l.includes('oom-killer') || l.includes('killed process')) {
      oom++;
      hit = true;
    }
    if (l.includes('error') || l.includes('hiba') || l.includes('segfault')) {
      error++;
      hit = true;
    }
    if (l.includes('failed') || l.includes('sikertelen')) {
      failed++;
      hit = true;
    }
    if (l.includes('under-voltage') || l.includes('throttled') || l.includes('panic')) {
      kernelOrThermal++;
      hit = true;
    }
    if (hit && samples.length < 15) {
      samples.push(line.slice(0, 220));
    }
  }

  return {
    source,
    linesInspected: lines.length,
    anomalyCount: oom + error + failed + kernelOrThermal,
    counts: { oom, error, failed, kernelOrThermal },
    samples,
  };
}

export function recordWebhookDelivery(input: {
  slug: string;
  headers?: Record<string, string>;
  bodyPayload: unknown;
  statusOk: boolean;
}): WebhookReplayRecord {
  const safeHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(input.headers || {})) {
    const lk = k.toLowerCase();
    if (lk.includes('secret') || lk.includes('authorization')) continue;
    safeHeaders[k] = String(v).slice(0, 200);
  }
  const bodyJson =
    typeof input.bodyPayload === 'string'
      ? input.bodyPayload.slice(0, 4000)
      : JSON.stringify(input.bodyPayload ?? {}, null, 2).slice(0, 4000);
  const rec: WebhookReplayRecord = {
    id: `whr-${crypto.randomUUID().slice(0, 8)}`,
    slug: input.slug,
    headers: safeHeaders,
    bodyJson,
    statusOk: input.statusOk,
    replayCount: 0,
    receivedAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.webhookHistory = [rec, ...(s.webhookHistory || [])].slice(0, 50);
  });
  return rec;
}

export async function replayRecordedWebhook(
  id: string,
  dispatchFn: (
    slug: string,
    payload: unknown
  ) => Promise<{ ok: boolean; reply?: string; error?: string }>
): Promise<{
  record: WebhookReplayRecord;
  result: { ok: boolean; reply?: string; error?: string };
}> {
  const found = (getState().webhookHistory || []).find((w) => w.id === id);
  if (!found) throw new Error('Webhook előzmény nem található.');
  let parsedBody: unknown = found.bodyJson;
  try {
    parsedBody = JSON.parse(found.bodyJson);
  } catch {
    // keep raw string
  }
  const result = await dispatchFn(found.slug, parsedBody);
  const now = new Date().toISOString();
  let updated = found;
  updateState((s) => {
    const ref = (s.webhookHistory || []).find((w) => w.id === id);
    if (ref) {
      ref.replayCount += 1;
      ref.lastReplayedAt = now;
      ref.statusOk = result.ok;
      updated = ref;
    }
  });
  return { record: updated, result };
}
