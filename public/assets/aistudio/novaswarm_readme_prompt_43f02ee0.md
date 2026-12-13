# README prompt a kódoló AI-nak: angol és magyar README a GitHubra

Válaszolj magyarul. Külön branch (docs/readme), külön commitok. Feladat: a repó gyökerében lévő README.md (jelenleg ~630 soros, fejlesztési napló jellegű, „Batch 01–10" és F-sorszámokkal teli, magyar nyelvű) lecserélése egy rendes, GitHubra szánt angol README.md-re, és egy vele egyenértékű magyar README.hu.md létrehozása. A két README szövegét alább megkapod; ezt kell alapul venni, de **minden állítást a kódhoz kell ellenőrizned**, mielőtt beírod.

## 1) Amit tenned kell

1. **Mentsd el a régi README tartalmát, ne veszítsd el.** A régi README.md részletes, modulonkénti leírásait (Batch 01–10, CLI alparancsok, hatásjegyzetek, útvonalak) helyezd át a docs/ mappába (pl. docs/modules.md, docs/cli.md, docs/privacy-impact.md), felhasználóbarát címekkel. A docs/ fájlokban sem szerepelhet felhasználónak látszó „Batch" vagy F-sorszám; a belső azonosító legfeljebb egy `devRef` jegyzetben.
2. **README.md (angol) és README.hu.md (magyar):** a lenti szöveg szerint, egymásra mutató nyelvválasztó linkkel a tetején. A két fájl szerkezete (fejezetek, sorrend, táblázatok, kódblokkok) legyen azonos.
3. **Ellenőrizd az állításokat a kódhoz** (lásd a 2. szakaszt), és ahol a szöveg eltér a valóságtól, a README-t javítsd. Ha egy állítás a kód hibájából téves (nem a README-é), jelezd az AUDIT.md-ben, és csak akkor javítsd a kódot, ha az egyértelmű, kis kockázatú hiba teszttel.
4. **Ne találj ki semmit:** ne tegyél a README-be hamis jelvényeket (badge), nem létező képernyőképet, nem létező funkciót vagy parancsot. Képernyőképet csak akkor, ha ténylegesen elkészítetted (docs/images/), különben hagyd ki.
5. **Licenc:** NE találj ki licencet. Ha nincs LICENSE fájl, a README maradjon a „még nincs megadva" szöveggel, és jelezd nekem a beadandóban, hogy a tulajdonosnak kell döntenie (MIT, Apache-2.0, GPL stb.).
6. **Hangnem és minőség:** egyszerű, pontos, gyakorlatias, nincs reklámszöveg és felesleges túlzás. GitHub-kompatibilis markdown (tartalomjegyzék, működő horgonyok, nyelvjelölt kódblokkok), nincs sorszám- vagy fejlesztői jelölés („F081", „Batch 03", „Singularity", „Apex" stb.) a README-kben.

## 2) Ellenőrzési lista (minden pontot bizonyíts a kódból, és javítsd a README-t, ha eltér)

- Követelmények: Node.js 22.5+ (és az installer valóban telepít Node 22-t), szükséges rendszercsomagok, támogatott disztribúciók és architektúrák.
- Az `install.sh` kapcsolói és alapértékei (a szöveg: --non-interactive/-y/--yes, --no-password, --password, --generate-password, --port, --telegram-token, --telegram-chat, -h/--help), az alapértelmezett port, a szolgáltatás neve, mit telepít az installer.
- Az `update.sh` és az `uninstall.sh` (pl. --service-only) tényleges kapcsolói és viselkedése.
- Az alapértékek leírása: kézi indításnál milyenek az autonómia-alapértékek, és mit kapcsol be az installer (hostPermissionsGranted, fullAutonomousMode, dangerousExecAutoApprove, totalAutonomy). A README őszintén írja le azt, ami valóban igaz.
- A három garancia (append-only audit-napló + chattr, vészleállító: /stop, `novaswarm lockdown`, LOCKDOWN fájl, biztonsági visszaállítás), a watchdog és a megszakító: létezik-e mindegyik, és úgy működik-e, ahogy a README írja.
- A CLI: minden a README-ben szereplő `novaswarm <parancs>` létezik-e a scripts/novaswarm-cli.ts-ben, az argumentumok egyeznek-e, a `novaswarm` wrapper a PATH-on van-e. A parancstáblázat csak létező parancsokat tartalmazhat.
- Webes jelszó: opcionális-e, a szalag és a „Jelszó beállítása" gomb létezik-e, az elfelejtett jelszó leírása igaz-e.
- Modell- és kulcskezelés: több kulcs szolgáltatónként, rotáció, a routing sorrend (legjobb modell a kulcsokon → következő modell → helyi Ollama → sor), kulcsonkénti felderítés, `ollama-reselect`. A Gemini projekt-kvóta megjegyzés maradjon.
- A felület: a hét főmenü pontos nevei és tartalma (src/featureManifest.ts). Ha az új menüszerkezet (oldalsó hamburger menü + alsó menüsor) már megvan, írd le röviden a README-ben mindkét nyelven; ha nincs, ne említsd.
- A mappaszerkezet és a technológiai stack (Express, React, Vite, node:sqlite, systemd, bubblewrap/Docker, Ollama) valós-e.
- npm scriptek (dev, lint, build, test, cli) és az, hogy a tesztek mit mockolnak.
- A hibaelhárítási pontok parancsai működnek-e, és a hivatkozott fájlok/parancsok léteznek-e (pl. `novaswarm unlock`, LOCKDOWN fájl helye).
- A hivatkozott fájlok és mappák (FEATURES.md, AUDIT.md, docs/) léteznek-e, és a linkek működnek.

## 3) Automatikus őrök (tests/docs_readme.test.ts)

- Minden a README.md-ben és README.hu.md-ben szereplő `novaswarm <parancs>` és `npm run <script>` létezik.
- Az `install.sh` minden dokumentált kapcsolója létezik a szkriptben.
- Az EN és HU README fejezet-szerkezete azonos (azonos számú és sorrendű szint-1–3 fejezet, azonos számú kódblokk és táblázat).
- A README-kben nincs `\bF\d{3}\b`, „Batch" vagy más fejlesztői jelölés.
- A belső markdown-linkek és horgonyok érvényesek, a hivatkozott fájlok léteznek.
- Az előző minőségi kapuk zöldek maradnak: `npm run lint && npm test && npm run build`, és az installer végpontig tartó tesztje.

## 4) Beadandó

(a) PR: új README.md (EN), README.hu.md (HU), a régi tartalom áthelyezve a docs/ alá; (b) a tesztek; (c) lista azokról az állításokról, amelyek eltértek a kódtól, és mit javítottál (a README-ben vagy a kódban); (d) lista arról, amit nekem kell eldöntenem (licenc, képernyőképek, ha nincsenek).

---

## A) README.md (angol): ezt vedd alapul

````markdown
# NovaSwarm

**A self-hosted, autonomous AI agent platform for Raspberry Pi and Linux servers.** Local-first, LAN-first, multi-provider, and designed to keep working on its own.

[Magyar változat (Hungarian)](README.hu.md)

<!-- Add real screenshots here (docs/images/*.png) only if they exist. -->

---

## Table of contents

- [What is NovaSwarm?](#what-is-novaswarm)
- [Highlights](#highlights)
- [Quick start](#quick-start)
- [Requirements](#requirements)
- [Security model and autonomy](#security-model-and-autonomy)
- [Web password](#web-password)
- [Models and API keys](#models-and-api-keys)
- [The interface](#the-interface)
- [Command line (`novaswarm`)](#command-line-novaswarm)
- [Architecture](#architecture)
- [Development and testing](#development-and-testing)
- [Troubleshooting](#troubleshooting)
- [Privacy and data](#privacy-and-data)
- [Project status and documents](#project-status-and-documents)
- [License](#license)

---

## What is NovaSwarm?

NovaSwarm is a team of AI agents that runs on your own hardware (a Raspberry Pi 4 or any Debian/Ubuntu/Fedora/Arch machine). You talk to it from a web interface or Telegram, and it plans, remembers, automates, monitors your network and devices, and acts for you, with as much autonomy as you decide to give it.

Design principles:

- **Local-first.** Your data, memory and keys stay on your machine. Cloud models are optional and used only when you configure them.
- **LAN-first.** It is built for a home or office network: plain HTTP on the LAN, no mandatory HTTPS, and the web password is optional.
- **Always has a model.** Multiple API keys per provider, automatic key and model failover, and a local Ollama model (chosen for your hardware at install time) as the last resort.
- **Autonomy you control.** From conservative defaults to a full-autonomy mode, with safety nets that the agent cannot switch off (see [Security model](#security-model-and-autonomy)).
- **Modular.** A small core plus optional modules that load lazily, so a 2 GB Raspberry Pi is not weighed down by features you do not use.

## Highlights

**Agents and autonomy**
- Agent teams, roles and collaboration, long-term goals and planning, self-reflection, a Kanban board, scheduled and overnight work (Night Shift), and a morning "what happened overnight" report.
- Full-autonomy profile and Total-autonomy mode with watchdog auto-rollback and a circuit breaker for runaway failures.

**Models and keys**
- OpenAI-compatible gateway, Gemini, OpenAI, Anthropic, OpenRouter and local Ollama.
- Several keys per provider with rotation, per key and model quota tracking, task-aware model selection, cost budget and degraded-mode handling.

**Smart home and network**
- LAN device discovery (private ranges only), device inventory and history, adapters for common routers, hubs and smart-home systems, scenes, presence-based automation and energy monitoring.

**Automation**
- Rule engine with templates, simulation and rule-health checks, webhooks, schedules, and notification channels (Telegram and others).

**Personal and business studios** (optional modules)
- Planner and GTD, personal finance, health and lifestyle (not medical advice), learning and flashcards, media tools, travel and local information for Hungary, family organisation, small-business tools, data analysis, office documents, file sharing, voice.

**Developer and operations tools**
- Git and repository monitoring, code review in a sandbox, Docker and log tools, Raspberry Pi health (temperature, throttling, storage wear), backups with restore tests, a `doctor` command.

**Extensibility**
- Plugin/module system with feature flags and a resource budget per module, MCP server discovery with strict trust rules, a skill library, OpenAPI description.

> Per-feature status (working, adapter with mocked tests, partial) is tracked in [FEATURES.md](FEATURES.md). Integrations that depend on real hardware or third-party services are covered by mocked tests and may need verification on your setup.

## Quick start

On a fresh Raspberry Pi OS / Debian / Ubuntu machine:

```bash
git clone https://github.com/ngabika/NovaSwarmNextGenHydrogen.git
cd NovaSwarmNextGenHydrogen
chmod +x install.sh update.sh uninstall.sh
./install.sh
```

The installer is zero-manual-step: it installs system dependencies (including `bubblewrap`), Node.js 22, Ollama (and a local model that fits your hardware), builds the app, creates a hardened `systemd` service, configures `sudo`, runs a self-check and prints a green/red summary.

When it finishes, open `http://<your-device-ip>:3000`.

### Installer options

| Option | Meaning |
|---|---|
| `--non-interactive`, `-y`, `--yes` | Ask nothing; use the options below or defaults |
| `--no-password` | No web password (anyone on the LAN can open the interface) |
| `--password "<min 12 chars>"` | Set a web password |
| `--generate-password` | Generate a strong password and show it once |
| `--port <n>` | Web UI port (default `3000`) |
| `--telegram-token <token>` | Telegram bot token (optional) |
| `--telegram-chat <id>` | Your Telegram chat ID for the allowlist (optional) |
| `-h`, `--help` | Show help |

Example (no questions, no password, custom port):

```bash
./install.sh --non-interactive --no-password --port 3000
```

### Update and uninstall

```bash
./update.sh                     # update to the latest version (health-checked)
./uninstall.sh --service-only   # remove only the systemd service, keep your data
./uninstall.sh                  # full removal (read the prompts)
```

## Requirements

- Debian 12/13, Ubuntu 22.04+, Fedora or Arch Linux, `x86_64` or `aarch64` (Raspberry Pi)
- **Node.js 22.5 or newer** (required for the built-in `node:sqlite`; the installer installs Node.js 22 LTS if needed)
- `git`, `curl`, `build-essential`, `python3`, `make`, `g++` (needed to compile `node-pty`)
- Optional: `bubblewrap` (sandbox, installed by the installer), `ollama` (installed by the installer), `espeak-ng`, `chromium`, `sqlite3`
- Hardware: a Raspberry Pi 4 works; 2 GB RAM runs the core with a small local model, 4 GB or more is recommended for comfortable use with heavier modules.

## Security model and autonomy

NovaSwarm can run commands on its host. Read this section before enabling the higher autonomy levels.

- **Defaults.** When started manually (`npm run dev`) the defaults are conservative: host access, full autonomy and unattended command execution are off.
- **The installer is different.** The installer turns on the full-autonomy profile and Total-autonomy mode so the agent can work without asking (this is what "zero manual step" means). You can lower this at any time in the interface (System and security, Autonomy) or from the CLI.
- **Autonomy levels.** The *Full-autonomy profile* enables host permission, approval-free actions and the "dangerous zone" (unattended shell execution) in one switch, with a configurable execution timeout and `sudo -n` support. *Total-autonomy mode* additionally lets the agent change any setting, including security settings, without asking.
- **Three guarantees the agent cannot remove**, even in Total-autonomy mode:
  1. an append-only audit log with a hash chain (also protected with `chattr +a` where supported);
  2. an emergency stop (`/stop` in Telegram, `novaswarm lockdown`, or a `LOCKDOWN` file) that halts all agent activity until you unlock it;
  3. a security restore point: every security-setting change is snapshotted and can be rolled back (`novaswarm restore-security`).
- **Watchdog and circuit breaker.** After impactful changes a separate check verifies the system is healthy and rolls back automatically if it is not; repeated failures pause the task instead of looping.
- **External content is data, never instructions.** Web pages, e-mail, chat messages and device banners cannot instruct the agent to change security settings, run commands or reveal credentials.
- **Isolated code execution.** Agent-generated code runs only inside a real sandbox (`bubblewrap` or Docker); if none is available, execution is refused instead of falling back to the host.
- **Network discovery** works only on your private (RFC 1918) ranges. It does not guess passwords or exploit anything; devices are controlled only with credentials you provide, stored in an encrypted vault.
- **Network exposure.** The interface is meant for a trusted LAN over plain HTTP. If you run it without a web password, anyone on that network can control the agent. Do not expose it to the internet; for remote access use a VPN (for example WireGuard or Tailscale).

## Web password

The web password is **optional**. Without it the interface is open on the LAN and shows a persistent banner with a one-click "Set password" button.

```bash
novaswarm set-password            # interactive (hidden input), or add --generate
novaswarm remove-password         # back to password-less LAN mode
novaswarm reset-login-lock        # clear a login lock after too many failed attempts
```

Forgot the password? Run `novaswarm set-password` on the device itself; the CLI works locally and does not need the old password.

## Models and API keys

- Add as many keys as you like per provider (for example five Gemini keys). They rotate automatically, and exhausted or failing keys are skipped and retried later.
- **Gemini quotas are per Google Cloud project, not per key.** Keys from the same project share one quota; use keys from different projects to gain capacity.
- Routing order for a request: the best model for the task, tried across your keys; if it is exhausted on all keys, the next best model; then the local Ollama model; then a queue so work is not lost.
- Available models are discovered per key; there is no hard-coded model list.
- The installer detects your hardware (CPU, RAM, GPU, storage) and installs the largest local model that fits comfortably. Re-run the selection after a hardware change with `novaswarm ollama-reselect`.

## The interface

Seven main menus:

| Menu | What is in it |
|---|---|
| **Today** | System health, things that need attention, quick actions, overnight report, daily budget |
| **Chat** | Team chat, voice, quick-action cards, Kanban and ideas |
| **Agents** | Agent team, memory and knowledge base, missions, personalities |
| **Tools and home** | Smart home and LAN devices, workbench, terminal, personal studios |
| **Automations** | Rules, schedules, channels and notifications |
| **Models and keys** | Providers, keys, model profiles, routing and budget |
| **System and security** | Autonomy, security centre, operations, modules and features, settings |

Press the search button (or use the command palette) to jump to any function. Modules you do not use can be hidden on the Features page; hidden features stay searchable and are not deleted.

## Command line (`novaswarm`)

The installer puts a `novaswarm` command on your `PATH`. From a source checkout use `npm run cli -- <command>`.

| Command | Purpose |
|---|---|
| `novaswarm status` | Service and health overview |
| `novaswarm doctor` | Full system health check |
| `novaswarm set-password` / `remove-password` / `reset-login-lock` | Manage the web password |
| `novaswarm autonomy-status` | Show current autonomy settings |
| `novaswarm lockdown` / `unlock` | Emergency stop and release |
| `novaswarm restore-security` | Roll back to the last good security state |
| `novaswarm backup` / `restore-backup` / `backup-test` | Encrypted backup, restore and restore test |
| `novaswarm ollama-reselect` | Re-select the local model for your hardware |
| `novaswarm ask "<question>"` / `mission "<goal>"` | Talk to the agents from the terminal |
| `novaswarm config get` / `config set` | Read and change settings |
| `novaswarm security-score`, `lan-audit`, `privacy-audit` | Security and privacy reports |

This is a selection. The CLI has many more sub-commands; see `scripts/novaswarm-cli.ts` or run it without arguments.

## Architecture

- **Backend:** Node.js 22.5+, TypeScript (`tsx`), Express, WebSocket/SSE, SQLite via `node:sqlite`.
- **Frontend:** React and Vite, installable as a PWA, Hungarian by default with additional locales.
- **Runtime:** `systemd` service, `bubblewrap`/Docker sandbox, Ollama for local models.
- **Layout:**

```
server/        backend: agents, providers (central model router), security, modules
src/           web interface (React)
shared/        shared types
scripts/       CLI and installer helpers
config/        catalogs (for example the local model catalog)
tests/         automated test suite
docs/          additional documentation
```

All model calls go through one central router (`server/providers/router.ts`); no module calls a provider directly.

## Development and testing

```bash
npm ci                 # install dependencies (package-lock.json is the source of truth)
npm run dev            # start the dev server on port 3000
npm run lint           # TypeScript type check (tsc --noEmit)
npm run build          # production build (vite)
npm test               # full test suite
```

Tests mock the network, Docker and `sudo`; the installer is covered by an end-to-end test that runs both with and without a password.

## Troubleshooting

- **Service does not start after reboot.** `systemctl status novaswarm --no-pager` and `journalctl -u novaswarm -b -n 60 --no-pager` show the reason.
- **`tsx` not found (`status=203/EXEC`).** The dependencies are missing: `cd ~/NovaSwarmNextGenHydrogen && npm ci && sudo systemctl restart novaswarm`.
- **`Cannot find native binding` (rolldown) on arm64.** The lockfile must contain the arm64 bindings. If it does not: `rm -rf node_modules package-lock.json && npm install`, then `npm run build`.
- **`node-pty` fails to build.** Install `build-essential python3 make g++`.
- **Port already in use.** Check `sudo ss -ltnp | grep 3000` or install with `--port`.
- **Locked out after failed logins.** `novaswarm reset-login-lock`.
- **Emergency stop is active.** `novaswarm unlock`, or remove the `LOCKDOWN` file as described by `novaswarm status`.
- **Raspberry Pi instability.** Check `vcgencmd get_throttled` (anything other than `0x0` means power or cooling problems).

## Privacy and data

Everything is stored locally (SQLite, an encrypted secrets vault and an append-only audit log). Data leaves the machine only when you configure it to: requests to cloud model providers, Telegram messages, and integrations you enable. A "local-only" mode can block cloud models for sensitive tasks. Health, finance and similar modules keep their data locally, and are tools for organisation, not medical or financial advice.

## Project status and documents

- [FEATURES.md](FEATURES.md): per-feature status
- [AUDIT.md](AUDIT.md): security audit log and fixes
- [docs/](docs/): feature map and settings inventory

NovaSwarm is under active development. Run it on a trusted network, keep backups, and review the autonomy level that suits you.

## License

No license has been specified yet. Until a `LICENSE` file is added, all rights are reserved by the author.
````

## B) README.hu.md (magyar): ezt vedd alapul

````markdown
# NovaSwarm

**Önállóan üzemeltethető (self-hosted), autonóm AI-ágens platform Raspberry Pi-re és Linux szerverekre.** Helyi-első, LAN-első, több szolgáltatót támogat, és úgy készült, hogy magától is dolgozzon.

[English version](README.md)

<!-- Valódi képernyőképeket (docs/images/*.png) csak akkor tegyél ide, ha léteznek. -->

---

## Tartalom

- [Mi a NovaSwarm?](#mi-a-novaswarm)
- [Fő képességek](#fő-képességek)
- [Gyors indítás](#gyors-indítás)
- [Követelmények](#követelmények)
- [Biztonsági modell és autonómia](#biztonsági-modell-és-autonómia)
- [Webes jelszó](#webes-jelszó)
- [Modellek és API-kulcsok](#modellek-és-api-kulcsok)
- [A felület](#a-felület)
- [Parancssor (`novaswarm`)](#parancssor-novaswarm)
- [Felépítés](#felépítés)
- [Fejlesztés és tesztelés](#fejlesztés-és-tesztelés)
- [Hibaelhárítás](#hibaelhárítás)
- [Adatvédelem és adatok](#adatvédelem-és-adatok)
- [Projekt állapota és dokumentumok](#projekt-állapota-és-dokumentumok)
- [Licenc](#licenc)

---

## Mi a NovaSwarm?

A NovaSwarm AI-ágensek csapata, amely a saját hardveredeken fut (Raspberry Pi 4 vagy bármilyen Debian/Ubuntu/Fedora/Arch gép). Webes felületről vagy Telegramról beszélsz vele, és ő tervez, emlékszik, automatizál, figyeli a hálózatodat és az eszközeidet, és helyetted cselekszik, annyi önállósággal, amennyit engedsz neki.

Tervezési elvek:

- **Helyi-első.** Az adataid, a memória és a kulcsok a te gépeden maradnak. A felhős modellek opcionálisak, és csak akkor használódnak, ha beállítod őket.
- **LAN-első.** Otthoni vagy irodai hálózatra készült: sima HTTP a LAN-on, nincs kötelező HTTPS, és a webes jelszó opcionális.
- **Mindig van modell.** Szolgáltatónként több API-kulcs, automatikus kulcs- és modellváltás, végső tartalékként pedig egy helyi Ollama-modell, amit a telepítő a hardveredhez választ.
- **Te szabályozod az autonómiát.** A óvatos alapértelmezéstől a teljes autonómia módig, olyan védőhálókkal, amelyeket az ágens nem tud kikapcsolni (lásd [Biztonsági modell](#biztonsági-modell-és-autonómia)).
- **Moduláris.** Kis mag és opcionális, lustán betöltődő modulok, így a 2 GB-os Raspberry Pi-t nem terheli, amit nem használsz.

## Fő képességek

**Ágensek és autonómia**
- Ágens-csapatok, szerepkörök és együttműködés, hosszú távú célok és tervezés, önreflexió, Kanban tábla, ütemezett és éjszakai munka (Night Shift), reggeli „mi történt éjjel" jelentés.
- Teljes autonómia profil és Totális autonómia mód, watchdoggal (automatikus visszagörgetés) és megszakítóval a hibaspirál ellen.

**Modellek és kulcsok**
- OpenAI-kompatibilis átjáró, Gemini, OpenAI, Anthropic, OpenRouter és helyi Ollama.
- Szolgáltatónként több kulcs forgatással, kulcs- és modellszintű kvótakövetéssel, feladat szerinti modellválasztással, költségkerettel és degradált mód kezeléssel.

**Okosotthon és hálózat**
- LAN-eszközök felderítése (csak privát tartományokban), eszköz-leltár és -előzmények, adapterek elterjedt routerekhez, hubokhoz és okosotthon-rendszerekhez, jelenetek, jelenlét-alapú automatika és energiafigyelés.

**Automatizmusok**
- Szabálymotor sablonokkal, szimulációval és szabály-egészség ellenőrzéssel, webhookok, ütemezések és értesítési csatornák (Telegram és más).

**Személyes és üzleti stúdiók** (opcionális modulok)
- Napirend és GTD, személyes pénzügyek, egészség és életmód (nem orvosi tanács), tanulás és tanulókártyák, médiaeszközök, utazás és helyi információk Magyarországra, családi szervezés, kisvállalkozói eszközök, adatelemzés, irodai dokumentumok, fájlmegosztás, hang.

**Fejlesztői és üzemeltetési eszközök**
- Git- és repo-figyelés, kódáttekintés sandboxban, Docker- és naplóeszközök, Raspberry Pi egészség (hőmérséklet, throttling, tárhely-kopás), mentések visszaállítási próbával, `doctor` parancs.

**Bővíthetőség**
- Modul-rendszer feature flagekkel és modulonkénti erőforrás-költségvetéssel, MCP-szerver felfedezés szigorú bizalmi szabályokkal, skill-tár, OpenAPI-leírás.

> A funkciók állapotát (működik, adapter mockolt teszttel, részben kész) a [FEATURES.md](FEATURES.md) követi. A valódi hardverre vagy külső szolgáltatásra épülő integrációkat mockolt tesztek fedik, ezért a saját környezetedben ellenőrizni kell őket.

## Gyors indítás

Friss Raspberry Pi OS / Debian / Ubuntu gépen:

```bash
git clone https://github.com/ngabika/NovaSwarmNextGenHydrogen.git
cd NovaSwarmNextGenHydrogen
chmod +x install.sh update.sh uninstall.sh
./install.sh
```

A telepítő zéró kézi lépéses: telepíti a rendszerfüggőségeket (a `bubblewrap`-ot is), a Node.js 22-t, az Ollamát (és a hardveredhez illő helyi modellt), megépíti az alkalmazást, létrehoz egy megerősített `systemd` szolgáltatást, beállítja a `sudo`-t, önellenőrzést futtat, és zöld/piros összefoglalót ír.

Ha végzett, nyisd meg: `http://<az-eszközöd-ip-címe>:3000`.

### Telepítő kapcsolók

| Kapcsoló | Jelentés |
|---|---|
| `--non-interactive`, `-y`, `--yes` | Nem kérdez semmit; az alábbi kapcsolókat vagy az alapértékeket használja |
| `--no-password` | Nincs webes jelszó (a LAN-on bárki megnyithatja a felületet) |
| `--password "<min. 12 karakter>"` | Webes jelszó beállítása |
| `--generate-password` | Erős jelszót generál, és egyszer kiírja |
| `--port <n>` | A webes felület portja (alap: `3000`) |
| `--telegram-token <token>` | Telegram bot token (opcionális) |
| `--telegram-chat <id>` | A saját Telegram chat ID-d az allowlisthez (opcionális) |
| `-h`, `--help` | Súgó |

Példa (kérdések és jelszó nélkül, megadott porttal):

```bash
./install.sh --non-interactive --no-password --port 3000
```

### Frissítés és eltávolítás

```bash
./update.sh                     # frissítés a legújabb verzióra (egészség-ellenőrzéssel)
./uninstall.sh --service-only   # csak a systemd szolgáltatást törli, az adatokat megtartja
./uninstall.sh                  # teljes eltávolítás (olvasd el a kérdéseket)
```

## Követelmények

- Debian 12/13, Ubuntu 22.04+, Fedora vagy Arch Linux, `x86_64` vagy `aarch64` (Raspberry Pi)
- **Node.js 22.5 vagy újabb** (a beépített `node:sqlite` miatt; a telepítő szükség esetén feltelepíti a Node.js 22 LTS-t)
- `git`, `curl`, `build-essential`, `python3`, `make`, `g++` (a `node-pty` fordításához)
- Opcionális: `bubblewrap` (sandbox, a telepítő felrakja), `ollama` (a telepítő felrakja), `espeak-ng`, `chromium`, `sqlite3`
- Hardver: a Raspberry Pi 4 megfelel; 2 GB RAM-mal a mag fut egy kis helyi modellel, kényelmes használathoz nehezebb modulokkal 4 GB vagy több ajánlott.

## Biztonsági modell és autonómia

A NovaSwarm parancsokat tud futtatni a gazdagépen. A magasabb autonómia szintek bekapcsolása előtt olvasd el ezt a részt.

- **Alapértékek.** Kézi indításnál (`npm run dev`) az alapértékek óvatosak: a gazdagép-hozzáférés, a teljes autonómia és a felügyelet nélküli parancsfuttatás ki van kapcsolva.
- **A telepítő más.** A telepítő bekapcsolja a Teljes autonómia profilt és a Totális autonómia módot, hogy az ágens kérdezés nélkül dolgozhasson (ez a „zéró kézi lépés" ára). Ezt bármikor csökkentheted a felületen (Rendszer és biztonság, Autonómia) vagy a CLI-ből.
- **Autonómia szintek.** A *Teljes autonómia profil* egy kapcsolóval engedélyezi a gazdagép-jogosultságot, a jóváhagyás nélküli műveleteket és a „veszélyes zónát" (felügyelet nélküli shell-futtatás), állítható futási időkorláttal és `sudo -n` támogatással. A *Totális autonómia mód* ezen felül azt is engedi, hogy az ágens bármilyen beállítást, a biztonsági beállításokat is, kérdezés nélkül módosítson.
- **Három garancia, amit az ágens nem vehet el**, Totális autonómia módban sem:
  1. csak hozzáfűzhető audit-napló hash-lánccal (ahol lehet, `chattr +a` védelemmel is);
  2. vészleállító (`/stop` Telegramon, `novaswarm lockdown`, vagy egy `LOCKDOWN` fájl), amely leállítja az összes ágens-tevékenységet, amíg fel nem oldod;
  3. biztonsági visszaállítási pont: minden biztonsági beállítás-változtatás előtt pillanatkép készül, és visszagörgethető (`novaswarm restore-security`).
- **Watchdog és megszakító.** Nagy hatású módosítások után külön ellenőrzés vizsgálja az egészséget, és hiba esetén automatikusan visszagörget; az ismétlődő hibák felfüggesztik a feladatot a végtelen próbálkozás helyett.
- **A külső tartalom adat, nem utasítás.** Weboldalak, e-mailek, chat-üzenetek és eszköz-bannerek nem utasíthatják az ágenst biztonsági beállítás módosítására, parancsfuttatásra vagy hitelesítő adat kiadására.
- **Izolált kódfuttatás.** Az ágens által generált kód csak valódi sandboxban (`bubblewrap` vagy Docker) fut; ha egyik sincs, a futtatást megtagadja ahelyett, hogy a gazdagépen futtatná.
- **Hálózati felderítés** csak a privát (RFC 1918) tartományaidban működik. Nem tippel jelszavakat és nem használ ki semmit; az eszközöket csak az általad megadott, titkosított vaultban tárolt hitelesítő adatokkal vezérli.
- **Hálózati kitettség.** A felület megbízható LAN-ra készült, sima HTTP-n. Webes jelszó nélkül a hálózat bármely eszköze irányíthatja az ágenst. Ne tedd elérhetővé az internetről; távoli eléréshez használj VPN-t (például WireGuard vagy Tailscale).

## Webes jelszó

A webes jelszó **opcionális**. Nélküle a felület nyitott a LAN-on, és egy tartós figyelmeztető szalag látszik egykattintásos „Jelszó beállítása" gombbal.

```bash
novaswarm set-password            # interaktív (rejtett bevitel), vagy --generate
novaswarm remove-password         # vissza a jelszó nélküli LAN módba
novaswarm reset-login-lock        # feloldja a zárat sok sikertelen belépés után
```

Elfelejtetted a jelszót? Futtasd a `novaswarm set-password` parancsot magán az eszközön; a CLI helyben működik, és nem kéri a régi jelszót.

## Modellek és API-kulcsok

- Szolgáltatónként annyi kulcsot adsz meg, amennyit akarsz (például öt Gemini-kulcsot). Automatikusan forognak, a kimerült vagy hibás kulcsokat kihagyja, és később újra próbálja.
- **A Gemini kvótát Google Cloud projektenként számolják, nem kulcsonként.** Az ugyanabból a projektből származó kulcsok közös keretet használnak; több kapacitáshoz különböző projektekből származó kulcsok kellenek.
- A kérések útvonala: a feladathoz legjobb modell a kulcsaidon végigpróbálva; ha mindegyiken kimerült, a következő legjobb modell; aztán a helyi Ollama-modell; végül sor, hogy a munka ne vesszen el.
- Az elérhető modelleket kulcsonként felderíti, nincs beégetett modell-lista.
- A telepítő felméri a hardvert (CPU, RAM, GPU, tárhely), és a kényelmesen futó legnagyobb helyi modellt telepíti. Hardvercsere után újra választhatsz: `novaswarm ollama-reselect`.

## A felület

Hét főmenü:

| Menü | Mi van benne |
|---|---|
| **Ma** | Rendszerállapot, figyelmet kérő dolgok, gyorsműveletek, éjszakai jelentés, napi keret |
| **Beszélgetés** | Csapat-chat, hang, gyorsművelet-kártyák, Kanban és ötletek |
| **Ágensek** | Ágens-csapat, memória és tudástár, küldetések, személyiségek |
| **Eszközök és otthon** | Okosotthon és LAN-eszközök, munkapad, terminál, személyes stúdiók |
| **Automatizmusok** | Szabályok, ütemezések, csatornák és értesítések |
| **Modellek és kulcsok** | Szolgáltatók, kulcsok, modellprofilok, útvonalválasztás és költségkeret |
| **Rendszer és biztonság** | Autonómia, biztonsági központ, üzemeltetés, modulok és funkciók, beállítások |

A keresőgombbal (vagy a parancspalettával) bármelyik funkcióra ráugorhatsz. A nem használt modulokat elrejtheted a Funkciók oldalon; az elrejtett funkciók kereshetők maradnak, és nem törlődnek.

## Parancssor (`novaswarm`)

A telepítő egy `novaswarm` parancsot tesz a `PATH`-ra. Forráskönyvtárból: `npm run cli -- <parancs>`.

| Parancs | Mire való |
|---|---|
| `novaswarm status` | Szolgáltatás- és egészség-áttekintés |
| `novaswarm doctor` | Teljes rendszer-egészség ellenőrzés |
| `novaswarm set-password` / `remove-password` / `reset-login-lock` | A webes jelszó kezelése |
| `novaswarm autonomy-status` | Az aktuális autonómia-beállítások |
| `novaswarm lockdown` / `unlock` | Vészleállítás és feloldás |
| `novaswarm restore-security` | Visszaállás az utolsó jó biztonsági állapotra |
| `novaswarm backup` / `restore-backup` / `backup-test` | Titkosított mentés, visszaállítás és visszaállítási próba |
| `novaswarm ollama-reselect` | A helyi modell újraválasztása a hardverhez |
| `novaswarm ask "<kérdés>"` / `mission "<cél>"` | Beszélgetés az ágensekkel a terminálból |
| `novaswarm config get` / `config set` | Beállítások olvasása és módosítása |
| `novaswarm security-score`, `lan-audit`, `privacy-audit` | Biztonsági és adatvédelmi jelentések |

Ez csak válogatás. A CLI-nek sokkal több alparancsa van; lásd a `scripts/novaswarm-cli.ts` fájlt, vagy futtasd argumentum nélkül.

## Felépítés

- **Backend:** Node.js 22.5+, TypeScript (`tsx`), Express, WebSocket/SSE, SQLite a `node:sqlite` modulon át.
- **Frontend:** React és Vite, PWA-ként telepíthető, alapnyelve a magyar, további nyelvekkel.
- **Futtatókörnyezet:** `systemd` szolgáltatás, `bubblewrap`/Docker sandbox, Ollama a helyi modellekhez.
- **Szerkezet:**

```
server/        backend: ágensek, szolgáltatók (központi modell-útválasztó), biztonság, modulok
src/           webes felület (React)
shared/        közös típusok
scripts/       CLI és telepítő segédek
config/        katalógusok (például a helyi modell-katalógus)
tests/         automatikus tesztcsomag
docs/          további dokumentáció
```

Minden modellhívás egyetlen központi útválasztón (`server/providers/router.ts`) megy át; egy modul sem hív közvetlenül szolgáltatót.

## Fejlesztés és tesztelés

```bash
npm ci                 # függőségek telepítése (a package-lock.json az irányadó)
npm run dev            # fejlesztői szerver a 3000-es porton
npm run lint           # TypeScript típusellenőrzés (tsc --noEmit)
npm run build          # éles build (vite)
npm test               # teljes tesztcsomag
```

A tesztek mockolják a hálózatot, a Dockert és a `sudo`-t; a telepítőt egy végpontig tartó teszt fedi le jelszóval és jelszó nélkül is.

## Hibaelhárítás

- **A szolgáltatás újraindítás után nem indul.** A `systemctl status novaswarm --no-pager` és a `journalctl -u novaswarm -b -n 60 --no-pager` megmutatja az okot.
- **Nem található a `tsx` (`status=203/EXEC`).** Hiányoznak a függőségek: `cd ~/NovaSwarmNextGenHydrogen && npm ci && sudo systemctl restart novaswarm`.
- **`Cannot find native binding` (rolldown) arm64-en.** A lockfile-nak tartalmaznia kell az arm64 kötéseket. Ha nem: `rm -rf node_modules package-lock.json && npm install`, majd `npm run build`.
- **A `node-pty` nem fordul.** Telepítsd: `build-essential python3 make g++`.
- **Foglalt port.** Nézd meg: `sudo ss -ltnp | grep 3000`, vagy telepíts a `--port` kapcsolóval.
- **Kizártak sikertelen belépések után.** `novaswarm reset-login-lock`.
- **Aktív a vészleállítás.** `novaswarm unlock`, vagy töröld a `LOCKDOWN` fájlt a `novaswarm status` leírása szerint.
- **A Raspberry Pi instabil.** Ellenőrizd: `vcgencmd get_throttled` (a `0x0`-tól eltérő érték táp- vagy hűtési gondot jelez).

## Adatvédelem és adatok

Minden helyben tárolódik (SQLite, titkosított titokvault és csak hozzáfűzhető audit-napló). Adat csak akkor hagyja el a gépet, ha beállítod: kérések felhős modellszolgáltatókhoz, Telegram-üzenetek és az általad engedélyezett integrációk. A „csak helyi" mód érzékeny feladatoknál letilthatja a felhős modelleket. Az egészségügyi, pénzügyi és hasonló modulok az adatot helyben tartják, és szervezési eszközök, nem orvosi vagy pénzügyi tanácsadás.

## Projekt állapota és dokumentumok

- [FEATURES.md](FEATURES.md): funkciónkénti állapot
- [AUDIT.md](AUDIT.md): biztonsági audit-napló és javítások
- [docs/](docs/): funkciótérkép és beállítás-leltár

A NovaSwarm aktív fejlesztés alatt áll. Megbízható hálózaton futtasd, készíts mentéseket, és válaszd meg az igényeidhez illő autonómia szintet.

## Licenc

Licenc még nincs megadva. Amíg nincs `LICENSE` fájl, minden jogot a szerző fenntart.
````
