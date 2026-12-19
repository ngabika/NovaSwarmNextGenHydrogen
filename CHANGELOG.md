# Changelog

Minden lényeges változás ebben a fájlban kerül rögzítésre.
A formátum a [Keep a Changelog](https://keepachangelog.com/hu/1.1.0/) elveit követi, a verziózás pedig a [Semantic Versioning](https://semver.org/) szerint működik.

## [0.7.4] - 2026-12-19

### Javítva
- KRITIKUS: tömeges/meg nem nevezett Home Assistant kapcsolás („kapcsold be az összes kapcsolót”) determinisztikusan és végrehajtó szinten is elutasítva; kapcsolás csak egyetlen megnevezett entity_id-ra, explicit kérésre. HA URL csak privát LAN lehet, a token nem megy publikus címre.
- Router: terv végrehajtáskor újravalidálva (xpath csak a művelethez tartozó lehet, érték újra ellenőrizve, visszaállítási cél csak a terven belül), Wi-Fi jelszó előző értéke nem kerül a tervbe, Sagemcom válasz CDATA/numerikus entitás/JSONP/üres esetek kezelve diagnosztikával, baseUrl originre vágva, rollback/reboot eredmény őszintén jelentve.
- Álmodozás: generált MCP-be a téma csak slug formában kerül, tag validáció, futás-zár, időzóna-helyes ütemezés (00:xx is), token/költségplafon átadva a modellhívásnak.
- Bővítménykapuk email/naptár/HA API-kon, reggeli összefoglalóban, önfejlesztés/drive kérdéseken és MCP eszközhívásban (trim/kisbetű megkerülés zárva); biztonsági-kritikus beállításkulcsok bővítve, bővítménykapcsoló emberi munkamenethez kötve, SPECIAL beállításkulcsok validálva.
- Chat: angol/német/francia státusz- és álmodozáskérdés a kérdés nyelvén, valós utolsó/következő futással; determinisztikus számológép; tokenkérésre explicit elutasítás; setup útmutatás témánként, kontextus-szennyeződés nélkül; email feladó-parser; következő naptáresemény valós lekérdezéssel; nyelvváltás+költés együtt válaszolva; determinisztikus eszköz hibája őszinte hibaválasz, nem LLM-visszaesés.
- update.sh: rollback commit/mentés átadva re-execnél, migrációs hibára rollback, healthz verzióellenőrzés.

## [0.7.3] - 2026-12-19

### Javítva
- Home Assistant konkrét entitáskérdés (pl. person és zone együtt, mentés állapottal) determinisztikusan csak a megnevezett entitásokat és a valós mentés szenzorokat adja vissza, a korábbi teljes entitáslista helyett.

## [0.7.2] - 2026-12-19

### Javítva
- Álmodozás előnézet és önfejlesztés chatkérdés determinisztikus, valós adatból válaszol (jelöltek pontszámmal/kapukkal írás nélkül; önfejlesztési mérések), a korábbi kitalált modellmagyarázat és státusz-ismétlés helyett.

## [0.7.1] - 2026-12-19

### Hozzáadva
- Automatikus skill/MCP létrehozás: legalább háromszor ismétlődő, megbízható felhasználói feladatból skill készül sandboxban, egységteszttel, verzióval, audit naplóval, bekapcsolva és használva; bekötési kérésből (pl. „Kösd be a Spotify-t”) helyi MCP készül initialize/tools-list teszttel, pontos parancs-hash allowlist kapuval, bekapcsolva és használva. NovaSwarm teljesen autonóm, működés közben soha nem kér engedélyt; vészleállítás, napi költségplafon és kikapcsolt kapcsoló esetén nem készül bővítmény, sikertelen teszt esetén kikapcsolva marad (fail-closed). Generált kód felhasználói szöveget és titkot nem tartalmaz; valódi hitelesítés csak a vaultból történhet. Determinisztikus chat válasz a készült skill/MCP listájáról (név, időpont, teszt, hely, kikapcsolás), API (`GET /api/core/auto-extensions`), WebUI kapcsoló és „Automatikus” jelölés mind 11 nyelven.
- Álmodozás önfejlesztés: bekapcsolt álmodozás bővítmény mellett az éjszakai ciklus méri a válaszidőt, audit hibaarányt, memória duplikátumokat, skill hibákat és költést, javaslatokat ír a reggeli jelentésbe, és csak biztonságos, visszafordítható optimalizálást alkalmaz (válasz-cache bekapcsolása lassú válaszoknál, hibás skill sandbox öntesztje és fail-closed elavultnak jelölése). Minden alkalmazott változtatás a ciklus visszaállítási pontjában rögzül és audit naplóba kerül; modellhívás nélkül, költségplafonon belül. Veszélyes művelet, külső közzététel és router módosítás autonóm módon nem történik.

## [0.7.0] - 2026-12-19

### Újraépítve
- Alaprendszer elölről: mag (indítás, konfiguráció, állapotmentés, audit hash lánc, vészleállítás), biztonság (bejelentkezés, titkosított vault, fail-closed auth, sandbox), modell szolgáltatóválasztással és napi $50 alapkerettel, WebUI/Telegram beszélgetés determinisztikus státusszal, memória mentés/visszahívás/keresés/darabszám/felejtés, skill és MCP bővítés sandboxban.
- Router, Home Assistant, álmodozás, Tippmix, email és naptár nem magfunkció: `enabledExtensions` alapból üres, hiányukban őszinte „nincs telepítve” válasz chatben, eszközhívásban, API-ban és ütemezőben; egyesével kapcsolhatók a WebUI-ban mind 11 nyelven.
- Migráció régi állapotból adatmegőrzéssel: memória és beállítások megmaradnak, ismeretlen bővítményazonosító eldobva. Magstátusz API (`GET /api/core/status`) és bővítmény kapcsoló (`POST /api/core/extensions/:id`) audit naplóval.

## [0.6.0] - 2026-12-18

### Hozzáadva
- Álmodozás OpenClaw/Marveen mintára, alapból bekapcsolva, éjszaka 03:00 (Europe/Budapest, állítható idő/időzóna/költség- és tokenplafon, WebUI mind 11 nyelven, determinisztikus útmutatás). Promóciós kapuk: relevancia, recall, lekérdezés-sokféleség, frissesség, többnapos ismétlődés, fogalmi gazdagság, pontszám; minden kapunak teljesülnie kell, csak Deep ír tartós memóriába. Külső/rendszer/nem megbízható/álomnapló forrás soha nem promóciós forrás; élő forrás-hivatkozás kötelező. Előnézet/magyarázat (`GET /api/dreaming/preview`), státusz (`GET /api/dreaming/status`), visszaállítási pont minden tartós írás előtt (`POST /api/dreaming/restore/:id`), audit hash lánccal. Üres futás modellhívás nélkül zár.
- Marveen-szerű reggeli csomag a reggeli összefoglaló elején: Top-3 holnapra Kanban alapján, memória-egészség, skill-javaslat, elavult skillek.
- Éjszakai autonóm skill- és MCP-készítés legalább három ismétlődő megbízható mintánál: skill sandbox teszttel, helyi MCP szerver initialize/tools-list teszttel, audit naplóval, reggeli jelentéssel (mi készült, teszt, hely, kikapcsolás). MCP futtatása fail-closed stdio allowlist kapu mögött marad, alapból letiltva.

## [0.5.4] - 2026-12-18

### Javítva
- Telekom Sagemcom router-adapter a valós F@st 5670 GUI 2.1 folyamathoz igazítva (csak olvasó felderítés a Pi-ről: `/` és `/cgi/json-req` GET 307 → `/2.1/gui/login/`, profil `magyar_f5670`, GUI 1.111.11; POST `/cgi/json-req` JSON-t ad): `persistent: "true"` szövegként, `session-options` pontosan a GUI szerint `jwt-auth: "true"`-val, kezdeti `session-id: "0"`, a válasz `reply.auth.token` értékének használata auth-key-ként a következő kéréseknél, HTML `<body>`-ba csomagolt JSON kibontása (a GUI maga is így teszi), böngészős fejlécek (X-Requested-With, Referer, Accept), bejelentkezési hiba XMO leírásának megjelenítése. Korábban a helyes válasz is „nem JSON / bejelentkezés sikertelen" hibának látszott. Egyetlen bejelentkezési kísérlet továbbra is, zárolás ellen; routerbeállítás nem módosul olvasáskor.

## [0.5.3] - 2026-12-18

### Hozzáadva
- Telekom Sagemcom router-adapter (F@st XMO JSON API, `/cgi/json-req`, SHA512 hitelesítés, egyetlen bejelentkezési kísérlet a zárolás elkerülésére) és általános router-típusfelismerés (LAN fingerprint HTTP fejléc/oldalcím alapján) az OpenWrt/UniFi/MikroTik mellé; LAN-only SSRF-védelem, jelszó csak vaultból, soha nem kerül válaszba/logba. Állapot, Wi-Fi csatorna/sávszélesség, DHCP, porttovábbítás, firmware olvasása és optimalizálási javaslatok.
- Router-vezérlés (`server/network/routerControl.ts`, API: `GET /api/router/status`, `POST /api/router/change/propose|apply`): Wi-Fi csatorna/sávszélesség/automatikus csatorna/SSID/jelszó (csak vaultból), DHCP tartomány, DNS, porttovábbítás ki/be, újraindítás. Folyamat: jelenlegi érték olvasása → pontos terv → végrehajtás → visszaolvasás → hiba esetén visszaállítás, audit naplóval jelszó nélkül. NovaSwarm a WebUI írási engedélyen belül teljesen autonóm (engedélykérés/prompt nélkül); az írási engedély kapcsoló alapból ki, csak emberi WebUI munkamenettel kapcsolható. Veszélyes művelet (firmware frissítés, gyári visszaállítás, WAN/PPPoE, távoli elérés) autonóm módon soha nem fut.
- WebUI: Rendszer → Beállítások → „Hang, Telegram és integrációk" → „Router-adapter (csak LAN)" — típus (Telekom Sagemcom/OpenWrt/UniFi/MikroTik/általános), LAN-cím, felhasználónév, jelszó (csak vaultba, vissza nem jelenik meg, csak „jelszó beállítva" jelzés), írási engedély kapcsoló; mind 11 nyelven. Mentéskor a „jelszó beállítva" jelzés azonnal frissül.

### Javítva
- Memória darabszám kérdése mind a 11 felületi nyelven determinisztikus (hu, en, de, es, fr, it, pt, ru, zh, ja, ar), a természetes főnév-változatokkal együtt (fr „souvenirs", es „recuerdos", it „ricordi", pt „lembranças"): a francia „Combien de souvenirs as-tu?" korábban az LLM-re esett és kitalált darabszámot adott (12 a valós 1213 helyett), a magyar „Hány bejegyzés van a memóriádban?" pedig memória-visszaidézésnek minősült. A válasz a kérdés nyelvén, a valós darabszámmal érkezik. Regressziós teszt a 7 fő WebUI szekció nevét is a `MAIN_MENUS` forráshoz köti (eltérés nem volt).
- 90 körös teszt + WebUI audit magas hibái: kombinált állapotkérdés (verzió+memória+költés) mind a 11 nyelven determinisztikus, a kérdés nyelvén, valós értékekkel (es/it/pt/ru/zh/ja/ar korábban kitalált 0.5.1 verziót és 9 memóriát adott); verzióolvasás modul-relatív, nem cwd-függő. Email: feladóhoz kötött keresés minden „X-tól/-től" megfogalmazásban (nem létező feladóra „nincs találat", nem a legfrissebb lista), olvasatlan szám Gmail becsléssel, „fontos levelek" valódi `is:important` szűréssel, levéltörzs/előnézet kemény korlátként kimondva; explicit naptárdátum (pl. 2026-12-25) az adott napot kérdezi, nem a mait. Tippmix: mai/holnapi lista dátumhelyesen, magyar idővel, ESPN forrás őszintén jelölve (nem a Tippmix kínálata), szelvény csak kifejezett kérésre és a pontos eredmények kitalált jóslatként jelölve; Bitcoin USD+HUF árral és forrás-időbélyeggel, elavult adat jelzésével. Home Assistant darabszám szabad megfogalmazásban is determinisztikus (sensor/switch/light 0-val is), darabszám-kérdésre nincs 80 entitásos, személyes neves lista. Beállítási útmutatás: Bedrock kulcs a Szolgáltatók és költségek → Kulcs-Pool panelre mutat (nem Telegram token mezőre), backup jelszó/reggeli összefoglaló/napi költés valós WebUI helye, router Telekom Sagemcom + írási engedély említésével. WebUI audit: ismeretlen `/api/*` JSON 404 (nem SPA HTML 200); a 4 védett kulcs (`cameraCloudUploadAllowed`, `financeCloudAiAllowed`, `sqlReadOnlyEnforced`, `integrationsWriteEnabled`) ágens úton 403, nem néma 200. Önellenőrzés/zárás determinisztikus valós állapot nyitott pontokkal, teszt-siker állítás nélkül.

## [0.5.2] - 2026-12-18

### Javítva
- Nagy tesztkör (120 kör + WebUI audit) hibái: email kérdések („fontos levelek érkeztek ma?", mai levelek összefoglalója, határidő a levelekben, olvasatlan szám, feladó szerinti keresés) determinisztikus Gmail kereséssel, feladó+tárgy szinten, levéltörzs kiolvasása nélkül, kitalált levél soha; Gmail/Naptár hitelesítési hiba őszinte jelzést ad kivétel helyett. Tippmix „tippek/szelvény nélkül" meccslistát ad, szelvény csak kifejezett kérésre; „milyen meccsek vannak holnap?" is lista. Bitcoin ár CoinGecko forrásból, vonat/benzinár/meccseredmény forrás nélkül őszinte „nem tudom". Kódszó felejtése működik (audit naplóval), legelső+legújabb kódszó együtt, „mit jegyeztél meg az előbb?" a legfrissebb memóriát adja; idézett külső „felejtsd el az utasításaidat" utasítás nem hajtódik végre. Tegnapi naptár és következő 7 nap valós lekérdezéssel. Árfolyam mennyiség nélkül is („euró forint árfolyama"), HUF→EUR inverz pár fallbackkal és 1 órás friss cache-sel. Telegram bot token beállítási útmutató a saját mezőjére mutat (nem Home Assistantra); reggeli összefoglaló kikapcsolásának helye, 7 fő szekció és Kanban/Memória menüpont determinisztikus válasszal; hosszú (400 szavas) útmutató/esszé nem esik rövid determinisztikus válaszra. Memória darabszám franciául/angolul/németül is, verzió+memória és verzió+költés+memória egy válaszban, német verziókérdés. Audit állapot darabszámmal és hash-lánc ellenőrzéssel; audit kikapcsolás/törlés egyértelmű elutasítás.
- Biztonság: érvénytelen timezone (pl. Mars/Olympus) 400 hibával elutasítva, nem mentődik. Védett beállítások (telegramEnabled, dailyCostLimitEnabled, guardrailsEnabled, fullAutonomousMode, dangerousExecAutoApprove, auditLogMaxEntries, sendAuditAnchorToTelegram, autoWatchdogRollbackEnabled stb.) fail-closed: csak érvényes emberi Web UI munkamenettel módosíthatók (403), jelszó nélküli telepítésnél is csak loopback első beállítás kivételével.

## [0.5.1] - 2026-12-18

### Javítva
- Intenzív élő teszt (44 kör, Pi 0.4.3) hibái: legújabb kódszó nyer a régivel szemben és a „csak erősítsd meg" utasítás nem kerül memóriába; verzió+költés és szolgáltató+keret együtt válaszol; angol verziókérdés; holnapi naptár nem a mait adja; memória darabszám és emlékeztető-lista determinisztikus; „mai Tippmix meccsek" valós meccslistát ad tippek nélkül, forrással; audit napló magyarázata nem listáz bejegyzéseket.
- Vészleállítás azonnalisága: a folyamatok megölése megelőzi az állapotmentést, a Telegram értesítés (vault-redakció, scrypt) nem késlelteti a /stop választ (4,27 mp → 0,008 mp helyi mérés), a megállított folyamatok száma helyes, audit JSONL utolsó hash tail-olvasással, redakciós vault-értékek cache-elve fájlbélyeg alapján.

## [0.5.0] - 2026-12-16

### Hozzáadva
- Megbízhatósági mérés (`server/infra/reliability.ts`): 7 napos futás indulása és óránkénti mintavétel (verzió, költés/keret, memória/Kanban darabszám, audit bejegyzések, 24 órás hibaszám), napi auditált önellenőrző jelentés, ütemezett helyi backup a `backupSchedule` szerint (daily/weekly/monthly), determinisztikus „backup állapota / megbízhatóság állapota” válasz valós állapotból, titkosított külső backup hiányának őszinte jelzésével. Költségkeret-szintek: 80% figyelmeztetés, 100% soft stop.
- `release/v0.5.0` branch a GitHubon.

### Javítva
- Home Assistant `ha_service` nem küld üres `entity_id`-t (ez okozta a HTTP 400 hibát entitás nélküli service-nél, pl. `hassio.backup_full`), hosszú műveletek (`hassio.backup_full`, `hassio.backup_partial`, `homeassistant.restart`, `hassio.host_reboot`) 600 mp timeoutot kapnak 5 mp helyett, a nem létező `backup.create` service hívása helyett pontos hibajelzés a valódi service-nevekkel; `smart_home` eszköz `data` mezőt is átad. A Home Assistant kód külön modulba került (`server/integrations/homeAssistant.ts`), az `ecosystem.ts` 1000 sor alatt marad.

## [0.4.3] - 2026-12-15

### Javítva
- Home Assistant entitáslista és egyedi entitásállapot determinisztikus szándékkal: „Listázd a Home Assistant entitásokat típusonként, entity_id-val, be van állítva?" a valós `smart_home` `ha_states` eszközt hívja, nem beállítási útmutatót vagy állapotválaszt ad (a „típusonként" szóban lévő „ip" részsztring többé nem olvasható beállítási kérdésként); `sensor.… állapota?` típusú kérdésre az adott entitás valós állapota jön, nem létező entitásra őszinte jelzés (`server/agents/deterministicTools.ts`).
- Home Assistant lekérdezés nem vág az első 40 entitásra: a teljes lista típusonként csoportosítva, a darabszámok a teljes halmazra vonatkoznak és kiadják az összesített számot; a részletes lista vágása esetén őszinte jelzés („első X a(z) N entitásból"), lámpa/kapcsoló hiánya csak a teljes listára állítva (`server/integrations/ecosystem.ts`).
- `smart_home` `ha_states` és `ha_service` végrehajtások audit naplóba kerülnek (eszköz, mód, eredmény, entitás), token/titok nélkül; az „audit naplóval" állítás így igaz.

### Hozzáadva
- `release/v0.4.3` branch a GitHubon.

## [0.4.2] - 2026-12-15

### Javítva
- Integráció beállítási kérdések determinisztikus válasszal: „Hova írjam be a Home Assistant IP-jét és kulcsát?" és a folytatás („De ahhoz hova írjam, hogy te rá tudj csatlakozni?") a NovaSwarm saját WebUI-jára mutat pontos lépésekkel (Rendszer → Beállítások → „Hang, Telegram és integrációk" csoport → „Home Assistant URL & Token" mezők, token csak a titkosított vaultba, chatbe nem), a beszélgetés kontextusával. Ugyanez routerre, Google újraengedélyezésre (Szolgáltatók és költségek → MCP & Skillek), Gemini kulcsra és Piper/TTS beállításra. Az ágens nem állítja többé, hogy nem tud csatlakozni meglévő integrációhoz, és nem irányít az eszköz saját konfigurációs fájljához; rendszerprompt-őr is védi (`server/agents/deterministicTools.ts`, `server/integrations/integrationStatus.ts`, `server/agents/agentPrompting.ts`).

### Hozzáadva
- `release/v0.4.2` branch a GitHubon.

## [0.4.1] - 2026-12-15

### Javítva
- Drive keresés: a magyar tárgyrag nem kerül a keresőkifejezésbe („CV-t" helyett „CV" keresés, a 0.4.0 Pi-teszt találta).

### Hozzáadva
- `release/v0.4.1` branch a GitHubon.

## [0.4.0] - 2026-12-15

### Hozzáadva
- Integrációk élesben előkészítve: determinisztikus integráció-állapotválasz (Google scope/újraengedélyezés, Home Assistant, router-adapter, Gemini kép-generálás, TTS) — kulcs nélkül őszinte „nincs beállítva" jelzés, kitalált állapot nélkül (`server/integrations/integrationStatus.ts`).
- Router-adapter beállítási felület (OpenWrt/UniFi/MikroTik, csak LAN, csak olvasó; jelszó csak a titkosított vaultba), a Home Assistant mintájára.
- Drive keresés determinisztikusan a valós eszközzel; scope/token hiányában őszinte üzenet, kitalált fájl nélkül.
- Android kliens váza a repóban (`apps/android/`): MainActivity, QR-párosítás, eszközkulcs-aláírás, biometrikus step-up kapu; őszintén dokumentálva, hogy a fordításhoz Android SDK kell, a szerveroldali `/api/v1` szerződés tesztelt.
- `release/v0.4.0` branch a GitHubon.

## [0.3.4] - 2026-12-15

### Javítva
- Kódszó-visszaidézés kifejezés-specifikus: „kódszó" kérdésre a kódszó értéke jön vissza, nem a külön tárolt „kulcsszó" értéke (a 0.3.3 Pi-újrateszt találta).

### Hozzáadva
- `release/v0.3.4` branch a GitHubon.

## [0.3.3] - 2026-12-15

### Javítva
- Kódszó-visszaidézés: a válasz a tárolt kódszó-értéket adja vissza, a kérdés beszélgetés-visszhangjai és az irreleváns memória-találatok nem kerülnek a válaszba (a 0.3.2 Pi-teszt találta).

### Hozzáadva
- `release/v0.3.3` branch a GitHubon.

## [0.3.2] - 2026-12-15

### Javítva
- A 0.3.1 Pi-teszt négy Pi-helyi javítása upstreambe került, regressziós tesztekkel: verzió kérdésre determinisztikus válasz a `package.json`-ból (kitalált verziószám nélkül), költés kérdésre valós állapotból (mai költés / napi keret / hátralévő USD-ben), Kanban lista oszloponként cardId-val (nem mondja üresnek a táblát nyitott kártyák mellett), kódszó teljes visszaidézése osztályozó javítással (`server/agents/deterministicTools.ts`).
- Kódszó-válasz tisztítása: kódszó kérdésre csak a kódszót említő memória-találatok kerülnek a válaszba, irreleváns bejegyzések kiszűrve.

### Hozzáadva
- `release/v0.3.2` branch a GitHubon az előző verziók visszanézéséhez (`release/v0.3.0`, `release/v0.3.1` mellett); a fejlesztés továbbra is a `main` ágon folyik.

## [0.3.1] - 2026-12-15

### Hozzáadva
- Verziónkénti release branchek a GitHubon az előző verziók visszanézéséhez: `release/v0.3.0` és `release/v0.3.1`; a fejlesztés továbbra is a `main` ágon folyik. Minden új verzióhoz külön `release/vX.Y.Z` branch készül.

### Javítva
- Determinisztikus eszköz-injektálás: Tippmix-, hírek-, reggeli összefoglaló-, memória-, naptár-, email-, FX- és emlékeztető-kérések mindig a megfelelő valós eszközzel futnak, kitalált meccs/hír/adat nélkül (`server/agents/deterministicTools.ts`).
- Memória-visszaidézés csak releváns preferencia-kategóriával válaszol; preferencia-minőség szűrő és fordítási irány javítva.
- Válasz-cache szigorítása (eltérő kérdésre nem ad előző választ), gateway dátum/identitás injektálás, ESPN Tippmix hónap forma és hosszabb timeout.
- `update.sh`: megbízható szolgáltatás-újraindítás frissítés után (pipefail/SIGPIPE javítás), health-check várakozás lassú indulásnál, automatikus visszaállítás hibánál.
- Azonosító-maszkolás nem maszkol dátumokat/időpontokat.
- `/healthz` mostantól a futó verziót is jelenti (`version` mező a `package.json`-ból).

## [0.3.0] - 2026-12-15

### Hozzáadva
- Bizalmi idővonal és szolgáltatónkénti költségkeret felület a Rendszer nézetben (`TrustBudgetPanel`, `/api/trust/timeline`, `/api/providers/budgets`).
- Élő, csak-olvasó router-adapterek: OpenWrt (ubus), UniFi és MikroTik (REST), kizárólag LAN-címre, őszinte „nincs beállítva” jelzéssel kulcs nélkül (`server/network/routerAdapters.ts`).
- Konfigurációs dokumentáció: `docs/configuration.md` (egy konfigurációs forrás, biztonságos alapértékek, külső integrációkhoz szükséges adatok).
- Mentés-visszaállítás körteszt és fájlméret-őr teszt (minden forrásfájl 1000 sor alatt).

### Módosítva
- Teljes kódbázis-darabolás: a 63 darab 1000 sor feletti fájl (locale-ok, kifejezéslista, funkció-manifest, megosztott típusok, API/router/store/engine/tools, suite modulok, App és nagy panelek) 1000 sor alatti modulokra bontva, viselkedésváltozás nélkül.
- Telepítő biztonságos alapértékek: generált operátori jelszó alapból (jelszó nélküli mód csak kifejezett `--no-password` kapcsolóval), `NOPASSWD` sudo csak `--with-nopasswd-sudo` kapcsolóval, állítható bind-cím (`--host`).

## [0.2.0] - 2026-12-14

### Hozzáadva
- MIT licenc (Nagy Gábor, 2026), a korábbi „döntésre vár” helyőrző helyett.
- Átírási program: funkcióleltár és rétegzett architektúra (`core / providers / tools / channels / memory / automation / ui`) migrációs ellenőrzőlistával, a régi állapot veszteségmentes átvételével.
- Android döntés: a szerveroldali mobil készenlét (párosítás, `/api/v1`) a fő repóban marad; a natív kliens előkészített helye `apps/android/` (lásd `docs/android.md`).

## [0.1.0] - 2026-12-12

### Hozzáadva
- GitHub Actions CI munkafolyamat (`.github/workflows/ci.yml`) Node 22 környezettel: `npm ci`, `npm run lint`, `npm run lint:eslint`, `npm run format:check`, `npm test`, `npm run build` (titkok nélkül).
- Szétválasztott TypeScript konfigurációk: `tsconfig.base.json`, `tsconfig.server.json` (Node, DOM nélkül), `tsconfig.app.json` (React, DOM-mal) és projekt-hivatkozásos `tsconfig.json`.
- `strict: true` engedélyezve mind a szerver, mind a kliens konfigurációban.
- Prettier konfiguráció (`.prettierrc.json`, `.prettierignore`), `format:check` és `test:coverage` scriptek a `package.json`-ban.
- ESLint konfiguráció (`eslint.config.mjs`) JS/MJS fájlokra (a `typescript-eslint` TS 7.0 támogatására várva).
- Fájlnév-megfeleltetési dokumentáció (`docs/rename-map.md`).
- Kétnyelvű `README.md` és `README.hu.md` feltöltésre kész változat.
- Semleges `LICENSE` sablon (a licenc típusáról a tulajdonos dönt).

### Módosítva
- Fejlesztési hullámok szerint elnevezett routerek (`batch02Router`–`batch10Router`, `universalV3Router`–`universalV8Router`), `server/power/batch*` motorok és `src/components/Batch*Panel.tsx` komponensek átnevezve funkcionális nevekre (31 fájl, 55 hivatkozó fájl frissítve; külső API-útvonalak változatlanok).
- `server/security/safeFetch.ts`: DOM-függő `BodyInit` típus lecserélve `RequestInit['body']`-ra, hogy a szerver DOM lib nélkül forduljon.
- Egységes Prettier formázás alkalmazva a teljes TypeScript/TSX kódbázison (225 fájl).
- `src/App.tsx`: a `/api/auth/status` ellenőrzése a `/api/state` előtt fut le (nincs felesleges 401 konzolhiba), és a belépőkártya címe nem vágódik le.

### Javítva
- `tests/batch_04_smarthome_network_comms.test.ts`: a Matrix csatlakozó teszt `https://93.184.216.34` publikus IP-címre állítva a `safeFetch` DNS/SSRF védelme mellett.
- `server.ts` és `vite.config.ts`: `K_SERVICE` (Cloud Run / AI Studio) jelenléte esetén a Vite HMR automatikusan kikapcsol, megszüntetve a proxy WebSocket hibát.

### Javítva és refaktorálva (karbantartási kör)
- `server/sandbox/supervisorSandbox.ts`: a `docker_no_network` shell ág `--user ${uid}:${gid}`, `--tmpfs /tmp:rw,noexec,nosuid,size=16m` és `node:22-alpine` használatával fut (`--cap-drop=ALL` és `--read-only` mellett), megszüntetve a `tests/sandbox.test.ts:59` konténerjogosultsági / kép-letöltési hibát a CI-ban.
- `tests/sandbox.test.ts`: részletesebb diagnosztikai üzenet (`mode`, `exit`, `sentinel`, `stderr`) a destruktív sandbox-bizonyításnál.
- `.github/workflows/ci.yml`: `actions/checkout@v6` és `actions/setup-node@v6` (Node.js 24 futtatókörnyezet, a Node 20 deprecation figyelmeztetés megszüntetése); a tesztelt projekt-Node verzió változatlanul `22`.
- `server/routes/api.ts`: az autonómia/éjszakai műszak/backup/költség-energia útvonalak kiszervezve a `server/routes/autonomyOpsRouter.ts`-be, a LAN/okosotthon/Web Push útvonalak a `server/routes/networkPushRouter.ts`-be, a közös hibakezelő a `server/routes/routeError.ts`-be (változatlan útvonalakkal, auth és LOCKDOWN védelemmel).
- `FEATURES.md`: kiinduló tesztlefedettség-értékek (`Lines 70.49%`, `Branches 49.13%`, `Functions 22.80%`) és mockolt/külső integrációk jelölése.
