# NovaSwarm: alkalmazás-előkészítés és Android-app, biztonságos távoli eléréssel (prompt a kódoló AI-nak)

Válaszolj magyarul. Külön branch (feature/mobile-remote), szakaszonként külön commitok, mindegyikhez teszttel (tests/). Minden szakasz végén: `npm run lint && npm test && npm run build` zöld, az installer végpontig tartó tesztje (jelszóval és jelszó nélkül) zöld marad. A végén AUDIT.md, README (angolul és magyarul), FEATURES.md és docs/ frissítés. Ne találj ki hibát, és ne jelents késznek olyat, ami nem működik: amit ebben a környezetben nem lehet ellenőrizni (valódi telefon, valódi router/UPnP, CGNAT, Play Áruház), azt jelöld „nem ellenőrizhető élesben"-ként, és adj hozzá önellenőrző parancsot vagy ellenőrzőlistát.

## 0) CÉL

A tulajdonos Androidos telefonról, a világ bármely pontjáról **teljes mértékben** tudja vezérelni a NovaSwarmot, és a telefon összerendelése a szerverrel (párosítás) a lehető legnagyobb mértékben automatikus legyen: QR-kód beolvasása után a hálózati és minden szükséges beállítás magától álljon össze. Két munkaterület van: (A) a szerver (alkalmazás-előkészítés: API, eszközhitelesítés, párosítás, távoli elérés modul), (B) az Android-alkalmazás.

## 1) MEGLÉVŐ SZABÁLYOK, AMIKET NEM SÉRTHET

