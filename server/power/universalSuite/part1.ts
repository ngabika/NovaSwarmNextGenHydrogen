import { execSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AgentBenchmarkRun,
  AutonomousMission,
  DailyJournalEntry,
  DynamicToolDef,
  FlashcardItem,
  ProviderId,
  ResearchReport,
  SavedApiRequest,
  SharedList,
  SubscriptionItem,
  WatchedPage,
} from '../../../shared/types';
import { ensureDailyObsidianNote, runSalienceDecayAndTiering } from '../../memory/vectorStore';
import {
  invokeWithFailover,
  resetProviderCooldowns,
  transcribeAudioBuffer,
  type RouterDependencies,
} from '../../providers/router';
import { validateSafeOutboundUrl } from '../../security/egressAndCrypto';
import { appendAuditLog, getState, updateState } from '../../state/store';
import { sendTelegramMessage } from '../../telegram/bot';
import { cleanHtmlToMarkdown, performWebSearch } from '../../web/searchAndBrowser';
import {
  budapestTodayIso,
  validateForecastDays,
  type ForecastDayEntry,
  type ForecastDaySlot,
} from '../../integrations/liveDataSuite';

const HU_DISTRICT_ALIASES: Record<
  string,
  { city: string; label: string; lat: number; lon: number }
> = {
  ujpest: { city: 'Budapest', label: 'Újpest (Budapest IV.)', lat: 47.5608, lon: 19.0897 },
  angyalfold: { city: 'Budapest', label: 'Angyalföld (Budapest XIII.)', lat: 47.5349, lon: 19.076 },
  zuglo: { city: 'Budapest', label: 'Zugló (Budapest XIV.)', lat: 47.515, lon: 19.104 },
  kobanya: { city: 'Budapest', label: 'Kőbánya (Budapest X.)', lat: 47.484, lon: 19.146 },
  kispest: { city: 'Budapest', label: 'Kispest (Budapest XIX.)', lat: 47.454, lon: 19.14 },
  csepel: { city: 'Budapest', label: 'Csepel (Budapest XXI.)', lat: 47.428, lon: 19.066 },
  obuda: { city: 'Budapest', label: 'Óbuda (Budapest III.)', lat: 47.539, lon: 19.035 },
  bekasmegyer: { city: 'Budapest', label: 'Békásmegyer (Budapest III.)', lat: 47.596, lon: 19.05 },
  budafok: { city: 'Budapest', label: 'Budafok (Budapest XXII.)', lat: 47.426, lon: 19.036 },
  pestszentlorinc: {
    city: 'Budapest',
    label: 'Pestszentlőrinc (Budapest XVIII.)',
    lat: 47.441,
    lon: 19.177,
  },
  rakospalota: {
    city: 'Budapest',
    label: 'Rákospalota (Budapest XV.)',
    lat: 47.562,
    lon: 19.118,
  },
  rakosmente: {
    city: 'Budapest',
    label: 'Rákosmente (Budapest XVII.)',
    lat: 47.479,
    lon: 19.256,
  },
  soroksar: { city: 'Budapest', label: 'Soroksár (Budapest XXIII.)', lat: 47.398, lon: 19.11 },
  pestszenterzsebet: {
    city: 'Budapest',
    label: 'Pestszenterzsébet (Budapest XX.)',
    lat: 47.434,
    lon: 19.114,
  },
  ferencvaros: {
    city: 'Budapest',
    label: 'Ferencváros (Budapest IX.)',
    lat: 47.479,
    lon: 19.071,
  },
  jozsefvaros: {
    city: 'Budapest',
    label: 'Józsefváros (Budapest VIII.)',
    lat: 47.493,
    lon: 19.077,
  },
  erzsebetvaros: {
    city: 'Budapest',
    label: 'Erzsébetváros (Budapest VII.)',
    lat: 47.501,
    lon: 19.073,
  },
  terezvaros: { city: 'Budapest', label: 'Terézváros (Budapest VI.)', lat: 47.505, lon: 19.061 },
  belvaros: { city: 'Budapest', label: 'Belváros (Budapest V.)', lat: 47.496, lon: 19.051 },
  budapest: { city: 'Budapest', label: 'Budapest, Magyarország', lat: 47.4979, lon: 19.0402 },
};

function normalizeWeatherPlaceKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[,.-]+/g, ' ')
    .replace(/\b(budapest|kerulet|ker|hu|magyarorszag|hungary)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function wmoWeatherCodeToHu(code: number): string {
  return code === 0
    ? 'Derült'
    : code <= 3
      ? 'Részben felhős'
      : code <= 48
        ? 'Ködös'
        : code <= 67
          ? 'Esős'
          : code <= 77
            ? 'Havas'
            : 'Zivataros / záporos';
}

/** Ú59: Zero-key Live Weather (Open-Meteo + HU district aliases + wttr.in fallback) */
export interface WeatherResult {
  ok: boolean;
  location: string;
  temperatureC?: number;
  windKmh?: number;
  weatherCode?: number;
  condition?: string;
  dailyMinC?: number;
  dailyMaxC?: number;
  /** Ma/holnap/holnapután dátumvalidált előrejelzés; hiányzó nap available=false. */
  forecast?: ForecastDaySlot[];
  /** Őszinte jelzés, ha valamelyik napra nincs előrejelzés. */
  forecastNote?: string;
  source?: 'open-meteo' | 'wttr.in';
  error?: string;
}

export async function fetchOpenMeteoWeather(
  location?: string,
  fetchImpl: typeof fetch = fetch
): Promise<WeatherResult> {
  const city = (location || getState().settings.weatherLocation || 'Budapest').trim();
  const normalizedKey = normalizeWeatherPlaceKey(city);
  const alias = HU_DISTRICT_ALIASES[normalizedKey] || HU_DISTRICT_ALIASES[city.toLowerCase()];

  let resolvedPlace: {
    name: string;
    country?: string;
    latitude: number;
    longitude: number;
  } | null = alias
    ? {
        name: alias.label,
        country: undefined,
        latitude: alias.lat,
        longitude: alias.lon,
      }
    : null;

  const tryOpenMeteoGeocode = async (query: string) => {
    const geoRes = await fetchImpl(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=3&language=hu&format=json`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!geoRes.ok) throw new Error(`Geocoding HTTP ${geoRes.status}`);
    const geo = (await geoRes.json()) as {
      results?: Array<{ name: string; country?: string; latitude: number; longitude: number }>;
    };
    return (
      geo.results?.find((r) => /magyar|hungary/i.test(String(r.country || ''))) ||
      geo.results?.[0] ||
      null
    );
  };

  /** Alternatív forrás (wttr.in): aktuális adat + 3 napos előrejelzés dátummal. */
  const tryWttr = async (): Promise<WeatherResult> => {
    const wttrQuery = alias ? `${city}, Budapest` : city;
    const wttrRes = await fetchImpl(`https://wttr.in/${encodeURIComponent(wttrQuery)}?format=j1`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!wttrRes.ok) throw new Error(`wttr.in HTTP ${wttrRes.status}`);
    const data = (await wttrRes.json()) as {
      current_condition?: Array<{
        temp_C?: string;
        windspeedKmph?: string;
        weatherDesc?: Array<{ value?: string }>;
        localObsDateTime?: string;
      }>;
      weather?: Array<{
        date?: string;
        mintempC?: string;
        maxtempC?: string;
        hourly?: Array<{ weatherDesc?: Array<{ value?: string }> }>;
      }>;
      nearest_area?: Array<{ areaName?: Array<{ value?: string }> }>;
    };
    const cur = data.current_condition?.[0];
    if (!cur) throw new Error('wttr.in üres válasz');
    const entries: ForecastDayEntry[] = (data.weather || [])
      .filter((d) => typeof d.date === 'string' && d.date.length === 10)
      .map((d) => ({
        date: d.date as string,
        minC: d.mintempC !== undefined ? Number(d.mintempC) : undefined,
        maxC: d.maxtempC !== undefined ? Number(d.maxtempC) : undefined,
        condition: d.hourly?.[4]?.weatherDesc?.[0]?.value || d.hourly?.[0]?.weatherDesc?.[0]?.value,
      }));
    const todayIso = cur.localObsDateTime?.slice(0, 10) || budapestTodayIso();
    const forecast = validateForecastDays(entries, todayIso);
    const todaySlot = forecast[0];
    const areaName = alias?.label || data.nearest_area?.[0]?.areaName?.[0]?.value || city;
    return {
      ok: true,
      location: areaName,
      temperatureC: cur.temp_C !== undefined ? Number(cur.temp_C) : undefined,
      windKmh: cur.windspeedKmph !== undefined ? Number(cur.windspeedKmph) : undefined,
      condition: cur.weatherDesc?.[0]?.value || 'Ismeretlen',
      dailyMinC: todaySlot?.available ? todaySlot.minC : undefined,
      dailyMaxC: todaySlot?.available ? todaySlot.maxC : undefined,
      forecast,
      forecastNote: forecast.every((f) => f.available)
        ? undefined
        : 'Egyes napokra az alternatív forrás sem adott előrejelzést.',
      source: 'wttr.in',
    };
  };

  let lastErr = '';
  try {
    if (!resolvedPlace) {
      resolvedPlace = await tryOpenMeteoGeocode(city);
    }
    if (!resolvedPlace && city.includes(',')) {
      resolvedPlace = await tryOpenMeteoGeocode(city.split(',')[0].trim());
    }
    if (!resolvedPlace) {
      throw new Error(`Település nem található az Open-Meteo keresésben: ${city}`);
    }

    const wRes = await fetchImpl(
      `https://api.open-meteo.com/v1/forecast?latitude=${resolvedPlace.latitude}&longitude=${resolvedPlace.longitude}&current=temperature_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!wRes.ok) throw new Error(`Forecast HTTP ${wRes.status}`);
    const w = (await wRes.json()) as {
      current?: {
        time?: string;
        temperature_2m?: number;
        wind_speed_10m?: number;
        weather_code?: number;
      };
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_min?: number[];
        temperature_2m_max?: number[];
      };
    };
    const code = w.current?.weather_code ?? 0;
    const entries: ForecastDayEntry[] = (w.daily?.time || []).map((date, i) => ({
      date,
      minC: w.daily?.temperature_2m_min?.[i],
      maxC: w.daily?.temperature_2m_max?.[i],
      condition:
        w.daily?.weather_code?.[i] !== undefined
          ? wmoWeatherCodeToHu(w.daily.weather_code[i])
          : undefined,
    }));
    // A "ma" horgonya a forrás saját aktuális ideje; dátumeltérésnél a
    // validálás nem címkézi át az adatot másik napra.
    const todayIso = w.current?.time?.slice(0, 10) || budapestTodayIso();
    let forecast = validateForecastDays(entries, todayIso);
    let forecastNote: string | undefined;

    if (!forecast.every((f) => f.available)) {
      // Elsődleges forrás nem ad teljes előrejelzést: alternatív forrás.
      try {
        const alt = await tryWttr();
        if (alt.forecast) {
          forecast = forecast.map((slot) =>
            slot.available
              ? slot
              : alt.forecast?.find((a) => a.date === slot.date && a.available) || slot
          );
        }
      } catch {
        // marad az elsődleges részleges előrejelzés, őszinte jelzéssel
      }
      if (!forecast.every((f) => f.available)) {
        forecastNote =
          'Egyes napokra egyik forrás sem adott előrejelzést; mai adatot nem adok vissza jövőbeli dátummal.';
      }
    }

    const todaySlot = forecast[0];
    return {
      ok: true,
      location: `${resolvedPlace.name}${resolvedPlace.country ? `, ${resolvedPlace.country}` : ''}`,
      temperatureC: w.current?.temperature_2m,
      windKmh: w.current?.wind_speed_10m,
      weatherCode: code,
      condition: wmoWeatherCodeToHu(code),
      dailyMinC: todaySlot?.available ? todaySlot.minC : undefined,
      dailyMaxC: todaySlot?.available ? todaySlot.maxC : undefined,
      forecast,
      forecastNote,
      source: 'open-meteo',
    };
  } catch (err) {
    lastErr = err instanceof Error ? err.message : String(err);
  }

  // Fallback source: wttr.in JSON API
  try {
    return await tryWttr();
  } catch (fallbackErr) {
    const fbMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
    return {
      ok: false,
      location: city,
      error: `Időjárás lekérdezés sikertelen (${lastErr}; alternatív wttr.in: ${fbMsg})`,
    };
  }
}

/** Ú31: Deep Multi-Source Web Research Mode */
export async function runDeepResearch(
  query: string,
  routerDeps?: RouterDependencies,
  fetchImpl: typeof fetch = fetch
): Promise<ResearchReport> {
  const cleanQ = query.trim();
  if (!cleanQ) throw new Error('Kutatási kérdés kötelező.');

  const subQueries = [
    cleanQ,
    `${cleanQ} technical overview architecture`,
    `${cleanQ} best practices benchmarks 2026`,
  ];

  const searchSets = await Promise.all(subQueries.map((q) => performWebSearch(q, 4, fetchImpl)));
  const seenUrls = new Set<string>();
  const sources: Array<{ title: string; url: string; snippet: string }> = [];

  for (const s of searchSets) {
    for (const r of s.results) {
      if (r.url && !seenUrls.has(r.url)) {
        seenUrls.add(r.url);
        sources.push({ title: r.title, url: r.url, snippet: r.snippet });
      }
    }
  }

  const fetchedExcerpts: string[] = [];
  for (const src of sources.slice(0, 4)) {
    try {
      const res = await fetchImpl(src.url, { signal: AbortSignal.timeout(5500) });
      if (res.ok) {
        const html = await res.text();
        const parsed = cleanHtmlToMarkdown(html, src.url);
        fetchedExcerpts.push(`### ${src.title}\nURL: ${src.url}\n${parsed.text.slice(0, 1200)}`);
      }
    } catch {
      fetchedExcerpts.push(`### ${src.title}\nURL: ${src.url}\n${src.snippet}`);
    }
  }

  let summaryMarkdown = '';
  const evidence =
    fetchedExcerpts.join('\n\n') ||
    sources.map((s) => `- ${s.title} (${s.url}): ${s.snippet}`).join('\n');

  try {
    const aiRes = await invokeWithFailover(
      {
        complexity: 'complex',
        preset: 'deep',
        prompt: `Készíts átfogó, hivatkozásokkal ellátott magyar nyelvű Markdown kutatási jelentést az alábbi témában:\nKérdés: ${cleanQ}\n\nÖsszegyűjtött forrásanyagok:\n${evidence || 'Nem érkezett külső webes forrás.'}`,
      },
      routerDeps
    );
    summaryMarkdown = aiRes.text;
  } catch (err) {
    summaryMarkdown = `## Kutatási Összefoglaló: ${cleanQ}\n\nForrások (${sources.length} találat):\n${sources
      .map((s, idx) => `${idx + 1}. [${s.title}](${s.url}) — ${s.snippet}`)
      .join(
        '\n'
      )}\n\n*(AI szintézis jelenleg nem futott le: ${err instanceof Error ? err.message : String(err)})*`;
  }

  const report: ResearchReport = {
    id: `res-${crypto.randomUUID().slice(0, 8)}`,
    query: cleanQ,
    subQueries,
    summaryMarkdown,
    sources: sources.slice(0, 10).map((s) => ({ title: s.title, url: s.url })),
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.researchReports.unshift(report);
    s.researchReports = s.researchReports.slice(0, 30);
  });

  appendAuditLog({
    type: 'action',
    sourceAgentId: 'deep-research',
    sourceAgentName: 'Mélykutatás Motor',
    message: `Mélykutatás kész: "${cleanQ}" (${report.sources.length} forrás)`,
    verifiedExecution: true,
  });

  return report;
}

