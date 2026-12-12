# NovaSwarmNextGenHydrogen: megerősítés, takarítás és új menüszerkezet (prompt a kódoló AI-nak)

Válaszolj magyarul. Külön branch (feature/menu-and-hardening), szakaszonként külön commitok, mindegyikhez teszttel (tests/). Minden szakasz végén: `npm run lint && npm test && npm run build` zöld; az installer végpontig tartó tesztje (tests/installer_e2e.test.ts, jelszóval és jelszó nélkül) zöld marad. A végén AUDIT.md, README és FEATURES.md frissítés. Ne találj ki hibát, és ne jelents késznek olyat, ami nem működik: amit itt nem lehet ellenőrizni, azt jelöld „nem ellenőrizhető élesben"-ként.

## 0) VÁLTOZTATHATATLAN SZABÁLYOK (minden eddigi követelmény)

- Saját LAN, sima HTTP; HTTPS kötelezővé tenni tilos. A webes jelszó opcionális (jelszó nélkül is teljes értékű telepítés). Host allowlist, origin-ellenőrzés, rate limit, Telegram chat-ID allowlist érvényben marad.
- Az installer zéró kézi lépéses marad. A package-lock.json tartalmazza az összes platform natív kötését (linux-arm64-gnu is); `npm ci` és `npm install` hibátlan.
- Totális autonómia mód és három sérthetetlen garancia (append-only audit-napló, vészleállító, biztonsági visszaállítás), watchdog, megszakító, költségkeret, döntési napló változatlan. Külső tartalom mindig nem megbízható adat. MCP/skill/modul telepítés szabályai (szerveroldali forrás- és kockázatmegállapítás, szigorú fehérlista) változatlanok.
- Minden modellhívás kizárólag a központi routeren megy át; a kulcs → modell → helyi Ollama → sor logika változatlan.
- **Funkcióvesztés tilos.** A menü- és beállítás-átszervezés nem törölhet és nem módosíthat működést. A funkciójegyzék-teszt (minden funkció elérhető a menüből és a parancspalettán, ≤ 3 kattintás) végig zöld marad.

## 1) KÖZÖS, BIZTONSÁGOS KIMENŐ HTTP-RÉTEG (safeFetch)

Hiba: 11 fájlban van közvetlen `fetch(` URL-védelem nélkül (server/automation/workflowsAndProductivity.ts, federation/bridge.ts, channels/connectors.ts, network/deviceDiscoveryAndAdapters.ts, network/networkDiagnosticsSuite.ts, telegram/bot.ts, power/devOpsStudio.ts, power/batch5AutonomyEngine.ts, infra/networkAndCluster.ts, infra/batch4PiHardwareAndNet.ts, infra/superAdmin.ts; ellenőrizd a teljes listát újra). Egy prompt-injekciós vagy hibás szabály így belső címeket kérdezhet le a Pi-ről.

Javítás:
- Új modul: server/security/safeFetch.ts, ez az EGYETLEN hely, ahol kimenő HTTP megy (a szolgáltatói hívások a routerben is ezen át, a szolgáltató-hosztok fehérlistájával).
- Profilok: `public` (csak nyilvános címek), `lan` (RFC1918 megengedett, de csak a konfigurált célra), `fixed-host` (pl. api.telegram.org). Mindegyik profil tiltja: nem http/https sémát (file:, ftp:, gopher:), loopback- és link-local címet, a felhő-metaadat címeket (169.254.169.254, fd00:ec2::254 stb.), a NovaSwarm saját portját/API-ját (vezérlősík-védelem), a szám-alakú és kódolt IP-trükköket (decimális/hexa/oktális IP, IPv6-mapped IPv4, userinfo `@`-trükk).
- DNS-rebinding védelem: a nevet feloldás után ellenőrizd, és a kapcsolatot a már ellenőrzött IP-re nyisd (vagy a kapcsolat előtt újra ellenőrizd). Átirányítás: kézzel követve, legfeljebb 3, minden lépésnél újraellenőrizve, hitelesítő fejléc átirányításkor nem megy át más hosztra.
- Korlátok: időkorlát, maximális válaszméret (stream-elve megszakítva), megengedett content-type-ok funkciónként, nem megy át a nem megbízható tartalomból jövő utasítás.
- Minden hívás audit-naplózva (cél-host, profil, eredmény; titkok nélkül). A szabálymotor HTTP-művelete, a webhookok és az ágens-eszközök (http_get/http_post) is ezen mennek.
- Statikus teszt: a server/ alatt (a safeFetch.ts-en kívül) nincs közvetlen `fetch(`, `http.request`, `https.request`, `undici` hívás; a teszt bukjon el az új közvetlen hívásra.
- Tesztek: privát és loopback IP, metaadat-cím, DNS-rebinding szimuláció (az első feloldás nyilvános, a második privát), átirányítás belső címre, file:// séma, méretkorlát, időkorlát, kódolt IP-formák, userinfo-trükk, a konfigurált LAN-eszköz elérése a `lan` profillal, a Telegram `fixed-host` profil.

