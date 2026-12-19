import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NovaSwarmState } from '../../shared/types';
import { isExtensionEnabled as extensionEnabled, listCoreExtensions } from '../core/extensions';
import { norm } from './deterministicCore';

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
  if (/(almodas|almodozas|dreaming|reggeli csomag)/.test(norm(content))) {
    const { getDreamingStatus } = await import('../dreaming/engine');
    const { buildDreamMorningPackage } = await import('../dreaming/morningPackage');
    const st = getDreamingStatus();
    return {
      toolName: 'dreaming_status',
      ok: true,
      text: `Álmodozás: ${st.enabled ? 'bekapcsolva' : 'kikapcsolva'}, ütemezés ${st.scheduleTime} ${st.timezone}, költségplafon $${st.costLimitUsd}/futás, tokenplafon ${st.tokenLimit}, utolsó futás ${st.lastRunAt || 'még nem futott'}, következő ${st.nextRunAt}, jelölt ${st.lastCandidateCount}, promóció ${st.lastPromotedCount}.\n${buildDreamMorningPackage(s).text}`,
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
  return {
    toolName: 'core_status',
    ok: version !== 'unknown',
    text: `NovaSwarm alaprendszer ${version}. Nyelv: ${s.settings.language}. Elsődleges szolgáltató: ${s.settings.primaryProvider}. Mai költés: $${Number(s.settings.dailySpendUsd || 0).toFixed(2)} / napi keret $${Number(s.settings.dailyCostLimitUsd || 0).toFixed(2)}. Memória bejegyzések száma: ${(s.memories || []).length}. Bővítmények: ${ext}. Automatikusan készült skill/MCP: ${auto.length} (${auto.filter((r) => r.enabled).length} bekapcsolva).`,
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
  };
  const gatedId = gated[intent];
  if (gatedId && !isExtensionEnabled(settings, gatedId)) return gatedId;
  if (
    (intent === 'ui_guide' || intent === 'core_status') &&
    /(almodas|almodozas|dreaming|reggeli csomag)/.test(norm(content)) &&
    !isExtensionEnabled(settings, 'dreaming')
  ) {
    return 'dreaming';
  }
  if (intent === 'integration_setup' || intent === 'integration_status') {
    const topicText = norm(`${content} ${contextMessages.join(' ')}`);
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
