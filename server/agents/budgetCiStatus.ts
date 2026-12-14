import { tagUntrustedContent } from '../security/totalAutonomy';

/**
 * Deterministic budget / GitHub CI status answers.
 *
 * Both tools exist so the agent never has to guess these numbers: budget
 * always reads the current settings values (USD only, never an invented
 * euro conversion), and CI always queries the single configured repository
 * (settings.otaRepoSlug) with a fresh GitHub API call.
 */

export interface BudgetSettingsLike {
  dailySpendUsd?: number;
  dailyCostLimitUsd?: number;
  dailyCostLimitEnabled?: boolean;
  dailySpendDate?: string;
  ollamaOnlyMode?: boolean;
}

export function formatBudgetStatus(settings: BudgetSettingsLike): string {
  const spend = Number(settings.dailySpendUsd || 0);
  const limit = Number(settings.dailyCostLimitUsd || 0);
  const remaining = Math.max(0, limit - spend);
  const pct = limit > 0 ? Math.round((spend / limit) * 100) : 0;
  const nearLimit = limit > 0 && spend / limit >= 0.85;
  return [
    `Mai költés: $${spend.toFixed(4)} USD`,
    `Napi AI költés: $${spend.toFixed(4)}`,
    `Napi költségkeret: $${limit.toFixed(2)} USD (${settings.dailyCostLimitEnabled ? 'aktív' : 'kikapcsolva'})`,
    `Hátralévő keret: $${remaining.toFixed(4)} USD (${pct}% felhasználva)`,
    'Mértékegység: USD (dollár). Eurós érték nincs — ne számolj át kitalált árfolyammal, és párhuzamos kérdésben is csak ezeket a számokat használd.',
    `Dátum: ${settings.dailySpendDate || new Date().toISOString().slice(0, 10)}`,
    settings.ollamaOnlyMode ? 'Mód: csak lokális Ollama.' : '',
    nearLimit
      ? 'FIGYELEM: a napi költés elérte vagy megközelítette a keretet (≥85%). Telegram figyelmeztetés bekapcsolva.'
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function normalizeRepoSlug(value: string | null | undefined): string {
  return String(value || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');
}

export function isValidRepoSlug(value: string): boolean {
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
}

/**
 * The one and only repository github_ci_status may query. There is no
 * fallback guess: an empty/invalid configuration is reported honestly.
 */
export function resolveConfiguredCiRepo(settings: {
  otaRepoSlug?: string;
}): { ok: true; repo: string } | { ok: false; observation: string } {
  const repo = normalizeRepoSlug(settings.otaRepoSlug);
  if (!repo || !isValidRepoSlug(repo)) {
    return {
      ok: false,
      observation: repo
        ? `A konfigurált GitHub repó (otaRepoSlug: "${repo}") formátuma érvénytelen, ezért nem kérdezek le másik, kitalált repót. Javítsd a Beállításokban owner/repo formátumra.`
        : 'Nincs konfigurált GitHub repó (otaRepoSlug üres), ezért nem találgatok másik repót. Állítsd be a Beállításokban owner/repo formátumban.',
    };
  }
  return { ok: true, repo };
}

interface WorkflowRun {
  name?: string;
  head_branch?: string;
  head_sha?: string;
  status?: string;
  conclusion?: string | null;
  created_at?: string;
  html_url?: string;
}

export async function fetchGithubCiStatus(params: {
  repo: string;
  limit?: number;
  token?: string;
  fetchImpl: typeof fetch;
  now?: Date;
}): Promise<{ ok: boolean; observation: string; preview: string }> {
  const repo = normalizeRepoSlug(params.repo);
  const limit = Math.min(10, Math.max(1, Number(params.limit || 5)));
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'NovaSwarm-CI-Check',
    'Cache-Control': 'no-cache',
  };
  if (params.token?.trim()) headers.Authorization = `Bearer ${params.token.trim()}`;

  const runsUrl = `https://api.github.com/repos/${repo}/actions/runs?per_page=${limit}`;
  const commitsUrl = `https://api.github.com/repos/${repo}/commits?per_page=1`;

  let runsRes: Response;
  let commitsRes: Response | null = null;
  try {
    [runsRes, commitsRes] = await Promise.all([
      params.fetchImpl(runsUrl, { method: 'GET', headers }),
      params.fetchImpl(commitsUrl, { method: 'GET', headers }).catch(() => null),
    ]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      preview: 'GitHub API elérhetetlen',
      observation:
        `GitHub CI lekérdezés sikertelen a konfigurált repóra (${repo}): a GitHub API nem érhető el (${msg.slice(0, 160)}). ` +
        'Nem próbálok másik repót, és nincs friss CI adatom — ezt jelezd őszintén, ne találj ki futást.',
    };
  }

  if (!runsRes.ok) {
    return {
      ok: false,
      preview: `GitHub HTTP ${runsRes.status}`,
      observation:
        `GitHub CI lekérdezés sikertelen a konfigurált repóra (${repo}, HTTP ${runsRes.status}). ` +
        'Nem próbálok másik, kitalált repót, és nincs friss CI adatom — ezt jelezd őszintén, ne találj ki futást vagy commitot.',
    };
  }

  const data = (await runsRes.json()) as { workflow_runs?: WorkflowRun[] };
  const runs = data.workflow_runs || [];

  let latestSha = '';
  let latestCommitDate = '';
  if (commitsRes?.ok) {
    const commits = (await commitsRes.json().catch(() => [])) as Array<{
      sha?: string;
      commit?: { committer?: { date?: string }; author?: { date?: string } };
    }>;
    latestSha = String(commits?.[0]?.sha || '');
    latestCommitDate =
      commits?.[0]?.commit?.committer?.date || commits?.[0]?.commit?.author?.date || '';
  }

  const queriedAt = (params.now || new Date()).toISOString();
  const headerLines = [
    `Repo: ${repo} (konfigurált otaRepoSlug, friss GitHub API lekérdezés: ${queriedAt})`,
  ];
  if (latestSha) {
    headerLines.push(
      `Legújabb commit: ${latestSha.slice(0, 7)}${latestCommitDate ? ` (${latestCommitDate})` : ''}`
    );
    if (!runs.some((r) => r.head_sha === latestSha)) {
      headerLines.push(
        `⚠️ A legújabb commitra (${latestSha.slice(0, 7)}) még nincs CI futás — az alábbi legutóbbi futás egy korábbi commitra vonatkozik, nem a legújabbra.`
      );
    }
  } else {
    headerLines.push(
      'A legújabb commitot most nem sikerült lekérni, ezért nem tudom ellenőrizni, hogy a legutóbbi futás arra vonatkozik-e.'
    );
  }

  if (runs.length === 0) {
    return {
      ok: true,
      preview: '0 futás',
      observation: tagUntrustedContent(
        'github-ci',
        `${headerLines.join('\n')}\nNincs elérhető GitHub Actions futás a(z) ${repo} repóban.`
      ),
    };
  }

  const lines = runs.map((r) => {
    const sha = String(r.head_sha || '').slice(0, 7);
    const icon =
      r.conclusion === 'success'
        ? '✅ ZÖLD'
        : r.conclusion === 'failure'
          ? '❌ PIROS'
          : r.status !== 'completed'
            ? `⏳ ${r.status || 'fut'}`
            : `⚠️ ${r.conclusion || r.status || 'ismeretlen'}`;
    return `- ${icon} | ${r.name || 'workflow'} | ${r.head_branch || '?'}@${sha} | futás időpontja: ${r.created_at || '?'} | ${r.html_url || ''}`;
  });

  return {
    ok: true,
    preview: `${runs.length} futás (${runs[0]?.conclusion || runs[0]?.status || '?'})`,
    observation: tagUntrustedContent('github-ci', `${headerLines.join('\n')}\n${lines.join('\n')}`),
  };
}
