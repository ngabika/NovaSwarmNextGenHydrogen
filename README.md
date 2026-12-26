# NovaSwarm 0.9.0

Chatbot + Telegram + MCP + tartós memória + biztonsági alapok (1. fázis).
Nulla függőség, Node 22+ (`node:sqlite`).

- Webes chat: `http://<pi>:3000/` — első belépéskor web jelszót kell
  beállítani (helyi hálózatról); addig a chat és a beállítások zárva
  vannak (fail-closed). Utána jelszóval vagy API tokennel (Bearer) megy.
- Telegram bot ugyanazzal a chatbottal, csak a beállított chatről
  (chatId nélkül senkitől nem fogad üzenetet).
- Közös tartós beszélgetési kontextus web + Telegram között (SQLite,
  `data/novaswarm.db`), kereshető memória: `jegyezd meg: …`,
  `mire emlékszel?`, `memória keresés: …`, `felejtsd el #id`.
  Csak az mentődik memóriába, amit így kérsz (vagy a modell
  `save_memory` eszközzel, visszaigazolással).
- Deterministic parancsok modellhívás nélkül: `státusz` / `/status`,
  `/help`, `/lockdown`, `/unlock`.
- LOCKDOWN (emergency stop): web gomb + Telegram `/lockdown`; chat és
  eszközök leállnak, újraindítás után is megmarad, `/unlock` oldja.
- Biztonság: append-only hash-lánc audit log (`data/audit.jsonl`,
  tartalom és titok nélkül), titkosított vault a kulcsoknak
  (AES-256-GCM, `data/vault.key` + `config.json` mode 600; régi plain
  kulcs automatikusan migrál), kulcs jelszó/token sosem olvasható vissza.
  Külső tartalom (eszközkimenet, MCP, memória) adat, nem utasítás.
- Költés: napi $50 cap (becslés a szolgáltatói usage alapján),
  elérésekor őszinte elutasítás; `státusz` mutatja.
- Beállítások: teljes root hozzáférés igen/nem (alap KI), API kulcs
  (Bedrock és Gemini), MCP szerver hozzáadása/törlése (név + parancs),
  web jelszó, API token generálása (csak egyszer látszik).
- MCP: stdio szerverek eszközeit a modell hívhatja chatben és
  Telegramon, a szolgáltatás saját felhasználójával, nem rootként.

Indítás: `node server.js` (Node 22+).
