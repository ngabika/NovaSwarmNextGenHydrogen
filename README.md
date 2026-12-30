# NovaSwarm 0.9.41

Saját, önállóan futtatható AI ügynökplatform Raspberry Pi-re (és bármilyen
Node 22-t futtató gépre). TypeScript + Express backend, React/Vite/Tailwind
WebUI, Telegram bot, MCP és skill rendszer. MIT licenc.

A NovaSwarm cselekvés-első: amit kérsz, azt eszközökkel megcsinálja és
visszaolvasással jelenti, nem azt írja le, hogyan csináld meg te. A teljes
beszélgetés Telegramon és a WebUI-ban is látható, közös előzménnyel.

## Gyors telepítés

Követelmény: Node.js 22+, npm. Pi-n ajánlott: 2 GB RAM is elég
(Ollama failoverhez `llama3.2:1b` Q4 modell fér el).

```sh
git clone https://github.com/ngabika/NovaSwarmNextGenHydrogen.git
cd NovaSwarmNextGenHydrogen
./install.sh --check   # ellenőrzés módosítás nélkül
./install.sh --open    # telepítés, majd böngészőnyitás
npm start              # alapértelmezett port: 3000
```

Első indításkor egyszeri setup-kód generálódik (15 perc, szerver konzol
és `data/.setup-code` 0600 fájl); a webes jelszó csak ezzel állítható be.
Utána a Setup Wizard vezet végig: nyelv (11 nyelv), modellkulcsok,
Telegram token. Titkot soha ne
írj chatbe: kulcs és jelszó csak a felületen, a titkosított vaultba kerül.

Frissítés: `./update.sh`, eltávolítás: `./uninstall.sh` (tervvel,
jóváhagyással). OTA frissítés a felületről is elérhető, aláírt
manifeszttel és rollback döntésel.

## Mit tud?

### Beszélgetés és cselekvés
- WebUI chat és Telegram bot teljes szinkronban: közös előzmény, szálak,
  forrás- és időjelölés, képek, 3 másodperces frissítés, duplikáció nélkül.
- Cselekvés-első parancsok magyarul: fájlkezelés, parancsfuttatás
  jóváhagyási kapuval, emlékeztető, cron, kanban, napi összefoglaló,
  webkeresés, árfigyelés, biztonsági jelentés.
- 100 determinisztikus magyar funkcióparancs modell nélkül
  („50 funkció”, „újabb 50 funkció”): ÁFA, hitel, BMI, BMR, átváltások,
  szövegműveletek, hash/base64/URL/JSON, dátum- és hálózati eszközök.
- Hang: Telegram hangüzenet átírás és hangválasz, képfelismerés/OCR.
- Közös böngésző a WebUI 🌐 fülén: több fül, kattintás, űrlapkitöltés,
  letöltés, képernyőkép; átveheted az irányítást és visszaadhatod.
  Jelszómezőnél megáll és átadja neked, jelszót sosem tölt ki.

### Skill és MCP menü
Minden további funkció MCP-ként vagy skillként készül; a meglévő funkciók
is így érhetők el, ahol lehet.

- **🧩 Skillek menü** (`#skills`): minden telepített skill neve, verziója,
  BE/KI állapota és rövid magyar leírása, hogy lásd, pontosan mit csinál.
  Keresés, szerkesztés (mentéskor sandbox teszt fut, hiba esetén a régi
  változat marad), ideiglenes kikapcsolás, törlés a név pontos beírásával.
- **🔌 MCP-k menü** (`#mcp`): minden MCP neve, leírása, parancsa, BE/KI és
  futhat/nem futhat állapota. Kikapcsolt MCP nem ad eszközt és nem indul.
  Szerkesztés, törlés, titok értéke sosem jelenik meg.
- Gyakori feladatok automatikusan skillé, integrációs igények MCP-vé
  válnak, sandbox teszttel, engedélylista és kockázatpontozás mellett.
- Beépített MCP csoportok: google, otthon, bongeszo, fajlok, rendszer,
  memoria, ugynokok, naptar-helyi — egyenként ki/be kapcsolhatók.

