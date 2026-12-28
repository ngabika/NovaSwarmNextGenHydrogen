// 0.9.38b: safeFetch SSRF-védelem (server/system/safeFetch.ts).
// Hálózat nélkül: injektált resolver + fetch minden esetben.
import test from "node:test"; import assert from "node:assert/strict";
import {
  safeFetch, validateSafeUrl, classifyIp, isIpBlocked, SafeFetchError,
} from "../dist/server/system/safeFetch.js";

const PUBLIC = "93.184.216.34";
// Resolver: név -> címek térképből; ismeretlen név hibát dob.
const resolverFrom = (map) => async (host) => {
  if (!(host in map)) throw new Error(`ENOTFOUND ${host}`);
  return map[host];
};
const okResolver = resolverFrom({ "example.com": [PUBLIC], "cdn.example.com": ["8.8.8.8"] });
// Fetch-mock: sorban adja a válaszokat, rögzíti a hívásokat.
const fetchQueue = (responses) => {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    const next = responses[Math.min(calls.length - 1, responses.length - 1)];
    return typeof next === "function" ? next(url, init) : next;
  };
  return { impl, calls };
};
const rejectsCode = async (promise, code) => {
  await assert.rejects(promise, (err) => {
    assert.ok(err instanceof SafeFetchError, String(err));
    assert.equal(err.code, code);
    return true;
  });
};

test("classifyIp: publikus/privát/loopback/link-local/metadata/reserved/invalid", () => {
  const cases = {
    "8.8.8.8": "public", "1.1.1.1": "public", "2606:4700:4700::1111": "public",
    "::ffff:8.8.8.8": "public", "::ffff:808:808": "public",
    "10.0.0.1": "private", "172.16.0.1": "private", "172.31.255.255": "private",
    "192.168.1.88": "private", "100.64.0.1": "private", "fd00::1": "private",
    "fc12:3456::1": "private", "::ffff:192.168.0.1": "private",
    "127.0.0.1": "loopback", "127.5.0.1": "loopback", "::1": "loopback",
    "::ffff:7f00:1": "loopback",
    "169.254.1.1": "linkLocal", "fe80::1": "linkLocal", "febf::1": "linkLocal",
    "169.254.169.254": "metadata", "169.254.170.2": "metadata",
    "100.100.100.200": "metadata", "fd00:ec2::254": "metadata",
    "0.0.0.0": "reserved", "192.0.2.1": "reserved", "198.51.100.1": "reserved",
    "203.0.113.1": "reserved", "224.0.0.1": "reserved", "255.255.255.255": "reserved",
    "2001:db8::1": "reserved", "::": "reserved", "ff02::1": "reserved",
    "2002:0808:0808::1": "reserved", "100::1": "reserved",
    "999.1.1.1": "invalid", "0177.0.0.1": "invalid", "example.com": "invalid",
    "fe80::1%eth0": "invalid", "1:2:3": "invalid", "": "invalid",
  };
  for (const [ip, expected] of Object.entries(cases)) assert.equal(classifyIp(ip), expected, ip);
  assert.equal(isIpBlocked("192.168.1.1"), true);
  assert.equal(isIpBlocked("192.168.1.1", true), false);
  assert.equal(isIpBlocked("169.254.169.254", true), true); // metadata LAN-ban is tiltott
  assert.equal(isIpBlocked("224.0.0.1", true), true);
});

test("séma-korlát és érvénytelen URL: fetch nem hívódik", async () => {
  const { impl, calls } = fetchQueue([new Response("x")]);
  for (const url of ["file:///etc/passwd", "ftp://example.com/", "gopher://example.com/",
                     "data:text/plain,x", "javascript:alert(1)", "ws://example.com/"]) {
    await rejectsCode(safeFetch(url, { resolver: okResolver, fetchImpl: impl }), "blocked_scheme");
  }
  await rejectsCode(safeFetch("nem url", { fetchImpl: impl }), "invalid_url");
  await rejectsCode(
    safeFetch("https://user:pass@example.com/", { resolver: okResolver, fetchImpl: impl }),
    "blocked_credentials");
  assert.equal(calls.length, 0);
});

test("publikus cél engedélyezett, eredmény teljes", async () => {
  const { impl, calls } = fetchQueue([new Response("hello", { status: 200, headers: { "x-a": "1" } })]);
  const r = await safeFetch("https://example.com/path", { resolver: okResolver, fetchImpl: impl });
  assert.equal(r.status, 200); assert.equal(r.ok, true);
  assert.equal(r.text(), "hello"); assert.equal(r.headers["x-a"], "1");
  assert.deepEqual(r.addresses, [PUBLIC]); assert.equal(r.redirectCount, 0);
  assert.equal(calls[0].init.redirect, "manual");
  const r2 = await safeFetch(`http://${PUBLIC}/`, { fetchImpl: fetchQueue([new Response("ip")]).impl });
  assert.equal(r2.text(), "ip"); assert.deepEqual(r2.addresses, [PUBLIC]);
});

