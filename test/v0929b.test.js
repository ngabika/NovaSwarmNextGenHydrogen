import test from "node:test";
import assert from "node:assert/strict";
import {
  HU_VOICE_TEST_PLAN, evaluateHuVoiceResults, textSimilarity,
  HU_GLOSSARY, validateGlossary, checkTerminology,
  pseudolocalize, pseudolocalizeBundle, testPseudoLocalization,
  checkLogicalCss, convertToLogicalCss, rtlReadiness,
  auditKeyboard, isFocusable, parseHtmlElements, auditAria,
  parseColor, contrastRatio, wcagContrast,
  reducedMotionCss, checkReducedMotionCss,
  auditTouchTargets, touchTargetCss,
  HU_ERROR_MESSAGES, classifyError, formatHuError,
  transitionTranslation, translationProgress,
  normalizeLang, resolveLanguagePreference,
  loadLanguagePreference, saveLanguagePreference,
  transitionTranscript, evaluateTranscriptGate, formatTranscript,
  statusIndicator, renderStatusBadge, auditStatusIndicators,
  generateAccessibilityStatement,
  PROPOSALS_501B, proposals501bSummary, handleRound501b,
} from "../dist/server/system/round501b.js";

// 424–440 (434/435 nélkül) élő magja, tiszta függvényekkel.

test("424 magyar hang teszt-terv és értékelő élő kapuval", () => {
  assert.ok(HU_VOICE_TEST_PLAN.length >= 8);
  assert.ok(HU_VOICE_TEST_PLAN.some((c) => c.kind === "stt"));
  assert.ok(HU_VOICE_TEST_PLAN.some((c) => c.kind === "tts"));
  assert.equal(textSimilarity("Szia, villanyt!", "szia villanyt"), 1);
  const results = HU_VOICE_TEST_PLAN.map((c) => c.kind === "stt"
    ? { caseId: c.id, transcript: c.text, latencyMs: 400 }
    : { caseId: c.id, ok: true, latencyMs: 400 });
  const simulated = evaluateHuVoiceResults(results);
  assert.equal(simulated.passed, simulated.total);
  assert.equal(simulated.live, false);
  assert.match(simulated.verdict, /nem élő/); // őszinte kapu
  const live = evaluateHuVoiceResults(results, { liveEngine: true });
  assert.match(live.verdict, /élőben minden eset megfelelt/);
  const bad = evaluateHuVoiceResults(
    [{ caseId: "stt-udvozles", transcript: "valami egészen más" }],
    { liveEngine: true });
  assert.equal(bad.failed, 1);
  assert.ok(bad.missing.length > 0);
  assert.ok(bad.cases[0].issues.length > 0);
});

test("425 terminológiai szójegyzék ellenőrző", () => {
  assert.equal(validateGlossary().ok, true);
  assert.ok(HU_GLOSSARY.length >= 15);
  const r = checkTerminology("Nyisd meg a dashboard felületet, majd login után backup készül.");
  assert.equal(r.ok, false);
  assert.equal(r.total, 3);
  assert.equal(r.findings.find((f) => f.found === "dashboard").preferred,
    "irányítópult");
  assert.equal(checkTerminology("Nyisd meg az irányítópultot.").ok, true);
  // Szórész nem találat: "backups" nem "backup".
  assert.equal(checkTerminology("backups mappa").ok, true);
  assert.equal(validateGlossary([
    { preferred: "x", avoid: ["x"] }]).ok, false);
});

