// 0.9.38a: hardening tiszta függvények (setup-kód, Host/Origin, fejlécek,
// healthz minimalizálás, belépés-fékezés). Bekötés még nincs, csak logika.
import test from "node:test"; import assert from "node:assert/strict";
import {
  SETUP_CODE_TTL_MS, SETUP_CODE_MAX_ATTEMPTS, generateSetupCode,
  verifySetupCode, isSetupCodeActive, normalizeHost, parseAllowedHosts,
  isHostAllowed, hostAllowlistFromEnv, isStateChangingMethod, checkOrigin,
  securityHeaders, healthzPayload, createLoginThrottleStore,
  loginThrottleCheck, loginThrottleFail, loginThrottleSuccess,
  pruneLoginThrottle,
} from "../dist/server/system/hardening.js";

const T0 = 1_700_000_000_000;

test("setup-kód: formátum, hash tárolás, egyszeri használat", () => {
  const { code, state } = generateSetupCode(T0);
  assert.match(code, /^[0-9A-F]{4}(-[0-9A-F]{4}){4}$/);
  assert.equal(state.expiresAt, T0 + SETUP_CODE_TTL_MS);
  assert.equal(SETUP_CODE_TTL_MS, 15 * 60_000);
  assert.ok(!JSON.stringify(state).includes(code.replace(/-/g, "")));
  assert.equal(isSetupCodeActive(state, T0), true);
  // Kötőjel/szóköz/kisbetű tolerált.
  const ok = verifySetupCode(state, code.toLowerCase().replace(/-/g, " "), T0 + 1000);
  assert.equal(ok.ok, true); assert.equal(ok.reason, "ok");
  assert.equal(ok.state.used, true);
  const again = verifySetupCode(ok.state, code, T0 + 2000);
  assert.equal(again.ok, false); assert.equal(again.reason, "used");
  // Az eredeti állapot nem módosult (tiszta függvény).
  assert.equal(state.used, false); assert.equal(state.attempts, 0);
});

test("setup-kód: lejárat és próbálkozás-fék", () => {
  const { code, state } = generateSetupCode(T0);
  assert.equal(verifySetupCode(state, code, T0 + SETUP_CODE_TTL_MS).reason, "expired");
  assert.equal(verifySetupCode(null, code, T0).reason, "no_code");
  let s = state;
  for (let i = 0; i < SETUP_CODE_MAX_ATTEMPTS; i++) {
    const r = verifySetupCode(s, "0000-0000-0000-0000-0000", T0);
    assert.equal(r.ok, false); assert.equal(r.reason, "mismatch");
    s = r.state;
  }
  assert.equal(s.attempts, SETUP_CODE_MAX_ATTEMPTS);
  assert.equal(isSetupCodeActive(s, T0), false);
  // Fék után a jó kód sem megy át.
  assert.equal(verifySetupCode(s, code, T0).reason, "locked");
});

test("host allowlist: loopback, RFC1918, *.local", () => {
  for (const h of ["localhost", "localhost:3000", "app.localhost",
    "127.0.0.1", "127.1.2.3:8080", "[::1]", "[::1]:3000",
    "10.0.0.5", "172.16.0.1", "172.31.255.254", "192.168.1.138:3000",
    "raspberrypi.local", "nas.home.local.", "[fd00::1]", "[::ffff:192.168.1.2]"])
    assert.equal(isHostAllowed(h), true, h);
  for (const h of ["example.com", "8.8.8.8", "172.32.0.1", "172.15.0.1",
    "192.169.1.1", "11.0.0.1", "0.0.0.0", "100.84.36.126", "evil.local.evil.com",
    "local", "raspberrypi", "", null, undefined, "a b.local",
    "user@192.168.1.1", "192.168.1.1/path", "2130706433", "0x7f000001",
    "127.1", "0177.0.0.1", "256.168.1.1", "[fe80::1]", "::1"])
    assert.equal(isHostAllowed(h), false, String(h));
});

