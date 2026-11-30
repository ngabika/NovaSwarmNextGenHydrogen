# NovaSwarm

**NovaSwarm** egy **100%-ban autonóm**, önfejlesztő személyi AI-ágens raj (Swarm), OpenAI-kompatibilis AI Gateway, univerzális DevOps & Adat Munkapad, hibrid Második Agy tudástár, privát hálózati/fürt (Cluster) menedzser és teljes Linux/Raspberry Pi rendszerműveleti operációs rendszer — helyi LAN hálózati Web UI-ra és távoli Telegram vezérlésre optimalizálva.

**Hivatalos GitHub repository:** https://github.com/ngabika/NovaSwarmNextGenHydrogen

---

### Alapértelmezett Biztonságos Működés (Secure-by-Default)

Az alkalmazás alapértelmezett állapota biztonságos konfigurációval indul, hogy se helyi hálózaton, se Telegramon ne nyíljon ki akaratlanul parancsfuttatás vagy adminisztráció:
- `webAuthEnabled: true` — a hálózati (LAN) hozzáféréshez jelszavas vagy session cookie-s belépés szükséges. Lokális (`127.0.0.1`) első indításkor egy kattintással beállítható a mester jelszó.
- `hostPermissionsGranted: false` — gazdagép parancsfuttatás és fájlműveletek alapból letiltva, csak kifejezett operátori engedéllyel kapcsolhatók be.
- `fullAutonomousMode: false` — destruktív rendszerparancsok (csomagtörlés, `rm -rf`, tűzfal, partíció, `curl|sh`) jóváhagyást kérnek.
- `guardrailsEnabled: true` — kimeneti titokmaszkolás és prompt-injection védelem aktív.
- `channelPairingRequired: true` — Telegram bot alapból **fail-closed** (`telegramAllowedChatIds` vagy `telegramChatId` nélkül minden üzenetet elutasít).
- `supervisorStrictness: 'balanced'` — szigorúbb ellenőrzés, `nightShiftEnabled: false` és `autonomousKanbanWorkerEnabled: false` alapértelmezéssel.

### „Teljes autonómia” Profil, Időkorlátok és Sudo (`NOPASSWD`)

A Web UI **Beállítások** oldalán található 1-kattintásos **„Teljes autonómia” profil** operátori jelszó és figyelmeztető megerősítés után együtt kapcsolja be a gazdagép-jogosultságot, a teljes autonóm módot és a parancsfuttatási jóváhagyásmentességet (kikapcsoláskor pedig visszaállítja a korábbi kapcsolóállapotokat). A profil mellett is aktív marad a Telegram chat-ID engedélylista, a webes belépési jelszó, a `/stop` vészleállító (amely azonnali `SIGKILL`-lel lelövi a futó host folyamatfát) és az ágens vezérlősík-tiltás.

- **Konfigurálható `exec` időkorlátok:** `execTimeoutSeconds` (5–3600 mp, alap `12`) rövid parancsokhoz, valamint `longExecTimeoutSeconds` (30–7200 mp, alap `600`) hosszú telepítésekhez (`apt`, `npm`, `vite build`, OS frissítés).
- **Jelszó nélküli `sudo` (`NOPASSWD`) a Raspberry Pi-n:** A háttérfolyamat nem interactive módban (`sudo -n`) fut, és induláskor + Telegram `/sudo` paranccsal + a **Rendszer & Költöztetés** oldalon ellenőrzi a jogosultságot. Beállítása a gazdagépen:
  ```bash
  sudo visudo -f /etc/sudoers.d/novaswarm
  # Add hozzá:
  <felhasználónév> ALL=(ALL) NOPASSWD:ALL
  ```
- **Napi automatikus Phoenix mentés:** Teljes autonómiában a rendszer naponta automatikus Phoenix pillanatképet készít, és figyelmeztet, ha a legutóbbi mentés 24 óránál régebbi.

### „Totális autonómia” Mód & 3 Sérthetetlen Garancia

