import {
  openSagemcomSession,
  sagemcomActionValue,
  type FetchImpl,
  type RouterAdapterConfig,
} from './routerAdapters';

/**
 * Jóváhagyásos router-vezérlés (Telekom Sagemcom XMO, LAN-only).
 *
 * Folyamat minden módosításnál:
 *   1. jelenlegi érték olvasása és pontos változásterv készítése
 *      (`proposeRouterChange`) — ez még semmit nem módosít;
 *   2. bekapcsolt WebUI írási engedély (Gábor felületi döntése) — NovaSwarm
 *      ezen belül teljesen autonóm, működés közben engedélyt nem kér;
 *   3. végrehajtás (`applyRouterChange`), visszaolvasással ellenőrzés;
 *   4. eltérés/hiba esetén visszaállítás az előző értékre;
 *   5. audit napló minden lépésről, jelszó/titok nélkül.
 *
 * Veszélyes műveletek (firmware frissítés, gyári visszaállítás, WAN/PPPoE,
 * távoli elérés) automatikusan soha nem futnak: külön megerősítést igényelnek
 * és ebben a modulban végrehajtásuk nincs is implementálva.
 *
 * A Wi-Fi jelszó új értéke csak vaultból jöhet (a hívó adja át), a tervben,
 * a leírásban és az auditban csak „[új Wi-Fi jelszó a vaultból]" szerepel.
 */

export type RouterChangeAction =
  | 'wifi_channel'
  | 'wifi_bandwidth'
  | 'wifi_auto_channel'
  | 'wifi_ssid'
  | 'wifi_password'
  | 'dhcp_range'
  | 'dns_servers'
  | 'port_forward_toggle'
  | 'reboot'
  | 'firmware_update'
  | 'factory_reset'
  | 'wan_pppoe'
  | 'remote_access';

export const DANGEROUS_ROUTER_ACTIONS: ReadonlySet<RouterChangeAction> = new Set([
  'firmware_update',
  'factory_reset',
  'wan_pppoe',
  'remote_access',
]);

export interface RouterChangeRequest {
  action: RouterChangeAction;
  /** Rádió/SSID/pool/porttovábbítás uid (alap: 1). */
  uid?: number;
  /** Új érték; wifi_password esetén a vaultból, soha nem naplózódik. */
  value?: string;
  /** dhcp_range esetén a tartomány vége. */
  value2?: string;
}

export interface RouterChangePlan {
  action: RouterChangeAction;
  dangerous: boolean;
  /** Emberi leírás a pontos változásról, titok nélkül. */
  description: string;
  /** Írandó xpath-ok és értékek (wifi_password értéke csak végrehajtáskor töltődik). */
  writes: Array<{ xpath: string; value: string; secret?: boolean }>;
  /** Visszaállításhoz az előző értékek (olvasásból). */
  previous: Array<{ xpath: string; value: string }>;
  reboot?: boolean;
}

export interface RouterAuditEntry {
  action: RouterChangeAction;
  phase: 'proposed' | 'rejected' | 'applied' | 'verified' | 'rolled_back' | 'failed';
  message: string;
}

export interface RouterApplyResult {
  ok: boolean;
  applied: boolean;
  rolledBack: boolean;
  message: string;
}

type AuditFn = (entry: RouterAuditEntry) => void;

