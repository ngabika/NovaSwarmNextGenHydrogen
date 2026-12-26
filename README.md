# NovaSwarm 0.8.0

Sima chatbot, semmi más.

- Webes chat: `http://<pi>:3000/`
- Telegram bot ugyanazzal a chatbottal
- Beállítások csak: teljes root hozzáférés igen/nem, API kulcs hozzáadása (Bedrock és Gemini)

Indítás: `node server.js` (Node 18+, nincs függőség).

A kulcsok és a root kapcsoló a `config.json` fájlban vannak (mode 600, nem kerül gitbe).
Root kikapcsolva: a chatbot csak beszél. Bekapcsolva: a modell shell-parancsot
futtathat rootként a Pi-n. Alapértelmezés: KI.
