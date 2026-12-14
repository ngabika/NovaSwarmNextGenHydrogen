# NovaSwarm — Rétegzett Architektúra (átírás folyamatban, 2026-12-14)

**Állapot:** a tulajdonos 2026-12-14-én jóváhagyta az átírást szabad kézzel, a régi verzióról való frissíthetőséggel. A main ág mindig futtatható marad; a Pi a kész verzióig a működő kiadáson marad. Elkészült: MIT licenc + 0.2.0, core réteg (config/permissions/trust) API-val, szolgáltatónkénti költségkeret bekötve a routerbe, 7 szekciós menü minden nyelven, migrációs és architektúra-őr tesztek, update.sh health-check visszaállítás.

**Cél:** a meglévő 300+ funkció (lásd `docs/FEATURE_INVENTORY.md`) megőrzése **funkcióvesztés nélkül**, lényegesen egyszerűbb rétegezett kódstruktúrával (`< 1000` sor/fájl), szigorú biztonsági alapértékekkel, gyorsabb betöltéssel (`< 500 KB gzip` fő csomag) és egységes 7 szekciós felülettel.

---

## 1. Rétegek és egyirányú függőségi szabály

```
ui (React 19 + Dizájnrendszer, lazy chunks)
  │  (HTTP/SSE, Zod-validált API szerződés)
  ▼
channels (web API, Telegram, Slack, Discord, mobil /api/v1)
  │
  ▼
automation (ütemezés, webhook, szabályok, receptek, napi brief)
  │
  ├──▶ core (ágensek, tervezés, feladatok, biztonsági garanciák, jogosultságok, plugin API, config)
  ├──▶ providers (LiteLLM-szerű router: Gemini, OpenAI, Anthropic, OpenRouter, Bedrock, Ollama, kvóta, költségkeret)
  ├──▶ tools (MCP, sandbox, shell, böngésző, fájl, okosotthon adapterek)
  └──▶ memory (Obsidian-stílusú markdown vault, RAG, vektoros/hibrid keresés, álmodás)
```

**Kényszerített szabályok:**
- Egyirányú importok (ESLint `no-restricted-imports` / architektúra-teszt): pl. `core` sosem importál `ui`-ból vagy `channels`-ből; `tools` és `memory` AI-hívást **kizárólag** `providers`-en keresztül végezhetnek.
- **Nincs 1000 sor feletti fájl.**
- **Nincs hullám-/verzió-alapú fájlnév** (`batch02`, `universalV8` stb.) — minden modul a funkciójáról kap nevet.
- **TypeScript `strict: true`** (`tsconfig.server.json` és `tsconfig.app.json`).
- **Közös típusok és Zod-sémák** egy helyen: `packages/contracts/` (vagy `shared/contracts/`). Minden külső API-bemenet runtime validálva van.

---

## 2. Nem tárgyalható biztonsági garanciák

Minden fázis végén automatikus tesztekkel ellenőrizve:
1. **Append-only SHA-256 hash-láncos audit log** (ahol a fájlrendszer engedi, `chattr +a`).
2. **Vészleállítás** (Telegram `/stop`, `novaswarm lockdown`, `LOCKDOWN` fájl).
3. **Biztonsági visszaállítási pont és rollback** (`novaswarm restore-security`).
4. **Fail-closed hitelesítés** — az új alapértékek biztonságosak:
   - **Jelszó kötelező** alapból (a jelszó nélküli LAN mód csak explicit opt-in kapcsolóval engedélyezhető).
   - **LAN-only alapból** (nincs publikus internetre nyitott HTTP-port).
   - **Nincs `NOPASSWD sudo` alapból** (csak tudatos tulajdonosi engedélyezéssel).
   - Távoli mobil API (`/api/v1`) sosem örökli a jelszó nélküli módot.
5. **Sandbox nélküli kódvégrehajtás tilalma** (`bubblewrap` vagy Docker; egyik hiányában megtagadás).
6. **Titkosított kulcstár** (`.secrets.vault.json`), naplóban és API-válaszban maszkolva.
7. **Külső tartalom = adat, sosem utasítás** (prompt-injection védelem minden külső forrásnál).

### Egyértelmű 4 szintű jogosultsági modell

| Szint | Mit engedélyez? | Alapértelmezett jóváhagyási szabály |
|---|---|---|
| **1. Olvasás (`read`)** | Fájlolvasás, keresés, állapot, API GET | Automatikus |
| **2. Írás (`write`)** | Jegyzet, feladat, munkaterületi fájl módosítás | Automatikus vagy szabályfüggő |
| **3. Rendszer (`system`)** | Szolgáltatáskezelés, csomagtelepítés, hálózati/eszköz beállítás | Tulajdonosi jóváhagyás |
| **4. Veszélyes (`dangerous`)** | Shell parancs, törlés, biztonsági beállítás, külső írás | Mindig jóváhagyás (vagy tudatosan engedélyezett autonómia-profil + audit + rollback) |

