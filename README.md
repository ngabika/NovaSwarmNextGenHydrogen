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

## A felület felépítése

A Web UI felépítése **7 logikus főmenüre** egyszerűsödött úgy, hogy egyetlen korábbi képesség vagy beállítás sem tűnt el (`src/featureManifest.ts`: **327** bejegyzett funkció, max. **3** kattintásos mélységgel):

1. **Ma (`overview`):** Rendszerállapot 5-elemes csík (*Szolgáltatás*, *Helyi Ollama*, *Kulcsok és Modellek*, *Tárhely*, *Hőmérséklet*), *Mi kér figyelmet* prioritási kártya, átrendezhető *Gyors műveletek*, Autonómia összegző + `/stop` Vészleállító, *Legutóbbi tevékenységek*, Reggeli éjszakai jelentés és AI Költségkeret.
2. **Beszélgetés (`swarm`):** Több-ágens Swarm chat, hangdiktálás, **3 élő gyors műveleti kártya** a szövegdoboz felett (*Kulcsok és Kvóta*, *Okosotthon / LAN*, *Reggeli Állapot / Doktor*), valamint jobb oldali *Kanban*, *Ötletláda* és *Artifaktok* fiók.
3. **Ágensek:**
   - *Ágensek & Szervezet:* AI szerepkörök, láncmodellek, benchmarkok, személyiségek, valamint az **Ágens-intelligencia & Tervezés** (célfák, önreflexió, bizonytalanság, időbecslés, post-mortem, Eisenhower, kontextus-csomagoló, A/B tervek, „Kérdezz, ha kell” és átadási napló).
   - *Memória & Tudástár:* Tartós jegyzetek, SQLite FTS5 kereső, éjszakai álmodás, lokális RAG, Obsidian Wiki és *Tudásközpont & Q&A*.
4. **Eszközök és otthon:**
   - *Munkapad:* Küldetések, saját eszközök, mélykutatás, API/SQL böngésző, kód-diff, tanulókártyák, modell-aréna, fejlesztői ellenőrzők (Röntgen/CVE/Regex/Docker/SEO), adat/QR/SVG eszközök és mini-app/mock/vita stúdió.
   - *Okosotthon & Személyes:* Home Assistant/MQTT szobatérkép, szokások és Pomodoro, kiadások, napló, listák, névjegyek, csomagkövető és okmányszéf.
   - *Terminál:* Valós interaktív PTY Linux parancssor (gazdagép-engedéllyel).
5. **Automatizmusok:**
   - *Automatizmusok & Csatornák:* Munkafolyamatok, webhookok, RSS, e-mail (alapból csak olvasható védelemmel), naptár, GitHub figyelő, webfigyelő, valamint a **Szabálystúdió & 50 Sablon** (`AND/OR/NOT`, napkelte/ünnepnap, HMAC webhookok, 7 napos szimuláció, egészségdiagnosztika).
   - *Életvitel & Rutinok:* Üzemmódok, időzítők, gyógyszer-emlékeztetők és személyes rutinok.
6. **Modellek és kulcsok:**
   - *Modellek & Kulcsok:* Többkulcsos pool, Google Cloud projekt-kvóták, hardverérzékeny helyi Ollama választó, OpenAI-kompatibilis `/v1` Gateway + Cache/Guardrails és **Modell-intelligencia & Optimalizálás** (A/B teszt, kulcs-előrejelzés, TTL cache, költségőr, Ollama készlet, routing profilok és kimaradás-kikerülés).
   - *MCP & Skillek:* Jóváhagyási kapus MCP katalógus és önfejlesztő sandboxolt Skill Store.
7. **Rendszer és biztonság:**
   - *Autonómia:* Egységes **3-állású Autonómia-mód Választó** (`Biztonságos` / `Önálló` / `Teljes` + `Egyéni` jelző), 3 sérthetetlen garancia, `/stop` LOCKDOWN, 12-adapteres LAN vezérlés, célciklus és döntési napló.
   - *Üzemeltetés & Szerver:* Mentés/Phoenix visszaállítás, OTA frissítés, konténerek/fürt, diagnosztika/auto-doctor, Pi hardverszenzorok/fájlkezelő, 1-kattintásos SSH költöztető, hálózat/őrszem és tervezőstúdió.
   - *Beállítások:* Mindennapi *Alap beállítások* + élő kereső (`Keresés a beállításokban`), amely automatikusan megnyitja az érintett *Haladó A–D* csoportokat, valamint az operátori jelszózár és Vészleállító.
   - *Funkciók:* **13** modul egyéni elrejtése/megjelenítése a menüből (`Ma` és `Beállítások és Funkciók` zárolva). Az elrejtett modulok a háttérben tovább működnek és a keresőből azonnal megnyithatók.

- **Egyszerű / Haladó nézetváltó:** A felső sávban váltható; *Egyszerű* módban a másodlagos/mérnöki szekciók alapból csukva maradnak, *Haladó* módban minden panel és finomhangolás nyitva jelenik meg.
- **Gyorskereső (`Ctrl+K` / `Cmd+K`):** Keres minden funkciót (a régi nevekre és `Batch` kifejezésekre is), támogatja a csillagozott **Kedvenceket** és **Legutóbb használt** ugrásokat, és jelzi az *elrejtett* modulokat.
- **Mobil alsó sáv (`< 1024 px`):** 5 nagy (`>= 44 px`) gomb (*Ma*, *Beszélgetés*, *Ágensek*, *Eszközök*, *Több* felugró menüvel).
- **Régi URL / hash útvonalak megőrzése:** A régi könyvjelzők (`#settings`, `?tab=models`, `#smarthome`, `system:b5_migrate` stb.) és mentett kedvencek automatikusan az új helyükre irányítanak át.

#### Régi hely → Új hely összefoglaló

| Régi nézet / fül | Új menü és hely |
|---|---|
| `Áttekintő` | **Ma** |
| `Swarm Chat` | **Beszélgetés** |
| `Ágensek & Szervezet`, `Memória & Álmodás & RAG` | **Ágensek > Ágensek & Szervezet** / **Memória & Tudástár** |
| `Munkapad & Küldetések` (incl. `Batch 3–4` eszközök) | **Eszközök és otthon > Munkapad** |
| `Terminál` | **Eszközök és otthon > Terminál** |
| `Automatizálás & Hub > Okosotthon / Életvitel` | **Eszközök és otthon > Okosotthon & Személyes** |
| `Automatizálás & Hub > Munkafolyamatok / Email / Naptár / RSS` | **Automatizmusok > Automatizmusok & Csatornák** |
| `Rendszer & Üzemeltetés > Batch 7` | **Automatizmusok > Életvitel & Rutinok** |
| `Modellek & Kulcs-Router`, `MCP, Skillek & Csatornák` | **Modellek és kulcsok > Modellek & Kulcsok** / **MCP & Skillek** |
| `Autonómia Központ` | **Rendszer és biztonság > Autonómia** |
| `Rendszer & Üzemeltetés` (incl. `Batch 3–6, 8`), `Beállítások` | **Rendszer és biztonság > Üzemeltetés & Szerver** / **Beállítások** / **Funkciók** |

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

- **Raspberry Pi / ARM64 `npm run build` hiba (`Cannot find native binding`, pl. `@rolldown/binding-linux-arm64-gnu`):** Régebbi, csak `x64`-en generált `package-lock.json` mellett az `npm ci` kihagyhatta az ARM64 opcionális natív kötéseket (`@rolldown/binding-*`, `@esbuild/*`, `lightningcss-*`, `@tailwindcss/oxide-*`, `@rollup/rollup-*`). A `package-lock.json` most már tartalmazza az összes támogatott architektúra kötéseit, az `install.sh` pedig hiba esetén egyszer automatikusan újratelepíti a függőségeket. Kézi javítás meglévő telepítésen:
  ```bash
  cd /útvonal/a/NovaSwarmNextGenHydrogen-hez
  rm -rf node_modules && npm install --no-audit --no-fund && npm run build
  ```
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
npm run cli -- flags [id off|beta|on [százalék]]
npm run cli -- plugins
npm run cli -- migrate [--dry-run]
npm run cli -- openapi
npm run cli -- config-export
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

---

## Batch 01 — Platform Alapok, Modul-áruház, Megbízhatóság és Felhasználói Élmény (`F201–F220`, `F281–F290`)

A `FEATURES.md`-ben követett 300 funkció első 30 alapozó eleme (`Batch 01`) a platform belső architektúráját, a Raspberry Pi-barát üzemeltetést és a felhasználói kényelmet erősíti (a sima HTTP LAN mód és az opcionális jelszó változatlan megőrzésével):