/** Ú32: Built-in REST / GraphQL API Studio */
export async function executeApiStudioRequest(
  req: {
    id?: string;
    name: string;
    method: SavedApiRequest['method'];
    url: string;
    headersJson?: string;
    body?: string;
    save?: boolean;
  },
  fetchImpl: typeof fetch = fetch
): Promise<{
  status: number;
  latencyMs: number;
  responseHeaders: Record<string, string>;
  responseBody: string;
  saved?: SavedApiRequest;
}> {
  const url = req.url.trim();
  if (!/^https?:\/\//i.test(url)) throw new Error('Érvényes http:// vagy https:// URL szükséges.');
  const urlCheck = validateSafeOutboundUrl(url);
  if (!urlCheck.ok) throw new Error(urlCheck.reason || 'Tiltott célpont URL (SSRF védelem).');

  let parsedHeaders: Record<string, string> = {};
  if (req.headersJson?.trim()) {
    parsedHeaders = JSON.parse(req.headersJson) as Record<string, string>;
  }

  const t0 = Date.now();
  const res = await fetchImpl(url, {
    method: req.method,
    headers: parsedHeaders,
    body: req.method !== 'GET' && req.body?.trim() ? req.body : undefined,
    signal: AbortSignal.timeout(12000),
  });
  const latencyMs = Date.now() - t0;
  const responseBody = (await res.text()).slice(0, 20000);
  const responseHeaders: Record<string, string> = {};
  res.headers.forEach((val, key) => {
    responseHeaders[key] = val;
  });

  let saved: SavedApiRequest | undefined;
  if (req.save !== false) {
    const now = new Date().toISOString();
    updateState((s) => {
      const existing = req.id ? s.savedApiRequests.find((r) => r.id === req.id) : undefined;
      if (existing) {
        existing.name = req.name.trim() || existing.name;
        existing.method = req.method;
        existing.url = url;
        existing.headersJson = req.headersJson || '{}';
        existing.body = req.body || '';
        existing.lastStatus = res.status;
        existing.lastLatencyMs = latencyMs;
        existing.lastResponse = responseBody.slice(0, 4000);
        existing.updatedAt = now;
        saved = existing;
      } else {
        saved = {
          id: `api-${crypto.randomUUID().slice(0, 8)}`,
          name: req.name.trim() || `${req.method} ${url.slice(0, 40)}`,
          method: req.method,
          url,
          headersJson: req.headersJson || '{}',
          body: req.body || '',
          lastStatus: res.status,
          lastLatencyMs: latencyMs,
          lastResponse: responseBody.slice(0, 4000),
          updatedAt: now,
        };
        s.savedApiRequests.unshift(saved);
        s.savedApiRequests = s.savedApiRequests.slice(0, 40);
      }
    });
  }

  return { status: res.status, latencyMs, responseHeaders, responseBody, saved };
}

/** Ú34: Side-by-Side Line Diff & AI Comparison */
export interface DiffLine {
  type: 'same' | 'added' | 'removed';
  lineA: number | null;
  lineB: number | null;
  text: string;
}

export function computeSideBySideDiff(
  textA: string,
  textB: string
): {
  lines: DiffLine[];
  addedCount: number;
  removedCount: number;
  unchangedCount: number;
} {
  const a = textA.split('\n');
  const b = textB.split('\n');
  const m = a.length;
  const n = b.length;

  // Bounded LCS DP matrix (fallback to direct line compare if huge)
  if (m * n > 250000) {
    const maxLen = Math.max(m, n);
    const lines: DiffLine[] = [];
    let addedCount = 0;
    let removedCount = 0;
    let unchangedCount = 0;
    for (let i = 0; i < maxLen; i++) {
      if (a[i] === b[i]) {
        lines.push({ type: 'same', lineA: i + 1, lineB: i + 1, text: a[i] ?? '' });
        unchangedCount++;
      } else {
        if (i < m) {
          lines.push({ type: 'removed', lineA: i + 1, lineB: null, text: a[i] });
          removedCount++;
        }
        if (i < n) {
          lines.push({ type: 'added', lineA: null, lineB: i + 1, text: b[i] });
          addedCount++;
        }
      }
    }
    return { lines, addedCount, removedCount, unchangedCount };
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let addedCount = 0;
  let removedCount = 0;
  let unchangedCount = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ type: 'same', lineA: i + 1, lineB: j + 1, text: a[i] });
      unchangedCount++;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'removed', lineA: i + 1, lineB: null, text: a[i] });
      removedCount++;
      i++;
    } else {
      lines.push({ type: 'added', lineA: null, lineB: j + 1, text: b[j] });
      addedCount++;
      j++;
    }
  }
  while (i < m) {
    lines.push({ type: 'removed', lineA: i + 1, lineB: null, text: a[i] });
    removedCount++;
    i++;
  }
  while (j < n) {
    lines.push({ type: 'added', lineA: null, lineB: j + 1, text: b[j] });
    addedCount++;
    j++;
  }

  return { lines, addedCount, removedCount, unchangedCount };
}

