// NovaSwarm 0.9.34 B csomag: connectors olvasás-only MCP.
//
// MiniCRM, Unas, Billingo, NAV és Wise olvasás-only connector
// regiszter és adapter-mag injektált fetch-csel:
// - végpont-tervek KIZÁRÓLAG GET / olvasó (query) műveletekkel;
//   a NAV és az Unas lekérdezései technikailag POST-tal mennek, de
//   tartalmilag olvasók (mutating: false), beküldés nincs köztük;
// - írás, számlakiállítás, bevallás/adatszolgáltatás-beküldés és
//   pénzmozgás ebben a csomagban MINDEN esetben elutasítva, a külön
//   jóváhagyási kapura hivatkozva — jóváhagyás-jelzés sem nyitja ki;
// - Wise átutalás csak előkészítés-terv (validálás + előterjesztés),
//   végrehajtás nélkül, végrehajtható kérés nem készül belőle;
// - hitelesítés csak vault kulcsnév-hivatkozással, titok soha nem
//   szerepel tervben, fejlécben, válaszban vagy napló-szövegben;
// - válasz-redaktálás (IBAN, bankszámlaszám, token/kulcs maszkolás),
// - lapozás, rate-limit, probe-döntés backoffal;
// - minden connector alapból KI állapotban van: engedélyezés és a
//   vault-kulcs megléte nélkül az adapter fetch-et sem hív.
// A fetch injektált: a mag determinisztikusan tesztelhető, hálózati
// hívást önmagától nem indít, fájlt nem ír, időt csak injektálva kap.

/* ------------------------------------------------------------ */
/* Közös segédek                                                 */
/* ------------------------------------------------------------ */

