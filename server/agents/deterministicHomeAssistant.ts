import {
  callHomeAssistantService,
  formatHomeAssistantCounts,
  formatHomeAssistantEntityAnswer,
  formatHomeAssistantStates,
  queryHomeAssistantStates,
} from '../integrations/ecosystem';
import { norm } from './deterministicCore';

/**
 * Home Assistant deterministic answers (entity list/single/switch),
 * split out of deterministicTools.ts to keep files under 1000 lines.
 * Switching is named-entity only; bulk/unnamed asks are refused here
 * and again in the executor (critical fix 0.7.4).
 */
export async function runHomeAssistantIntent(
  intent: 'home_assistant_entities' | 'home_assistant_entity' | 'home_assistant_switch',
  content: string,
  fetchImpl?: typeof fetch
): Promise<{ intent: typeof intent; toolName: string; ok: boolean; text: string }> {
  if (intent === 'home_assistant_entities' || intent === 'home_assistant_entity') {
    const res = await queryHomeAssistantStates(fetchImpl);
    if (!res.ok) {
      return {
        intent,
        toolName: 'smart_home',
        ok: false,
        text: `Home Assistant entitások nem kérdezhetők le: ${res.error || 'ismeretlen hiba'} Entitást nem találok ki. Beállítás: Rendszer → Beállítások → „Hang, Telegram és integrációk" csoport → „Home Assistant URL & Token" mezők, token csak a vaultba.`,
      };
    }
    if (intent === 'home_assistant_entities') {
      const q = norm(content);
      // Count-only ask: counts, never an 80-entity dump with friendly
      // names. Explicit list/entity_id asks keep the detailed list.
      const countOnly =
        /(hany|mennyi|darabszam|tipusonkent|osszesen)/.test(q) &&
        !/(listazd|sorold fel|entity_id|nevekkel|osszes entitast)/.test(q);
      return {
        intent,
        toolName: 'smart_home',
        ok: true,
        text: countOnly
          ? formatHomeAssistantCounts(res.states)
          : formatHomeAssistantStates(res.states),
      };
    }
    const entityIds = [
      ...new Set(
        [...norm(content).matchAll(/\b([a-z][a-z0-9_]*\.[a-z0-9_]+)\b/g)].map((m) => m[1])
      ),
    ];
    const answer = formatHomeAssistantEntityAnswer(
      res.states,
      entityIds,
      /(mentes|backup)/.test(norm(content))
    );
    return { intent, toolName: 'smart_home', ok: answer.ok, text: answer.text };
  }

  if (intent === 'home_assistant_switch') {
    const q = norm(content);
    const entityIds = [
      ...new Set([...q.matchAll(/\b([a-z][a-z0-9_]*\.[a-z0-9_]+)\b/g)].map((m) => m[1])),
    ].filter((id) => !/^(pl|www)\./.test(id));
    const bulk =
      /(osszes|minden|valamennyi|all (the )?(switch|light)|every (switch|light))/.test(q) ||
      entityIds.length > 1;
    if (bulk || entityIds.length !== 1) {
      return {
        intent,
        toolName: 'smart_home',
        ok: false,
        text: 'Tömeges vagy meg nem nevezett Home Assistant kapcsolást nem hajtok végre: semmit nem kapcsoltam. Kapcsolni csak egyetlen, pontosan megnevezett entitást tudok, explicit kérésre — add meg az entity_id-t, pl. „Kapcsold be a switch.konyha entitást”.',
      };
    }
    const entityId = entityIds[0];
    const domain = entityId.split('.')[0];
    const service = /(kapcsold ki|kapcsolj ki|turn off|switch off|allitsd ki)/.test(q)
      ? 'turn_off'
      : /(kapcsold at|toggle)/.test(q)
        ? 'toggle'
        : 'turn_on';
    const res = await callHomeAssistantService(domain, service, entityId, fetchImpl);
    return {
      intent,
      toolName: 'smart_home',
      ok: res.ok,
      text: res.ok
        ? `Home Assistant ${domain}.${service} -> ${entityId} végrehajtva (audit naplóban rögzítve).`
        : `Home Assistant kapcsolás nem sikerült (${entityId}): ${res.message}`,
    };
  }

  throw new Error(`Ismeretlen HA intent: ${intent}`);
}