## 2) A KVÍZ STÚDIÓ (TIKTOK) ELTÁVOLÍTÁSA

A Kvíz Stúdió (server/quiz/*, ~3000 sor: TikTok-csatlakozó, streamer, TTS, adatbázis) bekerült, de a tulajdonos elvetette. Távolítsd el teljesen: a server/quiz könyvtárat, a hozzá tartozó API-végpontokat, UI-fület (`quiz_studio`), funkciójegyzék-bejegyzést (`quiz-studio-tiktok-live`), a feature flaget (`quiz.tiktokStudio`), a teszteket, a nyelvi szövegeket (minden nyelven), az installer és a CLI maradványait (`--with-quiz-studio`, `quiz-streamer doctor`), a README/FEATURES/AUDIT említéseit, és a package.json-ból a csak ehhez kellő függőségeket (pl. TikTok-csatlakozó, ha van), majd frissítsd a package-lock.json-t úgy, hogy az arm64 kötések megmaradjanak. **NE töröld** a „Kvíz generálás a saját jegyzetekből" funkciót (`learning-note-quiz`, tanulókártya/kvíz a jegyzetekből), mert az egy másik funkció. Teszt: a jegyzékben nincs `quiz-studio` bejegyzés, a `learning-note-quiz` megvan és működik, a repóban nincs `tiktok` hivatkozás, az installer nem kínál kvíz-opciót, a build és az összes teszt zöld.

## 3) A „300/300 KÉSZ" ÁLLÍTÁS FUNKCIÓNKÉNTI ELLENŐRZÉSE

A FEATURES.md szerint mind a 300 funkció kész. Ellenőrizd mindegyiket bizonyítékkal, ne a saját korábbi állításod alapján:
- Minden funkcióhoz add meg: stabil belső azonosító (F-szám csak itt és a kódban, lásd a 4. szakaszt), felhasználói név, modul és fájl:sor, a fedő teszt neve, a UI belépési pont (főmenü > almenü) és a státusz.
- Státuszok: **működik (tesztelve)**, **adapter + mockolt teszt (élesben nem ellenőrizhető)**, **részben**, **váz/üres** (nincs valódi logika), **hiányzik**. A vázat és a hiányzót vagy valósítsd meg (valódi logikával és teszttel), vagy állítsd vissza „nincs kész" státuszra, de ne hagyd késznek jelölve.
- Különösen vizsgáld a hardver-/szolgáltatófüggő funkciókat (UPS/NUT, SNMP, ébresztőszó, beszédfelismerés, OCR, Zigbee/Z-Wave, MQTT, Home Assistant, Plex/Jellyfin, Pi-hole, Immich/Paperless, naptár/levelezés, push, külső mentés): legyen valódi adapter, hibakezelés és mockolt teszt, és a „nem ellenőrizhető élesben" lista tartalmazza őket.
- Automatikus őr (tests/features_audit.test.ts): minden F-azonosítóhoz van jegyzék-bejegyzés, legalább egy teszt hivatkozik rá, a modul exportál valódi (nem állandó értéket visszaadó) logikát (használj egyszerű heurisztikát, pl. a függvények nem csak üres tömböt/objektumot adnak vissza), és a státusz a táblázatban egyezik a ténylegessel.
- Az eredményt a FEATURES.md-ben és az AUDIT.md-ben közöld (összesítő: hány működik, hány adapter-mock, hány részben, hány javítva ebben a körben).

## 4) A FELÜLET NEVEINEK TAKARÍTÁSA (nincs fejlesztői jelölés a felhasználónak)

- **Az F-sorszámok (F001–F300) tűnjenek el MINDEN felhasználónak látható szövegből**: funkciónevekből, panel- és oldalcímekből, kártyákból, jelvényekből, a parancspaletta bejegyzéseiből, súgóból, tooltipekből, értesítésekből, hibaüzenetekből és minden nyelvi fájlból (src/locales/*). Jelenleg ~812 előfordulás van a src/ alatt (a featureManifest.ts-ben 269 névben, pl. „Belépési Előzmények & Új Eszköz Riasztás (F081)", és sok panelfejlécben).
- A belső azonosító maradjon (a jegyzék `id`, egy külön `devRef: 'F081'` mező, a FEATURES.md és a tesztek), a felhasználó számára viszont ne látszódjon. Készíts egy leképezést (docs/feature-map.md): felhasználói név ↔ belső azonosító ↔ modul.
- Más fejlesztői jelölések is tűnjenek el a felületről: „Batch…", „Hydrogen", „Singularity", „Apex Lab", „Universe", „Omni", „Studio" felesleges halmozása, felesleges `&` és angol-magyar keverés. Egységes, egyszerű, magyar elnevezések: legfeljebb 2–4 szó, főnév vagy főnév+ige („Belépési előzmények", „Kulcsok állapota", „Éjszakai jelentés"), egy mondatos leírás.
- Teszt (tests/ui_no_dev_markers.test.ts): a nyelvi fájlok értékeiben, a jegyzék `name`/`description` mezőiben és a komponensek JSX-szövegeiben nincs `\bF\d{3}\b`, „Batch", „Singularity", „Apex" jelölés (a `id`/`devRef` mezők és a kommentek kivételek). A teszt bukjon el egy új ilyen szövegre.

## 5) ÚJ MENÜSZERKEZET: ALSÓ MENÜSOR + OLDALSÓ HAMBURGER MENÜ

Cél: egyszerűbb, áttekinthetőbb navigáció, funkcióvesztés nélkül.
- **Felső sáv**: bal oldalon hamburger gomb (☰), középen az aktuális oldal címe, jobb oldalon kereső/parancspaletta gomb és az értesítések (függő jóváhagyások, riasztások). Egyszerű, nem zsúfolt.
- **Oldalsó hamburger menü (drawer)**: **minden funkció innen is elérhető**: főmenük → almenük → funkciók fa-szerkezetben (összecsukható csoportok, a kinyitott állapot megmarad), kereső a tetején (találatnál a csoport kinyílik), „Kedvencek" és „Legutóbb használtak" szekció, állapotjelzők (pl. függő jóváhagyás száma, piros/zöld rendszerállapot), „Funkciók" (modul-kapcsolók), „Beállítások", a legalján a vészleállítás gomb és a jelszó/belépés állapot. Mobilon a képernyő ~85%-a, balról húzással és a gombbal nyílik, kívülre koppintásra vagy Esc-re zár, fókuszcsapda és billentyűzet-kezelés. Asztali nézetben rögzíthető (pin), összecsukható.
- **Alsó menüsor (bottom bar)**: alapból 5 elem: Ma, Beszélgetés, Ágensek, Eszközök és otthon, Automatizmusok. Az „Alsó menü testreszabása" a Beállítások > Megjelenés alatt: a felhasználó legfeljebb 5 elemet választ a főmenük és a kedvencek közül. Tapintható méret ≥ 44 px, safe-area (iPhone/Android bevágások) tiszteletben tartva, a tartalom nem csúszik alá, a billentyűzet megnyitásakor a sáv elrejtődik, az aktív elem jól látható. Asztali nézetben alapból elrejthető/megjeleníthető kapcsolóval.
- A mostani, több szintű, egymásba ágyazott fülsávok és a duplikált navigáció megszűnik: egy oldalon legfeljebb egy szint szegmentált fül (ha szükséges) látszik, a többi a drawerben van.
- **Elérhetőségi garancia:** a funkciójegyzék minden eleme megtalálható a drawer fájában ÉS a parancspalettán; kezdőlapról legfeljebb 3 koppintás (☰ → főmenü → funkció). A funkciójegyzék-teszt ezt ellenőrizze a drawer renderelt fájára is (a jegyzék elemei = a drawer elemei, egy sem hiányzik, nincs duplikátum, nincs árva panel).
- Átmenet: a régi útvonalak és hash-ek (pl. Telegram-linkek, értesítések) átirányítással működjenek tovább; a mentett kedvencek és nyitott fülek a jegyzék alapján kerüljenek át az új helyre. Nyelvi hiányjelző marad, hiányzó fordítás nem törhet teszteket.
- Teszt és képernyőképek: a drawer, az alsó sáv, a kereső és a testreszabás komponens-/renderelési tesztjei; mobil- és asztali képernyőképek a PR-ban (ha a környezetben nem futtatható böngésző, jelöld „nem ellenőrizhető"-ként).

## 6) KEVESEBB, EGYÉRTELMŰBB BEÁLLÍTÁS (a működés változatlansága mellett)

- **Leltár:** készíts beállítás-leltárt (docs/settings-inventory.md): minden beállítás azonosítója, hely, alapérték, típus, hatás és szint. A leltár számai (hány beállítás volt) kerüljenek az AUDIT.md-be.
- **Szintek:** minden beállítás kap szintet: **Alap** (a leggyakoribb, szekciónként legfeljebb 8), **Haladó** (lenyílóban), **Szakértő** (külön, alapból elrejtett „Szakértői beállítások" oldalon, a CLI-ből és az API-ból is elérhető: `novaswarm config get/set`). Semmi nem törlődik: ami eltűnik a fő nézetből, az a Haladó/Szakértő szinten és a kereséssel továbbra is elérhető.
- **Előbeállítások a sok kapcsoló helyett:** összevonás profilokká, ahol logikus: Autonómia (Biztonságos / Önálló / Teljes), Értesítések (Csendes / Normál / Részletes), Biztonság (Alap / Szigorú), Teljesítmény (Pi-takarékos / Normál / Maximum), Modell-routing (Takarékos / Kiegyensúlyozott / Maximum minőség). Az egyedi értékek „Egyéni" állapotként megmaradnak.
- **Okos alapértékek:** ahol a rendszer ki tudja számolni (pl. időkorlátok, erőforrás-limit, modellválasztás, Ollama paraméterek), ott a számértékek mezője alapból automatikus, a kézi felülírás a Haladó szinten van.
- **Egyértelmű megfogalmazás:** minden beállításnál tömör magyar név, egy mondatos leírás, mértékegység, érvényes tartomány és „mi történik, ha módosítom" tipp; veszélyes beállításnál megerősítés. A beállítások szekciói egységes sorrendet és elrendezést kapnak.
- **Működés nem változhat:** az alapértékek és az eddigi hatások maradnak. Teszt: a beállítás-leltár minden eleme pontosan egy helyen jelenik meg a felületen (Alap/Haladó/Szakértő), minden beállításnak van azonosítója, alapértéke és szintje; az alapállapot (default state) pillanatképe megegyezik a korábbival, kivéve a dokumentált hibajavításokat; az Alap szint szekciónként ≤ 8 elemet mutat; a fő nézetben látható beállítások száma legalább a felére csökken (mérd és közöld az előtte/utána számot); a Haladó és Szakértő szintről minden beállítás keresheti és módosítható; a `novaswarm config get/set` minden szakértő beállításra működik.

## 7) MINŐSÉG ÉS ÁTMENET

- Minden szakasz külön commit, regressziós teszttel, amely a javítás nélkül elbukik. A tesztek ne igényeljenek valódi hálózatot, dockert vagy sudo-t (mockolj).
- Ellenőrizd a felületet böngészőben mobil és asztali méretben (ha a környezet engedi), és add a képernyőképeket a PR-hoz. Akadálymentesség: kontraszt, billentyűzet-navigáció, aria-címkék a drawerben és az alsó sávban.
- A README „A felület felépítése" fejezete frissüljön (hamburger menü, alsó sáv, kedvencek, Alap/Haladó/Szakértő szintek, `novaswarm config`).

## 8) BEADANDÓ

(a) PR szakaszonkénti commitokkal és képernyőképekkel; (b) frissített FEATURES.md (funkciónkénti, bizonyítékokkal alátámasztott státusz), AUDIT.md (fájl:sor, hiba/javítás, a beállítás-leltár előtte/utána számai), README, docs/feature-map.md, docs/settings-inventory.md; (c) „nem ellenőrizhető élesben" lista; (d) rövid lista arról, amit nekem kézzel kell tennem vagy jóváhagynom (pl. az új menünevek, az alsó sáv alapértelmezett 5 eleme).
