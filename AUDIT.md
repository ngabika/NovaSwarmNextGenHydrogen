# NovaSwarm audit — élő kódról, 0.9.36 (helyi pillanatkép)

Készült: 2026-12-27, csak olvasással a helyi `~/workspace/ns099` fán
(eltérhet a GitHubtól; a leltár közben 3 bekötetlen 0.9.37-modul is
megjelent, azokat külön jelölöm). Tesztet és szervert nem futtattam,
így ez statikus audit: futásidejű viselkedést nem igazol.

Méretek: `server/` + `src/` 88 fájl, 57 976 sor; backend 61 fájl,
47 886 sor, ebből `server/system/` 39 921 sor (69%). Runtime függőség
mindössze 7 csomag (express, ws, node-pty, react, react-dom, xterm ×2).
Strict TypeScript mindkét projekten, `@ts-ignore`/`@ts-nocheck` 0 db,
TODO/FIXME 1 db.

## Erősségek (kódban ellenőrizve)

- **Auth fail-closed**: scrypt jelszóhash timing-safe ellenőrzéssel,
  session cookie HttpOnly + SameSite=Strict, API token csak hashként,
  belépési fékezés (5 hiba/IP → 5 perc 429), jelszóhossz-korlát a
  scrypt-DoS ellen, jelszóváltáskor session-törlés.
- **Vault**: titkok AES-256-GCM-mel, plain kulcs induláskor migrálódik és
  törlődik a configból; config és DB mode 600, atomikus configírás.
  Titok értéke settings-válaszban/auditban nem jelenik meg.
- **Audit**: append-only, hash-láncolt napló fájlzárral; törött lánc
  szegmens-jelölővel záródik, a történelem nem íródik át, a törés
  `historicalBrokenAt`-ban megmarad.
- **Kapuk**: root/host kapu alapból KI, LOCKDOWN alatt mellékhatásos ágak
  és cron nem futnak, MCP folyamatok allowlisttel és lockdown-leállítással,
  OS-frissítés whitelist runnerrel, Google küldés/törlés jóváhagyással,
  böngésző jelszómezőnél megáll.
- **Sandbox őszinte szintjelöléssel**: systemd-run+bwrap / bwrap /
  izoláció nélküli fallback, a visszaadott mód mindig a valós; env
  scrubbing loader-injektáló kulcsok ellen, timeout-korlátok.
- **Őszinte státuszok**: Ollama/Google „csatlakozva" csak sikeres probe
  után; gated funkciók nem állítanak végrehajtást; mock/terv jelölve.
- **Frontend kiszolgálás**: csak `index.html` + `assets/` + `public/`
  megy ki, a teljes `dist/` (szerverkód) nem; statikus válaszokon
  `X-Content-Type-Options: nosniff`.
- **OAuth callback** auth-kapu előtt van, de egyszer használható,
  10 perces state védi; auth-url csak belépve kérhető.

## Kockázatok, súlyosság szerint

### Magas
1. **Első jelszó beállítása hitelesítés nélkül, hálózati korlátozás
   nélkül** (`POST /api/setup`, amíg nincs `authHash`). Ez tudatos
   döntés a kódban (komment jelöli), de ha a szerver jelszó nélkül
   elérhetővé válik a LAN-on túlról, az első érkező lesz a tulajdonos.
   A bekötetlen `hardening.ts` setup-kódja pont erre készült — bekötésig
   a kockázat él.
2. **Minden interfészen figyel, TLS nélkül** (`server.listen(PORT)`,
   log szerint 0.0.0.0), a session cookie-n nincs `Secure` jelző.
   LAN/Tailscale mögött vállalható, internetre kitéve nem: jelszó és
   session titkosítatlanul utazik. Fordított proxy + TLS vagy
   Tailscale-only kötés javasolt kitettség előtt.

### Közepes
3. **README–kód eltérés**: a README TOTP-t, CSRF-védelmet és biztonsági
   fejléceket sorol a biztonsági funkciók közé, de ezek döntésfüggvényei
   (round500e/501a/502a) **nincsenek bekötve** az Express authba/
   middleware-be. Ami tényleg véd: SameSite=Strict cookie, nosniff a
   statikus fájlokon, belépési fékezés. A többit vagy be kell kötni,
   vagy a README-ben „mag kész, bekötés hátra" státuszra javítani.
4. **Vault-kulcs a config mellett** (`data/vault.key`, mode 600): a
   titkosítás a config önálló kiszivárgása ellen véd, a gép/data mappa
   kompromittálódása ellen nem. Ez Pi-s, egyfelhasználós modellben
   elfogadható, de nem szabad erősebbnek mondani.