test("426 pszeudolokalizáció generátor és teszt", () => {
  const p = pseudolocalize("Mentés {name}");
  assert.match(p, /^\[!! /);
  assert.match(p, /\{name\}/); // helyőrző sértetlen
  assert.ok(p.length > "Mentés {name}".length * 1.2);
  assert.equal(pseudolocalize(""), "");
  const bundle = pseudolocalizeBundle({ save: "Save", hi: "Hello {name}" });
  assert.match(bundle.hi, /\{name\}/);
  const t = testPseudoLocalization(
    { save: "Save changes", hi: "Hello {name}, welcome back" });
  assert.equal(t.ok, true);
  assert.ok(t.entries.every((e) => e.expansionRatio > 1.2));
  const overflow = testPseudoLocalization(
    { long: "This is a fairly long button label" }, { maxLength: 20 });
  assert.equal(overflow.ok, false);
  assert.match(overflow.entries[0].issues.join(" "), /túlcsordulás/);
});

test("427 RTL logikai CSS ellenőrző és átalakító", () => {
  const css = ".card { margin-left: 8px; text-align: left; float: right; " +
    "border-top-left-radius: 4px; left: 0; }";
  const check = checkLogicalCss(css);
  assert.equal(check.ok, false);
  assert.ok(check.findings.length >= 5);
  const converted = convertToLogicalCss(css);
  assert.match(converted, /margin-inline-start: 8px/);
  assert.match(converted, /text-align: start/);
  assert.match(converted, /float: inline-end/);
  assert.match(converted, /border-start-start-radius/);
  assert.match(converted, /inset-inline-start: 0/);
  assert.equal(checkLogicalCss(converted).ok, true);
  assert.equal(rtlReadiness(converted,
    '<html lang="ar" dir="rtl">').ready, true);
  assert.equal(rtlReadiness(converted, "<html>").ready, false);
});

test("428 billentyűzetes audit és fókuszsorrend", () => {
  const r = auditKeyboard([
    { id: "save", tag: "button", label: "Mentés" },
    { id: "menu", tag: "div", clickable: true, label: "Menü" },
    { id: "first", tag: "a", href: "#", tabindex: 2, label: "Első" },
    { id: "second", tag: "input", tabindex: 1, label: "Keresés" },
    { id: "hidden-btn", tag: "button", hidden: true, label: "Rejtett" },
    { id: "disabled-btn", tag: "button", disabled: true, label: "Tiltott" },
  ]);
  assert.equal(r.ok, false); // kattintás-only div
  assert.ok(r.issues.some((i) => i.id === "menu" && i.code === "click-only"));
  assert.ok(r.issues.some((i) => i.code === "positive-tabindex"));
  // Pozitív tabindex elöl, növekvő sorrendben, utána természetes.
  assert.deepEqual(r.focusOrder, ["second", "first", "save"]);
  assert.equal(isFocusable({ id: "x", tag: "a" }), false);
  assert.equal(isFocusable({ id: "x", tag: "a", href: "#" }), true);
  const good = auditKeyboard([
    { id: "a", tag: "button", label: "OK" },
    { id: "b", tag: "div", role: "button", tabindex: 0, clickable: true,
      keyboardHandler: true, label: "Egyéni" },
  ]);
  assert.equal(good.ok, true);
  assert.deepEqual(good.focusOrder, ["a", "b"]);
});

test("429 képernyőolvasó ARIA ellenőrző HTML-ből", () => {
  const els = parseHtmlElements('<button class="x" aria-label="Mentés">OK</button>');
  assert.equal(els[0].tag, "button");
  assert.equal(els[0].attrs["aria-label"], "Mentés");
  assert.equal(els[0].innerText, "OK");
  const bad = auditAria(
    '<html><body><h1>Cím</h1><h3>Ugrás</h3><img src="x.png">' +
    '<button></button><input type="text" placeholder="Név">' +
    '<div onclick="go()">Katt</div>' +
    '<p aria-labelledby="nincs-ilyen">Szöveg</p>' +
    '<span role="gomb">x</span></body></html>');
  assert.equal(bad.ok, false);
  const codes = bad.issues.map((i) => i.code);
  for (const code of ["no-lang", "heading-skip", "img-no-alt",
      "no-accessible-name", "input-no-label", "click-no-role",
      "broken-aria-ref", "unknown-role"])
    assert.ok(codes.includes(code), `hiányzó kód: ${code}`);
  const good = auditAria(
    '<html lang="hu"><body><h1>Cím</h1><h2>Al</h2>' +
    '<img src="x.png" alt="Leírás"><button>Mentés</button>' +
    '<label for="nev">Név</label><input id="nev" type="text">' +
    '<a href="/x">Részletek a mentésről</a></body></html>');
  assert.equal(good.ok, true);
  assert.equal(good.issues.length, 0);
  const dup = auditAria('<p id="a">1</p><p id="a">2</p>');
  assert.ok(dup.issues.some((i) => i.code === "duplicate-id"));
});

test("430 WCAG kontraszt AA/AAA", () => {
  assert.deepEqual(parseColor("#000"), { r: 0, g: 0, b: 0 });
  assert.deepEqual(parseColor("rgb(255, 255, 255)"),
    { r: 255, g: 255, b: 255 });
  assert.equal(parseColor("nem-szin"), null);
  assert.equal(contrastRatio("#000000", "#ffffff"), 21);
  assert.equal(contrastRatio("#ffffff", "#ffffff"), 1);
  const bw = wcagContrast("#000", "#fff");
  assert.equal(bw.aaNormal, true);
  assert.equal(bw.aaaNormal, true);
  const gray = wcagContrast("#777777", "#ffffff"); // ~4.48:1
  assert.ok(gray.ratio > 4.4 && gray.ratio < 4.6);
  assert.equal(gray.aaLarge, true);
  const low = wcagContrast("#aaaaaa", "#ffffff");
  assert.equal(low.aaNormal, false);
  assert.equal(low.aaLarge, false);
  assert.throws(() => contrastRatio("xyz", "#fff"), /ismeretlen szín/);
});

test("431 csökkentett mozgás és nagyítás CSS", () => {
  const css = reducedMotionCss({ zoomPct: 175 });
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /font-size: 175%/);
  assert.equal(checkReducedMotionCss(css).ok, true);
  assert.match(reducedMotionCss({ zoomPct: 999 }), /font-size: 200%/);
  const bad = checkReducedMotionCss(".x { transition: all 1s; }");
  assert.equal(bad.ok, false);
  assert.ok(bad.issues.length >= 2);
  assert.equal(checkReducedMotionCss(
    css + " user-scalable=no").ok, false);
});

