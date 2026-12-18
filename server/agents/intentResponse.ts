import fs from 'node:fs';
import os from 'node:os';

/**
 * Deterministic intent / response hygiene helpers (live-test fixes 9, 10, 23,
 * 24, 26, 27, 29). Pure functions where possible so every rule is regression
 * testable without an LLM. Nothing here invents data: system metrics come
 * from the OS, audit/automation/plugin answers come from real state.
 */

export type UserIntent =
  | 'translation'
  | 'email_write'
  | 'email_search'
  | 'marketplace_aws'
  | 'marketplace_general'
  | 'sample'
  | 'system_status'
  | 'audit_log'
  | 'automations'
  | 'plugins'
  | 'reminder'
  | 'health_topic'
  | 'engineering'
  | 'everyday'
  | 'general';

const norm = (s: string): string =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export function classifyIntent(content: string): UserIntent {
  const raw = String(content || '').trim();
  const q = norm(raw);
  if (!q) return 'general';

  // Sample vs status: "minta/sablon/példa" always wins over status wording.
  if (/\b(minta|mintat|sablon|pelda|example|sample|template)\b/.test(q)) return 'sample';

  if (
    /\b(audit|auditlog|audit log|naplo)\b/.test(q) &&
    /(audit|naplo)/.test(q) &&
    !/(mi az|magyarazd|magyarazat|mit jelent|mire jo|miert jo|what is|explain)/.test(q)
  ) {
    if (/audit/.test(q)) return 'audit_log';
  }
  if (/(automatizmus|automatizalas|utemezes|utemezett|automations?)/.test(q)) {
    return 'automations';
  }
  if (
    /\b(plugin|modul|kiegeszito)s?\b/.test(q) &&
    /(allapot|aktiv|lista|status|hany|milyen)/.test(q)
  ) {
    return 'plugins';
  }
  if (
    /(pi allapot|raspberry|rendszerallapot|rendszer allapot|system status|\bcpu\b|\bram\b|memoria hasznalat|\blemez|homerseklet|uzemido|uptime)/.test(
      q
    ) &&
    /(allapot|status|cpu|ram|lemez|homerseklet|uzemido|uptime|hogy all|mennyi)/.test(q)
  ) {
    return 'system_status';
  }

  // Marketplace: AWS only when explicitly named.
  if (/marketplace/.test(q)) {
    return /\baws\b|amazon web services/.test(q) ? 'marketplace_aws' : 'marketplace_general';
  }

  // Translation.
  if (
    /(fordits|forditsd|forditas|translate|translation|mit jelent angolul|hogy van angolul|hogy mondjak)/.test(
      q
    )
  ) {
    return 'translation';
  }

  // Email write vs search. "Email: <content>" is a draft request, not search.
  const mentionsEmail = /(email|e-mail|level|gmail)/.test(q);
  if (mentionsEmail || /^email\s*:/.test(q)) {
    if (
      /(keresd|keress|nezd meg|nezdd meg|jott|erkezett|olvasatlan|inbox|postalada|talalsz|keres)/.test(
        q
      ) &&
      !/(irj|fogalmazz|keszits|valaszolj)/.test(q)
    ) {
      return 'email_search';
    }
    if (
      /^email\s*:/.test(q) ||
      /(irj|fogalmazz|keszits|valaszolj|kuldj|araajanlatot kerek|visszaigazol)/.test(q)
    ) {
      return 'email_write';
    }
    return 'email_search';
  }

  // Reminder only with an explicit reminder verb / scheduling request.
  // A bare health topic ("Nyújtás futás után") is NOT a reminder.
  if (
    /(emlekeztess|emlekeztetot|allits.*emlekeztet|szolj.*(kor|perc|ora)|reminder)/.test(q) ||
    /(emlekezteto).*(holnap|ma|kor|perc|ora|\d{1,2}:\d{2})/.test(q)
  ) {
    return 'reminder';
  }
  if (/(nyujtas|futas|edzes|sport|egeszseg|izom|fajdalom)/.test(q)) return 'health_topic';

  if (isEngineeringRequest(raw)) return 'engineering';
  if (/(idojaras|tippmix|hirek|naptar|koltsegkeret|budget|reggeli osszefoglalo)/.test(q)) {
    return 'everyday';
  }
  return 'general';
}

