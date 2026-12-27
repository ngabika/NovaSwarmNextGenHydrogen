# Autonómia-profilok

Állapot: **előkészítő modul, még nincs bekötve.** A
`server/system/autonomy.ts` tiszta függvényeket ad; settings UI,
route és a futtatási utak átállítása a szülő integrációs lépése.
Amíg az nem történik meg, a profilok nem hatnak a működésre, és ezt
a felületen sem szabad kész funkcióként mutatni.

## Miért

Ma az autonómia több külön kapcsolón múlik (`rootAccess`,
`skillsEnabled`, `autoMcpEnabled`, `dreamingEnabled`,
`lanWatchEnabled`, `dailyCostLimitEnabled`, `backupSchedule`), plusz
szétszórt jóváhagyási kapukon (destruktív parancs, Google küldés/
törlés, OS-frissítés, router-terv) és fix timeoutokon (root exec
60 s, sandbox alap 10 s / plafon 300 s, MCP kérés 30 s). A profil
ezeket fogja össze egy választássá, új kapcsolórendszer nélkül.

## Profilok és leképezés a meglévő kapcsolókra

| Kapcsoló (cfg) | Biztonságos | Önálló | Teljes | Egyéni |
|---|---|---|---|---|
| `rootAccess` (host kapu) | KI | BE | BE | kézi |
| `skillsEnabled` | KI | BE | BE | kézi |
| `autoMcpEnabled` | KI | BE | BE | kézi |
| `dreamingEnabled` | KI | BE | BE | kézi |
| `lanWatchEnabled` | BE | BE | BE | kézi |
| `dailyCostLimitEnabled` | BE | BE | BE | kézi |
| `backupSchedule` | `daily` | `daily` | `daily` | kézi |
| Jóváhagyás: destruktív | kell | kell | nem kér | kézi¹ |
| Jóváhagyás: külső küldés/törlés/fizetés | kell | kell | nem kér | kézi¹ |
| Jóváhagyás: OS-frissítés | kell | kell | nem kér | kézi¹ |
| Jóváhagyás: router-módosítás | kell | kell | nem kér | kézi¹ |
| Jóváhagyás: önmódosítás | kell | nem kér² | nem kér² | kézi¹ |
| Jóváhagyás: HA kapcsolás | kell | nem kér | nem kér | kézi¹ |
| Timeout root exec / sandbox / MCP | 30 s / 10 s / 15 s | 60 s / 60 s / 30 s | 300 s / 300 s / 60 s | kézi³ |

¹ Egyéni alapja az Önálló szabálya, kulcsonként felülírható.
² Snapshot + tiltott zónák + kulcs-scan ettől még kötelező (garancia).
³ Normalizálva: root exec 1–300 s, sandbox 50 ms–300 s, MCP 1–120 s.
Érvénytelen értékre alapérték (60 s / 10 s / 30 s); a timeout nem
kapcsolható ki, 0 és végtelen sosem érvényes.

Megjegyzések:

- **Önálló és Teljes kapcsoló-állása azonos** (a meglévő kapcsolók
  telítődnek: minden BE). A különbség a jóváhagyási szabály és a
  timeout. Ezért a cfg-ből önmagában nem dönthető el, melyik van
  érvényben: a bekötésnek a profil azonosítóját külön kell tárolnia
  (pl. `cfg.autonomyProfile`), és `detectAutonomyProfile(cfg,
  storedId)` csak egyező kapcsoló-állás mellett fogadja el a tárolt
  `full` értéket. Tárolt azonosító nélkül az óvatosabb Önálló a
  válasz.
- **Pénzösszeget profil sosem ír át** (`spendCapUsd`,
  `dailyCostLimitUsd`, `dreamingCapUsd`). A költségkeret kapcsolója
  Teljesben is BE marad: az autonómia nem korlátlan költés, az
  összeg emelése külön döntés.
- **MCP-szervert profil nem hagy jóvá.** Az `mcpServers[].approved`
  és a command-hash allowlist minden profilban változatlan; Teljes
  sem kapcsol be jóváhagyatlan szervert.
- A jelenlegi `config.json` állása (root KI, skill/auto-MCP/dreaming
  BE) egyik kész profilnak sem felel meg: az Egyéni.

## Garanciák — profilból nem kapcsolhatók ki

Ezek nem cfg-kapcsolók, és a modul semmilyen bemenetre nem ad vissza
kikapcsolt garanciát (`AUTONOMY_GUARANTEES`, típusosan is csak
`true` lehet). Kikapcsolási kísérletet a validálás elutasít és
listáz, hogy a bekötés auditálhassa.