test("432 érintési célpontok 44px", () => {
  const r = auditTouchTargets([
    { id: "ok", width: 44, height: 44 },
    { id: "kicsi", width: 30, height: 48 },
    { id: "kozeli", width: 48, height: 48, spacing: 2 },
  ]);
  assert.equal(r.ok, false);
  assert.equal(r.results[0].pass, true);
  assert.match(r.results[1].issues.join(" "), /hiány: 14px/);
  assert.match(r.results[2].issues.join(" "), /túl közel/);
  assert.equal(auditTouchTargets(
    [{ id: "a", width: 48, height: 48 }]).ok, true);
  assert.match(touchTargetCss(), /min-height: 44px/);
});

test("433 közérthető magyar hibaüzenetek", () => {
  assert.ok(Object.keys(HU_ERROR_MESSAGES).length >= 10);
  assert.equal(classifyError(404), "not_found");
  assert.equal(classifyError(429), "rate_limit");
  assert.equal(classifyError(503), "server");
  assert.equal(classifyError("fetch failed: ECONNREFUSED"), "network");
  assert.equal(classifyError("valami ismeretlen"), "unknown");
  const e = formatHuError(404);
  assert.match(e.text, /Nem található/);
  assert.equal(e.retryable, false);
  const withDetail = formatHuError("network",
    { detail: "token=abc123\nstack sor" });
  assert.ok(!withDetail.text.includes("abc123")); // titok nem szivárog
  assert.ok(!withDetail.text.includes("stack sor"));
});