/** Code-change engineering request (footer-worthy), not just code talk. */
export function isEngineeringRequest(content: string, toolNames: string[] = []): boolean {
  if (toolNames.some((t) => ['write_file', 'patch_file'].includes(t))) return true;
  const q = norm(content);
  const codeThing =
    /(kod|fajl|repo|commit|bug|hiba|teszt|build|lint|typescript|engine\.ts|tools\.ts|\.ts\b|\.tsx\b|funkcio|implemental)/.test(
      q
    );
  const changeVerb =
    /(javits|javitsd|modosits|modositsd|ird at|implementald|valositsd meg|epitsd|add hozza|tavolitsd|refactor|fix|patch|keszits.*(kod|funkcio))/.test(
      q
    );
  return codeThing && changeVerb;
}

const FOOTER_LINE =
  /^\s*(?:[-*•]\s*)?(?:\*\*)?(módosított fájlok|modositott fajlok|teszteredmény|teszteredmeny|modified files|test results?)(?:\*\*)?\s*[:：]/i;

/**
 * Fix 9: strip the "Módosított fájlok / Teszteredmény" footer unless this is
 * a code-changing engineering answer. Everyday questions (translation,
 * weather, email, calendar, Tippmix, news) never get the footer.
 */
export function stripEngineeringFooter(
  text: string,
  prompt: string,
  toolNames: string[] = []
): string {
  const clean = String(text || '');
  if (!clean) return clean;
  if (isEngineeringRequest(prompt, toolNames)) return clean;
  const lines = clean.split('\n');
  // Drop trailing footer block (footer lines + blank lines between/after).
  let end = lines.length;
  let removed = false;
  while (end > 0) {
    const line = lines[end - 1];
    if (line.trim() === '') {
      end -= 1;
      continue;
    }
    if (FOOTER_LINE.test(line)) {
      end -= 1;
      removed = true;
      continue;
    }
    break;
  }
  if (removed) return lines.slice(0, end).join('\n').trimEnd();
  // Footer not at the very end: still remove standalone footer lines that
  // carry no real content ("nincs", "OK", "-").
  const kept = lines.filter((line) => {
    if (!FOOTER_LINE.test(line)) return true;
    const value = line.replace(FOOTER_LINE, '').replace(/[*`]/g, '').trim().toLowerCase();
    return !/^(nincs|ok|-|–|n\/a|nem volt|nincsenek|rendben|zöld|zold)\.?$/.test(value);
  });
  return kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
}

/** Deterministic guidance injected for known misinterpretation classes. */
export function buildIntentGuidance(content: string): string {
  switch (classifyIntent(content)) {
    case 'translation':
      return 'SZÁNDÉK: fordítás. CSAK a fordítást add vissza, magyarázat, lábléc és visszakérdezés nélkül. Napnevek pontosan: Monday=hétfő, Tuesday=kedd, Wednesday=szerda, Thursday=csütörtök, Friday=péntek, Saturday=szombat, Sunday=vasárnap. "Reggelre kész" = ready by morning (NEM ready for breakfast).';
    case 'email_write':
      return 'SZÁNDÉK: email ÍRÁSA/fogalmazása, nem keresés. Készíts kész email-szöveget (tárgy + törzs); ne keress a postaládában.';
    case 'email_search':
      return 'SZÁNDÉK: email KERESÉSE a postaládában (Gmail search_messages), nem írás.';
    case 'marketplace_general':
      return 'SZÁNDÉK: általános Marketplace (pl. Facebook Marketplace), NEM AWS Marketplace — utóbbit csak kifejezett AWS említésnél feltételezd.';
    case 'marketplace_aws':
      return 'SZÁNDÉK: AWS Marketplace (kifejezetten AWS-ről van szó).';
    case 'sample':
      return 'SZÁNDÉK: MINTA/sablon kérése, nem valós állapot. A válasz elején jelöld: "Minta — kitalált adatokkal".';
    case 'system_status':
      return 'SZÁNDÉK: rendszer-/Pi-állapot. Hívd a system_status eszközt és CSAK a mért értékeket add vissza; kitalált CPU/RAM/lemez/hőmérséklet/üzemidő TILOS, nem mérhető értéknél mondd ki őszintén.';
    case 'audit_log':
      return 'SZÁNDÉK: audit log. Hívd az audit_log_recent eszközt és a valós utolsó bejegyzéseket mutasd (titok nélkül); ne mondd üresnek, ha van bejegyzés.';
    case 'automations':
      return 'SZÁNDÉK: automatizmusok. Hívd az automations_list eszközt; csak a NovaSwarm saját ütemezéseit listázd, systemd timereket ne.';
    case 'plugins':
      return 'SZÁNDÉK: plugin/modul állapot. Hívd a plugins_status eszközt; ha 0 aktív, magyarázd el őszintén, miért.';
    case 'health_topic':
      return 'SZÁNDÉK: egészség/sport téma, NEM emlékeztető. Ne hozz létre emlékeztetőt/naptáreseményt, hacsak kifejezetten nem kéri időponttal.';
    case 'reminder':
      return 'SZÁNDÉK: emlékeztető kérése időponttal.';
    default:
      return '';
  }
}

/* ---------------- Translation (fix 24) ---------------- */

export const WEEKDAY_EN_HU: Record<string, string> = {
  monday: 'hétfő',
  tuesday: 'kedd',
  wednesday: 'szerda',
  thursday: 'csütörtök',
  friday: 'péntek',
  saturday: 'szombat',
  sunday: 'vasárnap',
};
export const WEEKDAY_HU_EN: Record<string, string> = Object.fromEntries(
  Object.entries(WEEKDAY_EN_HU).map(([en, hu]) => [hu, en[0].toUpperCase() + en.slice(1)])
);

const KNOWN_PHRASES: Array<{ re: RegExp; en: string; hu: string }> = [
  {
    re: /reggelre kész promptot kérek/i,
    en: "I'd like a prompt ready by morning.",
    hu: 'Reggelre kész promptot kérek.',
  },
  {
    re: /ready by morning/i,
    en: 'Ready by morning.',
    hu: 'Reggelre kész.',
  },
];

/** Extract the text to translate from common request shapes. */
export function extractTranslationSource(content: string): string | null {
  const raw = String(content || '').trim();
  const quoted = raw.match(/[„"«]([^„"»]{1,300})["»]/);
  if (quoted) return quoted[1].trim();
  const colon = raw.match(
    /(?:fordítsd?|fordítás|translate)(?:\s+(?:le|angolra|magyarra|németre))*\s*[:：]\s*(.+)$/i
  );
  if (colon) return colon[1].trim();
  const bare = raw.match(/(?:fordítsd?\s+(?:le\s+)?(?:angolra|magyarra)?\s+)(.+)$/i);
  if (bare && classifyIntent(raw) === 'translation') return bare[1].trim();
  return null;
}

/**
 * Deterministic translation for exact known cases (weekdays, known idioms).
 * Returns null when the LLM must translate — never guesses.
 */
export function deterministicTranslation(content: string): string | null {
  if (classifyIntent(content) !== 'translation') return null;
  const source = extractTranslationSource(content) || content;
  const s = source.trim().replace(/[.!?]+$/, '');
  const lower = s.toLowerCase();
  const wantsEnglish = /(angolra|english)/i.test(content);
  const wantsHungarian = /(magyarra|hungarian)/i.test(content);
  if (WEEKDAY_EN_HU[lower])
    return wantsEnglish && !wantsHungarian
      ? WEEKDAY_HU_EN[WEEKDAY_EN_HU[lower]]
      : WEEKDAY_EN_HU[lower];
  if (WEEKDAY_HU_EN[lower]) return wantsHungarian && !wantsEnglish ? lower : WEEKDAY_HU_EN[lower];
  const toEnglish = /(angolra|english)/i.test(content) || /[áéíóöőúüű]/i.test(source);
  for (const p of KNOWN_PHRASES) {
    if (p.re.test(source)) return toEnglish ? p.en : p.hu;
  }
  return null;
}

/** Post-process an LLM translation: fix known mistranslations, drop footer. */
export function fixTranslationOutput(output: string, sourcePrompt: string): string {
  let out = stripEngineeringFooter(String(output || '').trim(), sourcePrompt);
  const src = norm(extractTranslationSource(sourcePrompt) || sourcePrompt);
  if (/\bthursday\b/.test(src)) {
    out = out.replace(/keddreggel/gi, 'csütörtök').replace(/\bkedd(en|et|i)?\b/gi, 'csütörtök');
  }
  if (/reggelre kesz/.test(src)) {
    out = out.replace(/ready for breakfast/gi, 'ready by morning');
  }
  // Strip a leading "Fordítás:" label — only the translation itself.
  out = out.replace(/^\s*(fordítás|translation)\s*[:：]\s*/i, '');
  return out.trim();
}

/* ---------------- Refinement / quality retry (fix 10) ---------------- */

const STOPWORDS = new Set([
  'hogy',
  'mit',
  'milyen',
  'hogyan',
  'kerek',
  'kerem',
  'legyen',
  'roviden',
  'rovidebben',
  'es',
  'a',
  'az',
  'el',
  'meg',
  'is',
  'nem',
  'van',
  'volt',
]);

export function topicKeywords(text: string): string[] {
  return [
    ...new Set(
      norm(text)
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
    ),
  ];
}

/** True when a reply lost the original topic (refinement context loss). */
export function isOffTopicResponse(reply: string, originalPrompt: string): boolean {
  const clean = String(reply || '').trim();
  if (!clean) return true;
  const keywords = topicKeywords(originalPrompt);
  if (keywords.length === 0) return false;
  const replyNorm = norm(clean);
  const hits = keywords.filter((k) => replyNorm.includes(k.slice(0, Math.max(4, k.length - 2))));
  // Generic substitute offer instead of answering (observed failure mode).
  if (
    hits.length === 0 &&
    /(dokumentum.*osszefoglal|osszefoglalast keszitsek|segithetek.*masban|miben segithetek)/.test(
      replyNorm
    )
  ) {
    return true;
  }
  return keywords.length >= 3 && hits.length === 0 && clean.length < 400;
}

export function buildRefinementPrompt(params: {
  originalPrompt: string;
  previousReply?: string;
  toolObservations?: string;
  instruction?: string;
}): string {
  return [
    'Eredeti felhasználói kérés (MARADJ EBBEN A KONTEXTUSBAN, ugyanerre válaszolj):',
    params.originalPrompt,
    params.previousReply
      ? `\nElőző válasz (ezt finomítsd, ne térj el a témától):\n${params.previousReply.slice(0, 1500)}`
      : '',
    params.toolObservations || '',
    `[Finomítás]: ${params.instruction || 'Az előző válasz üres, ismétlődő, sablonos vagy nem a kérdésre felelt. Tartsd meg az eredeti kérdést és kontextust, csak a stílust/hosszt változtasd; adj érdemi, rövid, konkrét választ ugyanarra a kérdésre!'}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/* ---------------- Tool-call repair + honest errors (fix 26) ---------------- */

/** Repair common malformed JSON from LLM tool calls. Returns null if hopeless. */
export function repairToolCallJson(raw: string): Record<string, unknown> | null {
  let s = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  s = s.slice(start, end + 1);
  const attempts = [
    s,
    // trailing commas + single-quoted strings + unquoted keys
    s
      .replace(/,\s*([}\]])/g, '$1')
      .replace(/'([^'\\]*)'/g, '"$1"')
      .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":'),
  ];
  for (const attempt of attempts) {
    try {
      const parsed = JSON.parse(attempt) as Record<string, unknown>;
      const name = parsed.name ?? parsed.tool ?? parsed.toolName ?? parsed.function;
      if (typeof name !== 'string' || !name.trim()) continue;
      const argsRaw = parsed.args ?? parsed.arguments ?? parsed.parameters ?? parsed.params ?? {};
      const args =
        argsRaw && typeof argsRaw === 'object' && !Array.isArray(argsRaw)
          ? (argsRaw as Record<string, unknown>)
          : {};
      return { name: name.trim(), args };
    } catch {
      // try next repair level
    }
  }
  return null;
}

export function isTimeoutError(message: string): boolean {
  return /(timeout|timed out|időtúllépés|idotullepes|ETIMEDOUT|deadline exceeded)/i.test(
    String(message || '')
  );
}

/**
 * Honest, user-facing tool error: never raw provider JSON / stack / secrets.
 * Timeout => partial-result wording; auth/scope => re-authorization hint.
 */
export function formatHonestToolError(toolName: string, rawMessage: string): string {
  const msg = String(rawMessage || '');
  if (isTimeoutError(msg)) {
    return `A(z) ${toolName} eszköz időtúllépés miatt nem fejeződött be időben, ezért nincs teljes eredményem. Részleges eredményt nem tudok megbízhatóan adni; próbáld újra szűkebb kéréssel.`;
  }
  if (/\b403\b|insufficient.*(scope|permission)|permission denied|unauthorized|401\b/i.test(msg)) {
    return `A(z) ${toolName} eszköz jogosultság/scope hiányában elutasításra került. Valószínűleg újraengedélyezés szükséges a kapcsolódó fióknál; a nyers szolgáltatói hibát nem mutatom.`;
  }
  if (/ismeretlen eszköz|unknown tool/i.test(msg)) {
    return `Ismeretlen eszközt hívtam (${toolName}); javított formátummal újrapróbálom, ha lehetséges.`;
  }
  const cleaned = redactSecrets(msg)
    .replace(/\{[\s\S]*\}/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
  return `A(z) ${toolName} eszköz hibát jelzett${cleaned ? `: ${cleaned}` : ''}.`;
}

/* ---------------- Secrets redaction (fix 27) ---------------- */

export function redactSecrets(text: string): string {
  return String(text || '')
    .replace(
      /\b(token|api[_-]?key|secret|password|jelszó|jelszo|authorization|bearer)\b\s*[:=]?\s*[^\s,;]+/gi,
      '$1=[REDAKTÁLVA]'
    )
    .replace(
      /\b(sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{8,}|AIza[A-Za-z0-9_-]{8,})\b/g,
      '[REDAKTÁLVA]'
    )
    .replace(/\b[A-Fa-f0-9]{40,}\b/g, '[REDAKTÁLVA]');
}

/* ---------------- Real system status (fix 23) ---------------- */

export interface SystemMetrics {
  cpuModel: string;
  cpuCores: number;
  loadAvg1m: number;
  ramTotalMb: number;
  ramFreeMb: number;
  diskTotalGb: number | null;
  diskFreeGb: number | null;
  temperatureC: number | null;
  uptimeHours: number;
  hostname: string;
  platform: string;
}

export function readSystemMetrics(
  overrides: Partial<SystemMetrics> = {},
  diskPath = process.cwd()
): SystemMetrics {
  const cpus = os.cpus();
  let diskTotalGb: number | null = null;
  let diskFreeGb: number | null = null;
  try {
    const st = fs.statfsSync(diskPath);
    diskTotalGb = Math.round(((st.blocks * st.bsize) / 1e9) * 10) / 10;
    diskFreeGb = Math.round(((st.bavail * st.bsize) / 1e9) * 10) / 10;
  } catch {
    // leave null — reported honestly as not measurable
  }
  let temperatureC: number | null = null;
  try {
    const raw = fs.readFileSync('/sys/class/thermal/thermal_zone0/temp', 'utf8').trim();
    const milli = Number(raw);
    if (Number.isFinite(milli) && milli > 0) temperatureC = Math.round(milli / 100) / 10;
  } catch {
    // not a Pi / no thermal zone — honest null
  }
  return {
    cpuModel: cpus[0]?.model?.trim() || 'ismeretlen',
    cpuCores: cpus.length,
    loadAvg1m: Math.round(os.loadavg()[0] * 100) / 100,
    ramTotalMb: Math.round(os.totalmem() / 1048576),
    ramFreeMb: Math.round(os.freemem() / 1048576),
    diskTotalGb,
    diskFreeGb,
    temperatureC,
    uptimeHours: Math.round((os.uptime() / 3600) * 10) / 10,
    hostname: os.hostname(),
    platform: `${os.type()} ${os.release()} (${os.arch()})`,
    ...overrides,
  };
}

export function formatSystemStatus(m: SystemMetrics): string {
  const ramUsedMb = m.ramTotalMb - m.ramFreeMb;
  const ramPct = m.ramTotalMb > 0 ? Math.round((ramUsedMb / m.ramTotalMb) * 100) : 0;
  return [
    `Rendszerállapot (valós mérés, ${m.hostname}, ${m.platform}):`,
    `- CPU: ${m.cpuModel}, ${m.cpuCores} mag, 1 perces terhelésátlag: ${m.loadAvg1m}`,
    `- RAM: ${ramUsedMb} / ${m.ramTotalMb} MB használt (${ramPct}%), szabad: ${m.ramFreeMb} MB`,
    m.diskTotalGb !== null
      ? `- Lemez: ${m.diskFreeGb} GB szabad / ${m.diskTotalGb} GB összes`
      : '- Lemez: nem mérhető ezen a rendszeren',
    m.temperatureC !== null
      ? `- Hőmérséklet: ${m.temperatureC} °C`
      : '- Hőmérséklet: nem mérhető (nincs hőzóna-szenzor)',
    `- Üzemidő: ${m.uptimeHours} óra`,
  ].join('\n');
}

/* ---------------- Audit / automations / plugins (fix 27) ---------------- */

export interface AuditEntryLike {
  timestamp: string;
  type: string;
  sourceAgentName?: string;
  message: string;
}

export function formatAuditRecent(entries: AuditEntryLike[], limit = 10): string {
  const recent = entries.slice(-Math.max(1, limit));
  if (recent.length === 0) {
    return 'Az audit naplóban jelenleg nincs bejegyzés (sem az állapotban, sem az audit-chain fájlban).';
  }
  const lines = recent.map(
    (e) =>
      `- [${e.timestamp}] (${e.type}${e.sourceAgentName ? `, ${e.sourceAgentName}` : ''}) ${redactSecrets(e.message).slice(0, 120)}`
  );
  return `Audit log — utolsó ${recent.length} bejegyzés (titkok redaktálva):\n${lines.join('\n')}`;
}

/** Read the tail of audit-chain.jsonl without loading the whole file. */
export function readAuditChainTail(filePath: string, limit = 10): AuditEntryLike[] {
  try {
    const stat = fs.statSync(filePath);
    const tailBytes = Math.min(stat.size, 262_144);
    const fd = fs.openSync(filePath, 'r');
    try {
      const buf = Buffer.alloc(tailBytes);
      fs.readSync(fd, buf, 0, tailBytes, stat.size - tailBytes);
      const lines = buf.toString('utf8').split('\n').filter(Boolean);
      const entries: AuditEntryLike[] = [];
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line) as {
            entry?: AuditEntryLike;
          } & AuditEntryLike;
          const e = parsed.entry || parsed;
          if (e && e.timestamp && e.message) {
            entries.push({
              timestamp: String(e.timestamp),
              type: String(e.type || 'audit'),
              sourceAgentName: e.sourceAgentName,
              message: String(e.message),
            });
          }
        } catch {
          // skip partial first line / broken line
        }
      }
      return entries.slice(-Math.max(1, limit));
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return [];
  }
}

export interface AutomationLike {
  name: string;
  schedule: string;
  enabled: boolean;
  source: string;
}

export function formatAutomations(items: AutomationLike[]): string {
  if (items.length === 0) {
    return 'Nincs aktív NovaSwarm automatizmus/ütemezés beállítva. (Csak a NovaSwarm saját ütemezéseit listázom, systemd timereket nem.)';
  }
  const lines = items.map(
    (a) =>
      `- ${a.enabled ? 'AKTÍV' : 'kikapcsolva'} | ${a.name} | ${a.schedule} | forrás: ${a.source}`
  );
  return `NovaSwarm automatizmusok/ütemezések (${items.length} db, systemd timerek nélkül):\n${lines.join('\n')}`;
}

export interface PluginLike {
  name: string;
  enabled: boolean;
  approvalStatus?: string;
}

export function formatPluginsStatus(plugins: PluginLike[], pendingCount = 0): string {
  const active = plugins.filter((p) => p.enabled && p.approvalStatus !== 'rejected');
  if (plugins.length === 0) {
    return `Plugin állapot: 0 telepített plugin, 0 aktív${pendingCount ? `, ${pendingCount} jóváhagyásra vár` : ''}. Ez nem hiba: jelenleg nincs plugin telepítve/engedélyezve, a beépített eszközök ettől függetlenül működnek.`;
  }
  const lines = plugins.map(
    (p) =>
      `- ${p.name}: ${p.enabled ? 'aktív' : 'kikapcsolva'}${p.approvalStatus ? ` (${p.approvalStatus})` : ''}`
  );
  return `Plugin állapot: ${active.length} aktív / ${plugins.length} telepített${pendingCount ? `, ${pendingCount} jóváhagyásra vár` : ''}:\n${lines.join('\n')}`;
}

/* ---------------- Fast path (fix 29) ---------------- */

/** Intents answerable deterministically without LLM/delegation. */
export function isFastPathIntent(content: string): boolean {
  const intent = classifyIntent(content);
  if (['system_status', 'audit_log', 'automations', 'plugins'].includes(intent)) return true;
  if (intent === 'translation' && deterministicTranslation(content) !== null) return true;
  const q = norm(content);
  if (/(koltsegkeret|napi koltes|budget)/.test(q) && content.length <= 120) return true;
  return false;
}
