import crypto from 'node:crypto';
import { safeFetch } from '../security/safeFetch';
import { isSystemLockedDown } from '../security/totalAutonomy';
import { appendAuditLog } from '../state/store';
import { detectHeadlessBrowserBinary } from '../web/searchAndBrowser';

export type BrowserActionKind =
  | 'navigate'
  | 'back'
  | 'forward'
  | 'reload'
  | 'click'
  | 'type'
  | 'submit'
  | 'extract'
  | 'wait'
  | 'takeover'
  | 'release';

export interface BrowserInteractiveElement {
  id: string;
  tag: 'a' | 'button' | 'input' | 'textarea' | 'select';
  selector: string;
  label: string;
  href?: string;
  inputType?: string;
  name?: string;
  value?: string;
  sensitive?: boolean;
}

export interface BrowserActionLogEntry {
  id: string;
  timestamp: string;
  tabId: string;
  action: BrowserActionKind;
  target?: string;
  status: 'ok' | 'paused_for_approval' | 'paused_human_control' | 'error';
  message: string;
}

export interface BrowserSentinelApproval {
  id: string;
  tabId: string;
  action: BrowserActionKind;
  targetUrl: string;
  selector?: string;
  summary: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  resolvedAt?: string;
}

export interface BrowserTabState {
  id: string;
  title: string;
  url: string;
  history: string[];
  historyIndex: number;
  status: 'idle' | 'loading' | 'ready' | 'paused_human' | 'paused_approval' | 'error';
  humanControlActive: boolean;
  lastHtmlSnippet: string;
  textPreview: string;
  elements: BrowserInteractiveElement[];
  formValues: Record<string, string>;
  lastError: string | null;
  updatedAt: string;
}

export interface BrowserSessionState {
  id: string;
  activeTabId: string;
  tabs: BrowserTabState[];
  actionLog: BrowserActionLogEntry[];
  pendingApprovals: BrowserSentinelApproval[];
  headlessBinary: string | null;
  mode: 'safe_fetch_dom' | 'headless_chromium';
  updatedAt: string;
}

export interface BrowserPlanStep {
  action: BrowserActionKind;
  url?: string;
  selector?: string;
  value?: string;
  description?: string;
}

const MAX_ACTION_LOG = 100;
const MAX_TABS = 12;
const MAX_ELEMENTS = 60;
const MAX_TEXT_PREVIEW = 3500;
const MAX_HTML_SNIPPET = 4000;

const SENSITIVE_KEYWORDS = [
  'checkout',
  'purchase',
  'payment',
  'pay',
  'order',
  'buy',
  'vasarlas',
  'fizetes',
  'megrendeles',
  'delete',
  'torles',
  'send',
  'kuldes',
  'transfer',
  'utalas',
  'password',
  'jelszo',
  'credit',
  'card',
  'kartya',
];

let defaultSession: BrowserSessionState | null = null;

function nowIso(): string {
  return new Date().toISOString();
}

function createEmptyTab(label = 'Új lap'): BrowserTabState {
  return {
    id: `tab-${crypto.randomUUID().slice(0, 8)}`,
    title: label,
    url: 'about:blank',
    history: ['about:blank'],
    historyIndex: 0,
    status: 'idle',
    humanControlActive: false,
    lastHtmlSnippet: '',
    textPreview: '',
    elements: [],
    formValues: {},
    lastError: null,
    updatedAt: nowIso(),
  };
}

export function getBrowserSession(): BrowserSessionState {
  if (!defaultSession) {
    const firstTab = createEmptyTab('Kezdőlap');
    const headlessBinary = detectHeadlessBrowserBinary();
    defaultSession = {
      id: 'default-browser-session',
      activeTabId: firstTab.id,
      tabs: [firstTab],
      actionLog: [],
      pendingApprovals: [],
      headlessBinary,
      mode: headlessBinary ? 'headless_chromium' : 'safe_fetch_dom',
      updatedAt: nowIso(),
    };
  }
  return defaultSession;
}

export function resetBrowserSessionsForTests(): void {
  defaultSession = null;
}

