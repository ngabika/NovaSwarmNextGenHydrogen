/**
 * Tools layer entry point. Isolated code execution is only available through
 * the strict sandbox (bubblewrap/Docker, fail-closed); there is deliberately
 * no unsandboxed fallback exported here.
 */
export { runStrictJsSandbox } from '../sandbox/supervisorSandbox';
