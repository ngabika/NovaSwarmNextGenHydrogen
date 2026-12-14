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
- [Mobilalkalmazás és távoli elérés](#mobilalkalmazás-és-távoli-elérés)
- [Projekt állapota és dokumentumok](#projekt-állapota-és-dokumentumok)
- [Licenc](#licenc)

---

## Mi a NovaSwarm?

A NovaSwarm AI-ágensek csapata, amely a saját hardveredeken fut (Raspberry Pi 4 vagy bármilyen Debian/Ubuntu/Fedora/Arch gép). Webes felületről vagy Telegramról beszélsz vele, és ő tervez, emlékszik, automatizál, figyeli a hálózatodat és az eszközeidet, és helyetted cselekszik, annyi önállósággal, amennyit engedsz neki.

Tervezési elvek:

- **Helyi-első.** Az adataid, a memória és a kulcsok a te gépeden maradnak. A felhős modellek opcionálisak, és csak akkor használódnak, ha beállítod őket.
- **LAN-első.** Otthoni vagy irodai hálózatra készült: sima HTTP a LAN-on, nincs kötelező HTTPS, és a webes jelszó opcionális.
- **Mindig van modell.** Szolgáltatónként több API-kulcs, automatikus kulcs- és modellváltás, végső tartalékként pedig egy helyi Ollama-modell, amit a telepítő a hardveredhez választ.
- **Te szabályozod az autonómiát.** Az óvatos alapértelmezéstől a teljes autonómia módig, olyan védőhálókkal, amelyeket az ágens nem tud kikapcsolni (lásd [Biztonsági modell](#biztonsági-modell-és-autonómia)).
- **Moduláris.** Kis mag és opcionális, lustán betöltődő modulok, így a 2 GB-os Raspberry Pi-t nem terheli, amit nem használsz.

## Fő képességek

**Ágensek és autonómia**
- Ágens-csapatok, szerepkörök és együttműködés, hosszú távú célok és tervezés, önreflexió, Kanban tábla, ütemezett és éjszakai munka (Night Shift), reggeli „mi történt éjjel" jelentés.
- Teljes autonómia profil és Totális autonómia mód, watchdoggal (automatikus visszagörgetés) és megszakítóval a hibaspirál ellen.

**Szolgáltatók és költségek**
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
| `--with-remote-access` | Opcionális (opt-in) előkészítés mobil távoli eléréshez (alap: ki) |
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
- **A telepítő más.** A telepítő bekapcsolja a Teljes autonómia profilt és a Totális autonómia módot, hogy az ágens kérdezés nélkül dolgozhasson (ez a „zéró kézi lépés" ára). Ezt bármikor csökkentheted a felületen (Rendszer, Autonómia & Biztonság) vagy a CLI-ből.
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
| **Beszélgetés** | Csapat-chat, hang, mai áttekintés, gyorsművelet-kártyák, Kanban és ötletek |
| **Ágensek** | Ágens-csapat, szerepkörök, küldetések, személyiségek |
| **Feladatok** | Munkapad és küldetések, okosotthon és LAN-eszközök, személyes stúdiók |
| **Memória** | Tudásgráf, álmodás, helyi dokumentumkereső (RAG), Obsidian Wiki |
| **Automatizmusok** | Szabályok, ütemezések, csatornák és értesítések |
| **Szolgáltatók és költségek** | Szolgáltatók, kulcsok, modellprofilok, útvonalválasztás és költségkeret |
| **Rendszer** | Beállítások, autonómia és biztonság, üzemeltetés, terminál, modulok és funkciók |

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

## Mobilalkalmazás és távoli elérés

A távoli elérés **alapból ki van kapcsolva (opt-in)**, és sosem nyit sima HTTP-portot az internet felé. A LAN-os jelszó nélküli mód soha nem terjed ki a `/api/v1` mobil végpontokra: minden távoli kérés Ed25519 eszköz-aláírást, időbélyeg-ellenőrzést és egyszer használatos nonce-t igényel.

- **Elérhetőségi lépcső:** LAN (`_novaswarm._tcp` mDNS + QR-párosítás) → Tailscale VPN (nyilvános Funnel nélkül) → WireGuard split-tunnel (`/32`) → opcionális önálló E2E titkosított relé.
- **CLI-diagnosztika:** `novaswarm pair`, `novaswarm remote doctor` és `novaswarm remote status`.
- **Mobil előkészítés:** a szerver készen áll egy későbbi telefonos alkalmazás biztonságos bekötésére (párosítás, eszközhitelesítés, jogosultságok, step-up, vészleállító csatorna). A natív Android kliens helye az `apps/android/` mappa ebben a repóban (előkészítve; a szerveroldali szerződés kész).

## Projekt állapota és dokumentumok

- [FEATURES.md](FEATURES.md): funkciónkénti állapot
- [AUDIT.md](AUDIT.md): biztonsági audit-napló és javítások
- [docs/remote-access.md](docs/remote-access.md): fenyegetésmodell, 4 szakaszos lépcső és élő ellenőrzőlista
- [docs/android.md](docs/android.md): Android build, adatvédelmi összefoglaló és eszközteszt-lista
- [docs/modules.md](docs/modules.md): modul-áttekintés
- [docs/cli.md](docs/cli.md): CLI parancsreferencia
- [docs/privacy-impact.md](docs/privacy-impact.md): adatvédelmi hatásjegyzet

A NovaSwarm aktív fejlesztés alatt áll. Megbízható hálózaton futtasd, készíts mentéseket, és válaszd meg az igényeidhez illő autonómia szintet.

## Licenc

MIT licenc — lásd [LICENSE](LICENSE). Copyright (c) 2026 Nagy Gábor.
