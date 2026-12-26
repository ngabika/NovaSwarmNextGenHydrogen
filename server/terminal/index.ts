// Terminál (spec 9.): node-pty (ha települ) vagy őszintén jelölt
// script(1) fallback, több session, host kapu (rootAccess) mögött,
// audit napló parancssoronként, WebSocket /api/terminal/ws (ws csomag).
export {
  probePty,
  terminalMode,
  hostGateOpen,
  listTerminalSessions,
  createTerminalSession,
  writeTerminal,
  resizeTerminal,
  killTerminal,
  killAllTerminals,
  handleTerminalUpgrade,
  wsAcceptKey,
  wsEncodeFrame,
  wsDecodeFrames,
} from "../providers/phase4b.js";
