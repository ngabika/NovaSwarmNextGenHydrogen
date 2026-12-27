import test from "node:test";
import assert from "node:assert/strict";
import {
  PROPOSALS_C, proposalsCSummary, searchConversation, firstUnreadIndex,
  pinnedMessages, collapseLongAnswer, extractCodeBlocks, markdownTableToCards,
  statusBarText, searchCommandHelp, renderPromptTemplate, inQuietHours,
  notificationDecision, batchNotifications, offlineQueueEnqueue,
  transcriptApproval, cleanOcrText, markUncertainOcr, extractInvoiceFields,
  ocrTableToCsv, filterFiles, findDuplicateFiles, uploadSizeCheck,
  dangerousAttachment, formatSourceCards, factConfidence, expandQueryVisible,
  assessLink, passwordFieldDecision, formPreview, downloadQuarantineDecision,
  rateLimitDecision, findDuplicateMemories, memorySummaryCandidates,
  detectContradictions, typoSuggestions, explainMemoryHit, exportableMemories,
  unifiedSearch, pwaManifest, pwaManifestJson, serviceWorkerSource,
  adaptivePollingMs, bugReportRedaction, searchSettings,
  accessibilityChecklistText, handleRound500c,
} from "../dist/server/system/round500c.js";

test("PROPOSALS_C: 201-300 teljes, oszinte statuszok", () => {
  assert.equal(PROPOSALS_C.length, 100);
  assert.equal(PROPOSALS_C[0].id, 201);
  assert.equal(PROPOSALS_C[99].id, 300);
  assert.equal(new Set(PROPOSALS_C.map((p) => p.id)).size, 100);
  assert.ok(PROPOSALS_C.every((p) =>
    ["implemented-core", "prepared-gated"].includes(p.status) && p.title && p.note));
  assert.equal(PROPOSALS_C.find((p) => p.id === 290).status, "prepared-gated");
  assert.equal(PROPOSALS_C.find((p) => p.id === 204).status, "implemented-core");
  assert.match(proposalsCSummary(), /100 javaslat/);
});

test("beszelgetes-kereses szurokkel es olvasatlan pozicio", () => {
  const msgs = [
    { sender: "Gábor", text: "A Telekom számla megérkezett", at: "2026-12-20" },
    { sender: "NovaSwarm", text: "Számla rögzítve, határidő december 28", at: "2026-12-20" },
    { sender: "Gábor", text: "Köszönöm", at: "2026-12-21" },
  ];
  assert.equal(searchConversation(msgs, "számla").length, 2);
  assert.equal(searchConversation(msgs, "számla", { sender: "Gábor" }).length, 1);
  assert.equal(searchConversation(msgs, "számla", { from: "2026-12-21" }).length, 0);
  assert.equal(firstUnreadIndex(3, 1), 2);
  assert.equal(firstUnreadIndex(3, 2), null);
  assert.equal(pinnedMessages([{ text: "a", pinned: true }, { text: "b" }]).length, 1);
});

test("allapotsav koltseggel, adat nelkul oszinte", () => {
  const s = statusBarText({ model: "haiku", task: "keresés", costUsd: 0.0123, dailyLimitUsd: 1 });
  assert.match(s, /modell: haiku/);
  assert.match(s, /\$0\.0123 \/ \$1\.00 napi keret/);
  assert.match(statusBarText({}), /nincs adat/);
});

test("osszecsukhato valasz, kodblokk, tablazat kartya", () => {
  const long = "# Cím\n" + "x".repeat(1000) + "\n# Második\nszöveg";
  const c = collapseLongAnswer(long, 100);
  assert.equal(c.collapsed, true);
  assert.equal(c.sections.length, 2);
  const blocks = extractCodeBlocks("```ts\nconst a = 1;\n```");
  assert.equal(blocks[0].filename, "kodblokk-1.ts");
  const cards = markdownTableToCards("| Név | Ár |\n|---|---|\n| Kenyér | 500 |");
  assert.deepEqual(cards, ["Név: Kenyér · Ár: 500"]);
});

test("parancs-sugo kereses es prompt-sablon", () => {
  assert.ok(searchCommandHelp("link").some((c) => c.command.includes("link")));
  assert.ok(searchCommandHelp("").length >= 10);
  const r = renderPromptTemplate("Szia {{nev}}, {{datum}}", { nev: "Gábor" });
  assert.equal(r.text, "Szia Gábor, {{datum}}");
  assert.deepEqual(r.missing, ["datum"]);
});