- A LAN-on a rendszer sima HTTP-n fut, a webes jelszó opcionális marad, jelszó nélküli telepítés is teljes értékű. **A távoli elérés ettől függetlenül mindig eszközhitelesítést kér**: a LAN-os jelszó nélküli mód soha nem terjedhet ki a távoli kapcsolatra.
- A Totális autonómia három garanciája (append-only audit-napló, vészleállító, biztonsági visszaállítás), a watchdog és a megszakító érintetlen. Külső tartalom nem megbízható adat.
- Minden modellhívás a központi routeren megy át. Titkok csak a titkosított vaultban, naplóban maszkolva. Minden kimenő hívás a közös biztonságos kimenő HTTP-rétegen (safeFetch), ha az már megvan a repóban.
- Az installer „zéró kézi lépéses" marad; az új funkció **opt-in** (`--with-remote-access`, alap: ki), de ha a felhasználó kéri, mindent magától telepít és beállít, majd ellenőriz.
- A funkció a modul-rendszeren át épül be (feature flag, lusta betöltés, erőforrás-költségvetés), a funkciójegyzékben szerepel („Rendszer és biztonság" alatt „Távoli elérés és telefonok"), kereshető a parancspalettán, és a felhasználónak látható szövegekben nincs fejlesztői jelölés (F-szám, „Batch" stb.).
- Saját, kriptográfiai primitívet NE írj: csak elfogadott, auditált könyvtárakat használj (WireGuard, Noise-implementáció, Android Keystore, libsodium/Tink), és a protokoll-döntéseket indokold az AUDIT.md-ben.
- A tesztek mockolják a hálózatot, a routert, a DNS-t, a Dockert és a `sudo`-t.

## 2) BIZTONSÁGI ALAPELVEK A TÁVOLI ELÉRÉSHEZ (kötelező)

Egy gyökér-szintű autonómiájú ágens internetről elérhető vezérlése a rendszer legkockázatosabb funkciója, ezért:

1. **Alapból ki van kapcsolva**, és csak tudatos beállítással kapcsolható be (varázsló, megerősítéssel).
2. **Nincs nyilvánosan megnyitott HTTP-port.** A távoli forgalom kizárólag titkosított csatornán megy (VPN-alagút vagy végpontok közti titkosítású relé). A NovaSwarm webszerver továbbra is csak LAN-ra/alagút-címre hallgat.
3. **Eszközkulcs-alapú hitelesítés, nincs jelszó a távoli úton.** A telefon az Android Keystore-ban (StrongBox, ha van) generál kulcspárt; a szerver csak a nyilvános kulcsot tárolja. Minden kérés alá van írva (vagy a kapcsolat kölcsönösen hitelesített), visszajátszás ellen (nonce + időbélyeg + sorszám) védve.
4. **Párosítás csak megbízható helyzetből:** vagy a LAN-ról (a szerver által megnyitott, 5 perces, egyszer használatos párosítási ablakban), vagy egy már párosított, teljes jogú eszköz jóváhagyásával. Távolról, ismeretlen eszközről párosítani nem lehet. Hibás kísérleteknél korlát és zár.
5. **Eszközönkénti jogosultsági szint:** `teljes`, `operátor` (minden, kivéve biztonsági beállítások, eszközkezelés és titkok), `jóváhagyó` (csak a függő kérések jóváhagyása/elutasítása és állapot), `megfigyelő` (csak olvasás). Az eszköz jogosultsága bármikor módosítható vagy visszavonható; a visszavonás azonnal érvényes (futó kapcsolatok is megszakadnak).
6. **Lépcsőzetes (step-up) megerősítés érzékeny műveletekhez:** biztonsági beállítás módosítása, autonómia-szint váltása, vészleállítás feloldása, titkok/kulcsok kezelése, eszközök kezelése. A szerver ilyenkor kihívást küld, amit a telefon csak biometrikus azonosítás (BiometricPrompt, Keystore `setUserAuthenticationRequired`) után ír alá; a megerősítés időkorlátos és egy műveletre szól.
7. **Értesítés és napló:** minden távoli munkamenet, új eszköz párosítása, jogosultság-változás és step-up az append-only audit-naplóba kerül (eszköz-azonosító, hálózati útvonal, eredmény), és a Telegramra/értesítési csatornára is megy. Gyanús mintára (új ország/hálózat, sok sikertelen próba) automatikus riasztás és szükség esetén az eszköz zárolása.
8. **A vészleállító a telefonról mindig elérhető** (nagy gomb az appban, értesítésből és widgetből is), a Totális autonómia vészleállítási állapotában is megmarad egy minimális távoli csatorna az állapotlekérdezéshez és a feloldáshoz (step-up megerősítéssel).
9. Inaktív eszközök automatikus lejárata (beállítható, alap 90 nap), a munkamenet-tokenek rövid életűek és megújíthatók.

## 3) SZERVER: ALKALMAZÁS-ELŐKÉSZÍTÉS (API ÉS ESZKÖZHITELESÍTÉS)

Meglévő alap: server/platform/openapi.ts (OpenAPI és tokenes külső hozzáférés), server/channels/webPush.ts, mDNS-használat az eszközfelderítésben. Hiányzik: eszköz-párosítás, eszközhitelesítés, felderítő végpont, távoli elérési modul. Építsd meg:

- **Verziózott API (`/api/v1`)** a mobilkliensnek, stabil szerződéssel: az OpenAPI-leírás generált és a tesztek a szerződést ellenőrzik (contract test), kompatibilitási szabály (a kliens `minServerVersion`/`apiVersion` ellenőrzése, érthető „frissítsd az appot/szervert" üzenet).
- **Felderítő végpont** (`/.well-known/novaswarm.json`, hitelesítés nélkül, minimális tartalommal): szerver-azonosító, verzió, képességek, párosítási ablak állapota. Nem szivárogtat érzékeny adatot.
- **mDNS-hirdetés** (`_novaswarm._tcp`) a LAN-os automatikus megtaláláshoz.
- **Párosítási protokoll:** (1) a tulajdonos a felületen vagy a CLI-ből (`novaswarm pair`) megnyit egy párosítási ablakot; a szerver egyszer használatos, rövid életű tokent és szerver-kulcsot generál; (2) a QR-kód tartalma: szerver-azonosító, a szerver nyilvános kulcsa/ujjlenyomata, a párosítási token, az elérési módszerek leírója (LAN-cím, mDNS-név, VPN/relé adatok, ha vannak), verzió; (3) az app beolvassa, generálja az eszközkulcsot, és a szerverre küldi a nyilvános kulcsot a token igazolásával; (4) a szerver jóváhagyja (jelzés a felületen és Telegramon), rögzíti az eszközt a kért jogosultsággal, és visszaküldi a további kapcsolódáshoz szükséges összes beállítást (VPN-peer konfiguráció, relé-adatok); (5) a token érvénytelenné válik.
- **Eszközkezelő API és felület:** párosított telefonok listája (név, jogosultság, utoljára látva, hálózati útvonal), jogosultság módosítása, visszavonás, párosítási ablak nyitása, QR megjelenítése, eszközönkénti napló.
- **Mobilra szabott végpontok:** áttekintő állapot (a „Ma" oldal adatai), jóváhagyási postaláda (függő kérések listája, jóváhagyás/elutasítás), gyorsműveletek, vészleállító és feloldás (step-up), beszélgetés, értesítések, fájlfeltöltés, a meglévő felület teljes elérése.
- **Valós idejű csatorna** (WebSocket/SSE) a hitelesített eszközöknek, újracsatlakozással és sorszámozott események (hiányzó események pótlása újracsatlakozás után).
- **Idempotencia-kulcsok** a műveletekhez (hálózat-kiesésnél ne fusson le kétszer), lapozás, ETag/gyorsítótár.
- **Értesítési átjáró:** alapértelmezés a Google-mentes megoldás (ntfy vagy UnifiedPush, önállóan üzemeltethető és LAN/VPN-en is működik), opcionális FCM feature flaggel; az értesítések műveletgombokat (Jóváhagy, Elutasít, Vészleállítás) kapnak, a tartalmuk érzékeny adatot csak minimálisan tartalmaz.
- **Host allowlist és Origin:** az alagút-címeket és a párosított relé-/VPN-címeket a szerver automatikusan felveszi az engedélyezett hosztok közé (és eltávolítja visszavonáskor); DNS-rebinding védelem érvényben marad.
- **Rate limit és anomália-észlelés** az eszközhitelesített végpontokon is.

## 4) SZERVER: TÁVOLI ELÉRÉS MODUL („ELÉRHETŐSÉGI LÉPCSŐ")

Az app több úton próbál csatlakozni, ebben a sorrendben, és automatikusan vált: **1) LAN (közvetlen)** → **2) VPN-alagút** → **3) relé (végpontok közti titkosítással)**. Szakaszolt megvalósítás (mindegyik külön feature flag, a szerver oldalon `novaswarm remote doctor` diagnosztikával):