### Új képességek és kapcsolók
- **Modul-áruház & Harmadik Fél Plugin Sandbox (`Rendszer és biztonság > Üzemeltetés > Platform & Modul-áruház`):** helyi (`config/module-catalog.json`) és fehérlistás távoli modulok kezelése szerveroldali kockázatelemzéssel, tulajdonosi jóváhagyási kapuval (`pending_approval`) és szigorú `docker`/`bwrap` JS sandbox futtatással (`runStrictJsSandbox`).
- **Platform Infrastruktúra:** topológiai Szolgáltatás-gráf (`DAG`), prioritásos háttérfeladat-sor exponenciális újrapróbálkozással, ágensenkénti CPU/RAM/idő/token kvóták, `p50`/`p95` teljesítmény-profilozó, 3-rétegű (`model`/`web`/`compute`) TTL+LRU cache, SHA-256 ellenőrzött SQLite migrációk (`--dry-run` támogatással) és belső Event Bus.
- **OpenAPI 3.1 & Korlátozott Külső Tokenek (`scopedApiTokensEnabled`, alapból `KI`):** csak-olvasási (`GET`) `nsw_` Bearer tokenek szigorú végpont-engedélylistával (minden író kérés és beállítás/autonómia útvonal `HTTP 403`).
- **Megbízhatóság & Karbantartás:** frissítés előtti pillanatkép és hibás ellenőrzéskor automatikus rollback, 7 pontos önteszt-gomb + ütemezés, Feature Flag kezelő (`off`/`beta`/`on`), SQLite `VACUUM` + `integrity_check`, verziózott konfig export/import (maszkolt titkokkal és biztonsági kulcs-védelemmel) és egységes `novaswarm doctor`.
- **Adatvédelmi garancia (F214):** az anonimizált helyi hibajelentő (`localErrorReporterEnabled`) **alapból ki van kapcsolva**, bekapcsolva is törli az IP-címeket, e-maileket, felhasználói útvonalakat és API kulcsokat, és kizárólag helyben tárolódik (külső telemetria nincs).
- **Felület és használhatóság (`U`):** átrendezhető 12-kártyás `Ma` kezdőlap, Kedvencek gyorsindító sáv, lépésenkénti Bevezető túra, kereshető Változásnapló és „Mit tud?” katalógus, Offline PWA várólista, élő 11 nyelvű fordítás-bővítő, valamint akadálymentesítési beállítások (`uiFontScale`: `Normál`/`Nagy`/`Extra nagy` és `highContrastMode` magas kontraszt).

### Modulonkénti Erőforrás-költségvetés és 2 GB Raspberry Pi védelem (`F217–F218`)

| Modul | Becsült RAM | CPU terhelés | Tárhely | Becsült AI költség | 2 GB Pi alapértelmezés |
|---|---|---|---|---|---|
| `Ma (Kezdőlap)` | 12 MB | 2% | 1 MB | $0.00 | Aktív (lusta csomag: `OverviewDashboard`) |
| `Beszélgetés & Kanban` | 28 MB | 8% | 4 MB | $0.02 | Aktív (`SwarmChatView`) |
| `Ágensek & Szervezet` | 36 MB | 12% | 6 MB | $0.04 | Aktív (`OrgAgentsView`) |
| `Memória, RAG & Wiki` *(nehéz)* | 180 MB | 28% | 65 MB | $0.01 | Figyelmeztetve / lusta betöltés |
| `Munkapad & Fejlesztőstúdió` | 64 MB | 22% | 20 MB | $0.03 | Aktív (`WorkbenchView`) |
| `Terminál` | 22 MB | 6% | 2 MB | $0.00 | Aktív (`TerminalView`) |
| `Személyes élet, Pénzügy & Okosotthon` | 44 MB | 10% | 12 MB | $0.01 | Aktív (`EcosystemView`) |
| `Automatizmusok & Csatornák` | 48 MB | 14% | 10 MB | $0.02 | Aktív (`EcosystemView`) |
| `Modellek, Kulcsok & Ollama` *(nehéz)* | 520 MB | 55% | 1800 MB | $0.05 | Korlátozva (`heavyModuleLimit`, lusta) |
| `MCP Bővítmények, Skillek & Botok` *(nehéz)* | 145 MB | 24% | 45 MB | $0.02 | Figyelmeztetve / lusta betöltés |
| `Autonómia & Garanciák` | 30 MB | 8% | 4 MB | $0.00 | Aktív (`AutonomyCenterView`) |
| `Üzemeltetés, Szerver & Eszközlabor` *(nehéz)* | 160 MB | 30% | 40 MB | $0.00 | Figyelmeztetve / lusta betöltés |
| `Beállítások & Funkciók` | 14 MB | 2% | 2 MB | $0.00 | Aktív (`SettingsView`) |

---

## Batch 02 — Védelmi Biztonság, Raspberry Pi Üzemeltetés & Tudásközpont (`F011–F020`, `F071–F080`, `F081–F090`)

A 300 funkciós ütemterv második 30 elemes csomagja (`60/300` kész a `FEATURES.md` nyilvántartásában) három kulcsterületet ad hozzá változatlan sima HTTP LAN mód és opcionális jelszó mellett:

### 1. Védelmi Biztonsági Központ (`Rendszer és biztonság > Autonómia > Védelmi Biztonsági Központ`)
- **Belépés-követés & Kulcsrotáció (`F081–F082`):** IP + böngésző ujjlenyomat alapú belépési előzmény új eszköz riasztással és bizalom-visszavonással; API kulcsok, OpenAPI tokenek, Telegram és backup titkok életkor-figyelése (`secretRotationMaxAgeDays`, alap `90` nap).
- **Támadásszimuláció & Biztonsági Értékelő (`F083–F085`):** 6-próbás kézi vagy ütemezhető (`attackSimulationScheduleHours`, alap `24` óra) támadásvizsgálat (prompt injection, HTML `<script>`, `169.254.169.254` / IPv6 SSRF, titok-szivárgás, path traversal), részletes 100 pontos biztonsági pontszám (`A–D`) és *Csak magas/kritikus* ágensművelet-szűrő.
- **Titokmaszkolás, Kimenő Allowlist, Audit Export, CVE & Mentés-teszt (`F086–F090`):** Bővített log-/kimenet-maszkolás (`Bearer`, query kulcsok, PEM), opcionális kimenő domain engedélylista az ágenseszközökhöz (`outboundToolAllowlistEnabled`, alap `KI`), szűrhető JSON/CSV audit export memória + JSONL hash-lánc ellenőrzéssel, offline `package-lock.json` CVE-vizsgáló és izolált OS `tmpdir` AES-256-GCM visszaállítási próba.

### 2. Raspberry Pi & Linux Üzemeltetés (`Rendszer és biztonság > Üzemeltetés > Pi Üzemeltetés`)
- **Hardver- és Teljesítmény-felügyelet (`F071–F072`, `F078–F079`):** SD/SSD SMART + írt volumen figyelő, `vcgencmd get_throttled` alulfeszültség-dekódolás és lineáris °C/óra túlmelegedés-előrejelzés, 2 GB RAM tudatos `cpufreq`/ZRAM profiljavaslat (`performanceProfileMode`, `zramTargetMb`), valamint 30 napos (max 720 mintás) interaktív SVG állapotgrafikon.
- **Öngyógyítás, Karbantartás, Takarító, NUT UPS & Diagnosztika (`F073–F077`, `F080`):** Biztonsági frissítés kizárólag a karbantartási ablakban (`maintenanceWindow`, `autoSecurityUpdatesEnabled` alap `KI`) automatikus pillanatképes rollbackkal, topológiai DAG sorrendű szolgáltatás-önjavítás, dry-run lemeztakarító, boot önteszt + ütemezett újraindítási jóváhagyás, NUT `upsc` áramkimaradási leállítás és egykattintásos anonimizált diagnosztikai JSON csomag (e-mail, privát IP, `/home/<USER>` és titkok maszkolva).

