# NovaSwarm funkciók — őszintén, az élő kódról (0.9.36)

Készült: 2026-12-27, a helyi `~/workspace/ns099` fa kódjából (nem a
README-ből). A helyi fa eltérhet a GitHubtól. Három szintet különböztetek
meg, és csak az elsőt nevezem „élő"-nek:

- **Élő** — belépési pontból elérhető, route/handler mögött fut.
- **Mag** — determinisztikus döntés-/tervezőmotor, tesztelve, de éles
  végrehajtás, külső bekötés vagy felület nélkül. Paranccsal lekérdezhető
  státuszt/tervet ad, nem állít végrehajtást.
- **Bekötetlen** — kód van, hívó nincs.

## Élő

### Beszélgetés, felület
- Express backend (`server/index.ts`, 2 861 sor) + React/Vite WebUI:
  9 panel (Overview, Settings, Wizard, Terminal, Browser, Files, Docs,
  Skills, Mcp), 11 nyelv × 514 i18n kulcs, arab RTL.
- 76 REST végpont (34 GET + 42 POST) + terminál WebSocket.
- Telegram bot long-pollinggal, WebUI–Telegram közös előzmény szálakkal,
  forrás/idő jelöléssel, duplikáció-védelemmel (SQLite `messages`).
- Cselekvés-első parancsút magyarul, determinisztikus ágakkal modell
  nélkül is; 100 determinisztikus funkcióparancs (round50 + round51).
- Legacy fallback felület (`legacyUi.ts`, 466 sor), ha nincs frontend build.