- **A szakasz: LAN + párosítás.** mDNS-felderítés, QR-párosítás, eszközhitelesítés. (Ez az alap, távoli elérés nélkül is hasznos.)
- **B szakasz: Tailscale-integráció (a legegyszerűbb, CGNAT mögött is működik).** A szerver felismeri a telepített Tailscale-t, ha nincs, az installer felajánlja és (a tulajdonos által megadott auth key-jel vagy interaktív bejelentkezéssel) beállítja; a QR tartalmazza a MagicDNS-nevet/100.x címet; az app felismeri a Tailscale appot, és végigvezeti a bejelentkezésen. Nyilvános Funnel-t NE kapcsolj be. A Tailscale-fiók és a telefonos Tailscale-app egyszeri bejelentkezése nem automatizálható teljesen, ezt a varázslóban őszintén jelezd.
- **C szakasz: beépített WireGuard.** A szerveren `wg` interfész, minimális jogosultsággal: a telefon `AllowedIPs` értéke csak a NovaSwarm szolgáltatás alagút-címe (/32), nem a teljes LAN és nem az egész forgalom (split tunnel). Eszközönkénti kulcspár és PSK, a konfiguráció a párosításkor automatikusan átadódik az appnak. Automatikus hálózat-beállítás: UPnP/NAT-PMP/PCP UDP portleképezés a routeren (ahol engedélyezett), a tűzfalszabály (nftables/ufw) hozzáadása, a nyilvános IP és a router WAN IP összevetése **CGNAT-észlelésre**, dinamikus DNS-szolgáltató adapterek (DuckDNS, Cloudflare API szűk hatókörű tokennel; a tulajdonos adja meg a hitelesítő adatot, a vaultban tárolva), a végpont időszakos frissítése. Ha a feltételek nem teljesülnek (CGNAT, tiltott UPnP), a varázsló érthetően megmondja, miért, és a B vagy D szakaszt ajánlja. A telefonos alagútban a WireGuard roaming kezeli az IP-váltást.
- **D szakasz: önállóan üzemeltethető relé (opcionális).** Egy kis relé-szolgáltatás (Docker-kép és önálló bináris) egy általad bérelt/ saját VPS-re, amelyhez a szerver és az app is **csak kifelé** kapcsolódik, így portnyitás és CGNAT-probléma nélkül működik. A forgalom **végpontok közti titkosított** (Noise protokoll, a szerver nyilvános kulcsa a QR-ból rögzítve), a relé csak titkosított adatot és minimális metaadatot lát. A relé nem hozzáférési pont: nem tud hitelesíteni helyetted, a szerver és az app kulcsai nélkül nem olvas és nem módosít. A VPS-t a tulajdonosnak kell biztosítania; ezt a varázslóban jelezd.
- **Kapcsolat-kezelő logika** (megosztott specifikáció, a szerveren és az appban egyaránt tesztelve): útvonal-prioritás, egészség-ellenőrzés (heartbeat), gyors visszalépés, exponenciális újrapróbálás, hálózatváltás-kezelés (Wi-Fi ↔ mobilnet), a legutóbb működő útvonal gyorsítótárazása.
- **`novaswarm remote doctor`:** ellenőrzi a WireGuard interfészt, az UPnP-leképezést, a DDNS feloldását, a CGNAT-állapotot, a tűzfalat, az idő pontosságát (NTP), a relé elérhetőségét, és olvasható „mit javíts" jelentést ad.