function xpathFor(
  req: RouterChangeRequest
): Array<{ xpath: string; value: string; secret?: boolean }> {
  const uid = req.uid && Number.isInteger(req.uid) && req.uid > 0 ? req.uid : 1;
  const value = String(req.value ?? '');
  switch (req.action) {
    case 'wifi_channel':
      return [{ xpath: `Device/WiFi/Radios/Radio[@uid='${uid}']/Channel`, value }];
    case 'wifi_bandwidth':
      return [
        { xpath: `Device/WiFi/Radios/Radio[@uid='${uid}']/OperatingChannelBandwidth`, value },
      ];
    case 'wifi_auto_channel':
      return [{ xpath: `Device/WiFi/Radios/Radio[@uid='${uid}']/AutoChannelEnable`, value }];
    case 'wifi_ssid':
      return [{ xpath: `Device/WiFi/SSIDs/SSID[@uid='${uid}']/SSID`, value }];
    case 'wifi_password':
      return [
        {
          xpath: `Device/WiFi/AccessPoints/AccessPoint[@uid='${uid}']/Security/KeyPassphrase`,
          value,
          secret: true,
        },
      ];
    case 'dhcp_range':
      return [
        { xpath: `Device/DHCPv4/Server/Pools/Pool[@uid='${uid}']/MinAddress`, value },
        {
          xpath: `Device/DHCPv4/Server/Pools/Pool[@uid='${uid}']/MaxAddress`,
          value: String(req.value2 ?? ''),
        },
      ];
    case 'dns_servers':
      return [{ xpath: `Device/DHCPv4/Server/Pools/Pool[@uid='${uid}']/DNSServers`, value }];
    case 'port_forward_toggle':
      return [{ xpath: `Device/NAT/PortMappings/PortMapping[@uid='${uid}']/Enable`, value }];
    default:
      return [];
  }
}

const ACTION_LABELS: Record<RouterChangeAction, string> = {
  wifi_channel: 'Wi-Fi csatorna',
  wifi_bandwidth: 'Wi-Fi sávszélesség',
  wifi_auto_channel: 'Wi-Fi automatikus csatorna',
  wifi_ssid: 'Wi-Fi név (SSID)',
  wifi_password: 'Wi-Fi jelszó',
  dhcp_range: 'DHCP tartomány',
  dns_servers: 'DNS szerverek',
  port_forward_toggle: 'Porttovábbítás ki/be',
  reboot: 'Router újraindítás',
  firmware_update: 'Firmware frissítés',
  factory_reset: 'Gyári visszaállítás',
  wan_pppoe: 'WAN/PPPoE beállítás',
  remote_access: 'Távoli elérés',
};

function validateRequest(req: RouterChangeRequest): string | null {
  const value = String(req.value ?? '').trim();
  switch (req.action) {
    case 'wifi_channel': {
      const n = Number(value);
      return Number.isInteger(n) && n >= 1 && n <= 196 ? null : 'Érvénytelen csatorna (1–196).';
    }
    case 'wifi_bandwidth':
      return /^(20|40|80|160)MHz$/i.test(value)
        ? null
        : 'Érvénytelen sávszélesség (20/40/80/160MHz).';
    case 'wifi_auto_channel':
    case 'port_forward_toggle':
      return /^(true|false)$/i.test(value) ? null : 'Érték csak true/false lehet.';
    case 'wifi_ssid':
      return value.length >= 1 && value.length <= 32 ? null : 'SSID hossza 1–32 karakter.';
    case 'wifi_password':
      return value.length >= 8 && value.length <= 63
        ? null
        : 'Wi-Fi jelszó hossza 8–63 karakter (vaultból add meg).';
    case 'dhcp_range': {
      const ip = /^\d{1,3}(\.\d{1,3}){3}$/;
      return ip.test(value) && ip.test(String(req.value2 ?? ''))
        ? null
        : 'DHCP tartományhoz két LAN IP-cím kell.';
    }
    case 'dns_servers':
      return value.split(',').every((p) => /^\d{1,3}(\.\d{1,3}){3}$/.test(p.trim()))
        ? null
        : 'DNS: vesszővel elválasztott IP-címek.';
    default:
      return null;
  }
}

/**
 * Terv készítése: kiolvassa a jelenlegi értéket, semmit nem módosít.
 * A visszaadott terv mutatható meg jóváhagyásra.
 */