test("csendes idoszak es ertesites-kotegeles", () => {
  assert.equal(inQuietHours(23), true);
  assert.equal(inQuietHours(3), true);
  assert.equal(inQuietHours(12), false);
  assert.equal(notificationDecision({ title: "hír" }, { hour: 23 }).action, "batch");
  assert.equal(notificationDecision({ title: "tűz", priority: "critical" }, { hour: 23 }).action, "deliver-critical");
  assert.equal(notificationDecision({ title: "x", category: "család" },
    { hour: 23, exceptions: ["család"] }).action, "deliver");
  assert.match(batchNotifications([
    { title: "a", category: "számla" }, { title: "b", category: "számla" },
  ]), /számla \(2\)/);
  const q = offlineQueueEnqueue([{ id: "1" }], { id: "1" });
  assert.equal(q.added, false);
});

test("hang-atirat jovahagyas es OCR tisztitas/bizonytalansag", () => {
  assert.equal(transcriptApproval("  szia   világ ", 0.5).needsApproval, true);
  assert.match(transcriptApproval("szia", 0.5).warning, /Alacsony/);
  assert.equal(cleanOcrText("Összeg: 1O 5l0 Ft"), "Összeg: 10 510 Ft");
  const marked = markUncertainOcr([
    { word: "számla", confidence: 0.95 }, { word: "határidő", confidence: 0.4 },
  ]);
  assert.deepEqual(marked.uncertain, ["határidő"]);
  assert.match(marked.text, /\[\?határidő\]/);
});

test("szamla mezo kinyeres OCR-szovegbol", () => {
  const inv = extractInvoiceFields(
    "Szolgáltató: MVM Next\nSzámlaszám: INV-2026-123\nÖsszesen: 23 625 Ft\nHatáridő: 2026.12.29.");
  assert.equal(inv.issuer, "MVM Next");
  assert.equal(inv.invoiceNumber, "INV-2026-123");
  assert.equal(inv.totalFt, 23625);
  assert.equal(inv.dueDate, "2026-12-29");
  assert.equal(ocrTableToCsv("a  b\nc  d"), "a;b\nc;d");
});

test("fajlkereses szuro es duplikatum-jeloles", () => {
  const files = [
    { name: "szamla.pdf", size: 100, hash: "h1", content: "Telekom díj" },
    { name: "szamla-masolat.pdf", size: 100, hash: "h1", content: "Telekom díj" },
    { name: "kep.png", size: 5000, hash: "h2" },
  ];
  assert.equal(filterFiles(files, { ext: "pdf" }).length, 2);
  assert.equal(filterFiles(files, { contentQuery: "telekom" }).length, 2);
  assert.equal(filterFiles(files, { minSize: 1000 }).length, 1);
  const dups = findDuplicateFiles(files);
  assert.equal(dups.length, 1);
  assert.equal(dups[0].basis, "azonos hash");
  assert.equal(uploadSizeCheck(60 * 1048576).ok, false);
  assert.equal(dangerousAttachment("szamla.pdf.exe").dangerous, true);
  assert.equal(dangerousAttachment("szamla.pdf").dangerous, false);
});

test("forraskartya es ketforrasos tenyjeloles", () => {
  const cards = formatSourceCards([
    { title: "Cikk", url: "https://pelda.hu/a", date: "2026-12-01" },
    { title: "Cikk", url: "https://pelda.hu/a" },
  ]);
  assert.match(cards, /\[1\] Cikk/);
  assert.equal((cards.match(/\[1\]/g) || []).length, 1);
  assert.equal(factConfidence("állítás", [
    { title: "a", url: "https://a.hu/1" }, { title: "b", url: "https://b.hu/2" },
  ]).level, "two-source");
  assert.equal(factConfidence("állítás", [
    { title: "a", url: "https://a.hu/1" }, { title: "a2", url: "https://www.a.hu/2" },
  ]).level, "single-source");
  assert.equal(factConfidence("állítás", []).level, "unsourced");
  assert.ok(expandQueryVisible("kocsi ára").added.includes("autó"));
});

test("linkbiztonsag: phishing jelek", () => {
  assert.equal(assessLink("https://www.telekom.hu/ugyfelszolgalat").level, "ok");
  assert.equal(assessLink("http://telekom-belepes.xyz/login").level, "danger");
  assert.equal(assessLink("https://bit.ly/abc").level, "caution");
  assert.equal(assessLink("https://pelda.hu", "telekom.hu").level, "danger");
  assert.equal(assessLink("nem-url").level, "danger");
});

