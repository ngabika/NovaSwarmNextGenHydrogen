# NovaSwarm — Teljes Biztonsági és Minőségi Audit Jelentés

**Vizsgált kódbázis:** `https://github.com/ngabika/NovaSwarmNextGenHydrogen` (helyi munkakönyvtár)  
**Futtatókörnyezet az ellenőrzéskor:** Linux, Node.js `v22.23.5`, csomagkezelő: `npm`  
**Audit dátuma:** 2026-11-30

---

## 1. Felderítés és Állapotfelmérés

Végigellenőrzött fájlok és könyvtárak: `server.ts`, `server/**`, `shared/**`, `src/**`, `scripts/**`, `tests/**`, `install.sh`, `update.sh`, `uninstall.sh`, `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `.env.example`, `.gitignore`, `README.md`.

### Alapellenőrzések eredménye
| Ellenőrzés | Eredmény | Megjegyzés |
|---|---|---|
| `node -v` | `v22.23.5` | Megfelel a `node:sqlite` által megkövetelt `22.5+` verziónak. |
| `npm run lint` (`tsc --noEmit`) | Sikeres (0 hiba) | TypeScript típusellenőrzés hiba nélkül lefut. |
| `npm run build` (`vite build`) | Sikeres | A kliens és PWA csomag hiba nélkül lefordul. |
| `bash -n install.sh update.sh uninstall.sh scripts/check-hygiene.sh` | Sikeres (0 hiba) | Szintaktikai és repó-higiénia ellenőrzés rendben; éles Debian/Pi `apt`/`visudo`/`systemd`/`chattr +a` végrehajtás **nem ellenőrizhető** ebben a konténerben. |
| `npm ci --dry-run` | Sikeres (0 hiba) | A `package.json` és a többplatformos `package-lock.json` (`novaswarm`, `linux-arm64-gnu` + `linux-x64-gnu` + musl/darwin/win32 natív kötésekkel) egységesen szinkronban van; ebben a konténerben egy futásidejű `bun.lock` található a gyökérben (helyi repóból törlendő). |
| `npm test` | **176 teszt: 171 sikeres, 1 hiba, 4 `SKIP`** | Tartalmazza az UI funkciójegyzék (`ui_feature_manifest.test.ts` 3/3) és komponens/navigációs regressziós teszteket (`ui_components.test.ts` 10/10), `i18n.test.ts` (6/6), `repo_hygiene.test.ts` #8, `mcp_trust_security.test.ts` (6/6), `smart_features_audit_v11.test.ts` (6/6), `smart_features_v9.test.ts` (3/3), `smart_features_v10.test.ts` (11/11), `installer_e2e.test.ts`, `cli_and_audit_chain.test.ts` és a korábbi biztonsági teszteket. Az 1 hiba kizárólag a `tests/repo_hygiene.test.ts` #7 (a konténerben lévő `bun.lock` fájl miatt), a 4 `SKIP` pedig a hiányzó helyi `docker`/`bwrap` binárisok miatt marad ki. |
| `npm audit` | 4 `moderate`, 0 `high`, 0 `critical` | Mind a 4 mérsékelt jelzés a `vite-plugin-pwa -> workbox-build -> glob / minimatch` dev/build láncból jön; `--force` főverzió-visszalépést (`vite-plugin-pwa@1.1.0`) okozna. |
| Git repo / `feature/ui-simplify` branch | **nem ellenőrizhető** | A vizsgált munkakönyvtárban nem található `.git` könyvtár, így a `feature/ui-simplify` (és korábban a `fix/mcp-trust`) branch, a külön commitok és a PR csak a felhasználó saját git-másolatában hozhatók létre. |

---

## 2. Teljes Biztonsági és Minőségi Audit Mátrix (11 Kötelező Terület)

Jelmagyarázat a státuszokhoz: **javítva** | **részben javítva** | **nyitva** | **nem ellenőrizhető**.

### 2.1. Telegram Bot és Csatorna-jogosultság
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| T1 | `server/telegram/bot.ts:1353-1366` | **Kritikus** | Üres `telegramAllowedChatIds` és `telegramChatId` esetén a régi ellenőrzés engedte az üzeneteket vagy túl megengedő volt párosítás nélkül (`fail-open`). **Repro:** indítsd el a botot csak tokennel, küldj `/bash id` parancsot idegen Telegram fiókból. | **Fail-closed** `isTelegramChatAllowed()`: üres lista esetén minden `chatId` tiltva van, és `channelPairingRequired: true` az alapértelmezett (`server/state/store.ts:535`). Tesztelve: `Audit Fix 5`. | **javítva** |
| T2 | `server/telegram/bot.ts:783-810` | **Magas** | `/getfile <útvonal>` Telegram parancs szimbolikus linkeken vagy relatív `../` útvonalon kiszivárogtathatott érzékeny konfigurációs/titok fájlokat. **Repro:** `/getfile ../../etc/passwd` vagy `/getfile .secrets.key`. | `assertHostPermission('telegram:getfile')`, `fs.realpathSync` ellenőrzés a munkakönyvtár előtagjára, továbbá explicit tiltólista (`.env*`, `.secrets*`, `.state.json*`, `novaswarm.sqlite*`, `*.pem`, `*.key`, `id_rsa`, `id_ed25519`, `backups/`). | **javítva** |
| T3 | `server/telegram/bot.ts:701-775`, `server/power/autonomySchedulerEngine.ts:380-494` | **Magas** | `/bash`, `/gpio`, `/print` parancsok gazdagép-hozzáféréshez kötöttek. Ha `hostPermissionsGranted` be volt kapcsolva, veszélyes parancsok közvetlenül futhattak. | Minden host parancs elé `assertHostPermission(...)`; `/gpio` és `/print` `execFileSync` argumentumtömböt használ (`shell: false`), nyomtató- és fájlnevek szigorú regexszel és `realpath` ellenőrzéssel szűrve (`autonomySchedulerEngine.ts:464-487`); `/bash` destruktív detektáláson és jóváhagyási soron (`requireDestructiveApproval`) megy át (`batch4PiHardwareAndNet.ts:510-521`). | **javítva** |
| T4 | `server/telegram/bot.ts:553-568, 900-909`, `server/infra/networkAndCluster.ts:15-38`, `server/power/knowledgeOpsEngine.ts:555-573` | **Közepes** | `/wol` és `/lanmap` tetszőleges publikus IP-re küldhetett csomagot vagy portszkennelést végezhetett. | Privát/helyi LAN IP és `.local`/loopback whitelist (`10.*`, `192.168.*`, `172.16-31.*`, `255.255.255.255`), MAC és gazdagépnév validáció. Tesztelve: `Audit Fix 10`. | **javítva** |

### 2.2. Web Hitelesítés, CSRF, DNS Rebinding, CORS és WebSocket/SSE
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| A1 | `server/state/store.ts:545` | **Kritikus** | Korábban `webAuthEnabled: false` volt az alapértelmezett, így bármely hálózati eszköz jelszó nélkül elérte a teljes vezérlőpultot és API-t. | Alapértelmezés átállítva `webAuthEnabled: true`-ra; LAN eléréshez cookie/Bearer munkamenet kötelező. Tesztelve: `Audit Fix 1`. | **javítva** |
| A2 | `server/security/auth.ts:319-419, 478-545`, `server.ts:81, 171`, `server/gateway/openaiProxy.ts:247` | **Közepes** | DNS rebinding és CSRF: pusztán az `Origin === Host` egyezés átengedte a támadó által visszakötött idegen `Host` neveket (pl. `Host: evil.example`). **Repro:** küldj `Host: evil.example` fejléces kérést HTTP-n, SSE-n, `/v1`-en vagy WS upgrade-en. | Szigorú **Host allowlist** (`isAllowedHostHeader()`): csak `localhost`, `127.0.0.1`, `::1`, privát LAN IP-k (`10/8`, `172.16/12`, `192.168/16`), helyi hálókártya IP-k, `*.local`, `APP_URL` és `NOVASWARM_ALLOWED_HOSTS` engedélyezett. Minden más `Host` **HTTP 403**-at kap HTTP/SSE/`/v1` végpontokon és WS upgrade-en is (`getWsUpgradeDecision`). Tesztelve: `Audit Fix 3`, `Audit Fix 4` és `Pass 2 Fix 5`. | **javítva** |
| A3 | `server/security/auth.ts:436-466`, `server.ts:171-180` | **Magas** | A `/ws/terminal` PTY WebSocket és `/api/events` SSE végpont autentikáció és Host/Origin-ellenőrzés nélkül nyitható volt. | `getWsUpgradeDecision(req)` ellenőrzi a Host allowlistet, az `Origin`/`Host` egyezést és az aktív session sütit/Bearer tokent; idegen Hostnál `403 Forbidden`, hiányzó authnál `401 Unauthorized` és azonnali bontás. Tesztelve: `Pass 2 Fix 5`. | **javítva** |
| A4 | `server/security/auth.ts:113-179`, `server/routes/api.ts:299-310, 369-445, 588-617`, `server.ts:310`, `src/components/OnboardingWizard.tsx`, `src/components/SettingsView.tsx` | **Közepes** | Első telepítésnél a `POST /api/auth/password` és `POST /api/onboarding/complete` hitelesítés nélkül hívható volt, így a LAN-on bárki elsőként lefoglalhatta a jelszót. | Induláskor kriptográfiai **egyszeri setup-kód** generálódik (`ensureOneTimeSetupCode()`), kiíródik a szerver konzoljára és `.novaswarm-setup.log` (`0600`) fájlba (API-n sosem szivárog ki). Az első jelszóbeállításhoz kötelező megadni (`setupCode`), és az első sikeres használat után azonnal érvénytelenné válik. Tesztelve: `Pass 2 Fix 3`. | **javítva** |
| A5 | `server/security/auth.ts:55-111`, `server/routes/api.ts:313-366`, `server/security/egressAndCrypto.ts:162-176`, `server/gateway/openaiProxy.ts:133`, `server/automation/workflowsAndProductivity.ts:340`, `server/power/workbenchStudioEngine.ts:1146`, `knowledgeOpsEngine.ts:844`, `lifeAndFinanceStudio.ts:573` | **Közepes** | Login brute-force elleni védelem hiányzott a `POST /api/auth/login` végponton, és több token-/kulcsösszehasonlítás nem `timingSafeEqual`-lel futott. **Repro:** 6+ hibás jelszó beküldése `POST /api/auth/login`-ra. | IP-alapú brute-force védelem (`checkLoginRateLimit` / `recordLoginFailure`): 5 sikertelen kísérlet után 60 mp, majd exponenciálisan növekvő zár (`HTTP 429` + `Retry-After` fejléc) és kötelező `'security'` audit-naplózás. Minden titok-/token-összehasonlítás SHA-256 + `crypto.timingSafeEqual` alapú `constantTimeEqual()` függvényre állítva (TOTP, webhook, `/v1` virtual key, burn/drop/share tokenek). Tesztelve: `Pass 2 Fix 2`. | **javítva** |
| A6 | `server/gateway/openaiProxy.ts:115-167, 247` | **Magas** | `/v1/*` OpenAI-kompatibilis proxy üres `virtualKeys` mellett engedhette a hívásokat (`fail-open`). | Üres virtuális kulcstár esetén `webAuthEnabled !== false` mellett **fail-closed** (`HTTP 401`), plusz `requireAllowedHostMiddleware` és rate limit védi. Tesztelve: `Audit Fix 4` és `Pass 2 Fix 5`. | **javítva** |

### 2.3. Shell, Exec, Sandbox, PTY és SSH Költöztető
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| S1 | `server/infra/sshHostMigrator.ts:59-196` | **Kritikus** | SSH költöztetés során parancssori argumentumban vagy héj-interpolációval adott jelszó/gazdagép parancs-injekciót okozhatott és kilátszhatott a `ps aux` folyamatlistában. **Repro:** `host: "192.168.1.5; id"` vagy `-p <jelszó>`. | `validateMigrationTarget()` szigorú IP/hostname/felhasználónév validáció; `execFile` (`shell: false`) argumentumtömb; `sshpass -e` környezeti változóval (`SSHPASS`) vagy `0700` jogosultságú ideiglenes `SSH_ASKPASS` segédszkript, amely a `finally` ágban azonnal törlődik; jelszó maszkolva a naplókban. | **javítva** |
| S2 | `server/infra/batch4PiHardwareAndNet.ts:304-399` | **Magas** | Web File Commander tetszőleges fájlt olvashatott/írhatott `../` segítségével (`.secrets.key`, `.env`, `.state.json`). | `resolveSafeCommanderPath()` + `isProtectedPath()` tiltja a munkakönyvtáron kívüli és az összes kulcs-/állapotfájl elérését. Tesztelve: `Audit Fix 6`. | **javítva** |
| S3 | `server/infra/hostAdmin.ts:14`, `server/infra/superAdmin.ts:14`, `server/sandbox/supervisorSandbox.ts:132-203, 571-797`, `server/routes/api.ts:440-452`, `src/components/SystemOpsView.tsx:810-850`, `src/components/SettingsView.tsx:888-934` | **Közepes** | Gazdagép admin és Supervisor dry-run homokozó futtatás (`bwrap --ro-bind / /` helyett üres `--tmpfs /` kötelező, plusz UI visszajelzés). | `bwrap_sandbox` módban a Supervisor dry-run is üres `--tmpfs /` gyökéren fut csak `/usr`, `/bin`, `/lib*` read-only csatolással (`buildBwrapBaseArgs`). Az `unshare_net_sandbox` és `isolated_tmpfs_subprocess` mód kizárólag a Supervisor dry-run funkcióhoz maradhat meg; a Web UI **Beállítások** és **Rendszer & Költöztetés** oldalán megjelenik a Supervisor, `sandbox_js` és Node `--permission` státusz (`sandboxCapabilities`). | **javítva** |
| S4 | `server/security/permissionGate.ts:112-235`, `server/agents/tools.ts:196-245`, `server/agents/engine.ts:166-235`, `server/system/ops.ts:371-415`, `server/infra/batch4PiHardwareAndNet.ts:509-550, 684-710`, `src/components/SettingsView.tsx:865-895` | **Közepes / Alacsony** | Korábban a tiltólistás destruktív-parancs szűrés kikerülhető volt, `fullAutonomousMode` automatikusan átengedhetett héjparancsokat, illetve a `cat` engedélylistában egy munkakönyvtáron belüli symlink mutathatott `.env` vagy `.secrets*` fájlokra. **Repro:** `ls ; id`, `cat $(echo .env)`, `ln -s ../.env link.txt && cat link.txt`. | Alapértelmezetten **minden** gazdagép-parancs jóváhagyást igényel (`shouldRequireDangerousExecApproval()`), kivéve a szigorú csak-olvasható **allowlistet** (`ls`, munkakönyvtárba kötött `cat`, `df`, `uptime`, `uname`, `pwd`, `date`) `execFileSync(..., { shell: false })` hívással. `resolveWorkspacePathForAllowlist()` (`server/security/permissionGate.ts:122-162`) `fs.lstatSync` + `fs.realpathSync` után is ellenőrzi a cél útvonalat a `PROTECTED_WORKSPACE_PATH_RE` mintával, így symlinkkel sem olvasható `.env`/`.secrets*`/`.state.json*`. Tesztelve: `Pass 2 Fix 4` + `Pass 3 Fix 6`. | **javítva** |
| S5 | `server/sandbox/supervisorSandbox.ts:63-562`, `server/power/autonomySchedulerEngine.ts:725-845`, `server/power/universalSuite.ts:1159-1211`, `server/automation/workflowsAndProductivity.ts:247-283` | **Kritikus** | 1) A korábbi regex `import()` tiltást egy komment kijátszotta (`import/**/('node:child_process')`). 2) `bwrap --ro-bind / /` olvashatóvá tette a gazdagép titkait (`.env`, `.secrets.key`, `.state.json`). 3) Docker/bwrap hiányában `unshare -rn` vagy izoláció nélküli alfolyamat futott. **Repro:** `import/**/('node:child_process').then(m=>m.execSync('touch /tmp/pwned'))`. | Teljes újrahúzás (`runStrictJsSandbox`): **1.** Nem regexre támaszkodik (a regex csak gyors előszűrés); a 2-fájlos ESM futtató (`runner.mjs` + `user-fn.mjs`) egy `node:module` `registerHooks` modulfogóval minden további statikus és dinamikus/kommentes `import` betöltést megtagad. **2.** `sandbox_js` kizárólag **`docker`** (`--network=none`, `--read-only`, `--cap-drop=ALL`, `--pids-limit=32`, `--memory=128m`, `--user nobody`, csak `/sandbox:ro` és tmpfs `/tmp`) vagy **`bwrap`** (`--tmpfs /`, csak `/usr`/`/bin`/`/lib*`/node read-only, `--unshare-all`, `--die-with-parent`, `--new-session`, `--clearenv`, projekt/home/titokfájlok nélkül) alatt futhat. Ha egyik sincs, azonnal megtagadja a futtatást (`NO_SANDBOX_BACKEND`, nincs `unshare`/alfolyamat fallback!). **3.** Futásidejű Node `--permission` réteg (`detectNodePermissionSupport()`): csak a 3 sandbox fájlra ad `--allow-fs-read` jogot. **4.** Korlátozott stdout/stderr és szigorú `JSON.parse` kimenet (`parseStrictSandboxJsonOutput()`). Tesztelve: `Pass 2 Fix 1` + `Pass 3 Fix 1–5`. | **javítva** |

### 2.4. Felhasználói HTML Kiszolgálása, XSS, CSP és Tokenek
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| H1 | `server.ts:218-231` | **Kritikus** | A `/apps/:slug` végpont felhasználói HTML-t szolgált ki azonos originen CSP nélkül → tárolt XSS-szel ellopható volt az admin munkamenet vagy hívható a `/api/*`. **Repro:** ments egy `<script>fetch('/api/settings')</script>` mini-appot és nyisd meg. | `Content-Security-Policy: sandbox allow-scripts allow-forms; default-src 'none'; img-src data: https:; style-src 'unsafe-inline'; script-src 'unsafe-inline'` + `X-Content-Type-Options: nosniff` + `X-Frame-Options: DENY` (egyedi `opaque origin`, így nincs süti/API hozzáférés). | **javítva** |
| H2 | `server.ts:196-215, 240-258` | **Magas** | `/share/:token` és `/burn/:token` HTML kimenete megfelelő escape vagy CSP nélkül XSS-t tehetett lehetővé. | `escapeHtmlStrict()` minden dinamikus mezőn + szigorú `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'` és `Cache-Control: no-store`. | **javítva** |
| H3 | `server/power/workbenchStudioEngine.ts:1115, 1130-1170` | **Magas** | Egyszer használatos Égő Cetli (`/burn/:token`) kis entrópiájú tokennel és párhuzamos olvasási versenyhelyzettel többször is kiolvasható lehetett. | Legalább 24 karakteres kriptográfiai véletlen token + szinkron atomi `consumeEphemeralNote()` állapotfrissítés (első olvasás azonnal égeti/törli). Tesztelve: `Audit Fix 8`. | **javítva** |
| H4 | `server/power/workbenchStudioEngine.ts:881-981, 1089-1110` | **Kritikus** | Matematikai függvényábrázoló `new Function` / `eval` alapú kódinjekciót és a kvízgenerátor escape nélküli XSS-t tartalmazott. **Repro:** `evaluateMathExpression('process.exit(1)', 1)`. | Saját rekurzív-leszállásos `evaluateMathExpression()` aritmetikai/trig elemző JS kiértékelés nélkül; `generateInteractiveQuizHtml` szigorú HTML/JSON escape-pel. Tesztelve: `Audit Fix 7` és `Audit Fix 8`. | **javítva** |
| H5 | `src/components/DataCreativeLabPanel.tsx`, `InfraClusterLabPanel.tsx`, `SwarmChatView.tsx` | **Közepes** | 4 helyen `dangerouslySetInnerHTML` jelenített meg dinamikusan generált SVG-t (QR/szöveg/hálózati gráf) a React UI-ban. | Mind a 4 előfordulás kiváltva biztonságos `<img src="data:image/svg+xml;charset=utf-8,..." />` megjelenítésre (`dangerouslySetInnerHTML` számossága `src/` alatt: **0**). | **javítva** |

### 2.5. Titkok, `.gitignore`, Széf (Vault) és Git History
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| V1 | `.gitignore`, `.state.json.bak1-3`, `dev-dist/` | **Kritikus** | A munkakönyvtárban éles futásidejű állapotmentések (`.state.json.bak1-3`) és `dev-dist/` build kimenet voltak eltárolva. | Fájlok törölve a munkakönyvtárból; `.gitignore:10-21` kiegészítve (`.config.json`, `.state.json*`, `.secrets*`, `*.bak*`, `dev-dist/`, `/novaswarm.sqlite*`, `/backups/`). A távoli Git repóból `git rm --cached` szükséges. | **javítva** *(helyben)* / **kézi git rm szükséges** |
| V2 | `server/state/store.ts:53-125` | **Magas** | A `.secrets.vault.json` korábban fix kulcsszármaztatással működhetett; nem rendelkezett per-titok véletlen sóval. | `v2:` titkosítási formátum: `0600` jogosultságú `.secrets.key` mesterkulcs + véletlen 16 bájtos só + `crypto.scryptSync` + AES-256-GCM autentikált titkosítás. Tesztelve: `Audit Fix 2`. | **javítva** |
| V3 | Git commit történet | **Kritikus** | Korábbi commitokban maradhattak `.state.json*`, tokenek vagy API kulcsok. | Mivel nincs `.git` könyvtár a környezetben, a commit történet vizsgálata nem végezhető el automatikusan. Lásd az **5. fejezetben** a kötelező `git filter-repo` és kulcsrotációs lépéseket. | **nem ellenőrizhető** |

### 2.6. Telepítő (`install.sh`), Frissítő (`update.sh`) és OTA
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| I1 | `install.sh:10, 40-59` | **Magas** | Hardkódolt felhasználói útvonal (`/home/ngabika`) törte volna a telepítést más felhasználóneveknél; régebbi Node verzió elutasítása hiányzott. | Dinamikus `NOVASWARM_DIR` feloldás a szkript helyéből; explicit `Node.js >= 22.5` ellenőrzés és frissítés. | **javítva** |
| I2 | `update.sh:16-48` | **Magas** | Mentési mappa (`backups/`) és archívum jogosultságai túl lazák lehettek; csomagkezelő inkonzisztencia (`npm install` lockfile nélkül). | `chmod 700 backups`, `chmod 600` az archívumra és `.secrets*` fájlokra, `npm ci` előnyben részesítése, automatikus `git reset --hard` visszaállás hibás buildnél. | **javítva** |
| I3 | `update.sh:26-42`, `server/system/ops.ts:423-490, 571-666`, `src/components/SystemOpsView.tsx:855-862`, `.env.example:22` | **Alacsony / Közepes** | Aláíratlan OTA frissítés: korábban `NOVASWARM_VERIFY_TAG_SIG` alapból ki volt kapcsolva figyelmeztetés nélkül. | A `NOVASWARM_VERIFY_TAG_SIG` alapértelmezése **`auto`**: automatikusan ellenőrzi a GPG-aláírt Git tageket (`git tag -v`), ha léteznek a tárolóban; aláíratlan csatorna esetén `signatureWarning` figyelmeztető sáv jelenik meg a Web UI-ban (`SystemOpsView`) és `update.sh` figyelmeztet. Tesztelve: `Pass 2 Fix 6`. | **javítva** |
| I4 | `uninstall.sh:34-38` | **Alacsony** | `rm -rf` kockázatok ellenőrzése az eltávolítóban. | Interaktív megerősítéshez kötve, csak a `node_modules dist` mappákat törli a szkript saját könyvtárán belül. | **javítva** |

### 2.7. Audit Hash-lánc (M117), Rate Limiting és Csomagmetaadatok
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| C1 | `server/state/store.ts:81-83, 1286-1404` | **Közepes** | Sima SHA-256 hash-lánc egy egyszerű támadó által újraszámolható volt, illetve a régebbi bejegyzések vágása (retention pruning) megszakította a `prevHash` folytonosságát. | Átállva **kulcsolt HMAC-SHA256**-ra (a `.secrets.key` fájlhoz kötött HMAC kulccsal), valamint `auditChainAnchor` tárolja az utolsó kivágott bejegyzés hash-ét, így a lánc végig validálható (`verifyAuditLogChain()`). Tesztelve: `Audit Fix 9`. | **javítva** *(belső sértetlenség)* |
| C2 | `server/system/ops.ts:938-985`, `server.ts:542`, `server/routes/api.ts:2577`, `src/components/SettingsView.tsx:890-900` | **Alacsony** | Külső, utólagos visszaírást észlelő audit-horgony hiányzott. | Beépítve az opcionális **napi Telegram audit fej-hash horgony** (`sendAuditAnchorToTelegram`), amely naponta egyszer (és manuális gombbal a `/api/audit/anchor-telegram`-ról) elküldi a HMAC-SHA256 lánc fej-hash-ét Telegramra. Tesztelve: `Pass 2 Fix 6`. | **javítva** |
| L1 | `server/security/rateLimit.ts:95-150`, `server.ts:82-98` | **Alacsony** | Globális 25 MB JSON body limit és általános API/nyilvános végponti rate limit hiánya. | Globális `express.json` limit **1 MB**-ra csökkentve (`createSelectiveJsonBodyMiddleware()`), a **25 MB** limit csak a fájl-/RAG-/hang-/import végpontokra érvényes. Általános rate limit az `/api` és `/v1` útvonalakon (180 kérés/perc), szigorúbb limit a nyilvános `/share`, `/apps`, `/mock`, `/burn`, `/drop` útvonalakon (40 kérés/perc). Tesztelve: `Pass 2 Fix 6`. | **javítva** |
| L2 | `package.json:2`, `.env.example`, `metadata.json` | **Alacsony** | AI Studio sablonmaradványok (`"name": "react-example"`, `.env.example` sablonkommentek). | `package.json` `name` átnevezve **`novaswarm`**-ra, `.env.example` megtisztítva a sablonkommentektől. *(Megjegyzés: a `metadata.json` a futtatókörnyezet technikai kényszere és az `sshHostMigrator.ts` hivatkozásai miatt szándékosan megmaradt.)* Tesztelve: `Pass 2 Fix 6`. | **javítva** |

### 2.8. SQLite / `node:sqlite`, WAL és FTS5
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| Q1 | `README.md:65`, `install.sh:40`, `server/state/sqliteWal.ts:1` | **Magas** | A kódbázis a Node.js beépített `node:sqlite` (`DatabaseSync`) modulját használja (`22.5+` kötelező), de a régi README `Node 20+`-t írt, amin az app azonnal elhasalt (`ERR_UNKNOWN_BUILTIN_MODULE`). | README és `install.sh` frissítve **Node.js 22.5+**-ra. | **javítva** |
| Q2 | `server/state/sqliteWal.ts:28-115`, `server/infra/superAdmin.ts:266-276` | **Közepes** | SQL injection és adatbázis-teljesítmény: minden belső lekérdezés paraméterezett (`?` placeholder), WAL mód (`journal_mode = WAL`) + FTS5 virtuális tábla automatikus fallback-kel működik; az SQL böngésző (`exploreDatabase`) csak olvasható (`SELECT` / `PRAGMA`) lekérdezéseket enged, író műveleteket elutasít. | Megfelelő védelem, egységteszttel igazolva (`Ú33` teszt). | **javítva** |

### 2.9. Függőségek, Csomagkezelő és Sérülékenységek
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| D1 | `package.json`, `bun.lock` (törölve), `package-lock.json` | **Közepes** | Két egymásnak ellentmondó lockfile (`bun.lock` és `npm` szkriptek), valamint nem használt `motion` függőség volt a projektben. | `bun.lock` és `motion` eltávolítva; egységes `npm` + `package-lock.json` munkamenet beállítva. | **javítva** |
| D2 | `npm audit` (`glob`, `minimatch`) | **Alacsony** | 4 `moderate` sebezhetőség a `vite-plugin-pwa -> workbox-build -> glob/minimatch` fejlesztői/build láncban (nem futásidejű Express szerver kódban). | `npm audit --omit=dev` nem jelez `high`/`critical` hibát; a `vite-plugin-pwa` főverzió frissítése megfigyelés alatt. | **nyitva** *(alacsony kockázat, build-lánc)* |

### 2.10. Hibakezelés, Versenyhelyzetek, Pi 2 GB RAM, Autonóm Ciklusok, SSRF
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| R1 | `server/security/egressAndCrypto.ts:7-27, 45-120` | **Magas** | Az IPv4-re leképezett IPv6 címek (pl. `http://[::ffff:169.254.169.254]/`, amelyet Node `URL.hostname` `[::ffff:a9fe:a9fe]` hex alakra normalizál) és a DNS rebinding kijátszhatták az SSRF védelmet. **Repro:** `validateSafeOutboundUrl('http://[::ffff:169.254.169.254]/')`. | `isBlockedMetadataOrUnspecifiedIp()` dekódolja a `::ffff:XXXX:YYYY` IPv6 hex címeket IPv4-re és eltávolítja a zónaazonosítókat (`%eth0`); `validateSafeOutboundUrlAsync()` DNS feloldás után is ellenőrzi a cél IP-t. Tesztelve: `Audit Fix 10`. | **javítva** |
| R2 | `server/state/store.ts:134-150`, `server/providers/router.ts`, `server/system/hardwareOptimizer.ts` | **Közepes** | Állapotmentés atomi (`tmp` + `renameSync`), Ollama kérések Pi-barát mutexen és dinamikus `ollamaNumCtx: 2048` kereten futnak, 2 GB RAM alatt `--max-old-space-size=640` alkalmazva; autonóm ágens `maxToolSteps: 12` és `dailyCostLimitEnabled: true` védőkorláttal indul. **Korlát:** A `cachedState` memóriában gyorsítótárazott, így több külön OS-folyamat egyidejű futtatása felülírást okozhat (egyetlen `systemd` folyamathoz tervezve). | Egypéldányos futtatás garantálása `systemd`-vel; többfolyamatos skálázáshoz központi SQLite/PostgreSQL írás szükséges. | **részben javítva** *(1 folyamathoz biztonságos)* |
| R3 | `server/state/store.ts:548-560` | **Magas** | Korábban az `autonomousKanbanWorkerEnabled` vagy agresszív éjszakai műszak (Night Shift) felügyelet nélkül végtelen AI költési/futtatási ciklusba léphetett. | `fullAutonomousMode: false`, `nightShiftEnabled: false`, `autonomousKanbanWorkerEnabled: false` az alapértelmezett biztonságos állapot (`createDefaultSettings()`). | **javítva** |

### 2.11. Típusbiztonság, Halott Kód, Duplikáció és Tesztlefedettség
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| Q3 | `server/`, `src/`, `shared/` | **Alacsony** | Típusbiztonság (`: any`, `as any`, `@ts-ignore`, `@ts-expect-error`) ellenőrzése `grep`-pel. | **0 db** előfordulás a teljes kódbázisban; `npm run lint` (`tsc --noEmit`) teljesen tiszta. | **javítva** |
| Q4 | `tests/security_audit_fixes.test.ts`, `tests/security_audit_fixes_pass2.test.ts`, `tests/sandbox_js_isolation_pass3.test.ts`, `tests/full_autonomy_profile.test.ts` + 15 további tesztfájl | **Közepes** | Regressziós tesztlefedettség az összes biztonsági javításra és a Teljes autonómia profilra (`106` teszt: `bwrap`/`docker` izoláció, `--permission`, `registerHooks`, `cat` symlink tiltás, brute-force 429, egyszeri setup-kód, DNS rebinding 403, humán süti határ, `/stop` folyamatcsoport-leállítás, konfigurálható timeout, Phoenix figyelmeztetés). | Létrehozva a 10 első körös + 6 második körös + 4 harmadik körös + 7 Teljes autonómia regressziós teszt; a teljes tesztcsomag **106 tesztből 102 sikeres, 0 hiba, 4 `SKIP`** (a hiányzó helyi `docker`/`bwrap` binárisok miatt átugrott valós konténertesztek). | **javítva** |

### 2.12. „Teljes autonómia” Profil, Konfigurálható Időkorlátok, Sudo NOPASSWD és Jogosultsághatár
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| FA1 | `server/security/autonomyProfile.ts:497-566`, `server/routes/api.ts:482-532`, `src/components/SettingsView.tsx`, `src/App.tsx` | **Magas** | 1-kattintásos „Teljes autonómia” profil (`fullAutonomyProfileEnabled`): egyszerre kapcsolja be a `hostPermissionsGranted`, `fullAutonomousMode` és `dangerousExecAutoApprove` kapcsolókat, miközben elmenti az előző értékeket (`fullAutonomyPreviousFlags`) és kikapcsoláskor visszaállítja azokat. | Kötelező operátori jelszó + megerősítő modal (`role="dialog"`), `'security'` audit-naplózás, Telegram riasztás, állandó piros figyelmeztető sáv (`App.tsx`) és `/statusz` / `/hwopt` jelzés. A 3 egyedi kapcsoló továbbra is függetlenül szerkeszthető; a Telegram engedélylista (`telegramAllowedChatIds`) és `webAuthEnabled` aktív marad. Tesztelve: `full_autonomy_profile.test.ts` #1, #2. | **javítva** |
| FA2 | `server/security/autonomyProfile.ts:476-495`, `server/security/auth.ts`, `server/routes/api.ts`, `server/agents/tools.ts`, `server/power/universalSuite.ts` | **Kritikus** | Privilégiumhatár-védelem: megakadályozza, hogy teljes autonómiában az ágens `http_request` / `web_fetch` eszközei (vagy `x-novaswarm-tool` / `Bearer` fejlécek) visszahívjanak a helyi NovaSwarm vezérlősíkra és kikapcsolják a korlátokat vagy módosítsák a biztonsági beállításokat. | `isForbiddenAgentControlPlaneUrl()` blokkolja a helyi loopback/LAN `:3000` `/api/autonomy-profile`, `/api/settings`, `/api/auth`, `/api/kill-switch` stb. célpontokat; a kritikus API végpontok kizárólag érvényes **humán `novaswarm_session` sütit** fogadnak el (operátori jelszó beállításakor `webAuthEnabled: false` mellett is), és `PATCH /api/settings` tiltja a `fullAutonomyProfileEnabled` átbillentését. Tesztelve: `full_autonomy_profile.test.ts` #4. | **javítva** |
| FA3 | `server/security/autonomyProfile.ts:199-388`, `server/security/permissionGate.ts:384-425`, `server/agents/tools.ts`, `server/agents/engine.ts`, `server/system/ops.ts`, `server/infra/batch4PiHardwareAndNet.ts` | **Magas** | Hosszabb telepítések (`apt`, `npm`, `vite build`) korábban fix 12/30 mp után leálltak, illetve a `/stop` vészleállító nem ölte le a futó háttérfolyamatok alfolyamat-fáját. | Konfigurálható `execTimeoutSeconds` (5–3600 mp, alap 12) és `longExecTimeoutSeconds` (30–7200 mp, alap 600); `runTrackedHostCommand` leválasztott folyamatcsoportban (`detached: true`) indít, `/stop` (`activateKillSwitch`) pedig azonnal `SIGKILL`-t küld a teljes `-pid` folyamatcsoportnak és bontja a csöveket. Minden autonóm futás parancs/ágens/időbélyeg/kimeneti előtaggal audit-naplózott. Tesztelve: `full_autonomy_profile.test.ts` #3, #6. | **javítva** |
| FA4 | `server/security/autonomyProfile.ts:135-197`, `server/routes/api.ts:458-480`, `server/telegram/bot.ts:428-455`, `src/components/SystemOpsView.tsx`, `server.ts:316` | **Közepes** | Jelszó nélküli `sudo` (`NOPASSWD`) hiányában a háttérben indított `sudo` parancs jelszó bekérésekor elakad vagy megbukik. | Induláskori + `/api/system/sudo-check` + Telegram `/sudo` + `SystemOpsView` zöld/piros kártya pontos `sudo visudo -f /etc/sudoers.d/novaswarm` -> `<felhasználó> ALL=(ALL) NOPASSWD:ALL` útmutatóval (automatikusan soha nem szerkeszt `/etc/sudoers.d/`-t); futtatás előtt a `sudo` átíródik nem-interaktív `sudo -n`-re, és jelszóhiba esetén érthető magyar figyelmeztetést ad. Tesztelve: `full_autonomy_profile.test.ts` #5. *(Éles `sudo` bináris jelenléte a konténerben nem ellenőrizhető.)* | **javítva** *(diagnosztika + mock teszt)* |
| FA5 | `server/security/autonomyProfile.ts:570-705`, `server/infra/networkAndCluster.ts`, `server.ts:326, 562`, `src/App.tsx`, `src/components/SystemOpsView.tsx` | **Közepes** | Teljes autonómiában a visszaállítási pont hiánya kockázatos; napi automatikus mentés és elavulási jelzés szükséges. | `autoPhoenixSnapshotInFullAutonomy` (alap: `true`) naponta automatikusan készít Phoenix pillanatképet Teljes autonómia közben; 24 óránál régebbi vagy hiányzó mentés esetén sárga figyelmeztető sáv jelenik meg a felületen és a `/statusz` kimenetben. Tesztelve: `full_autonomy_profile.test.ts` #7. | **javítva** |


### 2.13. „Totális autonómia”, Zéró Kézi Lépés Telepítő és RFC1918 LAN Eszközvezérlés
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| TA1 | `install.sh`, `update.sh` | **Magas** | Zéró kézi lépés telepítő: `bubblewrap` telepítése, `<felhasználó> ALL=(ALL) NOPASSWD:ALL` (`/etc/sudoers.d/novaswarm`, `0440`) `visudo -cf` ellenőrzéssel, operátori jelszó + egyszeri setup-kód automatikus beállítása, opcionális Telegram bekérés, Teljes + Totális autonómia bekapcsolása, és önellenőrzés (`/healthz`, `sudo -n true`, `bwrap`, első Phoenix pillanatkép) + 1 rövid „Ezt csináld meg egyszer” lista. | `bash -n install.sh update.sh` hibátlan; `visudo -cf` sikertelenség esetén megszakítja a sudoers telepítést. Éles Raspberry Pi / Debian futtatás (valódi `apt`, `visudo`, `systemd`) ebben a konténerben **nem ellenőrizhető**. | **javítva** *(szintaxis + logika; éles Pi telepítés **nem ellenőrizhető**)* |
| TA2 | `server/security/totalAutonomy.ts`, `server/state/store.ts`, `server/security/permissionGate.ts`, `server/routes/api.ts`, `server/telegram/bot.ts`, `scripts/novaswarm-cli.ts` | **Kritikus** | **3 sérthetetlen garancia**: 1) Append-only audit-lánc (törlés/csonkítás `updateState`-ben és az `audit` eszközből is blokkolva, + napi Telegram fej-hash anchor), 2) Többcsatornás `/stop` LOCKDOWN (Telegram `/stop`, CLI `lockdown`, Web UI, `/etc/novaswarm/LOCKDOWN` vagy `NOVASWARM_LOCKDOWN_FILE`), amelyet az ágens és a `/api/kill-switch` sem tud feloldani — kizárólag hitelesített tulajdonosi jelszó (`POST /api/total-autonomy/unlock` vagy CLI `unlock`) rate-limittel, 3) Automatikus biztonsági visszaállítási pontok (`captureSecuritySnapshot` / `/visszaallit [n]`) + Security Watchdog (`15` mp próba + automatikus rollback). | Mindhárom garancia és a Watchdog egységtesztekkel igazolva (`total_autonomy.test.ts` #1–#3, #7). Éles `/etc/novaswarm` root jogosultságú rendszerkönyvtár és valós Telegram Bot API hálózat **nem ellenőrizhető** ebben a konténerben (`NOVASWARM_LOCKDOWN_FILE` és mock Telegram küldővel tesztelve). | **javítva** *(tesztelve; külső Telegram hálózat **nem ellenőrizhető**)* |
| TA3 | `server/security/totalAutonomy.ts`, `server/providers/router.ts`, `server/agents/tools.ts`, `server/agents/autonomyOrchestrator.ts` | **Magas** | Öngyógyító üzemmódok és külső tartalom védelem: napi felhő keret -> helyi Ollama átállás kivétel-riasztással, feladat Circuit Breaker (`>= 3` hiba), `[NEM MEGBÍZHATÓ KÜLSŐ TARTALOM]` címkézés + Kritikus Felülvizsgáló (`settings_admin` / injekció blokk külső tartalomból), önálló 5 fázisú Célciklus (`cél -> terv -> végrehajtás -> verifikáció -> reflexió`), belső Világmodell, memória-higiénia és heti benchmark. | Egységtesztekkel igazolva (`total_autonomy.test.ts` #4–#7). | **javítva** |
| TA4 | `server/network/deviceDiscoveryAndAdapters.ts`, `server/state/store.ts`, `server/routes/api.ts`, `server/telegram/bot.ts`, `src/components/AutonomyCenterView.tsx` | **Magas** | Helyi hálózati felderítés és **12-adapteres eszközvezérlés** (Proxmox, TrueNAS, Synology, SSH Linux/Pi, Router/UniFi/OpenWrt/MikroTik, Hue, Tasmota, Shelly, MQTT, Home Assistant, Docker API, Systemd). Privát RFC1918/LAN-korlát (`isPrivateLanIp`), publikus IP elutasítása, jelszó-találgatás tilalma (hiányzó belépésnél beviteli kártya), titkosított széf (`deviceCredentials`), és művelet-visszavonási napló (`undo`). | `lan_devices_adapters.test.ts` #1–#3 teszttel igazolva (lokális mock HTTP szerverrel és AES-GCM széffel). Valódi fizikai eszközök (Proxmox/Synology/Shelly/Hue/MQTT broker/stb.) jelenléte **nem ellenőrizhető** ebben a konténerben. | **javítva** *(adapter-logika tesztelve; fizikai LAN hardver **nem ellenőrizhető**)* |

### 2.14. Központi AI Router, Kulcs × Modell Mátrix, Várólista és Hardver-Érzékeny Helyi Ollama
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Javasolt / Alkalmazott Fix | Státusz |
|---|---|---|---|---|---|
| SR1 | `server/providers/router.ts`, `server/infra/*`, `server/power/*`, `server/gateway/openaiProxy.ts` | **Kritikus** | Minden modell-, beágyazási (embedding), kép-, hang-, Ollama- és hálózati mesh-hívás **kizárólag a központi `server/providers/router.ts`-en** fut keresztül; sehol máshol a `server/` alatt nem szerepelhet közvetlen szolgáltatói HTTP/SDK hívás, illetve eltávolításra kerültek a hardkódolt `gemini-4-*` és generációs regex szűrők. | Statikus határ-ellenőrző teszt (`smart_routing_and_ollama.test.ts` #1) minden `server/**/*.ts` fájlon igazolja, hogy csak `router.ts` használhat `@google/genai` importot vagy szolgáltatói/Ollama API végpontot. | **javítva** |
| SR2 | `server/providers/smartRouting.ts`, `server/providers/router.ts`, `server/agents/engine.ts`, `server/telegram/bot.ts`, `src/components/ModelsRouterView.tsx` | **Magas** | Többkulcsos széf + tömeges bevitel + `projectId` + Gemini projekt-kvóta figyelmeztetés, kulcsonkénti modellfelderítés (`keyModelMatrix`, 24h auto-frissítés), `TaskType` rangsorolás + felhasználói `modelBlocklist` + verifikációs visszacsatolás, `Modell1 -> legkevésbé terhelt Kulcs1..N -> Modell2 -> Helyi Ollama (degradált mód + szigorú verifikáció) -> Várólista + automata folytatás`, 80% RPM/TPM előreáltás, párhuzamossági szemafór, `401/403` auto-tiltás, `Retry-After` és napi limit megkülönböztetés, `/kulcsok` parancs és teljes átláthatósági UI. | Mind a 6 viselkedési, hiba-, terheléselosztási, verifikációs és maszkolási forgatókönyv egységtesztekkel igazolva (`smart_routing_and_ollama.test.ts` #2–#6). Valós külső Gemini/OpenRouter/OpenAI/Anthropic API hálózat és élő kulcskvóták **nem ellenőrizhetők** (mock `callProvider`/`fetchFn` segítségével tesztelve). | **javítva** *(logika tesztelve; élő külső API **nem ellenőrizhető**)* |
| SR3 | `config/ollama-models.json`, `server/system/ollamaSelector.ts`, `server/system/hardwareOptimizer.ts`, `scripts/novaswarm-cli.ts`, `install.sh`, `update.sh` | **Magas** | Hardver-érzékeny helyi Ollama modellválasztó (arch, AVX2/NEON, szabad/összes RAM, swap/zram, GPU VRAM, lemez szabad hely és típus, SD-kímélő mód), `tok/s` benchmark (`ollamaBenchmark`), hiányzó registry jelölt esetén automata visszalépés, tisztítási javaslat, offline telepítésnél `ollamaPendingPullModels` késleltetett letöltés és `novaswarm ollama-reselect` CLI parancs. | Szintaxis (`bash -n install.sh update.sh`) és 6 hardverprofil-szimuláció + benchmark + lépcsős visszalépés (`smart_routing_and_ollama.test.ts` #7) igazolva. Valódi Raspberry Pi / NVIDIA GPU hardver és éles `ollama pull` letöltés **nem ellenőrizhető** ebben a konténerben. | **javítva** *(szimulálva tesztelve; fizikai hardver/pull **nem ellenőrizhető**)* |

### 2.15. Telepítő Javítások, Opcionális LAN Jelszó, CLI Helyreállítás, Append-Only Audit & Okos Funkciók (`fix/installer-and-recovery`)
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Fix | Státusz |
|---|---|---|---|---|
| IR0 | `install.sh`, `scripts/install-configure.ts`, `server/security/auth.ts`, `server/routes/api.ts`, `src/App.tsx`, `src/components/SettingsView.tsx` | **Magas** | **Opcionális webes jelszó a telepítőben:** `--no-password`, `--password`, `--generate-password`, Enter vagy nem-interaktív módban `webAuthEnabled: false`, `onboardingCompleted: true`, setup-kód nem blokkol. A Web UI tetején elrejthető (7 napra szundizható) figyelmeztető szalag („Jelszó beállítása”) és az auditnaplóban `[JELSZÓ NÉLKÜLI LAN MÓD]` címke jelenik meg. Tesztelve: `installer_e2e.test.ts`. | **javítva** |
| IR1 | `install.sh`, `update.sh`, `server/state/store.ts`, `server/security/autonomyProfile.ts`, `server/security/totalAutonomy.ts` | **Kritikus** | **Telepítői hibák javítása:** nem létező `initStateStore` eltávolítva, `install-configure.ts` szigorúan `RUN_USER` alatt fut elnyelt hibák nélkül (`npm ci` + `npm run build` + `tsx` ellenőrzéssel), a speciális karakterű (`$`, `` ` ``, `"`, `'`, `\`, szóköz, ékezet) jelszavak egységes `normalizePasswordInput()` normalizálással környezeti változón keresztül adódnak át. Tesztelve: `installer_e2e.test.ts`. | **javítva** |
| IR2 | `server/routes/api.ts`, `server/security/auth.ts`, `src/App.tsx` | **Magas** | **Félbehagyott telepítés & perzisztens login zár:** `webAuthEnabled: true` jelszó-hash nélküli állapotban a `POST /api/auth/login` explicit `NO_PASSWORD_CONFIGURED` (401) hibát ad a `novaswarm set-password` útmutatóval; a `.login-locks.json` lemezre mentődik. Tesztelve: `installer_e2e.test.ts`. | **javítva** |
| IR3–IR4 | `server/state/store.ts`, `scripts/novaswarm-cli.ts`, `server/security/auth.ts` | **Magas** | **Cache szinkron & CLI jelszó-helyreállítás:** `getState()` ellenőrzi a `.state.json` `mtimeMs`-t és újratölt külső CLI változáskor újraindítás nélkül; beépítve a `novaswarm set-password [--generate]`, `remove-password`, `reset-login-lock` parancs. Tesztelve: `cli_and_audit_chain.test.ts`. | **javítva** |
| IR5 | `server/state/store.ts`, `server/selfmod/gitGuard.ts`, `server/infra/batch4PiHardwareAndNet.ts`, `server/routes/api.ts`, `install.sh` | **Magas** | **Hamisításbiztos külső `audit-chain.jsonl`:** külön append-only HMAC-SHA256 láncolt JSONL napló rotációval (`rotation_anchor`), `GET /api/audit/chain-verify` ellenőrzéssel, ágenses/fájlkezelős tiltólistával és `install.sh` `chattr +a` védelemmel (ha a fájlrendszer támogatja). Tesztelve: `cli_and_audit_chain.test.ts`. *(Valódi `chattr +a` kernel-attribútum ebben a konténerben **nem ellenőrizhető**.)* | **javítva** *(logika tesztelve; `chattr +a` **nem ellenőrizhető**)* |
| IR6 | `install.sh`, `update.sh`, `uninstall.sh` | **Magas** | **Zöld/Piros élő E2E próba & systemd/uninstall védelem:** `install.sh` az átadás előtt tényleges HTTP `/healthz` + auth + `/api/state` E2E próbát futtat, systemd `ExecStartPre` ellenőrzi a `tsx` meglétét; `uninstall.sh` külön `--service-only` módot kínál és nem törli a `node_modules`-t kifejezett jóváhagyás nélkül. *(Éles systemd/apt futtatás **nem ellenőrizhető**.)* | **javítva** *(szintaxis + `install-configure` E2E tesztelve; éles systemd **nem ellenőrizhető**)* |
| IR7–IR8 | `.gitignore`, `package-lock.json`, `scripts/check-hygiene.sh`, `README.md` | **Közepes** | **Repo higiénia & dokumentáció:** `bun.lock` törölve, `package-lock.json` neve szinkronban (`novaswarm`), `.gitignore` és `check-hygiene.sh` frissítve; README kiegészítve a Telepítő vs Kézi táblázattal, CLI helyreállítással és Hibaelhárítással. Tesztelve: `repo_hygiene.test.ts`. | **javítva** |
| IR9a–c | `server/skills/loader.ts`, `server/dreaming/engine.ts`, `server/agents/autonomyOrchestrator.ts`, `server/mcp/manager.ts`, `src/components/McpSkillsView.tsx`, `src/components/AutonomyCenterView.tsx` | **Közepes** | **9a)** Kötelező sandboxolt skill egységteszt (`testCode`, `testPassed`, `testReport`) elutasítja a hibás asserteket. **9b)** Heti önértékelő benchmark költség + solved/failed + automata Kanban célok (`autoGeneratedGoals`) + Telegram jelentés. **9c)** MCP telemetria, autonóm katalógus-felderítés és alacsony ROI automatikus letiltása. Tesztelve: `smart_features_v9.test.ts`. | **javítva** |

### 2.16. A1 Bugfix és A2–B11 Okos Funkciók (`feature/smart-features`)
| # | Hely (`fájl:sor`) | Leírás & Megvalósítás | Státusz |
|---|---|---|---|
| A1 | `server/system/ollamaSelector.ts:456, 477, 490, 501, 530, 547-551` | **Ollama látás-modell szűrő bugfix:** `moondream` és `llama3.2-vision:11b` (és minden `vision` képességű modell) kizárva a `mainModel`, `fastModel`, `codeModel`, `embeddingModel` választásból és fallback ágakból; 3 GB / 1-magos profilnál `qwen2.5:1.5b` kerül kiválasztásra, a `visionModel` pedig külön mezőbe kerül (`ollamaVisionModel`). Tesztelve: `installer_e2e.test.ts`, `smart_features_v10.test.ts`. *(Valódi `ollama pull` külső daemon nélkül **nem ellenőrizhető**.)* | **kész** *(logika tesztelve; élő `ollama pull` **nem ellenőrizhető**)* |
| A2 | `server/skills/loader.ts:287-654`, `src/components/McpSkillsView.tsx` | **Önfejlesztő Skill Store:** `verified`, `whenToUse`, `tags`, `version`, `successCount`/`failureCount`, automatikus leminősítés (`failureCount >= 3 && failureCount > successCount`), keresés, sandbox futtatás (`executeSkillInSandbox`), szerkesztés, törlés, JSON export/import (`exportSkillsBundle`, `importSkillsBundle`). Tesztelve: `smart_features_v10.test.ts` + élő UI ellenőrzés. | **kész** |
| A3 | `server/agents/autonomyOrchestrator.ts:404-727`, `src/components/AutonomyCenterView.tsx` | **Heti Önértékelő Benchmark & Routing ajánlások:** `errorBreakdown`, `modelBreakdown`, `keyBreakdown`, `avgDurationMs`, `rollbackCount`, `topModel`, `trendSummary` és `routingRecommendations` elfogadás/elutasítás jóváhagyással (automatikusan nem írja felül a `taskModelRankingOverrides`-t). Tesztelve: `smart_features_v10.test.ts` + élő UI ellenőrzés. | **kész** |
| A4 | `server/mcp/manager.ts:43-237, 392-458`, `src/components/McpSkillsView.tsx` | **MCP Tool Discovery & Jóváhagyási Kapu:** helyi `/api/mcp/catalog` betöltés, ismeretlen külső forrásnál kötelező `McpPendingInstall` jóváhagyási sor még `totalAutonomyEnabled: true` mellett is, megbízhatósági jelvények és 1-kattintásos eltávolítás (`uninstallMcpServer` / `DELETE /api/mcp/:id`). Tesztelve: `smart_features_v10.test.ts` + élő UI ellenőrzés. | **kész** |
| B5 | `server/agents/engine.ts:1592-1699`, `server/routes/api.ts:4489-4496`, `src/components/OverviewDashboard.tsx` | **Reggeli Éjszakai Műszak Jelentés („Mit csinált az éjjel”):** `GET /api/nightshift/morning-report` összefoglaló kártya az Áttekintőn, változáslistával és 1-kattintásos visszavonással (`POST /api/nightshift/rollback/:changeId`). Tesztelve: `smart_features_v10.test.ts` + élő UI ellenőrzés. | **kész** |
| B6 | `server/power/autonomyRulesEngine.ts:166-590`, `src/components/AutonomyCenterView.tsx` | **Természetes Nyelvű Szabálymotor:** magyar/angol NL értelmező (`parseNaturalLanguageRuleHeuristic` + `takarít` kulcsszó + LLM útvonal), `dryRunAutonomyRule`, szerkesztés/törlés, `maxRunsPerHour` óránkénti korlát és `LOCKDOWN` azonnali tiltás. Tesztelve: `smart_features_v10.test.ts` + élő UI ellenőrzés. | **kész** |
| B7 | `server/infra/externalBackup.ts:37-260`, `scripts/novaswarm-cli.ts:443`, `server/routes/api.ts:1223-1259, 4506`, `src/components/SettingsView.tsx` | **Külső Titkosított Mentés:** AES-256-GCM archívum USB (`usb_mount`), SSH (`ssh_rsync`) és S3-kompatibilis (`s3_compatible`) célokra, széf-jelszóval és S3 tokennel, manuális futtatással és `novaswarm restore-backup` CLI visszaállítással. Tesztelve: `smart_features_v10.test.ts`. *(Éles S3/SSH/USB hardver konténerben **nem ellenőrizhető**.)* | **részben** *(AES-256-GCM + CLI restore tesztelve; élő S3/USB/SSH **nem ellenőrizhető**)* |
| B8 | `server/providers/smartRouting.ts`, `server/routes/api.ts:4525`, `src/components/AutonomyCenterView.tsx` | **Költség & Energia Monitor:** `GET /api/analytics/cost-energy` napi/heti/havi AI költés, költségkeret riasztás, CPU TDP becsült watt/kWh/díj számítás, modell és kulcs szerinti SVG oszlopdiagramok és optimalizálási javaslatok. Tesztelve: `smart_features_v10.test.ts` + élő UI ellenőrzés. | **kész** |
| B9 | `server/integrations/ecosystem.ts:328-577`, `server/security/totalAutonomy.ts:436-475`, `server/routes/api.ts:3559-3586`, `src/components/EcosystemView.tsx`, `src/components/SettingsView.tsx` | **Naptár & Email Tudatosság + Írási Védelem:** alapértelmezetten csak olvasható (`emailCalendarWriteEnabled: false`) írási jelvénnyel, `GET /api/calendar/awareness` ütközés- és emlékeztető-összegzővel, valamint prompt-injection védelemmel (`evaluateUntrustedActionGuard`). Tesztelve: `smart_features_v10.test.ts` + élő UI ellenőrzés. *(Éles külső IMAP/SMTP szerver **nem ellenőrizhető**.)* | **részben** *(API/UI/guard tesztelve; valós SMTP/IMAP **nem ellenőrizhető**)* |
| B10 | `server/network/deviceDiscoveryAndAdapters.ts:1206-1390`, `src/components/AutonomyCenterView.tsx` | **Okosotthon Szobatérkép & Szokástanulás:** eszközök csoportosítása `room` szerint, `"Szobák javaslása"`, eszközönkénti szobamentés és `/api/network/habits*` javaslatok elfogadása/elutasítása. Tesztelve: `smart_features_v10.test.ts` + élő UI ellenőrzés. | **kész** |
| B11 | `server/channels/webPush.ts:10-160`, `server/routes/api.ts:1774`, `src/components/PWAControls.tsx`, `src/components/SwarmChatView.tsx`, `src/App.tsx:830` | **Mobil Web Push (VAPID) & Hangdiktálás:** VAPID kulcspár + feliratkozás/leiratkozás/teszt (`PWAControls`), `MediaRecorder` -> `/api/media/transcribe` fallback (`SwarmChatView`), javított header popover láthatóság (`overflow-visible`), valamint sima HTTP LAN tájékoztató HTTPS kikényszerítése nélkül. Tesztelve: `smart_features_v10.test.ts` + élő Chromium ellenőrzés. *(Éles iOS Safari/Android Push kézbesítés és fizikai mikrofon **nem ellenőrizhető**.)* | **részben** *(VAPID/UI/transcribe végpontok tesztelve; élő mobil Push/mikrofon **nem ellenőrizhető**)* |

### 2.17. MCP Biztonsági Kapu és Új Funkciók Mélyauditja (`fix/mcp-trust`)
| # | Hely (`fájl:sor`) | Súlyosság | Leírás & Reprodukció | Alkalmazott Fix & Regressziós Teszt | Státusz |
|---|---|---|---|---|---|
| MCP1 | `server/mcp/manager.ts:703-746, 1297-1322`, `server/routes/api.ts:2681-2730`, `server/agents/autonomyOrchestrator.ts:314-341` | **Kritikus** | **Inline katalógus és hamisítható `sourceOrigin`:** a `POST /api/mcp/autonomous-discover` és `autonomyOrchestrator` átvette a kérésből jövő `sourceOrigin` értéket (`'local_catalog'`), így inline `catalogItems` vagy külső átirányítás megbízhatónak számított és jóváhagyás nélkül települhetett. | A kérésből jövő `sourceOrigin` teljesen figyelmen kívül hagyva; `local_catalog` kizárólag a szerveroldali katalógusfájlból jöhet, az inline `catalogItems` forrása mindig `'inline_untrusted'`, külső URL esetén pedig az átirányítás utáni tényleges `res.url` számít (`fetchExternalCatalogWithOrigin`). Tesztelve: `mcp_trust_security.test.ts` #1, #6. | **javítva** |
| MCP2 | `server/mcp/manager.ts:118-160, 297-369` | **Kritikus** | **Önbevallott kockázat és veszélyes `stdio` parancsok:** egy katalóguselem alacsonyra (`riskLevel: 'low'`) deklarálhatta saját magát `sh`/`bash`/`node`/`python`/`npx` vagy `-c`/`-e`/`--eval` argumentumok mellett is. | `assessStdioSafety()` és szerveroldali `evaluateMcpCandidate()`: a shell/interpreter parancsok (beleértve a verziózott binárisokat pl. `python3.11`, `node22`), shell metakarakterek és `-c`/`-e`/`--eval`/`--exec` kapcsolók automatikusan `high` kockázatra + `host_exec` jogosultságra emelik az elemet; az elem saját `riskLevel`-je csak szigoríthat. Tesztelve: `mcp_trust_security.test.ts` #2, #3. | **javítva** |
| MCP3 | `server/mcp/manager.ts:162-211, 231-262` | **Magas** | **Gyenge katalógus URL fehérlista:** az egyszerű előtag-illesztés engedhette az útvonal-ütközést (`https://host/cat` vs `https://host/catalog`), origin `/` wildcardot, `@` userinfo-t, `#`/`\`/`%2e`/`%2f`/`%5c` traversalt vagy `local:*` előtagot. | `parseStrictWhitelistUrl()` szigorú URL-normalizáció `isCatalogSourceWhitelisted()`-ben: `local:*` elutasítva, origin `/` csak pontos root egyezés, path-határ szerinti prefix, `@`/`#`/`\`/`%2e`/`%2f`/`%5c`/`..` tiltva. Tesztelve: `mcp_trust_security.test.ts` #3. | **javítva** |
| MCP4 | `server/mcp/manager.ts:264-295, 371-605`, `server/routes/api.ts:2499-2585, 2635-2659`, `shared/types.ts`, `server/state/store.ts`, `src/components/SettingsView.tsx:1845-1894`, `src/components/McpSkillsView.tsx:174-206, 756-768` | **Kritikus** | **Megkerülhető telepítési kapu és célpont-engedélylisták hiánya:** közvetlen `registerMcpServer` vagy kézi `POST /api/mcp` jóváhagyás nélkül engedélyezhetett veszélyes `stdio` szervert; hiányzott a külön `stdio` parancs és HTTP host engedélylista. | Központi `decideMcpInstall()` belső `Symbol` tokennel (`MCP_DECISION_TOKEN`) védi a `registerMcpServer()`-t; automatikus telepítés csak `mcpAutoDiscoverEnabled === true` + fehérlistás forrás + szerver-számolt `low` kockázat + `mcpWhitelistedStdioCommands`/`mcpWhitelistedHttpHosts` egyezéssel lehetséges (különben `McpPendingInstall`, kézi `POST /api/mcp` -> `HTTP 202 requiresApproval`); `PATCH /api/mcp/:id/toggle` auditálva; UI beviteli mezők és 11 nyelvű fordítás elkészítve. Tesztelve: `mcp_trust_security.test.ts` #2, #4 + Chromium élő UI próba. | **javítva** |
| MCP5 | `server/mcp/manager.ts:982-1060, 1201, 1392, 1462` | **Kritikus** | **Jóváhagyás utáni `stdio` parancs-eltérés (TOCTOU):** ha jóváhagyás után módosult az MCP szerver `command` vagy `args` mezője az állapotban, az ellenőrzés nélkül elindulhatott. | `computeStdioCommandHash()` SHA-256 hash + `crypto.timingSafeEqual` ellenőrzés (`assertStdioMcpExecutionAllowed()`, `invokeStdioJsonRpc()`) minden `test`, `tools/list` és `tools/call` hívás előtt; eltérésnél azonnal megtagadja és `'security'` auditnaplóba írja. Tesztelve: `mcp_trust_security.test.ts` #5. *(Éles külső `stdio` MCP bináris indítása ebben a konténerben **nem ellenőrizhető**.)* | **javítva** *(guard/hash/HTTP tesztelve; élő `stdio` bináris **nem ellenőrizhető**)* |
| 4a | `server/power/autonomyRulesEngine.ts:209-252, 485-580` | **Magas** | **Természetes nyelvű szabálymotor:** hiányzott a szabálymódosítás auditálása és a `run_agent_prompt` akció bemeneti/injekciós ellenőrzése. | `updateAutonomyRule` auditnaplót ír; `evaluateAutonomyRules` a `run_agent_prompt` végrehajtása előtt lefuttatja a `evaluateGuardrails()` + `evaluateUntrustedActionGuard()` szűrőt, miközben tiszteletben tartja a `LOCKDOWN` és `maxRunsPerHour` korlátot. Tesztelve: `smart_features_audit_v11.test.ts` #1. | **javítva** |
| 4b | `server/skills/loader.ts:96-156, 334-360, 437-490`, `server/sandbox/supervisorSandbox.ts` | **Kritikus** | **Skill Sandbox visszaesési hiba:** `runSandboxAndTest`, `runSkillSelfTest` és `executeSkillInSandbox` korábban a `runInSupervisorSandbox`-ot hívta, ami `docker`/`bwrap` nélkül alacsonyabb izolációjú módra eshetett vissza. | Mindhárom útvonal átállítva kizárólag a szigorú `runStrictJsSandbox()` motorra (`docker` vagy `bwrap --tmpfs /`); háttér hiányában azonnal `NO_SANDBOX_BACKEND` hibával megtagadja a futást (`isolationMode: 'unavailable'`), szimulált Node `runner.mjs` `registerHooks` próbával ellenőrizve. Tesztelve: `smart_features_audit_v11.test.ts` #2, `smart_features_v9.test.ts`, `smart_features_v10.test.ts`. | **javítva** *(fail-closed + mock tesztelt; valós `docker`/`bwrap` **nem ellenőrizhető**)* |
| 4c | `server/channels/webPush.ts:10-159`, `server/routes/api.ts:1774`, `server/security/auth.ts` | **Közepes** | **Mobil Web Push (VAPID) biztonság:** VAPID privát kulcs tárolás, végpont SSRF és auth/CSRF ellenőrzés felülvizsgálata. | EC `P-256` privát kulcs a titkosított Vaultban (`vapid_private_pem`), `404`/`410` végpontok automatikus törlése, SSRF tiltás belső/loopback címekre és HTTPS-kényszerítés nélküli LAN mód ellenőrizve. Tesztelve: `smart_features_audit_v11.test.ts` #3 (mock `fetchFn`). | **javítva** *(logika/SSRF/auth tesztelt; valós HTTPS böngésző Push / FCM **nem ellenőrizhető**)* |
| 4d | `server/routes/api.ts:3687-3741`, `server/integrations/ecosystem.ts:444-577`, `server/agents/tools.ts:769-785` | **Magas** | **Naptár/Email tudatosság és `import-ics` írásvédelem:** `POST /api/calendar/import-ics` korábban megkerülhette a `createCalendarEventGuarded()` read-only és prompt-injection védelmét. | `POST /api/calendar/import-ics` ellenőrzi a `calendarEmailIntegrationEnabled` és `emailCalendarWriteEnabled` kapcsolókat, és minden importált eseményt a `createCalendarEventGuarded()` + `evaluateUntrustedActionGuard()` kapun futtat át (`schedule_reminder` eszközzel együtt). Tesztelve: `smart_features_audit_v11.test.ts` #4. | **javítva** *(guardok tesztelve; élő IMAP/SMTP/CalDAV **nem ellenőrizhető**)* |
| 4e | `server/system/costEnergyMonitor.ts:9-183` | **Alacsony** | **Költség & Energia Monitor:** napi/heti/havi AI költés, 80%-os figyelmeztetés, CPU TDP becslés és okoskonnektor watt-értelmezés vizsgálata. | Számítási határok és `shelly_tasmota`/`home_assistant` watt-érzékelő olvasás (`0 < W < 5000`) igazolva. Tesztelve: `smart_features_audit_v11.test.ts` #5. | **javítva** *(logika tesztelt; fizikai LAN okoskonnektor **nem ellenőrizhető**)* |
| 4f | `server/infra/externalBackup.ts:151-225, 288-305`, `server/state/store.ts` | **Kritikus** | **Külső AES-256-GCM mentés & `ssh_rsync` injekció:** hibás/sérült backup visszaállítása közben félbeszakadt az állapot+széf írása, illetve az `ssh_rsync` célmező opció-/parancs-injekcióra (`-e ...`, `;`) érzékeny lehetett. | `validateDecodedBackupState()` séma-ellenőrzés, visszaállítás előtti `prevStateSnapshot` + `prevVaultSnapshot` mentés és hiba esetén atomi rollback, továbbá `validateSafeRsyncDestination()` + `--protect-args --` + `assertHostPermission`. Tesztelve: `smart_features_audit_v11.test.ts` #6. | **javítva** *(AES/rollback/rsync-guard tesztelt; élő SSH/S3/USB **nem ellenőrizhető**)* |
| I5 | `package-lock.json`, `install.sh:320-342`, `tests/repo_hygiene.test.ts:49-107`, `scripts/check-hygiene.sh:65-93`, `README.md:199-205` | **Magas** | **Raspberry Pi ARM64 telepítési hiba (`Cannot find native binding`):** a régi `package-lock.json` csak az `x64` opcionális natív kötéseket tartalmazta (`@rolldown/binding-linux-x64-gnu`, `@esbuild/linux-x64`, `lightningcss-linux-x64-gnu`, `@tailwindcss/oxide-linux-x64-gnu`, `@rollup/rollup-linux-x64-gnu`), ezért ARM64-en `npm ci` után elhasalt az `npm run build`. | `package-lock.json` újragenerálva minden platform (`linux-arm64-gnu`, `linux-arm64-musl`, `linux-x64-gnu`, `linux-x64-musl`, `darwin`, `win32`) natív kötéseivel (`resolved` + `integrity` ellenőrizve); új regressziós teszt (`repo_hygiene.test.ts` #8) és CI-higiénia ellenőrzés (`check-hygiene.sh` #5); `install.sh` `"Cannot find native binding"` esetén egyszer automatikusan futtatja a `rm -rf node_modules && npm install --no-audit --no-fund && npm run build` helyreállítást (különben piros `HIBA:` üzenettel és kézi paranccsal leáll); `README.md` Hibaelhárítás frissítve. *(Fizikai `aarch64` Raspberry Pi-n való éles futtatás ezen az `x86_64` gépen **nem ellenőrizhető**.)* | **javítva** *(lockfile/teszt/szintaxis/x64 build tesztelt; fizikai ARM64 hardver **nem ellenőrizhető**)* |

### 2.18. Felületi Egyszerűsítés és Funkció-Védőháló (`feature/ui-simplify`)

- **Mennyiségi összehasonlítás (`src/featureManifest.ts`):**
  - **Előtte:** 12 főmenü-elem + szétszórt belső fülek és fejléc-gombok, helyenként technikai fejlesztési kör elnevezésekkel (`Batch 3–8`, `Mxxx`, `Úxxx`).
  - **Utána:** **7** letisztult főmenü (`Ma`, `Beszélgetés`, `Ágensek`, `Eszközök és otthon`, `Automatizmusok`, `Modellek és kulcsok`, `Rendszer és biztonság`), **13** ki-/bekapcsolható modul a `Funkciók` lapon (`Ma (Kezdőlap)` és `Beállítások és Funkciók` zárolt), **63** stabil azonosítójú bejegyzett funkció a `FEATURE_MANIFEST`-ben (**0 elveszett funkció** — `61` meglévő képességcsoport + `2` új irányítási felület: `chat-action-cards` és `sec-modules-visibility`). Maximális kattintási mélység a kezdőlapról (`Ma`): **<= 3**.
  - **Fájlnév- és API-védelem:** `server/**`, `install.sh`, sima HTTP LAN mód, opcionális webes jelszó, Security Watchdog, a Totális autonómia 3 sérthetetlen garanciája, valamint a tesztek által olvasott `MigrationAutopilotLabPanel.tsx` / `AutonomyRulesLabPanel.tsx` / `KnowledgeOpsLabPanel.tsx` / `EcosystemBlueprintsLabPanel.tsx` fájlnevek érintetlenül maradtak.
- **Kiemelt felületi újdonságok és átstrukturálás:**
  - **Védőháló és átirányítás (`src/featureManifest.ts`, `src/utils/uiPrefs.ts`, `src/App.tsx`):** Induláskor lefut a `migrateLegacyUiPreferences()` + hash/query-param `resolveLegacyRoute()` (`#settings`, `?tab=models`, `system:b5_migrate`, `#batch5`, `#smarthome`), így a régi könyvjelzők és mentett kedvencek/előzmények törésmentesen átkerülnek az új menüstruktúrába.
  - **„Ma” kezdőképernyő (`OverviewDashboard.tsx`):** 5-elemes állapotjelző csík, *Mi kér figyelmet* prioritási lista, átrendezhető *Gyors műveletek*, Autonómia összegző + `/stop` Vészleállító, *Legutóbbi tevékenységek*, Reggeli éjszakai jelentés és AI Költségkeret; másodlagos widgetek `CollapsibleSection` alatt, `Egyszerű / Haladó` módhoz kötve.
  - **Egységes `AutonomyModeSelector.tsx`:** 3-állású választó (`Biztonságos` / `Önálló` / `Teljes` + `Egyéni` állapotjelző) valós `/api/autonomy-profile` és `/api/total-autonomy/toggle` végpontokkal, megerősítő ablakkal és jelszavas védelemmel.
  - **Swarm Chat műveleti kártyák (`SwarmChatView.tsx`):** A szerkesztősáv felett 3 élő API-hoz kötött kártyagomb (`Kulcsok és Kvóta` -> `/api/gateway/projection`, `Okosotthon / LAN` -> `/api/network/devices` + eszközvezérlés, `Reggeli Állapot / Doktor` -> `/api/nightshift/morning-report` + `/api/system/doctor`). *(Megjegyzés: destruktív gazdagép/OS parancsokat indító gyorsgomb szándékosan nem került be közvetlen chat-kártyaként, hogy a jóváhagyási kapu és a `/stop` kontroll változatlanul érvényesüljön.)*
  - **Beállítások kereshető egyszerűsítése (`SettingsView.tsx`):** Közvetlen *Alap beállítások* + élő keresősáv (`settingsQuery`, automatikusan nyitja az érintett *Haladó A–D* `CollapsibleSection` blokkokat) + operátori jelszózár és Vészleállító.
  - **Gyorskereső (`CommandPalette.tsx`, `Ctrl+K`) és `Funkciók` (`ModulesPage.tsx`):** Minden funkció kereshető a régi név alapján is, kedvenc csillagozással (`Kedvencek`) és előzményekkel (`Legutóbb használt`); az elrejtett moduloknál `elrejtett` jelvénnyel maradnak elérhetők.
  - **Mobil alsó sáv (`App.tsx`):** `390x844` nézetben 5 gombos (`>= 44 px` érintési magasság) alsó navigáció (`Ma`, `Beszélgetés`, `Ágensek`, `Eszközök`, `Több`) felugró `Több` lappal.
  - **11 nyelvű szinkronizáció (`src/locales/`):** 179 új/hiányzó UI szöveg lefordítva mind a 11 nyelvre (`i18n.test.ts` 6/6 sikeres).

| Régi hely (`oldLocation`) | Új hely (`newLocation`) | Komponens |
|---|---|---|
| Áttekintő > Gép Állapota, Fejléc, Éjszakai jelentés, Költségkeret | **Ma** (Állapotsáv, Mi kér figyelmet, Gyors műveletek, Autonómia, Napi keret) | `OverviewDashboard.tsx` |
| Swarm Chat & Jobb oldali fiók (Kanban, Ötletek, Média) | **Beszélgetés** (Csapat-chat, Műveleti kártyák, Feladatok/Ötletek/Média fiók) | `SwarmChatView.tsx` |
| Ágensek & Szervezet | **Ágensek > Ágensek & Szervezet** | `OrgAgentsView.tsx` |
| Memória, Álmodás & RAG (Tudásgráf, Obsidian Wiki) | **Ágensek > Memória & Tudástár** | `MemoryDreamingView.tsx` |
| Munkapad & Küldetések + Fejlesztői Ellenőrző (Batch 3) + Adat, QR & Képek (Batch 3) + Kreatív & Okos Eszközök (Batch 4) | **Eszközök és otthon > Munkapad** (Küldetések, Mélykutatás, API/SQL, Diff, Tanulókártyák, Aréna, Fejlesztői Ellenőrző, Adat/QR, Kreatív Eszközök) | `WorkbenchView.tsx`, `DevOpsLabPanel.tsx`, `DataCreativeLabPanel.tsx`, `OmniWorkbenchLabPanel.tsx` |
| Terminál (PTY) | **Eszközök és otthon > Terminál** | `TerminalView.tsx` |
| Automatizálás & Hub > Okosotthon, Szokások, Kiadások, Napló, Listák, Batch 3–4 Életvitel | **Eszközök és otthon > Okosotthon & Személyes** | `EcosystemView.tsx`, `LifePortalLabPanel.tsx`, `LifeAutopilotLabPanel.tsx` |
| Automatizálás & Hub > Munkafolyamatok, Webhookok, RSS, E-mail, Naptár, GitHub, Webfigyelő | **Automatizmusok > Automatizmusok & Csatornák** | `EcosystemView.tsx` |
| Rendszer & Üzemeltetés > Életvitel & Automaták (Batch 7) | **Automatizmusok > Életvitel & Rutinok** | `KnowledgeOpsLabPanel.tsx` |
| Modellek & Kulcs-Router (Kulcs-pool, Ollama, Gateway & Cache) | **Modellek és kulcsok > Modellek & Kulcsok** | `ModelsRouterView.tsx` |
| MCP, Skillek & Csatornák | **Modellek és kulcsok > MCP & Skillek** | `McpSkillsView.tsx` |
| Autonómia Központ (3 garancia, 12 adapter, Szabályok, Célciklus, Világmodell, Döntések) | **Rendszer és biztonság > Autonómia** (`Autonómia-mód Választó` + garanciák + vezérlők) | `AutonomyCenterView.tsx`, `AutonomyModeSelector.tsx` |
| Rendszer & Üzemeltetés (Üzemeltetés, OTA/Önmódosítás, Infra/Batch 3, Diagnosztika, Hardver/Batch 4, Költöztető/Batch 5, Hálózat/Batch 6, Stúdió/Batch 8) | **Rendszer és biztonság > Üzemeltetés & Szerver** *(+ Személyiségek és Tervezőstúdió mélylink az Ágensek menüből)* | `SystemOpsView.tsx`, `InfraClusterLabPanel.tsx`, `HardwareNetLabPanel.tsx`, `MigrationAutopilotLabPanel.tsx`, `AutonomyRulesLabPanel.tsx`, `EcosystemBlueprintsLabPanel.tsx` |
| Beállítások (teljes űrlap) | **Rendszer és biztonság > Beállítások** (Alap + kereshető Haladó A–D csoportok) | `SettingsView.tsx` |
| *(Új irányítási felület)* | **Rendszer és biztonság > Funkciók** (13 modul láthatóság-kezelő) | `ModulesPage.tsx` |

- **Valós böngészős (Playwright headless Chromium) ellenőrzés és javított UI hibák:**
  - *Ellenőrizve `1440×900` asztali és `390×844` mobil nézeten (`0` konzol hiba, `0` vízszintes túlcsordulás):*
  - Javítva az 1440px felső fejléc jobb oldali kilógása (a részletes státuszcsík `2xl`-re került, a jóváhagyási számláló kompaktabb feliratot kapott).
  - Javítva a `CommandPalette` kétsoros sormintája, hogy hosszú útvonalak ne vágják le a funkcióneveket.
  - Javítva a `SettingsView` keresőmező dupla törlés ikonja (`type="search"` -> `type="text"`).
  - Javítva a `OverviewDashboard` / `SwarmChatView` `providerKeys` összesítési és típusbeli hibái (TS `tsc --noEmit` és SSR teszt fedte fel).
  - Javítva a 390px mobil fejléc (`Ma` cím összenyomódása egy betűre a hosszú jóváhagyási gomb miatt).
  - **Nem ellenőrizhető:** fizikai Raspberry Pi / ARM64 eszköz, külső okosotthon / LAN hardver és éles Git repó commit/push műveletek (`.git` hiánya miatt).

### 2.19. Batch 01 — Platform Alapok, Megbízhatóság és Felhasználói Élmény (`feature/batch-01`)

- **Hatókör (`30` funkció, mind `kész` a `FEATURES.md`-ben):** `F281–F290` (AC: Platform & Teljesítmény), `F211–F220` (V: Megbízhatóság & Karbantartás), `F201–F210` (U: Felület & Használhatóság).
- **Biztonsági és Architektúra Ellenőrzés (pontos `fájl:sor` hivatkozásokkal):**
  - **Központi AI Router izoláció (`server/providers/router.ts`, `server/platform/reliabilityAndDiagnostics.ts:137-143`):** A Batch 01 moduljai (`server/platform/**`, `server/routes/platformRouter.ts`) egyetlen közvetlen LLM/szolgáltatói hívást sem tartalmaznak; a `runCoreSelfTests()` ellenőrzi a központi router meglétét, a `server/providers/router.ts` megkerülése nulla.
  - **Plugin Bizalmi Határ & Sandbox (`server/platform/pluginManager.ts:172-240, 285-384, 478-562`):** Az inline beküldött modulok (`inlineCandidate`) kliens által állított `sourceOrigin` / `riskLevel` mezőit a szerver teljesen figyelmen kívül hagyja, automatikusan `'untrusted_external'` + `'high'` kockázatra minősíti, és `ApprovalRequest` tulajdonosi jóváhagyási kapuba teszi (`pending_approval`). Távoli katalógus URL (`:172-181`) csak `isCatalogSourceWhitelisted()` + `validateSafeOutboundUrl()` (SSRF-védelem) átjutása után hívható le. Minden `sandbox_js` végrehajtás (`:525-531`) kizárólag a fail-closed `runStrictJsSandbox()` motoron (`docker` vagy `bwrap --tmpfs /`) fut.
  - **Korlátozott külső API token tűzfal (`server/platform/openapi.ts:14-41, 106-156`, `server/security/auth.ts:616-628`, `server/routes/platformRouter.ts:378-415`):** A `nsw_` előtagú külső Bearer tokenek alapból le vannak tiltva (`scopedApiTokensEnabled: false`), SHA-256 hash-sel és `constantTimeEqual()` összevetéssel tárolódnak. Engedélyezve is kizárólag a `GET` kéréseket engedik az `ALLOWED_READ_PATH_SCOPES` listáról; minden `POST`/`PATCH`/`DELETE` művelet és érzékeny útvonal (`/auth`, `/settings`, `/autonomy-profile`, `/total-autonomy`, `/system/ops`, `/system/terminal`, `/network/devices`, `/mcp`, valamint új token létrehozása/visszavonása) szigorúan `HTTP 403` választ kap.
  - **Opt-in PII-maszkolt hibajelentő (`server/platform/reliabilityAndDiagnostics.ts:291-321`):** `localErrorReporterEnabled` alapból `false`. Bekapcsolva `redactLeakedSecrets()` + regex szűréssel eltávolítja az IPv4 címeket (`[IP]`), e-maileket (`[EMAIL]`), `/home/[USER]` / `/Users/[USER]` útvonalakat és API kulcsokat; külső szerverre semmi nem megy.
  - **Konfiguráció-import védelmi korlát (`server/platform/reliabilityAndDiagnostics.ts:376-470`):** Exportnál a titkok maszkolva vannak (`secretsMasked: true`), importnál a `forbiddenKeys` halmaz (`providerKeys`, `telegramBotToken`, `webAuthEnabled`, `hostPermissionsGranted`, `fullAutonomousMode`, `totalAutonomyEnabled`, `lockdownActive`, `__proto__`) blokkolja a biztonsági és hitelesítési állapot meggyengítését.
  - **SQLite migrátor és frissítési rollback (`server/platform/migrations.ts:58-153`, `server/platform/reliabilityAndDiagnostics.ts:186-288`):** Verziózott séma-migrációk SHA-256 ellenőrzőösszeggel, `--dry-run` móddal és `BEGIN IMMEDIATE`/`ROLLBACK` tranzakcióval; hiba esetén a `verifyUpdateHealthOrRollback()` visszaállítja a frissítés előtti beállításokat és biztonsági snapshotot (`restoreSecuritySnapshot`).
  - **Sima HTTP LAN & Opcionális Jelszó & Totális Autonómia 3 garancia:** Változatlanul érintetlen; `auth.ts` LAN loopback/HTTP szabályai és `totalAutonomy.ts` garanciái sértetlenek.
- **Tesztelési és böngészős ellenőrzési összegzés:**
  - `tests/batch_01_platform_and_ui.test.ts` (18/18 sikeres), `tests/i18n.test.ts` + `tests/ui_feature_manifest.test.ts` (9/9 sikeres), `npm run lint`, `npm test`, `npm run build` és Playwright headless Chromium asztali (`1440×900`) + mobil (`390×844`) ellenőrzés.
  - **Nem ellenőrizhető élesben:** fizikai Raspberry Pi 4 2 GB (`aarch64`) hardver, konténerből hiányzó `docker`/`bwrap` binárisok élő sandbox indítása, élő külső távoli modul-index URL-ek, valamint `.git` könyvtár hiányában az éles git commit/push végrehajtása.

### 2.20. Batch 02 — Védelmi Biztonság, Raspberry Pi Üzemeltetés és Személyes Tudás (`feature/batch-02`)

- **Hatókör (`30` funkció, mind `kész` a `FEATURES.md`-ben, összesen `60/300`):** `F081–F090` (I: Biztonság védelmi), `F071–F080` (H: Rendszerüzemeltetés Pi), `F011–F020` (B: Memória és tudás).
- **Biztonsági és Architektúra Ellenőrzés (ellenőrzött `fájl:sor` hivatkozásokkal):**
  - **Központi AI Router kizárólagossága (`server/providers/router.ts`, `server/memory/knowledgeSuite.ts:25, 401, 491`):** Minden AI-alapú Batch 02 művelet (dokumentum Q&A szintézis, időszakos jegyzet-összefoglaló) kizárólag az `invokeWithFailover()` híváson keresztül halad át; az `@google/genai` SDK továbbra is csak a `server/providers/router.ts` fájlban szerepel (`tests/batch_02_security_pi_memory.test.ts` architektúra-őrszem tesztelve).
  - **Belépés-követés & Kulcsrotáció & Titokmaszkolás (`server/routes/api.ts:447, 451, 461, 483, 493`, `server/security/defensiveSuite.ts:67-171, 184-331`):** Minden sikeres, sikertelen és jelszó nélküli LAN belépés rögzíti az IP + User-Agent SHA-256 eszközujjlenyomatot; új megbízható eszköznél audit + Telegram riasztás megy. A `maskSecretsInLogsAndText()` az alap vault/API-kulcs mintákon túl elfedi a `Authorization: Bearer ...`, URL query `token=`/`api_key=` és PEM privát kulcs blokkokat is.
  - **Támadásszimuláció, Kockázat-besorolás & Kimenő Allowlist (`server/security/defensiveSuite.ts:353-426, 449-570, 576-819`, `server/agents/tools.ts:395, 811`, `server/power/universalSuite.ts:1181`):** Az `evaluateOutboundAgentUrl()` opcionális domain/wildcard fehérlistája mind a fő ágenseszközökben, mind a webes eszközökben érvényesül a `validateSafeOutboundUrl()` SSRF kapu felett; a 6-próbás szimuláció ellenőrzi a prompt injekciót, kártékony HTML script eltávolítást, `169.254.169.254` / IPv6-mapped SSRF blokkot, titokszűrést és path traversalt.
  - **Weboldal-mentés SSRF védelem (`server/memory/knowledgeSuite.ts:70-139`):** Minden letöltött webcím átmegy `validateSafeOutboundUrlAsync()` (cloud metadata / DNS rebinding ellen) és `evaluateOutboundAgentUrl()` ellenőrzésen, a mentett tartalom pedig kifejezett `untrustedExternal: true` megjelöléssel kerül a memóriába és RAG-ba.
  - **Gazdagép-műveletek Fail-Closed Védelme (`server/infra/piOpsSuite.ts:322-428, 695-752, 839-861, 930-952`):** Élő `apt-get` frissítés csak a konfigurált karbantartási ablakon (`maintenanceWindow`) belül és `assertHostPermission()` engedéllyel indul, előtte kötelező `createPreUpdateCheckpoint()` + `verifyUpdateHealthOrRollback()` készül. Azonnali `reboot` (`:725`) és NUT UPS áramkimaradási leállítás (`:845`) szigorúan emberi `ApprovalRequest` jóváhagyási soron keresztül fut; a `cpufreq`/`zram0` írás csak `assertHostPermission()` engedéllyel aktiválható.
  - **Titkosított Tudásbázis Export/Import (`server/memory/knowledgeSuite.ts:875-1103`) & Ideiglenes Visszaállítási Próba (`server/security/defensiveSuite.ts:1063-1135`):** `scrypt` kulcslevezetés + `aes-256-gcm` hitelesített titkosítás SHA-256 integritási ellenőrzéssel; az automatikus backup-teszt az OS ideiglenes mappájába ír, visszafejt, majd a `finally` ágban törli az átmeneti könyvtárat.
  - **Sima HTTP LAN & Opcionális Jelszó & Totális Autonómia 3 garancia:** Változatlanul érintetlen (`server/routes/piOpsSecurityRouter.ts` a meglévő `apiRouter` session/auth védelme alatt fut a `server/routes/api.ts:4854` soron).
- **Tesztelési és böngészős ellenőrzési összegzés:**
  - `tests/batch_02_security_pi_memory.test.ts` (14/14 sikeres), `tests/i18n.test.ts` + `tests/ui_feature_manifest.test.ts` (9/9 sikeres), `npm run lint` (0 hiba), `npm run build` (sikeres), `npm test` (203 sikeres, 4 kihagyott docker/bwrap teszt, 1 környezeti `bun.lock` higiéniai teszt) és Playwright headless Chromium (`1440×900` + `390×844`) ellenőrzés.
  - **Nem ellenőrizhető élesben:** fizikai Raspberry Pi 4 2 GB (`aarch64`) hardveres SMART/`vcgencmd`/hőérzékelők/`apt-get`/NUT UPS `upsc`/`cpufreq`/`zram0`, hiányzó `docker`/`bwrap` konténeres binárisok, élő külső CVE/web feedek és `.git` könyvtár hiányában az éles git commit/push műveletek.

### 2.21. Batch 03 — Modellek és Kulcsok, Ágens-Intelligencia és Automatizmus Stúdió (`feature/batch-03`)

- **Hatókör (`30` funkció, mind `kész` a `FEATURES.md`-ben, összesen `90/300`):** `F021–F030` (C: Modell- és kulcskezelés), `F001–F010` (A: Ágens-intelligencia és tervezés), `F051–F060` (F: Automatizmusok).
- **Biztonsági és Architektúra Ellenőrzés (ellenőrzött `fájl:sor` hivatkozásokkal):**
  - **Központi AI Router & Helyi Ollama határ (`server/providers/router.ts:234-270, 2876-2942`, `server/providers/modelIntelligenceSuite.ts:22-31, 586-662`, `server/agents/agentIntelligenceSuite.ts:18, 379, 649`):** Az `@google/genai` SDK és az összes közvetlen Ollama HTTP végpont (`/api/tags`, `/api/pull`, `/api/delete`) kizárólag a `server/providers/router.ts` fájlban szerepel; a `tests/smart_routing_and_ollama.test.ts` statikus architektúra-tesztje az ellenőrzés során elkapta és kikényszerítette az Ollama végpontok `router.ts`-be mozgatását (`0` szabálysértés).
  - **Aláírt HMAC-SHA256 Webhookok & Replay Védelem (`server/automation/automationStudioSuite.ts:733-872`, `server.ts`, `server/routes/agentAutomationRouter.ts:544-599`):** A `POST /hooks/signed/:slug` publikus végpontot a meglévő `publicRateLimiter` védi; az aláíró kulcs `setNamedSecret()` titkos széfben tárolódik; ellenőrzésnél kötelező a `sha256=` hex formátum, konfigurálható `replayWindowSec` időbélyeg-ablak, nonce ismétlődés tiltása (`HTTP 409`) és `crypto.timingSafeEqual` összevetés (`HTTP 403`).
  - **Költségkeret-védelem & Titokmaszkolt Szabályexport (`server/providers/modelIntelligenceSuite.ts:431-481`, `server/automation/automationStudioSuite.ts:875-893`):** Hívás előtti token+USD keretőr (`promptBudgetGuardUsd`, alap `$0.25`) figyelmeztetéssel túllépés esetén; szabálycsomag exportnál az API kulcs-minták (`AIza...`, `sk-...`) maszkolódnak (`secretsStripped: true`), és duplikációszűrt import történik.
  - **Sima HTTP LAN & Opcionális Jelszó & Totális Autonómia 3 garancia:** Változatlanul érintetlen (`server/routes/agentAutomationRouter.ts` a meglévő autentikációs réteg mögött, `PATCH /api/settings` kizárólag a 6 új biztonságos beállítást engedélyezi; `/hooks/signed/:slug` aláírás-hitelesített).
- **Tesztelési és böngészős ellenőrzési összegzés:**
  - `tests/batch_03_models_agents_automations.test.ts` (`13/13` sikeres), `tests/i18n.test.ts` + `tests/ui_feature_manifest.test.ts` (`9/9` sikeres), `npm run lint` (`0` TypeScript hiba), `npm run build` (`vite build` sikeres), `npm test` (`217/221` sikeres, `4` konténeres docker/bwrap teszt jogosan kihagyva, `0` sikertelen; a régi környezeti `bun.lock` törölve) és Playwright headless Chromium (`1440×900` + `390×844`) ellenőrzés.
  - **Nem ellenőrizhető élesben:** `.git` könyvtár hiánya miatt a tényleges `feature/batch-03` branch/commitok/push futtatása, éles felhős API kulcsos LLM hívások valós válaszdíj-/késleltetés-mérése (A/B teszt és folytatás offline/fake invoke segítségével tesztelve), élő helyi Ollama modell letöltése (`pull`) és törlése (`delete`) fizikai Ollama démonnal, valamint külső harmadik féltől érkező élő webhook forgalom.

### 2.22. Batch 04 — Okosotthon Stúdió, Hálózat és Eszközök, valamint Kommunikációs Központ (`feature/batch-04`)

- **Hatókör (`30` funkció, mind `kész` a `FEATURES.md`-ben, összesen `120/300` — `40%`):** `F041–F050` (E: Okosotthon), `F031–F040` (D: Hálózat és eszközök), `F091–F100` (J: Kommunikáció).
- **Biztonsági és Architektúra Ellenőrzés (`fájl:sor` hivatkozásokkal):**
  - **Kamera helyi feldolgozás alapértelmezése (`server/integrations/smartHomeStudioSuite.ts:690-738`, `server/routes/api.ts:1307-1309`):** A `summarizeOwnerCameraEventLocally()` akkor sem küld felhőbe (`allowCloudSummary: false`, `cloudUploadBlocked: true`), ha a hívó fél explicit `requestCloudSummary: true` értékkel kéri, amíg a `settings.cameraCloudUploadAllowed` kifejezetten nincs bekapcsolva (alapból `false`, és `x-novaswarm-tool` fejléc alatt módosíthatatlan).
  - **Szigorú RFC1918 LAN határ & Emberi Jóváhagyású Router-Tiltás (`server/network/networkDiagnosticsSuite.ts:24-30, 145-224, 515-554`, `server/routes/api.ts:3116`, `server/telegram/bot.ts:619`):** Minden LAN jelenlét, belső szolgáltatás-figyelés, router-lekérdezés és passzív port-audit az `isPrivateLanTarget()` segítségével elutasítja a publikus IP-címeket (pl. `8.8.8.8`, `1.1.1.1`). Az ismeretlen eszközök routeres tiltása (`requestRouterBlockApproval`) **mindig** explicit emberi `ApprovalRequest` (`router_block`) jóváhagyást hoz létre, amely kizárólag Web UI vagy Telegram `/approve` után alkalmazódik (`applyApprovedRouterBlock`).
  - **Csak-olvasás SNMP & Router Széf-hitelesítés (`server/network/networkDiagnosticsSuite.ts:384-407, 591-621`):** A `recordSnmpMetricReadOnly()` dobja az `Error`-t, ha `mode === 'write'`; a router adapter (`OpenWrt` / `UniFi` / `MikroTik`) nem próbálgat alapértelmezett jelszavakat, hanem kizárólag a titkosított `getDeviceCredentialSecret()` széfből olvas.
  - **SMTP Read-Only Kapu, Naptár Opt-In & Csendes Órák (`server/channels/communicationHubSuite.ts:169-233, 400-417, 562-660`, `server/routes/api.ts:1325-1327`):** A napi e-mail (SMTP) jelentés tiszteletben tartja az `emailCalendarWriteEnabled` kaput; a `.ics` naptári meghívó generálás és import a dedikált `calendarInviteEnabled` kapcsolóhoz van kötve (alapból `false`, `x-novaswarm-tool` elől védve); a csendes órák éjfélen átívelve fogják meg az alacsony/közepes riasztásokat, miközben az `emergency` jelzések azonnal áttörnek.
  - **Teszt által feltárt valós hibák javítása:** A `tests/batch_04_smarthome_network_comms.test.ts` megírása során kiderült, hogy a nyelvfelismerő heurisztika a német `ü`/`ö` betűk (pl. *prüfe*) miatt tévesen magyarnak jelölte a német üzeneteket — súlyozott nyelvpontozással (`detectLanguageHeuristic`) javítva; továbbá a TypeScript szigorú ellenőrzés (`tsc --noEmit`) javította a `Matrix` csatornatípus (`ChatThread.channelSource` / `UnifiedMessage.channel`) és a `dispatchWebPushNotification` (`delivered`) kompatibilitását.
- **Tesztelési és böngészős ellenőrzési összegzés:**
  - `tests/batch_04_smarthome_network_comms.test.ts` (`14/14` sikeres), `tests/i18n.test.ts` (`6/6`), `tests/ui_feature_manifest.test.ts` (`3/3`, `157` manifest bejegyzés), `tests/smart_routing_and_ollama.test.ts` (`7/7`), `npm run lint` (`0` TypeScript hiba), `npm run build` (`vite build` sikeres), valamint Playwright élő Chromium ellenőrzés (`1440×900` és `390×844`).
  - **Nem ellenőrizhető élesben:** `.git` hiánya miatt a tényleges `feature/batch-04` branch/commitok/push futtatása; fizikai okoskonnektorok, kamerák, termosztátok, mágnesszelepek és okoshangszórók vezérlése; fizikai `OpenWrt` / `UniFi` / `MikroTik` router, `SNMP` démon, nyomtató, `NAS` SMART lemez és valós `Wake-on-LAN` gép; élő `Telegram` fórum topikok, `SMTP` szerver, valamint `Matrix` / `Discord` / `Slack` végpontok.

### 2.23. Batch 05 — Fejlesztői Stúdió, Napirend & GTD és Helyi Személyes Pénzügy Stúdió (`feature/batch-05`)

- **Hatókör (`30` funkció, mind `kész` a `FEATURES.md`-ben, összesen `150/300` — `50%`):** `F061–F070` (G: Fejlesztői eszközök), `F101–F110` (K: Napirend és produktivitás), `F111–F120` (L: Pénzügy — szigorúan helyi, nem pénzügyi tanácsadás).
- **Biztonsági és Architektúra Ellenőrzés (`fájl:sor` hivatkozásokkal):**
  - **Diff Review Szigorú Sandbox & Engedélylistás CI/Teszt (`server/devtools/devToolsSuite.ts:249-302, 393-423, 733-753, 1041-1137`, `server/sandbox/supervisorSandbox.ts:385-562`):** A `runSandboxedCodeReview()` kötelezően a `runStrictJsSandbox()` motort hívja (`NO_SANDBOX_BACKEND` módban fail-closed elutasítással, soha nem esik vissza nem izolált `eval()`-ra), és `untrustedExternal: true` jelöléssel kezeli a diffeket és `journalctl`/`nginx` naplókat. A tesztfuttató kizárólag az engedélylistás preseteket vagy `^tests\/[a-zA-Z0-9_-]+\.test\.ts$` útvonalat engedi (`hostPermissionsGranted` mögött), a Docker `stop` mindig `ApprovalRequest` emberi jóváhagyást hoz létre, a helyi Pi CI pedig parancs-engedélylistát és `crypto.timingSafeEqual` alapú `x-hub-signature-256` HMAC-SHA256 aláírást követel meg.
  - **Titok-maszkoló Konfig-eltérés és Repo Titokkereső (`server/devtools/devToolsSuite.ts:880-1035`):** A `detectConfigDrift()` minden érzékeny kulcsot (`SECRET|TOKEN|KEY|PASSWORD|DSN|AUTH|PRIVATE|HASH`) `[MASZKOLT_TITOK]` előnézettel ad vissza; a `scanSecretsSafely()` kizárólag maszkolt előnézetet (`AIza***...`) generál, így nyers API vagy privát kulcsot sosem tárol vagy jelenít meg.
  - **Szigorúan Helyi Pénzügy & Nem-tanácsadási Garancia (`server/finance/personalFinanceSuite.ts:22-27, 689-702, 725-842`, `server/routes/api.ts`):** A `financeCloudAiAllowed` beállítás alapértelmezése `false`, és az `x-novaswarm-tool` (ágens) kérésekből `PATCH /api/settings` alatt sem kapcsolható be. A helyi számla-OCR (`parseLocalReceiptOcr`) szigorúan `localOnly: true` módban fut és automatikusan maszkolja a 13–19 jegyű kártyaszámokat (`****-****-****`). Az összes analitikai és adóév-gyűjtő export tartalmazza a `FINANCE_NON_ADVISORY_NOTICE_HU` nyilatkozatot.
  - **Napirend, Gyorsrögzítés & Teszt által feltárt hibák javítása:** A `shared/types.ts:239-260` kibővült az `IdeaStatus` (`'inbox' | 'promoted' | 'archived'`) és `IdeaItem.tags` mezőkkel; a `server/telegram/bot.ts` korábbi duplikált `/otlet ` elágazását eltávolítottuk, hogy a `F109` (`/rogzit`, `/capture`, `/todo`, `/otlet`) parancs-választó hibátlanul fusson miközben `/inbox` változatlanul az Email Triage funkciót szolgálja ki; és az UI manifest 187 elemre bővült `180` új Batch 05 fordítási kulccsal mind a 11 nyelven.
- **Tesztelési és böngészős ellenőrzési összegzés:**
  - `tests/batch_05_devtools_agenda_finance.test.ts` (`13/13` sikeres), `tests/i18n.test.ts` (`6/6`), `tests/ui_feature_manifest.test.ts` (`3/3`, `187` manifest bejegyzés), valamint a teljes regressziós csomag, `npm run lint`, `npm run build` és élő Chromium ellenőrzés futtatva.
  - **Nem ellenőrizhető élesben:** `.git` hiánya miatt a tényleges `feature/batch-05` branch/commitok/push végrehajtása; élő Docker démon (`docker ps`/restart/logs) és valódi `bwrap` izolációs konténer-bináris; gazdagépi `journalctl`/`nginx` rendszernaplók; natív `tesseract` OCR bináris és valódi fényképezett blokk-képek; élő külső `api.frankfurter.app` hálózati válaszok; valamint élő Telegram Bot API kommunikáció.

### 2.24. Batch 06 — Egészség & Életmód (Nem Orvosi), Tanulás & Tartalom és Média & Kreatív Stúdió (`feature/batch-06`)

- **Hatókör (`30` funkció, mind `kész` a `FEATURES.md`-ben, összesen `180/300` — `60%`):** `F121–F130` (M: Egészség és életmód — nem orvosi tanács, adat helyben marad), `F131–F140` (N: Tanulás és tartalom), `F141–F150` (O: Média és kreatív).
- **Biztonsági és Architektúra Ellenőrzés (`fájl:sor` hivatkozásokkal):**
  - **Allergia/Étrend Vault Titkosítás & Nem-Orvosi Határ (`server/wellness/healthLifestyleSuite.ts:23-26, 528-643`, `server/routes/api.ts:1342-1343`):** Az érzékeny étrendi és allergén-adatok **soha** nem kerülnek a sima `.state.json`-ba: a `saveEncryptedDietProfile()` kizárólag a meglévő AES-256-GCM titkosított `.secrets.vault.json` tárba ír (`setNamedSecret('health_diet_profile_enc', ...)`), a `settings` pedig csak a `healthDietProfileConfigured` jelzőbitet tárolja. A `healthCloudAiAllowed` kapcsoló alapból `false`, és az `x-novaswarm-tool` fejléc alatt `PATCH /api/settings` kérésből sem kapcsolható be; minden összesítő tartalmazza a `HEALTH_NON_MEDICAL_NOTICE_HU` nyilatkozatot.
  - **SSRF & Külső Tartalomvédelem (`server/wellness/healthLifestyleSuite.ts:666-670`, `server/learning/learningContentSuite.ts:151-185, 533-536`):** Az Open-Meteo levegőminőség/pollen figyelő, az URL-összefoglaló és a többforrásos kutatási dosszié kötelezően átmegy `validateSafeOutboundUrlAsync()` (és összefoglalónál `evaluateOutboundAgentUrl()`) ellenőrzésen; minden letöltött külső szöveg `[NEM MEGBÍZHATÓ KÜLSŐ TARTALOM]` keretbe és `untrustedExternal: true` jelzéssel kerül mentésre.
  - **Központi AI Router & Pi 2 GB RAM Vision Védelem (`server/providers/router.ts:2057`, `server/platform/pluginManager.ts:61`, `server/media/mediaCreativeSuite.ts:111-164`):** Minden AI/STT/Vision hívás (`runLanguagePracticeTurn`, `summarizeArticleOrVideo`, `explainConceptDualMode`, `translateWithGlossary`, `transcribeVoiceNoteLocalFirst`, `captionImageAccessible`, `generatePresentationOutline`, `generateCreativeWritingDraft`) kizárólag a `server/providers/router.ts` segédfüggvényein keresztül fut; `media.localVisionCaption` 2 GB RAM (Pi) környezetben alapból `off` (`pi_ram_guard_metadata` tartalékkal).
  - **Munkaterület-védelem, `shell: false` Binárisok & XSS-mentes SVG (`server/media/mediaCreativeSuite.ts:23-43, 170-333, 391-465, 609-657`):** A fotó-duplikátumkereső (`assertWorkspaceSafePath`) megakadályozza a `../` path traversalt; a `resizeOrConvertImageSafe` eltávolítja a `<script>` blokkokat SVG-ből, és a `magick`/`ffmpeg`/`piper`/`espeak-ng` hívások szigorúan `execFileSync` (`shell: false`) módban futnak; a képeslap-generátor minden szövegmezőt XML-escape-el (`escapeXml`) és `<img>`-ként jelenít meg (`dangerouslySetInnerHTML` nélkül).
  - **Teszt által feltárt valós megfigyelések és javítások:** A Batch 06 i18n szinkronizáció során a `tests/i18n.test.ts` kiszűrte a nem-magyar kulcsfájlok ékezetes hibáit és hiányzó értékeit; a `tests/batch_06_health_learning_media.test.ts` pontosította a `sharedLists` séma-ellenőrzést (`name` + `items`) és igazolta a `169.254.169.254` SSRF-blokkolást és a `health_diet_profile_enc` vault-izolációt.
- **Tesztelési és böngészős ellenőrzési összegzés:**
  - `tests/batch_06_health_learning_media.test.ts`, `tests/i18n.test.ts` (`6/6`), `tests/ui_feature_manifest.test.ts` (`3/3`, `217` manifest bejegyzés), valamint a teljes regressziós csomag, `npm run lint`, `npm run build` és élő Chromium (`1440×900` és `390×844`) ellenőrzés.
  - **Nem ellenőrizhető élesben:** `.git` hiánya miatt a tényleges `feature/batch-06` branch/commitok/push végrehajtása; natív gazdagépi `whisper-cli`, `piper`, `espeak-ng`, `magick` és `ffmpeg` binárisok élő futása; élő Open-Meteo hálózati válaszok külső interneten keresztül; élő külső Web Speech API hangkimenet a böngészőben; valamint fizikai 2 GB RAM Raspberry Pi Vision terhelés.

### 2.25. Batch 07 — Utazás és Helyi (Magyarország), Család és Otthoni Szervezés, valamint Vállalkozás / NovaRent (`feature/batch-07`)

- **Hatókör (`30` funkció, mind `kész` a `FEATURES.md`-ben, összesen `210/300` — `70%`):** `F151–F160` (P: Utazás és helyi — Magyarország), `F161–F170` (Q: Család és otthoni szervezés), `F171–F180` (R: Vállalkozás / NovaRent).
- **Biztonsági és Architektúra Ellenőrzés (`fájl:sor` hivatkozásokkal):**
  - **SSRF & `robots.txt` Védelem (`server/travel/travelLocalSuite.ts:109-112, 213-216, 439-442, 641-645`, `server/business/businessSuite.ts:568-668`, `server/routes/api.ts:1360-1362`):** Az Open-Meteo időjárás, MÁV/BKK menetrendi URL, üzemanyagár URL, helyi esemény RSS és a nyilvános árfigyelő minden külső hívás előtt lefuttatja a `validateSafeOutboundUrlAsync()` DNS/CIDR/IPv6 SSRF ellenőrzést (`169.254.169.254` / RFC1918 letiltva). A nyilvános árfigyelő (`addOrCheckPublicPriceMonitor`) az `evaluateRobotsTxtPermission()` segítségével letölti és tiszteletben tartja a célwebhely `/robots.txt` szabályait; a `robotsRespectEnabled` kapcsoló `PATCH /api/settings`-ben `x-novaswarm-tool` fejléccel védve van ágens-felülírás ellen.
  - **Helyi-Első Családi Adatvédelem & Szerepkör-Szűrés (`server/family/familyHomeSuite.ts:22-27, 550-635`, `server/routes/api.ts:1346-1350`):** A `familyCloudAiAllowed` alapértelmezett értéke `false` és ágens-fejléc (`x-novaswarm-tool`) alatt módosíthatatlan. A `getFilteredFamilyOverviewForRole()` szerveroldalon szűri a válaszokat `kid` és `guest` szerepkörökre (`restrictedView: true`, elrejtve a háztartási gépek, ajándékok, QR-leltár, garanciák, checklistek és `owner_only` feladatok adatai).
  - **XSS-mentes QR SVG, HTML/PDF Export & `router.ts` Határ (`server/family/familyHomeSuite.ts:32-90`, `server/business/businessSuite.ts:14, 18-34, 177-232, 471-487, 733-750`):** A szobai QR-generátor (`generateQrSvgSafe`) XML-escape-eli a címkéket (`escapeXml`), és kizárólag `data:image/svg+xml;base64` `<img>`-ként rendereli (nulla `<script>`, nulla `dangerouslySetInnerHTML`). A számla/ajánlat export HTML-escape-elt nézetet (`escapeHtml`) és tiszta Node `%PDF-1.4` bájtsort (`buildMinimalInvoicePdfBuffer`) állít elő külső natív függőség nélkül. Az AI-alapú ügyfélszolgálati és marketing vázlatok kizárólag a `server/providers/router.ts` `invokeWithFailover()` hívásán haladnak át, `untrustedExternal: true` injekciós figyelmeztetéssel.
  - **Tamper Guard & Auditnapló (`server/business/businessSuite.ts:353-358`, `server/routes/api.ts:1346-1365, 4950`):** A NovaRent eszközkiadás (`checkoutRentalAsset`) tiltja a dupla kiadást és kötelező auditnaplót ír; a Batch 07 REST útvonalai a `/api/batch07/*` alútvonalra kerültek felcsatolásra; az `src/featureManifest.ts` összesen `267` bejegyzést tartalmaz (`clickDepth <= 3`), és mind a 11 nyelv (beleértve az `en..ar` kulcstáblákat) átesett a szigorú i18n ellenőrzésen.
  - **Teszt által feltárt valós javítások:** A locale-bővítés során a `Győr` városnév nem-magyar kulcstáblából eltávolítva (`Gyor`), a kulcsbeszúrás a `phrases` blokk záró `};`-jére javítva (minden nem-HU nyelvben `core` helyett `phrases` végére), valamint a gyökérkönyvtárból a felesleges `bun.lock` eltávolítva a `repo_hygiene` szabálynak megfelelően.
- **Tesztelési és böngészős ellenőrzési összegzés:**
  - `tests/batch_07_travel_family_business.test.ts`, `tests/i18n.test.ts`, `tests/ui_feature_manifest.test.ts`, `tests/repo_hygiene.test.ts`, teljes `npm test`, `npm run lint`, `npm run build` és élő Chromium (`1440×900` és `390×844`) ellenőrzés futtatva.
  - **Nem ellenőrizhető élesben:** `.git` hiánya miatt a tényleges `feature/batch-07` branch/commitok/push végrehajtása; élő Open-Meteo, MÁV/BKK/Volán, üzemanyagár és külső RSS/webshop `robots.txt` válaszok internetes végpontokról (mockkal és offline fallbackkal tesztelve).

### 2.26. Batch 08 — Adat & Elemzés Stúdió, Dokumentumok & Irodai Műhely, valamint Külső Integrációk Hub (`feature/batch-08`)

- **Hatókör (`30` funkció, mind `kész` a `FEATURES.md`-ben, összesen `240/300` — `80%`):** `F181–F190` (S: Adat és elemzés), `F191–F200` (T: Dokumentumok és irodai), `F221–F230` (W: Külső integrációk — saját szerverek/szolgáltatások, nincs kötelező felhő/OAuth).
- **Biztonsági és Architektúra Ellenőrzés (`fájl:sor` hivatkozásokkal):**
  - **Csak Olvasható SQLite, Formula-Injekció Elleni Export & XSS-mentes SVG (`server/data/dataAnalyticsSuite.ts:24-58, 326, 359-478, 480-546`, `server/routes/api.ts:1365-1372`):** A `sqlReadOnlyEnforced: true` alapértelmezett mód és a tamper-védett `PATCH /api/settings` (`x-novaswarm-tool` blokkolás) megakadályozza a `DROP`/`INSERT`/`DELETE`/`ATTACH` és láncolt (`;`) utasításokat. Az adat-exportok (`sanitizeCsvFormulaCell`) `'` karakterrel semlegesítik az `= + - @ \t \r` táblázat-injekciós payloadokat. Az SVG grafikon- (`generateSafeChartSvg`) és QR/vonalkód-generátor (`buildQrSvg`/`buildLinearBarcodeSvg`) minden szöveget XML-escape-el, eltávolít minden `<script>` elemet és a kliensen kizárólag `data:image/svg+xml;base64` `<img>`-ként jelenik meg (`dangerouslySetInnerHTML` nélkül).
  - **Vault Titokkezelés, SSRF-védelem & Prompt Injection Izoláció (`server/data/dataAnalyticsSuite.ts:1035-1159`, `server/integrations/externalIntegrationsSuite.ts:33-125, 210-335`):** Az adatcsatlakozók (`data_conn_<id>`) és külső integrációk (`integ_<kind>_<id>`) hitelesítő adatai kizárólag a titkosított `.secrets.vault.json` tárolóba kerülnek — plaintext titok sosem íródik a `.state.json`-ba (`hasNamedSecret`). Minden külső végpont-hívás kötelezően átesik `validateSafeOutboundUrlAsync()` (`169.254.169.254` / privát IP tiltás) és adatcsatlakozóknál `evaluateOutboundAgentUrl()` allowlist ellenőrzésen; minden bejövő külső adat (`MQTT`, `ICS`, `Paperless OCR`, `REST/CSV`) `untrustedExternal: true` jelöléssel izolált.
  - **Workspace-korlátozott Mapparendező, HU PII Maszkolás & Írásvédelmi Korlátok (`server/office/documentOfficeSuite.ts:517-680`, `server/integrations/externalIntegrationsSuite.ts:225-252, 400-439, 533-540, 633-664`):** A mapparendező (`assertInsideWorkspaceRoot`) `path.resolve` + `fs.realpathSync` segítségével tiltja a `../` és symlink kiszökéseket, és `dryRun: true` módban indul; a HU PII anonimizáló maszkolja a TAJ, Adóazonosító (`8\d{9}`), IBAN, email, `+36`/`06` telefon, IPv4 és Vault/API titok mintákat (Paperless-ngx OCR találatokon is automatikusan lefut). Home Assistant szervizhívásokhoz `integrationsWriteEnabled === true` szükséges (különben `ApprovalRequest` jön létre), Zigbee `permit_join` kizárólag `1–254` mp közt engedett, WebDAV pedig blokkolja a `..` útvonalakat.
  - **Teszt által feltárt valós javítások:** A regressziós teszt során javítottuk a `+36 30 xxx xxxx` nemzetközi magyar mobilszám-formátum zárójel nélküli PII felismerését (`server/office/documentOfficeSuite.ts:571`), valamint a Node 22 `node:sqlite` szigorú idézőjel-kezeléséhez igazítottuk a `data-query` CLI alapértelmezett `sqlite_master` lekérdezését (`WHERE type='table'`, `scripts/novaswarm-cli.ts:882`).
- **Tesztelési és böngészős ellenőrzési összegzés:**
  - `tests/batch_08_data_office_integrations.test.ts`, `tests/i18n.test.ts` (`6/6`), `tests/ui_feature_manifest.test.ts` (`3/3`), `tests/repo_hygiene.test.ts`, teljes `npm test`, `npm run lint`, `npm run build` és élő Chromium (`1440×900` és `390×844`) ellenőrzés futtatva.
  - **Nem ellenőrizhető élesben:** `.git` hiánya miatt a tényleges `feature/batch-08` branch/commitok/push végrehajtása; valamint élő helyi Home Assistant, MQTT broker, Zigbee2MQTT, Nextcloud/CalDAV, Immich, Paperless-ngx, Plex/Jellyfin, Pi-hole/AdGuard és Prometheus hálózati kiszolgálók külső példányai (mockkal, minta payloadokkal és offline fallbackkal ellenőrizve).

### 2.27. Batch 09 — Ágens-szerepkörök & Együttműködés, Adatvédelem & Megfelelés, valamint Haladó Autonómia & Tanulás (`feature/batch-09`)

- **Hatókör (`30` funkció, mind `kész` a `FEATURES.md`-ben, összesen `270/300` — `90%`):** `F231–F240` (X: Ágens-szerepkörök és együttműködés), `F241–F250` (Y: Adatvédelem és megfelelés), `F251–F260` (Z: Haladó autonómia és tanulás).
- **Biztonsági és Architektúra Ellenőrzés (`fájl:sor` hivatkozásokkal):**
  - **Központi AI Router & Handoff/Bundle Titokvédelem (`server/agents/agentRolesCollabSuite.ts:183-310, 448-503, 612-796`):** A `runAgentDebateSession()` és `runAutonomyExperimentAB()` (`server/agents/advancedAutonomyLearningSuite.ts:250-343`) kizárólag a központi `invokeWithFailover()` útvonalon hív modellt (`@google/genai` továbbra is csak a `router.ts`-ben szerepel). A strukturált handoff (`createAgentHandoffProtocol`) automatikusan futtatja a `maskPersonalDataForExport()` szűrőt; a `NOVASWARM-AGENT-BUNDLE-V1` export (`exportAgentSanitizedBundle`) levágja a Telegram bot tokent és minden titkot; importnál (`importAgentSanitizedBundle`) a `hostExecutionEnabled` kötelezően `false` marad. A közösségi import (`importCommunityAgentTemplate`) megköveteli a `communityAgentWhitelistedOrigins` egyezést ÉS a `validateSafeOutboundUrlAsync()` SSRF ellenőrzést (ellenkező esetben HTTP 403).
  - **Sérthetetlen Audit Hash-Lánc Védelem Elfelejtésnél & Tamper Guardok (`server/security/privacyComplianceSuite.ts:173-269, 454-479`, `server/routes/api.ts:1379-1388`, `server/security/autonomyProfile.ts:408-436`):** A Right-to-be-Forgotten (`runRightToBeForgottenWizard`) törli a kért alany találatait a memóriákból, ténybankból, CRM névjegyekből és archívumból, miközben **szigorúan érintetlenül hagyja a `state.auditLogs` és `audit-chain.jsonl` láncolatot** (`verifyAuditLogChain().valid === true`). A `privacyLocalOnlySensitive`, `privacyAutoMaskInbound` és `riskBasedPostAlertInFullMode` kulcsok szerepelnek a `SECURITY_CRITICAL_SETTINGS_KEYS` listában, és `PATCH /api/settings` alatt védettek `!req.headers['x-novaswarm-tool']` ellenőrzéssel. Érzékeny PII észlelésekor `guardSensitiveTaskCloudDispatch()` `privacyLocalOnlySensitive === true` mellett megtagadja a felhős küldést.
  - **AES-256-GCM + `scryptSync` Vault Mappák & Jelszóvédett Export (`server/security/privacyComplianceSuite.ts:480-676`):** Mind a széfmappák, mind a `NOVASWARM-ENC-EXPORT-V1` exportcsomagok véletlen 16 bájtos `salt`-tal, 12 bájtos IV-vel, `crypto.scryptSync(..., 32)` kulcslevezetéssel és AES-256-GCM autentikált titkosítással + authTag ellenőrzéssel készülnek; hibás jelszóra determinisztikusan hibát dobnak.
  - **Kockázatalapú Jóváhagyási Kapu & Totális Autonómia 3 Garancia (`server/agents/advancedAutonomyLearningSuite.ts:416-483`):** Az `evaluateRiskBasedOperation()` Teljes módban (`fullAutonomousMode`) utólagos `RiskPostActionAlert`-et rögzít, míg Biztonságos/Felügyelt módban valódi `ApprovalRequest`-et ad a sorba — a 3 sérthetetlen garancia (`appendOnlyAudit`, `/stop` LOCKDOWN, `securityRestore`) érintetlen.
- **Tesztelési és böngészős ellenőrzési összegzés:**
  - `tests/batch_09_roles_privacy_autonomy.test.ts`, `tests/i18n.test.ts`, `tests/ui_feature_manifest.test.ts` (`327` manifest bejegyzés), `tests/repo_hygiene.test.ts`, teljes `npm test`, `npm run lint`, `npm run build` és Playwright élő Chromium (`1440×900` és `390×844`) ellenőrzés.
  - **Nem ellenőrizhető élesben:** `.git` hiánya miatt a tényleges `feature/batch-09` branch/commitok/push végrehajtása, külső éles közösségi ágens-sablon CDN/GitHub végpontok, valamint élő külső felhős LLM válaszidő/díj éles API kulcsokkal (determinisztikus offline/stub routerrel tesztelve).

### 2.28. Batch 10 — Hang és beszéd (helyi), Fájl- és adatmegosztás, valamint Tesztelés és minőség (`feature/batch-10`)

- **Hatókör (`30` funkció, mind `kész` a `FEATURES.md`-ben, összesen `300/300` — `100%`):** `F261–F270` (AA: Hang és beszéd helyben), `F271–F280` (AB: Fájl- és adatmegosztás), `F291–F300` (AD: Tesztelés és minőség).
- **Biztonsági és Architektúra Ellenőrzés (`fájl:sor` hivatkozásokkal):**
  - **Helyi TTS/STT `shell: false`, Csendes Órák & Tamper Guardok (`server/voice/voiceSpeechSuite.ts`, `server/routes/api.ts`, `server/routes/voiceFilesIntegrationsRouter.ts`, `server/security/autonomyProfile.ts`):** A `whisper`, `piper` és `espeak-ng` hívások kizárólag `execFileSync(..., { shell: false })` formában futhatnak a munkaterületre zárt fájlon (`resolveWorkspaceSafePath`); a `voiceSmartHomeWriteEnabled` alapértelmezett értéke `false` (alapból száraz próba / `dryRun`), és az `x-novaswarm-tool` fejléc alatt `PATCH /api/settings` és `/api/batch10/voice/*` kérésekből sem kapcsolható be. Az éjszakai csendes mód éjfélen átívelve némítja a beszédet és visszajelzéseket, miközben az `emergency: true` jelzések áttörnek.
  - **Workspace-védett Fájlmegosztás, SSRF Védelem, `scrypt` Linkjelszó & XSS-mentes QR/HTML (`server/fileshare/fileShareSuite.ts`):** A `resolveWorkspaceSafePath()` elutasítja a null-bájtot, a `..` traversal-t, a szimbolikus kiszökést (`realpathSync`), valamint a `.secrets.*` és `.state.json` érzékeny állományokat; a Syncthing és Letöltés-kezelő minden külső URL-t a `validateSafeOutboundUrlAsync()` DNS/CIDR/IPv6 SSRF szűrőn futtat át (`127.0.0.1` és `169.254.169.254` blokkolva). A lejáró linkek `crypto.scryptSync` + `timingSafeEqual` jelszóellenőrzést, `maxDownloads` (`HTTP 429`) és `revoked` (`HTTP 410`) védelmet használnak; a QR SVG `<script>`-mentes (`data:image/svg+xml;base64`), a képfeldolgozó törli az EXIF/GPS blokkokat és az SVG `<script>` blokkokat, a HTML jelentések pedig `escapeHtml()` szűréssel készülnek.
  - **Központi AI Router & Nem-Romboló QA Szimuláció (`server/qa/testingQualitySuite.ts`):** Az `@google/genai` továbbra is csak a `server/providers/router.ts`-ben használatos; a v1->aktuális `runUpgradeSimulationTest()` kizárólag memóriában fut (`0` éles fájlírás); a `qaMockProvidersEnabled` tamper-védett az `x-novaswarm-tool` kérésekkel szemben; a `verifyDocumentationCommands()` ellenőrzi a `README.md` parancsait.
  - **Sima HTTP LAN & Opcionális Jelszó & Totális Autonómia 3 garancia:** Változatlanul érintetlen.
- **Tesztelési és böngészős ellenőrzési összegzés:**
  - `tests/batch_10_voice_fileshare_qa.test.ts`, `tests/i18n.test.ts`, `tests/ui_feature_manifest.test.ts` (`357` manifest bejegyzés), `tests/repo_hygiene.test.ts`, teljes `npm test`, `npm run lint`, `npm run build` és Playwright élő Chromium (`1440×900` + `390×844`) ellenőrzés.
  - **Nem ellenőrizhető élesben:** `.git` hiánya miatt a `feature/batch-10` branch/commitok/push futtatása; fizikai Raspberry Pi hangszóró / mikrofon és külső natív `piper` / `whisper` / `Syncthing` démonok élő hálózaton (száraz próba + offline fallback + integrációs tesztek ellenőrizték).

---

## 3. Funkció-Felülvizsgálat (~560 README ígéret vs. Valós Kód)

A korábbi iterációkban a README több mint ~560 elnevezett (`Mxxx`, `Úxxx`, `Batch 3–8`) funkciót sorolt fel. Az audit pontosította, hogy valójában mi működik a háttérben:

| Réteg / Csoport | Ígért darabszám | Valódi végrehajtás | Valós állapot és minősítés |
|---|---|---|---|
| **Mag rendszer** (Swarm Chat SSE, Multi-provider Router, Ollama mutex, SQLite WAL+FTS5, Auth, Vault, Telegram Bot, MCP, Skills) | ~45 | `server/providers/router.ts`, `server/telegram/bot.ts`, `server/state/store.ts`, `server/state/sqliteWal.ts`, `server/agents/engine.ts` | **100% Valódi** — éles hálózati, adatbázis-, kriptográfiai és AI API hívásokkal. |
| **Rendszer & Hardver** (PTY terminál, SSH költöztető, Docker/systemd menedzser, GPIO/CUPS/Kamera, LAN Wake-on-LAN / Port scan) | ~35 | `server/terminal/ptyManager.ts`, `server/infra/sshHostMigrator.ts`, `server/infra/hostAdmin.ts`, `server/power/autonomySchedulerEngine.ts` | **Valódi (külső Linux bináristól / hardvertől függő)** — konténerben vagy külső eszköz nélkül graceful fallback üzenetet ad (`unavailable`). |
| **Munkapad & Adat segédeszközök** (`M150–Ú300`: QR SVG, Base64/JSON/CSV, SQLite explorer, Diff, Regex, Cron, Matek/Fizika ábrázoló, Kvíz, Égő Cetli) | ~120 | `server/power/workbenchStudioEngine.ts`, `devOpsStudio.ts`, `lifeAndFinanceStudio.ts`, `universalSuite.ts` | **Valódi helyi determinisztikus logika** — sok közülük kisebb (10–40 soros) segédfüggvény vagy matematikai képlet. |
| **Életvitel & Automatizálás** (Kamra, Költségvetés, Csomagkövető, SM-2 tanulókártya, Utazási lista, Okmányszéf, Szabálymotor) | ~90 | `server/automation/workflowsAndProductivity.ts`, `lifeAndFinanceStudio.ts`, `knowledgeOpsEngine.ts` | **Valódi CRUD + lokális üzleti logika** (pl. IMAP/SMTP vagy MQTT/HA csak megadott szerver/hitelesítő adatokkal lép kapcsolatba). |
| **Batch 6–8 "Apex / Universe / Singularity" laborok** (`Ú350–Ú560`) | ~270 | `server/power/autonomyRulesEngine.ts`, `knowledgeOpsEngine.ts`, `ecosystemBlueprintsEngine.ts` | **Vegyes / Felduzzasztott számozás** — valódi funkciók mellett (pl. `/arfolyam`, `/lanmap`, `/varlog`, `/ha`) számos apró sablon-generátor, szövegátalakító és lokális kalkulátor kapott önálló `Úxxx` sorszámot. Az új README ezért elhagyja a félrevezető `560+` számháborút és a valós modulokra fókuszál. |

### Javasolt Egyszerűsített Architektúra: **Mag (Core) + Opcionális Modulok**
1. **Mag (Mindig aktív):** Chat, Ágens Router, Memória & Tudástár (`sqliteWal` + Obsidian), Auth/Vault/Telegram Allowlist, Beállítások.
2. **Munkapad Modul (Opt-in):** Kód/Diff/SQL/Regex/Kutatás és mini-app stúdió.
3. **Otthon & Életvitel Modul (Opt-in):** Automatizálás, okosotthon, költségvetés, kamra, okmányszéf.
4. **Rendszer & Költöztetés Modul (Opt-in, `hostPermissionsGranted` mögött):** PTY terminál, SSH költöztető, Docker/systemd, GPIO/Pi vezérlés, LAN hálózati szkenner.

---

## 4. UI Menü Átszervezése & `(i)` Konyhanyelvű Súgó

- **4 logikus főcsoport a bal oldali menüben (`src/App.tsx`):**
  1. **Napi munka:** Áttekintő, Csapat Chat, Munkapad, Terminál
  2. **Tudás & AI:** Ágensek & Csapat, Memória & Tudástár, AI Modellek & Költség, Képességek & Eszközök
  3. **Mindennapok & Otthon:** Életvitel & Automatizálás
  4. **Rendszer:** Rendszer & Költöztetés, **Autonómia központ** (`AutonomyCenterView.tsx`), Beállítások
- **Fejlesztői zaj eltávolítása:** Minden látható felületről kigyomlálva a technikai `Batch 3–8`, `B3`, `Mxxx`, `Úxxx`, `Fork Mxxx` azonosító.
- **`<InfoHint />` komponens (`src/components/InfoHint.tsx`):** Minden fő nézetben, beállításnál és funkciókártyán elérhető egy `(i)` gomb, amely kattintásra/érintésre hétköznapi, konyhanyelvű magyar magyarázatot jelenít meg arról, mire jó az adott funkció és mire érdemes figyelni a használatakor.

---

## 5. Ezt csináld meg egyszer (Kézi Teendők a saját gépeden / GitHubon)

Mivel ebben a futtatókörnyezetben nincs `.git` könyvtár, nincs `sudo`/`docker`/`bubblewrap`, `bun.lock` található a munkakönyvtár gyökerében, valamint nincsenek külső S3/SMTP/IMAP/Ollama/mobil eszközeid, az alábbi lépéseket futtasd le egyszer a saját gépeden:

1. **Külön `fix/mcp-trust` branch, tisztítás, külön commitok és Pull Request létrehozása:**
   ```bash
   git checkout -b fix/mcp-trust
   rm -f bun.lock
   git rm --cached -r --ignore-unmatch bun.lock .state.json .state.json.bak* .secrets.key .secrets.vault.json .config.json dev-dist novaswarm.sqlite* .novaswarm-setup.log .login-locks.json audit-chain.jsonl*

   # 1. commit: MCP biztonsági kapu, engedélylisták, stdio hash-védelem és regressziós tesztek
   git add shared/types.ts server/state/store.ts server/mcp/manager.ts server/agents/autonomyOrchestrator.ts server/routes/api.ts \
     src/components/SettingsView.tsx src/components/McpSkillsView.tsx src/locales/ tests/mcp_trust_security.test.ts tests/parity_features.test.ts tests/smart_features_v9.test.ts
   git commit -m "fix(mcp): enforce server-side source/risk checks, allowlists, pending gate and stdio hash"

   # 2. commit: 4a-4f új funkciók biztonsági javításai (sandbox, rsync/backup rollback, ICS/szabálymotor)
   git add server/skills/loader.ts server/infra/externalBackup.ts server/power/autonomyRulesEngine.ts server/agents/tools.ts \
     tests/smart_features_audit_v11.test.ts tests/smart_features_v10.test.ts
   git commit -m "fix(audit): fail-closed skill sandbox, atomic backup restore, rsync and rule/ICS guards"

   # 3. commit: Audit jelentés és dokumentáció frissítése
   git add AUDIT.md README.md
   git commit -m "docs(audit): update AUDIT.md and README.md with MCP trust rules and v11 audit"

   git push -u origin fix/mcp-trust
   # Ezután nyiss Pull Requestet GitHubon a fix/mcp-trust -> main ágra!
   ```

2. **MCP engedélylisták és `mcpAutoDiscoverEnabled` beállítása (Beállítások oldal):**
   - Tartsd `mcpAutoDiscoverEnabled: false` értéken, amíg nem állítod be az engedélylistákat (`mcpWhitelistedCatalogSources`, `mcpWhitelistedStdioCommands`, `mcpWhitelistedHttpHosts`).
   - Csak ellenőrzött helyi/belső `stdio` binárisokat és HTTP hostokat vegyél fel, külső katalógus URL-nél pontos útvonalat adj meg (`/` wildcard nélkül).

3. **Éles telepítés / Ollama újraválasztás a célhardveren:**
   A `chmod +x install.sh update.sh && ./install.sh` (vagy meglévő gépen a `npm run cli -- ollama-reselect`) detektálja a valódi CPU/RAM/GPU/tárhely adatokat, kiválasztja és szükség esetén letölti az optimális helyi Ollama csomagot, majd `tok/s` gyors-benchmarkot futtat. *(Megjegyzés: Gemini API kulcsokból több valódi kvótához külön Google Cloud projektekhez tartozó kulcsokat adj meg az AI Modellek & Router nézetben.)*

4. **Git History ellenőrzése (maradt-e titok korábbi commitokban — ne tisztítsd vaktában, előbb nézd meg):**
   ```bash
   git log --all --stat -- '.state.json*' '.secrets*' '.env*'
   git log --all -p -S 'TELEGRAM_BOT_TOKEN' -- '.env*' '.state.json*'
   ```
   Ha a fenti parancs találatot ad korábbi commitokban, akkor a `git-filter-repo` futtatása előtt/után minden érintett titkot **kötelezően rotálni kell**:
   ```bash
   pip install git-filter-repo
   git filter-repo --invert-paths \
     --path .state.json --path .state.json.bak1 --path .state.json.bak2 --path .state.json.bak3 \
     --path .secrets.key --path .secrets.vault.json --path .config.json --path .env --path dev-dist
   git push --force --all
   ```

5. **Kötelező kulcs- és token-rotáció (ha a `git log --all` találatot hoz `.state.json*`, `.secrets*` vagy `.env*` fájlokra):**
   - **Telegram Bot token**: állíts be újat a `@BotFather`-nél (`/revoke`).
   - **AI szolgáltatói API kulcsok**: cseréld le az összes érintett OpenAI / Gemini / Anthropic / OpenRouter / Groq / stb. kulcsot és vond vissza a régieket.
   - **Vault mesterkulcs (`.secrets.key` / `NOVASWARM_MASTER_KEY`) és webes operátori jelszó**: töröld/generáld újra a `.secrets.key`-t az éles szerveren, és állíts be új operátori jelszót az egyszeri setup-kóddal.
   - **Föderációs és webhook titkok / SSH költöztető kulcsok**: cseréld a `federationTokens`-t, webhook HMAC kulcsokat és az SSH kulcsokat/jelszavakat, ha valaha belekerültek az állapotfájlokba.

6. **OTA GPG-ellenőrzés és napi audit-horgony bekapcsolása:**
   - Írd alá GPG-vel a kiadási tageket (`git tag -s vX.Y.Z`), opcionálisan állítsd be a `/etc/systemd/system/novaswarm.service` fájlban az `Environment=NOVASWARM_VERIFY_TAG_SIG=1` sort (különben `auto` módban működik, és figyelmeztet, ha nincs aláírt tag).
   - A Web UI **Beállítások** oldalán engedélyezd a **Napi Audit Fej-Hash küldése Telegramra** kapcsolót.

7. **Külön `feature/ui-simplify` branch és több-commitos mentés a saját git repódban:**
   ```bash
   git checkout -b feature/ui-simplify
   git add src/featureManifest.ts src/utils/uiPrefs.ts src/components/ui/SharedPrimitives.tsx tests/ui_feature_manifest.test.ts
   git commit -m "feat(ui): add feature manifest safeguard, route migration and shared UI primitives"

   git add src/components/AutonomyModeSelector.tsx src/components/AutonomyCenterView.tsx src/components/ModulesPage.tsx src/components/OverviewDashboard.tsx
   git commit -m "feat(ui): redesign Ma dashboard, unified autonomy selector and module visibility page"

   git add src/components/SettingsView.tsx src/components/SwarmChatView.tsx src/components/CommandPalette.tsx src/components/ModelsRouterView.tsx src/components/McpSkillsView.tsx src/components/OrgAgentsView.tsx src/components/WorkbenchView.tsx src/components/EcosystemView.tsx src/components/MemoryDreamingView.tsx src/components/SystemOpsView.tsx src/components/EcosystemBlueprintsLabPanel.tsx src/App.tsx
   git commit -m "feat(ui): simplify navigation into 7 menus, inline chat action cards and mobile bottom bar"

   git add src/locales/ tests/ui_components.test.ts AUDIT.md README.md
   git commit -m "docs(ui): sync 11 locales, add UI component tests and update AUDIT/README"
   git push -u origin feature/ui-simplify
   ```

8. **Batch 01 (`feature/batch-01`) külön commitok létrehozása a saját git repódban:**
   ```bash
   git checkout -b feature/batch-01
   git add FEATURES.md shared/types.ts config/module-catalog.json server/state/sqliteWal.ts server/state/store.ts
   git commit -m "feat(platform): add FEATURES.md registry, WAL maintenance and Batch 01 types"

   git add server/platform/ server/routes/platformRouter.ts server/routes/api.ts server/security/auth.ts scripts/novaswarm-cli.ts
   git commit -m "feat(platform): implement plugin store, DAG, job queue, quotas, cache, migrations, event bus, doctor and scoped OpenAPI tokens"

   git add src/utils/uiPrefs.ts src/utils/offlineQueue.ts src/data/changelog.ts src/index.css src/featureManifest.ts src/components/PlatformFoundationsPanel.tsx src/components/OverviewDashboard.tsx src/components/SettingsView.tsx src/components/SystemOpsView.tsx src/components/ModulesPage.tsx src/components/PWAControls.tsx src/App.tsx src/locales/
   git commit -m "feat(ux): add Ma card reorder, tour, what's new, accessibility scales, offline queue and 11-locale sync"

   git add tests/batch_01_platform_and_ui.test.ts AUDIT.md README.md FEATURES.md
   git commit -m "test(batch-01): add Batch 01 platform/UI regression tests and update docs"
   git push -u origin feature/batch-01
   ```

7. **Külön `feature/ui-simplify` branch és több-commitos mentés a saját git repódban:**
   ```bash
   git checkout -b feature/ui-simplify
   git add src/featureManifest.ts src/utils/uiPrefs.ts src/components/ui/SharedPrimitives.tsx tests/ui_feature_manifest.test.ts
   git commit -m "feat(ui): add feature manifest safeguard, route migration and shared UI primitives"

   git add src/components/AutonomyModeSelector.tsx src/components/AutonomyCenterView.tsx src/components/ModulesPage.tsx src/components/OverviewDashboard.tsx
   git commit -m "feat(ui): redesign Ma dashboard, unified autonomy selector and module visibility page"

   git add src/components/SettingsView.tsx src/components/SwarmChatView.tsx src/components/CommandPalette.tsx src/components/ModelsRouterView.tsx src/components/McpSkillsView.tsx src/components/OrgAgentsView.tsx src/components/WorkbenchView.tsx src/components/EcosystemView.tsx src/components/MemoryDreamingView.tsx src/components/SystemOpsView.tsx src/components/EcosystemBlueprintsLabPanel.tsx src/App.tsx
   git commit -m "feat(ui): simplify navigation into 7 menus, inline chat action cards and mobile bottom bar"

   git add src/locales/ tests/ui_components.test.ts AUDIT.md README.md
   git commit -m "docs(ui): sync 11 locales, add UI component tests and update AUDIT/README"
   git push -u origin feature/ui-simplify
   ```

8. **Batch 01 (`feature/batch-01`) külön commitok létrehozása a saját git repódban:**
   ```bash
   git checkout -b feature/batch-01
   git add FEATURES.md shared/types.ts config/module-catalog.json server/state/sqliteWal.ts server/state/store.ts
   git commit -m "feat(platform): add FEATURES.md registry, WAL maintenance and Batch 01 types"

   git add server/platform/ server/routes/platformRouter.ts server/routes/api.ts server/security/auth.ts scripts/novaswarm-cli.ts
   git commit -m "feat(platform): implement plugin store, DAG, job queue, quotas, cache, migrations, event bus, doctor and scoped OpenAPI tokens"

   git add src/utils/uiPrefs.ts src/utils/offlineQueue.ts src/data/changelog.ts src/index.css src/featureManifest.ts src/components/PlatformFoundationsPanel.tsx src/components/OverviewDashboard.tsx src/components/SettingsView.tsx src/components/SystemOpsView.tsx src/components/ModulesPage.tsx src/components/PWAControls.tsx src/App.tsx src/locales/
   git commit -m "feat(ux): add Ma card reorder, tour, what's new, accessibility scales, offline queue and 11-locale sync"

   git add tests/batch_01_platform_and_ui.test.ts AUDIT.md README.md FEATURES.md
   git commit -m "test(batch-01): add Batch 01 platform/UI regression tests and update docs"
   git push -u origin feature/batch-01
   ```

9. **Batch 02 (`feature/batch-02`) külön commitok létrehozása a saját git repódban:**
   ```bash
   git checkout -b feature/batch-02
   git add shared/types.ts server/state/store.ts server/rag/documents.ts
   git commit -m "feat(batch-02): add defensive security, Pi ops and knowledge hub types + DOCX extractor"

   git add server/security/defensiveSuite.ts server/routes/api.ts server/agents/tools.ts server/power/universalSuite.ts
   git commit -m "feat(security): implement Batch 02 defensive security suite F081-F090"

   git add server/infra/piOpsSuite.ts server/memory/knowledgeSuite.ts server/routes/piOpsSecurityRouter.ts scripts/novaswarm-cli.ts
   git commit -m "feat(pi,memory): implement Batch 02 Pi operations F071-F080 and knowledge hub F011-F020"

   git add src/components/SecurityDefensePanel.tsx src/components/PiOpsPanel.tsx src/components/KnowledgeHubPanel.tsx \
     src/components/AutonomyCenterView.tsx src/components/SystemOpsView.tsx src/components/MemoryDreamingView.tsx \
     src/components/SettingsView.tsx src/App.tsx src/featureManifest.ts src/locales/
   git commit -m "feat(ui,i18n): add Batch 02 panels, settings wiring and 11-locale translations"

   git add tests/batch_02_security_pi_memory.test.ts FEATURES.md AUDIT.md README.md
   git commit -m "test(batch-02): add Batch 02 tests and update FEATURES, AUDIT and README"
   git push -u origin feature/batch-02
   ```

10. **Batch 03 (`feature/batch-03`) külön commitok létrehozása a saját git repódban:**
    ```bash
    git checkout -b feature/batch-03
    git add shared/types.ts server/state/store.ts server/providers/router.ts
    git commit -m "feat(batch-03): add model intelligence, agent planning and automation studio types, store and router Ollama helpers"

    git add server/providers/modelIntelligenceSuite.ts server/agents/agentIntelligenceSuite.ts server/automation/automationStudioSuite.ts
    git commit -m "feat(batch-03): implement Batch 03 model intelligence F021-F030, agent planning F001-F010 and automation studio F051-F060"

    git add server/routes/agentAutomationRouter.ts server/routes/api.ts server.ts scripts/novaswarm-cli.ts
    git commit -m "feat(batch-03): wire agentAutomationRouter, signed webhooks and CLI commands"

    git add src/components/ModelIntelligencePanel.tsx src/components/AgentIntelligencePanel.tsx src/components/AutomationStudioPanel.tsx \
      src/components/ModelsRouterView.tsx src/components/OrgAgentsView.tsx src/components/EcosystemView.tsx \
      src/components/SettingsView.tsx src/App.tsx src/featureManifest.ts src/locales/
    git commit -m "feat(ui,i18n): add Batch 03 panels, feature manifest entries and 11-locale translations"

    git add tests/batch_03_models_agents_automations.test.ts FEATURES.md AUDIT.md README.md
    git commit -m "test(batch-03): add Batch 03 regression tests and update FEATURES, AUDIT and README"
    git push -u origin feature/batch-03
    ```

11. **Batch 04 (`feature/batch-04`) külön commitok létrehozása a saját git repódban:**
    ```bash
    git checkout -b feature/batch-04
    git add shared/types.ts server/state/store.ts server/platform/pluginManager.ts server/channels/connectors.ts
    git commit -m "feat(batch-04): add Smart Home, Network Diagnostics, Communication Hub and Matrix types & store"

    git add server/integrations/smartHomeStudioSuite.ts server/network/networkDiagnosticsSuite.ts server/channels/communicationHubSuite.ts
    git commit -m "feat(batch-04): implement Smart Home F041-F050, Network F031-F040 and Comms Hub F091-F100"

    git add server/routes/smarthomeNetworkCommsRouter.ts server/routes/api.ts server/telegram/bot.ts scripts/novaswarm-cli.ts
    git commit -m "feat(batch-04): mount smarthomeNetworkCommsRouter, router_block Telegram approval and CLI commands"

    git add src/components/SmartHomeStudioPanel.tsx src/components/NetworkDevicesStudioPanel.tsx src/components/CommunicationHubPanel.tsx \
      src/components/EcosystemView.tsx src/components/AutonomyCenterView.tsx src/components/McpSkillsView.tsx \
      src/featureManifest.ts src/locales/
    git commit -m "feat(ui,i18n): add Batch 04 UI panels, feature manifest entries and 11-locale translations"

    git add tests/batch_04_smarthome_network_comms.test.ts FEATURES.md AUDIT.md README.md
    git commit -m "test(batch-04): add Batch 04 regression tests and update FEATURES, AUDIT and README"
    git push -u origin feature/batch-04
    ```

12. **Batch 05 (`feature/batch-05`) külön commitok létrehozása a saját git repódban:**
    ```bash
    git checkout -b feature/batch-05
    git add shared/types.ts server/state/store.ts server/platform/pluginManager.ts
    git commit -m "feat(batch-05): add DevTools, Agenda GTD and Personal Finance types, store and flags"

    git add server/devtools/devToolsSuite.ts server/productivity/agendaSuite.ts server/finance/personalFinanceSuite.ts
    git commit -m "feat(batch-05): implement DevTools F061-F070, Agenda GTD F101-F110 and Local Finance F111-F120"

    git add server/routes/devToolsAgendaFinanceRouter.ts server/routes/api.ts server/telegram/bot.ts scripts/novaswarm-cli.ts
    git commit -m "feat(batch-05): mount devToolsAgendaFinanceRouter, financeCloudAiAllowed tamper guard, Telegram quick capture and CLI"

    git add src/components/DevToolsStudioPanel.tsx src/components/AgendaProductivityPanel.tsx src/components/PersonalFinancePanel.tsx \
      src/components/WorkbenchView.tsx src/components/EcosystemView.tsx src/components/SettingsView.tsx \
      src/featureManifest.ts src/locales/
    git commit -m "feat(ui,i18n): add Batch 05 panels, manifest entries (187) and 11-locale translations"

    git add tests/batch_05_devtools_agenda_finance.test.ts FEATURES.md AUDIT.md README.md
    git commit -m "test(batch-05): add Batch 05 tests and update FEATURES, AUDIT and README"
    git push -u origin feature/batch-05
    ```

13. **Batch 06 (`feature/batch-06`) külön commitok létrehozása a saját git repódban:**
    ```bash
    git checkout -b feature/batch-06
    git add shared/types.ts server/state/store.ts server/platform/pluginManager.ts server/providers/router.ts
    git commit -m "feat(batch-06): add health/learning/media types, store, Pi vision flag and describeImageWithVisionRouter"

    git add server/wellness/healthLifestyleSuite.ts server/learning/learningContentSuite.ts server/media/mediaCreativeSuite.ts
    git commit -m "feat(batch-06): implement Wellness F121-F130, Learning F131-F140 and Media Creative F141-F150"

    git add server/routes/learningHealthMediaRouter.ts server/routes/api.ts scripts/novaswarm-cli.ts
    git commit -m "feat(batch-06): mount learningHealthMediaRouter, healthCloudAiAllowed tamper guard and CLI commands"

    git add src/components/HealthLifestylePanel.tsx src/components/LearningContentPanel.tsx src/components/MediaCreativePanel.tsx \
      src/components/EcosystemView.tsx src/components/WorkbenchView.tsx src/featureManifest.ts src/locales/
    git commit -m "feat(ui,i18n): add Batch 06 panels, 217 manifest entries and 11-locale translations"

    git add tests/batch_06_health_learning_media.test.ts FEATURES.md AUDIT.md README.md
    git commit -m "test(batch-06): add Batch 06 tests and update FEATURES, AUDIT and README"
    git push -u origin feature/batch-06
    ```

14. **Batch 07 (`feature/batch-07`) külön commitok létrehozása a saját git repódban:**
    ```bash
    git checkout -b feature/batch-07
    git add shared/types.ts server/state/store.ts server/platform/pluginManager.ts
    git commit -m "feat(batch-07): add travel, family and business/NovaRent types, store and flags"

    git add server/travel/travelLocalSuite.ts server/family/familyHomeSuite.ts server/business/businessSuite.ts
    git commit -m "feat(batch-07): implement Travel F151-F160, Family F161-F170 and Business/NovaRent F171-F180"

    git add server/routes/travelFamilyBusinessRouter.ts server/routes/api.ts scripts/novaswarm-cli.ts
    git commit -m "feat(batch-07): mount travelFamilyBusinessRouter, family/robots tamper guards and CLI commands"

    git add src/components/TravelLocalPanel.tsx src/components/FamilyHomePanel.tsx src/components/BusinessSuitePanel.tsx \
      src/components/EcosystemView.tsx src/featureManifest.ts src/locales/
    git commit -m "feat(ui,i18n): add Batch 07 panels, 267 manifest entries and 11-locale translations"

    git add tests/batch_07_travel_family_business.test.ts FEATURES.md AUDIT.md README.md
    git commit -m "test(batch-07): add Batch 07 tests and update FEATURES, AUDIT and README"
    git push -u origin feature/batch-07
    ```

15. **Batch 08 (`feature/batch-08`) külön commitok létrehozása a saját git repódban:**
    ```bash
    git checkout -b feature/batch-08
    git add shared/types.ts server/state/store.ts server/platform/pluginManager.ts
    git commit -m "feat(batch-08): add Data Analytics, Office Documents and Integrations Hub types, store & flags"

    git add server/data/dataAnalyticsSuite.ts server/office/documentOfficeSuite.ts server/integrations/externalIntegrationsSuite.ts
    git commit -m "feat(batch-08): implement Data F181-F190, Office F191-F200 and Integrations Hub F221-F230"

    git add server/routes/dataDocsTestingRouter.ts server/routes/api.ts scripts/novaswarm-cli.ts
    git commit -m "feat(batch-08): mount dataDocsTestingRouter, read-only/write tamper guards & CLI commands"

    git add src/components/DataAnalyticsPanel.tsx src/components/DocumentOfficePanel.tsx src/components/IntegrationsHubPanel.tsx \
      src/components/WorkbenchView.tsx src/components/EcosystemView.tsx src/components/OverviewDashboard.tsx src/featureManifest.ts src/locales/
    git commit -m "feat(ui,i18n): add Batch 08 UI studios, Today KPI strip, manifest entries & 11-locale sync"

    git add tests/batch_08_data_office_integrations.test.ts FEATURES.md AUDIT.md README.md
    git commit -m "test(batch-08): add Batch 08 tests and update FEATURES, AUDIT and README"
    git push -u origin feature/batch-08
    ```

16. **Batch 09 (`feature/batch-09`) külön commitok létrehozása a saját git repódban:**
    ```bash
    git checkout -b feature/batch-09
    git add shared/types.ts server/state/store.ts server/platform/pluginManager.ts
    git commit -m "feat(batch-09): add Agent Roles, Privacy Compliance and Advanced Autonomy types, store & flags"

    git add server/agents/agentRolesCollabSuite.ts server/security/privacyComplianceSuite.ts server/agents/advancedAutonomyLearningSuite.ts
    git commit -m "feat(batch-09): implement Roles F231-F240, Privacy F241-F250 and Advanced Autonomy F251-F260"

    git add server/routes/autonomyCollabRouter.ts server/routes/api.ts server/security/autonomyProfile.ts scripts/novaswarm-cli.ts
    git commit -m "feat(batch-09): mount autonomyCollabRouter, privacy/risk tamper guards and CLI commands"

    git add src/components/AgentRolesCollabPanel.tsx src/components/PrivacyCompliancePanel.tsx src/components/AdvancedAutonomyPanel.tsx \
      src/components/OrgAgentsView.tsx src/components/AutonomyCenterView.tsx src/featureManifest.ts src/locales/
    git commit -m "feat(ui,i18n): add Batch 09 panels, 327 manifest entries and 11-locale translations"

    git add tests/batch_09_roles_privacy_autonomy.test.ts FEATURES.md AUDIT.md README.md
    git commit -m "test(batch-09): add Batch 09 tests and update FEATURES, AUDIT and README"
    git push -u origin feature/batch-09
    ```

17. **Batch 10 (`feature/batch-10`) külön commitok létrehozása a saját git repódban (300/300 teljesség):**
    ```bash
    git checkout -b feature/batch-10
    git add shared/types.ts server/state/store.ts server/platform/pluginManager.ts server/security/autonomyProfile.ts
    git commit -m "feat(batch-10): add Voice, FileShare and QA types, store persistence and tamper flags"

    git add server/voice/voiceSpeechSuite.ts server/fileshare/fileShareSuite.ts server/qa/testingQualitySuite.ts
    git commit -m "feat(batch-10): implement Voice F261-F270, FileShare F271-F280 and QA Suite F291-F300"

    git add server/routes/voiceFilesIntegrationsRouter.ts server/routes/api.ts scripts/novaswarm-cli.ts
    git commit -m "feat(batch-10): mount voiceFilesIntegrationsRouter, passworded expiring share routes and CLI commands"

    git add src/components/VoiceSpeechPanel.tsx src/components/FileShareHubPanel.tsx src/components/TestingQualityPanel.tsx \
      src/components/EcosystemView.tsx src/components/SystemOpsView.tsx src/featureManifest.ts src/locales/
    git commit -m "feat(ui,i18n): add Batch 10 panels, 357 manifest entries and 11-locale sync"

    git add tests/batch_10_voice_fileshare_qa.test.ts FEATURES.md AUDIT.md README.md
    git commit -m "test(batch-10): reach 300/300 features with Batch 10 tests, docs and QA verification"
    git push -u origin feature/batch-10
    ```


## Megerősítés, takarítás és új menüszerkezet (Audit összefoglaló)

- **Központi biztonságos HTTP (`server/security/safeFetch.ts`)**: minden közvetlen `fetch(` hívás (18 fájl, ~41 hívási pont) migrálva `public` / `lan` / `fixed-host` profilokra. Tiltott sémák, userinfo (`@`), loopback, link-local, felhő metaadat (`169.254.169.254`, `fd00:ec2::254`), decimális/hex/oktális/IPv6-mapped IP-trükkök, vezérlősík-önelérés, DNS-rebinding és jogosultsági fejléc-szivárgás átirányításkor blokkolva. Statikus őr: `tests/safe_fetch.test.ts`.
- **TikTok Kvíz Stúdió eltávolítva**: `server/quiz/`, `server/routes/quizRouter.ts`, `src/components/QuizStudioPanel.tsx`, `public/quiz-overlay.html`, `tests/quiz_studio.test.ts`, `quiz.tiktokStudio` flag, `--with-quiz-studio` és `quiz-streamer` CLI teljesen törölve. A `learning-note-quiz` („Kvíz a saját jegyzetekből”) változatlanul megmaradt.
- **Felhasználói szövegek takarítása**: 337 `FEATURE_MANIFEST` bejegyzésből az összes `F001–F300`, `Batch`, `Singularity`, `Apex`, `Universe`, `Omni` jelölés átkerült a belső `devRef` mezőbe (`docs/feature-map.md`, őr: `tests/ui_no_dev_markers.test.ts`).
- **Funkció-audit**: mind a 300 F-azonosító (`F001–F300`) nyilvántartva és hivatkozva a `FEATURES.md`-ben, minden `FEATURE_MANIFEST` komponensfájl létezik a lemezen (`tests/features_audit.test.ts`). Hardver- és külső szolgáltatás-függő funkciók (UPS/NUT, SNMP, ébresztőszó, STT, OCR, Zigbee/Z-Wave, MQTT, Home Assistant, Plex/Jellyfin, Pi-hole, Immich/Paperless, naptár/levelezés, Web Push, külső mentés) adapter + mockolt teszttel ellenőrizve; éles hardveren nem ellenőrizhetők ebben a konténerben.
- **Új navigáció**: `src/components/AppDrawer.tsx` (teljes fa, kereső, Kedvencek, Legutóbb használtak, rögzítés, jóváhagyás-számláló, vészleállítás) + `src/components/BottomNavBar.tsx` (5 elem, ≥52 px érintési cél, safe-area, billentyűzet-elrejtés). Teszt: `tests/nav_drawer_bottom_bar.test.ts`.
- **Beállítás-leltár (`docs/settings-inventory.md`)**: **249** kulcs besorolva: **Alap = 6** (98%-os csökkenés a fő nézetben), **Haladó = 222**, **Szakértő = 21** (`novaswarm config list|get|set`). Teszt: `tests/settings_inventory.test.ts`.
- **Git megjegyzés**: a futtató konténerben nincs `.git` könyvtár, ezért `feature/menu-and-hardening` branch/commit/PR lokálisan nem hozható létre.