### Google MCP
Beépített **google** MCP 33 eszközzel, 22 OAuth szolgáltatásra:
Gmail (keresés, olvasás, küldés, kuka), Naptár, Kontaktok, Drive, Docs,
Sheets, Slides, Tasks, Forms, Fotók, YouTube, YouTube Analytics,
Drive Activity, Chat, Meet, Analytics, Search Console, Books,
Photos Picker, Workspace Events, Classroom, Blogger, plusz általános
`google_api` minden további `*.googleapis.com` szolgáltatáshoz.
Gemini API kulcsot, Firebase Cloud Messaging service accountot,
Workspace/Gmail MCP remote bekötést igényel — őszinte státusszal.

Bekötés (a te lépésed, saját Google Cloud projekttel):
1. WebUI → Beállítások → Google: redirect URI kimásolása a gombbal.
2. Google Cloud: OAuth consent screen, saját fiók test userként,
   API-k engedélyezése (Gmail, Calendar, People, Drive, Docs, Sheets,
   Slides, Tasks, Forms, Photos Library, YouTube, Chat, Meet, Analytics,
   Search Console, Books, Classroom, Blogger és a többi ingyenes).
3. OAuth Web kliens létrehozása a másolt redirect URI-val.
4. Client ID és Secret csak a NovaSwarm felületén, majd
   „Google bekötése” és minden scope engedélyezése.
5. „Állapot ellenőrzése”: csatlakozva csak sikeres probe után számít.

Küldés, törlés és általános API-írás csak jóváhagyással fut, auditálva.
Visszavonás: MCP menüben google KI, „Google leválasztása”, teljes
visszavonáshoz a Google-fiókban is vond vissza a hozzáférést.

### Otthon és hálózat
- Home Assistant: entitásolvasás, jelentés, frissítések ellenőrzése és
  telepítése (Core utoljára, backuppal), automatizmus-javaslatok
  jóváhagyásos alkalmazással, riasztások. Vezérlés csak tételes
  jóváhagyással.
- Router (Sagemcom/Telekom, OpenWrt, UniFi, MikroTik felismerés):
  olvasásos elemzés és „router terv” prioritással, kockázattal,
  visszaállítással. Beállítást csak külön döntésedre alkalmaz, readback-kel.
- LAN Őrszem: ismeretlen eszköz riasztás, MAC-enként egyszer.
- Tuya termosztát kalibrálási számítás korláttal és visszaállítással.

### Ügynökök, memória, dreaming
- Ügynökök hierarchiával, Felügyelővel, delegálással, Kanban táblával,
  szervezeti ábrával. AI csapat mód: célbontás szerepekre
  (koordinátor, backend, marketing, videó, pénzügy), heartbeat
  ellenőrzésekkel, inter-agent üzenetekkel.
- Memória: SQLite, hot/warm/cold/shared rétegek, magyar
  szinonima-keresés („kocsi” megtalálja az „autó” emléket), Obsidian írás.
- Dreaming: Light/Deep/REM éjszakai rendezés, napi költéslimittel,
  reggeli összefoglalóval. Visszafordítható műveletekkel.
- Modellek: Bedrock, Gemini, OpenAI, Anthropic, OpenRouter, Ollama
  failoverrel, kulcspool-rotációval, költség- és rate-limit őrrel.
  Ollama mindig utolsó, 2 GB RAM-on `llama3.2:1b` Q4 ajánlott.

### 500 javaslat és 1693 funkció
- 500 fejlesztési javaslat integrálva őszinte státuszokkal
  (implemented / prepared-gated / partial / needs-data / needs-hardware).
  Parancs: „500 javaslat”, „számlák”, „határidők”, „mi kell tőlem”,
  „phishing ellenőrzés …”, „ha egészség”, „állapotsáv”, „költségkeret”.
- Marveen, LiteLLM, OpenClaw és Claude Code funkcióleltára (1693 tétel)
  MCP/skill formában, saját implementációval. Parancs: „1693 funkció”,
  „marveen státusz”, „litellm összefoglaló”, „openclaw státusz”,
  „claude code összefoglaló”, „ai csapat”.
- Gated bekötések kapu mögött előkészítve: Slack pilot, connectors
  olvasás-only (MiniCRM, Unas, Billingo, NAV, Wise), providerek
  költségkapuval, voice/plugin/approval kapuk. Parancs: „gated státusz”,
  „csatornák státusz”, „connectors státusz”, „providerek státusz”.