test("publikus profil: privát/loopback/link-local/metadata/belső név tiltva", async () => {
  const { impl, calls } = fetchQueue([new Response("x")]);
  const blocked = [
    "http://10.0.0.5/", "http://172.16.0.1/", "http://192.168.1.1/", "http://127.0.0.1:8123/",
    "http://0.0.0.0/", "http://169.254.169.254/latest/meta-data/", "http://100.64.0.1/",
    "http://[::1]/", "http://[fe80::1]/", "http://[fd00::1]/",
    "http://[::ffff:127.0.0.1]/", "http://2130706433/", "http://0x7f000001/",
    "http://localhost/", "http://app.localhost/", "http://homeassistant.local:8123/",
    "http://router/", "http://nas.lan/", "http://svc.internal/", "http://host.home.arpa/",
    "http://metadata.google.internal/", "http://metadata.goog/",
  ];
  for (const url of blocked) {
    await assert.rejects(safeFetch(url, { resolver: okResolver, fetchImpl: impl }),
      (err) => err instanceof SafeFetchError && err.code.startsWith("blocked"), url);
  }
  assert.equal(calls.length, 0);
});

test("LAN profil / allowPrivate: HA és router megy, metadata és reserved nem", async () => {
  const { impl } = fetchQueue([new Response("ha")]);
  const lanResolver = resolverFrom({ "homeassistant.local": ["192.168.1.88"] });
  const r = await safeFetch("http://homeassistant.local:8123/api/", {
    profile: "lan", resolver: lanResolver, fetchImpl: impl });
  assert.equal(r.text(), "ha");
  const r2 = await safeFetch("http://192.168.1.1/", {
    allowPrivate: true, fetchImpl: fetchQueue([new Response("router")]).impl });
  assert.equal(r2.text(), "router");
  const r3 = await safeFetch("http://127.0.0.1:8123/", {
    profile: "lan", fetchImpl: fetchQueue([new Response("loop")]).impl });
  assert.equal(r3.text(), "loop");
  for (const url of ["http://169.254.169.254/", "http://100.100.100.200/",
                     "http://[fd00:ec2::254]/", "http://metadata.google.internal/",
                     "http://224.0.0.1/", "http://192.0.2.1/"]) {
    await assert.rejects(safeFetch(url, { profile: "lan", resolver: lanResolver, fetchImpl: impl }),
      (err) => err instanceof SafeFetchError && err.code.startsWith("blocked"), url);
  }
  // Explicit allowPrivate:false felülírja a lan profilt.
  await rejectsCode(safeFetch("http://192.168.1.1/", {
    profile: "lan", allowPrivate: false, fetchImpl: impl }), "blocked_ip");
});

test("DNS-ellenőrzés: privátra oldódó, vegyes, üres és hibás feloldás blokkol", async () => {
  const { impl, calls } = fetchQueue([new Response("x")]);
  await rejectsCode(safeFetch("https://rebind.example/", {
    resolver: resolverFrom({ "rebind.example": ["127.0.0.1"] }), fetchImpl: impl }), "blocked_ip");
  await rejectsCode(safeFetch("https://mixed.example/", {
    resolver: resolverFrom({ "mixed.example": [PUBLIC, "10.0.0.1"] }), fetchImpl: impl }), "blocked_ip");
  await rejectsCode(safeFetch("https://garbage.example/", {
    resolver: resolverFrom({ "garbage.example": ["nem-ip"] }), fetchImpl: impl }), "blocked_ip");
  await rejectsCode(safeFetch("https://empty.example/", {
    resolver: resolverFrom({ "empty.example": [] }), fetchImpl: impl }), "dns_no_records");
  await rejectsCode(safeFetch("https://nx.example/", {
    resolver: okResolver, fetchImpl: impl }), "dns_failed");
  assert.equal(calls.length, 0);
  const target = await validateSafeUrl("https://example.com/", { resolver: okResolver });
  assert.deepEqual(target.addresses, [PUBLIC]); assert.equal(target.allowPrivate, false);
});