test("jelszomezo megallas es urlap-elonezet", () => {
  const stop = passwordFieldDecision([{ name: "user" }, { type: "password" }]);
  assert.equal(stop.action, "stop-handover");
  assert.match(stop.text, /soha nem tölt ki/);
  assert.equal(passwordFieldDecision([{ name: "kereses" }]).action, "preview-with-approval");
  assert.match(formPreview([{ label: "Jelszó", type: "password", value: "titok" }]), /••••/);
  assert.equal(downloadQuarantineDecision("program.exe").action, "quarantine");
  assert.equal(rateLimitDecision({ robotsAllowed: false }).allowed, false);
});

test("memoria dedup, ellentmondas, elavulas, privat", () => {
  const mems = [
    { text: "A Telekom számla határideje december 28", source: "chat", at: "2026-12-20" },
    { text: "A Telekom számla határideje december 28-án van", source: "chat", at: "2026-12-21" },
    { text: "Régi ár 5000 Ft", expiresAt: "2026-01-01", confidence: 0.9 },
    { text: "Titkos jegyzet", private: true },
  ];
  assert.ok(findDuplicateMemories(mems, 0.6).length >= 1);
  assert.ok(memorySummaryCandidates(mems, "2026-12-27")
    .some((c) => /elavult/.test(c.reason)));
  assert.equal(exportableMemories(mems).length, 3);
  const contra = detectContradictions([
    { text: "A router WPS funkciója be van kapcsolva mindig" },
    { text: "A router WPS funkciója nem be van kapcsolva mindig" },
  ]);
  assert.ok(contra.length >= 1);
  assert.ok(typoSuggestions("szamla", ["számla", "számlák", "alma"]).length >= 1);
  assert.match(explainMemoryHit(mems[0], "telekom"), /Találat oka/);
});

test("egyseges kereses csoportositva", () => {
  const out = unifiedSearch("számla", {
    messages: [{ sender: "Gábor", text: "számla jött" }],
    files: [{ name: "a.pdf", content: "számla tartalom" }],
    memories: [{ text: "számla határidő", source: "chat" }],
  });
  assert.match(out, /Beszélgetés \(1\)/);
  assert.match(out, /Fájlok \(1\)/);
  assert.match(out, /Memória \(1\)/);
});

test("PWA manifest es service worker generator", () => {
  const m = pwaManifest();
  assert.equal(m.display, "standalone");
  assert.equal(m.lang, "hu");
  assert.ok(Array.isArray(m.icons) && m.icons.length >= 2);
  assert.doesNotThrow(() => JSON.parse(pwaManifestJson()));
  const sw = serviceWorkerSource("teszt-v1", ["/", "/index.html"]);
  assert.match(sw, /teszt-v1/);
  assert.match(sw, /addEventListener\("fetch"/);
  assert.match(sw, /offline: true/);
  assert.equal(adaptivePollingMs({ visible: false }), 30000);
  assert.equal(adaptivePollingMs({ visible: true }), 3000);
});

test("hibajelentes szures, beallitas-kereso, akadalymentesseg", () => {
  const redacted = bugReportRedaction("email: a@b.hu token=abc123 jelszó: titok");
  assert.doesNotMatch(redacted, /a@b\.hu|abc123|titok/);
  assert.ok(searchSettings("csendes").some((s) => s.key === "quiet"));
  assert.match(accessibilityChecklistText([true]), /✅/);
});

test("handleRound500c magyar parancsok", () => {
  assert.match(handleRound500c("állapotsáv", { model: "haiku", costUsd: 0.5 }), /haiku/);
  assert.match(handleRound500c("beszélgetésben keresd: számla", {
    messages: [{ sender: "Gábor", text: "számla jött" }],
  }), /Gábor/);
  assert.match(handleRound500c("link ellenőrzés http://telekom-belepes.xyz/"), /Linkellenőrzés/);
  assert.match(handleRound500c("jelszómező szabály"), /Megállás/);
  assert.match(handleRound500c("csendes időszak", { hour: 23 }), /csendes időszak/);
  assert.match(handleRound500c("pwa manifest"), /"display": "standalone"/);
  assert.match(handleRound500c("ocr tisztítás: Összesen: 10 000 Ft Határidő: 2027.01.15."),
    /10 000 Ft/);
  assert.match(handleRound500c("QR párosítás"), /prepared-gated/);
  assert.match(handleRound500c("javaslatok 201-300"), /100 javaslat/);
  assert.equal(handleRound500c("mesélj egy viccet"), null);
  assert.equal(handleRound500c(""), null);
});