### Modellek
- Providerek failoverrel és kulcspool-rotációval: Bedrock, Gemini,
  OpenAI, Anthropic, OpenRouter, DeepSeek, Ollama (utolsó, probe-alapú
  státusszal: URL nélkül „nincs bekötve", nem hamisít csatlakozást).
- Költség- és rate-limit őr, napi költésnapló SQLite-ban.

### Skill és MCP
- Skill-rendszer: telepített skillek listája, BE/KI, szerkesztés sandbox
  teszttel, törlés név-beírással; beépített skillek seedelve.
- MCP menü: külső MCP folyamatok allowlisttel, BE/KI, titok értéke sosem
  jelenik meg; kikapcsolt MCP nem ad eszközt.
- Beépített MCP csoportok (7): otthon, bongeszo, fajlok, rendszer,
  memoria, ugynokok, naptar-helyi — egyenként kapcsolhatók.
- Google MCP: 33 eszköz, 22 OAuth szolgáltatásra tervezve (Gmail, Naptár,
  Drive, Docs, Sheets stb. + általános `google_api`). **Az éles OAuth
  bekötés a felhasználó lépése** saját Google Cloud klienssel; addig a
  státusz őszintén „nincs bekötve". Küldés/törlés jóváhagyáshoz kötött.

### Otthon, hálózat, eszközök
- Home Assistant: entitásolvasás, jelentés, frissítés-ellenőrzés és
  telepítés jóváhagyással, automatizmus-javaslatok. Vezérlés tételes
  jóváhagyással.
- Router (Sagemcom/Telekom és más típusfelismerés): olvasásos elemzés és
  optimalizálási **terv**; alkalmazás csak külön döntéssel, readback-kel.
- LAN Őrszem: ismeretlen eszköz riasztás MAC-enként egyszer.
- Közös böngésző CDP-n: fülek, kattintás, űrlap, letöltés, képernyőkép,
  átvétel/visszaadás; jelszómezőnél megáll.
- Terminál node-pty-vel (fallback őszintén jelölve), host kapu mögött.
- Fájlkezelő home alatt, titokfájl-szűréssel; hangátírás és képfelismerés
  Gemini modellel (kulcs nélkül őszinte korlátjelzés).

### Ügynökök, memória, üzemeltetés
- Ügynökök hierarchiával, Felügyelő/Auditor, delegálás, Kanban.
- Memória SQLite-ban, TF-IDF + hash + magyar szinonima keresés
  (**nem** neurális embedding), Obsidian írás.
- Dreaming Light/Deep/REM ütemezéssel és napi költéslimittel.
- Cron feladatok, emlékeztető, árfigyelés, időjárás/közlekedés.
- Backup/restore ütemezéssel, OTA ellenőrzés, OS-frissítés whitelist
  runnerrel jóváhagyás + host kapu mögött.
- Biztonsági mag: scrypt jelszó, session cookie (HttpOnly, SameSite=Strict,
  7 nap), API token hash, belépési fékezés (5 hiba → 5 perc), AES-256-GCM
  vault, hash-láncolt append-only audit, LOCKDOWN/vészleállító,
  sandbox (systemd-run+bwrap / bwrap / jelölt fallback, nem konténer).

## Mag (döntésmotor, nem éles végrehajtás)

Ezek a csomagok a backend sorainak többségét adják, és a funkciószámok
őszinte értelmezéséhez ez a lényeg: a „500 javaslat" és az „1693 funkció"
**katalógus + determinisztikus mag**, nem 2 193 éles integráció.

- **500 javaslat** (round500 a–e, 4 866 sor) + folytatások
  (round501 a–e 6 005 sor, round502 a–e 5 643 sor): elemző/tervező
  függvények őszinte státuszokkal (implemented / partial / planned /
  prepared-gated / needs-data / needs-hardware). Ami hardvert, fiókot
  vagy jóváhagyást igényel, tervet/kaput kap, végrehajtást nem állít.
- **1693 funkció** (round1693 a–e, 8 997 sor): Marveen (537), LiteLLM
  (341), OpenClaw (351), Claude Code (464) leltárának saját
  implementációja, plusz AI-csapat csomag. A státuszliterálok kb.
  háromötöde implemented/implemented-core, kétötöde prepared-gated /
  needs-data / needs-hardware — vagyis jelentős részük külső fiókra,
  adatra vagy hardverre vár.
- **Gated bekötések** (round934 a–e, 6 336 sor): csatorna-adapterek
  (Slack pilot kód kész, **élőben egyetlen csatornához sem kapcsolódik**),
  connectors olvasás-only regiszter (MiniCRM, Unas, Billingo, NAV, Wise —
  éles kulcs és bekötés nélkül), provider/voice/plugin/approval
  döntésmotorok. Írás, számlázás, pénzmozgás ezekből nem indul.
- TOTP, CSRF-token, biztonsági fejlécek, passkey/WebAuthn: a
  döntésfüggvények és ellenőrzők elkészültek (round500e/501a/502a),
  de **az Express authba nincsenek bekötve** — lásd AUDIT.md.

## Bekötetlen (kód van, hívó nincs)

- `server/system/autonomy.ts` (711 sor), `hardening.ts` (516),
  `safeFetch.ts` (481): 0.9.37-előkészítő modulok (autonómia-profilok,
  biztonsági keményítés, SSRF-védett fetch), a pillanatképkor még
  import és tsconfig-bejegyzés nélkül. Nem élnek, nem is törlendők —
  bekötésre várnak.
- 11 barrel `index.ts` (51 sor): re-export felületek, amiket senki nem
  importál; csak a tsconfig tartja őket a fordításban. Részletek:
  `docs/CLEANUP.md`.
- 82 export, amire sehol nincs hivatkozás; további 741 exportra csak
  teszt hivatkozik (tesztelt mag, éles hívó nélkül).

## Amit nem tud / nem állít

- Google éles bekötés nélkül a Google eszközök nem érnek el adatot.
- Router-beállítást magától nem alkalmaz; HA-vezérlés jóváhagyás nélkül
  nem fut; fizetést, banki műveletet nem indít.
- Memóriakeresés lexikális, nem neurális.
- Sandbox nem konténer; a szintjelölés a valós módot mondja.
- 72 órás tartóssági és valódi felhasználós teszt nem futott le ebben a
  leltárban (tesztet nem futtattam, csak olvastam); a `test/` 64 fájl,
  15 117 sor, kb. 830 tesztdeklaráció.

## 0.9.38 változások (élő kódban ellenőrizve)

- CI flaky skill teszt gyökérok javítva: sandbox runner és skill-szerkesztő
  ideiglenes fájl hívasonként egyedi, párhuzamos regressziós teszttel.
- Setup-kód kikényszerítve: első jelszó csak induláskor generált, 15 perces
  kóddal állítható be (konzol + `data/.setup-code` 0600, 5 hibás próba után
  érvénytelenítve). CLI scrypt és régi sha256 hash egyaránt elfogadott.
- Reachability kapu a `npm run lint` része: 76 fájl, 0 elérhetetlen.
- Pénzügyi számolók (kedvezmény, változás, osztás, borravaló, hitel,
  megtakarítás) core-ból skillbe költöztek; letiltás/törlés a parancsra is
  hat, törölt builtin skill újraindítás után sem támad fel.
- Google MCP: 22 OAuth szolgáltatás / 33 eszköz előkészítve, consent és
  probe nélkül őszintén **0/22 connected**.
- safeFetch SSRF védelem élő modul; DNS TOCTOU ablak IP-pinning nélkül
  továbbra is őszinte korlát.

## 0.9.40 változások (élő kódban ellenőrizve)

- Google bekötés egy kattintással a Pi közös böngészőjébe
  (`POST /api/phase5b/google/connect-shared-browser`), irányítás
  Gábornál, jelszókitöltés nélkül; callback után automatikus probe
  X/22 eredménnyel. Probe párhuzamos, szolgáltatásonként timeouttal,
  hiba-ok diagnosztikával (API nincs engedélyezve, scope hiány, token
  elutasítva, rate limit, timeout). Docs/Sheets/Slides/Forms esetén
  Drive keresés után szolgáltatás-saját GET is fut, ha van fájl;
  fájl nélkül ezt őszintén jelöljük. Token/consent nélkül továbbra is
  **0/22 connected**, fetch sem indul.
- CSP script `unsafe-inline` csak legacy fallback oldalra; React/API
  szigorú `script-src 'self'`. `/healthz` hardening logikával: auth
  nélkül nem-loopbackról csak `{ok:true}`.
- OTA lekérdezés alapból safeFetch public profillal (SSRF, redirect
  újraellenőrzés, méret/időkorlát); injektált fetch csak tesztben.
- systemd unit finomítva: RequiresMountsFor, ExecStartPre build
  ellenőrzés, NODE_ENV/PORT, kernel/control-group/personality/realtime
  keményítés. ProtectHome szándékosan nincs: fájlkezelő otthoni
  hozzáférése funkció.
- Új skill csomag core-ból: útiköltség, fogyasztás, vízbevitel,
  alvásciklus, dátumkülönbség, munkanapok. Seedelt builtin skillek
  száma 15-ről 21-re nőtt; letiltás/törlés parancsra hat, törölt
  builtin seed után sem támad fel, szerkesztett kódot seed nem ír felül.
- Telegram teszt előkészítve: „telegram teszt” kódos üzenet,
  „telegram státusz” őszinte állapot. Bizonyított csak Telegramról
  visszaérkező pontos kódos válasz után; élesben még nem bizonyított.

## 0.9.41 Growth MCP/skill

Új MCP csoportok: email-infrastruktura, trading, sales-marketing, pixel-iroda. Új skillek: cold-email-kapacitas, lead-pontszam, trading-kockazat, funnel-szamolo. Külső küldés, publikálás, lead kapcsolat és valós kereskedés kapuzott; audit napló minden growth eszközhívást rögzít.
