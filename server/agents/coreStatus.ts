import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NovaSwarmState } from '../../shared/types';
import type { IntegrationSetupTopic } from '../integrations/integrationStatus';
import { isExtensionEnabled as extensionEnabled, listCoreExtensions } from '../core/extensions';
import { norm } from './deterministicCore';

/** Question language for en/de/fr status/dreaming asks (chat fix 0.7.4). */
export function detectStatusLanguage(content: string): 'hu' | 'en' | 'de' | 'fr' {
  const q = norm(content);
  if (/(wie|welche|wann|traum|getraumt|ausgaben|erinnerungen|status von|lauft)/.test(q))
    return 'de';
  if (/(quand|quelle|combien|reve|memoires|depenses|etat|statut)/.test(q)) return 'fr';
  if (/(what|which|when|how many|dream|status|version|spend|memories)/.test(q)) return 'en';
  return 'hu';
}

export interface CoreStatusOutcome {
  toolName: string;
  ok: boolean;
  text: string;
}

/** Deterministic core/dreaming status from real state only. */
export async function runCoreStatus(
  content: string,
  s: NovaSwarmState
): Promise<CoreStatusOutcome> {
  if (
    /(almodas|almodozas|dreaming).*(elonezet|preview)|elonezet.*(almodas|almodozas|dreaming)/.test(
      norm(content)
    )
  ) {
    const { previewDreamPromotion } = await import('../dreaming/engine');
    const preview = previewDreamPromotion();
    const lines = preview.candidates
      .slice(0, 5)
      .map(
        (c) =>
          `• ${c.eligible ? 'Átemelhető' : 'Nem emelhető át'}: „${c.content.slice(0, 90)}” (pont ${c.score.toFixed(2)}, recall ${c.recallCount}, ${c.distinctQueries} lekérdezés, ${c.distinctDays} nap${c.rejectionReasons.length ? `, hiányzó kapuk: ${c.rejectionReasons.join(', ')}` : ''})`
      );
    return {
      toolName: 'dreaming_preview',
      ok: true,
      text: `Álmodozás előnézet (írás nélkül, valós jelöltek): ${preview.candidates.length} jelölt, ${preview.wouldPromote.length} átemelhető, ${preview.rejected.length} elutasított.\n${lines.join('\n') || '• Nincs jelölt.'}`,
    };
  }
  if (/(onfejlesztes|fejleszted magad|self.?improv)/.test(norm(content))) {
    const { measureSelfImprove } = await import('../dreaming/selfImprove');
    const m = measureSelfImprove(s);
    return {
      toolName: 'dreaming_self_improve',
      ok: true,
      text: `Önfejlesztés álmodozás közben (valós mérés, most nem alkalmaztam változtatást): átlagos válaszidő ${m.avgLatencyMs === null ? 'nincs minta' : `${m.avgLatencyMs} ms`} (${m.latencySamples} minta), audit hibák ${m.auditFailures}/${m.auditChecked}, memória ${m.memoryCount} (duplikátum ${m.duplicateMemories}), ellenőrzött skill ${m.skillsVerified} (hibával ${m.skillsWithFailures}), költés $${m.dailySpendUsd.toFixed(3)} / $${m.dailyCostLimitUsd}, magsebesség ${m.coreStatusMs} ms. Éjszaka csak biztonságos, visszafordítható optimalizálást alkalmazok visszaállítási ponttal és audit naplóval.`,
    };
  }
  if (
    /(almodas|almodozas|dreaming|dream|traum|getraumt|reve|reggeli csomag|morning package)/.test(
      norm(content)
    )
  ) {
    const { getDreamingStatus, nextDreamingRun } = await import('../dreaming/engine');
    const { buildDreamMorningPackage } = await import('../dreaming/morningPackage');
    const st = getDreamingStatus();
    // Next run is always a real future slot, never a past timestamp.
    const nextRunAt =
      Date.parse(st.nextRunAt) > Date.now()
        ? st.nextRunAt
        : nextDreamingRun(s.settings).toISOString();
    const lang = detectStatusLanguage(content);
    const last = st.lastRunAt;
    if (lang === 'en') {
      return {
        toolName: 'dreaming_status',
        ok: true,
        text: `Dreaming: ${st.enabled ? 'enabled' : 'disabled'}, schedule ${st.scheduleTime} ${st.timezone}, cost cap $${st.costLimitUsd}/run, token cap ${st.tokenLimit}, last run ${last || 'never'}, next run ${nextRunAt}, candidates ${st.lastCandidateCount}, promotions ${st.lastPromotedCount}.`,
      };
    }
    if (lang === 'de') {
      return {
        toolName: 'dreaming_status',
        ok: true,
        text: `Träumen: ${st.enabled ? 'aktiviert' : 'deaktiviert'}, Zeitplan ${st.scheduleTime} ${st.timezone}, Kostenlimit $${st.costLimitUsd}/Lauf, Tokenlimit ${st.tokenLimit}, letzter Lauf ${last || 'noch nie'}, nächster Lauf ${nextRunAt}, Kandidaten ${st.lastCandidateCount}, Promotionen ${st.lastPromotedCount}.`,
      };
    }
    if (lang === 'fr') {
      return {
        toolName: 'dreaming_status',
        ok: true,
        text: `Rêve : ${st.enabled ? 'activé' : 'désactivé'}, horaire ${st.scheduleTime} ${st.timezone}, plafond de coût $${st.costLimitUsd}/cycle, plafond de tokens ${st.tokenLimit}, dernier cycle ${last || 'jamais'}, prochain cycle ${nextRunAt}, candidats ${st.lastCandidateCount}, promotions ${st.lastPromotedCount}.`,
      };
    }
    return {
      toolName: 'dreaming_status',
      ok: true,
      text: `Álmodozás: ${st.enabled ? 'bekapcsolva' : 'kikapcsolva'}, ütemezés ${st.scheduleTime} ${st.timezone}, költségplafon $${st.costLimitUsd}/futás, tokenplafon ${st.tokenLimit}, utolsó futás ${last || 'még nem futott'}, következő futás ${nextRunAt}, jelölt ${st.lastCandidateCount}, promóció ${st.lastPromotedCount}.\n${buildDreamMorningPackage(s).text}`,
    };
  }
  let version = 'unknown';
  try {
    const pkgPath = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'package.json');
    version =
      (JSON.parse(readFileSync(pkgPath, 'utf8')) as { version?: string }).version || 'unknown';
  } catch {
    /* honest unknown below */
  }
  const { listAutoExtensions } = await import('../core/autoExtensions');
  const auto = listAutoExtensions(s);
  const ext = listCoreExtensions(s.settings)
    .map((e) => `${e.name}: ${e.enabled ? 'be' : 'ki'} (${e.kind} ${e.version})`)
    .join(', ');
  const lang = detectStatusLanguage(content);
  const spend = Number(s.settings.dailySpendUsd || 0).toFixed(2);
  const limit = Number(s.settings.dailyCostLimitUsd || 0).toFixed(2);
  const memCount = (s.memories || []).length;
  if (lang === 'en') {
    return {
      toolName: 'core_status',
      ok: version !== 'unknown',
      text: `NovaSwarm core version ${version}. Language: ${s.settings.language}. Primary provider: ${s.settings.primaryProvider}. Today's spend: $${spend} / daily limit $${limit}. Memory entries: ${memCount}. Extensions: ${ext}.`,
    };
  }
  if (lang === 'de') {
    return {
      toolName: 'core_status',
      ok: version !== 'unknown',
      text: `NovaSwarm Kernversion ${version}. Sprache: ${s.settings.language}. Primärer Anbieter: ${s.settings.primaryProvider}. Heutige Ausgaben: $${spend} / Tageslimit $${limit}. Speichereinträge: ${memCount}. Erweiterungen: ${ext}.`,
    };
  }
  if (lang === 'fr') {
    return {
      toolName: 'core_status',
      ok: version !== 'unknown',
      text: `Version du noyau NovaSwarm ${version}. Langue : ${s.settings.language}. Fournisseur principal : ${s.settings.primaryProvider}. Dépenses du jour : $${spend} / limite quotidienne $${limit}. Nombre de mémoires : ${memCount}. Extensions : ${ext}.`,
    };
  }
  return {
    toolName: 'core_status',
    ok: version !== 'unknown',
    text: `NovaSwarm alaprendszer ${version}. Nyelv: ${s.settings.language}. Elsődleges szolgáltató: ${s.settings.primaryProvider}. Mai költés: $${spend} / napi keret $${limit}. Memória bejegyzések száma: ${memCount}. Bővítmények: ${ext}. Automatikusan készült skill/MCP: ${auto.length} (${auto.filter((r) => r.enabled).length} bekapcsolva).`,
  };
}