test("436 közösségi fordítási folyamat állapotgép", () => {
  assert.equal(transitionTranslation(
    { state: "draft", event: "submit", role: "translator" }).state,
    "in_review");
  assert.equal(transitionTranslation(
    { state: "in_review", event: "approve", role: "translator" }).ok, false);
  assert.equal(transitionTranslation(
    { state: "in_review", event: "approve", role: "reviewer",
      isAuthor: true }).ok, false); // sajátot nem hagy jóvá
  assert.equal(transitionTranslation(
    { state: "in_review", event: "approve", role: "reviewer" }).state,
    "approved");
  assert.equal(transitionTranslation(
    { state: "approved", event: "merge", role: "reviewer" }).ok, false);
  assert.equal(transitionTranslation(
    { state: "approved", event: "merge", role: "maintainer" }).state,
    "merged");
  assert.equal(transitionTranslation(
    { state: "merged", event: "reopen", role: "maintainer" }).ok, false);
  const p = translationProgress(
    ["merged", "merged", "in_review", "draft"]);
  assert.equal(p.mergedPct, 50);
  assert.equal(p.awaitingReview, 1);
});

test("437 nyelvválasztás megjegyzése tároló bemenettel", () => {
  assert.equal(normalizeLang("hu-HU"), "hu");
  assert.equal(normalizeLang("EN_us"), "en");
  assert.equal(normalizeLang("magyar"), "hu");
  assert.equal(normalizeLang("xx"), null);
  assert.deepEqual(
    (({ lang, source, persist }) => ({ lang, source, persist }))(
      resolveLanguagePreference({ explicit: "de-DE", stored: "hu" })),
    { lang: "de", source: "explicit", persist: true });
  assert.equal(resolveLanguagePreference({ stored: "fr" }).source, "stored");
  const browser = resolveLanguagePreference(
    { stored: "xx", browserLanguages: ["xx", "es-ES"] });
  assert.equal(browser.lang, "es");
  assert.equal(browser.cleanupStored, true);
  assert.equal(resolveLanguagePreference({}).lang, "hu");
  const store = new Map();
  const storage = { get: (k) => store.get(k) ?? null,
    set: (k, v) => store.set(k, v) };
  assert.equal(saveLanguagePreference(storage, "gabor", "de-DE").ok, true);
  assert.equal(loadLanguagePreference(storage, "gabor").lang, "de");
  assert.equal(saveLanguagePreference(storage, "gabor", "xx").ok, false);
  const broken = { get: () => { throw new Error("hiba"); },
    set: () => { throw new Error("hiba"); } };
  assert.match(loadLanguagePreference(broken, "gabor").error, /olvasási hiba/);
  assert.equal(saveLanguagePreference(broken, "gabor", "hu").ok, false);
});

test("438 hangüzenet átirat állapot és őszinte kapu", () => {
  assert.equal(transitionTranscript("received", "queue").state, "queued");
  assert.equal(transitionTranscript("done", "retry").ok, false);
  assert.equal(transitionTranscript("failed", "retry").state, "queued");
  const noEngine = evaluateTranscriptGate({ engineAvailable: false });
  assert.equal(noEngine.canTranscribe, false);
  assert.equal(noEngine.state, "unavailable");
  assert.match(noEngine.reason, /nem készült/);
  assert.equal(evaluateTranscriptGate(
    { engineAvailable: true, language: "hu", durationSec: 30 })
    .canTranscribe, true);
  assert.equal(evaluateTranscriptGate(
    { engineAvailable: true, durationSec: 9999 }).canTranscribe, false);
  assert.equal(formatTranscript({ text: "" }).hasText, false);
  assert.match(formatTranscript({ text: "" }).text, /nem készült/);
  const low = formatTranscript({ text: "szia", confidence: 0.4 });
  assert.match(low.text, /alacsony megbízhatóság/);
});

test("439 nem csak színnel jelölt állapotok", () => {
  const err = statusIndicator("hiba");
  assert.equal(err.kind, "error");
  assert.match(err.text, /⛔ Hiba/);
  assert.match(statusIndicator("ok").text, /Rendben/);
  const badge = renderStatusBadge("warning", "kevés hely <b>");
  assert.match(badge, /role="status"/);
  assert.match(badge, /aria-hidden="true"/);
  assert.ok(!badge.includes("<b>")); // escape-elve
  const audit = auditStatusIndicators([
    { id: "a", status: "error", color: "red" },
    { id: "b", status: "ok", icon: "✅", label: "Rendben" },
    { id: "c", status: "warning", label: "Figyelmeztetés" },
  ]);
  assert.equal(audit.ok, false);
  assert.equal(audit.issues.find((i) => i.id === "a").severity, "error");
  assert.equal(audit.issues.find((i) => i.id === "c").severity, "warning");
});

