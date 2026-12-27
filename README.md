# NovaSwarm 0.9.35 — TypeScript + Express + React/Vite/Tailwind

0.9.32: beépített Google MCP az MCP menüben (Gmail, Naptár, Kontaktok, Drive, Docs, Sheets, Slides, Tasks, Forms, Fotók, 21 eszköz), OAuth scope-ok minden szolgáltatásra, küldés/törlés jóváhagyással, ki/be kapcsolható, szerkeszthető, törölhető. Éles bekötés Gábor saját Google Cloud OAuth kliensével, titok csak felületen/vaultban. Minden további funkció MCP/skill szabály, meglévő funkciók MCP csoportokban (otthon/bongeszo/fajlok/rendszer/memoria/ugynokok) és beépített skillekben; magban maradó részek indoklása: docs/mcp-skill-szabaly.md.
0.9.30: partial tételek élő bekötése (round502a–e): passkey ceremónia kapu mögött, élő hang/a11y ellenőrzők, OTA/backup/diagnosztika élő, dokumentáció élő keresőkkel, audit/fuzz/mock/terhelés élő futtatással. Őszinte korlát: Google bekötés, router alkalmazás, 72 órás tartósság, valódi felhasználós teszt és hardverigény Gábor lépése/adat/hardver.
0.9.29: 65 planned + 26 partial tétel élő magja (round501a–e): TOTP/CSRF/fejlécek/vault-rotáció/jelszavas backup, kontraszt/pszeudolokalizáció/aria audit, OTA-manifeszt/systemd limitek/diagnosztika, gyorsindítás/fenyegetésmodell/GYIK, CI-mátrix/fuzz/mock/flaky. Őszinte korlát: passkey-ceremónia, élő hang, valódi felhasználós teszt és Pi terhelés-/tartóssági futás kapu mögött.
0.9.28: 500 fejlesztési javaslat integrációja öt csomagban (round500a–e), őszinte státuszokkal: implemented / prepared-gated / needs-data / needs-hardware / partial / planned. Parancs: „500 javaslat”, „számlák”, „határidők”, „mi kell tőlem”, „phishing ellenőrzés …”, „ha egészség”, „kalibrálás számítás …”, „állapotsáv”, „költségkeret”, „titok ellenőrzés …”. Google bekötés, router alkalmazás, banki belépés, fizetés és hardverigény kapu mögött, Gábor lépése.
0.9.28: spec-hiányok zárása — telepítő `--check`/`--open`, OS-frissítés whitelist runner jóváhagyás+host kapu mögött, sandbox prlimit limitek, Google bekötési ellenőrzőlista WebUI-ban redirect másolással, router optimalizálási terv alkalmazás nélkül („router terv”), magyar szinonima-bővítés a memóriakeresésben, /healthz uptime/RAM, üzenetlista ETag. Őszinte korlát: embedding továbbra is lexikális+szinonima, nem neurális; Google éles bekötés és router alkalmazás Gábor lépése.
0.9.25: újabb 50 determinisztikus funkció („újabb 50 funkció” parancs) és 112 hibajavítás öt terület auditja alapján (index/auth/szinkron, HA/router/LAN/Google/hang/kép, böngésző/ágens/skill/memória/szolgáltató, round50/ICS/sandbox, WebUI/telepítő).
0.9.24: 50 új determinisztikus funkció („50 funkció” parancs: számítások, átváltások, szöveg-, dátum-, hálózati és biztonsági eszközök magyar paranccsal) és 50 hibajavítás (lockdown ki, fájlkezelő titok/symlink, árfigyelés tizedes/pénznem, naptár napszak, böngésző átvétel/kattintás, HA/router/LAN, jóváhagyás parancshoz kötés, API korlátok).

0.9.24: teljes éles funkcióteszt Gábor hangján Telegramon látható kérésekkel; javítások: képfelismerés üres Gemini-válasz (thinkingBudget/maxOutputTokens + újrapróbálás finishReason-nel), böngésző új fül betöltés előtti about:blank válasz, titokfájl-szűrés bővítése (config backup/session/key nevek), parancskimenet .bashrc zaj szűrése, cron következő futás helyi időben.

