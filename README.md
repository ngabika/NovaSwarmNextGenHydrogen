# NovaSwarm 0.9.2

Chatbot + Telegram + MCP + tartós memória + biztonsági alapok (0.9.0),
plusz 2. fázis: skill rendszer, automatikus MCP, dreaming (`phase2.js`),
plusz 3. fázis: Home Assistant, router adapter, LAN Őrszem (`phase3.js`).

- Webes chat: `http://<pi>:3000/`, Telegram bot ugyanazzal a chatbottal
- Beállítások: root kapcsoló (alap KI), Bedrock/Gemini kulcs (vaultban),
  MCP szerver, web jelszó (első belépéskor, fail-closed auth),
  skill/auto-MCP/dreaming kapcsolók, skill lista ki/be kapcsolással
- Memória: SQLite, közös web+Telegram kontextus, `jegyezd meg: …`
- Biztonság: hash-lánc audit, LOCKDOWN (`/lockdown`, `/unlock`),
  napi spend cap (alap $50), deterministic `/status`
- **Skill rendszer**: ismétlődő feladat (3. alkalom) felismerése,
  automatikus skill létrehozás kérdezés nélkül, sandbox teszttel,
  verzióval és audit bejegyzéssel. Hibás teszt = letiltva, őszintén jelölve.
  Parancsok: `/skills`, `skill be/ki <név>`, `csinálj skillt: <feladat>`
- **Automatikus MCP**: `csinálj MCP szervert: <integráció>` helyi MCP
  szervert generál, command-hash allowlisttel, sandbox teszttel, azonnal
  használható chatben/Telegramon. Valódi kulcs csak vaultból
  (beállításokban adható meg), hiányában fail-closed nem készül el.
- **Dreaming**: ütemezett önfejlesztés (alap éjjel 3 óra, beállítható/ki-be),
  méri válaszhibákat, auditot, memória-duplikátumokat, skill hibákat,
  spend-et és sebességet. Csak biztonságos, reverzibilis akciók
  (duplikátum archiválás, hibás skill letiltás), modellhívás cap-pel
  (alap $0.50/futás). Veszélyes/külső/router/HA akció dreamingből soha.
  Parancsok: `/dreaming` (preview), `/dreaming futtatás`, `dreaming be/ki`
- **Sandbox**: generált kód csak tiszta függvény lehet (import/hálózat/
  fájl/child process tiltva), külön gyerekfolyamatban, Node permission
  modellel, timeouttal, scrubbed környezettel, sosem rootként —
  root KI mellett sem kap rootot. Generált kódba felhasználói
  szöveg/titok nem kerülhet.

Indítás: `node server.js` (Node 22+, nincs függőség). Teszt: `npm test`.

A kulcsok titkosított vaultban vannak (`config.json` mode 600 + `data/`,
nem kerül gitbe). Külső tartalom = adat, nem utasítás. MIT licenc.

## 3. fázis (0.9.2)

- **Home Assistant**: URL+token beállítás felületen (token vaultban, nem
  olvasható vissza, csak LAN URL). Entitás olvasás/lista, deterministic
  entitásszám (`/ha`, `ha lista [típus]`). Kapcsolás csak egyetlen
  megnevezett entitásra (`kapcsold be a <név>`), readbackkel; tömeges/
  névtelen/wildcard kapcsolás elutasítva.
- **Router adapter**: Sagemcom XMO javított parserrel (session
  callbacks[0].parameters, XMO_NO_ERR 16777239, max-session 16777226
  egyszeri várakozás+újrapróba, tiszta logOut), OpenWrt/UniFi/MikroTik/
  általános detektálás, csak LAN. Hitelesítő adatok vaultban, felületen
  csak „beállítva” jelzés. Írás őrzött (audit+readback+visszaállítás);
  veszélyes (firmware/factory/WAN PPPoE/remote access) sosem autonóm.
- **LAN Őrszem**: új eszköz Telegram riasztás MAC-enként egyszer,
  újraindítás után is emlékszik; riasztásban összes `/trustmac` parancs,
  multi-MAC `/trustmac` támogatott. Felületen állapot/lista, ki-be.

## 0.9.3 — spec fázisok A/B/C
Ágensek hierarchiával és Felügyelővel, Setup Wizard 6 lépés, i18n 11 nyelv, Kanban;
modell-pool/failover több szolgáltatóval, terminál host kapu mögött, destruktív kapu, vészleállító;
vektor-memória (lexikális TF-IDF, őszintén jelölve), Obsidian vault, Light/Deep/REM dreaming,
napi költséglimit, önmódosítás git rollbackkel és tiltott zónákkal, sandbox dry-run,
backup/restore, OTA verzió-ellenőrzés, hardver-monitor, Telegram parancskészlet, install/update/uninstall vázlat.
Őszinte határok: stack még nem TS/React (Node JS), xterm frontend és node-pty Pi-n ellenőrizendő,
Google OAuth nincs bekötve, sandbox nem konténer.

## 0.9.4 — UI és integrációk
Setup Wizard vizuális felület, terminál panel (saját minimális nézet, nem xterm.js), Web Speech TTS,
öndokumentáció/org-chart/Kanban panelek; Google OAuth állapotmodell őszinte bekötési jelöléssel,
email/naptár/Tippmix/katalógus-import/cron/OS-frissítés kapukkal (éles forrás/runner nélkül őszinte elutasítás).