### 3. Személyes Tudásközpont & Dokumentum Q&A (`Ágensek > Memória & Tudástár > Tudásközpont & Q&A`)
- **Dokumentumok, Web & Q&A (`F011–F012`, `F015–F016`):** Tiszta Node `.docx` (OpenXML) + `.pdf`/`.md`/`.txt` helyi RAG betöltő, SSRF-védett weboldal-mentő (`untrustedExternal: true`), `[1]`/`[2]` hivatkozásos Q&A (offline vagy központi routeren keresztül) és automatikus napi/heti Markdown összefoglaló (`memory-vault/summaries/`).
- **Tények, Lejárat, Fogalomtár, Tudásgráf & Export (`F013–F014`, `F017–F020`):** Személyes ténybank CRUD, memórialejárat-figyelő (`memoryStaleAfterDays`, alap `60` nap) +90 napos megerősítéssel, szakterületi fogalomtár CRUD, gazdag tudásgráf (személyek, eszközök, projektek, memóriák, fogalmak), duplikátum-/ellentmondás-feloldó és `scrypt` + `aes-256-gcm` titkosított JSON/Markdown tudáscsomag export/import.

### Batch 02 Erőforrás- és Adatvédelmi Hatásjegyzet + Új CLI Parancsok

| Funkciócsoport | RAM többlet | CPU / Lemez terhelés | AI API költség | Adatvédelmi viselkedés |
|---|---|---|---|---|
| **Védelmi Biztonság (`F081–F090`)** | ~8 MB (csúcskor) | Alacsony; max. 25 szimuláció + 200 belépés tárolva | `$0.00` (teljesen helyi) | Audit exportok és előnézetek automatikusan maszkolják a kulcsokat/tokeneket. |
| **Pi Üzemeltetés (`F071–F080`)** | ~10 MB | Minimális; max. 720 db 30 napos állapotminta (~120 KB) | `$0.00` (teljesen helyi) | Diagnosztikai csomag lokális; törli a jelszavakat, e-maileket, LAN IP-ket és felhasználói útvonalakat. |
| **Tudásközpont (`F011–F020`)** | ~25–60 MB (indexeléskor) | Mérsékelt (`rag-docs/` + `memory-vault/`) | `$0.00` offline / opcionális AI Q&A | Külső webcímekhez csak jóváhagyott/SSRF-szűrt URL hívható; AI csak bekapcsolt Q&A/összefoglaló pipánál fut a központi routeren. |

```bash
# Batch 02 CLI alparancsok
npm run cli -- security-score
npm run cli -- attack-sim
npm run cli -- backup-test
npm run cli -- pi-ops
npm run cli -- diag-bundle
npm run cli -- memory-check
npm run cli -- memory-export --markdown
```

---

## Batch 03 — Modellek és Kulcsok, Ágens-Intelligencia & Automatizmus Stúdió (`F021–F030`, `F001–F010`, `F051–F060`)

A 300 funkciós ütemterv harmadik 30 elemes csomagja (**`90/300`, `30%`** kész a `FEATURES.md`-ben) három intelligens alrendszert épít be, miközben a sima HTTP LAN mód, az opcionális webes jelszó, az installer és a Totális autonómia 3 garanciája változatlan marad:

### 1. Modell-intelligencia & Optimalizálás (`Modellek és kulcsok > Modellek & Kulcsok > Modell-intelligencia és Optimalizálás`)
- **Profilok, Költségkeret-őr & Készlet (`F026–F029`):** 1-kattintásos `Takarékos` / `Kiegyensúlyozott` / `Maximum minőség` útválasztási profil (`routingPreset`), hívás előtti token+USD költségbecslő egyedi limitőrrel (`promptBudgetGuardUsd`, alap `$0.25`), gazdag modell-profil kártyák és helyi Ollama készletkezelő (letöltés, törlés, lemezhasználat és RAM-függő `Q4_K_M`/`Q5_K_M` kvantálási javaslat — kizárólag a `router.ts`-en keresztül).
- **A/B Teszt, Kulcs-előrejelzés, TTL Cache, Minőség & Kimaradás (`F021–F025`, `F030`):** Azonos prompt párhuzamos A/B összevetése értékeléssel, félbeszakadt válasz folytatása másik modellel, API kulcs RPM/napi kimerülési előrejelzés, TTL prompt-gyorsítótár felügyelet és ürítés, modellenkénti válaszminőség-pontozó és automatikus szolgáltatói kimaradás-kikerülés.

### 2. Ágens-intelligencia & Tervezés (`Ágensek > Ágensek & Szervezet > Ágens-intelligencia és Tervezés`)
- **Célfa, Eisenhower & Átadások (`F001`, `F006`, `F009–F010`):** Hosszú távú hierarchikus célfa előfeltétel- és körkörös függőség tiltással + szülői előrehaladás-számítással; Eisenhower sürgős/fontos (`Q1–Q4`) motor Kanban-szinkronnal; „Kérdezz, ha kell” hiányelemző (`agentAskWhenUncertain`) és ágensek közti átadási napló.
- **Önreflexió, Bizonytalanság, Időbecslő, Kontextus-csomagoló & A/B Terv (`F002–F005`, `F007–F008`):** Memóriába mentett feladat utáni önreflexió, küszöb alapú bizonytalanság-jelzés kötelező ellenőrzésekkel, EMA alapú tanuló feladat-időbecslő, automatikus post-mortem jelentés bukott feladatokra, szigorú tokenkeretes kontextus-csomagoló és A/B tervpár verifikációval.

### 3. Automatizmus-stúdió & 50 Sablon (`Automatizmusok > Automatizmusok & Csatornák > Szabálystúdió & 50 Sablon`)
- **50 Magyar Sablon, Vizuális Fa & Hibakereső (`F051–F054`, `F057`):** 50 előre elkészített magyar szabály (`SZ-01..SZ-50`) azonnali telepítéssel, `AND`/`OR`/`NOT` + időablak feltételszerkesztő, kritikus ütközésdetektor (pl. GPIO hiszterézis) és lépésenkénti száraz teszt (`dryRun`) nyomkövető.
- **Napállás/Ünnepnap, HMAC Webhook, Export & 7 Napos Szimuláció (`F055–F056`, `F058–F060`):** NOAA napkelte/napnyugta számítás (`defaultSolarLat`/`defaultSolarLon`) + magyar állami és mozgó ünnepnap-naptár, replay-védett HMAC-SHA256 aláírt webhook (`/hooks/signed/:slug`), titok-maszkolt szabálycsomag export/import, 7 napos historikus visszajátszás és `never_fired` / `over_firing` szabály-egészségi diagnosztika.

### Batch 03 Erőforrás- és Adatvédelmi Hatásjegyzet + CLI Parancsok

| Funkciócsoport | RAM többlet | CPU / Lemez terhelés | AI API költség | Adatvédelmi viselkedés |
|---|---|---|---|---|
| **Modell-intelligencia (`F021–F030`)** | ~6 MB | Minimális (`routedCallLogs` max 200) | Opcionális (A/B teszt, folytatás) | Helyi Ollama műveletek nem küldenek külső telemetriát; előbecslő védi a költségkeretet. |
| **Ágens-intelligencia (`F001–F010`)** | ~8 MB | Alacsony (`.state.json` + memóriák) | `$0.00` (opcionális AI post-mortem/A-B) | Önreflexiók és célok kizárólag a helyi tárolóban maradnak. |
| **Automatizmus Stúdió (`F051–F060`)** | ~10 MB | Minimális (168 órás szimuláció) | `$0.00` (teljesen helyi) | Szabálycsomag export eltávolítja az API kulcsokat; HMAC titkok titkosított széfben maradnak. |

```bash
# Batch 03 CLI alparancsok
npm run cli -- model-preset eco|balanced|max_quality
npm run cli -- key-forecast
npm run cli -- goal-tree
npm run cli -- rule-health
npm run cli -- rule-sim
```

---

## Batch 04 — Okosotthon Stúdió, Hálózat és Eszközök, Kommunikációs Központ (`F041–F050`, `F031–F040`, `F091–F100`)

A 300 funkciós ütemterv negyedik 30 elemes csomagja (**`120/300`, `40%`** kész a `FEATURES.md`-ben) három otthoni, hálózati és kommunikációs alrendszert ad a rendszerhez, a meglévő sima HTTP LAN mód, az opcionális webes jelszó, a Zero-Manual Installer és a Totális autonómia 3 garancia érintetlenül hagyásával:

### 1. Okosotthon Stúdió (`Eszközök és otthon > Okosotthon`)
- **Jelenetek, Energia & Jelenlét (`F041–F043`):** Előre elkészített `Reggel` / `Este` / `Távozás` + egyedi jelenetek száraz teszt (`Dry-Run`) és 1-kattintásos visszavonás támogatással; okoskonnektor teljesítmény- és napi/havi forint-költségkövetés (`energyKwhPriceHuf`); telefon Wi-Fi/LAN jelenlét-alapú automatizmusok (kizárólag privát LAN IP/MAC célokkal).
- **Tanuló Klíma, Nyílászárók, Öntözés & Közműanomália (`F044–F047`):** Helyiségenként tanuló °C/óra előmelegítési meredekség; kritikus figyelmeztetés nyitott ablak/ajtó esetén aktív fűtés alatt; Open-Meteo fagy-/esővédett öntözésvezérlés; víz/gáz/villanyóra anomália- és éjszakai csőtörés-érzékelő.
- **Nyaralás Mód, TTS & Privacy Kamera (`F048–F050`):** Véletlenszerű esti jelenlét-világítás; hangos okoshangszóró bejelentések (`Dry-Run` + Home Assistant TTS + gazdagép); **helyi kamera-esemény összefoglaló** — az eseményfeldolgozás szigorúan helyi (`cameraCloudUploadAllowed: false` alapból), és az ágens fejlécből nem módosítható.

### 2. Hálózat és Eszközök Diagnosztikai Stúdió (`Rendszer és biztonság > Autonómia központ > Hálózat, Router, SNMP & Port Audit`)
- **Eszköz-élettörténet & Jóváhagyásos Router-tiltás (`F031–F032`):** Automatikus `appeared`/`online`/`offline` élettörténeti napló, új eszköz megfigyelés alá helyezése, valamint routeres tiltási kérelem **kizárólag emberi `ApprovalRequest` jóváhagyással**.
- **Sebességtrend, Belső DNS/Ping & Router Adapterek (`F033–F036`):** Ütemezett sebességteszt trenddel, privát LAN DNS/TCP szolgáltatásfigyelő, titkosított széf hitelesítésű `OpenWrt` / `UniFi` / `MikroTik` router-adapter, és Wake-on-LAN időzítés.
- **RFC1918 Port Audit, Csoportok, Read-Only SNMP & Nyomtató/NAS (`F037–F040`):** Szigorúan privát LAN hatókörű passzív port-audit, eszközcsoportok/címkék, **kizárólag csak-olvasás SNMP** metrikák (az írási mód hibával tiltva van), valamint alacsony toner / NAS SMART és kötethasználati riasztások.

### 3. Kommunikációs és Értesítési Központ (`Automatizmusok > Kommunikáció & Értesítők`)
- **Telegram Topicok, Gyorsgombok & Matrix (`F091–F092`, `F094`):** Kategória szerinti Telegram fórum topik útválasztás (`message_thread_id`), szerkeszthető Telegram inline gyorsgombok, valamint `Matrix` homeserver támogatás a `Discord` és `Slack` csatlakozók mellett.
- **Napi E-mail, Csendes Órák, Digest & Hang→Ügy (`F093`, `F095–F098`, `F100`):** Napi SMTP összefoglaló read-only kapuval, éjszakai csendes órák vészhelyzeti (`emergency`) áttöréssel, kötegelt digest sor/ürítés, hangüzenet → Kanban ügy, `HU`/`EN`/`DE` többnyelvű válasz-automatika és súlyossági értesítési szabályok.
- **Naptári Meghívó (.ics) Opt-In Kapcsoló (`F099`):** A `.ics` meghívó létrehozás és beolvasás alapból **tiltva** van a dedikált `calendarInviteEnabled: false` biztonsági kapcsolóval (ágens eszközből nem kapcsolható be).

### Batch 04 Erőforrás- és Adatvédelmi Hatásjegyzet + CLI Parancsok

| Funkciócsoport | RAM többlet | CPU / Lemez terhelés | AI API költség | Adatvédelmi viselkedés |
|---|---|---|---|---|
| **Okosotthon Stúdió (`F041–F050`)** | ~6 MB | Minimális (`state` korlátozott ringek) | `$0.00` | Kamera képek/események alapból 100%-ban helyben maradnak (`cameraCloudUploadAllowed: false`). |
| **Hálózat Diagnosztika (`F031–F040`)** | ~7 MB | Alacsony (időzített LAN mérés) | `$0.00` | Szigorúan RFC1918 célpontok; SNMP csak olvasás; router-tiltás emberi jóváhagyással. |
| **Kommunikációs Központ (`F091–F100`)** | ~5 MB | Minimális (digest sor) | Opcionális (AI válasz/STT) | SMTP read-only kapu és alapból kikapcsolt `.ics` meghívó kapcsoló védi a külső írásokat. |

```bash
# Batch 04 CLI alparancsok
npm run cli -- smart-scene scene-morning --dry-run
npm run cli -- lan-audit 192.168.1.1
npm run cli -- speedtest-trend
npm run cli -- digest-flush
npm run cli -- comms-status
```

---

## Batch 05 — Fejlesztői Stúdió, Napirend & GTD és Helyi Személyes Pénzügy Stúdió (`F061–F070`, `F101–F110`, `F111–F120`)

A 300 funkciós ütemterv ötödik 30 elemes csomagja (**`150/300`, `50%`** kész a `FEATURES.md`-ben) három munkafolyamat-, produktivitás- és helyi pénzügyi stúdiót ad hozzá, érintetlenül hagyva a sima HTTP LAN módot, az opcionális webes jelszót, az installert, a központi AI routert és a Totális autonómia 3 garanciáját:

### 1. Fejlesztői Stúdió (`Eszközök és otthon > Munkapad > Fejlesztői Stúdió`)
- **Git, Sandbox Diff Review & Tesztfuttató (`F061–F064`):** Figyelt Git repók és commit/PR összefoglaló (nem létező `.git` esetén valósághű jelzéssel), kötelező **`runStrictJsSandbox`** izolációhoz kötött diff-ellenőrző (`untrustedExternal: true`), szigorú engedélylistás tesztfuttató magyar hibamagyarázóval, valamint `npm`/`pip` függőség-frissítési PR-vázlat generátor.
- **Docker/Compose, Naplóelemző, Drift, Titokkereső, Helyi Pi CI & Docs (`F065–F070`):** Compose YAML elemző és emberi jóváhagyásos (`ApprovalRequest`) konténer leállítás, `journalctl`/`nginx` anomália-detektor (`oom`, `5xx_spike`, `brute_force`, `service_crash`), titok-maszkolt `.env` konfigurációs eltérés-ellenőrző (`[MASZKOLT_TITOK]`), kizárólag maszkolt találati előnézetű repó titokkereső, engedélylistás + **`HMAC-SHA256`** webhook-védett helyi Pi CI, és Markdown API/Route dokumentáció-generátor.

### 2. Napirend & GTD Stúdió (`Eszközök és otthon > Napirend & GTD`)
- **Reggeli Kezdőcsomag, GTD Ismétlődés, Fókuszvédelem & Pomodoro (`F101–F105`):** Napi indító csomag időjárással, naptárral, feladatokkal, számlákkal és hírekkel; automatikusan újranyíló napi/heti/havi GTD teendők; nem sürgős ágens-üzeneteket némító Fókuszvédelem (`emergency` áttöréssel); Pomodoro időzítő (`focusSessions` könyveléssel) és szokás-széria (`streak`) mutatók.
- **Heti Tervező, Határidők, Találkozó-dosszié & Gyorsrögzítés (`F106–F110`):** Heti áttekintés Top-3 prioritással; egyesített `<24ó`/`<72ó` határidő-kockázati előrejelző; CRM+memória alapú megbeszélés-előkészítő GTD akciópont-kinyeréssel; azonnali rögzítés Web UI-ból és Telegramból (**`/rogzit`**, **`/capture`**, **`/todo`**, **`/otlet`** `#projekt:név`, `#sürgős`, `#hetente` címkékkel — `/inbox` változatlanul az e-mail triage parancs); valamint 7 napos szundi / GTD-léptetéses Ötletláda.

### 3. Személyes Pénzügy Stúdió (`Eszközök és otthon > Pénzügy Stúdió`)
> **Fontos adatvédelmi és jogi alapelv:** Minden pénzügyi bejegyzés, CSV-import és blokk-OCR feldolgozás **kizárólag helyben marad** (`localOnly: true`, `financeCloudAiAllowed: false` alapból, amely ágens kérésből nem kapcsolható be). Ez a modul **NEM minősül pénzügyi vagy adótanácsadásnak**.
- **Helyi Könyvelés, CSV, Rezsi & Keretek (`F111–F114`, `F120`):** Kézi bevétel/kiadás könyvelő és banki CSV-import automatikus kategorizálással; rezsi-számlák automatikus következő havi újragenerálással és `Rezsi` könyveléssel; kategóriánkénti havi forintkeretek; ismétlődő előfizetések felismerése és **áremelkedés-figyelő** (`>=5%` / `>=15%`).
- **Árfolyamok, Célok, SVG Grafikon, Adóév & Helyi Blokk-OCR (`F115–F119`):** Nyilvános Frankfurter/MNB árfolyam-frissítő offline tartalékkal és célárfolyam-riasztással; forint megtakarítási célok; 6 havi SVG bevétel-kiadás grafikon; éves bizonylat-checklist Markdown/CSV exporttal; valamint kizárólag helyi `tesseract`/szöveg blokk-OCR automatikus bankkártyaszám-maszkolással (`****-****-****`).