A **Beállítások** piros „Totális autonómia” kártyájával és a dedikált **Autonómia központ** nézettel kapcsolható be a teljes önálló működés (cél -> terv -> végrehajtás -> verifikáció -> reflexió ciklus, beállítás-adminisztráció, belső világmodell, memória-higiénia, heti önértékelő benchmark és kereshető döntési napló). A tulajdonosi szabadság mellett **3 sérthetetlen garancia** aktív:
1. **Hamisításbiztos append-only audit-lánc + napi Telegram anchor:** Az ágensek nem törölhetik és nem vághatják meg az auditnaplót; a HMAC-SHA256 fej-hash naponta Telegramra rögzíthető.
2. **Többcsatornás vészleállítás (`/stop` LOCKDOWN):** Aktiválható Telegramról (`/stop`), CLI-ből (`lockdown`), Web UI-ból vagy zárfájllal (`/etc/novaswarm/LOCKDOWN`). Feloldani kizárólag a hitelesített tulajdonosi jelszóval lehet.
3. **Automatikus biztonsági visszaállítási pontok + Security Watchdog:** Kockázatos/beállítás-módosítás előtt automatikus pillanatkép készül, és a 15 mp-es `/healthz` próba hibája esetén automatikusan visszaáll.

- **Öngyógyító üzemmódok & Külső védelem:** Napi felhő keret elérésekor automata átállás helyi Ollamára; 3 hiba után feladat Circuit Breaker nyit; minden külső szöveg `[NEM MEGBÍZHATÓ KÜLSŐ TARTALOM]` jelölést kap, és a Kritikus Felülvizsgáló blokkolja a külső tartalomból érkező `settings_admin` / injekciós kísérleteket.
- **Hálózati Felderítés (RFC1918) & 12-Adapteres Eszközvezérlő:** Kizárólag privát LAN IP-kre szkennel, 12 beépített adapterrel (Proxmox, TrueNAS, Synology, SSH Linux/Pi, Router/UniFi/OpenWrt/MikroTik, Hue, Tasmota, Shelly, MQTT, Home Assistant, Docker API, Systemd). Eszközjelszót soha nem találgat — hiányzó adathoz belépési kártyát hoz létre, a végrehajtásokat pedig visszavonási naplóval követi.
- **Telegram parancsok:** `/stop [ok]`, `/visszaallit [n]`, `/autonomia`, `/eszkozok`.

---

## Moduláris Felépítés (Mag + Opcionális Modulok)

A NovaSwarm funkcionalitása két rétegre oszlik:

1. **Mag (Core):**
   - **Központi, feladat-alapú AI Router (`server/providers/router.ts`):** Egyetlen belépési pont minden felhő és helyi hívásra; többkulcsos széf tömeges bevitellel és Google Cloud `projectId` tudatosítással, kulcsonkénti 24 órás modellfelderítéssel (`keyModelMatrix`), terheléselosztással (80% RPM/TPM előreváltás + párhuzamossági szemafór), `Modell -> Kulcs1..N -> Modell2 -> Helyi Ollama (degradált mód + szigorú verifikáció) -> Várólista` lánccal és Telegram `/kulcsok` paranccsal.
   - **Hardver-érzékeny Helyi Ollama Csomag (`config/ollama-models.json` + `ollamaSelector.ts`):** Automatikusan felméri a CPU (AVX2/NEON), RAM, swap/zram, GPU VRAM és szabad lemez/SD állapotot; kizárja a látás-modelleket (`moondream`, `llama3.2-vision:11b`) a fő/gyors/kód/beágyazó szerepekből (`visionModel` külön mezőbe kerül), külön optimalizál Raspberry Pi (2–3 GB -> `qwen2.5:1.5b`), asztali CPU és GPU profilokra, offline módban késlelteti a letöltést, és méri a valós `tok/s` sebességet.
   - **Önfejlesztő Skill Store & Heti Önértékelő Benchmark (`skills/loader.ts`, `autonomyOrchestrator.ts`):** Sandboxolt skill-futtatás, `whenToUse`/`tags`/verziózás, automatikus leminősítés ismételt hibánál, JSON export/import, valamint heti benchmark hiba-/modell-/kulcs-bontással és jóváhagyáshoz kötött routing-ajánlásokkal.
   - **MCP Tool Discovery & Jóváhagyási Kapu (`mcp/manager.ts`):** Szerveroldali forrás- és kockázatszámítás, `config/mcp-catalog.json` helyi katalógus, engedélylistás (`mcpWhitelistedCatalogSources`, `mcpWhitelistedStdioCommands`, `mcpWhitelistedHttpHosts`) szűrés, SHA-256 `approvedCommandHash` futtatáskori védelem és kötelező tulajdonosi jóváhagyás (`McpPendingInstall`) Totális autonómiában is.
   - Raj Chat (SSE streaming, elágaztatás, visszatekerés, Red-Team elemző, **mikrofon diktálás `/api/media/transcribe` fallbackkal**) + OpenAI-kompatibilis `/v1/*` proxy
   - Memória & Tudástár (`novaswarm.sqlite` WAL + FTS5, Obsidian Vault, rétegzett hot/warm/cold memória)
   - Hitelesítés, `.secrets.vault.json` (`.secrets.key` + scrypt + AES-256-GCM), HMAC-SHA256 audit-lánc, Telegram csatorna-engedélylista, **külső AES-256-GCM titkosított mentés (USB/SSH/S3)** és **VAPID Mobil Web Push**

#### MCP Szerverek Telepítési Szabályai, Engedélylisták és Katalógus Formátum

