// 0.9.16 regresszió: webkeresés relevancia. Éles teszt 2026-12-26:
// „Keress rá a neten, mi a legfrissebb hír ma Magyarországon, és írd le
// a találat címét és forrását!” irreleváns találatokat adott.
import test from "node:test";
import assert from "node:assert/strict";

const act = await import("../dist/server/system/action.js");
const { VERSION } = await import("../dist/server/state/index.js");

test("verzió 0.9.31", () => assert.equal(VERSION, "0.9.31"));

test("cleanSearchQuery leveszi a kérés körítését", () => {
  assert.equal(
    act.cleanSearchQuery(
      "mi a legfrissebb hír ma Magyarországon, és írd le a találat címét és forrását!"),
    "legfrissebb hír ma Magyarországon");
  assert.equal(act.cleanSearchQuery("Magyarország időjárás holnap"),
    "Magyarország időjárás holnap");
});

test("parseBingNewsHtml magyar hírcímeket szed ki", () => {
  const html = `<a class="title" href="https://hvg.hu/cikk/1">Fontos magyar hír címe itt</a>
    <a class="title" href="https://www.bing.com/x">Bing saját link hosszú címmel</a>`;
  const hits = act.parseBingNewsHtml(html);
  assert.equal(hits.length, 1);
  assert.match(hits[0].title, /magyar hír/);
});

test("hitsRelevant kiszűri az irreleváns találatokat", () => {
  assert.equal(act.hitsRelevant("legfrissebb hír Magyarországon",
    [{ title: "GTA 6 Xbox Cloud Gaming" }]), false);
  assert.equal(act.hitsRelevant("legfrissebb hír Magyarországon",
    [{ title: "Magyarország karácsonyi üzenet" }]), true);
});

test("webSearch hírszándéknál Bing News forrásból válaszol", async () => {
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(String(url));
    return { ok: true, status: 200, text: async () =>
      `<a class="title" href="https://24.hu/hir">Magyarország legfrissebb híre ma</a>` };
  };
  const r = await act.webSearch(
    "mi a legfrissebb hír ma Magyarországon, és írd le a címét!", fakeFetch);
  assert.match(calls[0], /bing\.com\/news/);
  assert.match(r, /Bing News/);
  assert.match(r, /Magyarország legfrissebb híre/);
});

test("webSearch irreleváns forrás után tovább lép", async () => {
  let n = 0;
  const fakeFetch = async () => {
    n++;
    if (n === 1) return { ok: true, status: 200, text: async () =>
      `<a class="result__a" href="https://example.com/x">Teljesen más téma címe</a>` };
    return { ok: true, status: 200, text: async () =>
      `<li class="b_algo"><h2><a href="https://example.hu/id">Magyarország időjárás előrejelzés</a></h2></li>` };
  };
  const r = await act.webSearch("Magyarország időjárás", fakeFetch);
  assert.match(r, /időjárás előrejelzés/);
});
