// NovaSwarm integrációs csomag D (1693d): Claude Code funkcióleltár
// (464 tétel, 19 csoport) saját implementációja. Zárt kódot nem másolunk:
// a leltárban leírt viselkedést valósítjuk meg determinisztikus, tesztelhető
// motorokkal (slash-parancs regiszter+parser, hook-esemény motor,
// engedélymód-politika, settings-réteg egyesítés, subagent delegálási terv,
// todo/terv állapotgép, diff-összefoglaló, kontextus-tömörítési döntés,
// checkpoint/visszaállítási terv, MCP-konfiguráció validálás, memória-fájl
// betöltési terv).
//
// Őszinte státuszjelentés a regiszterben:
// - "implemented": a viselkedés ebben a fájlban valódi motorral kész.
// - "implemented-core": a maglogika/regiszter/terv kész, élő bekötés
//   (session, UI, külső szolgáltatás) még a szülő integrációs lépése.
// - "prepared-gated": előkészítve, de jóváhagyási kapu, külső fiók,
//   telepítés vagy integrációs bekötés mögött futhat csak.
// - "needs-data": hitelesítő adat, provider-konfiguráció vagy egyéb
//   bemenő adat nélkül nem indítható; értéket soha nem találunk ki.
// A bypass engedélymód kizárólag kifejezett jóváhagyással enged át;
// jóváhagyás nélkül kérdez (kapu), sosem enged csendben.
import { createHash } from "node:crypto";

/* ------------------------------------------------------------ */
/* Közös segédek                                                 */
/* ------------------------------------------------------------ */

export function normalizeHu1693d(text: string): string {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Egyszerű glob illesztés: `*` egy szinten belül, `**` bárhol. */
export function globMatch1693d(pattern: string, value: string): boolean {
  const re = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "\uE000")
    .replace(/\*/g, "[^/]*")
    .replace(/\uE000/g, ".*")
    .replace(/\?/g, ".");
  return new RegExp(`^${re}$`).test(value);
}

function levenshtein(a: string, b: string): number {
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0] ?? 0;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = dp[j] ?? 0;
      dp[j] = Math.min(
        cur + 1,
        (dp[j - 1] ?? 0) + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = cur;
    }
  }
  return dp[b.length] ?? 0;
}

/* ------------------------------------------------------------ */
/* (1) CLAUDECODE_FEATURES regiszter: mind a 464 tétel           */
/* ------------------------------------------------------------ */

export type ClaudeCodeKind = "mcp" | "skill";
export type ClaudeCodeStatus =
  | "implemented"
  | "implemented-core"
  | "prepared-gated"
  | "needs-data";

export interface ClaudeCodeFeature {
  id: number;
  name: string;
  group: string;
  kind: ClaudeCodeKind;
  status: ClaudeCodeStatus;
  description: string;
}

type FeatureTuple = [
  number, string, string, ClaudeCodeKind, ClaudeCodeStatus, string,
];