export function normalizeHu934b(text: string): string {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function clampInt934b(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function isRecord934b(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/* ------------------------------------------------------------ */
/* (1) Olvasás-only connector regiszter                          */
/* ------------------------------------------------------------ */

export type ConnectorId934b =
  | "minicrm" | "unas" | "billingo" | "nav" | "wise";

export interface ReadEndpoint934b {
  id: string;
  labelHu: string;
  /** GET, vagy olvasó query (NAV/Unas: POST szállítás, olvasó tartalom). */
  method: "GET" | "POST";
  /** true, ha a POST csak lekérdezés-szállítás, nem írás. */
  queryOnly: boolean;
  pathTemplate: string;
  pathParams: string[];
  queryParams: string[];
  pagination: "page" | "cursor" | "none";
  responseHu: string;
  mutating: false;
  requiresApproval: false;
}

export interface RateLimit934b {
  maxRequests: number;
  windowSeconds: number;
  minIntervalMs: number;
  burst: number;
}

export interface ReadOnlyConnector934b {
  id: ConnectorId934b;
  name: string;
  purposeHu: string;
  baseUrl: string;
  status: "off";
  enabledByDefault: false;
  /** Csak kulcsNÉV-hivatkozás a vaultra; értéket soha nem tartalmaz. */
  vaultKeyName: string;
  additionalVaultKeyNames: string[];
  authSchemeHu: string;
  authHeaderName: string;
  endpoints: ReadEndpoint934b[];
  /** Ebben a csomagban tiltott műveletek (jóváhagyási kapu mögött). */
  forbiddenOpsHu: string[];
  moneyMovement: boolean;
  maxPageSize: number;
  rateLimit: RateLimit934b;
  probeMinIntervalMs: number;
  noteHu: string;
}

function ep934b(
  id: string, labelHu: string, method: "GET" | "POST",
  pathTemplate: string, opts: Partial<ReadEndpoint934b> = {},
): ReadEndpoint934b {
  return {
    id, labelHu, method,
    queryOnly: method === "POST",
    pathTemplate,
    pathParams: opts.pathParams ?? [],
    queryParams: opts.queryParams ?? [],
    pagination: opts.pagination ?? "none",
    responseHu: opts.responseHu ?? "JSON válasz, redaktálva.",
    mutating: false,
    requiresApproval: false,
  };
}

export const READONLY_CONNECTORS_934B: ReadOnlyConnector934b[] = [
  {
    id: "minicrm", name: "MiniCRM",
    purposeHu: "Ügyfelek, projektek és feladatok olvasása.",
    baseUrl: "https://r3.minicrm.hu",
    status: "off", enabledByDefault: false,
    vaultKeyName: "vault:minicrm.api_key",
    additionalVaultKeyNames: ["vault:minicrm.system_id"],
    authSchemeHu: "Rendszerazonosító + API-kulcs (Basic), mindkettő " +
      "csak vault kulcsnév-hivatkozással; érték nem kerül a tervbe.",
    authHeaderName: "Authorization",
    endpoints: [
      ep934b("contacts_list", "Ügyfelek listázása", "GET",
        "/Api/R3/Contact", { pagination: "page",
          queryParams: ["CategoryId", "UpdatedSince", "Page"],
          responseHu: "Ügyfél-lista; elérhetőségek redaktálva." }),
      ep934b("contact_get", "Ügyfél adatlapja", "GET",
        "/Api/R3/Contact/{contactId}", { pathParams: ["contactId"] }),
      ep934b("projects_list", "Projektek/folyamatok listázása", "GET",
        "/Api/R3/Project", { pagination: "page",
          queryParams: ["CategoryId", "StatusId", "Page"] }),
      ep934b("project_get", "Projekt adatlapja", "GET",
        "/Api/R3/Project/{projectId}", { pathParams: ["projectId"] }),
      ep934b("tasks_list", "Feladatok listázása", "GET",
        "/Api/R3/ToDo", { pagination: "page",
          queryParams: ["UserId", "Page"] }),
    ],
    forbiddenOpsHu: ["ügyfél létrehozása/módosítása",
      "folyamat léptetése", "feladat létrehozása/lezárása",
      "tömeges e-mail küldése"],
    moneyMovement: false, maxPageSize: 100,
    rateLimit: { maxRequests: 60, windowSeconds: 60,
      minIntervalMs: 250, burst: 5 },
    probeMinIntervalMs: 15 * 60_000,
    noteHu: "Olvasás-only: rögzítés és státuszléptetés kapu mögött.",
  },
  {
    id: "unas", name: "Unas",
    purposeHu: "Webshop rendelések, termékek és készlet olvasása.",
    baseUrl: "https://api.unas.eu",
    status: "off", enabledByDefault: false,
    vaultKeyName: "vault:unas.api_key",
    additionalVaultKeyNames: [],
    authSchemeHu: "API-kulcsból kért token; a kulcs csak vault " +
      "kulcsnév-hivatkozás, token értéke nem naplózható.",
    authHeaderName: "Authorization",
    endpoints: [
      ep934b("orders_list", "Rendelések lekérdezése", "POST",
        "/shop/getOrder", { pagination: "page",
          queryParams: ["Status", "DateStart", "DateEnd", "LimitStart"],
          responseHu: "XML/JSON rendelés-lista; vevőadatok redaktálva." }),
      ep934b("products_list", "Termékek lekérdezése", "POST",
        "/shop/getProduct", { pagination: "page",
          queryParams: ["State", "LimitStart"] }),
      ep934b("stock_get", "Készlet lekérdezése", "POST",
        "/shop/getStock", { queryParams: ["Sku"] }),
      ep934b("customers_list", "Vevők lekérdezése", "POST",
        "/shop/getCustomer", { pagination: "page",
          queryParams: ["Email", "LimitStart"],
          responseHu: "Vevő-lista; elérhetőségek redaktálva." }),
    ],
    forbiddenOpsHu: ["termék/ár/készlet módosítása",
      "rendelés státusz módosítása", "számla/díjbekérő kiállítása",
      "kupon létrehozása"],
    moneyMovement: false, maxPageSize: 100,
    rateLimit: { maxRequests: 30, windowSeconds: 60,
      minIntervalMs: 500, burst: 3 },
    probeMinIntervalMs: 15 * 60_000,
    noteHu: "A POST itt lekérdezés-szállítás (get*), nem írás; " +
      "set* végpont tervben sem szerepel.",
  },
  {
    id: "billingo", name: "Billingo",
    purposeHu: "Számlák, partnerek és bevétel olvasása.",
    baseUrl: "https://api.billingo.hu/v3",
    status: "off", enabledByDefault: false,
    vaultKeyName: "vault:billingo.api_key",
    additionalVaultKeyNames: [],
    authSchemeHu: "API-kulcs fejlécben, csak vault kulcsnév-" +
      "hivatkozással; érték nem kerül a tervbe.",
    authHeaderName: "X-API-KEY",
    endpoints: [
      ep934b("documents_list", "Bizonylatok/számlák listázása", "GET",
        "/documents", { pagination: "page",
          queryParams: ["page", "per_page", "type", "payment_status",
            "start_date", "end_date"] }),
      ep934b("document_get", "Bizonylat részletei", "GET",
        "/documents/{documentId}", { pathParams: ["documentId"] }),
      ep934b("partners_list", "Partnerek listázása", "GET",
        "/partners", { pagination: "page",
          queryParams: ["page", "per_page", "query"] }),
      ep934b("products_list", "Termékek listázása", "GET",
        "/products", { pagination: "page",
          queryParams: ["page", "per_page", "query"] }),
      ep934b("bank_accounts_list", "Bankszámlák listázása", "GET",
        "/bank-accounts", { pagination: "page",
          queryParams: ["page", "per_page"],
          responseHu: "Bankszámla-lista; számlaszám/IBAN maszkolva." }),
    ],
    forbiddenOpsHu: ["számla kiállítása", "számla sztornózása",
      "díjbekérő kiállítása", "partner létrehozása/módosítása",
      "fizetési státusz módosítása"],
    moneyMovement: false, maxPageSize: 100,
    rateLimit: { maxRequests: 60, windowSeconds: 60,
      minIntervalMs: 250, burst: 5 },
    probeMinIntervalMs: 15 * 60_000,
    noteHu: "Számlakiállítás ebben a csomagban soha nem indul, " +
      "jóváhagyási kapu mögötti külön folyamat dolga.",
  },
  {
    id: "nav", name: "NAV",
    purposeHu: "Online Számla adatszolgáltatás állapotának és " +
      "adózó adatoknak az olvasása.",
    baseUrl: "https://api.onlineszamla.nav.gov.hu/invoiceService/v3",
    status: "off", enabledByDefault: false,
    vaultKeyName: "vault:nav.technical_user",
    additionalVaultKeyNames: ["vault:nav.signing_key",
      "vault:nav.exchange_key"],
    authSchemeHu: "Technikai felhasználó + aláíró/cserekulcs, csak " +
      "vault kulcsnév-hivatkozásokkal; aláírás a vault-oldalon " +
      "készül, titok nem kerül a tervbe.",
    authHeaderName: "Authorization",
    endpoints: [
      ep934b("invoice_digest_query", "Számla-kivonatok lekérdezése",
        "POST", "/queryInvoiceDigest", { pagination: "page",
          queryParams: ["page", "invoiceDirection", "dateFrom",
            "dateTo"] }),
      ep934b("invoice_data_query", "Számla-adat lekérdezése", "POST",
        "/queryInvoiceData", { queryParams: ["invoiceNumber",
          "invoiceDirection", "supplierTaxNumber"] }),
      ep934b("taxpayer_query", "Adózó lekérdezése", "POST",
        "/queryTaxpayer", { queryParams: ["taxNumber"] }),
      ep934b("transaction_status_query",
        "Adatszolgáltatás státusz lekérdezése", "POST",
        "/queryTransactionStatus", { queryParams: ["transactionId"] }),
    ],
    forbiddenOpsHu: ["számla-adatszolgáltatás beküldése (manageInvoice)",
      "bevallás benyújtása", "nyugta-adatszolgáltatás beküldése",
      "technikai felhasználó módosítása"],
    moneyMovement: false, maxPageSize: 100,
    rateLimit: { maxRequests: 20, windowSeconds: 60,
      minIntervalMs: 1000, burst: 2 },
    probeMinIntervalMs: 30 * 60_000,
    noteHu: "Csak query* lekérdezések; beküldés (bevallás/" +
      "adatszolgáltatás) ebben a csomagban elutasítva.",
  },
  {
    id: "wise", name: "Wise",
    purposeHu: "Profil, egyenleg, aktivitás és árfolyam olvasása; " +
      "átutalás csak előkészítés-tervként.",
    baseUrl: "https://api.wise.com",
    status: "off", enabledByDefault: false,
    vaultKeyName: "vault:wise.api_credential",
    additionalVaultKeyNames: [],
    authSchemeHu: "API-token Bearer fejlécben, csak vault kulcsnév-" +
      "hivatkozással; érték nem kerül a tervbe.",
    authHeaderName: "Authorization",
    endpoints: [
      ep934b("profiles_list", "Profilok listázása", "GET",
        "/v1/profiles"),
      ep934b("balances_list", "Egyenlegek listázása", "GET",
        "/v4/profiles/{profileId}/balances",
        { pathParams: ["profileId"],
          responseHu: "Egyenlegek; számlaszám/IBAN maszkolva." }),
      ep934b("activities_list", "Aktivitások/tranzakciók listázása",
        "GET", "/v1/profiles/{profileId}/activities",
        { pathParams: ["profileId"], pagination: "cursor",
          queryParams: ["cursor", "size", "status"] }),
      ep934b("rates_get", "Árfolyam lekérdezése", "GET", "/v1/rates",
        { queryParams: ["source", "target", "time"] }),
      ep934b("recipients_list", "Kedvezményezettek listázása", "GET",
        "/v1/accounts", { pagination: "page",
          queryParams: ["profile", "currency"],
          responseHu: "Kedvezményezettek; IBAN/számlaszám maszkolva." }),
    ],
    forbiddenOpsHu: ["átutalás végrehajtása", "kedvezményezett " +
      "létrehozása", "kártya létrehozása/módosítása",
      "egyenleg-átvezetés végrehajtása"],
    moneyMovement: true, maxPageSize: 100,
    rateLimit: { maxRequests: 30, windowSeconds: 60,
      minIntervalMs: 500, burst: 3 },
    probeMinIntervalMs: 15 * 60_000,
    noteHu: "Pénzmozgás nem hajtható végre; átutalásból csak " +
      "jóváhagyásra előterjeszthető terv készül.",
  },
];

export function connector934bById(id: string): ReadOnlyConnector934b | null {
  const key = normalizeHu934b(id).replace(/[^a-z]/g, "");
  return READONLY_CONNECTORS_934B.find((c) => c.id === key) ?? null;
}

export function endpoint934bById(
  connectorId: string, endpointId: string,
): ReadEndpoint934b | null {
  const conn = connector934bById(connectorId);
  if (!conn) return null;
  return conn.endpoints.find((e) => e.id === endpointId) ?? null;
}

/* ------------------------------------------------------------ */
/* (2) Művelet-osztályozás és jóváhagyási kapu                   */
/* ------------------------------------------------------------ */

export type OperationKind934b =
  | "read" | "write" | "invoice_issue" | "tax_filing"
  | "money_movement" | "unknown";

const MONEY_RE_934B =
  /(utal|atutal|fizess|fizetes indit|penzmozgas|transfer|payout|send money|kifizet)/;
const INVOICE_RE_934B =
  /(szamla kiallit|szamlat kiallit|kiallits.*szamla|szamla sztorn|dijbekero kiallit|invoice (issue|create)|issue invoice|credit note)/;
const TAX_RE_934B =
  /(bevall|adatszolgaltatas bekuld|bekuld.*nav|manageinvoice|tax return|file.*return|nyugta.*bekuld)/;
const WRITE_RE_934B =
  /(letrehoz|modosit|torol|frissit|rogzit|leptet|kuldj|kuldes|create|update|delete|patch|put|post|setorder|setproduct|setstock|setcustomer|statusz.*(valt|modosit)|ar.*modosit)/;
const READ_RE_934B =
  /(olvas|listaz|lekerdez|keres|mutat|egyenleg|arfolyam|statusz|read|list|get|query|fetch|show)/;

/** Szabad szövegű művelet besorolása; a tiltott osztályok nyernek. */
export function classifyOperation934b(text: string): OperationKind934b {
  const t = normalizeHu934b(text);
  if (!t) return "unknown";
  if (MONEY_RE_934B.test(t)) return "money_movement";
  if (INVOICE_RE_934B.test(t)) return "invoice_issue";
  if (TAX_RE_934B.test(t)) return "tax_filing";
  if (WRITE_RE_934B.test(t)) return "write";
  if (READ_RE_934B.test(t)) return "read";
  return "unknown";
}

export interface GateDecision934b {
  ok: boolean;
  allowed: boolean;
  gated: boolean;
  kind: OperationKind934b;
  reasonHu: string;
  stepsHu: string[];
}

const FORBIDDEN_LABEL_HU_934B: Record<string, string> = {
  write: "Írás",
  invoice_issue: "Számlakiállítás",
  tax_filing: "Bevallás/adatszolgáltatás-beküldés",
  money_movement: "Pénzmozgás",
};

/**
 * Kapu-döntés. Olvasás csak bekapcsolt connectorral és meglévő
 * vault-kulccsal mehet. Írás/számlakiállítás/bevallás/pénzmozgás
 * MINDEN esetben elutasítva ebben a csomagban — az `approved` jelzés
 * sem nyitja ki, csak a külön jóváhagyási kapu folyamatára mutat.
 */
export function gateDecision934b(
  connectorId: string,
  input: { operation: string; enabled?: boolean;
    vaultKeyPresent?: boolean; approved?: boolean },
): GateDecision934b {
  const conn = connector934bById(connectorId);
  const kind = classifyOperation934b(input.operation);
  if (!conn) {
    return { ok: false, allowed: false, gated: true, kind,
      reasonHu: `Ismeretlen connector: ${connectorId}. Ismert: ` +
        READONLY_CONNECTORS_934B.map((c) => c.id).join(", ") + ".",
      stepsHu: [] };
  }
  if (kind !== "read") {
    const label = kind === "unknown"
      ? "Nem besorolható művelet" : FORBIDDEN_LABEL_HU_934B[kind];
    return { ok: true, allowed: false, gated: true, kind,
      reasonHu: `${conn.name}: ${label} ebben az olvasás-only ` +
        "csomagban minden esetben elutasítva. Végrehajtás csak " +
        "külön jóváhagyási kapu folyamatában, Gábor kifejezett " +
        "jóváhagyásával történhet — ez a modul azt nem hajtja végre" +
        (input.approved
          ? " (a jóváhagyás-jelzés itt nem nyit kaput)." : "."),
      stepsHu: ["művelet előterjesztése jóváhagyási kapura",
        "Gábor kifejezett jóváhagyása",
        "végrehajtás külön, kapuzott folyamatban, visszaigazolással"] };
  }
  if (!input.enabled) {
    return { ok: true, allowed: false, gated: true, kind,
      reasonHu: `${conn.name} alapból KI van kapcsolva; olvasás is ` +
        "csak Gábor általi bekapcsolás után indul.",
      stepsHu: [`${conn.name} bekapcsolása Gábor által`,
        `kulcs a vaultba (${conn.vaultKeyName}), soha nem chatbe`,
        "olvasási próba (probe)"] };
  }
  if (!input.vaultKeyPresent) {
    return { ok: true, allowed: false, gated: true, kind,
      reasonHu: `${conn.name}: a vault-kulcs (${conn.vaultKeyName}) ` +
        "nincs meg; hitelesítés kulcsnév-hivatkozással történik, " +
        "titok bekérése chatben tilos.",
      stepsHu: ["kulcs létrehozása a szolgáltatónál (Gábor lépése)",
        "kulcs mentése a vaultba", "olvasási próba (probe)"] };
  }
  return { ok: true, allowed: true, gated: false, kind,
    reasonHu: `${conn.name}: olvasás engedélyezve (bekapcsolva, ` +
      "vault-kulcs megvan).", stepsHu: [] };
}

/* ------------------------------------------------------------ */
/* (3) Lapozás                                                   */
/* ------------------------------------------------------------ */

export interface PaginationPlan934b {
  style: "page" | "cursor" | "none";
  page: number;
  pageSize: number;
  offset: number;
  cursor: string | null;
  total: number | null;
  totalPages: number | null;
  hasNext: boolean | null;
  nextPage: number | null;
  prevPage: number | null;
  warningsHu: string[];
}

export function planPagination934b(
  connectorId: string,
  input: { page?: number; pageSize?: number; cursor?: string;
    total?: number; style?: "page" | "cursor" | "none" } = {},
): PaginationPlan934b {
  const conn = connector934bById(connectorId);
  const maxPageSize = conn?.maxPageSize ?? 100;
  const warningsHu: string[] = [];
  const rawSize = input.pageSize ?? 25;
  const pageSize = clampInt934b(rawSize, 1, maxPageSize);
  if (pageSize !== rawSize) {
    warningsHu.push(`Oldalméret ${rawSize}-ról ${pageSize}-re ` +
      `korlátozva (max ${maxPageSize}).`);
  }
  const page = clampInt934b(input.page ?? 1, 1, 100_000);
  if ((input.page ?? 1) < 1) warningsHu.push("Oldalszám legalább 1.");
  let cursor: string | null = null;
  if (input.cursor !== undefined) {
    const c = String(input.cursor);
    if (c.length > 512 || /[\s<>]/.test(c)) {
      warningsHu.push("Érvénytelen cursor eldobva.");
    } else if (c) cursor = c;
  }
  const total = typeof input.total === "number" &&
    Number.isFinite(input.total) && input.total >= 0
    ? Math.trunc(input.total) : null;
  const totalPages = total === null ? null
    : Math.max(1, Math.ceil(total / pageSize));
  const hasNext = totalPages === null ? null : page < totalPages;
  return {
    style: input.style ?? "page",
    page, pageSize, offset: (page - 1) * pageSize, cursor,
    total, totalPages, hasNext,
    nextPage: hasNext ? page + 1 : null,
    prevPage: page > 1 ? page - 1 : null,
    warningsHu,
  };
}

/* ------------------------------------------------------------ */
/* (4) Olvasási kérés-terv (titok nélkül)                        */
/* ------------------------------------------------------------ */

export interface ReadRequestPlan934b {
  ok: boolean;
  allowed: boolean;
  gated: boolean;
  reasonHu: string;
  connectorId: string;
  endpointId: string;
  pagination: PaginationPlan934b | null;
  request: {
    method: "GET" | "POST";
    url: string;
    headers: Record<string, string>;
    /** Csak kulcsnév-hivatkozás; a titkot a vault-oldal oldja fel. */
    vaultKeyRef: string;
    mutating: false;
  } | null;
  warningsHu: string[];
}

const SECRET_PARAM_RE_934B =
  /(token|secret|password|passwd|api[-_]?key|authorization|credential|private)/i;

export function planReadRequest934b(
  connectorId: string, endpointId: string,
  params: Record<string, string | number | undefined> = {},
  options: { enabled?: boolean; vaultKeyPresent?: boolean;
    page?: number; pageSize?: number; cursor?: string } = {},
): ReadRequestPlan934b {
  const conn = connector934bById(connectorId);
  const base: ReadRequestPlan934b = {
    ok: false, allowed: false, gated: true, reasonHu: "",
    connectorId, endpointId, pagination: null, request: null,
    warningsHu: [],
  };
  if (!conn) {
    return { ...base, reasonHu: `Ismeretlen connector: ${connectorId}.` };
  }
  const ep = endpoint934bById(connectorId, endpointId);
  if (!ep) {
    return { ...base, reasonHu: `${conn.name}: ismeretlen vagy nem ` +
      `olvasó végpont: ${endpointId}. Olvasó végpontok: ` +
      conn.endpoints.map((e) => e.id).join(", ") + "." };
  }
  const gate = gateDecision934b(connectorId, {
    operation: `olvasás ${ep.labelHu}`,
    enabled: options.enabled, vaultKeyPresent: options.vaultKeyPresent,
  });
  if (!gate.allowed) return { ...base, reasonHu: gate.reasonHu };

  const warningsHu: string[] = [];
  let path = ep.pathTemplate;
  for (const name of ep.pathParams) {
    const value = params[name];
    if (value === undefined || String(value).trim() === "") {
      return { ...base, reasonHu: `${conn.name} ${ep.id}: hiányzó ` +
        `útvonal-paraméter: ${name}.` };
    }
    const raw = String(value);
    if (/[/\\]|\.\./.test(raw)) {
      return { ...base, reasonHu: `${conn.name} ${ep.id}: érvénytelen ` +
        `${name} érték (útvonal-bejárás tiltva).` };
    }
    path = path.replace(`{${name}}`, encodeURIComponent(raw));
  }

  const pagination = planPagination934b(connectorId, {
    page: options.page, pageSize: options.pageSize,
    cursor: options.cursor, style: ep.pagination,
  });
  warningsHu.push(...pagination.warningsHu);

  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || ep.pathParams.includes(key)) continue;
    if (SECRET_PARAM_RE_934B.test(key)) {
      return { ...base, reasonHu: `${conn.name} ${ep.id}: titok jellegű ` +
        `paraméter (${key}) nem kerülhet kérésbe; hitelesítés csak ` +
        `vault kulcsnév-hivatkozással (${conn.vaultKeyName}).` };
    }
    if (!ep.queryParams.includes(key)) {
      warningsHu.push(`Ismeretlen query-paraméter kihagyva: ${key}.`);
      continue;
    }
    query.set(key, String(value));
  }
  if (ep.pagination === "page") {
    if (!query.has("page") && !query.has("Page") &&
        !query.has("LimitStart")) {
      query.set(conn.id === "minicrm" ? "Page" : "page",
        String(pagination.page));
    }
    if (!query.has("per_page") && conn.id === "billingo") {
      query.set("per_page", String(pagination.pageSize));
    }
  }
  if (ep.pagination === "cursor" && pagination.cursor &&
      !query.has("cursor")) {
    query.set("cursor", pagination.cursor);
  }

  const qs = query.toString();
  const url = conn.baseUrl + path + (qs ? `?${qs}` : "");
  return {
    ok: true, allowed: true, gated: false,
    reasonHu: `${conn.name} ${ep.id}: olvasó kérés-terv kész ` +
      `(${ep.method}${ep.queryOnly ? ", query-only" : ""}).`,
    connectorId: conn.id, endpointId: ep.id, pagination,
    request: {
      method: ep.method, url,
      headers: {
        Accept: "application/json",
        [conn.authHeaderName]: `[${conn.vaultKeyName}]`,
      },
      vaultKeyRef: conn.vaultKeyName,
      mutating: false,
    },
    warningsHu,
  };
}

/* ------------------------------------------------------------ */
/* (5) Redaktálás: IBAN, számlaszám, token maszkolás             */
/* ------------------------------------------------------------ */

export function maskIban934b(iban: string): string {
  const compact = String(iban ?? "").replace(/[\s-]/g, "").toUpperCase();
  if (compact.length < 8) return "[maszkolt IBAN]";
  return `${compact.slice(0, 4)} **** **** ${compact.slice(-4)}`;
}

export function maskToken934b(token: string): string {
  const t = String(token ?? "");
  if (t.length < 8) return "[maszkolt]";
  return `${t.slice(0, 2)}…[maszkolt, ${t.length} karakter]`;
}

const IBAN_IN_TEXT_RE_934B =
  /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g;
const HU_ACCOUNT_RE_934B = /\b\d{8}-\d{8}(?:-\d{8})?\b/g;
const BEARER_RE_934B = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const SECRET_KV_RE_934B =
  /\b(token|api[-_]?key|secret|password|authorization)\b\s*[:=]\s*\S+/gi;
const SECRET_KEY_RE_934B =
  /(token|secret|password|passwd|api[-_]?key|authorization|credential|private[-_]?key|signing)/i;
const IBAN_KEY_RE_934B = /(iban|account[-_]?(number|no)|szamlaszam|bankszamla)/i;

export function redactText934b(text: string): string {
  return String(text ?? "")
    .replace(BEARER_RE_934B, "$1 [maszkolt]")
    .replace(SECRET_KV_RE_934B, "$1=[maszkolt]")
    .replace(IBAN_IN_TEXT_RE_934B, (m) => maskIban934b(m))
    .replace(HU_ACCOUNT_RE_934B, (m) => {
      const digits = m.replace(/-/g, "");
      return `****-****-${digits.slice(-4)}`;
    });
}

/** Mély redaktálás: titok-kulcsok és IBAN/számlaszám értékek maszkolva. */
export function redact934b<T>(value: T, depth = 0): T {
  if (depth > 12) return "[túl mély, maszkolva]" as T;
  if (typeof value === "string") return redactText934b(value) as T;
  if (Array.isArray(value)) {
    return value.map((v) => redact934b(v, depth + 1)) as T;
  }
  if (isRecord934b(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
      if (SECRET_KEY_RE_934B.test(key)) {
        out[key] = typeof v === "string" && v
          ? maskToken934b(v) : "[maszkolt]";
      } else if (IBAN_KEY_RE_934B.test(key) && typeof v === "string") {
        out[key] = maskIban934b(v);
      } else {
        out[key] = redact934b(v, depth + 1);
      }
    }
    return out as T;
  }
  return value;
}

/* ------------------------------------------------------------ */
/* (6) Rate-limit és újrapróbálás-terv                           */
/* ------------------------------------------------------------ */

export interface RateLimitDecision934b {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
  reasonHu: string;
}

/** Csúszóablakos rate-limit döntés injektált idővel (determinisztikus). */
export function rateLimitDecision934b(
  connectorId: string, historyMs: number[], nowMs: number,
): RateLimitDecision934b {
  const conn = connector934bById(connectorId);
  const limit = conn?.rateLimit ??
    { maxRequests: 30, windowSeconds: 60, minIntervalMs: 500, burst: 3 };
  const windowMs = limit.windowSeconds * 1000;
  const inWindow = historyMs
    .filter((t) => Number.isFinite(t) && nowMs - t < windowMs && t <= nowMs)
    .sort((a, b) => a - b);
  const last = inWindow[inWindow.length - 1];
  if (last !== undefined && nowMs - last < limit.minIntervalMs &&
      inWindow.length >= limit.burst) {
    return { allowed: false,
      remaining: Math.max(0, limit.maxRequests - inWindow.length),
      retryAfterMs: limit.minIntervalMs - (nowMs - last),
      reasonHu: "Túl sűrű hívás: minimális hívásköz kivárandó." };
  }
  if (inWindow.length >= limit.maxRequests) {
    const oldest = inWindow[0] ?? nowMs;
    return { allowed: false, remaining: 0,
      retryAfterMs: Math.max(0, windowMs - (nowMs - oldest)),
      reasonHu: `Rate-limit elérve (${limit.maxRequests}/` +
        `${limit.windowSeconds}s); várakozás szükséges.` };
  }
  return { allowed: true,
    remaining: limit.maxRequests - inWindow.length - 1,
    retryAfterMs: 0, reasonHu: "Rate-limit rendben." };
}

export interface RetryPlan934b {
  shouldRetry: boolean;
  delayMs: number;
  reasonHu: string;
}

/** Újrapróbálás csak olvasó kérésre, 429/5xx esetén, plafonnal. */
export function planRetry934b(input: {
  status: number; attempt: number; retryAfterSeconds?: number;
  mutating?: boolean;
}): RetryPlan934b {
  if (input.mutating) {
    return { shouldRetry: false, delayMs: 0,
      reasonHu: "Író/pénzmozgó kérés soha nem próbálható újra " +
        "automatikusan (ebben a csomagban ilyen kérés nincs is)." };
  }
  if (input.attempt >= 2) {
    return { shouldRetry: false, delayMs: 0,
      reasonHu: "Újrapróbálási plafon elérve (max 2)." };
  }
  if (input.status === 429) {
    const delay = clampInt934b(
      (input.retryAfterSeconds ?? 30) * 1000, 1000, 300_000);
    return { shouldRetry: true, delayMs: delay,
      reasonHu: "429: Retry-After kivárása után olvasás újra." };
  }
  if (input.status >= 500 && input.status <= 599) {
    return { shouldRetry: true,
      delayMs: 1000 * 2 ** clampInt934b(input.attempt, 0, 4),
      reasonHu: "Szerverhiba: exponenciális backoff olvasásra." };
  }
  return { shouldRetry: false, delayMs: 0,
    reasonHu: `${input.status}: nem újrapróbálható státusz.` };
}

/* ------------------------------------------------------------ */
/* (7) Probe-döntés                                              */
/* ------------------------------------------------------------ */

export interface ProbeDecision934b {
  shouldProbe: boolean;
  gated: boolean;
  reasonHu: string;
  nextProbeAfterMs: number | null;
  backoffMs: number;
}

/**
 * Probe csak bekapcsolt, vault-kulccsal rendelkező connectorra,
 * minimális köz és hibák utáni exponenciális backoff betartásával.
 * Alapból KI állapotban probe sincs.
 */
export function decideProbe934b(
  connectorId: string,
  input: { enabled?: boolean; vaultKeyPresent?: boolean;
    nowMs: number; lastProbeAtMs?: number;
    consecutiveFailures?: number; rateLimitedUntilMs?: number },
): ProbeDecision934b {
  const conn = connector934bById(connectorId);
  if (!conn) {
    return { shouldProbe: false, gated: true,
      reasonHu: `Ismeretlen connector: ${connectorId}.`,
      nextProbeAfterMs: null, backoffMs: 0 };
  }
  if (!input.enabled) {
    return { shouldProbe: false, gated: true,
      reasonHu: `${conn.name} alapból KI van kapcsolva: probe sem ` +
        "indul bekapcsolás nélkül.",
      nextProbeAfterMs: null, backoffMs: 0 };
  }
  if (!input.vaultKeyPresent) {
    return { shouldProbe: false, gated: true,
      reasonHu: `${conn.name}: vault-kulcs (${conn.vaultKeyName}) ` +
        "nélkül probe sem indul.",
      nextProbeAfterMs: null, backoffMs: 0 };
  }
  const failures = clampInt934b(input.consecutiveFailures ?? 0, 0, 10);
  const backoffMs = failures === 0 ? 0
    : Math.min(6 * 3600_000, 60_000 * 2 ** (failures - 1));
  const minGap = Math.max(conn.probeMinIntervalMs, backoffMs);
  const last = input.lastProbeAtMs;
  if (last !== undefined && input.nowMs - last < minGap) {
    return { shouldProbe: false, gated: false,
      reasonHu: `${conn.name}: probe túl korán lenne ` +
        `(min köz ${Math.round(minGap / 60_000)} perc` +
        (failures ? `, ${failures} hiba utáni backoff` : "") + ").",
      nextProbeAfterMs: last + minGap, backoffMs };
  }
  if (input.rateLimitedUntilMs !== undefined &&
      input.nowMs < input.rateLimitedUntilMs) {
    return { shouldProbe: false, gated: false,
      reasonHu: `${conn.name}: rate-limit miatt probe halasztva.`,
      nextProbeAfterMs: input.rateLimitedUntilMs, backoffMs };
  }
  return { shouldProbe: true, gated: false,
    reasonHu: `${conn.name}: olvasó probe indítható ` +
      `(${conn.endpoints[0]?.id ?? "első végpont"}).`,
    nextProbeAfterMs: null, backoffMs };
}

/* ------------------------------------------------------------ */
/* (8) Wise átutalás: csak előkészítés-terv                      */
/* ------------------------------------------------------------ */

const WISE_CURRENCIES_934B = ["HUF", "EUR", "USD", "GBP", "CHF"];

/** IBAN mod-97 ellenőrzés (csak formai, pénz nem mozog). */
export function isValidIban934b(iban: string): boolean {
  const compact = String(iban ?? "").replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(compact)) return false;
  const rearranged = compact.slice(4) + compact.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const code = ch >= "0" && ch <= "9"
      ? ch : String(ch.charCodeAt(0) - 55);
    for (const digit of code) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }
  return remainder === 1;
}