5. **Audit-lánc külső horgony nélkül**: a hash-lánc módosítást jelez,
   de aki a fájlhoz írni tud, az egész láncot újraszámolhatja; aláírt
   checkpoint vagy külső horgony a kódban nincs (a README „aláírt
   checkpointot" említ — ez sem bekötött).
6. **SSRF-védelem nem egységes**: a `safeFetch.ts` (481 sor) bekötetlen,
   a meglévő fetch/böngésző utak saját ellenőrzéseikre támaszkodnak.
   Felhasználói URL-t kezelő ágaknál ez átnézést igényel.
7. **Széles végrehajtási felület**: `exec`/`spawn` hívás kb. 108 helyen,
   28 fájlban; a védelem a kapukon (rootAccess, jóváhagyás, allowlist)
   múlik. Root BE mellett a modell gyakorlatilag gazdagép-szintű jogot
   kap — ez funkció, de a kapu állapota kritikus.

### Alacsony / karbantartási
8. **Monolit mag**: `server/index.ts` 2 861 sor, benne inline legacy HTML
   is; `DynamicRecord = Record<string, any>` az egyetlen explicit `any`,
   de a phase-modulok határai futásidejű validációra épülnek, nem típusra.
9. **Személyes alapértékek a kódban**: alap HA-cím és router-cím/felhasználó
   beégetve az alapkonfigba. Funkcionálisan ártalmatlan, de publikáláskor
   más felhasználónak rossz alapérték és felesleges információ.
10. **Kézzel karbantartott fájllisták** (tsconfig `include`,
    `lint:eslint`): új fájl némán kimarad a fordításból/lintből — a 3 új
    modul így maradt ki. Glob-mintára váltás javasolt (`docs/CLEANUP.md`).
11. **Sessionök memóriában**: újraindításkor mindenki kilép; ez inkább
    kényelmi, mint biztonsági kérdés. JSON body limit 30 MB (kép/feltöltés
    miatt), auth mögött elfogadható.
12. **Holt felület**: 11 importálatlan barrel (51 sor), 82 sehol nem
    hivatkozott export, 741 csak tesztből hivatkozott export. Nem
    biztonsági kockázat, de a funkciószámokat felfújja, ha valaki
    exportot számol funkcióként.

## Státusz-őszinteség összesítve

A katalóguscsomagok (500/501/502, 1693, 934) együtt kb. 31 847 sor,
a backend kétharmada. Ezek determinisztikus magok és státuszregiszterek:
értékük a tesztelhető döntéslogika, de éles integrációnak csak az a
részük számít, amelyik mögött route/handler és külső bekötés is van.
A FEATURES.md ezt a szétválasztást követi; a README „Mit tud?" listája
helyenként a magot is élőnek sugallja (TOTP/CSRF/fejlécek, aláírt
checkpoint), ezek a fenti 3. és 5. pontban javítandók.

## Javasolt sorrend (végrehajtás nélkül, döntésre)

1. `hardening.ts` setup-kód + fejléc/CSRF middleware bekötése, vagy
   README-státusz javítása — a kettő közül az egyik mindenképp.
2. Kitettségi döntés: Tailscale/LAN-only kötés vagy TLS proxy, `Secure`
   cookie-val.
3. `safeFetch` bekötése a felhasználói URL-t kezelő utakra.
4. Barrel-döntés (törlés vagy bekötés) + tsconfig/eslint globok.
5. Alapkonfig személyes alapértékeinek üresre állítása publikálás előtt.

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

## 0.9.39 CI javítás (2026-12-28)

- CI run 52281974344 (main, 474dd11) 35 mp alatt bukott a lint lépésben:
  a 0.9.38-ban lintbe kötött reachability kapu a GitHub checkoutban lévő
  pre-rewrite holt kódot is számolta (snapshot-push nem tud törölni),
  ezért elérhetetlen > 0 és exit 1. Helyben ugyanez 76/0 volt.
- Javítás: `scripts/reachability-legacy.json` explicit allowlist
  (73 legacy könyvtár + 190 legacy fájl, GitHub-fa vs élő fa alapján,
  shrink-only). A kapu minden nem listázott elérhetetlen fájlra bukik.
  CI-szimuláció legacy fájlokkal: 339 fájl, 0 új elérhetetlen, 263 legacy.
- Második, sorban következő CI hiba is javítva: `format:check`
  `src/App.tsx` Prettier-formázása.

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
