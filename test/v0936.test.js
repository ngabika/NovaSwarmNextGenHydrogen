// 0.9.38: minden engedélyezett ingyenes Google API bekötése MCP-be.
import test from "node:test"; import assert from "node:assert/strict";
import * as srv from "../dist/server/index.js";
import { GOOGLE_SERVICES, GOOGLE_EXTRA_SERVICES, ALL_GOOGLE_SCOPES, buildGoogleAuthUrl } from "../dist/server/system/phase5b.js";
import { GOOGLE_MCP_TOOLS, googleMcpStatusText, callGoogleMcpTool, ensureGoogleMcpEntry } from "../dist/server/system/googleMcp.js";
test("verzió 0.9.40", () => assert.equal(srv.VERSION, "0.9.40"));
test("22 OAuth szolgáltatás, scope-ok egyediek", () => {
  assert.equal(Object.keys(GOOGLE_SERVICES).length, 22);
  for (const k of ["youtube","youtubeAnalytics","driveActivity","chat","meet","analytics","searchConsole","books","photosPicker","workspaceEvents","classroom","blogger"])
    assert.ok(GOOGLE_SERVICES[k], k);
  assert.ok(ALL_GOOGLE_SCOPES.length >= 24);
  const u = buildGoogleAuthUrl({ clientId: "x", redirectUri: "http://localhost:3000/api/phase5b/google/callback" });
  assert.equal(u.ok, true); assert.match(u.url, /youtube\.readonly/); assert.match(u.url, /classroom\.courses\.readonly/);
});
test("33 MCP eszköz, extra szolgáltatások őszinte státusszal", () => {
  assert.equal(GOOGLE_MCP_TOOLS.length, 33);
  assert.equal(GOOGLE_EXTRA_SERVICES.length, 4);
  const cfg = { mcpServers: [] }; ensureGoogleMcpEntry(cfg);
  const t = googleMcpStatusText(cfg);
  assert.match(t, /33 eszköz/); assert.match(t, /0\/22/); assert.match(t, /Gemini API: api_key_required/);
});
test("új eszköz token nélkül őszintén gated", async () => {
  const cfg = { mcpServers: [] }; ensureGoogleMcpEntry(cfg);
  const r = await callGoogleMcpTool("youtube_channel", {}, { cfg });
  assert.match(r, /nincs bekötve/);
});