0.9.19: Google naptár/email OAuth bekötés WebUI-ból (esemény felvétel, email keresés), Telegram hangüzenet átírás + hang válasz, képfelismerés/OCR, fájlkezelő fül (feltöltés/letöltés/törlés jóváhagyással, titokvédelem), HA automatizmus-javaslatok jóváhagyásos alkalmazással, biztonsági jelentés (Pi/LAN portok), időjárás+közlekedés+naptár a napi összefoglalóban.
A 0.9.4 logika funkcióvesztés nélküli átállása TS/Express backend + React/Vite/Tailwind frontend stackre, valódi xterm.js + node-pty terminállal, Ollama failoverrel és teljes 11 nyelvű i18n-nel (462 kulcs × 11 nyelv, UI + szerverüzenetek).
0.9.6 hibajavító kör: audit fájlzár + szegmens-jelölés törött történelmi
láncra, napi $1 költséglimit chat/dreaming úton, Light/Deep/REM ütemezett
dreaming Obsidian írással, destruktív kapu run_command úton (rm -rf /,
shutdown stb.), router ECONNREFUSED retry, LAN zero-MAC szűrés, backup/
restore + OTA (GitHub, ETag) + cron API/UI/ütemező, letiltott skill nem
kapcsol vissza, kézi MCP hash nélkül fail-closed, koordinátor gyökér
ágens + név szerinti delegálás feldolgozással, kanban egyetlen (DB)
forrás, UI chat pool-rotáció + failover Ollama fallbackkal, terminál
REST kimenet-olvasó.
0.9.18: teljes értékű közös böngésző (több fül, vissza/előre/frissítés, címmező kereséssel, dupla/jobb kattintás, húzás, letöltések, képernyőkép-mentés, átvétel/visszaadás), árfigyelés, HA riasztások, napi összefoglaló/árfigyelés/riasztás ütemezés magyarul.
0.9.8: jelszó beállítása nincs helyi hálózathoz kötve (Gábor kérése); auth egyébként fail-closed marad.

0.9.7 integrátor kör: strict TypeScript (strict +
noUncheckedIndexedAccess, `any` csak a központi DynamicRecord),
szerveroldali i18n (187 új `srv.*` kulcs × 11 nyelv), valódi sandbox
bekötés (systemd-run + dedikált `novaswarm-sandbox` user + bwrap
namespace, őszinte fallback jelöléssel), gzip + immutable cache a
hash-elt asseteken, index.html no-cache.
Config/vault formátum kompatibilis a 0.9.4-gyel (`config.json` + `data/`
vault, titkok csak AES-256-GCM vaultban), root (`rootAccess`) alap KI.

## Struktúra (spec 4.2)

```
server/
  index.ts        Express app, REST végpontok, auth, Telegram long-polling
  state/          VERSION, NovaConfig típus, host kapu (isHostGateOpen)
  agents/         phase4a: ágensek/hierarchia/Felügyelő/wizard/i18n/Kanban
  providers/      phase4b: modell-pool/failover/kvóta + ollama.ts (probe)
  memory/         phase4c: vektor-memória/Obsidian/költséglimit/hardver
  dreaming/       Light/Deep/REM + ütemezett dreaming (barrel)
  mcp/            auto-MCP + command-hash allowlist (barrel)
  skills/         phase2: skill-rendszer, auto-MCP, dreaming scheduler
  terminal/       node-pty terminál barrel (mag a providers/phase4b-ben)
  telegram/       Telegram parancsfeldolgozó (barrel)
  system/         phase3 (HA/router/LAN) + phase5b (Google/cron/OS) + sandbox.ts (systemd-run+bwrap)
  i18n.ts         szerverüzenetek 11 nyelven (srv.* kulcsok)
  selfmod/        önmódosítás/tiltott zónák/rollback (barrel)
  routes/         frontend kiszolgálás + legacy UI fallback
src/              React frontend (App, Settings/Overview/Wizard/Terminal/Docs panelek)
src/locales/      11 nyelv × 442 kulcs (UI + srv.* szerverkulcsok) (hu en de es fr it pt ru zh ja ar, RTL arab)
test/             142 átemelt + 3 szerver-i18n + 4 sandbox/gzip teszt (node --test, dist/ ellen) + i18n paritás
```

Strict TypeScript mindkét projekten (strict +
noUncheckedIndexedAccess); `any` csak a központi `DynamicRecord`
típusban fordul elő. `tsc --noEmit` és `npm run build` zöld kell legyen.

## Scriptek (CI: Node 22, npm ci → lint → lint:eslint → format:check → test → build)

- `npm run build` — `tsc` (kimenet `dist/server/*.js`) + frontend `tsc --noEmit` + Vite build (`dist/index.html` + `dist/assets/`, gzip ~93 kB fő bundle + ~75 kB lazy xterm chunk)
- `npm start` — `node dist/server/index.js` (PORT env, alap 3000)
- `npm test` — build + `node --test` (149 teszt) + i18n paritás
- `npm run lint` — `tsc --noEmit`
- `npm run lint:eslint` — ESLint (hatókör/szintaxis hibaminták)
- `npm run format:check` — Prettier az új fájlokon (a 0.9.4-ből átemelt
  modulok formázását szándékosan nem írjuk át)

