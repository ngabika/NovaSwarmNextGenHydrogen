# NovaSwarm takarítási / elérhetőségi leltár — 0.9.36 (helyi pillanatkép)

Készült: 2026-12-27 22:37 CET, a helyi `~/workspace/ns099` fán.
**Ez nem GitHub-állapot**: a helyi fa eltérhet a GitHubtól, sőt a leltár
közben is változott (lásd „folyamatban lévő" fájlok). Csak olvasás történt,
semmi nem lett törölve vagy átírva; ez a fájl javaslat, nem végrehajtás.

Megjegyzés a feladathoz: `server/src` könyvtár nincs; a kód `server/`
(backend) + `src/` (React WebUI) alatt él, mindkettőt leltároztam.

## Módszer

```sh
./node_modules/.bin/tsc -p tsconfig.server.json --listFilesOnly  # 244 sor, ebből 69 helyi
./node_modules/.bin/tsc -p tsconfig.app.json    --listFilesOnly  # 240 sor, ebből 27 helyi
```

A két lista uniója 85 helyi fájl (a `vite.config.ts`-sel együtt), 56 209 sor.
Ezt vetettem össze a `server/` + `src/` összes fájljával, és külön
importgráfot is építettem a két belépési pontból (`server/index.ts`,
`src/main.tsx`), mert a tsconfig `include` listája önmagában is életben
tart fájlokat (lásd lent).

## Összesítés

| Mérték | Fájl | Sor |
|---|---:|---:|
| `server/` + `src/` összesen | 88 | 57 976 |
| Ebből tsc-listában elérhető | 84 (+ `vite.config.ts`) | 56 182 (+27) |
| tsc-listában **nem** szerepel | 4 | 1 794 |
| Belépési pontból importtal elérhető (TS/TSX) | 63 / 74 | — |
| Csak tsconfig-`include` tartja életben (barrel) | 11 | 51 |
| Valóban holt, törölhető jelölt | **11 barrel, 51 sor** | lásd lent |

A 4 tsc-n kívüli fájl nem mind holt:

- `src/index.css` (86 sor) — **él**, a `src/main.tsx` importálja, Vite
  dolgozza fel; tsc nem listázza, ez normális. Döntés: marad.
- `server/system/autonomy.ts` (711), `hardening.ts` (516),
  `safeFetch.ts` (481) — összesen **1 708 sor, jelenleg bekötetlen**.
  Fejlécük szerint 0.9.37-előkészítő modulok („még nincs bekötve",
  „bekötés külön lépés"), a leltár alatt, 22:35–22:36 CET-kor kerültek be.
  Döntés: **ne töröld** — folyamatban lévő munka; bekötéskor kerüljenek be
  a tsconfig/eslint listákba is, addig viszont őszintén „nem él" státuszúak
  (a FEATURES.md/AUDIT.md így is jelöli őket).

## Könyvtáranként

| Könyvtár | Fájl | Sor | tsc-elérhető fájl | tsc-elérhető sor | Kívül fájl | Kívül sor | Döntés |
|---|---:|---:|---:|---:|---:|---:|---|
| `server/` | 2 | 2 910 | 2 | 2 910 | 0 | 0 | marad (`index.ts` 2 861 sor a monolit mag) |
| `server/agents/` | 2 | 940 | 2 | 940 | 0 | 0 | `phase4a.ts` marad; `index.ts` barrel-jelölt |
| `server/dreaming/` | 1 | 5 | 1 | 5 | 0 | 0 | csak barrel → jelölt |
| `server/mcp/` | 1 | 2 | 1 | 2 | 0 | 0 | csak barrel → jelölt |
| `server/memory/` | 2 | 1 194 | 2 | 1 194 | 0 | 0 | `phase4c.ts` marad; `index.ts` barrel-jelölt |
| `server/providers/` | 3 | 1 127 | 3 | 1 127 | 0 | 0 | marad; `index.ts` barrel-jelölt |
| `server/routes/` | 3 | 694 | 3 | 694 | 0 | 0 | marad; `index.ts` barrel-jelölt. `legacyUi.ts` (466) külön döntés lent |
| `server/selfmod/` | 1 | 4 | 1 | 4 | 0 | 0 | csak barrel → jelölt |
| `server/skills/` | 2 | 870 | 2 | 870 | 0 | 0 | `phase2.ts` marad; `index.ts` barrel-jelölt |
| `server/state/` | 1 | 197 | 1 | 197 | 0 | 0 | marad (VERSION, típusok) |
| `server/system/` | 41 | 39 921 | 38 | 38 213 | 3 | 1 708 | mag marad; 3 új bekötésre vár; `index.ts` barrel-jelölt |
| `server/telegram/` | 1 | 4 | 1 | 4 | 0 | 0 | csak barrel → jelölt |
| `server/terminal/` | 1 | 18 | 1 | 18 | 0 | 0 | csak barrel → jelölt |
| `src/` | 3 | 848 | 2 | 762 | 1 | 86 | marad (a kívül lévő a CSS, él) |
| `src/components/` | 9 | 3 089 | 9 | 3 089 | 0 | 0 | marad, mind a 9 panel importált |
| `src/lib/` | 4 | 477 | 4 | 477 | 0 | 0 | marad |
| `src/locales/` | 11 | 5 676 | 11 | 5 676 | 0 | 0 | marad, 11 nyelv × 514 kulcs |

A `server/system/` a teljes kód 69%-a (39 921 / 57 976 sor). Ezen belül a
`round*` katalóguscsomagok: round500 a–e 4 866 sor, round501 a–e 6 005,
round502 a–e 5 643, round1693 a–e 8 997, round934 a–e 6 336 — együtt
31 847 sor, a backend 66%-a. Ezek nem holtak (a `server/index.ts`
handler-lánca hívja őket), de nagyrészt determinisztikus döntésmotorok,
nem éles végrehajtás — státuszuk a FEATURES.md-ben őszintén szétválasztva.

## A 11 barrel (az egyetlen valódi holt fájlcsoport)

Ezeket senki nem importálja (0 importáló, teszt sem), csak a
`tsconfig.server.json` explicit `include` listája fordítja őket:

`server/agents/index.ts` (2), `server/dreaming/index.ts` (5),
`server/mcp/index.ts` (2), `server/memory/index.ts` (2),
`server/providers/index.ts` (5), `server/routes/index.ts` (3),
`server/selfmod/index.ts` (4), `server/skills/index.ts` (2),
`server/system/index.ts` (4), `server/telegram/index.ts` (4),
`server/terminal/index.ts` (18) — **összesen 51 sor**.

Döntés (két egyenértékű út, Gáboré a választás):

1. **Törlés**: 11 fájl + a hozzájuk tartozó `include`-sorok a
   `tsconfig.server.json`-ban és a `lint:eslint` fájllistában. Kockázat
   kicsi, de nyilvános re-export felület szűnik meg.
2. **Bekötés**: a `server/index.ts` a phase-modulok helyett ezeken át
   importáljon, így a könyvtárstruktúra valódi modultérkép lesz.

Amíg egyik sem történik meg, a leltár ezt a 11 fájlt „holt"-nak számolja,
de törölni csak külön jóváhagyással szabad.

## Export-szintű leltár (fájlon belüli holt kód)

`server/` + `src/` deklarált exportjai: 2 043. Hivatkozás szerint:

| Kategória | Db | Jelentés |
|---|---:|---|
| Éles kódból hivatkozott | 519 | valóban használt felület |
| Csak teszt hivatkozik rá | 741 | tesztelt mag, éles hívó nélkül |
| Csak saját fájljában használt | 701 | felesleges `export`, de élő kód |
| Sehol nem hivatkozott | 82 | valódi holt export-jelölt |

A 82 sehol nem hivatkozott export (71 függvény, 9 konstans, 2 típus)
főleg a round500b/c/d fájlokban van (19 + 23 + 13). Ezek egyenkénti
átnézést igényelnek törlés előtt (katalógus-string hivatkozás
előfordulhat), ezért itt csak számot adok, listát nem törlök.

A 741 „csak teszt" export nem hiba önmagában — a katalógusmotorok így
tesztelhetők —, de azt jelenti: **az exportok 36%-ának nincs éles hívója**,
ezért a funkciószámokat nem szabad az exportok számával mérni.

## Egyéb megfigyelések, döntéssel

- **tsconfig `include` explicit fájllista** (server 24, app 12 gyökér):
  elfedi a holt fájlokat, és új fájl könnyen kimarad a fordításból (a 3 új
  0.9.37-modul pontosan így maradt ki). Javaslat a barrel-döntés után:
  `server/**/*.ts` / `src/**/*` glob, akkor a `--listFilesOnly` valódi
  elérhetőséget mér. Ugyanez a `lint:eslint` kézzel karbantartott
  fájllistájára is igaz — az új fájlok jelenleg nincsenek lintelve.
- **`server/routes/legacyUi.ts` (466 sor)**: elérhető és használt
  (frontend-build nélküli fallback), de a React WebUI mellett duplikált
  felület. Döntés: maradjon, amíg a Pi-n build nélküli indulás előfordul;
  utána ez a legnagyobb egyben törölhető tétel.
- **`test/`**: 64 fájl, 15 117 sor, kb. 830 `test()` deklaráció. Nem
  futtattam (a teszt buildet írna, ez a leltár csak olvas), így zöld
  állapotot itt nem állítok.
- **`scripts/__pycache__/`**: 1 db `.pyc` — generált melléktermék,
  `.gitignore`-ba való, nem forrás.
- Legnagyobb fájlok: `round1693b.ts` 3 071, `server/index.ts` 2 861,
  `round1693d.ts` 2 109 sor. Felbontásuk szervezési, nem takarítási kérdés.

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