---

## 3. Egységes konfiguráció és stabil Plugin API

- **Egyetlen konfigurációs modul (`server/core/config.ts`)**: Zod-sémával validált, környezeti változó + `.config.json` összevonással, dokumentált biztonságos alapértékekkel.
- **Verziózott Plugin API (`server/core/plugins/`)**:
  - `apiVersion: '1.0'`, életciklus-hookok (`onRegister`, `onAction`, `onDispose`), kötelező jogosultság-deklaráció és erőforrás-költségvetés.
  - 3 beépített példaplugin:
    1. `system-health-digest` (olvasási jogosultságú állapotösszegző)
    2. `markdown-daily-note` (írási jogosultságú napi jegyzet-generátor)
    3. `webhook-notifier` (kijövő értesítő sablon, jóváhagyási szabállyal)

---

## 4. Új képességek, amik beépülnek

- **Első 10 perces onboarding varázsló**: AI-kulcs beállítás → élő tesztüzenet → első automatizmus létrehozása.
- **Trust-nézet**: az audit logból generált átlátható idővonal — *mit csinált az ágens, miért, mennyibe került, és visszavonható-e (rollback)*.
- **Automatikus biztonsági mentés + időszakos visszaállítás-teszt** (dry-run restore verifikáció).
- **Verziózott release-ek, frissítés előtti snapshot és automatikus rollback** hibás health-check esetén.
- **Költségkeret és riasztás szolgáltatónként** (napi/havi limit, figyelmeztetés 80%-nál, lágy megállítás 100%-nál).

---

## 5. Új UI és dizájnrendszer

- **Egységes dizájnrendszer (`src/design-system/`)**: közös tokenek (szín, térköz, tipográfia), alapkomponensek (`Button`, `Card`, `Badge`, `Modal`, `Table`, `Tabs`, `Toast`, `EmptyState`), sötét/világos téma, teljes mobil reszponzivitás.
- **Legfeljebb 7 fő szekció** (minden funkció legfeljebb **2 kattintásra**):
  1. **Beszélgetés** (chat, hang, gyors kártyák)
  2. **Ágensek** (csapat, szerepkörök, MCP/skillek)
  3. **Feladatok** (Kanban, GTD, böngésző-akciók, kiegészítő stúdiók)
  4. **Memória** (Obsidian-szerű vault, RAG, jegyzetek, dokumentumok, tanulás)
  5. **Automatizmusok** (szabályok, receptek, ütemezés, napi brief, okosotthon)
  6. **Szolgáltatók és költségek** (kulcspool, Gemini/OpenAI/Anthropic/OpenRouter/Bedrock/Ollama, kvóta, költségkeret, konszenzus)
  7. **Rendszer** (Trust-nézet, audit log, vészleállító, biztonsági mentés, távoli mobil elérés, beállítások)
- **Bundle-splitting**: Vite `manualChunks` + útvonal-alapú `lazy()` betöltés; cél: fő belépő csomag **`< 500 KB gzip`**.

---

## 6. Fázisok és elfogadási kapuk

| Fázis | Tartalom | Elfogadási feltétel |
|---|---|---|
| **0 (Most)** | Funkcióleltár (`docs/FEATURE_INVENTORY.md`) + architektúra terv (`docs/ARCHITECTURE.md`) | Tulajdonosi jóváhagyás |
| **1** | `core/` + `providers/` újraírás (`<1000` sor/fájl), egységes config, Zod-validáció, 4 szintű jogosultság, `strict: true` | `lint`, `test`, `build` zöld + külön commit |
| **2** | `tools/` + `channels/` + `memory/` réteg, csatlakozók szétválasztása a router-határőrhöz | `lint`, `test`, `build` zöld + külön commit |
| **3** | `automation/` réteg, Plugin API v1 + 3 példaplugin, költségkeret-riasztás | `lint`, `test`, `build` zöld + külön commit |
| **4** | Új UI dizájnrendszerrel, 7 szekcióval, onboardinggal és Trust-nézettel, `< 500 KB gzip` fő csomag | `lint`, `test`, `build` zöld + leltár-ellenőrzés |
| **5** | Migráció: régi `.state.json`, `.secrets.vault.json`, SQLite, memória és audit-lánc veszteségmentes átvétele | Migrációs tesztek zöldek |
| **6** | Dokumentáció: README (képernyőképekkel, ha elkészülnek), `FEATURES.md` őszinte státuszokkal, `LICENSE`, `CHANGELOG.md` | `docs_readme.test.ts` + teljes CI zöld |