const FEATURE_TUPLES: FeatureTuple[] = [
  [1, "Agentikus kódoló asszisztens terminálban", "1. Alap, telepítés, felületek", "skill", "implemented-core", "Agentikus kódoló asszisztens terminálban: természetes nyelvű utasításra kódot olvas/ír, rutin feladatokat és git-műveleteket hajt végre"],
  [2, "Telepítés macOS/Linux", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Telepítés macOS/Linux: `curl -fsSL https://claude.ai/install.sh | bash`"],
  [3, "Telepítés Homebrew cask", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Telepítés Homebrew cask: `brew install --cask claude-code`"],
  [4, "Telepítés Windows", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Telepítés Windows: `irm https://claude.ai/install.ps1 | iex`"],
  [5, "Telepítés WinGet", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Telepítés WinGet: `winget install Anthropic.ClaudeCode`"],
  [6, "Telepítés npm-ről (`@anthropic-ai/claude-code`, Node 18+)", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Telepítés npm-ről (`@anthropic-ai/claude-code`, Node 18+) — elavultnak jelölve"],
  [7, "Indítás projektkönyvtárban", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Indítás projektkönyvtárban: `claude`"],
  [8, "@claude említés GitHubon (issue/PR válasz)", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "@claude említés GitHubon (issue/PR válasz)"],
  [9, "Felületek (surface)", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Felületek (surface): `terminal`, `desktop`, `vscode`, `mobile` — a plugin-renderelés mindegyikre külön elemtáblával"],
  [10, "Headless/print mód (`-p`)", "1. Alap, telepítés, felületek", "skill", "implemented-core", "Headless/print mód (`-p`): nem interaktív futás, scriptelhető"],
  [11, "Agent SDK felület", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Agent SDK felület: programozható session, SDK üzenettípusok (pl. `SDKRateLimitEvent`, `SDKUserMessageReplay`)"],
  [12, "Desktop alkalmazás sessionök, VS Code és mobil app csatlakozás ugyana…", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Desktop alkalmazás sessionök, VS Code és mobil app csatlakozás ugyanahhoz a sessionhöz"],
  [13, "Remote Control", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Remote Control: helyi session távoli (web/mobil) vezérlése"],
  [14, "Cloud session", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Cloud session: felhőben futó session, terminálból csatolható"],
  [15, "Teleport", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Teleport: session áthelyezése helyi ↔ felhő között (`/teleport`, `--teleport`)"],
  [16, "Háttér-sessionök/agentek (`--bg`, `/background`, `/bg`)", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Háttér-sessionök/agentek (`--bg`, `/background`, `/bg`): leválasztott futás, később visszacsatolás"],
  [17, "Több párhuzamos session listázása/kezelése (`claude agents`, `/list-a…", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Több párhuzamos session listázása/kezelése (`claude agents`, `/list-agents`)"],
  [18, "Session csatolás/leválasztás terminálpane-ben (`claude attach`, `clau…", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Session csatolás/leválasztás terminálpane-ben (`claude attach`, `claude stop`, `claude rm`, `claude respawn`, `claude logs`)"],
  [19, "Daemon mód háttérfolyamatokkal (`claude daemon run/status/stop/restar…", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Daemon mód háttérfolyamatokkal (`claude daemon run/status/stop/restart/logs`)"],
  [20, "Self-hosted runner", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Self-hosted runner: saját gépen futó agent-végrehajtó (`claude self-hosted-runner`, `orchestrator`, `setup`)"],
  [21, "Self-hosted agent proxy (`claude self-hosted-agent-proxy`)", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Self-hosted agent proxy (`claude self-hosted-agent-proxy`)"],
  [22, "Gateway mód", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Gateway mód: `claude gateway` — vállalati átjáró OIDC-vel, Bedrock/Vertex upstreammel"],
  [23, "Automatikus frissítés + `/update`, `claude update`, `claude install`…", "1. Alap, telepítés, felületek", "skill", "prepared-gated", "Automatikus frissítés + `/update`, `claude update`, `claude install` (verzió telepítés)"],
  [24, "Hibajelentés `/bug` paranccsal, visszajelzés `/feedback`", "1. Alap, telepítés, felületek", "skill", "needs-data", "Hibajelentés `/bug` paranccsal, visszajelzés `/feedback`"],
  [25, "Adatgyűjtés", "1. Alap, telepítés, felületek", "skill", "needs-data", "Adatgyűjtés: használati adatok, kódelfogadás/elutasítás, `/bug` tartalom; korlátozott megőrzés"],
  [26, "`claude agents`", "2. CLI alparancsok (`claude …`)", "mcp", "implemented-core", "`claude agents` — agentek/sessionök listája és kezelése"],
  [27, "`claude attach <id>`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude attach <id>` — csatolás futó sessionhöz"],
  [28, "`claude auth login/logout/status`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude auth login/logout/status` — bejelentkezés kezelése"],
  [29, "`claude setup-token`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude setup-token` — hosszú életű OAuth token generálása CI-hez"],
  [30, "`claude doctor`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude doctor` — telepítés/konfiguráció diagnosztika"],
  [31, "`claude mcp list/get/add/remove`", "2. CLI alparancsok (`claude …`)", "mcp", "implemented-core", "`claude mcp list/get/add/remove` — MCP szerverek kezelése CLI-ból"],
  [32, "`claude mcp add-json`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude mcp add-json` — MCP szerver JSON-nal"],
  [33, "`claude mcp add-from-claude-desktop`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude mcp add-from-claude-desktop` — MCP import Claude Desktopból"],
  [34, "`claude mcp serve`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude mcp serve` — maga a Claude Code MCP szerverként"],
  [35, "`claude mcp login/logout`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude mcp login/logout` — MCP OAuth bejelentkezés"],
  [36, "`claude mcp xaa`", "2. CLI alparancsok (`claude …`)", "mcp", "needs-data", "`claude mcp xaa` — cross-app access (XAA) MCP auth"],
  [37, "`claude plugin install/list/details/enable/disable/uninstall/update`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude plugin install/list/details/enable/disable/uninstall/update` — plugin életciklus"],
  [38, "`claude plugin marketplace`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude plugin marketplace` — marketplace kezelés"],
  [39, "`claude plugin validate <dir>`", "2. CLI alparancsok (`claude …`)", "mcp", "implemented-core", "`claude plugin validate <dir>` — plugin manifest + hooks modul statikus ellenőrzése, JSON riport (`notes`, elutasítási okok)"],
  [40, "`claude plugin test <dir>`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude plugin test <dir>` — plugin tesztek futtatása a `claude-code/testing` kittel"],
  [41, "`claude plugin eval`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude plugin eval` — plugin értékelés/eval futtatás"],
  [42, "`claude plugin init/configure/prune/tag/restore-set-aside`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude plugin init/configure/prune/tag/restore-set-aside` — plugin létrehozás, konfigurálás, takarítás, verziótag"],
  [43, "`claude remote-control` (`claude rc`)", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude remote-control` (`claude rc`) — Remote Control indítás"],
  [44, "`claude ultrareview`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude ultrareview` — mély, többagentos kódreview CLI-ból"],
  [45, "`claude purge` / `claude project purge`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude purge` / `claude project purge` — projekt/session adatok törlése"],
  [46, "`claude gateway`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude gateway` — vállalati gateway indítás `--config` fájllal"],
  [47, "`claude auto-mode reset`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude auto-mode reset` — auto permission mód szabályainak visszaállítása"],
  [48, "`claude config add`", "2. CLI alparancsok (`claude …`)", "mcp", "prepared-gated", "`claude config add` — konfiguráció hozzáadása CLI-ból"],
  [49, "`--model <modell>` modellválasztás; `--fallback-model` tartalék model…", "3. CLI flagek", "mcp", "implemented-core", "`--model <modell>` modellválasztás; `--fallback-model` tartalék modell túlterheléskor"],
  [50, "`--effort <low|medium|high|xhigh|max>` gondolkodási erőfeszítés", "3. CLI flagek", "mcp", "prepared-gated", "`--effort <low|medium|high|xhigh|max>` gondolkodási erőfeszítés"],
  [51, "`--permission-mode <mód>` (lásd 13. csoport)", "3. CLI flagek", "mcp", "implemented-core", "`--permission-mode <mód>` (lásd 13. csoport)"],
  [52, "`--dangerously-skip-permissions` minden engedélykérés kihagyása; `--a…", "3. CLI flagek", "mcp", "prepared-gated", "`--dangerously-skip-permissions` minden engedélykérés kihagyása; `--allow-dangerously-skip-permissions` csak engedélyezi a módot"],
  [53, "`--allowedTools` / `--disallowedTools` (régebbi `--allowed`/`--disall…", "3. CLI flagek", "mcp", "implemented-core", "`--allowedTools` / `--disallowedTools` (régebbi `--allowed`/`--disallowed`) tool-allowlist/denylist"],
  [54, "`--tools <lista>` elérhető toolkészlet szűkítése", "3. CLI flagek", "mcp", "implemented-core", "`--tools <lista>` elérhető toolkészlet szűkítése"],
  [55, "`--system-prompt`, `--system-prompt-file`, `--append-system-prompt`,…", "3. CLI flagek", "mcp", "implemented-core", "`--system-prompt`, `--system-prompt-file`, `--append-system-prompt`, `--append-system-prompt-file` system prompt csere/kiegészítés"],
  [56, "`--append-subagent-system-prompt-file` subagent system prompt kiegész…", "3. CLI flagek", "mcp", "prepared-gated", "`--append-subagent-system-prompt-file` subagent system prompt kiegészítés"],
  [57, "`--exclude-dynamic-system-prompt-sections` dinamikus prompt-részek ki…", "3. CLI flagek", "mcp", "prepared-gated", "`--exclude-dynamic-system-prompt-sections` dinamikus prompt-részek kihagyása (cache-barát)"],
  [58, "`--agent <név>` session indítása adott agent-típusként; `--agents <JS…", "3. CLI flagek", "mcp", "implemented-core", "`--agent <név>` session indítása adott agent-típusként; `--agents <JSON>` egyedi agentek definiálása"],
  [59, "`--continue` (`-c`) legutóbbi session folytatása; `--resume [id]` (`-…", "3. CLI flagek", "mcp", "prepared-gated", "`--continue` (`-c`) legutóbbi session folytatása; `--resume [id]` (`-r`) session választás/folytatás"],
  [60, "`--fork-session` folytatás új sessionként elágaztatva; `--session-id`…", "3. CLI flagek", "mcp", "prepared-gated", "`--fork-session` folytatás új sessionként elágaztatva; `--session-id` session azonosító megadása"],
  [61, "`--from-pr <szám>` session indítása GitHub PR kontextusával", "3. CLI flagek", "mcp", "prepared-gated", "`--from-pr <szám>` session indítása GitHub PR kontextusával"],
  [62, "`--name <név>` session elnevezése", "3. CLI flagek", "mcp", "prepared-gated", "`--name <név>` session elnevezése"],
  [63, "`--add-dir <út>` további munkakönyvtárak engedélyezése", "3. CLI flagek", "mcp", "prepared-gated", "`--add-dir <út>` további munkakönyvtárak engedélyezése"],
  [64, "`--worktree [név]` git worktree-ben indítás, `--tmux` tmux pane-ben", "3. CLI flagek", "mcp", "prepared-gated", "`--worktree [név]` git worktree-ben indítás, `--tmux` tmux pane-ben"],
  [65, "`--settings <fájl|JSON>` settings felülírás; `--setting-sources` forr…", "3. CLI flagek", "mcp", "implemented-core", "`--settings <fájl|JSON>` settings felülírás; `--setting-sources` források szűkítése; `--managed-settings`"],
  [66, "`--mcp-config <fájl>` MCP konfiguráció; `--strict-mcp-config` csak a…", "3. CLI flagek", "mcp", "implemented-core", "`--mcp-config <fájl>` MCP konfiguráció; `--strict-mcp-config` csak a megadott MCP-k"],
  [67, "`--plugin-dir <út>` plugin betöltése könyvtárból (fejlesztéshez); `--…", "3. CLI flagek", "mcp", "prepared-gated", "`--plugin-dir <út>` plugin betöltése könyvtárból (fejlesztéshez); `--plugin-url` plugin URL-ről"],
  [68, "`--print` (`-p`) headless mód; `--output-format text|json|stream-json…", "3. CLI flagek", "mcp", "implemented-core", "`--print` (`-p`) headless mód; `--output-format text|json|stream-json`; `--input-format`"],
  [69, "`--json-schema <séma>` strukturált kimenet kikényszerítése", "3. CLI flagek", "mcp", "prepared-gated", "`--json-schema <séma>` strukturált kimenet kikényszerítése"],
  [70, "`--include-partial-messages` részleges (streaming) üzenetek a kimenet…", "3. CLI flagek", "mcp", "prepared-gated", "`--include-partial-messages` részleges (streaming) üzenetek a kimenetben; `--replay-user-messages`"],
  [71, "`--max-turns`, `--max-budget-usd` futási korlátok headless módban", "3. CLI flagek", "mcp", "implemented-core", "`--max-turns`, `--max-budget-usd` futási korlátok headless módban"],
  [72, "`--verbose`, `--debug [kategória]`, `--debug-file`, `--debug-dir` nap…", "3. CLI flagek", "mcp", "prepared-gated", "`--verbose`, `--debug [kategória]`, `--debug-file`, `--debug-dir` naplózás"],
  [73, "`--bare` minimális mód (hookok/pluginok/MCP nélkül, gyors indítás)", "3. CLI flagek", "mcp", "prepared-gated", "`--bare` minimális mód (hookok/pluginok/MCP nélkül, gyors indítás)"],
  [74, "`--safe-mode` / `CLAUDE_CODE_SAFE_MODE` biztonságos mód testreszabáso…", "3. CLI flagek", "mcp", "prepared-gated", "`--safe-mode` / `CLAUDE_CODE_SAFE_MODE` biztonságos mód testreszabások nélkül"],
  [75, "`--restricted` korlátozott mód (vállalati/teszt)", "3. CLI flagek", "mcp", "needs-data", "`--restricted` korlátozott mód (vállalati/teszt)"],
  [76, "`--chrome` / `--no-chrome` Claude in Chrome integráció kapcsolása", "3. CLI flagek", "mcp", "prepared-gated", "`--chrome` / `--no-chrome` Claude in Chrome integráció kapcsolása"],
  [77, "`--ide` IDE-hez csatlakozás indításkor", "3. CLI flagek", "mcp", "prepared-gated", "`--ide` IDE-hez csatlakozás indításkor"],
  [78, "`--remote-control`, `--remote-control-session-name-prefix`", "3. CLI flagek", "mcp", "prepared-gated", "`--remote-control`, `--remote-control-session-name-prefix`"],
  [79, "`--teleport [id]` cloud session lehívása helyire", "3. CLI flagek", "mcp", "prepared-gated", "`--teleport [id]` cloud session lehívása helyire"],
  [80, "`--bg` / `--background` háttérben indítás", "3. CLI flagek", "mcp", "prepared-gated", "`--bg` / `--background` háttérben indítás"],
  [81, "`--channels` üzenetcsatornák (pl. Telegram/Discord jellegű beérkező c…", "3. CLI flagek", "mcp", "prepared-gated", "`--channels` üzenetcsatornák (pl. Telegram/Discord jellegű beérkező csatornák) engedélyezése"],
  [82, "`--advisor` tanácsadó modell használata", "3. CLI flagek", "mcp", "needs-data", "`--advisor` tanácsadó modell használata"],
  [83, "`--forward-subagent-text` subagent szöveg továbbítása a kimenetre", "3. CLI flagek", "mcp", "prepared-gated", "`--forward-subagent-text` subagent szöveg továbbítása a kimenetre"],
  [84, "`--permission-prompt-tool` engedélykérés MCP toolra bízása; `--permis…", "3. CLI flagek", "mcp", "prepared-gated", "`--permission-prompt-tool` engedélykérés MCP toolra bízása; `--permission-prompts`"],
  [85, "`--disable-slash-commands` slash parancsok tiltása", "3. CLI flagek", "mcp", "implemented-core", "`--disable-slash-commands` slash parancsok tiltása"],
  [86, "`--no-session-persistence` session nem mentődik lemezre", "3. CLI flagek", "mcp", "implemented-core", "`--no-session-persistence` session nem mentődik lemezre"],
  [87, "`--init` / `--init-only` / `--maintenance` inicializáló/karbantartó f…", "3. CLI flagek", "mcp", "prepared-gated", "`--init` / `--init-only` / `--maintenance` inicializáló/karbantartó futás (Setup hook)"],
  [88, "`--ax-screen-reader` képernyőolvasó-barát mód; `--no-color`", "3. CLI flagek", "mcp", "prepared-gated", "`--ax-screen-reader` képernyőolvasó-barát mód; `--no-color`"],
  [89, "`--enable-auto-mode` auto permission mód engedélyezése", "3. CLI flagek", "mcp", "prepared-gated", "`--enable-auto-mode` auto permission mód engedélyezése"],
  [90, "`--thinking` gondolkodás kapcsolása; `--autocompact` auto-tömörítés k…", "3. CLI flagek", "mcp", "implemented-core", "`--thinking` gondolkodás kapcsolása; `--autocompact` auto-tömörítés küszöb"],
  [91, "`--trust-workspace` workspace megbízhatónak jelölése kérdés nélkül", "3. CLI flagek", "mcp", "prepared-gated", "`--trust-workspace` workspace megbízhatónak jelölése kérdés nélkül"],
  [92, "`--rewind-files` fájlok visszaállítása checkpointra CLI-ból", "3. CLI flagek", "mcp", "prepared-gated", "`--rewind-files` fájlok visszaállítása checkpointra CLI-ból"],
  [93, "`--sdk-url`, `--session-args-file`, `--host-config-snapshot`, `--syst…", "3. CLI flagek", "mcp", "needs-data", "`--sdk-url`, `--session-args-file`, `--host-config-snapshot`, `--system-prompt-snapshot` — SDK/host integrációs (részben belső) flagek"],
  [94, "`--inspect` Node inspector jellegű debug csatlakozás", "3. CLI flagek", "mcp", "prepared-gated", "`--inspect` Node inspector jellegű debug csatlakozás"],
  [95, "`--version`, `--help`", "3. CLI flagek", "mcp", "implemented-core", "`--version`, `--help`"],
  [96, "`/help` súgó; `/exit` kilépés; `/clear` beszélgetés törlése új sessio…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/help` súgó; `/exit` kilépés; `/clear` beszélgetés törlése új sessionnel; `/new` új session"],
  [97, "`/compact [utasítás]` kontextus tömörítése; `/autocompact` auto-tömör…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/compact [utasítás]` kontextus tömörítése; `/autocompact` auto-tömörítés beállítás"],
  [98, "`/context` kontextusablak-felhasználás részletezése kategóriánként", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/context` kontextusablak-felhasználás részletezése kategóriánként"],
  [99, "`/model [modell]` modellváltás; `/effort` erőfeszítés; `/fast` gyors…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/model [modell]` modellváltás; `/effort` erőfeszítés; `/fast` gyors mód (Opus fast)"],
  [100, "`/config` beállítások menü (kulcs=érték is", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/config` beállítások menü (kulcs=érték is: `/config key=value`)"],
  [101, "`/permissions` engedélyszabályok kezelése; `/sandbox` Bash sandbox be…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/permissions` engedélyszabályok kezelése; `/sandbox` Bash sandbox beállítás"],
  [102, "`/status` session/ fiók/beállítás-források állapota; `/doctor` diagno…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/status` session/ fiók/beállítás-források állapota; `/doctor` diagnosztika; `/checkup`"],
  [103, "`/usage` használati limitek; `/cost` session költsége; `/stats` stati…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/usage` használati limitek; `/cost` session költsége; `/stats` statisztika; `/usage-credits`, `/extra-usage` extra keret vásárlás/kezelés"],
  [104, "`/login`, `/logout` fiókkezelés; `/upgrade` előfizetés frissítés; `/p…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/login`, `/logout` fiókkezelés; `/upgrade` előfizetés frissítés; `/privacy-settings` adatvédelmi beállítások"],
  [105, "`/resume` session folytatás választó; `/rename` session átnevezés; `/…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/resume` session folytatás választó; `/rename` session átnevezés; `/branch` beszélgetés elágaztatás; `/fork` fork"],
  [106, "`/rewind` visszaállítás korábbi pontra (kód és/vagy beszélgetés); `/u…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/rewind` visszaállítás korábbi pontra (kód és/vagy beszélgetés); `/undo` visszavonás"],
  [107, "`/diff` nem commitolt változások pane-ben, fájlonként hunkokkal (diff…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/diff` nem commitolt változások pane-ben, fájlonként hunkokkal (diff mod)"],
  [108, "`/review` kódreview; `/code-review` többagentos PR review; `/ultrarev…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/review` kódreview; `/code-review` többagentos PR review; `/ultrareview` mély review; `/security-review` biztonsági review"],
  [109, "`/simplify` kód egyszerűsítés; `/verify` változtatás ellenőrzése futt…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/simplify` kód egyszerűsítés; `/verify` változtatás ellenőrzése futtatással"],
  [110, "`/init` CLAUDE.md generálás a projekthez", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/init` CLAUDE.md generálás a projekthez"],
  [111, "`/memory` memória fájlok kezelése", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/memory` memória fájlok kezelése"],
  [112, "`/agents` agent-típusok kezelése; `/list-agents` futó agentek", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/agents` agent-típusok kezelése; `/list-agents` futó agentek"],
  [113, "`/tasks` háttérfeladatok listája; `/stop` feladat/agent leállítás", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/tasks` háttérfeladatok listája; `/stop` feladat/agent leállítás"],
  [114, "`/background` (`/bg`) session háttérbe küldése", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/background` (`/bg`) session háttérbe küldése"],
  [115, "`/loop [intervallum] <prompt>` ismétlődő futtatás; `/schedule` ütemez…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/loop [intervallum] <prompt>` ismétlődő futtatás; `/schedule` ütemezett (cron/routine) feladatok; `/routines`"],
  [116, "`/goal` cél kitűzése, amíg teljesül dolgozik", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/goal` cél kitűzése, amíg teljesül dolgozik"],
  [117, "`/workflows` workflow futások kezelése", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/workflows` workflow futások kezelése"],
  [118, "`/plan` plan mód; `/ultraplan` felhős mély tervezés", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/plan` plan mód; `/ultraplan` felhős mély tervezés"],
  [119, "`/batch` kötegelt párhuzamos munka worktree-kben", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/batch` kötegelt párhuzamos munka worktree-kben"],
  [120, "`/deep-research` mély webes kutatás több agenttel", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/deep-research` mély webes kutatás több agenttel"],
  [121, "`/mcp` MCP szerverek állapota/kezelése", "4. Slash parancsok (sessionön belül)", "mcp", "implemented-core", "`/mcp` MCP szerverek állapota/kezelése"],
  [122, "`/plugin` plugin kezelő UI; `/plugins`; `/reload-plugins` pluginok új…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/plugin` plugin kezelő UI; `/plugins`; `/reload-plugins` pluginok újratöltése; `/reload-skills` skillek újratöltése"],
  [123, "`/skills` skillek listája; `/skill-doctor` skill diagnosztika", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/skills` skillek listája; `/skill-doctor` skill diagnosztika"],
  [124, "`/hooks` hookok kezelése", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/hooks` hookok kezelése"],
  [125, "`/add-dir` könyvtár hozzáadása; `/cd` munkakönyvtár váltás", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/add-dir` könyvtár hozzáadása; `/cd` munkakönyvtár váltás"],
  [126, "`/ide` IDE csatlakozás; `/chrome` Chrome integráció; `/desktop` sessi…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/ide` IDE csatlakozás; `/chrome` Chrome integráció; `/desktop` session átadása Desktop appnak; `/mobile` mobil párosítás"],
  [127, "`/remote-control` távoli vezérlés; `/remote-env` távoli környezet; `/…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/remote-control` távoli vezérlés; `/remote-env` távoli környezet; `/teleport`"],
  [128, "`/web-setup` webes (claude.ai) környezet beállítása; `/install-github…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/web-setup` webes (claude.ai) környezet beállítása; `/install-github-app` GitHub app telepítés"],
  [129, "`/terminal-setup` terminál billentyűzet (Shift+Enter stb.) beállítása…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/terminal-setup` terminál billentyűzet (Shift+Enter stb.) beállítása; `/keybindings` billentyűparancsok; `/tui` TUI mód; `/focus` fókusz mód; `/scroll-speed` görgetési sebesség"],
  [130, "`/theme` téma választás; `/color` session szín; `/output-style` kimen…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/theme` téma választás; `/color` session szín; `/output-style` kimeneti stílus; `/statusline` státuszsor beállítás"],
  [131, "`/voice` hangbevitel/diktálás kapcsolása", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/voice` hangbevitel/diktálás kapcsolása"],
  [132, "`/copy` utolsó válasz vágólapra; `/export` beszélgetés exportálása", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/copy` utolsó válasz vágólapra; `/export` beszélgetés exportálása"],
  [133, "`/recap` session összefoglaló; `/insights` használati elemzés/riport", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/recap` session összefoglaló; `/insights` használati elemzés/riport"],
  [134, "`/btw <kérdés>` mellékkérdés a fő beszélgetés megszakítása nélkül", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/btw <kérdés>` mellékkérdés a fő beszélgetés megszakítása nélkül"],
  [135, "`/advisor` tanácsadó modell; `/claude-api` Claude API skill/segédlet", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/advisor` tanácsadó modell; `/claude-api` Claude API skill/segédlet"],
  [136, "`/design`, `/design-sync`, `/design-login` design eszköz integráció (…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/design`, `/design-sync`, `/design-login` design eszköz integráció (Claude Design szinkron)"],
  [137, "`/artifacts` artifactok listája/kezelése", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/artifacts` artifactok listája/kezelése"],
  [138, "`/setup-bedrock`, `/setup-vertex` felhős provider varázsló", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/setup-bedrock`, `/setup-vertex` felhős provider varázsló"],
  [139, "`/auto-mode-setup` auto mód szabályainak generálása; `/less-permissio…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/auto-mode-setup` auto mód szabályainak generálása; `/less-permission-prompts` engedélykérések csökkentése szabályjavaslatokkal"],
  [140, "`/team-onboarding` csapat onboarding anyag generálása; `/share` sessi…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/team-onboarding` csapat onboarding anyag generálása; `/share` session megosztás"],
  [141, "`/autofix-pr` PR CI hibák automatikus javítása", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/autofix-pr` PR CI hibák automatikus javítása"],
  [142, "`/pr-comments` PR kommentek beolvasása", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/pr-comments` PR kommentek beolvasása"],
  [143, "`/commit`, `/commit-push-pr` git commit/push/PR workflow (a repó sajá…", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/commit`, `/commit-push-pr` git commit/push/PR workflow (a repó saját `.claude/commands/commit-push-pr.md` példája is)"],
  [144, "`/release-notes` / `/changelog` változásjegyzék; `/update` frissítés", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/release-notes` / `/changelog` változásjegyzék; `/update` frissítés"],
  [145, "`/vim` vim mód a prompt szerkesztőben", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/vim` vim mód a prompt szerkesztőben"],
  [146, "`/tag` session címkézés; `/name` session név", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/tag` session címkézés; `/name` session név"],
  [147, "`/radio`, `/stickers`, `/buddy`, `/powerup`", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/radio`, `/stickers`, `/buddy`, `/powerup` — játékos/easter-egg jellegű parancsok"],
  [148, "`/proactive` proaktív mód kapcsolása", "4. Slash parancsok (sessionön belül)", "skill", "implemented-core", "`/proactive` proaktív mód kapcsolása"],
  [149, "Egyedi slash parancsok", "4. Slash parancsok (sessionön belül)", "mcp", "implemented", "Egyedi slash parancsok: `.claude/commands/*.md` frontmatterrel (`allowed-tools`, `description`, `$ARGUMENTS`, `!`parancs`` kontextus-beágyazás)"],
  [150, "Plugin/skill által regisztrált slash parancsok, névütközésnél `plugin…", "4. Slash parancsok (sessionön belül)", "skill", "implemented", "Plugin/skill által regisztrált slash parancsok, névütközésnél `plugin:parancs` minősítéssel"],
  [151, "`Read` fájl olvasása (sor-offset/limit, kép/PDF/notebook is)", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`Read` fájl olvasása (sor-offset/limit, kép/PDF/notebook is)"],
  [152, "`Write` fájl létrehozása/felülírása", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`Write` fájl létrehozása/felülírása"],
  [153, "`Edit` pontos szövegcsere fájlban", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`Edit` pontos szövegcsere fájlban"],
  [154, "`NotebookEdit` Jupyter notebook cella szerkesztés", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`NotebookEdit` Jupyter notebook cella szerkesztés"],
  [155, "`Glob` fájlminta-keresés; `Grep` tartalomkeresés (ripgrep alapú)", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`Glob` fájlminta-keresés; `Grep` tartalomkeresés (ripgrep alapú)"],
  [156, "`Bash` shell parancs futtatás (háttérben is, sandboxban is)", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`Bash` shell parancs futtatás (háttérben is, sandboxban is)"],
  [157, "`PowerShell` tool Windowson (`CLAUDE_CODE_USE_POWERSHELL_TOOL`)", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`PowerShell` tool Windowson (`CLAUDE_CODE_USE_POWERSHELL_TOOL`)"],
  [158, "`WebFetch` URL letöltés és feldolgozás; `WebSearch` webkeresés", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`WebFetch` URL letöltés és feldolgozás; `WebSearch` webkeresés"],
  [159, "`Agent` subagent indítás (típus, modell, háttér, worktree izoláció)", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`Agent` subagent indítás (típus, modell, háttér, worktree izoláció)"],
  [160, "`SendMessage` üzenet küldése agentnek/teammate-nek név vagy id alapján", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`SendMessage` üzenet küldése agentnek/teammate-nek név vagy id alapján"],
  [161, "`ListAgents` futó agentek listázása", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`ListAgents` futó agentek listázása"],
  [162, "`Skill` skill betöltése/futtatása név alapján", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`Skill` skill betöltése/futtatása név alapján"],
  [163, "`AskUserQuestion` strukturált kérdés a felhasználónak opciókkal", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`AskUserQuestion` strukturált kérdés a felhasználónak opciókkal"],
  [164, "`EnterPlanMode` / `ExitPlanMode` plan módba lépés/kilépés jóváhagyással", "5. Beépített toolok (a modell hívásai)", "mcp", "implemented-core", "`EnterPlanMode` / `ExitPlanMode` plan módba lépés/kilépés jóváhagyással"],
  [165, "`EnterWorktree` / `ExitWorktree` git worktree izolációba lépés/kilépés", "5. Beépített toolok (a modell hívásai)", "mcp", "implemented-core", "`EnterWorktree` / `ExitWorktree` git worktree izolációba lépés/kilépés"],
  [166, "`TaskCreate` / `TaskUpdate` / `TaskList` / `TaskGet` feladatlista (to…", "5. Beépített toolok (a modell hívásai)", "mcp", "implemented", "`TaskCreate` / `TaskUpdate` / `TaskList` / `TaskGet` feladatlista (todo) kezelés"],
  [167, "`TaskOutput` háttérfeladat kimenetének olvasása; `TaskStop` leállítás", "5. Beépített toolok (a modell hívásai)", "mcp", "implemented-core", "`TaskOutput` háttérfeladat kimenetének olvasása; `TaskStop` leállítás"],
  [168, "`CronCreate` / `CronList` / `CronDelete` ütemezett promptok", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`CronCreate` / `CronList` / `CronDelete` ütemezett promptok"],
  [169, "`ScheduleWakeup` ébresztés ütemezése loop módban", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`ScheduleWakeup` ébresztés ütemezése loop módban"],
  [170, "`Monitor` esemény/napló figyelés háttérben", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`Monitor` esemény/napló figyelés háttérben"],
  [171, "`ToolSearch` halasztott (deferred) toolok keresése/betöltése igény sz…", "5. Beépített toolok (a modell hívásai)", "mcp", "implemented-core", "`ToolSearch` halasztott (deferred) toolok keresése/betöltése igény szerint"],
  [172, "`StructuredOutput` strukturált (JSON séma szerinti) végső válasz", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`StructuredOutput` strukturált (JSON séma szerinti) végső válasz"],
  [173, "`TeamCreate` / `TeamDelete` agent csapat létrehozása/törlése", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`TeamCreate` / `TeamDelete` agent csapat létrehozása/törlése"],
  [174, "`RemoteTrigger` távoli routine/trigger indítása", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`RemoteTrigger` távoli routine/trigger indítása"],
  [175, "`ListPlugins` telepített pluginok listázása a modellnek", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`ListPlugins` telepített pluginok listázása a modellnek"],
  [176, "`SendFeedback` visszajelzés küldése Anthropicnak a modell által", "5. Beépített toolok (a modell hívásai)", "mcp", "needs-data", "`SendFeedback` visszajelzés küldése Anthropicnak a modell által"],
  [177, "`Artifact` HTML/artifact létrehozása és megosztása", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`Artifact` HTML/artifact létrehozása és megosztása"],
  [178, "`SendUserFile` fájl küldése a felhasználónak; `ShareOnboardingGuide`…", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`SendUserFile` fájl küldése a felhasználónak; `ShareOnboardingGuide` onboarding útmutató megosztása; `Projects` projekt-hozzáférés"],
  [179, "`mcp__easel__chart` diagram rajzolás transcriptbe (easel mod toolja)", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "`mcp__easel__chart` diagram rajzolás transcriptbe (easel mod toolja)"],
  [180, "`REPL` tool (belső/kísérleti, említésekben szerepel)", "5. Beépített toolok (a modell hívásai)", "mcp", "needs-data", "`REPL` tool (belső/kísérleti, említésekben szerepel)"],
  [181, "MCP toolok `mcp__<szerver>__<tool>` néven, ugyanazzal az engedélyezéssel", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "MCP toolok `mcp__<szerver>__<tool>` néven, ugyanazzal az engedélyezéssel"],
  [182, "Plugin által regisztrált egyedi toolok (`$.tool.register`, `Registere…", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "Plugin által regisztrált egyedi toolok (`$.tool.register`, `RegisteredToolSpec`)"],
  [183, "Server toolok (API oldali, pl. web search szerver oldalon)", "5. Beépített toolok (a modell hívásai)", "mcp", "prepared-gated", "Server toolok (API oldali, pl. web search szerver oldalon) — `TurnStepServerToolUse`"],
  [184, "Tool halasztás (deferral)", "5. Beépített toolok (a modell hívásai)", "mcp", "implemented-core", "Tool halasztás (deferral): ritkán használt toolok leírása csak igényre töltődik (`ToolDeferral`, `ENABLE_TOOL_SEARCH`)"],
  [185, "Beépített agent-típus", "6. Subagentek, csapatok, workflow-k", "skill", "implemented-core", "Beépített agent-típus: `general-purpose` általános delegálás"],
  [186, "Beépített agent-típus", "6. Subagentek, csapatok, workflow-k", "mcp", "implemented-core", "Beépített agent-típus: `Explore` gyors kódbázis-feltárás (olvasó toolokkal)"],
  [187, "Beépített agent-típus", "6. Subagentek, csapatok, workflow-k", "skill", "implemented-core", "Beépített agent-típus: `Plan` tervező agent"],
  [188, "`fork` subagent", "6. Subagentek, csapatok, workflow-k", "skill", "implemented-core", "`fork` subagent: a szülő beszélgetés másolatával indul (`subagentType: \"fork\"`, `CLAUDE_CODE_FORK_SUBAGENT`)"],
  [189, "Egyedi agentek markdown fájlból (`agents/<név>.md`, frontmatter", "6. Subagentek, csapatok, workflow-k", "mcp", "implemented-core", "Egyedi agentek markdown fájlból (`agents/<név>.md`, frontmatter: név, leírás, toolok, modell)"],
  [190, "Agent regisztrálása pluginból kóddal", "6. Subagentek, csapatok, workflow-k", "mcp", "implemented-core", "Agent regisztrálása pluginból kóddal: `$.agent.register` (`AgentSpec`: prompt, tools, disallowedTools, modell, effort)"],
  [191, "Agent indítás pluginból", "6. Subagentek, csapatok, workflow-k", "mcp", "implemented-core", "Agent indítás pluginból: `$.agent.spawn` (mindig háttérben), `$.agent.call` toolhívás agent nevében, `$.agent.list`, `$.agent.limits`"],
  [192, "Agent korlátok", "6. Subagentek, csapatok, workflow-k", "skill", "implemented-core", "Agent korlátok: `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`, `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` (beágyazott spawn mélység)"],
  [193, "Subagent modell felülírás", "6. Subagentek, csapatok, workflow-k", "skill", "implemented-core", "Subagent modell felülírás: `CLAUDE_CODE_SUBAGENT_MODEL` (+`_FORCE`), `CLAUDE_CODE_SUBAGENT_EFFORT`"],
  [194, "Agent Teams (kísérleti, `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS`)", "6. Subagentek, csapatok, workflow-k", "skill", "implemented-core", "Agent Teams (kísérleti, `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS`): teammate-ek közös feladattal, `<név>@<csapat>` címzéssel"],
  [195, "Teammate saját terminálpane-ben vagy in-process (`local_agent` / `in_…", "6. Subagentek, csapatok, workflow-k", "skill", "prepared-gated", "Teammate saját terminálpane-ben vagy in-process (`local_agent` / `in_process_teammate` task típus)"],
  [196, "Teammate idle értesítés, feladat kiosztás/átvétel csapaton belül", "6. Subagentek, csapatok, workflow-k", "skill", "prepared-gated", "Teammate idle értesítés, feladat kiosztás/átvétel csapaton belül"],
  [197, "Workflow", "6. Subagentek, csapatok, workflow-k", "skill", "implemented-core", "Workflow: determinisztikus többagentos orkesztráció scriptből, `/workflows` kezelőfelülettel"],
  [198, "Háttér-agent jelentés (report) és felülvizsgálat (`agent.report`, `Ag…", "6. Subagentek, csapatok, workflow-k", "skill", "prepared-gated", "Háttér-agent jelentés (report) és felülvizsgálat (`agent.report`, `AgentReportReview`)"],
  [199, "Agent ajánlás/offer", "6. Subagentek, csapatok, workflow-k", "skill", "prepared-gated", "Agent ajánlás/offer: plugin agent-típust ajánlhat a modellnek (`agent.offer`)"],
  [200, "Agent állapotok", "6. Subagentek, csapatok, workflow-k", "skill", "implemented-core", "Agent állapotok: running/waiting/idle/finished, szülő-gyerek kapcsolat, spawn eredet (modell/felhasználó/plugin) nyilvántartása"],
  [201, "Cross-session üzenetküldés sessionök között, bejövő szabályozással (`…", "6. Subagentek, csapatok, workflow-k", "skill", "prepared-gated", "Cross-session üzenetküldés sessionök között, bejövő szabályozással (`crossSessionInbound: refuse`)"],
  [202, "Loop/goal/routine autonóm futási módok agentekkel kombinálva", "6. Subagentek, csapatok, workflow-k", "skill", "prepared-gated", "Loop/goal/routine autonóm futási módok agentekkel kombinálva"],
  [203, "Agent Skills", "7. Skillek, pluginok, marketplace, modok", "mcp", "implemented-core", "Agent Skills: `SKILL.md` alapú, frontmatterrel (név, leírás, engedélyezett toolok stb.), igényre töltődik"],
  [204, "Skill források", "7. Skillek, pluginok, marketplace, modok", "skill", "prepared-gated", "Skill források: beépített, felhasználói, projekt, plugin, claude.ai-ról szinkronizált (`syncClaudeAiSkills`, `CLAUDE_CODE_SYNC_SKILLS`)"],
  [205, "Skill felülírás/letiltás", "7. Skillek, pluginok, marketplace, modok", "skill", "implemented-core", "Skill felülírás/letiltás: `skillOverrides` (pl. `\"auto-mode-setup\": \"off\"`)"],
  [206, "Skill shell végrehajtás tiltása", "7. Skillek, pluginok, marketplace, modok", "skill", "implemented-core", "Skill shell végrehajtás tiltása: `disableSkillShellExecution`; `PreSkillShellCommand` hook"],
  [207, "Beépített skillek említve", "7. Skillek, pluginok, marketplace, modok", "skill", "prepared-gated", "Beépített skillek említve: `claude-api`, `code-review`, `simplify`, `verify`, `deep-research`, `dataviz`, `plugin-authoring`, `run-skill-generator`, `update-config`, `less-permission-prompts`, `auto-mode-setup`"],
  [208, "Plugin szerkezet", "7. Skillek, pluginok, marketplace, modok", "mcp", "implemented-core", "Plugin szerkezet: `.claude-plugin/plugin.json` manifest + `commands/`, `agents/`, `skills/`, `hooks/`, `.mcp.json`"],
  [209, "Plugin manifest mezők", "7. Skillek, pluginok, marketplace, modok", "skill", "needs-data", "Plugin manifest mezők: name, version, description, author, `userConfig` (típusos felhasználói opciók), `types`, `dependencies`"],
  [210, "Plugin userConfig opciók a `/config` menüben jelennek meg, típusellen…", "7. Skillek, pluginok, marketplace, modok", "skill", "prepared-gated", "Plugin userConfig opciók a `/config` menüben jelennek meg, típusellenőrzéssel"],
  [211, "Marketplace", "7. Skillek, pluginok, marketplace, modok", "skill", "prepared-gated", "Marketplace: plugin katalógus JSON (`marketplace.json`, `$schema: claude-code-marketplace.json`), git-subdir forrásokkal"],
  [212, "Marketplace pluginok ebben a repóban (12)", "7. Skillek, pluginok, marketplace, modok", "mcp", "prepared-gated", "Marketplace pluginok ebben a repóban (12): `agent-sdk-dev`, `code-review`, `commit-commands`, `explanatory-output-style`, `feature-dev`, `frontend-design`, `hookify`, `learning-output-style`, `plugin-dev`, `pr-review-toolkit`, `ralph-loop`, `security-guidance`"],
  [213, "Marketplace szabályozás", "7. Skillek, pluginok, marketplace, modok", "skill", "prepared-gated", "Marketplace szabályozás: `strictKnownMarketplaces`, `extraKnownMarketplaces`, `blockedMarketplaces`, `enabledPlugins`, `pluginRedirects`, `allowedChannelPlugins`"],
  [214, "Plugin szinkron claude.ai-ról (`syncClaudeAiPlugins`), seed könyvtár…", "7. Skillek, pluginok, marketplace, modok", "skill", "prepared-gated", "Plugin szinkron claude.ai-ról (`syncClaudeAiPlugins`), seed könyvtár (`CLAUDE_CODE_PLUGIN_SEED_DIR`), HTTPS előnyben (`CLAUDE_CODE_PLUGIN_PREFER_HTTPS`)"],
  [215, "Mod", "7. Skillek, pluginok, marketplace, modok", "skill", "prepared-gated", "Mod: function-hook alapú plugin (`register(on, options)`, `($, e, next)` hookok), a binárisba építve szállít"],
  [216, "Mod", "7. Skillek, pluginok, marketplace, modok", "mcp", "needs-data", "Mod: `sec-default` — szervezeti hookok/settings/tool-policy/pinned env védelme a felhasználói pluginoktól, legkülső szinten"],
  [217, "Mod", "7. Skillek, pluginok, marketplace, modok", "skill", "prepared-gated", "Mod: `diff` — `/diff` pane, élő frissítés szerkesztésre/parancsra, ask gomb hunkokra"],
  [218, "Mod", "7. Skillek, pluginok, marketplace, modok", "skill", "prepared-gated", "Mod: `telemetry` — `$.telemetry.log/mark` first-party analitika kötegelt küldéssel, kikapcsolt analitikánál nem küld"],
  [219, "Mod", "7. Skillek, pluginok, marketplace, modok", "skill", "prepared-gated", "Mod: `agents-md` — `AGENTS.md` projektutasításként 4 módban (`claude-md`, `claude-md-or-agents-md` alapértelmezett, `claude-md-and-agents-md`, `managed-only`)"],
  [220, "Mod", "7. Skillek, pluginok, marketplace, modok", "mcp", "prepared-gated", "Mod: `privacy` — elutasítja a fiók/git email címét identitásként kiküldő shell/fájl/web/MCP hívást"],
  [221, "Mod", "7. Skillek, pluginok, marketplace, modok", "mcp", "prepared-gated", "Mod: `hipaa-default` — HIPAA szervezetnél admin által blokkolt MCP/connector tool és managed deny szabály alá eső hívás elutasítása kérdés nélkül"],
  [222, "Mod", "7. Skillek, pluginok, marketplace, modok", "mcp", "prepared-gated", "Mod: `easel` — diagramok a transcriptben: chart tool + automatikus chart MCP metrika-eredmények alá (Prometheus/Datadog/Grafana/Graphite/CloudWatch formátumok)"],
  [223, "Mod tesztelés", "7. Skillek, pluginok, marketplace, modok", "skill", "implemented-core", "Mod tesztelés: `claude plugin test <dir>`, `claude-code/testing` kit (`test/describe/expect/tier/mock`), felületenkénti mount"],
  [224, "Mod noun-szerződés", "7. Skillek, pluginok, marketplace, modok", "skill", "prepared-gated", "Mod noun-szerződés: plugin új `$` noun-t adhat `engine.create`-ben, saját `.d.ts` szerződéssel, függőségként hivatkozható"],
  [225, "Hot reload", "7. Skillek, pluginok, marketplace, modok", "skill", "prepared-gated", "Hot reload: plugin/mod módosítás újratöltése session közben, Claude által írt mod betöltése előtt kérdezhet (`forceHotReloadPrompt`)"],
  [226, "Plugin tier-rendszer", "7. Skillek, pluginok, marketplace, modok", "skill", "implemented-core", "Plugin tier-rendszer: `prepend` > `user` > `append` > `builtin` > `core` — hook-lánc sorrend és jogosultság"],
  [227, "Hook típusok", "8. Klasszikus hookok (settings hooks)", "skill", "implemented", "Hook típusok: `command` (shell, stdin JSON, exit kód 2 = blokkolás), `http` (URL POST), `prompt`/`agent` jellegű modell-kiértékelés, function-hook modul"],
  [228, "Hook matcher", "8. Klasszikus hookok (settings hooks)", "mcp", "implemented", "Hook matcher: toolnév/minta szerinti szűrés eseményenként"],
  [229, "`SessionStart` / `SessionEnd`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`SessionStart` / `SessionEnd` — session életciklus"],
  [230, "`Setup`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`Setup` — inicializálás (`--init`)"],
  [231, "`UserPromptSubmit`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`UserPromptSubmit` — prompt beküldés előtt (blokkolható, kontextus adható)"],
  [232, "`UserPromptExpansion`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`UserPromptExpansion` — slash/skill kibontáskor"],
  [233, "`PreToolUse`", "8. Klasszikus hookok (settings hooks)", "mcp", "implemented", "`PreToolUse` — toolhívás előtt: allow/deny/ask, input átírás (`updatedInput`)"],
  [234, "`PostToolUse` / `PostToolUseFailure` / `PostToolBatch`", "8. Klasszikus hookok (settings hooks)", "mcp", "implemented-core", "`PostToolUse` / `PostToolUseFailure` / `PostToolBatch` — tool után, hiba után, köteg után"],
  [235, "`PermissionRequest` / `PermissionDenied`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`PermissionRequest` / `PermissionDenied` — engedélykérés eldöntése hookból, elutasítás esemény"],
  [236, "`Notification`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`Notification` — értesítés küldésekor (pl. saját desktop notify)"],
  [237, "`Stop` / `StopFailure`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`Stop` / `StopFailure` — válasz vége, blokkolással folytatás kérhető; `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP` korlát"],
  [238, "`SubagentStart` / `SubagentStop`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`SubagentStart` / `SubagentStop` — subagent életciklus"],
  [239, "`TeammateIdle`, `TaskCreated`, `TaskCompleted`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`TeammateIdle`, `TaskCreated`, `TaskCompleted` — csapat/feladat események"],
  [240, "`PreCompact` / `PostCompact`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`PreCompact` / `PostCompact` — kontextus tömörítés előtt/után"],
  [241, "`ConfigChange`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`ConfigChange` — settings változás (user/project/local/policy/skills forrás)"],
  [242, "`CwdChanged`, `DirectoryAdded`, `FileChanged`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`CwdChanged`, `DirectoryAdded`, `FileChanged` — könyvtár/fájl változás figyelés (`watchPaths`)"],
  [243, "`InstructionsLoaded`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`InstructionsLoaded` — CLAUDE.md/utasításfájl betöltésekor"],
  [244, "`WorktreeCreate` / `WorktreeRemove`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`WorktreeCreate` / `WorktreeRemove` — worktree létrehozás egyedi logikával"],
  [245, "`Elicitation` / `ElicitationResult`", "8. Klasszikus hookok (settings hooks)", "mcp", "implemented-core", "`Elicitation` / `ElicitationResult` — MCP elicitation (szerver kérdez a felhasználótól)"],
  [246, "`MessageDisplay`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`MessageDisplay` — üzenet megjelenítés módosítása"],
  [247, "`Interrupt`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`Interrupt` — megszakításkor"],
  [248, "`PreModelSwitch` / `PostModelSwitch`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`PreModelSwitch` / `PostModelSwitch` — modellváltáskor"],
  [249, "`PreSkillShellCommand`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`PreSkillShellCommand` — skill shell parancsa előtt"],
  [250, "Hook kimenet mezők", "8. Klasszikus hookok (settings hooks)", "skill", "implemented", "Hook kimenet mezők: `decision: block`, `continue: false`, `additionalContext`, `hookSpecificOutput`, engedélyfrissítések (`PermissionUpdate`)"],
  [251, "Hook környezeti változók", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "Hook környezeti változók: `CLAUDE_PROJECT_DIR`, `CLAUDE_ENV_FILE` (env beállítás sessionre), `CLAUDE_PLUGIN_ROOT`, `CLAUDE_PLUGIN_DATA`, `CLAUDE_CODE_SESSION_ID`, `CLAUDE_EFFORT`"],
  [252, "HTTP hook védelem", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "HTTP hook védelem: `allowedHttpHookUrls`, `httpHookAllowedEnvVars`"],
  [253, "`allowManagedHooksOnly`, `disableAllHooks`", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "`allowManagedHooksOnly`, `disableAllHooks` — hook forrás korlátozása/tiltása"],
  [254, "Példa hook", "8. Klasszikus hookok (settings hooks)", "skill", "implemented-core", "Példa hook: Bash parancs validátor (grep→rg, find→rg --files átírás/javaslat)"],
  [255, "Eseményrendszer", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "implemented-core", "Eseményrendszer: 148 pontozott esemény (`noun.ige`), `on(esemény, ($, e, next) => …)` láncolással, matcher mintákkal, glob hookokkal"],
  [256, "`$.ui`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.ui` — notice, invalidate, blit (kép), resolve (elemtábla), log, ask, toast, notify, status, open/close pane, panes, place, render, scroll, focus, copy, selection, view"],
  [257, "Render komponensek hookolhatók (30)", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "Render komponensek hookolhatók (30): AskUserQuestion, Ask, UserMessage, AssistantMessage, CodeBlock, ToolUse, ToolResult, ToolGroup, ToolProgress, CommandOutput, Spinner, TurnDuration, InfoNotice, Welcome, SessionMode, PromptHint, StatusLine, Placeholder, AbovePrompt(List), BesidePrompt(List), AgentRow, CommandRow, ContextMenu, Pane, Placed, Backdrop, Underlay(List)"],
  [258, "UI elemek felületenként", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "UI elemek felületenként: Box, Text, Button, Input, Select, Link, Code, Markdown, Progress, Image, Svg, Raster (csak terminál), Client (felület-modul)"],
  [259, "JSX támogatás hook modulban (`h`/`Fragment` globálisok, nincs DOM/Nod…", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "JSX támogatás hook modulban (`h`/`Fragment` globálisok, nincs DOM/Node, nincs `require`, nincs dinamikus `import()`)"],
  [260, "`$.theme.set/clear`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.theme.set/clear` — téma programozott beállítása, shader háttér (`claude-code/shader` nyelv, ShaderProps)"],
  [261, "`$.model.fork`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.model.fork` — mellék-modellhívás forkolt kontextussal; `$.model.classify` — osztályozás; `model.complete` esemény"],
  [262, "`$.audio.play/speak`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.audio.play/speak` — hang lejátszás és beszédszintézis"],
  [263, "`$.mcp.call/connect`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.mcp.call/connect` — MCP tool hívása és szerver csatlakozás pluginból"],
  [264, "`$.session`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "implemented-core", "`$.session` — messages, cwd, root, model, turns, id, repo, surfaces/surface, usage, version, info, machine, redact, waitUntil, compact, load, send, append, authorize, identity"],
  [265, "`$.turn.abort`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.turn.abort` — kör megszakítása; `turn.start/step/complete` streaming események (szöveg, thinking, tool chunkok)"],
  [266, "`$.prompt`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.prompt` — submit, read, media, fill, paint, suggest, compose; események: attachment, autocomplete, change, context, edit, mention, section"],
  [267, "`$.tool`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "implemented-core", "`$.tool` — list, call, check (engedély-ellenőrzés), register; események: describe, judge, offer, run"],
  [268, "`$.command`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "implemented-core", "`$.command` — list, run, register; `command.describe`"],
  [269, "`$.config`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.config` — list, set; `/config` sorok leírásának hookolása (`config.describe`)"],
  [270, "`$.settings.read`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "implemented-core", "`$.settings.read` — settings olvasása forrásonként rétegezve (`SettingsLayer`, policy/user/project/local)"],
  [271, "`$.env.get/set`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "needs-data", "`$.env.get/set` — környezeti változók olvasása/állítása"],
  [272, "`$.fs`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.fs` — read, write, remove, rename, copy, list, exists, stat, ancestors"],
  [273, "`$.store`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.store` — perzisztens kulcs-érték tároló pluginonként (get/set/delete/keys, feltételes írás)"],
  [274, "`$.state`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.state` — reaktív állapot (atom/derive/read/update)"],
  [275, "`$.clock`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.clock` — now, sleep, after, every (időzítők)"],
  [276, "`$.http.fetch/stream`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.http.fetch/stream` — HTTP kérés streaminggel, tömörítéssel"],
  [277, "`$.process`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.process` — run, spawn (streaming chunkok), open/send/end/read/signal/close (interaktív gyermekfolyamat), hookEnv"],
  [278, "`$.vcs`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.vcs` — detect, diff, isolate (worktree), list, status, release — VCS-agnosztikus (git és más backendek)"],
  [279, "`$.wasm.compile`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`$.wasm.compile` — WebAssembly modul fordítása pluginban"],
  [280, "`$.telemetry.log/mark`", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "needs-data", "`$.telemetry.log/mark` — analitika esemény és feature-használat jelölés"],
  [281, "`engine.create` fold", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "`engine.create` fold: plugin noun hozzáadása/visszatartása a `$` felületből, validált formában"],
  [282, "Hook költségvetés", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "needs-data", "Hook költségvetés: 10 s (JIT nélküli buildben 40 s) dispatchenként, catch grace 1 s/15 s"],
  [283, "Attribution szöveg hook (`attribution.text`)", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "prepared-gated", "Attribution szöveg hook (`attribution.text`): commit/PR attribúció testreszabása"],
  [284, "Plugin validate riport típusai", "9. Function-hook plugin API (`$` felület, d.ts)", "mcp", "needs-data", "Plugin validate riport típusai: gating hookok, shader költség (GPU), WASM fájlok, matcher-ek elemzése"],
  [285, "MCP szerver típusok", "10. MCP (Model Context Protocol)", "mcp", "implemented-core", "MCP szerver típusok: stdio, HTTP, SSE jellegű távoli szerverek, `.mcp.json` projektkonfiguráció"],
  [286, "MCP OAuth bejelentkezés, token kezelés, XAA cross-app access (`CLAUDE…", "10. MCP (Model Context Protocol)", "mcp", "prepared-gated", "MCP OAuth bejelentkezés, token kezelés, XAA cross-app access (`CLAUDE_CODE_ENABLE_XAA`)"],
  [287, "MCP toolok, promptok (slash parancsként), erőforrások (@-mention), el…", "10. MCP (Model Context Protocol)", "mcp", "implemented-core", "MCP toolok, promptok (slash parancsként), erőforrások (@-mention), elicitation"],
  [288, "Managed MCP", "10. MCP (Model Context Protocol)", "mcp", "prepared-gated", "Managed MCP: `managed-mcp.json`, `allowManagedMcpServersOnly`, `allowedMcpServers`, `deniedMcpServers` (pl. `claude-in-chrome`, `computer-use`, `ide` tiltása)"],
  [289, "MCP időkorlátok", "10. MCP (Model Context Protocol)", "mcp", "prepared-gated", "MCP időkorlátok: `MCP_TIMEOUT`, `MCP_TOOL_TIMEOUT`, `CLAUDE_CODE_MCP_STARTUP_WAIT_MS`, nem blokkoló csatlakozás (`MCP_CONNECTION_NONBLOCKING`)"],
  [290, "MCP leírás korlát (`CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH`), tool se…", "10. MCP (Model Context Protocol)", "mcp", "prepared-gated", "MCP leírás korlát (`CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH`), tool search deferral MCP toolokra"],
  [291, "MCP tasks", "10. MCP (Model Context Protocol)", "mcp", "prepared-gated", "MCP tasks: hosszú futású MCP feladatok háttérben (`CLAUDE_CODE_DISABLE_MCP_TASKS`, `CLAUDE_CODE_DISABLE_MCP_TASK_BACKGROUND`)"],
  [292, "Claude.ai connectorok szinkronja/tiltása (`disableClaudeAiConnectors`)", "10. MCP (Model Context Protocol)", "mcp", "prepared-gated", "Claude.ai connectorok szinkronja/tiltása (`disableClaudeAiConnectors`)"],
  [293, "MCP szerver provenance", "10. MCP (Model Context Protocol)", "mcp", "implemented-core", "MCP szerver provenance: honnan származik egy szerver (user/project/plugin/managed) nyilvántartása"],
  [294, "`alwaysLoad` MCP szerver/tool jelölés", "10. MCP (Model Context Protocol)", "mcp", "implemented-core", "`alwaysLoad` MCP szerver/tool jelölés — deferral alóli kivétel"],
  [295, "Settings hierarchia", "11. Settings konfigurációs kulcsok", "skill", "implemented", "Settings hierarchia: enterprise managed > user (`~/.claude/settings.json`) > project (`.claude/settings.json`) > local (`settings.local.json`), plusz CLI `--settings`"],
  [296, "`permissions.allow/ask/deny` szabálylisták, `Tool(minta)` szintaxissa…", "11. Settings konfigurációs kulcsok", "mcp", "implemented-core", "`permissions.allow/ask/deny` szabálylisták, `Tool(minta)` szintaxissal (pl. `Read(~/.ssh/**)`, `Bash(git push:*)`)"],
  [297, "`permissions.defaultMode`, `permissions.additionalDirectories`, `perm…", "11. Settings konfigurációs kulcsok", "skill", "implemented-core", "`permissions.defaultMode`, `permissions.additionalDirectories`, `permissions.disableBypassPermissionsMode`"],
  [298, "`allowManagedPermissionRulesOnly`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`allowManagedPermissionRulesOnly` — csak managed engedélyszabályok érvényesek"],
  [299, "`model`, `availableModels`, `enforceAvailableModels`, `deniedModels`,…", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`model`, `availableModels`, `enforceAvailableModels`, `deniedModels`, `modelOverrides`, `fallbackModel`, `modelPicker`"],
  [300, "`effortLevel`, `maxEffortLevel`, `alwaysThinkingEnabled` jellegű gond…", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`effortLevel`, `maxEffortLevel`, `alwaysThinkingEnabled` jellegű gondolkodás beállítások"],
  [301, "`env`", "11. Settings konfigurációs kulcsok", "skill", "needs-data", "`env` — környezeti változók settingsből"],
  [302, "`hooks`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`hooks` — klasszikus hook definíciók"],
  [303, "`mcpServers`", "11. Settings konfigurációs kulcsok", "mcp", "implemented-core", "`mcpServers` — MCP szerver definíciók settingsben"],
  [304, "`enabledPlugins`, `extraKnownMarketplaces`, `strictKnownMarketplaces`…", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`enabledPlugins`, `extraKnownMarketplaces`, `strictKnownMarketplaces`, `blockedMarketplaces`"],
  [305, "`forceLoginMethod` (`claudeai`/`console`), `forceLoginOrgUUID`, `forc…", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`forceLoginMethod` (`claudeai`/`console`), `forceLoginOrgUUID`, `forceLoginGatewayUrl`"],
  [306, "`allowedProviders`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`allowedProviders` — engedélyezett modell-providerök"],
  [307, "`apiKeyHelper`, `awsAuthRefresh`, `awsCredentialExport`, `gcpAuthRefr…", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`apiKeyHelper`, `awsAuthRefresh`, `awsCredentialExport`, `gcpAuthRefresh`, `headersHelper`, `otelHeadersHelper`, `policyHelper` — külső parancs alapú hitelesítés/fejléc"],
  [308, "`cleanupPeriodDays`, `desktopSessionCleanupPeriodDays`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`cleanupPeriodDays`, `desktopSessionCleanupPeriodDays` — session megőrzési idő"],
  [309, "`autoCompactWindow`, `promptCacheTtl`, `subagentPromptCacheTtl`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`autoCompactWindow`, `promptCacheTtl`, `subagentPromptCacheTtl` — kontextus/cache hangolás"],
  [310, "`language`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`language` — válasz nyelve; `outputStyles`; `spinnerVerbs`, `spinnerTipsOverride` — spinner szövegek"],
  [311, "`statusLine`, `subagentStatusLine`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`statusLine`, `subagentStatusLine` — státuszsor parancs"],
  [312, "`fileSuggestion`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`fileSuggestion` — fájljavaslat (@-mention) egyedi parancs"],
  [313, "`plansDirectory`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`plansDirectory` — plan fájlok helye; `claudeMdExcludes` — kizárt CLAUDE.md fájlok"],
  [314, "`includeGitInstructions`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`includeGitInstructions` — git utasítások a system promptban"],
  [315, "`attribution`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`attribution` — commit/PR attribúció beállítás"],
  [316, "`companyAnnouncements`", "11. Settings konfigurációs kulcsok", "skill", "needs-data", "`companyAnnouncements` — vállalati bejelentések megjelenítése"],
  [317, "`autoMode`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`autoMode` — auto mód szabályok: `environment`, `soft_deny`, `hard_deny`, `classifyAllShell`, `$defaults` öröklés"],
  [318, "`disableAutoMode`, `disableRemoteControl`, `disableSideloadFlags`, `d…", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`disableAutoMode`, `disableRemoteControl`, `disableSideloadFlags`, `disableClaudeAiConnectors`, `disableSkillShellExecution`, `disableAllHooks` — funkciótiltó kapcsolók"],
  [319, "`strictPluginOnlyCustomization`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`strictPluginOnlyCustomization` — testreszabás csak pluginból"],
  [320, "`forceRemoteSettingsRefresh`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`forceRemoteSettingsRefresh` — távoli managed settings kényszerített frissítése"],
  [321, "`enableArtifact`, `syncClaudeAiSkills`, `syncClaudeAiPlugins`, `skill…", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`enableArtifact`, `syncClaudeAiSkills`, `syncClaudeAiPlugins`, `skillOverrides`, `crossSessionInbound`"],
  [322, "`remoteControlAtStartup`, `keybindingFlavor`, `wheelScrollAcceleratio…", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`remoteControlAtStartup`, `keybindingFlavor`, `wheelScrollAccelerationEnabled`, `bashEditDiffEnabled`, `taskOutputMaxChars`, `respectGitignore`"],
  [323, "`worktree` beállítások", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`worktree` beállítások: `sparsePaths` stb"],
  [324, "`sandbox`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`sandbox` — lásd 13. csoport"],
  [325, "`orgPluginSettings`, `managedSettings`", "11. Settings konfigurációs kulcsok", "skill", "needs-data", "`orgPluginSettings`, `managedSettings` — szervezeti plugin/settings réteg"],
  [326, "`dialogExpiry`, `modelPricing`", "11. Settings konfigurációs kulcsok", "skill", "prepared-gated", "`dialogExpiry`, `modelPricing` — párbeszéd lejárat, egyedi modellárazás"],
  [327, "Hitelesítés", "12. Környezeti változók (env nevek)", "skill", "prepared-gated", "Hitelesítés: `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_ORGANIZATION_ID`, `ANTHROPIC_WORKSPACE_ID`, `ANTHROPIC_SERVICE_ACCOUNT_ID`, `ANTHROPIC_FEDERATION_RULE_ID`"],
  [328, "Provider kapcsolók", "12. Környezeti változók (env nevek)", "skill", "prepared-gated", "Provider kapcsolók: `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX`, `CLAUDE_CODE_USE_FOUNDRY`, `CLAUDE_CODE_USE_MANTLE`, `CLAUDE_CODE_USE_GATEWAY`, `CLAUDE_CODE_USE_ANTHROPIC_AWS`, `CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD`"],
  [329, "Endpointok", "12. Környezeti változók (env nevek)", "skill", "prepared-gated", "Endpointok: `ANTHROPIC_BASE_URL`, `ANTHROPIC_BEDROCK_BASE_URL`, `CLAUDE_CODE_CUSTOM_OAUTH_URL`, `CLAUDE_LOCAL_OAUTH_API_BASE`"],
  [330, "Modell alapértelmezések", "12. Környezeti változók (env nevek)", "skill", "needs-data", "Modell alapértelmezések: `ANTHROPIC_MODEL`, `ANTHROPIC_DEFAULT_OPUS_MODEL`, `ANTHROPIC_DEFAULT_SONNET_MODEL`, `ANTHROPIC_DEFAULT_HAIKU_MODEL`, `ANTHROPIC_SMALL_FAST_MODEL`, `CLAUDE_CODE_WEB_SEARCH_MODEL`, `CLAUDE_CODE_AUTO_MODE_MODEL`, `CLAUDE_CODE_MODEL_CATALOG`"],
  [331, "Felhős régiók", "12. Környezeti változók (env nevek)", "skill", "prepared-gated", "Felhős régiók: `AWS_REGION`, `AWS_PROFILE`, `AWS_BEARER_TOKEN_BEDROCK`, `ANTHROPIC_BEDROCK_REGION_PREFIX`, `VERTEX_REGION_CLAUDE_*`, `GOOGLE_API_KEY`"],
  [332, "Konfiguráció helye", "12. Környezeti változók (env nevek)", "skill", "prepared-gated", "Konfiguráció helye: `CLAUDE_CONFIG_DIR`, `CLAUDE_CODE_MANAGED_SETTINGS_PATH`, `CLAUDE_CODE_REMOTE_SETTINGS_PATH`, `CLAUDE_SECURESTORAGE_CONFIG_DIR`, `CLAUDE_CODE_TMPDIR`"],
  [333, "Telemetria kikapcsolás", "12. Környezeti változók (env nevek)", "skill", "needs-data", "Telemetria kikapcsolás: `DISABLE_TELEMETRY`, `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`, `DISABLE_ERROR_REPORTING`, `CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY`, `DISABLE_FEEDBACK_COMMAND`, `DISABLE_INSTALL_GITHUB_APP_COMMAND`"],
  [334, "OpenTelemetry", "12. Környezeti változók (env nevek)", "mcp", "prepared-gated", "OpenTelemetry: `CLAUDE_CODE_ENABLE_TELEMETRY`, `OTEL_METRICS_EXPORTER`, `OTEL_LOGS_EXPORTER`, `OTEL_EXPORTER_OTLP_ENDPOINT/PROTOCOL/TIMEOUT`, `OTEL_LOG_USER_PROMPTS`, `OTEL_LOG_ASSISTANT_RESPONSES`, `OTEL_LOG_TOOL_DETAILS`, `OTEL_LOG_TOOL_CONTENT`, `OTEL_LOG_TOOL_NAMES`, `OTEL_LOG_RAW_API_BODIES`, `OTEL_LOG_SYSTEM_PROMPTS`, `OTEL_RESOURCE_ATTRIBUTES`, `OTEL_SERVICE_NAME`"],
  [335, "Proxy", "12. Környezeti változók (env nevek)", "skill", "needs-data", "Proxy: `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY` (+ kisbetűs változatok), `CLAUDE_CODE_PROXY_RESOLVES_HOSTS`, `CLAUDE_CODE_CLIENT_CERT`, `CLAUDE_CODE_CERT_STORE`"],
  [336, "Kontextus/tömörítés", "12. Környezeti változók (env nevek)", "skill", "prepared-gated", "Kontextus/tömörítés: `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`, `DISABLE_COMPACT`, `CLAUDE_CODE_MAX_CONTEXT_TOKENS`, `CLAUDE_CODE_DISABLE_1M_CONTEXT`, `CLAUDE_CODE_MAX_OUTPUT_TOKENS`"],
  [337, "Prompt cache", "12. Környezeti változók (env nevek)", "skill", "needs-data", "Prompt cache: `DISABLE_PROMPT_CACHING` (+`_OPUS`/`_SONNET`), `ENABLE_PROMPT_CACHING_1H`, `CLAUDE_CODE_ATTRIBUTION_HEADER`"],
  [338, "Effort/gondolkodás", "12. Környezeti változók (env nevek)", "skill", "prepared-gated", "Effort/gondolkodás: `CLAUDE_CODE_EFFORT_LEVEL`, `CLAUDE_EFFORT`, `CLAUDE_CODE_DISABLE_ULTRATHINK`, `CLAUDE_CODE_OPUS_4_6_FAST_MODE_OVERRIDE`"],
  [339, "Funkciókapcsolók", "12. Környezeti változók (env nevek)", "mcp", "prepared-gated", "Funkciókapcsolók: `CLAUDE_CODE_ENABLE_AUTO_MODE`, `CLAUDE_CODE_ENABLE_TODO_TOOLS`, `CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY`, `CLAUDE_CODE_ENABLE_XAA`, `CLAUDE_CODE_ENABLE_FINE_GRAINED_TOOL_STREAMING`, `CLAUDE_CODE_ENABLE_AWAY_SUMMARY`, `ENABLE_TOOL_SEARCH`"],
  [340, "Tiltó kapcsolók", "12. Környezeti változók (env nevek)", "skill", "prepared-gated", "Tiltó kapcsolók: `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`, `CLAUDE_CODE_DISABLE_ATTACHMENTS`, `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS`, `CLAUDE_CODE_DISABLE_FILE_CHECKPOINTING`, `CLAUDE_CODE_DISABLE_AUTO_MEMORY`, `CLAUDE_CODE_DISABLE_GIT_INSTRUCTIONS`, `CLAUDE_CODE_DISABLE_CLAUDE_MDS`, `CLAUDE_CODE_DISABLE_WEB_FETCH`, `CLAUDE_CODE_DISABLE_TERMINAL_TITLE`, `CLAUDE_CODE_DISABLE_ACCOUNT_DIALOG`, `CLAUDE_CODE_DISABLE_FEATURE_FLAGS`, `DISABLE_AUTOUPDATER`"],
  [341, "Shell", "12. Környezeti változók (env nevek)", "skill", "prepared-gated", "Shell: `CLAUDE_CODE_SHELL`, `CLAUDE_CODE_SHELL_PREFIX`, `CLAUDE_CODE_GIT_BASH_PATH`, `CLAUDE_BASH_NO_LOGIN`, `USE_BUILTIN_RIPGREP`, `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB`"],
  [342, "Session", "12. Környezeti változók (env nevek)", "skill", "prepared-gated", "Session: `CLAUDE_CODE_SESSION_ID`, `CLAUDE_CODE_ENTRYPOINT`, `CLAUDE_CODE_REMOTE`, `CLAUDE_CODE_REMOTE_SESSION_ID`, `CLAUDE_CODE_SKIP_PROMPT_HISTORY`, `CLAUDE_CODE_RESUME_INTERRUPTED_TURN` (+`_MAX_AGE_MS`), `CLAUDE_CODE_RESUME_HINT_COMMAND`"],
  [343, "Megbízhatóság/időkorlát", "12. Környezeti változók (env nevek)", "skill", "needs-data", "Megbízhatóság/időkorlát: `API_TIMEOUT_MS`, `CLAUDE_STREAM_IDLE_TIMEOUT_MS`, `CLAUDE_CODE_MAX_RETRIES`, `CLAUDE_CODE_RETRY_WATCHDOG` (+`_MAX_SUBAGENT_MODEL_LIMIT_WAIT_MS`), `CLAUDE_CODE_OVERLOADED_RETRY_MAX_DELAY_MS`, `CLAUDE_CODE_WEBFETCH_SILENCE_MS`, `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS`"],
  [344, "UI", "12. Környezeti változók (env nevek)", "skill", "needs-data", "UI: `NO_COLOR`, `FORCE_COLOR`, `FORCE_HYPERLINK`, `CLAUDE_CODE_NO_FLICKER`, `CLAUDE_CODE_ACCESSIBILITY`, `CLAUDE_AX_SCREEN_READER`, `CLAUDE_CODE_HORIZONTAL_SCROLL`, `CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN`, `CLAUDE_CODE_DISABLE_MOUSE_CLICKS`, `CLAUDE_CODE_IMAGE_THUMBNAILS`, `CLAUDE_CODE_DIM_BEHIND_DIALOGS`, `CLAUDE_CODE_SHOW_HIDDEN_CHARACTERS`"],
  [345, "Belső/host", "12. Környezeti változók (env nevek)", "skill", "prepared-gated", "Belső/host: `CLAUDE_CODE_SIMPLE`, `CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT`, `CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST`, `CLAUDE_CODE_PROCESS_WRAPPER`, `CLAUDE_CODE_HOST_PLATFORM`, `CLAUDE_CODE_EXTRA_BODY`, `CLAUDE_CODE_GATEWAY_HINT_HEADERS`, `CLAUDE_CODE_PERFORCE_MODE`, `CLAUDE_CODE_AUTOMOUNT_ROOTS`, `CLAUDE_CODE_RESTRICT_PERSONAL_CONFIG`, `CLAUDE_CODE_RESTRICTED`, `CLAUDE_CODE_SAFE_MODE`"],
  [346, "Teszt/mock", "12. Környezeti változók (env nevek)", "skill", "prepared-gated", "Teszt/mock: `CLAUDE_CODE_MOCK_REMOTE_SETTINGS`, `USE_LOCAL_OAUTH`, `USE_STAGING_OAUTH`, `CLAUDE_CODE_DISABLE_ADMIN_ENV_UNION`, `CLAUDE_CODE_RESTORE_CONFIG_FROM_BACKUP`"],
  [347, "Permission mód", "13. Permission módok, sandbox, biztonság", "skill", "implemented", "Permission mód: `default` — kérdez minden nem engedélyezett hívásnál"],
  [348, "Permission mód", "13. Permission módok, sandbox, biztonság", "skill", "implemented", "Permission mód: `acceptEdits` — fájlszerkesztés automatikusan elfogadva"],
  [349, "Permission mód", "13. Permission módok, sandbox, biztonság", "skill", "implemented", "Permission mód: `plan` — csak olvasás/tervezés, jóváhagyás után végrehajtás"],
  [350, "Permission mód", "13. Permission módok, sandbox, biztonság", "skill", "implemented", "Permission mód: `bypassPermissions` — minden engedély kihagyása (letiltható managed settingsből)"],
  [351, "Permission mód", "13. Permission módok, sandbox, biztonság", "skill", "implemented", "Permission mód: `dontAsk` — nem kérdez, a nem engedélyezettet elutasítja"],
  [352, "Permission mód", "13. Permission módok, sandbox, biztonság", "skill", "implemented-core", "Permission mód: `auto` — biztonsági osztályozó (classifier) dönt; régebbi modellen defaultra esik vissza"],
  [353, "Auto mód szabályrendszer", "13. Permission módok, sandbox, biztonság", "skill", "implemented-core", "Auto mód szabályrendszer: environment/soft_deny/hard_deny listák, `classifyAllShell`, szerver oldali osztályozó (`CLAUDE_CODE_AUTO_MODE_SERVER`)"],
  [354, "Engedélyszabály szintaxis", "13. Permission módok, sandbox, biztonság", "mcp", "implemented", "Engedélyszabály szintaxis: `Tool`, `Tool(minta)`, Bash parancs-prefix (`Bash(git commit:*)`), útvonal-glob (`Read(~/.ssh/**)`)"],
  [355, "Workspace trust", "13. Permission módok, sandbox, biztonság", "skill", "implemented-core", "Workspace trust: mappa első megnyitásakor bizalmi kérdés, `--trust-workspace`"],
  [356, "Bash sandbox (macOS Seatbelt / Linux bubblewrap)", "13. Permission módok, sandbox, biztonság", "skill", "prepared-gated", "Bash sandbox (macOS Seatbelt / Linux bubblewrap): `sandbox.enabled`, `autoAllowBashIfSandboxed`, `allowUnsandboxedCommands`, `excludedCommands`, `failIfUnavailable`"],
  [357, "Sandbox hálózat", "13. Permission módok, sandbox, biztonság", "skill", "prepared-gated", "Sandbox hálózat: `allowedDomains`, `allowManagedDomainsOnly`, `allowUnixSockets`, `allowAllUnixSockets`, `allowLocalBinding`, `httpProxyPort`, `socksProxyPort`"],
  [358, "Sandbox fájlrendszer", "13. Permission módok, sandbox, biztonság", "skill", "prepared-gated", "Sandbox fájlrendszer: `denyWrite`, `allowWrite`, `denyRead`, `allowRead`, `allowManagedReadPathsOnly`"],
  [359, "Sandbox credential védelem", "13. Permission módok, sandbox, biztonság", "skill", "prepared-gated", "Sandbox credential védelem: fájlok és env változók deny listája (AWS/GH/NPM/Anthropic kulcsok)"],
  [360, "`enableWeakerNestedSandbox`, `enableWeakerNetworkIsolation`, `dangero…", "13. Permission módok, sandbox, biztonság", "skill", "prepared-gated", "`enableWeakerNestedSandbox`, `enableWeakerNetworkIsolation`, `dangerouslyDisableSandbox` — gyengített sandbox kapcsolók"],
  [361, "A sandbox csak a Bash toolra vonatkozik, más toolokra/hookokra nem", "13. Permission módok, sandbox, biztonság", "mcp", "prepared-gated", "A sandbox csak a Bash toolra vonatkozik, más toolokra/hookokra nem"],
  [362, "Devcontainer sandbox", "13. Permission módok, sandbox, biztonság", "skill", "prepared-gated", "Devcontainer sandbox: NET_ADMIN/NET_RAW cap, egress firewall script (`init-firewall.sh`)"],
  [363, "GitHub Actions keményítés", "13. Permission módok, sandbox, biztonság", "skill", "prepared-gated", "GitHub Actions keményítés: egress-firewall runner, hálózati allowlist (`mode: enforce`), `--permission-mode auto`, minimális `permissions:` blokk"],
  [364, "Workflow hardening ellenőrző script és CI job", "13. Permission módok, sandbox, biztonság", "skill", "prepared-gated", "Workflow hardening ellenőrző script és CI job"],
  [365, "Sec-default mod védelmi sorai", "13. Permission módok, sandbox, biztonság", "mcp", "prepared-gated", "Sec-default mod védelmi sorai: managed hookok/settings/pinned env/tool-policy elrejtése user pluginoktól, modellhívás engedély előtti futtatásának megakadályozása"],
  [366, "Privacy mod", "13. Permission módok, sandbox, biztonság", "skill", "prepared-gated", "Privacy mod: email identitásként való kiküldés blokkolása, `session.identity` user-tier elutasítása"],
  [367, "Hitelesítő adatok tárolása", "13. Permission módok, sandbox, biztonság", "skill", "prepared-gated", "Hitelesítő adatok tárolása: `~/.claude/.credentials.json`, secure storage, OAuth token, API kulcs helper"],
  [368, "Titkok kiszűrése transcriptből", "13. Permission módok, sandbox, biztonság", "skill", "prepared-gated", "Titkok kiszűrése transcriptből: `session.redact`"],
  [369, "Biztonsági bejelentés", "13. Permission módok, sandbox, biztonság", "skill", "prepared-gated", "Biztonsági bejelentés: SECURITY.md, Anthropic bug bounty"],
  [370, "`CLAUDE.md` projektutasítás", "14. Memória, CLAUDE.md, session, kontextus", "skill", "implemented-core", "`CLAUDE.md` projektutasítás: könyvtárfán felfelé gyűjtve, beágyazott (nested) CLAUDE.md Read-kor csatolva"],
  [371, "Felhasználói `~/.claude/CLAUDE.md`, szervezeti managed CLAUDE.md, `.c…", "14. Memória, CLAUDE.md, session, kontextus", "skill", "implemented-core", "Felhasználói `~/.claude/CLAUDE.md`, szervezeti managed CLAUDE.md, `.claude/CLAUDE.md` változatok"],
  [372, "CLAUDE.md importok (`@fájl` hivatkozás) és symlinkek kezelése, duplik…", "14. Memória, CLAUDE.md, session, kontextus", "skill", "implemented-core", "CLAUDE.md importok (`@fájl` hivatkozás) és symlinkek kezelése, duplikáció kiszűrés"],
  [373, "`AGENTS.md` támogatás az agents-md moddal (4 mód, lásd 219.)", "14. Memória, CLAUDE.md, session, kontextus", "skill", "implemented-core", "`AGENTS.md` támogatás az agents-md moddal (4 mód, lásd 219.)"],
  [374, "Auto memory", "14. Memória, CLAUDE.md, session, kontextus", "skill", "implemented-core", "Auto memory: a modell saját jegyzeteket ír/olvas sessionök között (`CLAUDE_CODE_DISABLE_AUTO_MEMORY` kapcsolóval)"],
  [375, "`/memory` kezelőfelület memória fájlokhoz", "14. Memória, CLAUDE.md, session, kontextus", "skill", "implemented-core", "`/memory` kezelőfelület memória fájlokhoz"],
  [376, "Session transcript mentés lemezre, folytatás (`--resume`), elágaztatá…", "14. Memória, CLAUDE.md, session, kontextus", "skill", "implemented-core", "Session transcript mentés lemezre, folytatás (`--resume`), elágaztatás (`--fork-session`, `/branch`)"],
  [377, "Checkpoint/rewind", "14. Memória, CLAUDE.md, session, kontextus", "skill", "implemented-core", "Checkpoint/rewind: fájlállapot és beszélgetés visszaállítása korábbi üzenetre (`CLAUDE_CODE_DISABLE_FILE_CHECKPOINTING`)"],
  [378, "Kontextus tömörítés (compact)", "14. Memória, CLAUDE.md, session, kontextus", "skill", "implemented-core", "Kontextus tömörítés (compact): kézi `/compact` utasítással, automatikus küszöbnél, `PreCompact`/`PostCompact` hookokkal"],
  [379, "Kontextus mérés", "14. Memória, CLAUDE.md, session, kontextus", "mcp", "implemented-core", "Kontextus mérés: kategóriánkénti tokenbontás (system prompt, toolok, MCP, skillek, memória fájlok, üzenetek)"],
  [380, "Prompt cache", "14. Memória, CLAUDE.md, session, kontextus", "skill", "implemented-core", "Prompt cache: TTL beállítás, cache miss ok elemzés (`PromptCacheMissCause`), `breakPromptCache` jelzés plugin válaszban"],
  [381, "@-mention fájl/csatolmány", "14. Memória, CLAUDE.md, session, kontextus", "mcp", "implemented-core", "@-mention fájl/csatolmány: fájl, könyvtár, MCP erőforrás, kép beillesztése promptba, autocomplete"],
  [382, "Kép/PDF csatolmány, vágólapról beillesztett kép, drag-drop", "14. Memória, CLAUDE.md, session, kontextus", "skill", "prepared-gated", "Kép/PDF csatolmány, vágólapról beillesztett kép, drag-drop"],
  [383, "Prompt javaslat (suggested next prompt), prompt history (Ctrl+R keres…", "14. Memória, CLAUDE.md, session, kontextus", "skill", "implemented-core", "Prompt javaslat (suggested next prompt), prompt history (Ctrl+R keresés), `CLAUDE_CODE_SKIP_PROMPT_HISTORY`"],
  [384, "Session költség és használat", "14. Memória, CLAUDE.md, session, kontextus", "skill", "implemented-core", "Session költség és használat: token, költség, rate limit állapot (`SessionCost`, `SessionRateLimit`)"],
  [385, "Away summary", "14. Memória, CLAUDE.md, session, kontextus", "skill", "prepared-gated", "Away summary: távollét után összefoglaló (`CLAUDE_CODE_ENABLE_AWAY_SUMMARY`)"],
  [386, "Session export/megosztás (`/export`, `/share`)", "14. Memória, CLAUDE.md, session, kontextus", "skill", "prepared-gated", "Session export/megosztás (`/export`, `/share`)"],
  [387, "Megszakított kör folytatása resume-kor (`CLAUDE_CODE_RESUME_INTERRUPT…", "14. Memória, CLAUDE.md, session, kontextus", "skill", "prepared-gated", "Megszakított kör folytatása resume-kor (`CLAUDE_CODE_RESUME_INTERRUPTED_TURN`)"],
  [388, "Transcript helyi GC (`CLAUDE_CODE_TRANSCRIPT_LOCAL_GC`), megőrzési id…", "14. Memória, CLAUDE.md, session, kontextus", "skill", "prepared-gated", "Transcript helyi GC (`CLAUDE_CODE_TRANSCRIPT_LOCAL_GC`), megőrzési idő (`cleanupPeriodDays`)"],
  [389, "VS Code kiterjesztés (`anthropic.claude-code`)", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "VS Code kiterjesztés (`anthropic.claude-code`): diff nézet, kijelölés átadása, @-mention, diagnosztika megosztás"],
  [390, "JetBrains IDE integráció", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "JetBrains IDE integráció"],
  [391, "IDE MCP szerver (`ide`)", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "IDE MCP szerver (`ide`): IDE állapot/diagnosztika toolként, managed tiltólistán szerepelhet"],
  [392, "Claude in Chrome (`claude-in-chrome` MCP)", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "Claude in Chrome (`claude-in-chrome` MCP): böngésző vezérlés, `--chrome` flag, `/chrome` parancs"],
  [393, "Computer use (`computer-use` MCP)", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "Computer use (`computer-use` MCP): képernyő/egér/billentyű vezérlés"],
  [394, "Git integráció", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "Git integráció: status/diff/commit/PR workflow, branch kezelés, worktree, git proxy (`--use-anthropic-git-proxy`), `gh` wrapper (`--use-anthropic-gh`)"],
  [395, "Perforce mód (`CLAUDE_CODE_PERFORCE_MODE`), nem-git VCS backendek a d…", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "Perforce mód (`CLAUDE_CODE_PERFORCE_MODE`), nem-git VCS backendek a diff modban"],
  [396, "GitHub app", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "GitHub app: @claude említés, PR review, issue triage automatizálás"],
  [397, "Hangbevitel/diktálás (`/voice`), hangkimenet pluginból (`$.audio.speak`)", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "Hangbevitel/diktálás (`/voice`), hangkimenet pluginból (`$.audio.speak`)"],
  [398, "Értesítések", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "Értesítések: desktop notify, `Notification` hook, plugin toast/notify"],
  [399, "Billentyűparancsok", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "Billentyűparancsok: Ctrl+C megszakítás, Ctrl+O transcript nézet, Shift+Tab módváltás, Ctrl+G külső szerkesztő, Ctrl+R history, Ctrl+B háttérbe, Ctrl+Z felfüggesztés, Esc megszakítás, vim mód, egyedi keybindings fájl"],
  [400, "Témák és shader háttér, státuszsor, spinner testreszabás, output styl…", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "Témák és shader háttér, státuszsor, spinner testreszabás, output style-ok"],
  [401, "Artifacts", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "Artifacts: HTML oldal generálás és megosztás, `/artifacts` lista, `enableArtifact` kapcsoló"],
  [402, "Design integráció", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "Design integráció: `/design`, `/design-sync` (design rendszer szinkron)"],
  [403, "Csatornák (channels)", "15. IDE, böngésző, távoli és egyéb integrációk", "mcp", "prepared-gated", "Csatornák (channels): külső üzenetforrások sessionbe kötése (`--channels`, `allowedChannelPlugins`)"],
  [404, "Modellcsaládok", "16. Modellek, providerök, gateway, auth", "mcp", "needs-data", "Modellcsaládok: Opus, Sonnet, Haiku, Fable (aliasok: `opus`, `sonnet`, `haiku`, `fable`, `opusplan`, `best`, `default`)"],
  [405, "Effort szintek", "16. Modellek, providerök, gateway, auth", "mcp", "needs-data", "Effort szintek: low/medium/high/xhigh/max, `ultracode`/`ultrathink` kulcsszavas emelés"],
  [406, "Fast mód Opusra (`/fast`), fallback modell túlterhelésre", "16. Modellek, providerök, gateway, auth", "mcp", "needs-data", "Fast mód Opusra (`/fast`), fallback modell túlterhelésre"],
  [407, "Provider", "16. Modellek, providerök, gateway, auth", "mcp", "prepared-gated", "Provider: Anthropic API közvetlenül (API kulcs vagy Claude előfizetés OAuth)"],
  [408, "Provider", "16. Modellek, providerök, gateway, auth", "mcp", "prepared-gated", "Provider: Amazon Bedrock (`CLAUDE_CODE_USE_BEDROCK`, AWS auth refresh/credential export)"],
  [409, "Provider", "16. Modellek, providerök, gateway, auth", "mcp", "prepared-gated", "Provider: Google Vertex AI (`CLAUDE_CODE_USE_VERTEX`, gcpAuthRefresh)"],
  [410, "Provider", "16. Modellek, providerök, gateway, auth", "mcp", "prepared-gated", "Provider: Microsoft Foundry (`CLAUDE_CODE_USE_FOUNDRY`)"],
  [411, "Provider", "16. Modellek, providerök, gateway, auth", "mcp", "prepared-gated", "Provider: Mantle (`CLAUDE_CODE_USE_MANTLE`) és Anthropic AWS/Google Cloud közvetlen (`USE_ANTHROPIC_AWS`, `USE_ANTHROPIC_GOOGLE_CLOUD`)"],
  [412, "Egyedi gateway/base URL (`ANTHROPIC_BASE_URL`, `ANTHROPIC_CUSTOM_HEAD…", "16. Modellek, providerök, gateway, auth", "mcp", "prepared-gated", "Egyedi gateway/base URL (`ANTHROPIC_BASE_URL`, `ANTHROPIC_CUSTOM_HEADERS`), modellfelfedezés gatewayről"],
  [413, "Claude apps gateway", "16. Modellek, providerök, gateway, auth", "mcp", "prepared-gated", "Claude apps gateway: OIDC (Okta) bejelentkezés, JWT kibocsátás, email domain allowlist, csoportok, rate limit, audit IP, trusted proxies"],
  [414, "Gateway telepítés AWS-re", "16. Modellek, providerök, gateway, auth", "mcp", "prepared-gated", "Gateway telepítés AWS-re: ECS Fargate + Terraform, Secrets Manager, ALB"],
  [415, "Gateway telepítés GCP-re", "16. Modellek, providerök, gateway, auth", "mcp", "prepared-gated", "Gateway telepítés GCP-re: Cloud Run + Terraform, Artifact Registry, secret store"],
  [416, "Gateway health endpointok", "16. Modellek, providerök, gateway, auth", "mcp", "prepared-gated", "Gateway health endpointok: `/healthz`, `/readyz`"],
  [417, "Auth módok", "16. Modellek, providerök, gateway, auth", "mcp", "prepared-gated", "Auth módok: claude.ai előfizetés, Console API kulcs, setup-token, federation rule (workload identity), service account"],
  [418, "Számlázás/használat", "16. Modellek, providerök, gateway, auth", "mcp", "needs-data", "Számlázás/használat: `/usage`, `/cost`, usage credits, rate limit opciók (`/rate-limit-options`)"],
  [419, "Managed settings MDM-mel", "17. Vállalati, MDM, HIPAA, telemetria", "skill", "prepared-gated", "Managed settings MDM-mel: Jamf/Iru (macOS plist/mobileconfig, `com.anthropic.claudecode` domain)"],
  [420, "Managed settings Windows", "17. Vállalati, MDM, HIPAA, telemetria", "skill", "prepared-gated", "Managed settings Windows: Intune platform script (`C:\\Program Files\\ClaudeCode\\`), Group Policy ADMX/ADML (`HKLM\\SOFTWARE\\Policies\\ClaudeCode\\Settings`)"],
  [421, "Managed settings forrás megjelenítése `/status`-ban (plist/HKLM)", "17. Vállalati, MDM, HIPAA, telemetria", "skill", "needs-data", "Managed settings forrás megjelenítése `/status`-ban (plist/HKLM)"],
  [422, "HIPAA konfigurációs csomag", "17. Vállalati, MDM, HIPAA, telemetria", "mcp", "prepared-gated", "HIPAA konfigurációs csomag: managed-settings + managed-mcp páros, sandbox, hálózati allowlist, credential védelem, 30 napos megőrzés"],
  [423, "HIPAA mod (hipaa-default) szervezeti szintű blokkolás", "17. Vállalati, MDM, HIPAA, telemetria", "skill", "prepared-gated", "HIPAA mod (hipaa-default) szervezeti szintű blokkolás"],
  [424, "Távoli managed settings (remote settings) frissítés kikényszerítése", "17. Vállalati, MDM, HIPAA, telemetria", "skill", "prepared-gated", "Távoli managed settings (remote settings) frissítés kikényszerítése"],
  [425, "Telemetria", "17. Vállalati, MDM, HIPAA, telemetria", "skill", "needs-data", "Telemetria: first-party analitika kötegelt küldéssel, kikapcsolható; plugin telemetria csak beépített/official pluginoknak"],
  [426, "OpenTelemetry export", "17. Vállalati, MDM, HIPAA, telemetria", "mcp", "prepared-gated", "OpenTelemetry export: metrikák és logok OTLP-n, tartalom-szűréssel (prompt/válasz/tool részlet külön kapcsolható)"],
  [427, "Visszajelzés és survey kikapcsolása managed környezetben (`DISABLE_FE…", "17. Vállalati, MDM, HIPAA, telemetria", "skill", "needs-data", "Visszajelzés és survey kikapcsolása managed környezetben (`DISABLE_FEEDBACK_COMMAND` stb.)"],
  [428, "Adatmegőrzés és privacy", "17. Vállalati, MDM, HIPAA, telemetria", "skill", "needs-data", "Adatmegőrzés és privacy: korlátozott retention, session adatokhoz korlátozott hozzáférés, modelltréningre nem használják a feedbacket"],
  [429, "GitHub workflow", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "GitHub workflow: @claude említésre válasz (`claude.yml`)"],
  [430, "GitHub workflow", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "GitHub workflow: issue triage címkézéssel (`claude-issue-triage.yml`, `.claude/commands/triage-issue.md`)"],
  [431, "GitHub workflow", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "GitHub workflow: duplikált issue felismerés és auto-close (`claude-dedupe-issues.yml`, `auto-close-duplicates.yml`, `scripts/auto-close-duplicates.ts`)"],
  [432, "GitHub workflow", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "GitHub workflow: stale issue zárás (`lock-closed-issues.yml`, `sweep.yml`, `scripts/sweep.ts`)"],
  [433, "GitHub workflow", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "GitHub workflow: malware kommentek elrejtése, nem-író felhasználók ellenőrzése, címke eltávolítás újranyitáskor"],
  [434, "GitHub workflow", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "GitHub workflow: mod tesztek CI-ben (`mod-tests.yml`)"],
  [435, "GitHub workflow", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "GitHub workflow: workflow-hardening biztonsági ellenőrzés"],
  [436, "Scriptek", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "Scriptek: `gh.sh` wrapper, issue életciklus komment, duplikátum kommentelés/backfill"],
  [437, "Devcontainer", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "Devcontainer: Claude Code sandbox konténer, VS Code kiterjesztésekkel, git-delta, zsh"],
  [438, "Windows devcontainer indító PowerShell script", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "Windows devcontainer indító PowerShell script"],
  [439, "Példa settings csomagok", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "Példa settings csomagok: lax / strict / bash-sandbox / hipaa"],
  [440, "Példa hook", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "Példa hook: Bash parancs validátor Pythonban"],
  [441, "Changelog feed", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "Changelog feed: `feed.xml` RSS a verziókról"],
  [442, "Demo GIF és README jelvények (Node 18+, npm verzió)", "18. A repó saját automatizálása és példái", "skill", "prepared-gated", "Demo GIF és README jelvények (Node 18+, npm verzió)"],
  [443, "Rejtett slash parancsok", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "implemented-core", "Rejtett slash parancsok: `isHidden` jelölés — nem jelenik meg typeaheadben és `/help`-ben, de begépelve fut"],
  [444, "Terminál-only parancsok", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "implemented-core", "Terminál-only parancsok: `isTerminalOnly` — `-p`/SDK/Desktop/VS Code/Remote Control alatt nem listázódik"],
  [445, "Workspace-mentes parancsok cloud session csatoláskor helyben futnak (…", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "implemented-core", "Workspace-mentes parancsok cloud session csatoláskor helyben futnak (`isWorkspaceFree`)"],
  [446, "`/heapdump`", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "prepared-gated", "`/heapdump` — heap dump diagnosztikához"],
  [447, "`/debug`", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "prepared-gated", "`/debug` — debug információ/napló"],
  [448, "`/metrics`", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "needs-data", "`/metrics` — belső metrikák megjelenítése"],
  [449, "`/passes`", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "prepared-gated", "`/passes` — vendégpass/ajánlói bérletek"],
  [450, "`/env`", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "prepared-gated", "`/env` — környezeti információk"],
  [451, "Feature flag rendszer", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "prepared-gated", "Feature flag rendszer: távoli flag-ek, `CLAUDE_CODE_DISABLE_FEATURE_FLAGS` kikapcsolás; a CHANGELOG 29× említi"],
  [452, "Béta/preview funkciók fokozatos kiadása (beta 47×, preview 75×, exper…", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "needs-data", "Béta/preview funkciók fokozatos kiadása (beta 47×, preview 75×, experiment 20× említés a CHANGELOG-ban)"],
  [453, "Belső (`ant`) build jelölések és csak belső használatra szánt utak em…", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "needs-data", "Belső (`ant`) build jelölések és csak belső használatra szánt utak említései"],
  [454, "`--bare`, `--restricted`, `--safe-mode`", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "needs-data", "`--bare`, `--restricted`, `--safe-mode` — csökkentett/kísérleti futási módok"],
  [455, "Belső flagek", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "needs-data", "Belső flagek: `--sdk-url`, `--session-args-file`, `--host-config-snapshot`, `--system-prompt-snapshot`, `--bg-pty-host`, `--proxy-authorization-file/command`, `--environment-secret-file`, `--hold-idle-file`, `--kill-session-after-min`, `--release-idle-session-min`, `--startup-timeout-min`, `--checkout-hook-timeout-min`, `--shutdown-drain-sec` — host/runner infrastruktúra"],
  [456, "Runner env", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "needs-data", "Runner env: `CLAUDE_RUNNER_API_BASE_URL`, `CLAUDE_RUNNER_SESSION_UUID`, `CLAUDE_RUNNER_CHECKOUT_PATH`, `CLAUDE_RUNNER_SPAWN_REASON`, `CLAUDE_CODE_BRIDGE_CHILD_HELD_TO_AUTO`"],
  [457, "Mock/staging kapcsolók", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "prepared-gated", "Mock/staging kapcsolók: `CLAUDE_CODE_MOCK_REMOTE_SETTINGS`, `USE_LOCAL_OAUTH`, `USE_STAGING_OAUTH`"],
  [458, "`CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "needs-data", "`CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS` — kísérleti API béták tiltása"],
  [459, "Plugin validate", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "implemented-core", "Plugin validate: statikus elemzés arról, mit hookol/hív egy plugin, mit utasítana el a motor — biztonsági határnak nem minősül"],
  [460, "Sec-default rejtett védelmei", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "prepared-gated", "Sec-default rejtett védelmei: pinned env változók, managed mods only (`allowManagedModsOnly`), hot-reload prompt, identitás megtagadás, skill sor védelem"],
  [461, "Telemetria noun megtagadása nem-official pluginoktól; privacy mod ide…", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "prepared-gated", "Telemetria noun megtagadása nem-official pluginoktól; privacy mod identitás-védelem"],
  [462, "Egress firewall allowlist a CI-ben, wildcard tiltással", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "prepared-gated", "Egress firewall allowlist a CI-ben, wildcard tiltással"],
  [463, "`CLAUDE_CODE_SCRIPT_CAPS`, `CLAUDE_CODE_HOOK_CONCURRENCY` jellegű bel…", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "needs-data", "`CLAUDE_CODE_SCRIPT_CAPS`, `CLAUDE_CODE_HOOK_CONCURRENCY` jellegű belső korlátok (`--hook-concurrency`, `--hook-label`)"],
  [464, "Shader/GPU költségbecslés plugin validáláskor (`PluginValidateShaderC…", "19. Rejtett, debug, admin és feature-flag funkciók", "skill", "needs-data", "Shader/GPU költségbecslés plugin validáláskor (`PluginValidateShaderCost`, `PluginValidatePerGpu`)"],
];

export const CLAUDECODE_FEATURES: ClaudeCodeFeature[] =
  FEATURE_TUPLES.map(([id, name, group, kind, status, description]) =>
    ({ id, name, group, kind, status, description }));

export const CLAUDECODE_GROUPS: string[] = [
  ...new Set(CLAUDECODE_FEATURES.map((f) => f.group)),
];

export function claudeCodeFeatureById(
  id: number,
): ClaudeCodeFeature | null {
  return CLAUDECODE_FEATURES.find((f) => f.id === id) ?? null;
}

export function searchClaudeCodeFeatures(
  query: string,
  opts: { status?: ClaudeCodeStatus; kind?: ClaudeCodeKind;
    group?: string; limit?: number } = {},
): ClaudeCodeFeature[] {
  const q = normalizeHu1693d(query);
  const terms = q.split(" ").filter(Boolean);
  return CLAUDECODE_FEATURES.filter((f) => {
    if (opts.status && f.status !== opts.status) return false;
    if (opts.kind && f.kind !== opts.kind) return false;
    if (opts.group && normalizeHu1693d(f.group) !==
      normalizeHu1693d(opts.group)) return false;
    if (!terms.length) return true;
    const hay = normalizeHu1693d(
      `${f.id} ${f.name} ${f.group} ${f.description}`);
    return terms.every((t) => hay.includes(t));
  }).slice(0, opts.limit ?? 464);
}

export interface ClaudeCodeSummary {
  total: number;
  groups: number;
  byStatus: Record<ClaudeCodeStatus, number>;
  byKind: Record<ClaudeCodeKind, number>;
  byGroup: Record<string, number>;
  slashCommands: number;
  hookEvents: number;
  permissionModes: string[];
}

export function claudeCodeSummary(): ClaudeCodeSummary {
  const byStatus: Record<ClaudeCodeStatus, number> = {
    implemented: 0, "implemented-core": 0,
    "prepared-gated": 0, "needs-data": 0,
  };
  const byKind: Record<ClaudeCodeKind, number> = { mcp: 0, skill: 0 };
  const byGroup: Record<string, number> = {};
  for (const f of CLAUDECODE_FEATURES) {
    byStatus[f.status]++;
    byKind[f.kind]++;
    byGroup[f.group] = (byGroup[f.group] ?? 0) + 1;
  }
  return {
    total: CLAUDECODE_FEATURES.length,
    groups: CLAUDECODE_GROUPS.length,
    byStatus, byKind, byGroup,
    slashCommands: SLASH_COMMANDS.length,
    hookEvents: HOOK_EVENTS.length,
    permissionModes: [...PERMISSION_MODES],
  };
}

/** Általános csomag-összefoglaló (a handleRound1693d is ezt használja). */
export function round1693dSummary(): ClaudeCodeSummary & {
  noteHu: string;
} {
  return {
    ...claudeCodeSummary(),
    noteHu: "Claude Code integráció (1693d): 464 tétel regiszterben; " +
      "valódi motor: slash-parser, hook-motor, engedélypolitika, " +
      "settings-egyesítés, subagent-terv, todo-állapotgép, " +
      "diff-összefoglaló, tömörítési döntés, checkpoint-terv, " +
      "MCP-validálás, memória-betöltési terv. Külső fiókot, telepítést " +
      "vagy jóváhagyást igénylő tételek kapu mögött (prepared-gated), " +
      "hitelesítő adatot igénylők needs-data státuszúak.",
  };
}

/* ------------------------------------------------------------ */
/* (2a) Slash-parancs regiszter + parser                         */
/* ------------------------------------------------------------ */

export interface SlashCommandSpec {
  name: string;
  category: string;
  argsHint: string;
  description: string;
  hidden: boolean;
  terminalOnly: boolean;
  workspaceFree: boolean;
  aliases: string[];
  source: "builtin" | "custom" | "plugin";
}

type SlashTuple = [string, string, string, string, boolean, boolean,
  boolean];

const SLASH_TUPLES: SlashTuple[] = [
  ["help", "session", "", "`/help` súgó", false, false, true],
  ["exit", "session", "", "`/exit` kilépés", false, false, true],
  ["clear", "session", "", "`/clear` beszélgetés törlése új sessionnel", false, false, true],
  ["new", "session", "", "`/new` új session", false, false, true],
  ["compact", "kontextus", "[utasítás]", "`/compact [utasítás]` kontextus tömörítése", false, false, false],
  ["autocompact", "kontextus", "", "`/autocompact` auto-tömörítés beállítás", false, false, false],
  ["context", "kontextus", "", "`/context` kontextusablak-felhasználás részletezése kategóriánként", false, false, false],
  ["model", "modell", "[modell]", "`/model [modell]` modellváltás", false, false, true],
  ["effort", "modell", "[szint]", "`/effort` erőfeszítés", false, false, true],
  ["fast", "modell", "", "`/fast` gyors mód (Opus fast)", false, false, true],
  ["config", "beállítás", "[kulcs=érték]", "`/config` beállítások menü (kulcs=érték is: `/config key=value`)", false, false, true],
  ["permissions", "beállítás", "", "`/permissions` engedélyszabályok kezelése", false, false, false],
  ["sandbox", "beállítás", "", "`/sandbox` Bash sandbox beállítás", false, false, false],
  ["status", "beállítás", "", "`claude auth login/logout/status` — bejelentkezés kezelése", false, false, true],
  ["doctor", "beállítás", "", "`/doctor` diagnosztika", false, false, false],
  ["checkup", "beállítás", "", "`/checkup`", false, false, false],
  ["usage", "használat", "", "`/usage` használati limitek", false, false, true],
  ["cost", "használat", "", "`/cost` session költsége", false, false, true],
  ["stats", "használat", "", "`/stats` statisztika", false, false, false],
  ["usage-credits", "használat", "", "`/usage-credits`, `/extra-usage` extra keret vásárlás/kezelés", false, false, false],
  ["extra-usage", "használat", "", "`/usage-credits`, `/extra-usage` extra keret vásárlás/kezelés", false, false, false],
  ["login", "használat", "", "`/login`, `/logout` fiókkezelés", false, false, false],
  ["logout", "használat", "", "`claude mcp login/logout` — MCP OAuth bejelentkezés", false, false, false],
  ["upgrade", "használat", "", "`/upgrade` előfizetés frissítés", false, false, false],
  ["privacy-settings", "beállítás", "", "`/privacy-settings` adatvédelmi beállítások", false, false, false],
  ["resume", "session", "[session]", "`/resume` session folytatás választó", false, false, false],
  ["rename", "session", "<név>", "`/rename` session átnevezés", false, false, false],
  ["branch", "session", "[név]", "`/branch` beszélgetés elágaztatás", false, false, false],
  ["fork", "session", "[név]", "`/fork` fork", false, false, false],
  ["rewind", "session", "[pont]", "`/rewind` visszaállítás korábbi pontra (kód és/vagy beszélgetés)", false, false, false],
  ["undo", "session", "", "`/undo` visszavonás", false, false, false],
  ["diff", "kód", "", "`/diff` nem commitolt változások pane-ben, fájlonként hunkokkal (diff mod)", false, false, false],
  ["review", "kód", "", "`/review` kódreview", false, false, false],
  ["code-review", "kód", "", "`/code-review` többagentos PR review", false, false, false],
  ["ultrareview", "kód", "", "`/ultrareview` mély review", false, false, false],
  ["security-review", "kód", "", "`/security-review` biztonsági review", false, false, false],
  ["simplify", "kód", "", "`/simplify` kód egyszerűsítés", false, false, false],
  ["verify", "kód", "", "`/verify` változtatás ellenőrzése futtatással", false, false, false],
  ["init", "kontextus", "", "`/init` CLAUDE.md generálás a projekthez", false, false, false],
  ["memory", "kontextus", "", "`/memory` memória fájlok kezelése", false, false, false],
  ["agents", "agent", "", "`/agents` agent-típusok kezelése", false, false, false],
  ["list-agents", "agent", "", "Több párhuzamos session listázása/kezelése (`claude agents`, `/list-agents`)", false, false, false],
  ["tasks", "agent", "", "`/tasks` háttérfeladatok listája", false, false, false],
  ["stop", "agent", "[feladat]", "`/stop` feladat/agent leállítás", false, false, false],
  ["background", "agent", "", "Háttér-sessionök/agentek (`--bg`, `/background`, `/bg`): leválasztott futás, később visszacsatolás", false, false, false],
  ["bg", "agent", "", "Háttér-sessionök/agentek (`--bg`, `/background`, `/bg`): leválasztott futás, később visszacsatolás", false, false, false],
  ["loop", "agent", "[intervallum] <prompt>", "`/loop [intervallum] <prompt>` ismétlődő futtatás", false, false, false],
  ["schedule", "agent", "", "`/schedule` ütemezett (cron/routine) feladatok", false, false, false],
  ["routines", "agent", "", "`/routines`", false, false, false],
  ["goal", "agent", "<cél>", "`/goal` cél kitűzése, amíg teljesül dolgozik", false, false, false],
  ["workflows", "agent", "", "`/workflows` workflow futások kezelése", false, false, false],
  ["plan", "agent", "", "`/plan` plan mód", false, false, false],
  ["ultraplan", "agent", "", "`/ultraplan` felhős mély tervezés", false, false, false],
  ["batch", "agent", "", "`/batch` kötegelt párhuzamos munka worktree-kben", false, false, false],
  ["deep-research", "agent", "", "`/deep-research` mély webes kutatás több agenttel", false, false, false],
  ["mcp", "bővítmény", "", "`/mcp` MCP szerverek állapota/kezelése", false, false, false],
  ["plugin", "bővítmény", "", "`/plugin` plugin kezelő UI", false, false, false],
  ["plugins", "bővítmény", "", "`/plugins`", false, false, false],
  ["reload-plugins", "bővítmény", "", "`/reload-plugins` pluginok újratöltése", false, false, false],
  ["reload-skills", "bővítmény", "", "`/reload-skills` skillek újratöltése", false, false, false],
  ["skills", "bővítmény", "", "`/skills` skillek listája", false, false, false],
  ["skill-doctor", "bővítmény", "", "`/skill-doctor` skill diagnosztika", false, false, false],
  ["hooks", "beállítás", "", "`/hooks` hookok kezelése", false, false, false],
  ["add-dir", "integráció", "<út>", "`/add-dir` könyvtár hozzáadása", false, false, false],
  ["cd", "integráció", "<út>", "`/cd` munkakönyvtár váltás", false, false, false],
  ["ide", "integráció", "", "`/ide` IDE csatlakozás", false, false, false],
  ["chrome", "integráció", "", "`/chrome` Chrome integráció", false, false, false],
  ["desktop", "integráció", "", "`/desktop` session átadása Desktop appnak", false, false, false],
  ["mobile", "integráció", "", "`/mobile` mobil párosítás", false, false, false],
  ["remote-control", "integráció", "", "`/remote-control` távoli vezérlés", false, false, false],
  ["remote-env", "integráció", "", "`/remote-env` távoli környezet", false, false, false],
  ["teleport", "integráció", "[session]", "Teleport: session áthelyezése helyi ↔ felhő között (`/teleport`, `--teleport`)", false, false, false],
  ["web-setup", "integráció", "", "`/web-setup` webes (claude.ai) környezet beállítása", false, false, false],
  ["install-github-app", "integráció", "", "`/install-github-app` GitHub app telepítés", false, false, false],
  ["terminal-setup", "beállítás", "", "`/terminal-setup` terminál billentyűzet (Shift+Enter stb.) beállítása", false, true, false],
  ["keybindings", "beállítás", "", "`/keybindings` billentyűparancsok", false, true, false],
  ["tui", "beállítás", "", "`/tui` TUI mód", false, true, false],
  ["focus", "beállítás", "", "`/focus` fókusz mód", false, true, false],
  ["scroll-speed", "beállítás", "", "`/scroll-speed` görgetési sebesség", false, true, false],
  ["theme", "beállítás", "[téma]", "`/theme` téma választás", false, false, true],
  ["color", "beállítás", "[szín]", "`/color` session szín", false, false, true],
  ["output-style", "beállítás", "[stílus]", "`/output-style` kimeneti stílus", false, false, false],
  ["statusline", "beállítás", "", "`/statusline` státuszsor beállítás", false, false, false],
  ["voice", "integráció", "", "`/voice` hangbevitel/diktálás kapcsolása", false, true, false],
  ["copy", "integráció", "", "`/copy` utolsó válasz vágólapra", false, false, false],
  ["export", "session", "[fájl]", "`/export` beszélgetés exportálása", false, false, false],
  ["recap", "session", "", "`/recap` session összefoglaló", false, false, false],
  ["insights", "használat", "", "`/insights` használati elemzés/riport", false, false, false],
  ["btw", "session", "<kérdés>", "`/btw <kérdés>` mellékkérdés a fő beszélgetés megszakítása nélkül", false, false, false],
  ["advisor", "modell", "", "`/advisor` tanácsadó modell", false, false, false],
  ["claude-api", "modell", "", "`/claude-api` Claude API skill/segédlet", false, false, false],
  ["design", "bővítmény", "", "`/design`, `/design-sync`, `/design-login` design eszköz integráció (Claude Design szinkron)", false, false, false],
  ["design-sync", "bővítmény", "", "`/design`, `/design-sync`, `/design-login` design eszköz integráció (Claude Design szinkron)", false, false, false],
  ["design-login", "bővítmény", "", "`/design`, `/design-sync`, `/design-login` design eszköz integráció (Claude Design szinkron)", false, false, false],
  ["artifacts", "bővítmény", "", "`/artifacts` artifactok listája/kezelése", false, false, false],
  ["setup-bedrock", "modell", "", "`/setup-bedrock`, `/setup-vertex` felhős provider varázsló", false, false, false],
  ["setup-vertex", "modell", "", "`/setup-bedrock`, `/setup-vertex` felhős provider varázsló", false, false, false],
  ["auto-mode-setup", "beállítás", "", "`/auto-mode-setup` auto mód szabályainak generálása", false, false, false],
  ["less-permission-prompts", "beállítás", "", "`/less-permission-prompts` engedélykérések csökkentése szabályjavaslatokkal", false, false, false],
  ["team-onboarding", "integráció", "", "`/team-onboarding` csapat onboarding anyag generálása", false, false, false],
  ["share", "session", "", "`/share` session megosztás", false, false, false],
  ["autofix-pr", "kód", "", "`/autofix-pr` PR CI hibák automatikus javítása", false, false, false],
  ["pr-comments", "kód", "", "`/pr-comments` PR kommentek beolvasása", false, false, false],
  ["commit", "kód", "", "`/commit`, `/commit-push-pr` git commit/push/PR workflow (a repó saját `.claude/commands/commit-push-pr.md`…", false, false, false],
  ["commit-push-pr", "kód", "", "`/commit`, `/commit-push-pr` git commit/push/PR workflow (a repó saját `.claude/commands/commit-push-pr.md`…", false, false, false],
  ["release-notes", "egyéb", "", "`/release-notes` / `/changelog` változásjegyzék", false, false, false],
  ["changelog", "egyéb", "", "`/release-notes` / `/changelog` változásjegyzék", false, false, false],
  ["update", "egyéb", "", "Automatikus frissítés + `/update`, `claude update`, `claude install` (verzió telepítés)", false, false, false],
  ["vim", "beállítás", "", "`/vim` vim mód a prompt szerkesztőben", false, true, false],
  ["tag", "session", "<címke>", "`/tag` session címkézés", false, false, false],
  ["name", "session", "<név>", "`/name` session név", false, false, false],
  ["radio", "egyéb", "", "`/radio`, `/stickers`, `/buddy`, `/powerup` — játékos/easter-egg jellegű parancsok", false, false, false],
  ["stickers", "egyéb", "", "`/radio`, `/stickers`, `/buddy`, `/powerup` — játékos/easter-egg jellegű parancsok", false, false, false],
  ["buddy", "egyéb", "", "`/radio`, `/stickers`, `/buddy`, `/powerup` — játékos/easter-egg jellegű parancsok", false, false, false],
  ["powerup", "egyéb", "", "`/radio`, `/stickers`, `/buddy`, `/powerup` — játékos/easter-egg jellegű parancsok", false, false, false],
  ["proactive", "session", "", "`/proactive` proaktív mód kapcsolása", false, false, false],
  ["heapdump", "egyéb", "", "`/heapdump` — heap dump diagnosztikához", true, false, false],
  ["debug", "egyéb", "", "`/debug` — debug információ/napló", true, false, false],
  ["metrics", "egyéb", "", "`/metrics` — belső metrikák megjelenítése", true, false, false],
  ["passes", "egyéb", "", "`/passes` — vendégpass/ajánlói bérletek", true, false, false],
  ["env", "egyéb", "", "`/env` — környezeti információk", true, false, false],
];

const SLASH_ALIASES: Record<string, string[]> = {
  background: ["bg"], bg: ["background"],
  plugins: ["plugin"], changelog: ["release-notes"],
  "release-notes": ["changelog"], new: ["clear"],
};

export const SLASH_COMMANDS: SlashCommandSpec[] = SLASH_TUPLES.map(
  ([name, category, argsHint, description, hidden, terminalOnly,
    workspaceFree]) => ({
    name, category, argsHint, description, hidden, terminalOnly,
    workspaceFree, aliases: SLASH_ALIASES[name] ?? [],
    source: "builtin" as const,
  }));

export function findSlashCommand(
  name: string,
  extra: SlashCommandSpec[] = [],
): SlashCommandSpec | null {
  const n = name.replace(/^\//, "").toLowerCase();
  const all = [...extra, ...SLASH_COMMANDS];
  return all.find((c) => c.name === n) ??
    all.find((c) => c.aliases.includes(n)) ?? null;
}

export function suggestSlashCommands(
  name: string, limit = 5,
): string[] {
  const n = name.replace(/^\//, "").toLowerCase();
  return SLASH_COMMANDS
    .map((c) => ({ name: c.name, d: levenshtein(n, c.name),
      prefix: c.name.startsWith(n) || n.startsWith(c.name) }))
    .filter((x) => x.prefix || x.d <= 3)
    .sort((a, b) => Number(b.prefix) - Number(a.prefix) || a.d - b.d)
    .slice(0, limit)
    .map((x) => `/${x.name}`);
}

/** Idézőjeles argumentumokat is kezelő tokenizálás. */
export function splitSlashArgs(args: string): string[] {
  const out: string[] = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(args)) !== null) out.push(m[1] ?? m[2] ?? m[3] ?? "");
  return out;
}

export interface ParsedSlashCommand {
  ok: boolean;
  raw: string;
  name: string;
  /** Plugin-minősítés, pl. "myplugin:deploy" esetén "myplugin". */
  namespace: string | null;
  args: string;
  argsList: string[];
  known: boolean;
  spec: SlashCommandSpec | null;
  suggestions: string[];
  errorHu: string | null;
}

export function parseSlashCommand(
  input: string,
  extra: SlashCommandSpec[] = [],
): ParsedSlashCommand {
  const raw = String(input ?? "").trim();
  const base: ParsedSlashCommand = {
    ok: false, raw, name: "", namespace: null, args: "", argsList: [],
    known: false, spec: null, suggestions: [], errorHu: null,
  };
  if (!raw.startsWith("/")) {
    return { ...base, errorHu: "Nem slash parancs: '/' jellel kell kezdődnie." };
  }
  const m = /^\/([A-Za-z0-9_.-]+(?::[A-Za-z0-9_.-]+)?)(?:\s+([\s\S]*))?$/
    .exec(raw);
  if (!m) return { ...base, errorHu: "Érvénytelen slash parancs formátum." };
  const full = (m[1] ?? "").toLowerCase();
  const args = (m[2] ?? "").trim();
  const [ns, bare] = full.includes(":")
    ? [full.split(":")[0] ?? null, full.split(":").slice(1).join(":")]
    : [null, full];
  const spec = findSlashCommand(full, extra) ??
    (ns ? findSlashCommand(bare, extra) : null);
  return {
    ok: true, raw, name: bare, namespace: ns, args,
    argsList: splitSlashArgs(args), known: spec !== null, spec,
    suggestions: spec ? [] : suggestSlashCommands(bare),
    errorHu: spec ? null
      : `Ismeretlen slash parancs: /${full}.` +
        (suggestSlashCommands(bare).length
          ? ` Hasonló: ${suggestSlashCommands(bare).join(", ")}.` : ""),
  };
}

export interface CustomSlashCommand extends SlashCommandSpec {
  allowedTools: string[];
  model: string | null;
  body: string;
  usesArguments: boolean;
  /** !`parancs` beágyazások — végrehajtásuk kapu mögött, itt csak lista. */
  shellEmbeds: string[];
}

/** Egyedi slash parancs markdown frontmatterrel (.claude/commands/*.md). */
export function parseCustomSlashCommand(
  name: string, markdown: string,
): CustomSlashCommand {
  const text = String(markdown ?? "");
  let fm: Record<string, string> = {};
  let body = text;
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (m) {
    body = m[2] ?? "";
    for (const line of (m[1] ?? "").split("\n")) {
      const kv = /^([A-Za-z-]+):\s*(.*)$/.exec(line.trim());
      if (kv) fm[kv[1] ?? ""] = (kv[2] ?? "").trim();
    }
  }
  const allowed = (fm["allowed-tools"] ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean);
  const embeds = [...body.matchAll(/!`([^`]+)`/g)].map((x) => x[1] ?? "");
  return {
    name: name.replace(/^\//, "").toLowerCase(),
    category: "egyedi",
    argsHint: fm["argument-hint"] ?? "",
    description: fm["description"] ?? "Egyedi slash parancs.",
    hidden: fm["hidden"] === "true",
    terminalOnly: false, workspaceFree: false, aliases: [],
    source: "custom", allowedTools: allowed,
    model: fm["model"] ?? null, body: body.trim(),
    usesArguments: /\$ARGUMENTS|\$\d/.test(body),
    shellEmbeds: embeds,
  };
}

/** $ARGUMENTS / $1..$n helyettesítés; shell-beágyazást nem futtat. */
export function expandCustomSlashCommand(
  spec: CustomSlashCommand, args: string,
): { prompt: string; gatedShellEmbeds: string[]; noteHu: string } {
  const list = splitSlashArgs(args);
  let prompt = spec.body.replace(/\$ARGUMENTS/g, args);
  prompt = prompt.replace(/\$(\d+)/g, (_, n: string) =>
    list[Number(n) - 1] ?? "");
  return {
    prompt, gatedShellEmbeds: spec.shellEmbeds,
    noteHu: spec.shellEmbeds.length
      ? "A !`parancs` beágyazások végrehajtása jóváhagyási kapu mögött " +
        "van; itt csak felsoroltuk őket, nem futtattuk."
      : "Nincs shell-beágyazás; a prompt közvetlenül használható.",
  };
}

/* ------------------------------------------------------------ */
/* (2b) Hook-esemény motor                                       */
/* ------------------------------------------------------------ */

export const HOOK_EVENTS = [
  "SessionStart", "SessionEnd", "Setup", "UserPromptSubmit",
  "UserPromptExpansion", "PreToolUse", "PostToolUse", "PostToolUseFailure",
  "PostToolBatch", "PermissionRequest", "PermissionDenied", "Notification",
  "Stop", "StopFailure", "SubagentStart", "SubagentStop", "TeammateIdle",
  "TaskCreated", "TaskCompleted", "PreCompact", "PostCompact",
  "ConfigChange", "CwdChanged", "DirectoryAdded", "FileChanged",
  "InstructionsLoaded", "WorktreeCreate", "WorktreeRemove", "Elicitation",
  "ElicitationResult", "MessageDisplay", "Interrupt", "PreModelSwitch",
  "PostModelSwitch", "PreSkillShellCommand",
] as const;
export type HookEvent = (typeof HOOK_EVENTS)[number];

export type HookActionType =
  | "block" | "allow" | "ask" | "context" | "stop" | "rewrite";

export interface HookRule {
  id: string;
  event: string;
  /** Toolnév / minta: "Bash", "Bash(git push:*)", "mcp__*", "/regex/". */
  matcher?: string;
  action: {
    type: HookActionType;
    reason?: string;
    additionalContext?: string;
    updatedInput?: Record<string, unknown>;
  };
  priority?: number;
}

export interface HookPayload {
  toolName?: string;
  command?: string;
  path?: string;
  prompt?: string;
  [key: string]: unknown;
}

export interface HookDecision {
  event: string;
  decision: "block" | "allow" | "ask" | "stop" | "none";
  matched: string[];
  blockingRule: string | null;
  reasonsHu: string[];
  additionalContext: string[];
  updatedInput: Record<string, unknown> | null;
  continueSession: boolean;
}

export function isKnownHookEvent(event: string): boolean {
  return (HOOK_EVENTS as readonly string[]).includes(event);
}

/** Function-hook eseménynév: pontozott noun.ige forma (pl. tool.run). */
export function isFunctionHookEvent(event: string): boolean {
  return /^[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*$/.test(event);
}

export function hookMatcherMatches(
  matcher: string | undefined, payload: HookPayload,
): boolean {
  if (!matcher || matcher === "*") return true;
  const tool = payload.toolName ?? "";
  if (matcher.startsWith("/") && matcher.endsWith("/") &&
      matcher.length > 2) {
    try { return new RegExp(matcher.slice(1, -1)).test(tool); }
    catch { return false; }
  }
  const m = /^([A-Za-z0-9_*.-]+)(?:\((.*)\))?$/.exec(matcher);
  if (!m) return false;
  if (!globMatch1693d(m[1] ?? "", tool)) return false;
  const inner = m[2];
  if (inner === undefined) return true;
  const subject = payload.command ?? payload.path ?? payload.prompt ?? "";
  if (inner.endsWith(":*")) {
    return subject.startsWith(inner.slice(0, -2));
  }
  return globMatch1693d(inner, subject) || subject.includes(inner);
}

/**
 * Hookok kiértékelése prioritás szerint. Blokkoló döntés mindent felülír;
 * utána stop, ask, allow. A context/rewrite akciók gyűlnek, nem döntenek.
 */
export function evaluateHooks(
  event: string, payload: HookPayload, rules: HookRule[],
): HookDecision {
  const matchedRules = rules
    .filter((r) => r.event === event &&
      hookMatcherMatches(r.matcher, payload))
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  const out: HookDecision = {
    event, decision: "none", matched: matchedRules.map((r) => r.id),
    blockingRule: null, reasonsHu: [], additionalContext: [],
    updatedInput: null, continueSession: true,
  };
  for (const r of matchedRules) {
    const a = r.action;
    if (a.reason) out.reasonsHu.push(`${r.id}: ${a.reason}`);
    if (a.additionalContext) out.additionalContext.push(a.additionalContext);
    if (a.type === "rewrite" && a.updatedInput) {
      out.updatedInput = { ...(out.updatedInput ?? {}), ...a.updatedInput };
    }
    if (a.type === "block" && out.decision !== "block") {
      out.decision = "block";
      out.blockingRule = r.id;
    } else if (a.type === "stop" && out.decision !== "block") {
      out.decision = "stop";
      out.continueSession = false;
    } else if (a.type === "ask" &&
        !["block", "stop"].includes(out.decision)) {
      out.decision = "ask";
    } else if (a.type === "allow" && out.decision === "none") {
      out.decision = "allow";
    }
  }
  if (out.decision === "block") out.continueSession = false;
  return out;
}

/* ------------------------------------------------------------ */
/* (2c) Engedélymód-politika                                     */
/* ------------------------------------------------------------ */

export const PERMISSION_MODES = [
  "default", "acceptEdits", "plan", "bypassPermissions", "dontAsk", "auto",
] as const;
export type PermissionMode = (typeof PERMISSION_MODES)[number];

export const READ_ONLY_TOOLS = new Set([
  "Read", "Glob", "Grep", "WebFetch", "WebSearch", "ListAgents",
  "TaskList", "TaskGet", "TaskOutput", "ToolSearch", "ListPlugins",
]);
export const EDIT_TOOLS = new Set(["Write", "Edit", "NotebookEdit"]);

export interface PermissionRule {
  tool: string;
  pattern: string | null;
  raw: string;
}

export function parsePermissionRule(raw: string): PermissionRule | null {
  const m = /^([A-Za-z0-9_.-]+(?:__[A-Za-z0-9_.-]+)*)(?:\((.*)\))?$/
    .exec(String(raw ?? "").trim());
  if (!m) return null;
  return { tool: m[1] ?? "", pattern: m[2] ?? null, raw };
}

export function permissionRuleMatches(
  rule: PermissionRule,
  call: { tool: string; command?: string; path?: string },
): boolean {
  if (!globMatch1693d(rule.tool, call.tool)) return false;
  if (rule.pattern === null) return true;
  const subject = call.command ?? call.path ?? "";
  if (rule.pattern.endsWith(":*")) {
    return subject.startsWith(rule.pattern.slice(0, -2));
  }
  return globMatch1693d(rule.pattern, subject);
}

export interface PermissionInput {
  mode: PermissionMode;
  tool: string;
  command?: string;
  path?: string;
  rules?: { allow?: string[]; ask?: string[]; deny?: string[] };
  /** bypass módhoz kötelező, kifejezett jóváhagyás. */
  bypassApproved?: boolean;
  /** auto mód osztályozójának ítélete, ha van. */
  classifierVerdict?: "allow" | "ask" | "deny";
  disableBypass?: boolean;
}

export interface PermissionDecision {
  decision: "allow" | "ask" | "deny";
  mode: PermissionMode;
  reasonHu: string;
  matchedRule: string | null;
  requiresApproval: boolean;
}

export function evaluatePermission(
  input: PermissionInput,
): PermissionDecision {
  const call = { tool: input.tool, command: input.command,
    path: input.path };
  const find = (list: string[] | undefined): string | null => {
    for (const raw of list ?? []) {
      const rule = parsePermissionRule(raw);
      if (rule && permissionRuleMatches(rule, call)) return raw;
    }
    return null;
  };
  const deny = find(input.rules?.deny);
  if (deny) return { decision: "deny", mode: input.mode,
    reasonHu: `Tiltó szabály illeszkedik: ${deny}.`,
    matchedRule: deny, requiresApproval: false };

  if (input.mode === "bypassPermissions") {
    if (input.disableBypass) return { decision: "ask", mode: input.mode,
      reasonHu: "A bypass mód managed settingsből le van tiltva; kérdezünk.",
      matchedRule: null, requiresApproval: true };
    if (!input.bypassApproved) return { decision: "ask", mode: input.mode,
      reasonHu: "Bypass mód csak kifejezett jóváhagyással enged át; " +
        "jóváhagyás nélkül kérdezünk.",
      matchedRule: null, requiresApproval: true };
    return { decision: "allow", mode: input.mode,
      reasonHu: "Bypass mód jóváhagyással: engedélyezve.",
      matchedRule: null, requiresApproval: false };
  }

  if (input.mode === "plan") {
    if (READ_ONLY_TOOLS.has(input.tool)) return {
      decision: "allow", mode: input.mode,
      reasonHu: "Plan módban az olvasó tool engedélyezett.",
      matchedRule: null, requiresApproval: false };
    return { decision: "deny", mode: input.mode,
      reasonHu: "Plan módban csak olvasás/tervezés mehet; a végrehajtáshoz " +
        "jóváhagyott terv és módváltás kell.",
      matchedRule: null, requiresApproval: true };
  }

  const askRule = find(input.rules?.ask);
  if (askRule) return { decision: "ask", mode: input.mode,
    reasonHu: `Kérdező szabály illeszkedik: ${askRule}.`,
    matchedRule: askRule, requiresApproval: true };

  const allowRule = find(input.rules?.allow);
  if (allowRule) return { decision: "allow", mode: input.mode,
    reasonHu: `Engedélyező szabály illeszkedik: ${allowRule}.`,
    matchedRule: allowRule, requiresApproval: false };

  if (READ_ONLY_TOOLS.has(input.tool)) return {
    decision: "allow", mode: input.mode,
    reasonHu: "Olvasó tool, alapból engedélyezett.",
    matchedRule: null, requiresApproval: false };

  if (input.mode === "acceptEdits" && EDIT_TOOLS.has(input.tool)) {
    return { decision: "allow", mode: input.mode,
      reasonHu: "acceptEdits módban a fájlszerkesztés automatikusan elfogadott.",
      matchedRule: null, requiresApproval: false };
  }
  if (input.mode === "dontAsk") return { decision: "deny",
    mode: input.mode,
    reasonHu: "dontAsk módban a nem engedélyezett hívást elutasítjuk, " +
      "nem kérdezünk.",
    matchedRule: null, requiresApproval: false };
  if (input.mode === "auto") {
    if (input.classifierVerdict) return {
      decision: input.classifierVerdict, mode: input.mode,
      reasonHu: `Auto mód: a biztonsági osztályozó döntése ` +
        `(${input.classifierVerdict}).`,
      matchedRule: null,
      requiresApproval: input.classifierVerdict === "ask" };
    return { decision: "ask", mode: input.mode,
      reasonHu: "Auto mód osztályozó-ítélet nélkül defaultként kérdez.",
      matchedRule: null, requiresApproval: true };
  }
  return { decision: "ask", mode: input.mode,
    reasonHu: "Default mód: nem engedélyezett hívásnál kérdezünk.",
    matchedRule: null, requiresApproval: true };
}

/* ------------------------------------------------------------ */
/* (2d) Settings rétegek egyesítése prioritással                 */
/* ------------------------------------------------------------ */

export type SettingsSource =
  | "managed" | "cli" | "local" | "project" | "user";

/** Prioritás: managed a legerősebb (zárolt), utána cli > local > project
 *  > user. A leltár hierarchiája (295. tétel) ugyanezeket a rétegeket
 *  sorolja; az egyesítésnél a managed kulcsokat alsóbb réteg nem írhatja
 *  felül, az ütközést jelentjük. */
export const SETTINGS_PRIORITY: Record<SettingsSource, number> = {
  managed: 50, cli: 40, local: 30, project: 20, user: 10,
};

export interface SettingsLayer {
  source: SettingsSource;
  values: Record<string, unknown>;
}

export interface MergedSettings {
  settings: Record<string, unknown>;
  /** Levél-útvonal -> melyik réteg adta a végső értéket. */
  provenance: Record<string, SettingsSource>;
  lockedKeys: string[];
  conflicts: { path: string; kept: SettingsSource;
    ignored: SettingsSource; reasonHu: string }[];
}

const UNION_ARRAY_PATHS = new Set([
  "permissions.allow", "permissions.ask", "permissions.deny",
  "permissions.additionalDirectories",
]);

function mergeInto(
  target: Record<string, unknown>,
  layer: SettingsLayer,
  prefix: string,
  out: MergedSettings,
): void {
  for (const [key, value] of Object.entries(layer.values)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const existing = target[key];
    if (isRecord(value) && isRecord(existing)) {
      mergeInto(existing, { source: layer.source, values: value },
        path, out);
      continue;
    }
    if (isRecord(value) && existing === undefined) {
      const copy: Record<string, unknown> = {};
      target[key] = copy;
      mergeInto(copy, { source: layer.source, values: value }, path, out);
      continue;
    }
    if (Array.isArray(value) && Array.isArray(existing) &&
        UNION_ARRAY_PATHS.has(path)) {
      target[key] = [...new Set([...existing, ...value])];
      out.provenance[path] = layer.source;
      continue;
    }
    if (existing !== undefined &&
        out.provenance[path] === "managed" &&
        layer.source !== "managed") {
      out.conflicts.push({ path, kept: "managed",
        ignored: layer.source,
        reasonHu: "Managed (szervezeti) kulcsot alsóbb réteg nem írhat felül." });
      continue;
    }
    target[key] = Array.isArray(value) ? [...value] : value;
    out.provenance[path] = layer.source;
    if (layer.source === "managed" && !out.lockedKeys.includes(path)) {
      out.lockedKeys.push(path);
    }
  }
}

export function mergeSettings(layers: SettingsLayer[]): MergedSettings {
  const out: MergedSettings = { settings: {}, provenance: {},
    lockedKeys: [], conflicts: [] };
  const ordered = [...layers].sort((a, b) =>
    SETTINGS_PRIORITY[a.source] - SETTINGS_PRIORITY[b.source]);
  // Gyengétől erős felé haladunk, így az erősebb felülír; a managed
  // zárolást a mergeInto külön védi fordított sorrend esetére is.
  for (const layer of ordered) mergeInto(out.settings, layer, "", out);
  // Managed újrajátszása a zárolt kulcsok biztosítására + ütközésjelentés:
  const managed = layers.filter((l) => l.source === "managed");
  for (const layer of managed) {
    const check: MergedSettings = { settings: out.settings,
      provenance: out.provenance, lockedKeys: out.lockedKeys,
      conflicts: out.conflicts };
    mergeInto(check.settings, layer, "", check);
  }
  for (const layer of layers) {
    if (layer.source === "managed") continue;
    const walk = (vals: Record<string, unknown>, prefix: string) => {
      for (const [k, v] of Object.entries(vals)) {
        const path = prefix ? `${prefix}.${k}` : k;
        if (isRecord(v)) { walk(v, path); continue; }
        if (out.lockedKeys.includes(path) &&
            JSON.stringify(v) !==
              JSON.stringify(getPath(out.settings, path)) &&
            !out.conflicts.some((c) => c.path === path &&
              c.ignored === layer.source)) {
          out.conflicts.push({ path, kept: "managed",
            ignored: layer.source,
            reasonHu: "Managed (szervezeti) kulcsot alsóbb réteg " +
              "nem írhat felül." });
        }
      }
    };
    walk(layer.values, "");
  }
  return out;
}

function getPath(obj: Record<string, unknown>, path: string): unknown {
  let cur: unknown = obj;
  for (const part of path.split(".")) {
    if (!isRecord(cur)) return undefined;
    cur = cur[part];
  }
  return cur;
}

/* ------------------------------------------------------------ */
/* (2e) Subagent delegálási terv                                 */
/* ------------------------------------------------------------ */

export const BUILTIN_AGENT_TYPES = [
  "general-purpose", "Explore", "Plan", "fork",
] as const;
export type BuiltinAgentType = (typeof BUILTIN_AGENT_TYPES)[number];

export interface SubagentPlanInput {
  task: string;
  type?: string;
  model?: string;
  tools?: string[];
  disallowedTools?: string[];
  background?: boolean;
  isolation?: "none" | "worktree";
  depth?: number;
  maxDepth?: number;
  running?: number;
  maxConcurrent?: number;
}

export interface SubagentPlan {
  ok: boolean;
  type: string;
  task: string;
  model: string | null;
  allowedTools: string[];
  removedTools: string[];
  background: boolean;
  isolation: "none" | "worktree";
  gated: boolean;
  gateReasonHu: string | null;
  errorsHu: string[];
  stepsHu: string[];
  reportFormatHu: string;
}

const EXPLORE_TOOLS = ["Read", "Glob", "Grep", "WebFetch", "WebSearch"];
const PLAN_TOOLS = [...EXPLORE_TOOLS, "AskUserQuestion"];
const GENERAL_TOOLS = [
  "Read", "Write", "Edit", "Glob", "Grep", "Bash", "WebFetch",
  "WebSearch", "Agent", "Skill", "AskUserQuestion",
];

export function planSubagentDelegation(
  input: SubagentPlanInput,
): SubagentPlan {
  const type = input.type ?? "general-purpose";
  const errorsHu: string[] = [];
  if (!input.task?.trim()) errorsHu.push("Üres delegálási feladat.");
  const depth = input.depth ?? 0;
  const maxDepth = input.maxDepth ?? 3;
  if (depth >= maxDepth) {
    errorsHu.push(`Spawn-mélység korlát elérve (${depth}/${maxDepth}).`);
  }
  const running = input.running ?? 0;
  const maxConcurrent = input.maxConcurrent ?? 8;
  if (running >= maxConcurrent) {
    errorsHu.push(
      `Párhuzamos subagent korlát elérve (${running}/${maxConcurrent}).`);
  }
  const base = type === "Explore" ? EXPLORE_TOOLS
    : type === "Plan" ? PLAN_TOOLS : GENERAL_TOOLS;
  const requested = input.tools ?? base;
  const disallowed = new Set(input.disallowedTools ?? []);
  const allowedTools = requested.filter((t) =>
    base.includes(t) && !disallowed.has(t));
  const removedTools = requested.filter((t) => !allowedTools.includes(t));
  const writeTools = allowedTools.filter((t) =>
    EDIT_TOOLS.has(t) || t === "Bash");
  const isolation = input.isolation ?? "none";
  const gated = writeTools.length > 0 || isolation === "worktree";
  return {
    ok: errorsHu.length === 0, type, task: input.task ?? "",
    model: input.model ?? null, allowedTools, removedTools,
    background: input.background ?? false, isolation, gated,
    gateReasonHu: gated
      ? "Író tool (" + (writeTools.join(", ") || "nincs") + ")" +
        (isolation === "worktree" ? " és worktree izoláció" : "") +
        " miatt a delegálás jóváhagyási kapu mögött indul."
      : null,
    errorsHu,
    stepsHu: [
      `1. Subagent típus: ${type}` +
        (type === "fork" ? " (szülő beszélgetés másolatával)" : "") + ".",
      `2. Engedélyezett toolok: ${allowedTools.join(", ") || "nincs"}.`,
      input.background
        ? "3. Háttérben fut; eredmény jelentésként (report) érkezik vissza."
        : "3. Előtérben fut; a szülő megvárja az eredményt.",
      isolation === "worktree"
        ? "4. Git worktree izolációban dolgozik, a fő munkakönyvtár érintetlen."
        : "4. Közös munkakönyvtárban dolgozik.",
      "5. A szülő ellenőrzi a jelentést, mielőtt késznek mondja.",
    ],
    reportFormatHu: "Jelentés: elvégzett lépések, módosított fájlok, " +
      "teszteredmények, nyitott pontok — magyarul, konkrét számokkal.",
  };
}

/* ------------------------------------------------------------ */
/* (2f) Todo / terv állapotgép                                   */
/* ------------------------------------------------------------ */

export type TodoStatus =
  | "pending" | "in_progress" | "completed" | "cancelled";

export interface TodoItem {
  id: string;
  content: string;
  status: TodoStatus;
  activeForm?: string;
}

export function createTodoList(contents: string[]): TodoItem[] {
  return contents.map((content, i) => ({
    id: `todo-${i + 1}`, content, status: "pending" as TodoStatus,
  }));
}

const TODO_TRANSITIONS: Record<TodoStatus, TodoStatus[]> = {
  pending: ["in_progress", "cancelled"],
  in_progress: ["completed", "pending", "cancelled"],
  completed: [],
  cancelled: ["pending"],
};

export function transitionTodo(
  list: TodoItem[], id: string, to: TodoStatus,
): { ok: boolean; list: TodoItem[]; errorHu: string | null } {
  const item = list.find((t) => t.id === id);
  if (!item) return { ok: false, list,
    errorHu: `Nincs ilyen todo: ${id}.` };
  if (!TODO_TRANSITIONS[item.status].includes(to)) {
    return { ok: false, list,
      errorHu: `Érvénytelen átmenet: ${item.status} -> ${to} (${id}).` };
  }
  if (to === "in_progress" &&
      list.some((t) => t.status === "in_progress" && t.id !== id)) {
    return { ok: false, list,
      errorHu: "Egyszerre csak egy todo lehet folyamatban (in_progress)." };
  }
  return {
    ok: true, errorHu: null,
    list: list.map((t) => t.id === id ? { ...t, status: to } : t),
  };
}

export function todoProgress(list: TodoItem[]): {
  total: number; completed: number; inProgress: number;
  pending: number; cancelled: number; percent: number;
} {
  const count = (s: TodoStatus) => list.filter((t) => t.status === s).length;
  const completed = count("completed");
  const active = list.length - count("cancelled");
  return {
    total: list.length, completed, inProgress: count("in_progress"),
    pending: count("pending"), cancelled: count("cancelled"),
    percent: active === 0 ? 100 : Math.round((completed / active) * 100),
  };
}

export type PlanPhase = "idle" | "planning" | "awaiting-approval" |
  "executing" | "done";

export function planPhaseTransition(
  phase: PlanPhase,
  event: "enter" | "submit" | "approve" | "reject" | "finish" | "exit",
): { ok: boolean; phase: PlanPhase; gated: boolean; noteHu: string } {
  const table: Record<string, [PlanPhase, boolean, string]> = {
    "idle:enter": ["planning", false, "Plan módba léptünk: csak olvasás."],
    "planning:submit": ["awaiting-approval", true,
      "Terv kész, jóváhagyásra vár; végrehajtás még nem indul."],
    "awaiting-approval:approve": ["executing", false,
      "Terv jóváhagyva, végrehajtás indulhat."],
    "awaiting-approval:reject": ["planning", false,
      "Terv elutasítva, vissza tervezésbe."],
    "executing:finish": ["done", false, "Végrehajtás kész."],
    "planning:exit": ["idle", false, "Kilépés plan módból terv nélkül."],
    "done:exit": ["idle", false, "Lezárva."],
  };
  const hit = table[`${phase}:${event}`];
  if (!hit) return { ok: false, phase, gated: false,
    noteHu: `Érvénytelen terv-átmenet: ${phase} + ${event}.` };
  return { ok: true, phase: hit[0], gated: hit[1], noteHu: hit[2] };
}

/* ------------------------------------------------------------ */
/* (2g) Diff-összefoglaló                                        */
/* ------------------------------------------------------------ */

export interface DiffFileSummary {
  path: string;
  oldPath: string | null;
  status: "added" | "deleted" | "modified" | "renamed" | "binary";
  additions: number;
  deletions: number;
  hunks: number;
}

export interface DiffSummary {
  files: DiffFileSummary[];
  totalFiles: number;
  additions: number;
  deletions: number;
  hunks: number;
  risksHu: string[];
  summaryHu: string;
}

export function summarizeDiff(diff: string): DiffSummary {
  const files: DiffFileSummary[] = [];
  let cur: DiffFileSummary | null = null;
  for (const line of String(diff ?? "").split("\n")) {
    const git = /^diff --git a\/(.+?) b\/(.+)$/.exec(line);
    if (git) {
      cur = { path: git[2] ?? "", oldPath: git[1] ?? null,
        status: git[1] === git[2] ? "modified" : "renamed",
        additions: 0, deletions: 0, hunks: 0 };
      files.push(cur);
      continue;
    }
    if (!cur) continue;
    if (line.startsWith("new file")) cur.status = "added";
    else if (line.startsWith("deleted file")) cur.status = "deleted";
    else if (line.startsWith("rename from ")) {
      cur.status = "renamed";
      cur.oldPath = line.slice("rename from ".length).trim();
    } else if (line.startsWith("rename to ")) {
      cur.path = line.slice("rename to ".length).trim();
    } else if (line.startsWith("Binary files")) cur.status = "binary";
    else if (line.startsWith("@@")) cur.hunks++;
    else if (line.startsWith("+") && !line.startsWith("+++")) {
      cur.additions++;
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      cur.deletions++;
    }
  }
  const additions = files.reduce((s, f) => s + f.additions, 0);
  const deletions = files.reduce((s, f) => s + f.deletions, 0);
  const hunks = files.reduce((s, f) => s + f.hunks, 0);
  const risksHu: string[] = [];
  if (files.length > 20) risksHu.push(
    `Nagy diff: ${files.length} fájl — érdemes részekre bontva átnézni.`);
  if (additions + deletions > 1000) risksHu.push(
    `Nagy változás: ${additions + deletions} sor — külön review javasolt.`);
  const codeChanged = files.some((f) =>
    /\.(ts|tsx|js|jsx|py|go|rs|java)$/.test(f.path) &&
    !/test|spec/.test(f.path));
  const testsChanged = files.some((f) => /test|spec/.test(f.path));
  if (codeChanged && !testsChanged) risksHu.push(
    "Kód változott, de tesztfájl nem — ellenőrizd a tesztlefedettséget.");
  if (files.some((f) => /(^|\/)(\.env|.*secret.*|.*credential.*)/i
      .test(f.path))) {
    risksHu.push("Érzékenynek tűnő fájl a diffben — titok nem kerülhet bele.");
  }
  if (files.some((f) => f.status === "binary")) risksHu.push(
    "Bináris fájl változott — tartalma diffből nem ellenőrizhető.");
  return {
    files, totalFiles: files.length, additions, deletions, hunks,
    risksHu,
    summaryHu: files.length === 0
      ? "Nincs változás a diffben."
      : `${files.length} fájl, +${additions}/-${deletions} sor, ` +
        `${hunks} hunk.` +
        (risksHu.length ? ` Kockázatok: ${risksHu.join(" ")}` : ""),
  };
}

/* ------------------------------------------------------------ */
/* (2h) Kontextus-tömörítési döntés tokenbecsléssel              */
/* ------------------------------------------------------------ */

/** Durva tokenbecslés: ~4 karakter/token, magyar ékezetekkel korrigálva. */
export function estimateTokens(text: string): number {
  const s = String(text ?? "");
  if (!s) return 0;
  const words = s.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(Math.max(s.length / 4, words * 1.3)));
}

export interface ContextBreakdown {
  system: number; tools: number; mcp: number; skills: number;
  memory: number; messages: number; total: number;
}

export function contextBreakdown(
  parts: Partial<Omit<ContextBreakdown, "total">>,
): ContextBreakdown {
  const b = {
    system: parts.system ?? 0, tools: parts.tools ?? 0,
    mcp: parts.mcp ?? 0, skills: parts.skills ?? 0,
    memory: parts.memory ?? 0, messages: parts.messages ?? 0,
  };
  return { ...b, total: Object.values(b).reduce((s, n) => s + n, 0) };
}

export interface CompactionDecision {
  shouldCompact: boolean;
  usedTokens: number;
  limitTokens: number;
  usedPercent: number;
  thresholdPercent: number;
  estimatedFreedTokens: number;
  keepRecentMessages: number;
  reasonHu: string;
  stepsHu: string[];
}

export function compactionDecision(input: {
  usedTokens?: number;
  messages?: { role: string; text: string }[];
  breakdown?: Partial<Omit<ContextBreakdown, "total">>;
  limitTokens?: number;
  thresholdPercent?: number;
  instruction?: string;
  force?: boolean;
}): CompactionDecision {
  const limit = input.limitTokens ?? 200_000;
  const threshold = input.thresholdPercent ?? 85;
  const fromMessages = (input.messages ?? [])
    .reduce((s, m) => s + estimateTokens(m.text), 0);
  const used = input.usedTokens ??
    (input.breakdown ? contextBreakdown(input.breakdown).total
      : fromMessages);
  const pct = limit > 0 ? Math.round((used / limit) * 1000) / 10 : 100;
  const should = Boolean(input.force) || pct >= threshold;
  const msgCount = input.messages?.length ?? 0;
  const keepRecent = msgCount ? Math.max(2, Math.ceil(msgCount * 0.2)) : 0;
  const freed = should ? Math.round(used * 0.6) : 0;
  return {
    shouldCompact: should, usedTokens: used, limitTokens: limit,
    usedPercent: pct, thresholdPercent: threshold,
    estimatedFreedTokens: freed, keepRecentMessages: keepRecent,
    reasonHu: input.force
      ? "Kézi /compact kérés: tömörítünk."
      : should
        ? `Kontextus ${pct}% (${used}/${limit} token) elérte a ` +
          `${threshold}%-os küszöböt: auto-tömörítés javasolt.`
        : `Kontextus ${pct}% (${used}/${limit} token), küszöb ` +
          `${threshold}%: nincs szükség tömörítésre.`,
    stepsHu: should ? [
      "1. PreCompact hook futtatása (blokkolhat).",
      input.instruction
        ? `2. Összefoglaló készítése az utasítás szerint: ${input.instruction}`
        : "2. Összefoglaló készítése a régebbi üzenetekből " +
          "(döntések, fájlok, nyitott pontok megőrzésével).",
      `3. Legutóbbi ${keepRecent} üzenet változatlanul marad.`,
      `4. Becsült felszabadulás: ~${freed} token.`,
      "5. PostCompact hook futtatása.",
    ] : ["Nincs teendő; a kontextus a küszöb alatt van."],
  };
}

/* ------------------------------------------------------------ */
/* (2i) Checkpoint / visszaállítási terv                         */
/* ------------------------------------------------------------ */

export interface CheckpointFile { path: string; hash: string; size: number }

export interface Checkpoint {
  id: string;
  label: string;
  createdAt: number;
  turn: number;
  files: CheckpointFile[];
}

export function createCheckpoint(input: {
  label: string; turn: number; files: CheckpointFile[]; now?: number;
}): Checkpoint {
  const createdAt = input.now ?? Date.now();
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ label: input.label, turn: input.turn,
      files: input.files, createdAt }))
    .digest("hex").slice(0, 12);
  return {
    id: `ckpt-${fingerprint}`, label: input.label, createdAt,
    turn: input.turn,
    files: [...input.files].sort((a, b) => a.path.localeCompare(b.path)),
  };
}

export function restorePlan(input: {
  checkpoint: Checkpoint;
  currentFiles: CheckpointFile[];
  scope?: "code" | "conversation" | "both";
  approved?: boolean;
}): {
  ok: boolean; gated: boolean; scope: string;
  changed: string[]; addedSince: string[]; missingNow: string[];
  stepsHu: string[]; warningsHu: string[];
} {
  const scope = input.scope ?? "both";
  const cur = new Map(input.currentFiles.map((f) => [f.path, f]));
  const snap = new Map(input.checkpoint.files.map((f) => [f.path, f]));
  const changed = input.checkpoint.files
    .filter((f) => cur.has(f.path) && cur.get(f.path)?.hash !== f.hash)
    .map((f) => f.path);
  const missingNow = input.checkpoint.files
    .filter((f) => !cur.has(f.path)).map((f) => f.path);
  const addedSince = input.currentFiles
    .filter((f) => !snap.has(f.path)).map((f) => f.path);
  const warningsHu: string[] = [];
  if (addedSince.length) warningsHu.push(
    `A checkpoint óta létrehozott fájlok (${addedSince.join(", ")}) ` +
    "visszaállításkor külön döntést igényelnek, nem töröljük csendben.");
  if (!input.approved) warningsHu.push(
    "Visszaállítás csak jóváhagyással futhat; ez terv, nem végrehajtás.");
  const stepsHu: string[] = [
    `1. Checkpoint: ${input.checkpoint.id} (${input.checkpoint.label}), ` +
      `${input.checkpoint.turn}. kör.`,
  ];
  if (scope !== "conversation") stepsHu.push(
    `2. Kód visszaállítása: ${changed.length} módosult, ` +
    `${missingNow.length} hiányzó fájl.`);
  if (scope !== "code") stepsHu.push(
    `3. Beszélgetés visszaállítása a(z) ${input.checkpoint.turn}. körig.`);
  stepsHu.push("4. Visszaállítás után hash-ellenőrzés minden fájlra.");
  return {
    ok: true, gated: !input.approved, scope, changed, addedSince,
    missingNow, stepsHu, warningsHu,
  };
}

/* ------------------------------------------------------------ */
/* (2j) MCP szerver konfiguráció validálás                       */
/* ------------------------------------------------------------ */

export interface McpServerConfig {
  type?: "stdio" | "http" | "sse";
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  alwaysLoad?: boolean;
  disabled?: boolean;
}

export interface McpValidation {
  ok: boolean;
  servers: { name: string; type: string; provenance: string;
    alwaysLoad: boolean; disabled: boolean }[];
  errorsHu: string[];
  warningsHu: string[];
}

export function validateMcpConfig(
  config: unknown,
  opts: { provenance?: string; allowedServers?: string[];
    deniedServers?: string[]; strict?: boolean } = {},
): McpValidation {
  const errorsHu: string[] = [];
  const warningsHu: string[] = [];
  const servers: McpValidation["servers"] = [];
  if (!isRecord(config)) {
    return { ok: false, servers,
      errorsHu: ["Az MCP konfiguráció nem objektum."], warningsHu };
  }
  const rawServers = isRecord(config["mcpServers"])
    ? config["mcpServers"] : config;
  for (const [name, raw] of Object.entries(rawServers)) {
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name)) {
      errorsHu.push(`Érvénytelen MCP szerver név: ${name}.`);
      continue;
    }
    if (opts.deniedServers?.includes(name)) {
      errorsHu.push(`Tiltott MCP szerver (managed deny): ${name}.`);
      continue;
    }
    if (opts.strict && opts.allowedServers &&
        !opts.allowedServers.includes(name)) {
      errorsHu.push(
        `Strict módban nem engedélyezett MCP szerver: ${name}.`);
      continue;
    }
    if (!isRecord(raw)) {
      errorsHu.push(`MCP szerver (${name}) konfigurációja nem objektum.`);
      continue;
    }
    const cfg = raw as McpServerConfig;
    const type = cfg.type ?? (cfg.url ? "http" : "stdio");
    if (!["stdio", "http", "sse"].includes(type)) {
      errorsHu.push(`MCP szerver (${name}): ismeretlen típus: ${type}.`);
      continue;
    }
    if (type === "stdio") {
      if (!cfg.command?.trim()) {
        errorsHu.push(`MCP szerver (${name}): stdio típushoz command kell.`);
      }
      if (cfg.args !== undefined &&
          (!Array.isArray(cfg.args) ||
            cfg.args.some((a) => typeof a !== "string"))) {
        errorsHu.push(`MCP szerver (${name}): args csak string lista lehet.`);
      }
    } else {
      if (!cfg.url) {
        errorsHu.push(`MCP szerver (${name}): ${type} típushoz url kell.`);
      } else {
        try {
          const u = new URL(cfg.url);
          const local = ["localhost", "127.0.0.1", "::1"]
            .includes(u.hostname);
          if (u.protocol !== "https:" && !local) {
            errorsHu.push(
              `MCP szerver (${name}): távoli URL csak HTTPS lehet.`);
          }
        } catch {
          errorsHu.push(`MCP szerver (${name}): érvénytelen URL.`);
        }
      }
    }
    if (cfg.env !== undefined &&
        (!isRecord(cfg.env) ||
          Object.values(cfg.env).some((v) => typeof v !== "string"))) {
      errorsHu.push(`MCP szerver (${name}): env értékei stringek legyenek.`);
    }
    if (cfg.env && Object.keys(cfg.env).some((k) =>
        /KEY|TOKEN|SECRET|PASSWORD/i.test(k))) {
      warningsHu.push(
        `MCP szerver (${name}): titok jellegű env kulcs — értéke ` +
        "vaultból jöjjön, ne kerüljön naplóba.");
    }
    if (cfg.timeoutMs !== undefined &&
        (typeof cfg.timeoutMs !== "number" || cfg.timeoutMs <= 0)) {
      errorsHu.push(`MCP szerver (${name}): timeoutMs pozitív szám legyen.`);
    }
    servers.push({ name, type,
      provenance: opts.provenance ?? "project",
      alwaysLoad: cfg.alwaysLoad === true,
      disabled: cfg.disabled === true });
  }
  return { ok: errorsHu.length === 0, servers, errorsHu, warningsHu };
}

export function parseMcpToolName(
  tool: string,
): { server: string; tool: string } | null {
  const m = /^mcp__([A-Za-z0-9_-]+)__(.+)$/.exec(String(tool ?? ""));
  return m ? { server: m[1] ?? "", tool: m[2] ?? "" } : null;
}

/* ------------------------------------------------------------ */
/* (2k) Memória-fájl (CLAUDE.md jellegű) betöltési terv          */
/* ------------------------------------------------------------ */

export type AgentsMdMode =
  | "claude-md" | "claude-md-or-agents-md"
  | "claude-md-and-agents-md" | "managed-only";

export interface MemoryLoadStep {
  path: string;
  kind: "managed" | "user" | "project" | "nested" | "agents-md" | "import";
  loadWhen: "startup" | "on-read";
  reasonHu: string;
}

export function parseMemoryImports(content: string): string[] {
  return [...String(content ?? "").matchAll(/(?:^|\s)@([^\s]+)/g)]
    .map((m) => m[1] ?? "")
    .filter((p) => p.includes("/") || p.endsWith(".md"));
}

function ancestorsOf(cwd: string): string[] {
  const parts = cwd.split("/").filter(Boolean);
  const out: string[] = [];
  for (let i = 1; i <= parts.length; i++) {
    out.push("/" + parts.slice(0, i).join("/"));
  }
  return out;
}

export function planMemoryLoad(input: {
  cwd: string;
  home: string;
  managedPath?: string;
  existingFiles: string[];
  excludes?: string[];
  mode?: AgentsMdMode;
  nestedDirs?: string[];
}): { steps: MemoryLoadStep[]; skipped: { path: string;
  reasonHu: string }[]; noteHu: string } {
  const mode = input.mode ?? "claude-md-or-agents-md";
  const existing = new Set(input.existingFiles);
  const excludes = input.excludes ?? [];
  const steps: MemoryLoadStep[] = [];
  const skipped: { path: string; reasonHu: string }[] = [];
  const seen = new Set<string>();
  const add = (path: string, kind: MemoryLoadStep["kind"],
    loadWhen: MemoryLoadStep["loadWhen"], reasonHu: string) => {
    if (!existing.has(path)) return;
    if (seen.has(path)) {
      skipped.push({ path, reasonHu: "Duplikátum, egyszer töltjük be." });
      return;
    }
    if (excludes.some((ex) => globMatch1693d(ex, path))) {
      skipped.push({ path, reasonHu: "claudeMdExcludes kizárja." });
      return;
    }
    seen.add(path);
    steps.push({ path, kind, loadWhen, reasonHu });
  };

  if (input.managedPath) {
    add(input.managedPath, "managed", "startup",
      "Szervezeti (managed) utasítás, legmagasabb prioritás.");
  }
  if (mode !== "managed-only") {
    add(`${input.home}/.claude/CLAUDE.md`, "user", "startup",
      "Felhasználói memória (~/.claude/CLAUDE.md).");
    for (const dir of ancestorsOf(input.cwd)) {
      const claudeMd = `${dir}/CLAUDE.md`;
      const claudeDirMd = `${dir}/.claude/CLAUDE.md`;
      const agentsMd = `${dir}/AGENTS.md`;
      const hasClaude = existing.has(claudeMd) || existing.has(claudeDirMd);
      if (mode !== "claude-md" || hasClaude) {
        add(claudeMd, "project", "startup",
          "Projekt CLAUDE.md a könyvtárfán felfelé gyűjtve.");
        add(claudeDirMd, "project", "startup",
          "Projekt .claude/CLAUDE.md változat.");
      }
      if (mode === "claude-md-and-agents-md" ||
          (mode === "claude-md-or-agents-md" && !hasClaude)) {
        add(agentsMd, "agents-md", "startup",
          mode === "claude-md-and-agents-md"
            ? "AGENTS.md a CLAUDE.md mellett (and mód)."
            : "AGENTS.md, mert nincs CLAUDE.md ezen a szinten (or mód).");
      } else if (existing.has(agentsMd) && mode !== "claude-md") {
        skipped.push({ path: agentsMd,
          reasonHu: "AGENTS.md kihagyva: van CLAUDE.md (or mód)." });
      }
    }
    for (const dir of input.nestedDirs ?? []) {
      add(`${dir}/CLAUDE.md`, "nested", "on-read",
        "Beágyazott CLAUDE.md, az adott könyvtár olvasásakor csatolódik.");
    }
  }
  return {
    steps, skipped,
    noteHu: "Betöltési terv, nem olvasás: a tényleges fájlolvasás a " +
      "session indításakor történik, InstructionsLoaded hookkal.",
  };
}

/* ------------------------------------------------------------ */
/* (3) Magyar parancsok                                          */
/* ------------------------------------------------------------ */

export function handleRound1693d(text: string): string | null {
  const raw = String(text ?? "").trim();
  if (!raw) return null;
  const norm = normalizeHu1693d(raw);

  if (/^(claude code|claudecode)( osszefoglalo| allapot)?$/
      .test(norm) || norm === "1693d") {
    const s = round1693dSummary();
    return [
      `Claude Code integráció (1693d): ${s.total} tétel, ${s.groups} csoport.`,
      `Státusz: ${s.byStatus.implemented} implemented, ` +
        `${s.byStatus["implemented-core"]} implemented-core, ` +
        `${s.byStatus["prepared-gated"]} prepared-gated, ` +
        `${s.byStatus["needs-data"]} needs-data.`,
      `Kind: ${s.byKind.mcp} mcp, ${s.byKind.skill} skill. ` +
        `Slash parancs: ${s.slashCommands}, hook esemény: ${s.hookEvents}.`,
      "Parancsok: „claude code funkciók”, „claude code funkció <id vagy " +
        "keresés>”, „slash parancsok”, „slash parancs /compact”, " +
        "„hook események”, „engedély módok”.",
    ].join("\n");
  }

  if (/^claude code funkciok\b/.test(norm)) {
    const rest = norm.replace(/^claude code funkciok\s*/, "");
    const status = (["implemented", "implemented-core",
      "prepared-gated", "needs-data"] as ClaudeCodeStatus[])
      .find((s) => rest.includes(s));
    const found = searchClaudeCodeFeatures(
      status ? "" : rest, { status, limit: 30 });
    const head = status
      ? `Claude Code funkciók (${status}, ${found.length} tétel):`
      : rest
        ? `Claude Code funkciók keresés „${rest}” (${found.length} találat):`
        : `Claude Code funkciók csoportonként (${CLAUDECODE_FEATURES.length} tétel):`;
    if (!rest && !status) {
      const s = claudeCodeSummary();
      return [head, ...CLAUDECODE_GROUPS.map((g) =>
        `- ${g}: ${s.byGroup[g] ?? 0} tétel`)].join("\n");
    }
    if (!found.length) return `${head}\nNincs találat.`;
    return [head, ...found.map((f) =>
      `- ${f.id}. ${f.name} [${f.kind}/${f.status}]`)].join("\n");
  }

  const featureMatch = /^claude code funkcio\s+(.+)$/.exec(norm);
  if (featureMatch) {
    const q = featureMatch[1] ?? "";
    const byId = /^\d+$/.test(q) ? claudeCodeFeatureById(Number(q)) : null;
    const found = byId ? [byId] : searchClaudeCodeFeatures(q, { limit: 5 });
    if (!found.length) return `Nincs Claude Code funkció erre: ${q}.`;
    return found.map((f) =>
      `${f.id}. ${f.name}\nCsoport: ${f.group} | kind: ${f.kind} | ` +
      `státusz: ${f.status}\n${f.description}`).join("\n\n");
  }

  if (/^slash parancsok\b/.test(norm)) {
    const rest = norm.replace(/^slash parancsok\s*/, "");
    const list = SLASH_COMMANDS.filter((c) =>
      !rest || normalizeHu1693d(c.category) === rest ||
      normalizeHu1693d(c.name).includes(rest));
    if (!list.length) return `Nincs slash parancs erre: ${rest}.`;
    return [`Slash parancsok (${list.length}/${SLASH_COMMANDS.length}):`,
      ...list.map((c) =>
        `- /${c.name}${c.argsHint ? " " + c.argsHint : ""} — ` +
        `${c.description}${c.hidden ? " (rejtett)" : ""}`)].join("\n");
  }

  const slashMatch = /^slash parancs\s+(\/\S.*)$/.exec(raw.toLowerCase()) ??
    /^slash parancs\s+(\/\S.*)$/.exec(norm);
  if (slashMatch) {
    const parsed = parseSlashCommand(slashMatch[1] ?? "");
    if (!parsed.known) {
      return parsed.errorHu ?? "Ismeretlen slash parancs.";
    }
    return `/${parsed.name}` +
      (parsed.namespace ? ` (névtér: ${parsed.namespace})` : "") +
      ` — ${parsed.spec?.description ?? ""}` +
      (parsed.args ? `\nArgumentumok: ${parsed.args}` : "") +
      `\nKategória: ${parsed.spec?.category ?? "-"}` +
      (parsed.spec?.hidden ? ", rejtett parancs" : "") +
      (parsed.spec?.terminalOnly ? ", csak terminálban" : "") + ".";
  }
  if (raw.startsWith("/")) {
    const parsed = parseSlashCommand(raw);
    if (parsed.known) {
      return `/${parsed.name} — ${parsed.spec?.description ?? ""}` +
        (parsed.args ? ` (argumentumok: ${parsed.args})` : "");
    }
    return null;
  }

  if (/^hook esemenyek$/.test(norm) || norm === "hookok") {
    return [`Hook események (${HOOK_EVENTS.length}):`,
      HOOK_EVENTS.join(", ") + ".",
      "Blokkoló döntés: PreToolUse/UserPromptSubmit hook block akcióval; " +
      "a motor: evaluateHooks."].join("\n");
  }

  if (/^(engedely modok|permission modok|engedelyezesi modok)$/
      .test(norm)) {
    return [
      "Engedélymódok (permission modes):",
      "- default: nem engedélyezett hívásnál kérdez.",
      "- acceptEdits: fájlszerkesztés automatikusan elfogadva.",
      "- plan: csak olvasás/tervezés, végrehajtás jóváhagyás után.",
      "- bypassPermissions: minden engedély kihagyása, de nálunk csak " +
        "kifejezett jóváhagyással enged át.",
      "- dontAsk: nem kérdez, a nem engedélyezettet elutasítja.",
      "- auto: biztonsági osztályozó dönt, ítélet nélkül kérdez.",
    ].join("\n");
  }

  if (/^kontextus tomorites\b/.test(norm)) {
    const nums = norm.match(/\d+/g)?.map(Number) ?? [];
    if (nums.length >= 2) {
      const d = compactionDecision({ usedTokens: nums[0],
        limitTokens: nums[1] });
      return [d.reasonHu, ...d.stepsHu].join("\n");
    }
    return "Kontextus-tömörítés: „kontextus tömörítés <használt token> " +
      "<limit token>” — alap küszöb 85%, /compact kézzel is indítható.";
  }

  if (/^mcp konfiguracio\b/.test(norm)) {
    return "MCP konfiguráció ellenőrzése: validateMcpConfig motor kész " +
      "(stdio command, http/sse HTTPS URL, env/timeout ellenőrzés, " +
      "managed allow/deny lista). Add meg a konfigurációt JSON-ban, " +
      "titkot ne írj chatbe.";
  }

  return null;
}
