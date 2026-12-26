# NovaSwarm spec-megfelelőségi audit — 0.9.11 (2026-12-26)

Spec: Gábor teljes specifikációja (1–18. pont + öt kimeneti komponens).
Jelölés: ✅ kész bizonyítékkal · 🔧 javítva ebben a körben · 👤 Gábor
lépése · ⚠️ őszintén hiányzik/részleges. Bizonyíték: 167/167 teszt,
`tsc --noEmit` (server+app, strict), `npm run build`, eslint, format,
i18n paritás 440 kulcs × 11 nyelv — mind zöld helyben.

| Pont | Állapot | Bizonyíték / megjegyzés |
|---|---|---|
| 1. Vízió, swarm, autonómia | ✅🔧 | Cselekvés-első szabály + hárítás-őr 0.9.11-ben; ágensek használat közben nőnek |
| 2. Referencia-minták | ✅ | Session/dreaming/sandbox minta, natív API hívások, nincs CLI-session függés |
| 3.1 Egyetlen igazság-forrás | ✅ | Kanban DB, közös üzenet-tár szálakkal 🔧, egyetlen Settings/cfg |
| 3.2 Minden beállítás hat | ✅ | Beállítások bekötve; auditált mezők valós kódhelyre mutatnak |
| 3.3 Valós állapot | ✅ | Probe-alapú státuszok (Ollama/Google/HA), „nincs bekötve/ellenőrizve” őszintén |
| 3.4 Bizonyított kész | ✅ | tsc+build+teszt kimenettel; kapukhoz blokkolást bizonyító teszt |
| 3.5 Autonómia + felügyelet | ✅🔧 | Felügyelő + szűk destruktív lista; cselekvés-első, nincs általános kérdezés |
| 4. Stack/struktúra/erőforrás | ✅ | TS/Express/React/Vite/Tailwind, spec 4.2 struktúra, hő/RAM throttle, systemd, node-pty+xterm |
| 5. Telepítő/frissítő/eltávolító | ⚠️ | install/update/uninstall megvan hardver+Ollama ajánlással; rendszer-csomag telepítés csak --apply; böngésző auto-nyitás nincs |
| 6. Onboarding wizard | ✅ | 6 lépés sorrendben, 11 nyelv elsőként, archetípusok, host kapu, mintaadat nélkül |
| 7. Adatmodell | ✅ | Agent/Settings/Memory/Kanban/Audit/McpServer/Skill entitások |
| 8. Jogosultság/biztonság | ✅ | Egyetlen host kapu + teszt, destruktív jóváhagyás, vészleállító, tiltott zónák, git higiénia, prompt-injection szabály |
| 9. Terminál fül | ✅ | Valódi PTY, több session, kapu, audit |
| 10. Ágens-architektúra | ✅🔧 | Hierarchia/org-chart, delegálás cselekvés-első prompttal, Felügyelő panel, explicit utasítás elsőbbsége |
| 11. Modellkezelés | ✅🔧 | Több szolgáltató (Bedrock is), kulcs-pool rotáció, felfedezés+ártábla, failover részletes hibával, kvóta jelölés; set_provider eszköz 🔧 |
| 12. Skillek/MCP/Google | ✅👤 | Dinamikus skill sandbox után, MCP auth panelek valós teszttel, katalógus-import; Google OAuth kód kész, éles bekötés 👤 |
| 13. Önmódosítás/git | ✅ | Snapshot+rollback, tiltott zóna, sandbox dry-run destruktív bizonyítással, Telegram jelzés |
| 14. Memória/dreaming/költség | ✅ | Vektor-keresés (lexikális, őszintén jelölve) + Obsidian vault, Light/Deep/REM, napi limit alap BE |
| 15. UI/kommunikáció | ✅🔧 | Ágens-chat+összefoglaló, hardver-monitor, szálak 🔧, 11 nyelv, előzmény nem törlődik, TTS web + gazdagép 🔧 |
| 16. Telegram | ✅🔧 | Egységes tár, név szerinti delegálás, teljes parancskészlet, jóváhagyás, cron; természetes magyar cselekvő utak 🔧 |
| 17. Backup/rendszer | ⚠️👤 | Ütemezett lokál backup/restore, atomikus írás; felhő backup Google OAuth után 👤; OS frissítés kapu mögött, éles runner őszintén nincs bekötve |
| 18. Öndokumentáció/OTA | ✅ | Docs nézet, valós verzió-összehasonlítás ETag cache-sel, frissítés adatvesztés nélkül |

Öt kimeneti komponens: (1) modell-felfedezés/kulcs-pool/failover ✅
teszttel; (2) Felügyelő sandbox destruktív bizonyítással ✅ (bwrap,
systemd-run limit polkit miatt részleges ⚠️); (3) git-rollback tiltott
zónával ✅; (4) dreaming Light/Deep/REM + költséglimit ✅; (5) terminál
kapuval+audit ✅.

Összesítés: kód/spec ~93%, éles készültség ~85%. Gábor lépései: Google
OAuth éles bekötés, felhő backup engedélyezése, polkit/memory-cgroup
döntés a teljes sandbox limitekhez. Őszintén hiányzik: telepítő
böngésző-nyitás és rendszer-csomag auto-telepítés alapból, OS frissítés
éles runner, vektor-DB embedding helyett lexikális keresés.
