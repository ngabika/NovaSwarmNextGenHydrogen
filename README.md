# NovaSwarm 0.9.1

Chatbot + Telegram + MCP + tartós memória + biztonsági alapok (0.9.0),
plusz 2. fázis: skill rendszer, automatikus MCP, dreaming (`phase2.js`).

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
