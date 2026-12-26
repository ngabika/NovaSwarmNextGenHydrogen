// Telegram parancsfeldolgozó (phase4c); a long-polling hurok a
// server/index.ts-ben él (közös handleMessage belépő web+Telegram).
export { parseTelegramCommand, handleTelegramCommand }
  from "../memory/phase4c.js";
