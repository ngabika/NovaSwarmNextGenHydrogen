# NovaSwarm 0.8.1

Sima chatbot, semmi más.

- Webes chat: `http://<pi>:3000/`
- Telegram bot ugyanazzal a chatbottal
- Beállítások csak: teljes root hozzáférés igen/nem, API kulcs hozzáadása (Bedrock és Gemini), MCP szerver hozzáadása/törlése (név + parancs)
- MCP: stdio szerverek eszközeit a modell hívhatja chatben és Telegramon. Csak a beállításokban hozzáadott szerver indul el, a szolgáltatás saját felhasználójával, nem rootként; a root kapcsoló továbbra is csak a shell-parancsot engedi/tiltja

Indítás: `node server.js` (Node 18+, nincs függőség).

A kulcsok és a root kapcsoló a `config.json` fájlban vannak (mode 600, nem kerül gitbe).
Root kikapcsolva: a chatbot csak beszél. Bekapcsolva: a modell shell-parancsot
futtathat rootként a Pi-n. Alapértelmezés: KI.