test("átirányítás: relatív ok, tiltott cél és séma újraellenőrizve blokkol", async () => {
  const rel = fetchQueue([
    new Response(null, { status: 302, headers: { location: "/veg" } }),
    new Response("kesz"),
  ]);
  const r = await safeFetch("https://example.com/kezdet", { resolver: okResolver, fetchImpl: rel.impl });
  assert.equal(r.text(), "kesz"); assert.equal(r.redirectCount, 1);
  assert.equal(r.url, "https://example.com/veg");

  const toPrivate = fetchQueue([
    new Response(null, { status: 302, headers: { location: "http://192.168.1.1/admin" } }),
    new Response("soha"),
  ]);
  await rejectsCode(safeFetch("https://example.com/", {
    resolver: okResolver, fetchImpl: toPrivate.impl }), "blocked_ip");
  assert.equal(toPrivate.calls.length, 1);

  const toFile = fetchQueue([
    new Response(null, { status: 302, headers: { location: "file:///etc/passwd" } }),
  ]);
  await rejectsCode(safeFetch("https://example.com/", {
    resolver: okResolver, fetchImpl: toFile.impl }), "blocked_scheme");

  const toRebind = fetchQueue([
    new Response(null, { status: 302, headers: { location: "https://rebind.example/" } }),
    new Response("soha"),
  ]);
  await rejectsCode(safeFetch("https://example.com/", {
    resolver: resolverFrom({ "example.com": [PUBLIC], "rebind.example": ["169.254.169.254"] }),
    fetchImpl: toRebind.impl }), "blocked_ip");
  assert.equal(toRebind.calls.length, 1);
});

test("átirányítás max 5: hurok leáll, 303 GET-té alakít, auth cross-origin törlődik", async () => {
  const loop = fetchQueue([
    () => new Response(null, { status: 302, headers: { location: "/ujra" } }),
  ]);
  await rejectsCode(safeFetch("https://example.com/ujra", {
    resolver: okResolver, fetchImpl: loop.impl }), "too_many_redirects");
  assert.equal(loop.calls.length, 6); // kezdeti + 5 követett átirányítás

  const post = fetchQueue([
    new Response(null, { status: 303, headers: { location: "https://cdn.example.com/veg" } }),
    new Response("ok"),
  ]);
  await safeFetch("https://example.com/kuld", {
    method: "POST", body: "adat",
    headers: { authorization: "Bearer titok", cookie: "a=b", "content-type": "text/plain" },
    resolver: okResolver, fetchImpl: post.impl });
  assert.equal(post.calls[0].init.headers.get("authorization"), "Bearer titok");
  assert.equal(post.calls[1].init.method, "GET");
  assert.equal(post.calls[1].init.body, undefined);
  assert.equal(post.calls[1].init.headers.get("authorization"), null);
  assert.equal(post.calls[1].init.headers.get("cookie"), null);

  const sameOrigin = fetchQueue([
    new Response(null, { status: 307, headers: { location: "/masik" } }),
    new Response("ok"),
  ]);
  await safeFetch("https://example.com/kuld", {
    method: "POST", body: "adat", headers: { authorization: "Bearer titok" },
    resolver: okResolver, fetchImpl: sameOrigin.impl });
  assert.equal(sameOrigin.calls[1].init.method, "POST"); // 307 megőrzi
  assert.equal(sameOrigin.calls[1].init.body, "adat");
  assert.equal(sameOrigin.calls[1].init.headers.get("authorization"), "Bearer titok");
});

test("méretkorlát: Content-Length előszűrés és streamelt számlálás", async () => {
  const declared = fetchQueue([new Response("x".repeat(100))]);
  await rejectsCode(safeFetch("https://example.com/", {
    maxBytes: 10, resolver: okResolver, fetchImpl: declared.impl }), "too_large");

  const streamed = fetchQueue([() => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("123456"));
      controller.enqueue(new TextEncoder().encode("78901")); // összesen 11 > 10
      controller.close();
    },
  }))]);
  await rejectsCode(safeFetch("https://example.com/", {
    maxBytes: 10, resolver: okResolver, fetchImpl: streamed.impl }), "too_large");

  const exact = fetchQueue([new Response("1234567890")]);
  const r = await safeFetch("https://example.com/", {
    maxBytes: 10, resolver: okResolver, fetchImpl: exact.impl });
  assert.equal(r.body.byteLength, 10);
});

test("időkorlát és hívói megszakítás külön kód", async () => {
  const hanging = async (url, init) => new Promise((_, reject) => {
    init.signal.addEventListener("abort", () => reject(new Error("abort")), { once: true });
  });
  await rejectsCode(safeFetch("https://example.com/", {
    timeoutMs: 30, resolver: okResolver, fetchImpl: hanging }), "timeout");

  const ac = new AbortController();
  const promise = safeFetch("https://example.com/", {
    timeoutMs: 5000, resolver: okResolver, fetchImpl: hanging, signal: ac.signal });
  setTimeout(() => ac.abort(), 10);
  await rejectsCode(promise, "aborted");
});

test("érvénytelen opciók fail-closed", async () => {
  const { impl, calls } = fetchQueue([new Response("x")]);
  for (const options of [
    { maxRedirects: 6 }, { maxRedirects: -1 }, { timeoutMs: 0 },
    { maxBytes: 0 }, { maxBytes: 1.5 }, { method: "GET", body: "x" },
  ]) {
    await rejectsCode(safeFetch("https://example.com/", {
      ...options, resolver: okResolver, fetchImpl: impl }), "invalid_option");
  }
  assert.equal(calls.length, 0);
});