- **Mikor települ automatikusan (`mcpAutoDiscoverEnabled: true`):** kizárólag akkor, ha **mindhárom** feltétel teljesül:
  1. **Megbízható forrás:** a katalógus kizárólag a szerveroldali helyi fájlból (`local_catalog`, azaz `config/mcp-catalog.json` / `mcpCatalogPath`) érkezik, **vagy** az átirányítás utáni tényleges URL pontosan/útvonal-határra illeszkedik a `settings.mcpWhitelistedCatalogSources` listán (origin `/` wildcard, `@` userinfo, `#`, `\`, `%2e`/`%2f`/`%5c` tiltott; a kérésből érkező `sourceOrigin` mező figyelmen kívül marad, az inline `catalogItems` forrása mindig `inline_untrusted`).
  2. **Szerver által számolt `low` kockázat:** az elem saját `riskLevel`/`requestedPermissions` mezője csak szigoríthat, enyhíteni nem. `stdio` transzportnál a shell/interpreter parancsok (`sh`, `bash`, `node`, `python*`, `npx`, `uvx`, `deno`, `bun`, `perl`, `ruby`, `php`, `pwsh`, stb.), a shell metakarakterek és a `-c`/`-e`/`--eval`/`--exec` kapcsolók automatikusan `high` kockázatra + `host_exec` jogosultságra emelik a jelöltet.
  3. **Engedélylistás célpont:** `stdio` esetén a parancs szerepel a `settings.mcpWhitelistedStdioCommands` listában, `http` esetén a host (vagy `host:port`) szerepel a `settings.mcpWhitelistedHttpHosts` listában és átmegy az SSRF védelmen.
- **Mikor kötelező a tulajdonosi jóváhagyás (`McpPendingInstall`):** minden egyéb esetben (inline/ismeretlen forrás, `medium`/`high` kockázat, engedélylistán kívüli parancs vagy HTTP host, illetve `mcpAutoDiscoverEnabled: false`) a felfedezés és a veszélyes kézi regisztráció (`POST /api/mcp` -> `HTTP 202 requiresApproval`) függő jóváhagyási sorba kerül **még Totális autonómia módban is**. A jóváhagyott `stdio` parancsokról és argumentumokról SHA-256 `approvedCommandHash` készül, amelyet minden `test`, `tools/list` és `tools/call` előtt `timingSafeEqual` ellenőriz; módosítás esetén a végrehajtás azonnal blokkolódik.
- **Engedélylisták beállítása (Web UI -> Beállítások vagy `PATCH /api/settings`):**
  - `mcpAutoDiscoverEnabled`: automatikus felderítés engedélyezése (alap: `false`)
  - `mcpCatalogPath`: helyi katalógus fájl útvonala (alap: `config/mcp-catalog.json`)
  - `mcpCatalogUrl`: opcionális külső katalógus URL
  - `mcpWhitelistedCatalogSources`: megbízható külső katalógus URL-ek pontos útvonallal (pl. `https://trusted.internal/mcp/catalog.json`)
  - `mcpWhitelistedStdioCommands`: engedélyezett `stdio` parancs-binárisok (pl. `mcp-server-sqlite`)
  - `mcpWhitelistedHttpHosts`: engedélyezett HTTP MCP hostok (pl. `192.168.1.50`, `mcp.internal:8080`)
- **`config/mcp-catalog.json` bejegyzés formátum:**
  ```json
  {
    "version": 1,
    "items": [
      {
        "name": "Local SQLite Analytics MCP",
        "description": "Írásvédett helyi SQLite lekérdezés",
        "endpointUrl": "http://192.168.1.50:8090/mcp",
        "transport": "http",
        "authType": "none",
        "kind": "mcp",
        "capabilities": ["sqlite", "analytics", "read"],
        "requestedPermissions": ["db:read"],
        "riskLevel": "low",
        "estimatedCostNote": "Ingyenes (helyi LAN)"
      }
    ]
  }
  ```
  *(Stdio bejegyzésnél add meg a `"transport": "stdio"`, `"command": "<bináris>"`, `"args": [...]` és `"endpointUrl": "stdio://<bináris>"` mezőket — a biztonságos `stdio` parancsok és az engedélylisták szabálya szerint.)*
2. **Opcionális Modulok (Beállításokban vagy menüből kapcsolhatók):**
   - **Munkapad & Fejlesztés:** Mélykutatás, Prompt Aréna, SQL böngésző, Diff, DevOps CVE/Regex/Docker/OpenAPI, Data Wrangler & QR/SVG eszközök
   - **Életvitel & Automatizálás:** Munkafolyamatok, **Természetes nyelvű „ha ... akkor” szabálymotor (`dryRun` + óránkénti futási korlát)**, Webhookok, Naptár/Email tudatosság (alapértelmezés szerint **csak olvasható**, `emailCalendarWriteEnabled: false`), RSS hírek, Okosotthon (**szobatérkép + szokástanulás**), Költségvetés, Csomagkövető, Kamra & Okmányszéf
   - **Rendszer & Költöztetés (Opt-in):** PTY terminál, kernel/bwrap homokozó, Docker/systemd kezelő, Pi GPIO/I2C/kamera/CUPS, LAN szkenner, SSH 1-kattintásos költöztető, Multi-Node Fürt, **Költség & CPU Energia (Watt/kWh) Monitor**, és **Reggeli Éjszakai Műszak jelentés („Mit csinált az éjjel”) 1-kattintásos visszavonással**

*(Megjegyzés: a B3–B8 laborok egyes speciálisabb eszközei sablon-/számológép alapú vagy helyi parancssori segédeszközök — lásd részletesen az `AUDIT.md` funkció-mátrixát.)*

---

## Főbb Nézetek

### 1. Napi munka
- **Áttekintő**: Rendszerállapot, időjárás, költség-becslés, **„Mit csinált az éjjel” reggeli jelentés (1-kattintásos rollbackkel)**, közelgő teendők és gyorsindítók.
- **Csapat Chat**: Valós idejű AI beszélgetés több ágenssel, megállítással, válasz-ellenőrzéssel (Red-Team), előzmény-visszatekeréssel és **hangdiktálással**.
- **Munkapad**: Kutatás, kód-összehasonlítás, API tesztelő, adatszerkesztő, dokumentum-közjegyző és QR/diagram generátor.
- **Terminál**: Böngészőből elérhető valódi Linux parancssor (csak gazdagép-engedéllyel).

### 2. Tudás & AI
- **Ágensek & Csapat**: AI szerepek, hierarchia, automatikus küldetések, Éjszakai Műszak és Kanban tábla.
- **Memória & Tudástár**: Tartós jegyzetek, SQLite FTS5 kereső, éjszakai memória-rendszerezés és Obsidian integráció.
- **AI Modellek & Költség**: Modellválasztó, költségkeret és havi előrejelzés.
- **Képességek & Eszközök**: MCP szerverek (helyi/külső katalógus jóváhagyási sorral, megbízhatósági jelvényekkel), önfejlesztő sandboxolt skillek (keresés, statisztika, JSON export/import), mini-app építő és tudásstúdió.

### 3. Mindennapok & Otthon
- **Életvitel & Automatizálás**: Szabályok, naptár/email **csak olvasható alapvédelemmel és ütközés-tudatossággal**, RSS hírek, okosotthon, kamra, kiadások, utazási csomaglista és okmányszéf.

### 4. Rendszer
- **Rendszer & Költöztetés**: Hardver-adaptív optimalizálás, 1-kattintásos SSH költöztető új gépre, Phoenix biztonsági mentés, LAN eszközök és fürt.
- **Autonómia központ**: A 3 sérthetetlen garancia élő állapota, LOCKDOWN vészleállítás/feloldás, Watchdog próba, felhő keret + Circuit Breaker, célciklus, **heti önértékelő benchmark + routing ajánlások**, **természetes nyelvű szabálymotor (`dryRun`)**, **Költség & Energia Monitor (SVG grafikonokkal)**, RFC1918 LAN felderítés, **Okosotthon szobatérkép & szokástanulás**, 12-adapteres eszközvezérlő, biztonsági visszaállítási pontok, világmodell és kereshető döntési napló.
- **Beállítások**: Belépési jelszó, Telegram csatorna, API kulcsok széfje, „Totális autonómia” piros kártya, külső titkosított mentés (USB/SSH/S3), **`emailCalendarWriteEnabled` / `webPushEnabled` / `voiceControlEnabled` / MCP whitelist kapcsolók**, vészleállító és modulok engedélyezése.

---

## Követelmények (Linux / Raspberry Pi ARM64)

- Debian 12/13 (Trixie), Ubuntu 22.04+, Fedora vagy Arch Linux (`x86_64` vagy `aarch64` / Raspberry Pi)
- **Node.js 22.5+** (kötelező a beépített `node:sqlite` modul miatt; az `install.sh` automatikusan telepíti a Node.js 22 LTS-t, ha régebbi van fent)
- `git`, `curl`, `build-essential` (`python3`, `make`, `g++` a `node-pty` fordításhoz)
- Opcionális csomagok: `bubblewrap`, `espeak-ng`, `ollama`, `chromium`, `sqlite3`

---

## Telepítés Parancssorból (Opcionális Jelszó / Helyi LAN HTTP)

```bash
git clone https://github.com/ngabika/NovaSwarmNextGenHydrogen.git
cd NovaSwarmNextGenHydrogen
chmod +x install.sh update.sh uninstall.sh scripts/check-hygiene.sh
./install.sh
```

A `install.sh` **zéró kézi lépéses**, és támogatja mind a védett jelszavas, mind a kényelmes **jelszó nélküli helyi hálózati (LAN HTTP)** módot:
- **Alapértelmezett kérdés:** `Webes jelszó (Enter = nincs jelszó, a LAN-on bárki elérheti a felületet; később bármikor beállítható)` — Enter megnyomásával vagy nem-interaktív futásnál (`--non-interactive`) jelszó nélkül indul (`webAuthEnabled: false`, `onboardingCompleted: true`), és a felület tetején megjelenik egy elrejthető (7 napos szundi), egykattintásos **"Jelszó beállítása"** figyelmeztető szalag.
- **Telepítő kapcsolók:**
  - `./install.sh --no-password` — explicit jelszó nélküli LAN mód (bárki elérheti a helyi hálózaton).
  - `./install.sh --password "<min12>"` — saját jelszó (speciális karakterekkel is: `$`, `` ` ``, `"`, `'`, `\`, szóköz, ékezetek).
  - `./install.sh --generate-password` — erős véletlen jelszó generálása és egyszeri kiírása.
- Telepítés végén az installer leállítja az esetleges régi szolgáltatást, `npm ci` + `npm run build` után `RUN_USER` alatt beállítja a konfigurációt (`scripts/install-configure.ts`), beállítja a `/etc/sudoers.d/novaswarm` fájlt (`visudo -cf`), védi a hamisításbiztos `audit-chain.jsonl` naplót (`chattr +a`, ha a fájlrendszer támogatja), és **csak akkor zár sikeresen, ha az élő `/healthz` + HTTP Auth/API E2E próba is zöld lett**.

### Telepítő (`install.sh`) vs. Kézi Indítás (`npm run dev`) Alapértelmezések

| Beállítás / Mód | `install.sh` (Telepítő) | Kézi Indítás (`npm run dev` / friss állapot) |
|---|---|---|
| **Webes jelszó** | Opcionális (Enter/`--no-password`: jelszó nélkül indul; `--password`/`--generate-password`: `webAuthEnabled: true`) | `webAuthEnabled: true` (első indításkor setup-kódos onboarding varázsló) |
| **Onboarding** | Automatikusan lezárva (`onboardingCompleted: true`) | Végigvezetett 6-lépéses telepítővarázsló |
| **Teljes & Totális autonómia** | Automatikusan bekapcsolva (a 3 sérthetetlen garanciával + napi Phoenix mentéssel) | Kikapcsolva (`false`) — a Beállításokban kapcsolható be |
| **Hardveres Ollama csomag** | Automatikus mély hardverprofil + letöltés + `tok/s` benchmark | Igény esetén a Modellek nézetből vagy `novaswarm ollama-reselect` |
| **Systemd & `sudo NOPASSWD`** | Automatikusan konfigurálva és önellenőrizve | Kézzel vagy CLI-vel ellenőrizendő (`/api/system/sudo-check`) |

### Tiszta újratelepítés (a jelenlegi felhasználó saját mappájába)

```bash
sudo systemctl stop novaswarm 2>/dev/null || true
sudo systemctl disable novaswarm 2>/dev/null || true
sudo rm -f /etc/systemd/system/novaswarm.service
sudo systemctl daemon-reload
pkill -f "NovaSwarmNextGenHydrogen" 2>/dev/null || true
cd "$HOME" && rm -rf "$HOME/NovaSwarmNextGenHydrogen" && git clone https://github.com/ngabika/NovaSwarmNextGenHydrogen.git && cd NovaSwarmNextGenHydrogen && chmod +x install.sh update.sh uninstall.sh scripts/check-hygiene.sh && ./install.sh
```

Telepítés után nyisd meg böngészőből (helyi LAN sima HTTP):
- Lokálisan: `http://localhost:3000`
- Helyi hálózatról (LAN): `http://<SZERVER-IP>:3000`

---

## Jelszó beállítása, törlése, elfelejtett jelszó (Helyi CLI Helyreállítás)

A szerveren közvetlenül (SSH / terminál) elérhető `novaswarm` CLI azonnali jelszó- és zárkezelést ad — a futó webszerver újraindítás nélkül azonnal átveszi a változásokat:

```bash
# Új jelszó beállítása (interaktívan, rejtett bevitellel) vagy véletlen jelszó generálása:
novaswarm set-password
novaswarm set-password --generate
novaswarm set-password --password "UjErosJelszo!2026"

# Webes jelszó eltávolítása (visszaállás jelszó nélküli LAN módba):
novaswarm remove-password

# Elfelejtett jelszó miatti 429-es IP-zár feloldása:
novaswarm reset-login-lock
```
*(Ha a globális `novaswarm` parancs nincs telepítve, használd a projekt mappájából: `npm run cli -- <parancs>`.)*

---

## Hibaelhárítás

- **Hiányzik a `tsx` (`HIBA: hiányzik a tsx — futtasd: cd ... && npm ci`):** Valószínűleg törlődött a `node_modules/` (pl. `uninstall.sh` futtatásakor). Lépj be a könyvtárba és futtasd: `npm ci && npm run build && sudo systemctl restart novaswarm`.
- **„Félbehagyott telepítés / `NO_PASSWORD_CONFIGURED`” üzenet belépéskor:** A `webAuthEnabled: true`, de nincs mentett jelszó-hash (pl. félbeszakadt telepítés miatt). Helyreállítás terminálból: futtasd a `novaswarm set-password --generate` parancsot (vagy `novaswarm remove-password`-ot jelszó nélküli LAN módhoz).
- **Web Push vagy Mikrofon nem működik sima HTTP LAN címen (`http://192.168.x.x:3000`):** A böngészők biztonsági házirendje (`Secure Context`) a **Web Push API-t** és a **mikrofon/hangdiktálást** távoli IP-címen csak **HTTPS** vagy **`localhost`** alatt engedélyezi (sima HTTP LAN-on a böngésző blokkolja őket). A NovaSwarm **szándékosan megőrzi a sima HTTP LAN működést** (nem erőltet HTTPS-t); távoli Web Pushhoz vagy mikrofonhoz használj **Tailscale HTTPS**-t (`tailscale serve https / http://127.0.0.1:3000`) vagy **SSH port-továbbítást** (`ssh -L 3000:127.0.0.1:3000 user@szerver` -> böngészőben `http://localhost:3000`), illetve értesítésekhez a beépített Telegram csatornát.
- **Web UI nem nyílik meg frissítés után:** Ellenőrizd a naplót (`journalctl -u novaswarm -n 80 --no-pager`) és győződj meg róla, hogy nincs aktív `/etc/novaswarm/LOCKDOWN` vészleállási zárfájl.
- **`audit-chain.jsonl` `chattr +a` figyelmeztetés:** Ha a fájlrendszer (pl. `vfat`/egyes overlay FS) nem támogatja az append-only kernel attribútumot, a kulcsolt HMAC-SHA256 hash-lánc (`GET /api/audit/chain-verify`) és az ágenses módosítási tiltás attól függetlenül teljes értékűen véd. Ha `chattr +a` aktív és jogosulatlanul szeretnél karbantartást/rotálást végezni: `sudo chattr -a audit-chain.jsonl`.
- **Eltávolítás adatok/node_modules megtartásával:** `./uninstall.sh --service-only` csak a systemd szolgáltatást és a globális parancsot szedi le, a `node_modules` és `dist` mappák megmaradnak.

---

## Fejlesztés, CLI és Tesztelés

```bash
# Függőségek telepítése (egységesen npm + package-lock.json)
npm ci

# Fejlesztői szerver indítása (3000-es port)
npm run dev

# Típusellenőrzés, build és repo higiénia
npm run lint && npm run build && bash scripts/check-hygiene.sh

# Teljes egységteszt-csomag futtatása
npm test

# Terminál CLI használata
npm run cli -- status
npm run cli -- doctor
npm run cli -- set-password --generate
npm run cli -- remove-password --yes
npm run cli -- reset-login-lock
npm run cli -- ollama-reselect
npm run cli -- mission "Elemezd a rendszer terhelését"
npm run cli -- autonomy-status
npm run cli -- lockdown "Kézi vészleállítás"
npm run cli -- unlock
npm run cli -- restore-security 1
npm run cli -- restore-backup ./backups/novaswarm-backup.enc --password "<széf-jelszó>"
```