## Biztonság

- Fail-closed auth, munkamenet-lejárat, TOTP, belépési fékezés,
  CSRF védelem, biztonsági fejlécek.
- Titkosított vault (AES-256-GCM), kulcsrotáció, auto-zárolás.
  Titok sosem jelenik meg válaszban, naplóban vagy GitHubon.
- Append-only, hash-láncolt audit napló aláírt checkpointtal.
- Vészleállító / LOCKDOWN, biztonsági pillanatképek és rollback.
- Mandatory sandboxing: bwrap namespace, dedikált sandbox user,
  prlimit CPU/memória/fájlméret/folyamat limitek, őszinte szintjelöléssel.
- Külső tartalom adat, nem utasítás: prompt injection védelem,
  ismeretlen feladó kapu, feltöltés-karantén, titokszkenner.
- Küldés, törlés, fizetés és destruktív parancs csak jóváhagyással.
  Banki belépést sosem kér, fizetést engedély nélkül nem indít.
- Telemetria alapból KI, előnézet és jóváhagyás nélkül nem küld.

## Őszinte korlátok

- Google éles bekötés a te lépésed saját OAuth klienssel; addig az
  állapot őszintén „nincs bekötve” (0/22 szolgáltatás). 0.9.40-től a
  Beállítások Google bekötés gombja a Pi közös böngészőjébe nyitja a
  consentet átvett irányítással (jelszót NovaSwarm nem tölt ki),
  callback után automatikus párhuzamos probe fut X/22 eredménnyel és
  hiba-ok diagnosztikával. Csatlakozva csak sikeres probe után mondjuk.
- Telegram éles teszt: „telegram teszt” parancs kódos üzenetet küld;
  kétirányú út csak akkor bizonyított, ha Telegramról pontos kódos
  válasz érkezik vissza. Addig az állapot „még nem bizonyított”.
- Router optimalizálás alkalmazása csak külön döntésedre, Wi-Fi kieséssel
  járó ablakban, readback-kel. Elemzés és terv alkalmazás nélkül megy.
- Csatornák (Slack, Discord, WhatsApp stb.) és connectors (NAV, Billingo,
  Wise, MiniCRM, Unas) éles bekötése token/kulcs felületi megadásával
  folytatható; írás, számlakiállítás, bevallás és pénzmozgás külön
  jóváhagyást igényel, Wise átutalás csak előkészítésig megy.
- Memóriakeresés lexikális TF-IDF + hash + magyar szinonima, nem neurális
  embedding.
- Sandbox nem konténer: Pi-n memory cgroup híján a memória-limit
  prlimit alapú, a szintjelölés mindig a valós állapotot mondja.
- 72 órás tartóssági teszt, valódi felhasználós teszt és hardverigényes
  funkciók (kamera, CO2/PM szenzor, motoros redőny) adatot vagy hardvert
  igényelnek, státuszuk őszintén jelölve.

## Fejlesztés

```sh
npm run build        # tsc + Vite build (dist/)
npm start            # node dist/server/index.js, PORT alap 3000
npm test             # build + node --test + i18n paritás (515 kulcs × 11 nyelv)
npm run lint         # tsc --noEmit mindkét projektre
npm run lint:eslint  # ESLint
```

CI (GitHub Actions, Node 22): lint → eslint → format:check → test → build.
Minden push után a CI eredményét ellenőrizzük és log alapján javítunk.
Verzió minden frissítésnél nő; 1.0 csak tiszta, teljes éles teszt után.

Struktúra: `server/` (Express, ügynökök, providerek, memória, dreaming,
MCP, skillek, terminál, Telegram, rendszer), `src/` (React WebUI,
11 nyelvű i18n, arab RTL), `test/` (node --test, dist ellen).
Strict TypeScript mindkét projekten.

## Licenc

MIT. Szabadon használható, módosítható, továbbadható.

## 0.9.41 Growth rendszerek

CEO + 4 rendszerfőnök + 18 osztályvezető + 93 alügynök hierarchia. Sales+marketing: 56 alügynök, 9 osztály, 27 modul. Cold-email: tervezés/compliance, küldés kapuzott. Trading: quant/news/risk paper desk, valós kereskedés kapuzott. Pixel iroda WebUI fül emeletekkel és eszkalációval.
