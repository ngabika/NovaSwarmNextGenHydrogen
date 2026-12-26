// Önmódosítás: tiltott zónák, kulcsminta-blokk, git snapshot/rollback.
export { FORBIDDEN_ZONES, forbiddenZone, SENSITIVE_CORE, SECRET_PATTERNS,
  scanSecrets, selfModify, rollbackTo, sandboxDryRun }
  from "../memory/phase4c.js";