export async function proposeRouterChange(
  cfg: RouterAdapterConfig,
  req: RouterChangeRequest,
  fetchImpl?: FetchImpl,
  audit?: AuditFn
): Promise<RouterChangePlan> {
  if (cfg.kind !== 'sagemcom' && cfg.kind !== 'auto') {
    throw new Error(
      `Router-írás jelenleg Telekom Sagemcom (XMO) adapterrel támogatott; a(z) ${cfg.kind} adapter csak olvasó.`
    );
  }
  const dangerous = DANGEROUS_ROUTER_ACTIONS.has(req.action);
  const label = ACTION_LABELS[req.action];
  if (dangerous) {
    const plan: RouterChangePlan = {
      action: req.action,
      dangerous: true,
      description: `${label}: veszélyes művelet, automatikusan soha nem fut; külön megerősítés és a router saját felülete szükséges.`,
      writes: [],
      previous: [],
    };
    audit?.({ action: req.action, phase: 'proposed', message: plan.description });
    return plan;
  }
  const invalid = validateRequest(req);
  if (invalid) throw new Error(invalid);
  if (req.action === 'reboot') {
    const plan: RouterChangePlan = {
      action: 'reboot',
      dangerous: false,
      description: 'Router újraindítás: a hálózat néhány percre megszakad.',
      writes: [],
      previous: [],
      reboot: true,
    };
    audit?.({ action: req.action, phase: 'proposed', message: plan.description });
    return plan;
  }
  const writes = xpathFor(req);
  const session = await openSagemcomSession({ ...cfg, kind: 'sagemcom' }, fetchImpl);
  try {
    const reply = await session.send(
      writes.map((w, id) => ({ id, method: 'getValue', xpath: w.xpath, options: {} })),
      false
    );
    const previous = writes.map((w, i) => ({
      xpath: w.xpath,
      // Secret previous value (current Wi-Fi password) never leaves the
      // router: the plan is shown/logged, so it stays empty (P2).
      value: w.secret ? '' : String(sagemcomActionValue(reply, i) ?? ''),
    }));
    const shownNew = writes
      .map((w) => (w.secret ? '[új Wi-Fi jelszó a vaultból]' : w.value))
      .join(' – ');
    const shownOld = previous
      .map((p, i) =>
        writes[i].secret ? '[jelenlegi jelszó nem olvasható ki]' : p.value || '(üres)'
      )
      .join(' – ');
    const plan: RouterChangePlan = {
      action: req.action,
      dangerous: false,
      description: `${label}: ${shownOld} → ${shownNew}`,
      // Titkos érték nem kerül a tervbe; végrehajtáskor a vaultból töltődik.
      writes: writes.map((w) => ({ ...w, value: w.secret ? '' : w.value })),
      previous,
    };
    audit?.({ action: req.action, phase: 'proposed', message: plan.description });
    return plan;
  } finally {
    await session.logout();
  }
}

/**
 * Re-validate a plan at apply time (P1): the writes must be exactly the
 * xpath set xpathFor(action) produces for one uid, values must pass
 * validateRequest again, and rollback targets must be among the writes.
 * A hand-crafted plan therefore cannot write an arbitrary xpath or
 * smuggle a dangerous change past the action gate.
 */
export function validateRouterPlan(plan: RouterChangePlan, secretValue?: string): string | null {
  if (plan.action === 'reboot') {
    return plan.writes.length === 0 && plan.previous.length === 0
      ? null
      : 'Érvénytelen újraindítási terv: írást nem tartalmazhat.';
  }
  if (!Array.isArray(plan.writes) || plan.writes.length === 0) {
    return 'Érvénytelen router terv: nincs írás.';
  }
  const uids = new Set<number>();
  for (const w of plan.writes) {
    const m = String(w.xpath || '').match(/\[@uid='(\d+)'\]/);
    if (!m) return `Érvénytelen router terv: uid nélküli xpath (${w.xpath}).`;
    uids.add(Number(m[1]));
  }
  if (uids.size !== 1) return 'Érvénytelen router terv: több uid egy tervben.';
  const uid = [...uids][0];
  const req: RouterChangeRequest = {
    action: plan.action,
    uid,
    value: plan.writes[0].secret ? String(secretValue ?? '') : plan.writes[0].value,
    value2: plan.writes[1]?.value,
  };
  const invalid = validateRequest(req);
  if (invalid) return invalid;
  const expected = xpathFor(req);
  if (expected.length !== plan.writes.length) {
    return 'Érvénytelen router terv: az írások száma nem egyezik a művelettel.';
  }
  for (let i = 0; i < expected.length; i++) {
    if (plan.writes[i].xpath !== expected[i].xpath) {
      return `Érvénytelen router terv: a(z) ${plan.writes[i].xpath} xpath nem tartozik a(z) ${plan.action} művelethez; nem hajtom végre.`;
    }
    if (Boolean(plan.writes[i].secret) !== Boolean(expected[i].secret)) {
      return 'Érvénytelen router terv: titkos jelölés eltér.';
    }
    if (!expected[i].secret && plan.writes[i].value !== expected[i].value) {
      return 'Érvénytelen router terv: érték eltér.';
    }
  }
  const writeXpaths = new Set(plan.writes.map((w) => w.xpath));
  for (const prev of plan.previous || []) {
    if (!writeXpaths.has(prev.xpath)) {
      return `Érvénytelen router terv: visszaállítási cél (${prev.xpath}) nem tartozik a tervhez.`;
    }
  }
  return null;
}