## 5) ANDROID-ALKALMAZÁS (android/ mappa a repóban)

**Technológia:** Kotlin, Jetpack Compose, hibrid felépítés: **natív héj + a meglévő reszponzív felület WebView-ban**, hogy minden funkció az első naptól elérhető legyen a telefonról, a kritikus részek pedig natívak. minSdk 26, a legfrissebb targetSdk, R8, nincs analitika és nyomkövető, minimális engedélyek.

**Natív részek:**
- Üdvözlő és párosítási folyamat: QR-olvasás (CameraX + ML Kit vagy ZXing), az eszközkulcs generálása Keystore-ban (StrongBox, ha van), a szerver ujjlenyomatának rögzítése és megjelenítése, a párosítás állapotának követése, majd az összes kapcsolat-beállítás automatikus alkalmazása (VPN-profil importálása és beállítása, relé-adatok).
- Kapcsolat-kezelő (lásd a 4. szakaszt): LAN-felderítés mDNS-sel, a beépített WireGuard-alagút (a hivatalos `com.wireguard.android:tunnel` könyvtárral, `VpnService`, **csak a NovaSwarm-címre** menő split tunnel), Tailscale-érzékelés, relé-kliens Noise-titkosítással. Hálózatváltás-kezelés, állapotjelző sáv, ismétlődő automatikus újracsatlakozás.
- Biometrikus zár az alkalmazás megnyitásához (beállítható) és a step-up megerősítésekhez.
- Natív fő képernyők: állapot, jóváhagyási postaláda, vészleállító gomb (mindig elérhető), gyors beszélgetés, eszközök. Értesítések műveletgombokkal; ntfy/UnifiedPush alapértelmezés, FCM opcionális.
- Widgetek és gyorsműveletek: állapot- és vészleállító widget, Gyorsbeállítások csempe, App Shortcuts, megosztás-cél („Megosztás NovaSwarmba": jegyzet, URL, kép), hangbevitel, fájlfeltöltés, mélylinkek.
- Opcionális, külön engedélyhez kötött: jelenlét-érzékelés (a telefon jelzi, ha otthon van) a meglévő jelenlét-alapú automatikához.
- Akkumulátorbarát működés (nincs állandó háttérterhelés, csak szükség esetén előtér-szolgáltatás).

**WebView:** a meglévő felületet tölti be a biztonságos csatornán; a hitelesítést natív réteg végzi (aláírt kérések/kölcsönös hitelesítés), nincs jelszó- vagy sütiszivárgás; navigáció csak a szerver origin-jére; fájlhozzáférés és szükségtelen JavaScript-híd tiltva; hibaoldal és offline képernyő; húzd-frissítéshez; a felület mobil-első elrendezésével (alsó sáv, hamburger menü) összhangban.

**Hálózati biztonság az appban:** `networkSecurityConfig`: sima HTTP csak a LAN- és alagút-címekre (privát és WireGuard tartományok), minden más TLS; a relé kapcsolatához tanúsítvány-/kulcsrögzítés (pinning); képernyőkép-tiltás opció az érzékeny képernyőkön; a titkok csak Keystore-ral védett tárban.

**Terjesztés és előkészítés:** aláírt APK a GitHub Releases-en (a keystore soha nem kerül a repóba; a CI titokként kapja), az appban a frissítések ellenőrzése aláírás-ellenőrzéssel; F-Droid/Play Áruház felkészültség (alkalmazás-azonosító, ikonok, adatvédelmi nyilatkozat docs/ alatt, adatbiztonsági összefoglaló), de a publikálás döntése a tulajdonosé. GitHub Actions munkafolyamat: Gradle build, egységtesztek, lint, aláírt release (ha vannak titkok).

## 6) FELÜLET A WEBES RÉSZEN

„Távoli elérés és telefonok" oldal (Rendszer és biztonság alatt, Egyszerű/Haladó nézettel): bekapcsoló varázsló lépésenkénti zöld/piros ellenőrzéssel (CGNAT, UPnP, WireGuard, DDNS, relé, Tailscale), QR megjelenítése párosításhoz, párosított telefonok kezelése (jogosultság, visszavonás, napló), a kapcsolati útvonalak állapota, a `remote doctor` eredménye, vészleállító gomb. Alapból minden beállítás automatikus, a számértékek és a haladó paraméterek a Haladó alatt.

## 7) INSTALLER

`--with-remote-access` kapcsoló és interaktív kérdés („Távoli elérés telefonról? Enter = nem"): ha igen, telepíti a szükséges csomagokat (wireguard-tools, UPnP/NAT-PMP kliens, opcionálisan Tailscale), beállítja a tűzfalat és a WireGuard-interfészt, DDNS adatokat kér be (átugorható), lefuttatja a `remote doctor`-t, és zöld/piros összefoglalót ad. Az installer végpontig tartó tesztje (jelszóval és jelszó nélkül, távoli elérés nélkül és azzal, mockolva) zöld marad.

## 8) TESZTEK (mockolt hálózat, router, DNS; mindegyik bukjon el a funkció nélkül)

Szerver: párosítási protokoll (egyszer használatos és lejáró token, hibás token, párosítási ablak zárása, kísérlet-korlát, jóváhagyás), aláírt kérések (hibás aláírás, visszajátszás, lejárt időbélyeg), jogosultsági szintek érvényesítése minden végponton, step-up kihívás-válasz (lejárat, egyszeri használat), azonnali visszavonás, inaktív eszköz lejárata, jelszó nélküli LAN-mód nem terjed ki a távoli kérésekre, Host allowlist automatikus bővítése és szűkítése, felderítő végpont (nincs érzékeny adat), OpenAPI szerződés-teszt, kapcsolat-kezelő logika (útvonal-sorrend, hibatűrés, újrapróbálás), CGNAT-észlelés, UPnP-kliens és DDNS-adapterek mockolva, `remote doctor` jelentés, relé Noise-kézfogás (ismert tesztvektorokkal, ahol elérhető), a relé nem tud olvasni/módosítani, naplózás és riasztás távoli eseményekre, az append-only napló és a vészleállító távolról is működik, titok nem kerül naplóba, funkciójegyzék-teszt, installer_e2e.
Android: egységtesztek a kriptográfiai és párosítási logikára, a kapcsolat-kezelőre és az API-kliensre (JUnit); UI- és eszközteszteket ebben a környezetben nem lehet futtatni, azokat jelöld „nem ellenőrizhető élesben"-ként, és adj kézi ellenőrzőlistát (valódi telefon, mobilnet, Wi-Fi-váltás, VPN-engedély, biometria, értesítések, widgetek).

## 9) DOKUMENTÁCIÓ

README (angolul és magyarul, azonos szerkezettel): „Mobile app and remote access" fejezet. docs/remote-access.md: fenyegetésmodell (mit véd, mit nem), telepítés lépésről lépésre, a négy szakasz összehasonlítása (mikor melyik), hibaelhárítás (CGNAT, UPnP kikapcsolva, tűzfal, óra-eltérés), mit ne tegyél (nyilvános port nyitása). docs/android.md: build, aláírás, kiadás, frissítés. Adatvédelmi nyilatkozat az apphoz (nincs analitika, mit tárol az eszköz).

## 10) SZAKASZOK ÉS BEADANDÓ

1. Szerver: API v1, felderítés, mDNS, eszközhitelesítés, párosítás, jogosultságok, step-up, audit, felület. 2. Android: váz, párosítás, WebView, kapcsolat-kezelő (LAN), natív fő képernyők, értesítések. 3. B szakasz: Tailscale. 4. C szakasz: WireGuard, UPnP, DDNS, CGNAT, `remote doctor`. 5. D szakasz: relé. 6. Widgetek, megosztás, biometria, jelenlét, frissítés, CI. 7. Dokumentáció és keményítés.

Beadandó: (a) PR szakaszonkénti commitokkal, (b) frissített AUDIT.md (fájl:sor, biztonsági felülvizsgálat, a protokoll-döntések indoklása), README (EN/HU), FEATURES.md, docs/, (c) „nem ellenőrizhető élesben" lista (valódi telefon, router/UPnP, CGNAT, VPS-relé, Play/F-Droid), (d) rövid lista arról, amit nekem kell tennem (Tailscale-fiók, DDNS-adatok, VPS a reléhez, aláíró kulcs a kiadáshoz, a publikálás döntése).