test("440 akadálymentességi nyilatkozat generátor", () => {
  const full = generateAccessibilityStatement({
    appName: "NovaSwarm", version: "0.9.30", date: "2026-12-27",
    contact: "akadalymentesseg@example.hu",
    knownLimitations: ["a hangátirat motor nélkül nem elérhető"] });
  assert.equal(full.complete, true);
  assert.equal(full.conformance, "partial");
  assert.match(full.markdown, /Akadálymentességi nyilatkozat/);
  assert.match(full.markdown, /részben felel meg/);
  assert.match(full.markdown, /hangátirat/);
  // Ismert korlát mellett teljes megfelelés nem állítható.
  const downgraded = generateAccessibilityStatement({
    conformance: "full", knownLimitations: ["korlát"] });
  assert.equal(downgraded.conformance, "partial");
  const incomplete = generateAccessibilityStatement({});
  assert.equal(incomplete.complete, false);
  assert.ok(incomplete.missing.length >= 2);
  assert.match(incomplete.markdown, /kitöltendő/);
});

test("PROPOSALS_501B őszinte státuszok", () => {
  assert.equal(PROPOSALS_501B.length, 15);
  assert.deepEqual(PROPOSALS_501B.map((p) => p.id),
    [424, 425, 426, 427, 428, 429, 430, 431, 432, 433,
     436, 437, 438, 439, 440]);
  for (const p of PROPOSALS_501B) {
    assert.ok(["implemented", "partial", "planned"].includes(p.status));
    assert.ok(p.note.length > 10, `${p.id} megjegyzés nélkül`);
  }
  const s = proposals501bSummary();
  assert.equal(s.implemented + s.partial + s.planned, 15);
  assert.equal(s.planned, 0);
});

test("handleRound501b magyar parancsok", () => {
  assert.match(handleRound501b("kontraszt #000 #fff"), /21:1/);
  assert.match(handleRound501b("kontraszt #aaa #fff"), /nem felel meg/);
  assert.match(handleRound501b("pszeudolokalizáció Mentés {name}"),
    /\{name\}/);
  assert.match(handleRound501b("aria ellenőrzés <button></button>"),
    /hozzáférhető név nélkül/);
  assert.match(handleRound501b("aria ellenőrzés <button>OK</button>"),
    /nincs találat/);
  assert.match(handleRound501b("akadálymentességi nyilatkozat"),
    /Akadálymentességi nyilatkozat/);
  assert.match(handleRound501b("magyar hang teszt"), /teszt-terv/);
  assert.match(handleRound501b(
    "szójegyzék ellenőrzés nyisd meg a dashboard felületet"),
    /irányítópult/);
  assert.match(handleRound501b("rtl ellenőrzés .x{margin-left:8px}"),
    /margin-inline-start/);
  assert.match(handleRound501b("rtl átalakítás .x{margin-left:8px}"),
    /margin-inline-start:8px/);
  assert.match(handleRound501b("billentyűzet audit button div:2 a"),
    /fókuszsorrend/);
  assert.match(handleRound501b("csökkentett mozgás css 150"),
    /prefers-reduced-motion/);
  assert.match(handleRound501b("érintési célpont 44x44 30x48"), /50%/);
  assert.match(handleRound501b("hibaüzenet 404"), /Nem található/);
  assert.match(handleRound501b(
    "fordítási folyamat in_review approve reviewer"), /jóváhagyva/);
  assert.match(handleRound501b("nyelvválasztás de"), /Nyelv: de/);
  assert.match(handleRound501b("hangüzenet átirat"), /nem készült/);
  assert.match(handleRound501b("állapotjelölés hiba"), /⛔ Hiba/);
  assert.match(handleRound501b("501b"), /424–440/);
  assert.equal(handleRound501b("szia, hogy vagy?"), null);
  assert.equal(handleRound501b(""), null);
});