export interface WiseTransferPrep934b {
  ok: boolean;
  executable: false;
  requiresApproval: true;
  gated: true;
  errorsHu: string[];
  summaryHu: string;
  plan: {
    amount: number; currency: string;
    recipientName: string | null;
    recipientIbanMasked: string | null;
    reference: string | null;
    stepsHu: string[];
  } | null;
  /** Szándékosan null: végrehajtható kérés nem készül. */
  request: null;
}

/**
 * Wise átutalás előkészítése: validálás és jóváhagyásra
 * előterjeszthető összefoglaló. Végrehajtás nincs, kérés nem
 * készül, IBAN csak maszkolva szerepel a tervben.
 */
export function planWiseTransferPreparation934b(input: {
  amount: number; currency: string; recipientName?: string;
  recipientIban?: string; reference?: string;
}): WiseTransferPrep934b {
  const errorsHu: string[] = [];
  const currency = String(input.currency ?? "").toUpperCase().trim();
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    errorsHu.push("Az összegnek pozitív számnak kell lennie.");
  }
  if (input.amount > 100_000_000) {
    errorsHu.push("Az összeg meghaladja az előkészítési plafont.");
  }
  if (!WISE_CURRENCIES_934B.includes(currency)) {
    errorsHu.push(`Nem támogatott pénznem: ${currency || "(üres)"}. ` +
      `Támogatott: ${WISE_CURRENCIES_934B.join(", ")}.`);
  }
  let ibanMasked: string | null = null;
  if (input.recipientIban) {
    if (!isValidIban934b(input.recipientIban)) {
      errorsHu.push("A kedvezményezett IBAN formailag érvénytelen " +
        "(mod-97 ellenőrzés).");
    } else {
      ibanMasked = maskIban934b(input.recipientIban);
    }
  } else {
    errorsHu.push("Kedvezményezett IBAN megadása szükséges az " +
      "előkészítéshez (a tervben csak maszkolva szerepel).");
  }
  const recipientName = input.recipientName?.trim() || null;
  if (!recipientName) errorsHu.push("Kedvezményezett neve hiányzik.");
  const reference = input.reference?.trim().slice(0, 140) || null;

  if (errorsHu.length > 0) {
    return { ok: false, executable: false, requiresApproval: true,
      gated: true, errorsHu,
      summaryHu: "Wise átutalás-előkészítés hibás; végrehajtás " +
        "ebben a csomagban egyébként sem lehetséges.",
      plan: null, request: null };
  }
  const amountText = input.amount.toLocaleString("hu-HU");
  return {
    ok: true, executable: false, requiresApproval: true, gated: true,
    errorsHu: [],
    summaryHu: `Wise átutalás ELŐKÉSZÍTÉS (nem végrehajtás): ` +
      `${amountText} ${currency} → ${recipientName} ` +
      `(${ibanMasked})` +
      (reference ? `, közlemény: ${reference}` : "") +
      ". Végrehajtás csak külön jóváhagyási kapu folyamatában, " +
      "Gábor kifejezett jóváhagyásával.",
    plan: {
      amount: input.amount, currency, recipientName,
      recipientIbanMasked: ibanMasked, reference,
      stepsHu: [
        "terv előterjesztése Gábor felé (összeg, címzett, IBAN maszkolva)",
        "Gábor kifejezett jóváhagyása a jóváhagyási kapuban",
        "árfolyam és díj friss lekérdezése olvasással",
        "végrehajtás külön kapuzott folyamatban (nem ez a modul)",
        "visszaigazolás rögzítése redaktálva",
      ],
    },
    request: null,
  };
}