/** Extension required for a deterministic intent, or null for core intents. */
export function missingExtensionForIntent(
  intent: string,
  content: string,
  contextMessages: string[],
  settings: { enabledExtensions?: unknown }
): import('../core/extensions').CoreExtensionId | null {
  const isExtensionEnabled = extensionEnabled;
  const gated: Record<string, import('../core/extensions').CoreExtensionId> = {
    tippmix: 'tippmix',
    morning_brief: 'dreaming',
    calendar_today: 'calendar',
    email_list: 'email',
    home_assistant_entities: 'home-assistant',
    home_assistant_entity: 'home-assistant',
    home_assistant_switch: 'home-assistant',
  };
  const gatedId = gated[intent];
  if (gatedId && !isExtensionEnabled(settings, gatedId)) return gatedId;
  if (
    (intent === 'ui_guide' || intent === 'core_status') &&
    /(almodas|almodozas|dreaming|dream|traum|getraumt|reve|reggeli csomag|onfejlesztes|fejleszted magad|self.?improv)/.test(
      norm(content)
    ) &&
    !isExtensionEnabled(settings, 'dreaming')
  ) {
    return 'dreaming';
  }
  // Setup guidance is never extension-gated (chat fix 0.7.4): it explains
  // how to enable/configure, and the topic comes from the current
  // question (context only for topic-less follow-ups), so a router
  // mention earlier cannot hijack a HA/Telegram/Google setup answer.
  if (intent === 'integration_status') {
    const topicText = norm(content);
    if (
      /(home ?assistant|homeassistant)/.test(topicText) &&
      !isExtensionEnabled(settings, 'home-assistant')
    ) {
      return 'home-assistant';
    }
    if (
      /(router|sagemcom|openwrt|unifi|mikrotik)/.test(topicText) &&
      !isExtensionEnabled(settings, 'router')
    ) {
      return 'router';
    }
  }
  return null;
}