test("host allowlist: APP_URL és NOVASWARM_ALLOWED_HOSTS", () => {
  const opts = { appUrl: "https://novaswarm.example.com:8443/app",
    allowedHosts: "tavoli.example.org, *.tunnel.example.net, 100.64.0.0/10" };
  assert.equal(isHostAllowed("novaswarm.example.com", opts), true);
  assert.equal(isHostAllowed("novaswarm.example.com:3000", opts), true);
  assert.equal(isHostAllowed("other.example.com", opts), false);
  assert.equal(isHostAllowed("tavoli.example.org:3000", opts), true);
  assert.equal(isHostAllowed("abc.tunnel.example.net", opts), true);
  assert.equal(isHostAllowed("tunnel.example.net", opts), false);
  assert.equal(isHostAllowed("100.84.36.126", opts), true);
  assert.equal(isHostAllowed("100.128.0.1", opts), false);
  assert.equal(isHostAllowed("example.com", { appUrl: "nem-url" }), false);
  assert.deepEqual(parseAllowedHosts(" A.com , ,b.com "), ["a.com", "b.com"]);
  assert.deepEqual(parseAllowedHosts(null), []);
  const envOpts = hostAllowlistFromEnv(
    { APP_URL: "https://x.example.com", NOVASWARM_ALLOWED_HOSTS: "y.example.com" });
  assert.equal(isHostAllowed("x.example.com", envOpts), true);
  assert.equal(isHostAllowed("y.example.com", envOpts), true);
  assert.equal(normalizeHost("EXAMPLE.local:3000"), "example.local");
  assert.equal(normalizeHost("[::1]:3000"), "::1");
});

test("origin: csak állapotváltó metódusokra, same-origin kötelező", () => {
  assert.equal(isStateChangingMethod("post"), true);
  assert.equal(isStateChangingMethod("DELETE"), true);
  assert.equal(isStateChangingMethod("GET"), false);
  assert.deepEqual(checkOrigin({ method: "GET", host: "evil.com" }),
    { ok: true, reason: "safe_method" });
  const base = { method: "POST", host: "192.168.1.138:3000" };
  assert.equal(checkOrigin({ ...base, origin: "http://192.168.1.138:3000" }).ok, true);
  assert.equal(checkOrigin({ ...base, origin: "http://192.168.1.138:9999" }).reason,
    "origin_mismatch");
  assert.equal(checkOrigin({ ...base, origin: "http://evil.com" }).ok, false);
  assert.equal(checkOrigin({ ...base, origin: "http://192.168.1.99:3000" }).reason,
    "origin_mismatch");
  assert.equal(checkOrigin({ ...base, origin: "null" }).reason, "bad_origin");
  assert.equal(checkOrigin({ ...base, origin: "nem-url" }).reason, "bad_origin");
  assert.equal(checkOrigin({ method: "POST", host: "evil.com",
    origin: "http://evil.com" }).reason, "host_not_allowed");
  // Origin nélkül: alapból engedett (nem-böngésző), requireOrigin-nel tiltott.
  assert.deepEqual(checkOrigin(base), { ok: true, reason: "missing_origin" });
  assert.deepEqual(checkOrigin({ ...base, requireOrigin: true }),
    { ok: false, reason: "missing_origin" });
  // Referer fallback.
  assert.equal(checkOrigin({ ...base,
    referer: "http://192.168.1.138:3000/settings" }).ok, true);
});

test("biztonsági fejlécek CSP-vel, HSTS csak HTTPS-re", () => {
  const h = securityHeaders();
  assert.match(h["Content-Security-Policy"], /default-src 'self'/);
  assert.match(h["Content-Security-Policy"], /script-src 'self';/);
  assert.match(h["Content-Security-Policy"], /object-src 'none'/);
  assert.match(h["Content-Security-Policy"], /frame-ancestors 'none'/);
  assert.equal(h["X-Content-Type-Options"], "nosniff");
  assert.equal(h["X-Frame-Options"], "DENY");
  assert.equal(h["Referrer-Policy"], "no-referrer");
  assert.ok(!("Strict-Transport-Security" in h));
  assert.ok(!("Cache-Control" in h));
  const hs = securityHeaders({ https: true, noStore: true, legacyInlineScript: true });
  assert.match(hs["Strict-Transport-Security"], /max-age=31536000/);
  assert.equal(hs["Cache-Control"], "no-store");
  assert.match(hs["Content-Security-Policy"], /script-src 'self' 'unsafe-inline'/);
});