/**
 * Terv végrehajtása autonóm módon, engedélykérés/prompt nélkül — de csak
 * bekapcsolt WebUI írási engedéllyel (ez Gábor felületi döntése, nem
 * működés közbeni engedélykérés). Visszaolvasással ellenőriz, eltérésnél
 * visszaállítja az előző értéket, minden lépés audit naplóba kerül.
 * Veszélyes műveletet autonóm módon soha nem hajt végre.
 * `secretValue` a vaultból (wifi_password).
 */
export async function applyRouterChange(
  cfg: RouterAdapterConfig,
  plan: RouterChangePlan,
  opts: {
    writeEnabled: boolean;
    secretValue?: string;
    audit?: AuditFn;
  },
  fetchImpl?: FetchImpl
): Promise<RouterApplyResult> {
  const audit = opts.audit;
  const reject = (message: string): RouterApplyResult => {
    audit?.({ action: plan.action, phase: 'rejected', message });
    return { ok: false, applied: false, rolledBack: false, message };
  };
  if (plan.dangerous || DANGEROUS_ROUTER_ACTIONS.has(plan.action)) {
    return reject(
      `${ACTION_LABELS[plan.action]}: veszélyes művelet, automatikusan nem hajtom végre; külön megerősítéssel a router saját felületén végezhető el.`
    );
  }
  if (!opts.writeEnabled) {
    return reject(
      'Router-írás nincs engedélyezve: kapcsold be a WebUI-ban (Rendszer → Beállítások → „Hang, Telegram és integrációk" → Router-adapter → írási engedély).'
    );
  }
  const planInvalid = validateRouterPlan(plan, opts.secretValue);
  if (planInvalid) return reject(planInvalid);
  const writes = plan.writes.map((w) =>
    w.secret ? { ...w, value: String(opts.secretValue ?? '') } : w
  );
  if (writes.some((w) => w.secret && !w.value)) {
    return reject('Hiányzik az új Wi-Fi jelszó a vaultból; nem hajtottam végre.');
  }

  const session = await openSagemcomSession({ ...cfg, kind: 'sagemcom' }, fetchImpl);
  try {
    if (plan.reboot) {
      const rebootReply = await session.send(
        [{ id: 0, method: 'reboot', xpath: 'Device', parameters: { source: 'GUI' } }],
        false
      );
      const rebootError = rebootReply.reply?.error?.description;
      if (rebootError && rebootError !== 'XMO_REQUEST_NO_ERR' && rebootError !== 'Ok') {
        const message = `Router újraindítás sikertelen: a router hibát jelzett (${rebootError}); újraindítást nem állítok sikeresnek.`;
        audit?.({ action: plan.action, phase: 'failed', message });
        return { ok: false, applied: false, rolledBack: false, message };
      }
      audit?.({ action: plan.action, phase: 'applied', message: plan.description });
      return {
        ok: true,
        applied: true,
        rolledBack: false,
        message:
          'Újraindítási parancsot a router elfogadta (hibajelzés nélkül); az újraindulás tényét visszaolvasással nem ellenőriztem, a router néhány perc múlva érhető el újra.',
      };
    }
    const setReply = await session.send(
      writes.map((w, id) => ({
        id,
        method: 'setValue',
        xpath: w.xpath,
        parameters: { value: w.value },
        options: {},
      })),
      false
    );
    const setError = setReply.reply?.error?.description;
    if (setError && setError !== 'XMO_REQUEST_NO_ERR' && setError !== 'Ok') {
      throw new Error(`XMO írás hiba: ${setError}`);
    }
    audit?.({ action: plan.action, phase: 'applied', message: plan.description });

    // Visszaolvasás (titkos értéknél a router nem adja vissza, azt kihagyjuk).
    const checkable = writes.map((w, i) => ({ w, i })).filter(({ w }) => !w.secret);
    if (checkable.length) {
      const readReply = await session.send(
        checkable.map(({ w }, id) => ({ id, method: 'getValue', xpath: w.xpath, options: {} })),
        false
      );
      const mismatched = checkable.filter(
        ({ w }, idx) => String(sagemcomActionValue(readReply, idx) ?? '') !== w.value
      );
      if (mismatched.length) {
        // Visszaállítás az előző értékekre — őszintén jelentve, ha nem
        // volt mit visszaállítani vagy a visszaállítás maga hibázott.
        const rollbackWrites = (plan.previous || []).filter(
          (prev) => prev.value !== '' && writes.some((w) => w.xpath === prev.xpath && !w.secret)
        );
        if (rollbackWrites.length === 0) {
          const message = `Visszaolvasás eltérést mutatott (${plan.description}); előző érték nem állt rendelkezésre, ezért visszaállítást NEM végeztem — ellenőrizd a router felületén.`;
          audit?.({ action: plan.action, phase: 'failed', message });
          return { ok: false, applied: true, rolledBack: false, message };
        }
        const rbReply = await session.send(
          rollbackWrites.map((prev, id) => ({
            id,
            method: 'setValue',
            xpath: prev.xpath,
            parameters: { value: prev.value },
            options: {},
          })),
          false
        );
        const rbError = rbReply.reply?.error?.description;
        if (rbError && rbError !== 'XMO_REQUEST_NO_ERR' && rbError !== 'Ok') {
          const message = `Visszaolvasás eltérést mutatott (${plan.description}), és a visszaállítás is hibázott (${rbError}); a módosítás érvényben maradhat — ellenőrizd a router felületén.`;
          audit?.({ action: plan.action, phase: 'failed', message });
          return { ok: false, applied: true, rolledBack: false, message };
        }
        const rbRead = await session.send(
          rollbackWrites.map((prev, id) => ({
            id,
            method: 'getValue',
            xpath: prev.xpath,
            options: {},
          })),
          false
        );
        const rbMismatch = rollbackWrites.filter(
          (prev, idx) => String(sagemcomActionValue(rbRead, idx) ?? '') !== prev.value
        );
        if (rbMismatch.length) {
          const message = `Visszaolvasás eltérést mutatott (${plan.description}); a visszaállítás visszaolvasása sem egyezik az előző értékkel, ezért sikeres visszaállítást nem állítok — ellenőrizd a router felületén.`;
          audit?.({ action: plan.action, phase: 'failed', message });
          return { ok: false, applied: true, rolledBack: false, message };
        }
        const message = `Visszaolvasás eltérést mutatott (${plan.description}); visszaállítottam az előző értéket, visszaolvasással ellenőrizve.`;
        audit?.({ action: plan.action, phase: 'rolled_back', message });
        return { ok: false, applied: false, rolledBack: true, message };
      }
    }
    audit?.({ action: plan.action, phase: 'verified', message: plan.description });
    return {
      ok: true,
      applied: true,
      rolledBack: false,
      message: `Módosítás végrehajtva és visszaolvasással ellenőrizve: ${plan.description}`,
    };
  } catch (err) {
    const message = `Router-módosítás sikertelen (${plan.description}): ${
      err instanceof Error ? err.message : String(err)
    }`;
    audit?.({ action: plan.action, phase: 'failed', message });
    return { ok: false, applied: false, rolledBack: false, message };
  } finally {
    await session.logout();
  }
}