### Batch 05 Erőforrás- és Adatvédelmi Hatásjegyzet + CLI Parancsok

| Funkciócsoport | RAM többlet | CPU / Lemez terhelés | AI API költség | Adatvédelmi viselkedés |
|---|---|---|---|---|
| **Fejlesztői Stúdió (`F061–F070`)** | ~8 MB | Alacsony (elemzés/CI igénykor) | `$0.00` (opcionális AI diff/docs) | Kizárólag maszkolt titok-előnézetek; `runStrictJsSandbox` fail-closed és HMAC-SHA256 CI védelem. |
| **Napirend & GTD (`F101–F110`)** | ~4 MB | Minimális (`.state.json`) | `$0.00` (opcionális meeting összegzés) | GTD/Pomodoro/szokás adatok kizárólag helyben tárolódnak. |
| **Pénzügy Stúdió (`F111–F120`)** | ~5 MB | Minimális (`financeEntries` max 1000) | `$0.00` (100% helyi számítás) | `financeCloudAiAllowed: false` alapból (ágens elől védett), kártyaszámok OCR-ben maszkolva, nem-tanácsadási jelzés minden exportban. |

```bash
# Batch 05 CLI alparancsok
npm run cli -- dev-audit
npm run cli -- gtd
npm run cli -- gtd add "Új teszt feladat"
npm run cli -- finance-summary
```

---

## Batch 06 — Egészség & Életmód (Nem Orvosi), Tanulás & Tartalom, Média & Kreatív Stúdió (`F121–F130`, `F131–F140`, `F141–F150`)

A 300 funkciós ütemterv hatodik 30 elemes csomagja (**`180/300`, `60%`** kész a `FEATURES.md`-ben) három mindennapi életmód-, tanulási- és kreatív stúdiót ad a rendszerhez, miközben a sima HTTP LAN mód, az opcionális webes jelszó, a Zero-Manual Installer, a központi `router.ts` és a Totális autonómia 3 garanciája változatlan marad:

### 1. Egészség & Életmód Stúdió (`Eszközök és otthon > Okosotthon & Személyes > Egészség & Életmód`)
> **Szigorú adatvédelmi és nem-orvosi garancia:** Minden életmód- és egészségügyi napló **kizárólag helyben marad**. Az allergiák és étrendi korlátozások **AES-256-GCM titkosítva** a `.secrets.vault.json` széfbe kerülnek (`health_diet_profile_enc`), soha nem sima `.state.json`-ba. A `healthCloudAiAllowed` alapból `false` (ágens kérésből nem kapcsolható be). Ez a modul **NEM orvosi tanácsadás és NEM diagnózis**.
- **Rutin, Import, Hidratáció & Heti Összefoglaló (`F121–F125`):** Gyógyszer/vitamin emlékeztetők bevételi naplóval; helyi Apple Health / Google Fit alvás- és lépés CSV/JSON import; gyors `+250ml`/`+500ml` víz- és étkezési napló; edzésnapló; valamint kizárólag leíró heti jólléti összefoglaló (`nonDiagnostic: true`).
- **Recept, Kamra/Hűtő, Titkosított Menü, Pollen & Hangulat (`F126–F130`):** Receptgyűjtő a hiányzó alapanyagok 1-kattintásos `Bevásárlólista`-küldésével; hűtő/kamra lejáratfigyelő; titkosított étrend- és allergiaprofil + helyi heti menütervező (`usedCloudAi: false`); SSRF-védett Open-Meteo magyar levegőminőség/pollen figyelő offline cache tartalékkal; és lokális hangulat-/energianapló.

### 2. Tanulás & Tartalom Stúdió (`Eszközök és otthon > Munkapad > Tanulás & Tartalom`)
- **SM-2 Tanulókártyák, Nyelvgyakorló & Olvasólista (`F131–F135`):** Spaced-repetition (`SM-2`) kártyapakli CSV előnézettel; `A1–C2` EN/DE/ES/FR nyelvgyakorló beszélgetőtárs központi routerrel; SSRF-védett cikk-/videó-összefoglaló (`[NEM MEGBÍZHATÓ KÜLSŐ TARTALOM]`); olvasási lista CRUD; és kulcsszavas RSS/podcast napi összefoglaló.
- **Kvíz, Kettős Magyarázó, Dosszié, Szójegyzék-Fordító & Terv (`F136–F140`):** Saját jegyzetből/memóriából kvíz-generáló automatikus értékeléssel; egyszerű + szakmai kettős magyarázó analógiákkal; SSRF-védett többforrásos kutatási dosszié; a meglévő `glossaryTerms` fogalomtárat érvényesítő fordítósegéd; és mérföldköves tanulási terv készítő.

### 3. Média & Kreatív Stúdió (`Eszközök és otthon > Munkapad > Média & Kreatív Stúdió`)
- **Hangátírás, Pi-tudatos Képleírás, Fotó-rendező & Képkonverter (`F141–F144`):** Helyi-első (`whisper`) hangjegyzet-átírás fejezetekkel; kizárólag a `router.ts` (`describeImageWithVisionRouter`) útvonalán futó képleírás **2 GB RAM (Raspberry Pi) védelmi kapcsolóval** (`media.localVisionCaption`); munkaterületre zárt (`../` védett) SHA-256 fotó-duplikátumkereső; és `shell: false` (`magick`/`ffmpeg`) + `<script>`-mentes SVG képméretező.
- **Lejátszási Lista, TTS, Marp Dia, Metaadat, SVG Képeslap & Író (`F145–F150`):** Hangulati `.m3u` lejátszási lista; helyi `piper`/`espeak-ng` szövegfelolvasó böngésző `SpeechSynthesis` tartalékkal; `Marp` Markdown prezentáció-vázlat; fájlnév/címke egységesítő; XML-escape-elt, biztonságos `data:image/svg+xml` képeslap (`<img>`-ként renderelve); és sablonos szövegírás-asszisztens.

### Batch 06 Erőforrás- és Adatvédelmi Hatásjegyzet + CLI Parancsok

| Funkciócsoport | RAM többlet | CPU / Lemez terhelés | AI API költség | Adatvédelmi viselkedés |
|---|---|---|---|---|
| **Egészség & Életmód (`F121–F130`)** | ~4 MB | Minimális (`.state.json` + vault) | `$0.00` (teljesen helyi) | Allergiák/étrend kizárólag AES-256-GCM `.secrets.vault.json`-ban; `healthCloudAiAllowed: false` alapból; nem orvosi figyelmeztetés minden nézeten. |
| **Tanulás & Tartalom (`F131–F140`)** | ~6 MB | Alacsony | `$0.00` offline / opcionális AI | Külső URL-ek SSRF/allowlist védettek és `untrustedExternal: true` jelzéssel izoláltak. |
| **Média & Kreatív (`F141–F150`)** | ~8 MB *(Vision Pi-n alapból `off`)* | Alacsony (SHA-256 igénykor) | `$0.00` / opcionális router | Workspace-határ védelem (`../` tiltva), `shell: false` binárisok, XML-escape-elt SVG `<img>` (`dangerouslySetInnerHTML` nélkül). |

```bash
# Batch 06 CLI alparancsok
npm run cli -- health-summary
npm run cli -- study-due
npm run cli -- media-dedupe .
```

---

## Batch 07 — Utazás és Helyi (Magyarország), Család & Otthoni Szervezés, Vállalkozás / NovaRent (`F151–F160`, `F161–F170`, `F171–F180`)

A 300 funkciós ütemterv hetedik 30 elemes csomagja (**`210/300`, `70%`** kész a `FEATURES.md`-ben) három magyar utazási/helyi, családi-otthoni és kisvállalkozói/NovaRent modult épít be, érintetlenül hagyva a sima HTTP LAN módot, az opcionális webes jelszót, a központi AI routert és a Totális autonómia 3 garanciáját:

### 1. Utazás és Helyi (Magyarország) (`Eszközök és otthon > Okosotthon & Személyes > Utazás & Helyi`)
- **HU Időjárás, MÁV/BKK/Volán & Útvonal (`F151–F153`):** SSRF-védett Open-Meteo 7 napos magyar előrejelzés (szél, hőség, csapadék, fagy riasztásokkal és determinisztikus offline tartalékkal); MÁV/BKK/Volán menetrendi késés-figyelő; valamint haversine-távolság és élő késés/időjárás-tartalék alapú indulási idő tervező.
- **Ünnepek, Üzemanyag, Csomaglista, Autó, Események, Nap/Hold & Költségosztó (`F154–F160`):** Magyar ünnepnap- és hosszúhétvége-figyelő (fix + mozgó ünnepek); Benzin 95 / Dízel árfigyelő árváltozás-jelzővel; csomaglista-sablonok bejelentkezési emlékeztetővel; autós karbantartás-emlékeztető (`due_30d`/`overdue`); SSRF-védett RSS/kézi helyi események 1-kattintásos naptárba adással; NOAA napkelte/napnyugta + szinodikus holdfázis; és csoportos úti költség-osztó elszámolási javaslattal.

### 2. Család & Otthoni Szervezés (`Eszközök és otthon > Okosotthon & Személyes > Család & Otthon`)
> **Helyi-első adatvédelmi és szerepkör-garancia:** Minden családi adat helyben marad; `familyCloudAiAllowed` alapból `false` (ágens fejlécéből nem módosítható). A `kid` és `guest` szerepkörök szerveroldali szűrést kapnak (`restrictedView`), amely elrejti a privát feladatokat, háztartási gépeket, ajándékokat, leltárt, garanciákat és checklisteket.
- **Családi Naptár Rotációval, Házi Feladat & Bevásárlás (`F161–F163`):** Automatikusan rotáló felelősű családi naptár és házimunka; tantárgyankénti házi feladat ütemező; valamint a meglévő `sharedLists` (`Bevásárlólista`) tárral szinkronizált bevásárlólista.
- **Gépek, Kisállat, Ajándék, XML-safe QR Leltár, Garanciák, Checklistek & RBAC (`F164–F170`):** Háztartási gép szerviznapló; háziállat-napló; éves ajándék/születésnap emlékeztető; `<script>`-mentes XML-escape-elt SVG QR-címkegenerátor (`<img>`-ként renderelve + `homeInventory` szinkronnal); garancialejárat-figyelő; költözés/háztartási sablon-checklistek; és `owner`/`adult`/`kid`/`guest` szerepkörváltó.

### 3. Vállalkozás / NovaRent (`Eszközök és otthon > Okosotthon & Személyes > Vállalkozás & NovaRent`)
- **CRM, HUF/ÁFA Bizonylatok (PDF/HTML), Szerződések & NovaRent Bérlés (`F171–F174`):** Adószámos CRM light ügyféltörzs (`crmContacts` bővítéssel); 27% ÁFA-tudatos ajánlat és számla kalkulátor **tiszta Node `%PDF-1.4` letöltéssel** és HTML-escape-elt nyomtatási nézettel; szerződés-felmondási határidő-figyelő; valamint NovaRent eszközkiadás kaucióval, dupla-kiadás elleni védelemmel és visszavétellel.
- **Készlet, Válasz-vázlat, Heti Jelentés, `robots.txt` Árfigyelő, Marketing & Üzleti Kanban (`F175–F180`):** Minimum küszöbös raktárkészlet; sablonos / `router.ts`-es ügyfélszolgálati és marketing posztvázlatok (`untrustedExternal: true`); 7 napos bevételi oszlopdiagramos heti jelentés; SSRF-védett ÉS `robots.txt` tiszteletben tartó nyilvános árfigyelő (`robotsRespectEnabled: true` tamper-védelemmel); és `swimlane: 'business'` vállalkozási Kanban.

### Batch 07 Erőforrás- és Adatvédelmi Hatásjegyzet + CLI Parancsok

| Funkciócsoport | RAM többlet | CPU / Lemez terhelés | AI API költség | Adatvédelmi viselkedés |
|---|---|---|---|---|
| **Utazás & Helyi (`F151–F160`)** | ~4 MB | Minimális (`.state.json`) | `$0.00` | Nyilvános URL-ek kötelező SSRF-szűréssel (`validateSafeOutboundUrlAsync`) futnak. |
| **Család & Otthon (`F161–F170`)** | ~4 MB | Minimális (SVG QR alapú) | `$0.00` (teljesen helyi) | `familyCloudAiAllowed: false` alapból; `kid`/`guest` szerveroldali adatszűrés; XML-escape-elt QR SVG. |
| **Vállalkozás / NovaRent (`F171–F180`)** | ~5 MB | Minimális (`businessInvoicesQuotes` ring) | `$0.00` / opcionális router | `robots.txt` + SSRF-védett árfigyelő; XSS-mentes HTML és `%PDF-1.4` export; `untrustedExternal` védelem. |

```bash
# Batch 07 CLI alparancsok
npm run cli -- travel-brief
npm run cli -- family-overview [owner|adult|kid|guest]
npm run cli -- business-summary
```

---

## Batch 08 — Adat & Elemzés Stúdió, Dokumentumok & Irodai Műhely, Külső Integrációk Hub (`F181–F190`, `F191–F200`, `F221–F230`)

A 300 funkciós ütemterv nyolcadik 30 elemes csomagja (**`240/300`, `80%`** kész a `FEATURES.md`-ben) önálló adat-elemző stúdióval, irodai/PDF műhellyel és 10 helyi/külső integrációt összefogó központtal bővíti a rendszert — továbbra is megőrizve a sima HTTP LAN módot, az opcionális webes jelszót, a központi `router.ts`-t és a Totális autonómia 3 sérthetetlen garanciáját:

### 1. Adat & Elemzés Stúdió (`Eszközök és otthon > Munkapad > Adat & Elemzés`)
- **CSV/TSV/XML/JSON Elemző, Biztonságos SVG & Read-Only SQLite (`F181–F183`):** Táblázatos adathalmaz-profilozás és `dataCloudAiAllowed` védett Q&A (`router.ts`); XML-escape-elt, `<script>`-mentes `bar`/`line`/`area`/`scatter` SVG grafikonrajzoló (`<img>` data URI); valamint `sqlReadOnlyEnforced: true` alapú SQLite lekérdező (`SELECT`/`WITH`/`PRAGMA` engedve, `DROP`/`INSERT`/`ATTACH` és `;` blokkolva).
- **Adattisztító, Riport, Anomália, Ma KPI-sáv, Biztonságos Export, Trend & Vault Csatlakozó (`F184–F190`):** Duplikátumszűrő és normáló tisztító; ütemezett `markdown`/`csv`/`html` riportok; Z-score + mozgóátlag anomália-kereső; a `Ma` kezdőlapra kitűzhető KPI-kártyák (`today-data-kpi-strip`); táblázat formula-injekció (`= + - @`) ellen védett export; lineáris regressziós + EMA trend-előrejelző; és kizárólag Vaultban tárolt kulcsú (`data_conn_<id>`), SSRF + allowlist védett adatforrás-csatlakozók.

### 2. Dokumentumok & Irodai Műhely (`Eszközök és otthon > Munkapad > Dokumentumok & Irodai`)
- **%PDF-1.4 Műveletek, Sablonok, Levélstílus & Összefoglaló/Diff (`F191–F195`):** Tiszta Node `%PDF-1.4` többoldalas létrehozás, összefűzés, oldaltartomány-vágás és aláírási blokk hozzáfűzése letöltéssel; `{{placeholder}}` + CRM-kitöltésű sablonok MD/HTML/PDF exporttal; `router.ts`-es magyar levélstílus-javító; darabolt dokumentum-összefoglaló; és LCS soronkénti verzió-diff.
- **Magyar PII Anonimizálás, Workspace Mapparendező, Archívum & QR/EAN-13 (`F196–F200`):** TAJ, Adóazonosító (`8\d{9}`), IBAN, email, `+36`/`06` telefon, IPv4 és Vault titok maszkolása; `path.resolve` + `fs.realpathSync` workspace-védett mapparendező (`dryRun: true` alapértelmezéssel); SHA-256 helyi archívum snippet-keresővel; `<script>`-mentes QR/EAN-13/Code128 SVG + dekóder; és megbeszélés/projekt/napló sablonok.

