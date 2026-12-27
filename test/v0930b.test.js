import test from "node:test";
import assert from "node:assert/strict";
import {
  checkWebSpeech, selectHuVoice, webSpeechProbeScript,
  speechRecognitionConfig, planUtterances, evaluateLiveTranscript,
  fixTerminology, auditTextsTerminology,
  pseudolocalizeLiveBundle, auditCssRtlLive,
  htmlToFocusElements, auditHtmlAccessibility,
  suggestContrastFix, auditColorPairs,
  auditMotionAndTargets, translateErrorLive,
  auditHtmlStatusIndicators, generateStatementFromAudits,
  PROPOSALS_502B, proposals502bSummary, handleRound502b,
} from "../dist/server/system/round502b.js";

// 424–440 partial tételek élő bekötése valós bemenetekre, őszinte kapukkal.

const HU_ENV = {
  hasSpeechRecognition: true, hasSpeechSynthesis: true, secureContext: true,
  microphonePermission: "granted",
  voices: [
    { name: "Microsoft David", lang: "en-US" },
    { name: "Microsoft Szabolcs", lang: "hu-HU", default: false },
  ],
};

test("424 Web Speech állapot: magyar hang kiválasztása, böngészőfüggő kapu", () => {
  assert.equal(selectHuVoice(HU_ENV.voices).lang, "hu-HU");
  assert.equal(selectHuVoice([{ name: "Hungarian Voice", lang: "x" }]).name,
    "Hungarian Voice");
  assert.equal(selectHuVoice([]), null);
  const ok = checkWebSpeech(HU_ENV);
  assert.equal(ok.stt.available, true);
  assert.equal(ok.tts.available, true);
  assert.equal(ok.browserDependent, true);
  assert.equal(ok.liveTested, false); // őszinte kapu: élő teszt nem futott
  assert.match(ok.verdict, /böngészőfüggő/);
  const webkit = checkWebSpeech({ hasWebkitSpeechRecognition: true,
    secureContext: true });
  assert.equal(webkit.stt.via, "webkitSpeechRecognition");
  const none = checkWebSpeech({});
  assert.equal(none.stt.available, false);
  assert.equal(none.tts.available, false);
  assert.ok(none.fallback.length >= 2);
  assert.match(none.fallback.join(" "), /nem találunk ki|szöveges/);
  const denied = checkWebSpeech({ ...HU_ENV, microphonePermission: "denied" });
  assert.equal(denied.stt.available, false);
  assert.match(denied.stt.blockers.join(" "), /meg van tagadva/);
  const insecure = checkWebSpeech({ ...HU_ENV, secureContext: false });
  assert.equal(insecure.stt.available, false);
  const noHu = checkWebSpeech({ hasSpeechSynthesis: true,
    voices: [{ name: "David", lang: "en-US" }] });
  assert.equal(noHu.tts.available, false);
  assert.match(noHu.tts.blockers.join(" "), /nincs magyar hang/);
  assert.match(webSpeechProbeScript(), /webkitSpeechRecognition/);
  assert.match(webSpeechProbeScript(), /getVoices/);
  assert.deepEqual(speechRecognitionConfig(),
    { lang: "hu-HU", continuous: false, interimResults: true,
      maxAlternatives: 3 });
});

test("424/438 felolvasási terv és élő átirat értékelése", () => {
  const plan = planUtterances("Jó reggelt! Ma huszonkét fok várható. " +
    "Az őszinte űrlap kitöltése kötelező.", HU_ENV);
  assert.equal(plan.huVoice, true);
  assert.equal(plan.utterances.length, 3);
  assert.ok(plan.utterances.every((u) => u.lang === "hu-HU" &&
    u.voiceName === "Microsoft Szabolcs"));
  const long = planUtterances("szó ".repeat(120).trim() + ".", {},
    { maxChars: 80 });
  assert.ok(long.utterances.length > 1);
  assert.ok(long.utterances.every((u) => u.text.length <= 80));
  assert.match(long.warning, /nincs magyar hang/);
  const best = evaluateLiveTranscript({ alternatives: [
    { transcript: "kapcsold fel a villanyt", confidence: 0.92 },
    { transcript: "kapcsold fel a villanyst", confidence: 0.4 }] });
  assert.equal(best.hasText, true);
  assert.equal(best.text, "kapcsold fel a villanyt");
  assert.equal(best.state, "done");
  const empty = evaluateLiveTranscript({ alternatives: [] });
  assert.equal(empty.hasText, false);
  assert.match(empty.reason, /nem találok ki/);
  const denied = evaluateLiveTranscript({ error: "not-allowed" });
  assert.equal(denied.state, "failed");
  assert.match(denied.reason, /mikrofonengedély/);
  const lang = evaluateLiveTranscript({ error: "language-not-supported" });
  assert.equal(lang.state, "unavailable");
});