function pushLog(
  session: BrowserSessionState,
  entry: Omit<BrowserActionLogEntry, 'id' | 'timestamp'>
): BrowserActionLogEntry {
  const full: BrowserActionLogEntry = {
    id: `blog-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: nowIso(),
    ...entry,
  };
  session.actionLog.unshift(full);
  if (session.actionLog.length > MAX_ACTION_LOG) {
    session.actionLog.length = MAX_ACTION_LOG;
  }
  session.updatedAt = full.timestamp;
  return full;
}

function decodeEntities(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
}

function getAttr(tagHtml: string, attrName: string): string | undefined {
  const re = new RegExp(`${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tagHtml.match(re);
  if (!m) return undefined;
  return decodeEntities(m[1] ?? m[2] ?? m[3] ?? '');
}

function isSensitiveText(text: string): boolean {
  const lower = text.toLowerCase();
  return SENSITIVE_KEYWORDS.some((kw) => lower.includes(kw));
}

export function extractDomSnapshot(
  html: string,
  baseUrl: string
): {
  title: string;
  textPreview: string;
  elements: BrowserInteractiveElement[];
  htmlSnippet: string;
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeEntities(stripTags(titleMatch[1])) : baseUrl;

  const elements: BrowserInteractiveElement[] = [];

  const anchorRe = /<a\b[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = anchorRe.exec(html)) && elements.length < MAX_ELEMENTS) {
    const openTag = match[0].slice(0, match[0].indexOf('>') + 1);
    const rawHref = getAttr(openTag, 'href');
    if (!rawHref || rawHref.startsWith('#') || /^\s*javascript:/i.test(rawHref)) continue;
    let resolvedHref = rawHref;
    try {
      resolvedHref = new URL(rawHref, baseUrl).toString();
    } catch {
      continue;
    }
    if (!/^https?:\/\//i.test(resolvedHref)) continue;
    const label = stripTags(match[1]) || getAttr(openTag, 'aria-label') || resolvedHref;
    const idAttr = getAttr(openTag, 'id');
    idx += 1;
    elements.push({
      id: `el-${idx}`,
      tag: 'a',
      selector: idAttr ? `#${idAttr}` : `a[href="${rawHref.replace(/"/g, '\\"')}"]`,
      label: label.slice(0, 120),
      href: resolvedHref,
      sensitive: isSensitiveText(`${label} ${resolvedHref}`),
    });
  }

  const buttonRe = /<button\b[^>]*>([\s\S]*?)<\/button>/gi;
  while ((match = buttonRe.exec(html)) && elements.length < MAX_ELEMENTS) {
    const openTag = match[0].slice(0, match[0].indexOf('>') + 1);
    const label =
      stripTags(match[1]) || getAttr(openTag, 'aria-label') || getAttr(openTag, 'name') || 'Button';
    const idAttr = getAttr(openTag, 'id');
    const nameAttr = getAttr(openTag, 'name');
    idx += 1;
    elements.push({
      id: `el-${idx}`,
      tag: 'button',
      selector: idAttr
        ? `#${idAttr}`
        : nameAttr
          ? `button[name="${nameAttr.replace(/"/g, '\\"')}"]`
          : `button:nth-of-type(${idx})`,
      label: label.slice(0, 120),
      name: nameAttr,
      sensitive: isSensitiveText(`${label} ${nameAttr ?? ''}`),
    });
  }

  const inputRe = /<input\b[^>]*>/gi;
  while ((match = inputRe.exec(html)) && elements.length < MAX_ELEMENTS) {
    const openTag = match[0];
    const inputType = (getAttr(openTag, 'type') || 'text').toLowerCase();
    if (inputType === 'hidden') continue;
    const nameAttr = getAttr(openTag, 'name');
    const idAttr = getAttr(openTag, 'id');
    const placeholder = getAttr(openTag, 'placeholder');
    const label = getAttr(openTag, 'aria-label') || placeholder || nameAttr || inputType;
    idx += 1;
    elements.push({
      id: `el-${idx}`,
      tag: 'input',
      selector: idAttr
        ? `#${idAttr}`
        : nameAttr
          ? `input[name="${nameAttr.replace(/"/g, '\\"')}"]`
          : `input[type="${inputType}"]`,
      label: label.slice(0, 120),
      inputType,
      name: nameAttr,
      sensitive: inputType === 'password' || isSensitiveText(`${label} ${nameAttr ?? ''}`),
    });
  }

  const textPreview = stripTags(html).slice(0, MAX_TEXT_PREVIEW);
  const htmlSnippet = html.slice(0, MAX_HTML_SNIPPET);

  return { title: title.slice(0, 160), textPreview, elements, htmlSnippet };
}

function getTabOrThrow(session: BrowserSessionState, tabId?: string): BrowserTabState {
  const targetId = tabId || session.activeTabId;
  const tab = session.tabs.find((t) => t.id === targetId);
  if (!tab) throw new Error('A megadott böngészőlap nem található.');
  return tab;
}

export function createBrowserTab(label?: string): BrowserTabState {
  const session = getBrowserSession();
  if (session.tabs.length >= MAX_TABS) {
    throw new Error(`Legfeljebb ${MAX_TABS} nyitott lap engedélyezett.`);
  }
  const tab = createEmptyTab(label?.trim() || 'Új lap');
  session.tabs.push(tab);
  session.activeTabId = tab.id;
  session.updatedAt = nowIso();
  return tab;
}

export function closeBrowserTab(tabId: string): BrowserSessionState {
  const session = getBrowserSession();
  if (session.tabs.length <= 1) {
    const only = session.tabs[0];
    only.url = 'about:blank';
    only.title = 'Kezdőlap';
    only.history = ['about:blank'];
    only.historyIndex = 0;
    only.elements = [];
    only.textPreview = '';
    only.lastHtmlSnippet = '';
    only.formValues = {};
    only.status = 'idle';
    only.updatedAt = nowIso();
    return session;
  }
  const idx = session.tabs.findIndex((t) => t.id === tabId);
  if (idx === -1) throw new Error('A lap nem található.');
  session.tabs.splice(idx, 1);
  if (session.activeTabId === tabId) {
    session.activeTabId = session.tabs[Math.max(0, idx - 1)].id;
  }
  session.updatedAt = nowIso();
  return session;
}

export function switchBrowserTab(tabId: string): BrowserTabState {
  const session = getBrowserSession();
  const tab = getTabOrThrow(session, tabId);
  session.activeTabId = tab.id;
  session.updatedAt = nowIso();
  return tab;
}

export async function performBrowserAction(params: {
  tabId?: string;
  action: BrowserActionKind;
  url?: string;
  selector?: string;
  value?: string;
  bypassApproval?: boolean;
  fetchImpl?: typeof globalThis.fetch;
}): Promise<{
  ok: boolean;
  status: BrowserActionLogEntry['status'];
  tab: BrowserTabState;
  approval?: BrowserSentinelApproval;
  log: BrowserActionLogEntry;
  extracted?: { title: string; textPreview: string; elementsCount: number };
}> {
  if (isSystemLockedDown() && params.action !== 'takeover') {
    throw new Error('LOCKDOWN aktív: a beépített böngésző vezérlése zárolva van.');
  }

  const session = getBrowserSession();
  const tab = getTabOrThrow(session, params.tabId);

  if (params.action === 'takeover') {
    tab.humanControlActive = true;
    tab.status = 'paused_human';
    tab.updatedAt = nowIso();
    const log = pushLog(session, {
      tabId: tab.id,
      action: 'takeover',
      status: 'paused_human_control',
      message: 'Emberi irányítás átvéve — az ágens műveletek szünetelnek.',
    });
    return { ok: true, status: log.status, tab, log };
  }

  if (params.action === 'release') {
    tab.humanControlActive = false;
    tab.status = tab.url === 'about:blank' ? 'idle' : 'ready';
    tab.updatedAt = nowIso();
    const log = pushLog(session, {
      tabId: tab.id,
      action: 'release',
      status: 'ok',
      message: 'Irányítás visszaadva az ágensnek.',
    });
    return { ok: true, status: 'ok', tab, log };
  }

  if (tab.humanControlActive) {
    const log = pushLog(session, {
      tabId: tab.id,
      action: params.action,
      target: params.url || params.selector,
      status: 'paused_human_control',
      message: 'A művelet várakozik, mert a felhasználó átvette a böngésző irányítását.',
    });
    return { ok: false, status: 'paused_human_control', tab, log };
  }

  if (params.action === 'wait') {
    const log = pushLog(session, {
      tabId: tab.id,
      action: 'wait',
      status: 'ok',
      message: 'Várakozási lépés teljesítve.',
    });
    return { ok: true, status: 'ok', tab, log };
  }

  if (
    params.action === 'navigate' ||
    params.action === 'back' ||
    params.action === 'forward' ||
    params.action === 'reload'
  ) {
    let targetUrl = params.url?.trim() || tab.url;
    if (params.action === 'back') {
      if (tab.historyIndex > 0) {
        tab.historyIndex -= 1;
        targetUrl = tab.history[tab.historyIndex];
      }
    } else if (params.action === 'forward') {
      if (tab.historyIndex < tab.history.length - 1) {
        tab.historyIndex += 1;
        targetUrl = tab.history[tab.historyIndex];
      }
    }

    if (!targetUrl || targetUrl === 'about:blank') {
      tab.url = 'about:blank';
      tab.status = 'idle';
      tab.updatedAt = nowIso();
      const log = pushLog(session, {
        tabId: tab.id,
        action: params.action,
        target: 'about:blank',
        status: 'ok',
        message: 'Üres kezdőlap betöltve.',
      });
      return { ok: true, status: 'ok', tab, log };
    }

    tab.status = 'loading';
    tab.lastError = null;
    try {
      const res = await safeFetch(targetUrl, {
        profile: 'public',
        timeoutMs: 8000,
        maxBytes: 512 * 1024,
        allowedContentTypes: ['text/html', 'text/plain', 'application/xhtml+xml'],
        fetchImpl: params.fetchImpl,
      });
      const finalUrl = res.url || targetUrl;
      const body = await res.text();
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} válasz a céloldaltól.`);
      }
      const snapshot = extractDomSnapshot(body, finalUrl);
      tab.url = finalUrl;
      tab.title = snapshot.title;
      tab.textPreview = snapshot.textPreview;
      tab.elements = snapshot.elements;
      tab.lastHtmlSnippet = snapshot.htmlSnippet;
      tab.status = 'ready';
      tab.updatedAt = nowIso();

      if (params.action === 'navigate') {
        tab.history = tab.history.slice(0, tab.historyIndex + 1);
        tab.history.push(finalUrl);
        tab.historyIndex = tab.history.length - 1;
      }

      const log = pushLog(session, {
        tabId: tab.id,
        action: params.action,
        target: finalUrl,
        status: 'ok',
        message: `Betöltve: ${snapshot.title} (${snapshot.elements.length} interaktív elem)`,
      });

      appendAuditLog({
        type: 'system',
        sourceAgentId: 'virtual-browser',
        sourceAgentName: 'Beépített Böngésző',
        message: `Böngésző navigáció: ${finalUrl}`,
        verifiedExecution: true,
      });

      return {
        ok: true,
        status: 'ok',
        tab,
        log,
        extracted: {
          title: tab.title,
          textPreview: tab.textPreview,
          elementsCount: tab.elements.length,
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      tab.status = 'error';
      tab.lastError = msg;
      tab.updatedAt = nowIso();
      const log = pushLog(session, {
        tabId: tab.id,
        action: params.action,
        target: targetUrl,
        status: 'error',
        message: `Navigációs hiba: ${msg}`,
      });
      return { ok: false, status: 'error', tab, log };
    }
  }

  if (params.action === 'extract') {
    const log = pushLog(session, {
      tabId: tab.id,
      action: 'extract',
      target: tab.url,
      status: 'ok',
      message: `Tartalom kinyerve (${tab.elements.length} interaktív elem, ${tab.textPreview.length} karakter).`,
    });
    return {
      ok: true,
      status: 'ok',
      tab,
      log,
      extracted: {
        title: tab.title,
        textPreview: tab.textPreview,
        elementsCount: tab.elements.length,
      },
    };
  }

  if (params.action === 'type') {
    const selector = params.selector?.trim();
    if (!selector) {
      const log = pushLog(session, {
        tabId: tab.id,
        action: 'type',
        status: 'error',
        message: 'Hiányzó CSS selector a beíráshoz.',
      });
      return { ok: false, status: 'error', tab, log };
    }
    const element = tab.elements.find((e) => e.selector === selector || e.id === selector);
    const isSensitive = Boolean(element?.sensitive) || isSensitiveText(selector);
    const storedVal = String(params.value ?? '');
    tab.formValues[selector] = isSensitive ? '***MASKED***' : storedVal;
    tab.updatedAt = nowIso();
    const log = pushLog(session, {
      tabId: tab.id,
      action: 'type',
      target: selector,
      status: 'ok',
      message: isSensitive
        ? 'Érzékeny mező értéke maszkolva rögzítve.'
        : `Mező kitöltve: ${selector}`,
    });
    return { ok: true, status: 'ok', tab, log };
  }

  if (params.action === 'click' || params.action === 'submit') {
    const selector = params.selector?.trim() || '';
    const element = tab.elements.find((e) => e.selector === selector || e.id === selector);
    const requiresApproval =
      params.action === 'submit' ||
      Boolean(element?.sensitive) ||
      isSensitiveText(`${selector} ${element?.label ?? ''}`);

    if (requiresApproval && !params.bypassApproval) {
      const approval: BrowserSentinelApproval = {
        id: `bsa-${crypto.randomUUID().slice(0, 8)}`,
        tabId: tab.id,
        action: params.action,
        targetUrl: element?.href || tab.url,
        selector: selector || element?.selector,
        summary: `Böngésző ${params.action === 'submit' ? 'űrlapküldés' : 'érzékeny kattintás'}: ${element?.label || selector || tab.url}`,
        status: 'pending',
        createdAt: nowIso(),
      };
      session.pendingApprovals.unshift(approval);
      tab.status = 'paused_approval';
      tab.updatedAt = nowIso();

      const log = pushLog(session, {
        tabId: tab.id,
        action: params.action,
        target: approval.selector || approval.targetUrl,
        status: 'paused_for_approval',
        message: `Sentinel jóváhagyás szükséges: ${approval.summary}`,
      });

      appendAuditLog({
        type: 'system',
        sourceAgentId: 'virtual-browser',
        sourceAgentName: 'Sentinel Böngésző Védelem',
        message: approval.summary,
        verifiedExecution: false,
      });

      return { ok: false, status: 'paused_for_approval', tab, approval, log };
    }

    if (element?.tag === 'a' && element.href) {
      return performBrowserAction({
        tabId: tab.id,
        action: 'navigate',
        url: element.href,
        fetchImpl: params.fetchImpl,
      });
    }

    const log = pushLog(session, {
      tabId: tab.id,
      action: params.action,
      target: selector || tab.url,
      status: 'ok',
      message: `${params.action === 'submit' ? 'Űrlapküldés jóváhagyva és rögzítve' : 'Kattintás végrehajtva'}: ${element?.label || selector}`,
    });
    tab.status = 'ready';
    tab.updatedAt = nowIso();
    return { ok: true, status: 'ok', tab, log };
  }

  const log = pushLog(session, {
    tabId: tab.id,
    action: params.action,
    status: 'error',
    message: `Ismeretlen böngésző művelet: ${params.action}`,
  });
  return { ok: false, status: 'error', tab, log };
}

export async function resolveBrowserApproval(
  approvalId: string,
  decision: 'approved' | 'rejected',
  fetchImpl?: typeof globalThis.fetch
): Promise<{
  ok: boolean;
  approval: BrowserSentinelApproval;
  executionResult?: Awaited<ReturnType<typeof performBrowserAction>>;
}> {
  const session = getBrowserSession();
  const approval = session.pendingApprovals.find((a) => a.id === approvalId);
  if (!approval) {
    throw new Error('A jóváhagyási kérelem nem található.');
  }
  if (approval.status !== 'pending') {
    throw new Error('A jóváhagyási kérelem már el lett bírálva.');
  }
  approval.status = decision;
  approval.resolvedAt = nowIso();

  if (decision === 'rejected') {
    const tab = session.tabs.find((t) => t.id === approval.tabId);
    if (tab && tab.status === 'paused_approval') {
      tab.status = 'ready';
      tab.updatedAt = nowIso();
    }
    pushLog(session, {
      tabId: approval.tabId,
      action: approval.action,
      target: approval.selector || approval.targetUrl,
      status: 'error',
      message: `Felhasználó elutasította: ${approval.summary}`,
    });
    return { ok: true, approval };
  }

  const executionResult = await performBrowserAction({
    tabId: approval.tabId,
    action: approval.action,
    selector: approval.selector,
    url: approval.targetUrl,
    bypassApproval: true,
    fetchImpl,
  });
  return { ok: true, approval, executionResult };
}

export async function runBrowserActionPlan(
  steps: BrowserPlanStep[],
  opts?: { tabId?: string; fetchImpl?: typeof globalThis.fetch }
): Promise<{
  ok: boolean;
  completedSteps: number;
  totalSteps: number;
  stoppedReason?: 'paused_for_approval' | 'paused_human_control' | 'error';
  results: Array<Awaited<ReturnType<typeof performBrowserAction>>>;
}> {
  const cappedSteps = steps.slice(0, 15);
  const results: Array<Awaited<ReturnType<typeof performBrowserAction>>> = [];
  let completedSteps = 0;

  for (const step of cappedSteps) {
    const res = await performBrowserAction({
      tabId: opts?.tabId,
      action: step.action,
      url: step.url,
      selector: step.selector,
      value: step.value,
      fetchImpl: opts?.fetchImpl,
    });
    results.push(res);
    if (res.status === 'ok') {
      completedSteps += 1;
      continue;
    }
    return {
      ok: false,
      completedSteps,
      totalSteps: cappedSteps.length,
      stoppedReason: res.status,
      results,
    };
  }

  return {
    ok: true,
    completedSteps,
    totalSteps: cappedSteps.length,
    results,
  };
}