### 3. Külső Integrációk Hub (`Eszközök és otthon > Okosotthon & Személyes > Integrációk Hub`)
> **Nulla-OAuth és Védelem-Első Garancia:** Minden integrációs token és jelszó kizárólag a titkosított `.secrets.vault.json`-ba kerül (`integ_<kind>_<id>`), minden URL SSRF-szűréssel (`validateSafeOutboundUrlAsync`) fut, külső szövegek `untrustedExternal: true` jelzést kapnak, az írási műveletek (`integrationsWriteEnabled: false` alapból) pedig jóváhagyási kapu vagy `dryRun` mögött maradnak.
- **Okosotthon & Haladó Átjárók (`F221–F223`):** Home Assistant entitáslistázó és jóváhagyás-védett szervizhívás; `+`/`#` wildcard MQTT témaillesztő és trigger-szabályozó; valamint Zigbee2MQTT/Z-Wave eszközleltár `1–254` mp közötti `permit_join` korláttal.
- **Naptár, Fájl, Fotó, OCR, Média, DNS & Metrika (`F224–F230`):** OAuth nélküli CalDAV/ICS eseményelemző; `..` traversal ellen védett Nextcloud/WebDAV `PROPFIND` listázó; Immich/Photoprism kereső offline gyorsítótárral; Paperless-ngx OCR kereső automatikus magyar PII maszkolással; Plex/Jellyfin munkamenet- és dry-run frissítő; Pi-hole/AdGuard 24 órás DNS statisztika és időzített szünet; valamint Prometheus/Uptime Kuma/Grafana metrika-feldolgozó.

### Batch 08 Erőforrás- és Adatvédelmi Hatásjegyzet + CLI Parancsok

| Funkciócsoport | RAM többlet | CPU / Lemez terhelés | AI API költség | Adatvédelmi viselkedés |
|---|---|---|---|---|
| **Adat & Elemzés (`F181–F190`)** | ~6 MB | Alacsony (`.state.json` + SQLite read-only) | `$0.00` / opcionális `router.ts` (`dataCloudAiAllowed: false`) | SQL alapból csak olvasható; CSV formula-injekció (`'`) semlegesített; Vault + SSRF + allowlist adatcsatlakozók. |
| **Dokumentumok & Irodai (`F191–F200`)** | ~5 MB | Minimális (`%PDF-1.4` memóriapuffer) | `$0.00` / opcionális `router.ts` | Workspace-határ (`../` és symlink tiltva), `dryRun: true` mapparendező, HU PII maszkolás és XML-safe SVG `<img>`. |
| **Integrációk Hub (`F221–F230`)** | ~5 MB | Minimális (on-demand kérések, `4.5s` timeout) | `$0.00` | Nulla külső OAuth; Vault (`integ_*`), SSRF-védelem, `untrustedExternal: true`, HA/Zigbee `dryRun` + `ApprovalRequest` védelem. |

```bash
# Batch 08 CLI alparancsok
npm run cli -- data-query "SELECT name, type FROM sqlite_master WHERE type='table'"
npm run cli -- office-tools "TAJ: 123 456 789, teszt@ceg.hu"
npm run cli -- integrations-status
```

---

## Batch 09 — Ágens-szerepkörök & Együttműködés, Adatvédelem & Megfelelés, Haladó Autonómia & Tanulás (`F231–F260`)

A 300 funkciós ütemterv kilencedik 30 elemes csomagja (**`270/300`, `90%`** kész a `FEATURES.md`-ben) három kulcsfontosságú ágens-kooperációs, GDPR/adatvédelmi és önfejlesztő autonómia réteget épít be — megőrizve a sima HTTP LAN módot, az opcionális webes jelszót, a központi AI routert (`server/providers/router.ts`) és a Totális autonómia 3 sérthetetlen garanciáját:

### 1. Ágens-szerepkörök & Együttműködés (`Ágensek > Szerepkörök & Együttműködés`)
- **Szerepkör- és 1-Kattintásos Csapat-Sablonok (`F231–F232`, `F234`):** Beépített `titkár`, `DevOps`, `kutató`, `tanár` és egyéni szerepkör-sablonok; többágenses `Tervező + Végrehajtó + Ellenőrző` és `Otthoni Concierge` csapatsablonok 1 kattintásos telepítése; valamint ágenshez kötött hangnem- és stílus-profilok (`toneProfileId`).
- **Vitafórum, Teljesítmény & Felelősségi Mátrix (`F233`, `F235–F236`):** Háromoldalú (`Pro / Contra / Bíró`) vitafórum központi `invokeWithFailover` AI routerrel (és offline determinisztikus tartalékkal), újraszámolható teljesítménykártyák (sikerarány, latencia, napi költség), valamint ágensenkénti felelősségi mátrix (`files`, `web`, `memory`, `smartHome`, `finance`, `hostExec`, `externalWrite`).
- **Biztonságos Handoff, Sandbox Teszt & Titokmentes Export/Import (`F237–F240`):** Strukturált átadás automatikus PII- és titok-maszkolással; éles állapotot nem érintő sandbox dry-run teszt; `NOVASWARM-AGENT-BUNDLE-V1` csomag export/import a Telegram tokenek és `hostExec` automatikus eltávolításával; valamint **engedélylistás + SSRF-védett** közösségi sablon-import (`communityAgentWhitelistedOrigins`).

### 2. Adatvédelem & Megfelelés (`Rendszer és biztonság > Autonómia központ > Adatvédelem & Megfelelés (Y)`)
- **Adatleltár, „Elfelejtés” Varázsló & HU PII Maszkolás (`F241–F243`):** Valós tárhely- és rekordszám-leltár minden adattárról; keresésen és száraz előnézeten alapuló Right-to-be-Forgotten törlés, amely **szigorúan megőrzi az append-only HMAC-SHA256 audit hash-lánc sértetlenségét**; valamint bejövő magyar TAJ, adóazonosító, IBAN, kártya, email és `+36`/`06` telefonszám detektálás és maszkolás (`privacyAutoMaskInbound`).
- **Adatmegőrzés, Hozzáférési Napló, Kimenő Ellenőrző & Helyi Mód (`F244–F247`):** Kategóriánkénti megőrzési napkorlátok (`dryRun` előnézettel), személyes adat hozzáférési napló, kimenő hívás-audit szolgáltatónként, valamint alapból aktív és `x-novaswarm-tool` tamper-védett **`privacyLocalOnlySensitive`** mód (érzékeny PII esetén blokkolja a felhős LLM hívást és helyi Ollamára kényszerít).
- **AES-256-GCM Széfmappák & Jelszóvédett Export (`F248–F249`):** `scryptSync` + `aes-256-gcm` hitelesített titkosított mappák és `NOVASWARM-ENC-EXPORT-V1` jelszavas export/visszafejtés csomagok.

### 3. Haladó Autonómia & Tanulás (`Rendszer és biztonság > Autonómia központ > Haladó Autonómia & Tanulás (Z)`)
- **Szokásból Szabály, Öngyógyítás & A/B Kísérlet (`F251–F253`):** Ismétlődő műveletekből 1-kattintással létrehozható `AutonomyRule` javaslatok; hibázó/megszakadt szabályok önjavítása; valamint párhuzamos A/B kísérletek győztes-értékeléssel.
- **Akcióterv Előnézet, Kockázati Kapu & Napi Tanulságok (`F254–F256`):** Lépéslistás cselekvési terv előnézet nagy műveletek előtt; kockázatalapú végrehajtás (**Teljes módban** azonnali végrehajtás + utólagos riasztás a 3 sérthetetlen garanciával, **Biztonságos módban** előzetes jóváhagyási sor); és napi „Mit tanultál?” összefoglaló.
- **Checkpoint Folytatás, Erőforrás-kapu, Költség-Autopilóta & Benchmark Trend (`F257–F260`):** Újraindulás után folytatható perzisztens feladat-ellenőrzőpontok; Pi-barát CPU/RAM/hőmérséklet ütemezési kapu; 1-kattintásos `eco` költséghatékonysági autopilóta; és többhetes önértékelő benchmark trend.

### F250 — Adatvédelmi Hatásjegyzet (Helyi vs. Felhő Adatáramlás Minden Funkcióhoz)