export async function aiCompareTexts(
  textA: string,
  textB: string,
  routerDeps?: RouterDependencies
): Promise<string> {
  const diff = computeSideBySideDiff(textA, textB);
  const patchSnippet = diff.lines
    .filter((l) => l.type !== 'same')
    .slice(0, 80)
    .map((l) => `${l.type === 'added' ? '+' : '-'} ${l.text}`)
    .join('\n');

  const res = await invokeWithFailover(
    {
      complexity: 'simple',
      prompt: `Foglald össze röviden és pontosan a két verzió közötti szemantikai különbségeket (+${diff.addedCount} / -${diff.removedCount} sor):\n\n${patchSnippet || 'A két szöveg megegyezik.'}`,
    },
    routerDeps
  );
  return res.text;
}

/** Ú35: Automated Git Diff / GitHub PR Code Reviewer */
export async function reviewGitDiffOrPr(
  target?: string,
  routerDeps?: RouterDependencies,
  fetchImpl: typeof fetch = fetch
): Promise<{ diffPreview: string; reviewMarkdown: string }> {
  let diffText = '';
  const cleanTarget = (target || '').trim();

  if (/github\.com\/[^/]+\/[^/]+\/pull\/\d+/i.test(cleanTarget)) {
    const match = cleanTarget.match(/github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)/i);
    if (match) {
      const apiUrl = `https://api.github.com/repos/${match[1]}/pulls/${match[2]}`;
      const res = await fetchImpl(apiUrl, {
        headers: {
          Accept: 'application/vnd.github.v3.diff',
          'User-Agent': 'NovaSwarm-CodeReviewer',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`GitHub PR diff lekérés hiba: HTTP ${res.status}`);
      diffText = (await res.text()).slice(0, 12000);
    }
  } else if (cleanTarget.startsWith('diff ') || cleanTarget.includes('@@')) {
    diffText = cleanTarget.slice(0, 12000);
  } else if (fs.existsSync(path.join(process.cwd(), '.git'))) {
    try {
      diffText = execSync('git diff HEAD~1..HEAD || git diff', {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: 6000,
      }).slice(0, 12000);
    } catch {
      diffText = '';
    }
  }

  if (!diffText.trim()) {
    throw new Error(
      'Nincs elemezhető git diff (adj meg kézi diff-et, GitHub PR URL-t, vagy legyen helyi .git előzmény).'
    );
  }

  const ai = await invokeWithFailover(
    {
      complexity: 'complex',
      preset: 'deep',
      prompt: `Végezz szigorú senior mérnöki Code Review-t az alábbi diff-en (biztonsági rések, memóriaszivárgás, típus-hibák, edge case-ek magyarul):\n\n${diffText}`,
    },
    routerDeps
  );

  return { diffPreview: diffText.slice(0, 4000), reviewMarkdown: ai.text };
}

/** Ú36: Web Page Change Watchdog */
export async function checkWatchedPages(fetchImpl: typeof fetch = fetch): Promise<WatchedPage[]> {
  const pages = [...getState().watchedPages];
  for (const page of pages) {
    try {
      const res = await fetchImpl(page.url, {
        headers: { 'User-Agent': 'NovaSwarm-Watchdog/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const cleaned = cleanHtmlToMarkdown(html, page.url).text;
      const hash = crypto.createHash('sha256').update(cleaned).digest('hex');
      const changed = Boolean(page.lastHash && page.lastHash !== hash);

      updateState((s) => {
        const ref = s.watchedPages.find((p) => p.id === page.id);
        if (!ref) return;
        ref.lastCheckedAt = new Date().toISOString();
        ref.lastError = undefined;
        ref.lastExcerpt = cleaned.slice(0, 260);
        if (changed) {
          ref.changeCount += 1;
          ref.lastChangedAt = ref.lastCheckedAt;
        }
        ref.lastHash = hash;
      });

      if (changed) {
        appendAuditLog({
          type: 'uptime',
          sourceAgentId: 'page-watchdog',
          sourceAgentName: 'Oldalfigyelő',
          message: `Tartalomváltozás észlelve: ${page.name} (${page.url})`,
          verifiedExecution: true,
        });
        void sendTelegramMessage(
          `Weboldal változás észlelve: ${page.name}\n${page.url}\nKivonat: ${cleaned.slice(0, 180)}`
        );
      }
    } catch (err) {
      updateState((s) => {
        const ref = s.watchedPages.find((p) => p.id === page.id);
        if (ref) {
          ref.lastCheckedAt = new Date().toISOString();
          ref.lastError = err instanceof Error ? err.message : String(err);
        }
      });
    }
  }
  return getState().watchedPages;
}

/** Ú43: Podcast / Audio Chapterizer & Summarizer */
export async function chapterizeAudioBase64(params: {
  mimeType: string;
  dataBase64: string;
  title?: string;
  saveToVault?: boolean;
}): Promise<{
  transcript: string;
  engine: string;
  summaryMarkdown: string;
  obsidianPath?: string;
}> {
  const stt = await transcribeAudioBuffer({
    mimeType: params.mimeType,
    dataBase64: params.dataBase64,
  });
  let summaryMarkdown = '';
  try {
    const ai = await invokeWithFailover({
      complexity: 'simple',
      prompt: `Készíts témakörökre (fejezetekre) bontott összefoglalót és kulcspontokat magyarul az alábbi hangátiratból:\n\n${stt.text.slice(0, 8000)}`,
    });
    summaryMarkdown = ai.text;
  } catch {
    summaryMarkdown = `### Nyers Átirat (${stt.engine})\n\n${stt.text}`;
  }

  let obsidianPath: string | undefined;
  if (params.saveToVault) {
    const note = ensureDailyObsidianNote(
      new Date().toISOString().slice(0, 10),
      `## Hangjegyzet: ${params.title || 'Átirat'}\n\n${summaryMarkdown}`
    );
    obsidianPath = note.path;
  }

  return { transcript: stt.text, engine: stt.engine, summaryMarkdown, obsidianPath };
}