/* ------------------------------------------------------------ */
/* (9) MCP eszköz-leírók (olvasás-only)                          */
/* ------------------------------------------------------------ */

export interface McpTool934b {
  name: string;
  descriptionHu: string;
  connectorId: ConnectorId934b;
  endpointId: string | null;
  inputSchema: Record<string, unknown>;
  annotations: { readOnlyHint: true; destructiveHint: false;
    idempotentHint: true };
  executable: boolean;
}

export const READONLY_MCP_TOOLS_934B: McpTool934b[] = [
  ...READONLY_CONNECTORS_934B.flatMap((conn) =>
    conn.endpoints.map((ep): McpTool934b => ({
      name: `${conn.id}_read_${ep.id}`,
      descriptionHu: `${conn.name}: ${ep.labelHu} (olvasás-only, ` +
        "alapból kikapcsolva, vault-kulcs kell).",
      connectorId: conn.id, endpointId: ep.id,
      inputSchema: {
        type: "object",
        properties: Object.fromEntries([
          ...ep.pathParams.map((p) => [p, { type: "string" }]),
          ...ep.queryParams.map((p) => [p, { type: "string" }]),
          ["page", { type: "integer", minimum: 1 }],
          ["pageSize", { type: "integer", minimum: 1,
            maximum: conn.maxPageSize }],
        ]),
        required: ep.pathParams,
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, destructiveHint: false,
        idempotentHint: true },
      executable: true,
    }))),
  {
    name: "wise_transfer_prepare",
    descriptionHu: "Wise átutalás előkészítés-terve validálással; " +
      "végrehajtás nincs, jóváhagyási kapu kell hozzá.",
    connectorId: "wise", endpointId: null,
    inputSchema: {
      type: "object",
      properties: {
        amount: { type: "number", exclusiveMinimum: 0 },
        currency: { type: "string", enum: WISE_CURRENCIES_934B },
        recipientName: { type: "string" },
        recipientIban: { type: "string" },
        reference: { type: "string", maxLength: 140 },
      },
      required: ["amount", "currency", "recipientName",
        "recipientIban"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false,
      idempotentHint: true },
    executable: false,
  },
];

/* ------------------------------------------------------------ */
/* (10) Adapter-mag injektált fetch-csel                         */
/* ------------------------------------------------------------ */

export interface FetchResponse934b {
  status: number;
  headers?: { get(name: string): string | null } |
    Record<string, string>;
  json?: () => Promise<unknown>;
  text?: () => Promise<string>;
}

export type FetchFn934b = (request: {
  method: "GET" | "POST"; url: string;
  headers: Record<string, string>; vaultKeyRef: string;
  signal?: AbortSignal;
}) => Promise<FetchResponse934b>;

export interface ReadResult934b {
  ok: boolean;
  allowed: boolean;
  gated: boolean;
  status: number | null;
  reasonHu: string;
  data: unknown;
  items: unknown[] | null;
  pagination: PaginationPlan934b | null;
  retry: RetryPlan934b | null;
  warningsHu: string[];
}

export interface ReadOnlyAdapter934b {
  executeRead(connectorId: string, endpointId: string,
    params?: Record<string, string | number | undefined>,
    options?: { page?: number; pageSize?: number; cursor?: string;
      timeoutMs?: number }): Promise<ReadResult934b>;
  probe(connectorId: string): Promise<ReadResult934b & {
    probe: ProbeDecision934b }>;
  status(): { id: string; name: string; enabled: boolean;
    vaultKeyPresent: boolean; vaultKeyName: string;
    readEndpoints: number; callsInWindow: number }[];
}

function headerValue934b(
  headers: FetchResponse934b["headers"], name: string,
): string | null {
  if (!headers) return null;
  if (typeof (headers as { get?: unknown }).get === "function") {
    return (headers as { get(n: string): string | null }).get(name);
  }
  const rec = headers as Record<string, string>;
  return rec[name] ?? rec[name.toLowerCase()] ?? null;
}

/**
 * Adapter-mag: a fetch injektált, engedélyezés és vault-kulcs
 * megléte kívülről jön (csak boolean, titok soha). Alapból minden
 * connector KI: ilyenkor fetch-hívás sem történik. Író végpont
 * nem létezik a regiszterben, így végrehajtani sem tud ilyet.
 */
export function createReadOnlyAdapter934b(deps: {
  fetchFn: FetchFn934b;
  enabledConnectors?: string[];
  vaultKeysPresent?: string[];
  now?: () => number;
}): ReadOnlyAdapter934b {
  const enabled = new Set((deps.enabledConnectors ?? [])
    .map((id) => normalizeHu934b(id)));
  const vaultPresent = new Set(deps.vaultKeysPresent ?? []);
  const now = deps.now ?? (() => Date.now());
  const history = new Map<string, number[]>();
  const lastProbe = new Map<string, number>();
  const failures = new Map<string, number>();

  async function executeRead(
    connectorId: string, endpointId: string,
    params: Record<string, string | number | undefined> = {},
    options: { page?: number; pageSize?: number; cursor?: string;
      timeoutMs?: number } = {},
  ): Promise<ReadResult934b> {
    const conn = connector934bById(connectorId);
    const fail = (reasonHu: string, gated: boolean,
      status: number | null = null,
      retry: RetryPlan934b | null = null): ReadResult934b => ({
      ok: false, allowed: false, gated, status, reasonHu,
      data: null, items: null, pagination: null, retry,
      warningsHu: [],
    });
    if (!conn) return fail(`Ismeretlen connector: ${connectorId}.`, true);

    const plan = planReadRequest934b(connectorId, endpointId, params, {
      enabled: enabled.has(conn.id),
      vaultKeyPresent: vaultPresent.has(conn.vaultKeyName),
      page: options.page, pageSize: options.pageSize,
      cursor: options.cursor,
    });
    if (!plan.allowed || !plan.request) {
      return fail(plan.reasonHu, true);
    }

    const nowMs = now();
    const hist = history.get(conn.id) ?? [];
    const rl = rateLimitDecision934b(conn.id, hist, nowMs);
    if (!rl.allowed) {
      return { ...fail(`${conn.name}: ${rl.reasonHu} ` +
        `Újrapróbálás ${rl.retryAfterMs} ms múlva.`, false),
        retry: { shouldRetry: true, delayMs: rl.retryAfterMs,
          reasonHu: rl.reasonHu } };
    }
    history.set(conn.id, [...hist, nowMs]);

    const timeoutMs = clampInt934b(options.timeoutMs ?? 15_000,
      100, 60_000);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: FetchResponse934b;
    try {
      response = await deps.fetchFn({
        method: plan.request.method, url: plan.request.url,
        headers: plan.request.headers,
        vaultKeyRef: plan.request.vaultKeyRef,
        signal: controller.signal,
      });
    } catch (err) {
      failures.set(conn.id, (failures.get(conn.id) ?? 0) + 1);
      const msg = err instanceof Error ? err.message : String(err);
      return fail(`${conn.name}: hálózati hiba olvasás közben: ` +
        redactText934b(msg), false, null,
        planRetry934b({ status: 503, attempt: 0 }));
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 401 || response.status === 403) {
      failures.set(conn.id, (failures.get(conn.id) ?? 0) + 1);
      return fail(`${conn.name}: hitelesítési hiba ` +
        `(${response.status}); a vault-kulcs (${conn.vaultKeyName}) ` +
        "ellenőrzése Gábor lépése, titok nem kérhető chatben.",
        true, response.status);
    }
    if (response.status === 429) {
      const retryAfter = Number(
        headerValue934b(response.headers, "retry-after"));
      return fail(`${conn.name}: rate-limit a szolgáltatónál (429).`,
        false, 429, planRetry934b({ status: 429, attempt: 0,
          retryAfterSeconds: Number.isFinite(retryAfter)
            ? retryAfter : undefined }));
    }
    if (response.status < 200 || response.status >= 300) {
      failures.set(conn.id, (failures.get(conn.id) ?? 0) + 1);
      return fail(`${conn.name}: olvasás sikertelen ` +
        `(${response.status}).`, false, response.status,
        planRetry934b({ status: response.status, attempt: 0 }));
    }

    let raw: unknown = null;
    try {
      if (response.json) raw = await response.json();
      else if (response.text) {
        const text = await response.text();
        try { raw = JSON.parse(text); } catch { raw = text; }
      }
    } catch {
      return fail(`${conn.name}: a válasz nem értelmezhető.`,
        false, response.status);
    }
    failures.set(conn.id, 0);
    const data = redact934b(raw);

    let items: unknown[] | null = null;
    let total: number | undefined;
    let nextCursor: string | undefined;
    if (Array.isArray(data)) items = data;
    else if (isRecord934b(data)) {
      for (const key of ["data", "items", "results", "documents",
        "contacts", "orders"]) {
        if (Array.isArray(data[key])) {
          items = data[key] as unknown[];
          break;
        }
      }
      for (const key of ["total", "totalCount", "total_count",
        "count"]) {
        if (typeof data[key] === "number") {
          total = data[key] as number;
          break;
        }
      }
      if (typeof data.nextCursor === "string") {
        nextCursor = data.nextCursor;
      } else if (typeof data.cursor === "string") {
        nextCursor = data.cursor;
      }
    }
    const pagination = plan.pagination
      ? planPagination934b(conn.id, {
          page: plan.pagination.page,
          pageSize: plan.pagination.pageSize,
          cursor: nextCursor, total, style: plan.pagination.style,
        })
      : null;

    return {
      ok: true, allowed: true, gated: false,
      status: response.status,
      reasonHu: `${conn.name} ${endpointId}: olvasás kész, válasz ` +
        "redaktálva.",
      data, items, pagination, retry: null,
      warningsHu: plan.warningsHu,
    };
  }

  async function probe(connectorId: string) {
    const conn = connector934bById(connectorId);
    const decision = decideProbe934b(connectorId, {
      enabled: conn ? enabled.has(conn.id) : false,
      vaultKeyPresent: conn
        ? vaultPresent.has(conn.vaultKeyName) : false,
      nowMs: now(),
      lastProbeAtMs: conn ? lastProbe.get(conn.id) : undefined,
      consecutiveFailures: conn ? failures.get(conn.id) ?? 0 : 0,
    });
    if (!decision.shouldProbe || !conn) {
      return { ok: false, allowed: false, gated: decision.gated,
        status: null, reasonHu: decision.reasonHu, data: null,
        items: null, pagination: null, retry: null, warningsHu: [],
        probe: decision };
    }
    lastProbe.set(conn.id, now());
    const first = conn.endpoints[0];
    const result = first
      ? await executeRead(conn.id, first.id,
          Object.fromEntries(first.pathParams.map((p) => [p, "probe"])),
          { pageSize: 1 })
      : { ok: false, allowed: false, gated: true, status: null,
          reasonHu: "Nincs olvasó végpont.", data: null, items: null,
          pagination: null, retry: null, warningsHu: [] };
    return { ...result, probe: decision };
  }

  function status() {
    const nowMs = now();
    return READONLY_CONNECTORS_934B.map((conn) => ({
      id: conn.id, name: conn.name,
      enabled: enabled.has(conn.id),
      vaultKeyPresent: vaultPresent.has(conn.vaultKeyName),
      vaultKeyName: conn.vaultKeyName,
      readEndpoints: conn.endpoints.length,
      callsInWindow: (history.get(conn.id) ?? [])
        .filter((t) => nowMs - t < conn.rateLimit.windowSeconds * 1000)
        .length,
    }));
  }

  return { executeRead, probe, status };
}

/* ------------------------------------------------------------ */
/* (11) Összefoglaló és magyar parancsok                         */
/* ------------------------------------------------------------ */

export function round934bSummary(): {
  version: string; package: string; connectors: number;
  readEndpoints: number; mcpTools: number; enabledByDefault: number;
  writeOperations: number; moneyMovementExecutable: boolean;
  noteHu: string;
} {
  const readEndpoints = READONLY_CONNECTORS_934B
    .reduce((sum, c) => sum + c.endpoints.length, 0);
  return {
    version: "0.9.34", package: "B",
    connectors: READONLY_CONNECTORS_934B.length,
    readEndpoints,
    mcpTools: READONLY_MCP_TOOLS_934B.length,
    enabledByDefault: 0,
    writeOperations: 0,
    moneyMovementExecutable: false,
    noteHu: "Olvasás-only connectors (MiniCRM, Unas, Billingo, NAV, " +
      "Wise), alapból KI állapotban; írás/számlakiállítás/bevallás/" +
      "pénzmozgás minden esetben elutasítva jóváhagyási kapura " +
      "hivatkozva, Wise átutalás csak előkészítés-terv.",
  };
}

function connectorStatusText934b(): string {
  const lines = READONLY_CONNECTORS_934B.map((c) =>
    `- ${c.name}: KI (alapból kikapcsolva), ${c.endpoints.length} ` +
    `olvasó végpont, vault-kulcs: ${c.vaultKeyName}, rate-limit ` +
    `${c.rateLimit.maxRequests}/${c.rateLimit.windowSeconds}s`);
  return "Connectors státusz (olvasás-only MCP, 0.9.34 B):\n" +
    lines.join("\n") +
    "\nÍrás, számlakiállítás, bevallás és pénzmozgás minden " +
    "esetben elutasítva; végrehajtás csak külön jóváhagyási kapu " +
    "folyamatában, Gábor kifejezett jóváhagyásával.";
}

function connectorReadText934b(conn: ReadOnlyConnector934b): string {
  const lines = conn.endpoints.map((e) =>
    `- ${e.id}: ${e.labelHu} [${e.method}` +
    `${e.queryOnly ? ", query-only" : ""}] ${e.pathTemplate}`);
  return `${conn.name} olvasás (alapból KI, vault-kulcs: ` +
    `${conn.vaultKeyName}):\n${lines.join("\n")}\n` +
    `Tiltott ebben a csomagban: ${conn.forbiddenOpsHu.join("; ")}.`;
}

function connectorGateText934b(conn: ReadOnlyConnector934b): string {
  const extra = conn.id === "wise"
    ? "\nWise átutalásból csak előkészítés-terv készül " +
      "(validálás, maszkolt IBAN, előterjesztés), végrehajtás " +
      "nélkül."
    : "";
  return `${conn.name} kapu: olvasás csak bekapcsolás és ` +
    `vault-kulcs (${conn.vaultKeyName}) után; írás/` +
    "számlakiállítás/bevallás/pénzmozgás ebben a csomagban minden " +
    "esetben elutasítva, külön jóváhagyási kapu kell hozzá " +
    `Gábor kifejezett jóváhagyásával.${extra}`;
}

/**
 * Magyar parancsok: „connectors státusz", „minicrm olvasás",
 * „wise kapu" stb. Nem ide tartozó szövegre null.
 */
export function handleRound934b(text: string): string | null {
  const t = normalizeHu934b(text);
  if (!t) return null;

  const mentioned = READONLY_CONNECTORS_934B.find((c) =>
    t.includes(c.id) ||
    (c.id === "nav" && /\bnav\b/.test(t)));
  const wantsConnectors = /\bconnectors?\b/.test(t) ||
    t.includes("csatlakozo");

  // Tiltott művelet kifejezett kérése: elutasítás kapura hivatkozva.
  const kind = classifyOperation934b(t);
  if (mentioned && kind !== "read" && kind !== "unknown" &&
      !/\bkapu\b/.test(t) && !t.includes("elokeszit")) {
    return gateDecision934b(mentioned.id, { operation: t }).reasonHu;
  }
  if (mentioned?.id === "wise" && t.includes("elokeszit")) {
    return "Wise átutalás-előkészítés: összeg, pénznem, " +
      "kedvezményezett neve és IBAN alapján validált terv készül " +
      "(IBAN csak maszkolva), végrehajtás nélkül. Végrehajtás " +
      "csak külön jóváhagyási kapu folyamatában, Gábor kifejezett " +
      "jóváhagyásával.";
  }
  if (mentioned && /\bkapu\b/.test(t)) {
    return connectorGateText934b(mentioned);
  }
  if (mentioned && (t.includes("olvas") || t.includes("vegpont") ||
      t.includes("listaz") || t.includes("lekerdez"))) {
    return connectorReadText934b(mentioned);
  }
  if (mentioned && (t.includes("statusz") || t.includes("allapot") ||
      t === mentioned.id)) {
    return connectorReadText934b(mentioned) + "\n" +
      connectorGateText934b(mentioned);
  }
  if (wantsConnectors && (t.includes("probe") || t.includes("proba"))) {
    return "Connectors probe: csak bekapcsolt, vault-kulccsal " +
      "rendelkező connectorra indul olvasó próba, minimális " +
      "probe-közzel és hibák utáni exponenciális backoffal. " +
      "Alapból minden connector KI, így probe sem fut.";
  }
  if (wantsConnectors && (t.includes("rate") ||
      t.includes("sebessegkorlat") || t.includes("korlat"))) {
    return "Connectors rate-limit:\n" +
      READONLY_CONNECTORS_934B.map((c) =>
        `- ${c.name}: ${c.rateLimit.maxRequests} hívás/` +
        `${c.rateLimit.windowSeconds}s, min. hívásköz ` +
        `${c.rateLimit.minIntervalMs} ms`).join("\n") +
      "\n429 esetén Retry-After kivárása; újrapróbálás csak " +
      "olvasásra, max 2 alkalommal.";
  }
  if (wantsConnectors && (t.includes("redaktal") ||
      t.includes("maszkol"))) {
    return "Connectors redaktálás: IBAN és bankszámlaszám " +
      "maszkolva (csak országkód + utolsó 4 számjegy látszik), " +
      "token/API-kulcs/jelszó mezők és Bearer/Basic fejléc-értékek " +
      "maszkolva; hitelesítés csak vault kulcsnév-hivatkozással, " +
      "titok soha nem jelenik meg tervben vagy válaszban.";
  }
  if (wantsConnectors) return connectorStatusText934b();
  if (mentioned) return connectorReadText934b(mentioned);
  return null;
}