| Modul / Funkciócsoport | Hol tárolódik az adat? | Mi hagyhatja el a gépet? | Beépített védelmek és kontrollok |
|---|---|---|---|
| **Ágens-szerepkörök (`F231–F240`)** | `.state.json`, `.secrets.vault.json` | Csak opcionális felhős AI prompt (vita módban `router.ts`-en) | Handoff automatikusan maszkolja a titkokat; JSON export eltávolítja a TG tokent és `hostExec`-et; közösségi import whitelist + SSRF-védett. |
| **Személyes Adatok & Széf (`F241–F249`)** | `.state.json`, `novaswarm.sqlite`, `audit-chain.jsonl`, Vault | **Semmi** (titkosított export/széf helyben készül) | `privacyLocalOnlySensitive: true` blokkolja a felhőt PII-nél; „Elfelejtés” védi az audit láncot; AES-256-GCM + `scryptSync`. |
| **Haladó Autonómia (`F251–F260`)** | `.state.json`, `audit-chain.jsonl` | Csak opcionális A/B kísérleti prompt a `router.ts`-en át | Kockázati kapu tiszteletben tartja a 3 sérthetetlen garanciát; `x-novaswarm-tool` nem írhatja felül a biztonsági beállításokat. |
| **Személyes Pénzügy, Egészség, Család** | `.state.json`, `.secrets.vault.json` | Alapból **semmi** (`CloudAiAllowed: false`) | Allergiák AES-256-GCM Vaultban; számla-OCR kártyaszámot maszkol; `kid`/`guest` szűrt családi nézet. |
| **Okosotthon, LAN & Külső Integrációk** | `.state.json`, `.secrets.vault.json` | Csak explicit privát LAN / engedélyezett integrációs hívás | RFC1918 LAN-határ; SSRF (`validateSafeOutboundUrlAsync`) + `untrustedExternal: true`; HA/Zigbee `dryRun` + jóváhagyási kapu. |

```bash
# Batch 09 CLI alparancsok
npm run cli -- agent-roles
npm run cli -- privacy-audit
npm run cli -- autonomy-insights
```

---

## Batch 10 — Hang és beszéd (helyi), Fájl- és adatmegosztás, valamint Tesztelés és minőség (`F261–F280`, `F291–F300`)

A 300 funkciós ütemterv tizedik, záró 30 elemes csomagjával a `FEATURES.md` elérte a **`300/300` (`100%`)** teljességet, miközben a sima HTTP LAN mód, az opcionális webes jelszó, a központi `router.ts` és a Totális autonómia 3 sérthetetlen garanciája változatlan maradt:

### 1. Helyi Hang és Beszéd Központ (`Eszközök és otthon > Okosotthon & Személyes > Hang & Beszéd`)
- **Ébresztőszó, Offline STT & Magyar TTS (`F261–F263`, `F268`):** Magyar ékezet-normalizált helyi ébresztőszó-egyezés; `shell: false` alapú helyi Whisper/offline audio-átirat; Piper/`espeak-ng` (`shell: false`) és böngésző `SpeechSynthesis` magyar TTS-hangprofil (`sebesség`, `hangmagasság`, hang).
- **Okosotthon Hangparancsok, Napi Összefoglaló & Éjszakai Csendes Mód (`F264–F265`, `F269–F270`):** Alapból száraz próba (`dryRun`) módú és `x-novaswarm-tool` tamper-védett `voiceSmartHomeWriteEnabled` hangparancsok; reggeli hangos napi összefoglaló; éjfélen átívelő éjszakai csendes mód `emergency: true` áttöréssel; valamint műveleti hang-visszajelzések.
- **LAN/HTTP Mikrofon-útmutató & Telegram Hangválasz (`F266–F267`):** Böngészős beszélgetés-mód beépített HTTPS/localhost korlát-magyarázóval + szöveges/hangfájlos tartalékkal, és Telegram OGG/Opus hangválasz `dryRun` támogatással.

### 2. Fájl- és Adatmegosztás Központ (`Eszközök és otthon > Okosotthon & Személyes > Fájl- & Adatmegosztás`)
- **QR LAN Megosztás & Biztonságos Ideiglenes Linkek (`F271`, `F278`):** `<script>`-mentes SVG QR-kód data URI + TTL lejáratú, opcionális `scryptSync` jelszóval és letöltési limittel védett megosztási linkek (`/api/batch10/share/:token`) 1-kattintásos visszavonással.
- **Vágólap, Syncthing, Letöltő, Kereső & Duplikátumok (`F272–F276`):** Eszközök közti vágólap-történet; SSRF-védett Syncthing szinkron offline tartalékkal; SSRF- és munkaterület-korlátozott letöltés-kezelő; titok-kizárt munkaterületi tartalomkereső; és SHA-256 duplikátum-detektor.
- **Mappa-megfigyelő, Képfeldolgozó & Jelentés-csomagok (`F277`, `F279–F280`):** Glob szabályos mappamegfigyelő; helyi PNG/JPEG dimenzió-/EXIF-tisztító és SVG `<script>`-eltávolító képfeldolgozó; valamint letölthető `Markdown`/`JSON`/XSS-védett `HTML` jelentés-csomagok.

### 3. Tesztelés és Minőségbiztosítás Stúdió (`Rendszer és biztonság > Üzemeltetés & Szerver > Tesztelés & Minőség`)
- **300/300 Funkció Önteszt-Jegyzék & Változás-hatás Elemző (`F291`, `F300`):** A teljes `F001–F300` leltár `TEST-F001..TEST-F300` azonosítókkal és fájlalapú változás-hatás elemzővel.
- **Kaosz-teszt, Pi Benchmark, UI Regresszió & CI Biztonság (`F292–F295`):** Izolált hálózat/kulcs/modell kimaradás-szimuláció, CPU/SHA-256/állapot benchmark, UI manifest + XSS ellenőrzés, és összevont SSRF/traversal/injection/PII/tamper/auditlánc CI csomag.
- **Mock Csomag, Frissítés-szimuláció, Telepítő Mátrix & Dokumentáció-teszt (`F296–F299`):** Tamper-védett offline mock szolgáltató (`qaMockProvidersEnabled`), nem-romboló v1 séma frissítés-szimuláció, 4 cellás (`jelszavas`/`jelszó nélküli LAN` × `Pi 2GB`/`x64`) telepítőmátrix és `README.md`/CLI parancs-ellenőrző.

```bash
# Batch 10 CLI alparancsok
npm run cli -- voice-brief
npm run cli -- share-file README.md
npm run cli -- qa-registry
npm run cli -- qa-impact server/qa/testingQualitySuite.ts
npm run cli -- qa-matrix
```




## Kvíz Stúdió (TikTok Live — Opcionális modul)

A **Kvíz Stúdió** egy opcionális, alapértelmezetten **kikapcsolt** (`quiz.tiktokStudio = off`) modul az **Automatizmusok → Kvíz Stúdió (TikTok Live)** fülön.

- **Telepítés (automatikus)**: az `install.sh` **automatikusan telepít minden modult és kiegészítő függőséget** kapcsoló nélkül (`xvfb`, `chromium`, `ffmpeg`, `espeak-ng`, `pulseaudio-utils`, `tiktok-live-connector`). A Kvíz Stúdió futásidőben alapértelmezetten **KI** van kapcsolva, a Web UI-ban egy kattintással bekapcsolható.
  ```bash
  ./install.sh
  ```
- **Rendszerellenőrzés**:
  ```bash
  npx tsx scripts/novaswarm-cli.ts quiz-streamer doctor
  ```
- **Hardverajánlás**: Demo és Admin felület fut 2 GB RAM-on is; a headless `Xvfb + Chromium + FFmpeg` RTMP streameléshez **≥4 GB RAM** ajánlott (`Lite` overlay és `720×1280` profillal).
- **Jogi és megfelelőségi megjegyzés**: a TikTok Live csatlakozó (`tiktok-live-connector`) és az opcionális `edge-tts` nem hivatalos külső könyvtárak/szolgáltatások. A modul kizárólag játékbeli hatásokat (szorzó, 50:50, ugrás) kínál, valódi nyereményt vagy szerencsejátékot nem tartalmaz. A nézői avatarok kizárólag TikTok CDN domainekről töltődhetnek be, a nézői adatok alapértelmezetten 30 napig maradnak meg, és egyetlen felhasználó adatai bármikor törölhetők („Elfelejtés”).
- **Hibaelhárítás**:
  - *Nem jelenik meg az Overlay*: ellenőrizd a token érvényességét, szükség esetén generálj új tokent az Admin fülön.
  - *Nincs AI válasz*: a motor automatikusan visszalép az Ollama JSON módra, majd a beépített helyi magyar kérdésbankra (`quiz-studio.sqlite`).
  - *LOCKDOWN*: a `/stop`, `lockdown` vagy `LOCKDOWN` fájl azonnal leállítja a streamert és a kvíz csatlakozót is.