- **Audit napló**: append-only, hash-láncolt, minden profilban.
- **LOCKDOWN + vészleállító**: minden profilban elérhető és blokkol,
  a Teljest is. Profilváltás nem old fel LOCKDOWN-t és nem nyúl az
  `emergencyStop` állapothoz — az állapot, nem kapcsoló.
- **Snapshot**: git snapshot önmódosítás előtt (hiba esetén
  rollback), mentés/snapshot destruktív futtatás előtt Teljesben is,
  plusz napi backup ütemezés a kész profilokban. Ha a snapshot nem
  készül el, a futtatást blokkolni kell.
- **Kötelező exec-timeout**: plafonnal, kikapcsolhatatlanul.
- **Titok csak vaultból**: profilváltással sem kerül ki titok, és
  az exec-env nem örökli a `process.env`-et (lásd sudo-döntés).

## sudo -n újraírási döntés

Jelenlegi út (`server/index.ts`, `runRoot`/`runCommand`):

```js
exec(`sudo -n bash -c '<kézzel escape-elt parancs>'`,
  { shell: "/bin/bash", timeout: 60000,
    env: { ...process.env, HOME: "/root" } })
```

Problémák: dupla shell-parse és kézi idézőjel-escape (törékeny, egy
hibás escape parancs-szétválást okozhat), a teljes `process.env`
— benne esetleges titkokkal — átöröklődik a root gyerekfolyamatba,
a `.bashrc` engedély-zajt utólagos regex szűri a kimenetből.

**Döntés: `execFile` argv-forma, külső shell nélkül**
(`planSudoExec` tiszta függvény adja a tervet):

```js
execFile("sudo", ["-n", "--", "/bin/bash", "-c", command],
  { shell: false, timeout: timeoutMs, maxBuffer: 1024 * 1024,
    env: { PATH: "…rögzített…", HOME: "/root",
           LANG: "C.UTF-8", TZ: "Europe/Budapest" } })
```

- A `-n` **marad**: nem interaktív, jelszót sosem kér, nem lóghat
  prompton. Ha a sudoers jelszót követel, őszinte hibával áll le.
  Nincs `sudo -S` vaultban tárolt jelszóval és nincs jelszó-prompt
  semmilyen profilban.
- A parancs egyetlen argv-elem a `bash -c`-nek: nincs escape-réteg,
  a `run_command` shell-szemantikája változatlan.
- Nem login shell (`-c`, nem `-lc`): nincs `.bashrc` mellékhatás és
  zaj, így a kimenet-szűrő regex is elhagyható; a PATH rögzített.
- Ha a folyamat már root (uid 0), a sudo kihagyható; egyébként
  kötelező — Teljes profil sem hagyhatja el, és nem helyettesíti
  jelszóval.
- Üres vagy NUL-t tartalmazó parancs elutasítva.
- A jóváhagyási kapu (`guardDestructive`) és az audit a terv
  végrehajtása **előtt** marad; a terv önmagában nem futtat semmit.

## Bekötési lépések (szülő integráció)

1. `server/system/autonomy.ts` felvétele a `tsconfig.server.json`
   include listájába és az eslint fájllistába; teszt felvétele a
   `package.json` test/lint listájába (`test/v0937c.test.js` addig
   önállóan fordítja a modult ideiglenes mappába).
2. Profilazonosító tárolása (pl. `cfg.autonomyProfile`), settings
   felület a négy profillal és az `autonomySummaryHu` szövegével;
   profilváltás auditálása (`autonomy.profile` esemény, régi→új).
3. Profilváltáskor a `resolveAutonomyProfile(...).switches` patch
   alkalmazása + `saveCfg()`; elutasított Egyéni kulcsok
   visszajelzése, nem néma eldobása.
4. Jóváhagyási kapuk átállítása `decideAutonomyExecution`-re
   (destruktív, Google külső írás, OS-frissítés, router-alkalmazás,
   önmódosítás, HA kapcsolás), LOCKDOWN-blokk megtartásával.
5. `runRoot` átállítása a `planSudoExec` tervére (`execFile`,
   scrubbed env, profil-timeout); sandbox/MCP timeout a profilból.
6. Élő ellenőrzés a Pi-n minden profilban, beleértve: LOCKDOWN
   Teljesben is blokkol, snapshot-hiba destruktív futtatást blokkol,
   sudo jelszóigény esetén őszinte hiba, nem prompt.

## Tesztek

`test/v0937c.test.js` — profil-leképezés, garancia-elutasítás,
alapérték-szemantika, Önálló/Teljes megkülönböztetés, Egyéni
validálás, timeout-normalizálás, LOCKDOWN-blokk, sudo-terv.