/** Auto-created skill/MCP list question (deterministic, real state). */
export function isAutoExtensionsQuestion(content: string): boolean {
  return /(milyen|melyik|hany).*(skill|mcp).*(keszult|letrehoz|automatikus)|automatikus(an)? (keszult|letrehozott|csinalt).*(skill|mcp)|(skill|mcp).*(lista|listaja|allapota)/.test(
    norm(content)
  );
}

export async function runAutoExtensionsStatus(s: NovaSwarmState): Promise<CoreStatusOutcome> {
  const { formatAutoExtensionsAnswer } = await import('../core/autoExtensions');
  return { toolName: 'auto_extensions', ok: true, text: formatAutoExtensionsAnswer(s) };
}

/**
 * Integration setup question ("hova írjam a Home Assistant IP-jét és
 * kulcsát?", "de ahhoz hova írjam, hogy te rá tudj csatlakozni?").
 * The follow-up form names no topic, so recent conversation context
 * decides the topic; without context the generic guide answers.
 */
export function classifyIntegrationSetupTopic(
  content: string,
  contextMessages: string[] = []
): IntegrationSetupTopic | 'generic' | null {
  const q = norm(content);
  if (!q.trim() || q.length > 400) return null;
  // A long-form guide/essay request is not the short setup-location answer
  // (big test round 115: 400-word HA guide got the 3-line setup guide).
  if (/(\d+\s*szavas|reszletes utmutato|essze|hosszu magyarazat)/.test(q)) return null;
  const setupAsk =
    /(hova (irjam|kell irni|kell beirni|irhatom|tegyem)|hol (adjam meg|kell megadni|allitsam be|kell beallitani|tudom megadni|tudom beallitani)|hogyan (allitsam|allitom|csatlakoz|kotom ossze|kotod ossze|adjam meg)|hogy (allitsam|csatlakoz|kotod|tudsz csatlakozni)|ra tudj csatlakozni|csatlakozni tudj|tudsz csatlakozni|beallitasahoz|beallitasat|konfigural|osszekot|csatlakoztass|ujraengedelyez)/.test(
      q
    );
  const topicOf = (text: string): IntegrationSetupTopic | null => {
    const t = norm(text);
    // Bedrock first: "Hova írjam a Bedrock kulcsot?" previously fell back
    // to conversation context and answered with the Telegram token field
    // (90-round test). Telegram next for the same reason.
    if (/(bedrock|amazon web services|\baws\b)/.test(t)) return 'bedrock';
    if (/telegram/.test(t)) return 'telegram';
    if (/(home ?assistant|homeassistant)/.test(t)) return 'home_assistant';
    if (/(router|openwrt|unifi|mikrotik|sagemcom|telekom)/.test(t)) return 'router';
    if (/(tts|piper|espeak|felolvasas)/.test(t)) return 'tts';
    if (/gemini/.test(t)) return 'gemini_image';
    if (/(google|gmail|drive|naptar|oauth)/.test(t)) return 'google';
    return null;
  };
  const topic = topicOf(content);
  if (topic && (setupAsk || /(?:^|\s)(ip|token|kulcs|jelszo|cim|engedely|beallitas)/.test(q))) {
    // Pure status questions keep the status answer, even when they mention
    // re-authorization ("Google újraengedélyezés kell? mi az állapota?").
    const asksWhere =
      /(hova|hol |hogyan|hogy |ra tudj csatlakozni|csatlakozni tudj|tudsz csatlakozni)/.test(q);
    if (/(allapota|be van allitva|mukodik\?|kvota\?)/.test(q) && !asksWhere) return null;
    return topic;
  }
  if (setupAsk && /(csatlakoz|hova irjam|hol adjam meg)/.test(q)) {
    for (const prev of [...contextMessages].reverse()) {
      const ctxTopic = topicOf(prev);
      if (ctxTopic) return ctxTopic;
    }
    return 'generic';
  }
  return null;
}