## Frontend kiszolgálás

A React/Vite build a `dist/` alá kerül (`dist/index.html` +
`dist/assets/*`), a backend `dist/server/*` — ezért a szerver CSAK az
`index.html`-t, az `assets/`-t és a `public/`-ot szolgálja ki, a teljes
`dist/`-et soha (szerverkód szivárogna). Frontend build nélkül a 0.9.4
legacy oldal a fallback. Felülírás: `NOVASWARM_FRONTEND_DIR`.
Statikus válaszok gzip tömörítéssel mennek (Accept-Encoding esetén),
a hash-elt `assets/*` `Cache-Control: public, max-age=31536000,
immutable`, az `index.html` `no-cache` fejléccel.

## Terminál (spec 9.)

Valódi `node-pty` (1.1.0) + `ws` WebSocket `/api/terminal/ws`, több
session, host kapu (`rootAccess`) mögött, audit parancssoronként.
Arm64-en (Pi) nincs prebuild: helyben fordul (~25 s Pi 4-en,
`build-essential` + `python3` kell); az `install.sh` explicit
`npm rebuild node-pty --foreground-scripts`-szel engedélyezi az
install scriptet. Ha a node-pty nem elérhető, őszintén jelölt
`script(1)` fallback indul — a mód jelölése mindig a valós probe-ot
követi (`node-pty` / `script-fallback` / `unchecked`).

## Ollama (spec 3.3, 5.3)

Állapot csak valós `GET /api/tags` probe alapján: `not_configured`
(nincs URL) / `unchecked` (nincs ellenőrizve) / `unreachable`
(elérhetetlen, pl. crash-loop) / `connected` (csak sikeres probe után).
Végpontok: `GET /api/ollama/status`, `POST /api/ollama/probe`.
A failover-láncban az Ollama mindig utolsó; bekötetlenül őszinte
attempt-hibát ad. Modellajánlás mért RAM/CPU alapján
(`recommendOllamaModel`): 2 GB RAM → `llama3.2:1b` (max 1–1,5B Q4),
8 GB → `llama3.2:3b`, 16 GB → `llama3.1:8b`, 32 GB → `qwen2.5:14b`.

## Google OAuth (spec 12.4)

- `GET /api/phase5b/google/auth-url` (belépve): engedélyező URL
  egyszer használható, 10 perces `state`-tel; kliens nélkül őszinte
  „nincs bekötve" hiba. A `redirectUri` alapból
  `http://<host>/api/phase5b/google/callback`, felülírható
  `googleRedirectUri` beállítással — ezt kell a Google Cloud Console-ban
  is engedélyezni.
- `GET /api/phase5b/google/callback`: state-kapuval védett (a
  SameSite=Strict session cookie Google-redirectnél nem érkezik),
  kódcsere, token csak vaultba.
- `POST /api/phase5b/google/disconnect`, `POST /api/phase5b/google/probe`.
- Auto token-refresh: probe és Gmail-olvasás előtt lejárt access token
  refresh tokennel újul (`ensureFreshGoogleToken`), vaultba mentve.
- Éles bekötés (clientId/secret megadása, consent) a felhasználó lépése;
  addig az állapot őszintén „nincs bekötve".

## Sandbox (0.9.7)

A sandbox dry-run és a generált skill futtatása a
`server/system/sandbox.ts` `runSandboxed()`-ján át megy:
elsődlegesen `systemd-run` (dedikált `novaswarm-sandbox` user,
CPUQuota 20%, TasksMax 64, MemoryMax 256M) + `bwrap` namespace
(csak a munkamappa írható, hálózat alapból tiltva). Ha a
systemd-run User= nem elérhető (szolgáltatás nem rootként fut,
polkit nem engedi), őszintén jelölt bwrap-only fallback fut a
szolgáltatás userével; bwrap híján izoláció nélküli, szintén
jelölt fallback. A válasz `mode`/`isolation` mezője mindig a
tényleges szintet mondja. Ez nem konténer. Pi-n memory cgroup
controller híján a MemoryMax nem érvényesül (kernel cmdline +
reboot kellene hozzá).

CI újraellenőrzés: 0.9.23.


## 0.9.24 — Telegram–WebUI szinkron

A teljes beszélgetés mindkét helyen látható: Telegram üzenetek és válaszok a WebUI chatben, WebUI üzenetek és válaszok Telegramon, közös előzménnyel, szálakkal, forrás- és időjelöléssel, duplikáció nélkül (`GET /api/messages`, 3 mp-es frissítés).