test("healthz: auth nélkül csak ok, részlet csak hitelesítve", () => {
  const pub = healthzPayload({ version: "0.9.38", uptimeSec: 123.9, lockdown: true });
  assert.equal(pub.status, 200);
  assert.deepEqual(pub.body, { ok: true });
  const priv = healthzPayload({ authenticated: true, version: "0.9.38",
    uptimeSec: 123.9, lockdown: true });
  assert.deepEqual(priv.body,
    { ok: true, version: "0.9.38", uptimeSec: 123, lockdown: true });
  const down = healthzPayload({ ready: false, version: "0.9.38" });
  assert.equal(down.status, 503);
  assert.deepEqual(down.body, { ok: false });
});

test("belépés-fékezés: zárolás, duplázódás, siker töröl", () => {
  const store = createLoginThrottleStore();
  assert.equal(loginThrottleCheck(store, "1.2.3.4", T0).allowed, true);
  for (let i = 1; i < 5; i++) {
    const r = loginThrottleFail(store, "1.2.3.4", T0 + i);
    assert.equal(r.locked, false); assert.equal(r.fails, i);
  }
  const locked = loginThrottleFail(store, "1.2.3.4", T0 + 5);
  assert.equal(locked.locked, true);
  assert.equal(locked.retryAfterMs, 5 * 60_000);
  const check = loginThrottleCheck(store, "1.2.3.4", T0 + 6);
  assert.equal(check.allowed, false);
  assert.ok(check.retryAfterMs > 0);
  // Más kulcsot nem érint.
  assert.equal(loginThrottleCheck(store, "5.6.7.8", T0 + 6).allowed, true);
  // Zárolás lejárta után újra lehet, második zárolás duplázódik.
  const t1 = T0 + 5 + 5 * 60_000 + 1;
  assert.equal(loginThrottleCheck(store, "1.2.3.4", t1).allowed, true);
  let r;
  for (let i = 0; i < 5; i++) r = loginThrottleFail(store, "1.2.3.4", t1 + i);
  assert.equal(r.locked, true);
  assert.equal(r.retryAfterMs, 10 * 60_000);
  loginThrottleSuccess(store, "1.2.3.4");
  assert.equal(store.size, 0);
  assert.equal(loginThrottleCheck(store, "1.2.3.4", t1).allowed, true);
});

test("belépés-fékezés: lejárat, prune, méretkorlát fail-closed", () => {
  const store = createLoginThrottleStore();
  loginThrottleFail(store, "a", T0);
  loginThrottleFail(store, "b", T0);
  assert.equal(store.size, 2);
  // Ablak (15 perc) után a bejegyzések elévülnek.
  assert.equal(pruneLoginThrottle(store, T0 + 16 * 60_000), 2);
  assert.equal(store.size, 0);
  // Régi hibák nem számítanak az ablak után.
  loginThrottleFail(store, "c", T0);
  const r = loginThrottleFail(store, "c", T0 + 16 * 60_000);
  assert.equal(r.fails, 1);
  // Méretkorlát: tele aktív bejegyzéssel új kulcs tiltott.
  const small = createLoginThrottleStore();
  const opts = { maxEntries: 2 };
  loginThrottleFail(small, "1.1.1.1", T0, opts);
  loginThrottleFail(small, "2.2.2.2", T0, opts);
  assert.equal(loginThrottleCheck(small, "3.3.3.3", T0, opts).allowed, false);
  assert.equal(loginThrottleFail(small, "3.3.3.3", T0, opts).locked, true);
  assert.equal(small.size, 2);
  // Lejárat után felszabadul a hely.
  assert.equal(loginThrottleCheck(small, "3.3.3.3", T0 + 16 * 60_000, opts).allowed, true);
  // Üres kulcs közös vödör, ::ffff: előtag normalizálva.
  const s2 = createLoginThrottleStore();
  loginThrottleFail(s2, "::ffff:9.9.9.9", T0);
  assert.equal(loginThrottleCheck(s2, "9.9.9.9", T0).fails, 1);
  loginThrottleFail(s2, "", T0);
  assert.equal(loginThrottleCheck(s2, null, T0).fails, 1);
});