test("425 szójegyzék élő ellenőrző és javító valós szövegekre", () => {
  const fixed = fixTerminology("Nyisd meg a dashboard felületet, login után backup készül.");
  assert.match(fixed.text, /irányítópult/);
  assert.match(fixed.text, /bejelentkezés/);
  assert.match(fixed.text, /biztonsági mentés/);
  assert.equal(fixed.replacements.length, 3);
  // Mondatkezdő nagybetű megmarad.
  assert.match(fixTerminology("Dashboard nyitása").text, /^Irányítópult/);
  const audit = auditTextsTerminology([
    { id: "a", text: "Irányítópult és beállítások." },
    { id: "b", text: "A user a settings alatt keres." },
  ]);
  assert.equal(audit.ok, false);
  assert.equal(audit.cleanTexts, 1);
  assert.equal(audit.scorePct, 50);
  assert.match(audit.perText[1].fixed, /felhasználó/);
  assert.equal(auditTextsTerminology([{ id: "x", text: "Rendben." }]).ok, true);
});

test("426 pszeudolokalizáció élő csomagra limittel", () => {
  const r = pseudolocalizeLiveBundle(
    { save: "Save", hi: "Hello {name}, welcome" },
    { limits: { save: 100 } });
  assert.match(r.pseudo.hi, /\{name\}/);
  assert.match(r.pseudo.save, /^\[!! /);
  const overflow = pseudolocalizeLiveBundle(
    { long: "This is a fairly long button label" },
    { limits: { long: 20 } });
  assert.equal(overflow.ok, false);
  assert.deepEqual(overflow.overflowKeys, ["long"]);
});

test("427 RTL élő ellenőrző átalakítási diffel", () => {
  const bad = auditCssRtlLive(".x{margin-left:8px;text-align:left}",
    '<html lang="hu">');
  assert.equal(bad.ok, false);
  assert.match(bad.convertedCss, /margin-inline-start/);
  assert.match(bad.convertedCss, /text-align:start/);
  assert.equal(bad.remainingAfterConvert, 0);
  assert.ok(bad.issues.some((i) => i.includes("dir")));
  const good = auditCssRtlLive(".x{margin-inline-start:8px}",
    '<html lang="ar" dir="rtl">');
  assert.equal(good.ok, true);
  assert.equal(good.scorePct, 100);
});

test("428/429 billentyűzet+ARIA audit valós HTML-re", () => {
  const html = '<html lang="hu"><body><h1>Cím</h1>' +
    '<button id="ok">Mentés</button>' +
    '<div id="rossz" onclick="go()">Katt</div>' +
    '<img src="x.png">' +
    '<input id="nev" placeholder="Név">' +
    '<a href="/a">kattints ide</a></body></html>';
  const els = htmlToFocusElements(html);
  assert.equal(els.find((e) => e.id === "rossz").clickable, true);
  const r = auditHtmlAccessibility(html);
  assert.equal(r.ok, false);
  assert.ok(r.focusOrder.includes("ok"));
  assert.ok(!r.focusOrder.includes("rossz")); // nem fókuszálható
  assert.ok(r.issues.some((i) => i.includes("click-only") ||
    i.includes("csak kattintással")));
  assert.ok(r.issues.some((i) => i.includes("alt")));
  assert.ok(r.issues.some((i) => i.includes("címke nélkül")));
  assert.match(r.note, /élő böngészőben/);
  const good = auditHtmlAccessibility(
    '<html lang="hu"><body><h1>Cím</h1><button>Mentés</button>' +
    '<label for="n">Név</label><input id="n">' +
    '<img src="x.png" alt="Leírás"></body></html>');
  assert.equal(good.ok, true);
  assert.equal(good.scorePct, 100);
});

test("430 kontraszt valós párokra javítási javaslattal", () => {
  const r = auditColorPairs([
    { id: "fő", fg: "#000000", bg: "#ffffff" },
    { id: "halvány", fg: "#aaaaaa", bg: "#ffffff" },
    { id: "nagy", fg: "#777777", bg: "#ffffff", largeText: true },
    { id: "rossz-szín", fg: "pinkish", bg: "#ffffff" },
  ]);
  assert.equal(r.results[0].pass, true);
  assert.equal(r.results[0].ratio, 21);
  assert.equal(r.results[1].pass, false);
  assert.ok(r.results[1].fix.reached);
  assert.ok(r.results[1].fix.ratio >= 4.5);
  assert.equal(r.results[2].pass, true); // nagy szöveg: 3:1 elég
  assert.equal(r.results[3].ratio, null);
  assert.equal(r.ok, false);
  const fix = suggestContrastFix("#000000", "#ffffff");
  assert.equal(fix.reached, true);
  assert.equal(fix.ratio, 21);
});

test("431/432 csökkentett mozgás és érintési célpont valós bemenetre", () => {
  const bad = auditMotionAndTargets({
    css: ".x{animation: spin 1s infinite}",
    html: '<meta name="viewport" content="width=device-width, user-scalable=no">',
    targets: [{ id: "gomb", width: 30, height: 48 },
      { id: "ok", width: 48, height: 48 }],
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.issues.some((i) => i.includes("prefers-reduced-motion")));
  assert.ok(bad.issues.some((i) => i.includes("nagyítást")));
  assert.ok(bad.issues.some((i) => i.includes("30px < 44px")));
  assert.match(bad.patchCss, /prefers-reduced-motion/);
  assert.match(bad.patchCss, /min-width: 44px/);
  const good = auditMotionAndTargets({
    css: "@media (prefers-reduced-motion: reduce){*{animation:none;transition:none}}",
    html: '<meta name="viewport" content="width=device-width">',
    targets: [{ id: "gomb", width: 44, height: 44 }],
  });
  assert.equal(good.ok, true);
  assert.equal(good.patchCss, "");
});

test("433 közérthető hibafordító élő bemenetekre", () => {
  assert.equal(translateErrorLive(404).code, "not_found");
  assert.match(translateErrorLive(404).text, /Nem található/);
  assert.equal(translateErrorLive(new Error("fetch failed")).code, "network");
  const refused = translateErrorLive(
    Object.assign(new Error("connect ECONNREFUSED 127.0.0.1"),
      { code: "ECONNREFUSED" }));
  assert.equal(refused.code, "network");
  assert.equal(refused.retryable, true);
  assert.equal(translateErrorLive({ status: 429 }).code, "rate_limit");
  assert.equal(translateErrorLive("NotAllowedError: permission denied").code,
    "forbidden");
  const unknown = translateErrorLive("valami furcsa történt");
  assert.equal(unknown.code, "unknown");
  assert.match(unknown.text, /Váratlan hiba/);
});

test("439 nem-csak-szín jelölés valós HTML-en", () => {
  const bad = auditHtmlStatusIndicators(
    '<span class="status-ok" style="background:green"></span>' +
    '<span class="status-error">⛔ Hiba</span>');
  assert.equal(bad.checked, 2);
  assert.equal(bad.ok, false);
  assert.equal(bad.fixedBadges.length, 1);
  assert.match(bad.fixedBadges[0], /Rendben/);
  assert.match(bad.fixedBadges[0], /aria-label/);
  const good = auditHtmlStatusIndicators(
    '<span class="status-ok">✅ Rendben</span>');
  assert.equal(good.ok, true);
});

test("440 nyilatkozat valós auditállapotból, őszinte korlátokkal", () => {
  const r = generateStatementFromAudits({
    appName: "NovaSwarm", version: "0.9.31", date: "2026-12-27",
    contact: "a11y@example.hu",
    html: '<html lang="hu"><body><h1>Cím</h1><button></button></body></html>',
    css: ".x{margin-left:8px}",
    colorPairs: [{ id: "halvány", fg: "#aaaaaa", bg: "#ffffff" }],
    targets: [{ id: "gomb", width: 30, height: 30 }],
    speechEnv: HU_ENV,
    texts: [{ id: "ui", text: "Nyisd meg a dashboard felületet." }],
  });
  assert.equal(r.complete, true);
  assert.equal(r.conformance, "partial"); // hibák mellett nem "full"
  assert.ok(r.limitations.some((l) => l.includes("kontraszt")));
  assert.ok(r.limitations.some((l) => l.includes("böngészőfüggő")));
  assert.ok(r.limitations.some((l) => l.includes("szójegyzék")));
  assert.match(r.markdown, /Akadálymentességi nyilatkozat/);
  assert.match(r.markdown, /külső akadálymentességi audit/);
  assert.ok(r.auditScorePct < 100);
  const empty = generateStatementFromAudits({});
  assert.equal(empty.complete, false);
  assert.equal(empty.conformance, "partial");
  assert.ok(empty.missing.length >= 2);
});

test("PROPOSALS_502B őszinte státuszok", () => {
  assert.equal(PROPOSALS_502B.length, 15);
  assert.ok(PROPOSALS_502B.every((p) => p.id >= 424 && p.id <= 440));
  assert.ok(!PROPOSALS_502B.some((p) => p.id === 434 || p.id === 435));
  const byId = Object.fromEntries(PROPOSALS_502B.map((p) => [p.id, p]));
  assert.equal(byId[424].status, "partial"); // böngészőfüggő hang
  assert.equal(byId[438].status, "partial");
  assert.equal(byId[440].status, "partial"); // közzététel nincs
  const s = proposals502bSummary();
  assert.equal(s.implemented + s.partial + s.planned, 15);
  assert.equal(s.planned, 0);
});

test("handleRound502b magyar parancsok", () => {
  assert.match(handleRound502b("502b lista"), /424–440 élő bekötés/);
  assert.match(handleRound502b("hang állapot"), /pillanatkép kell/);
  assert.match(handleRound502b("hang állapot", { speechEnv: HU_ENV }),
    /STT: ✅/);
  assert.match(handleRound502b("felolvasás terv Jó reggelt!",
    { speechEnv: HU_ENV }), /magyar hang: ✅/);
  assert.match(handleRound502b("átirat értékelés",
    { transcriptError: "no-speech" }), /nem hallatszott beszéd/);
  assert.match(handleRound502b(
    "szójegyzék élő ellenőrzés Nyisd meg a dashboardot"),
    /irányítópult/);
  assert.match(handleRound502b("pszeudo csomag save=Mentés; hi=Szia {name}"),
    /\{name\}/);
  assert.match(handleRound502b("rtl élő ellenőrzés .x{margin-left:8px}"),
    /margin-inline-start/);
  assert.match(handleRound502b("html audit <button></button>"),
    /hozzáférhető név nélkül/);
  assert.match(handleRound502b("kontraszt párok #000000 #ffffff #aaaaaa #ffffff"),
    /javaslat:/);
  assert.match(handleRound502b("mozgás érintés ellenőrzés 44x44 30x48"),
    /30px < 44px/);
  assert.match(handleRound502b("hiba fordítás 404"), /Nem található/);
  assert.match(handleRound502b("hiba fordítás ECONNREFUSED"), /Nincs kapcsolat/);
  assert.match(handleRound502b(
    'színjelölés ellenőrzés <span class="status-ok"></span>'),
    /csak színnel/);
  assert.match(handleRound502b("nyilatkozat valós állapotból",
    { date: "2026-12-27", contact: "a11y@example.hu",
      html: '<html lang="hu"><body><h1>C</h1><button>Mentés</button></body></html>' }),
    /Akadálymentességi nyilatkozat/);
  assert.equal(handleRound502b("valami teljesen más"), null);
  assert.equal(handleRound502b(""), null);
});
