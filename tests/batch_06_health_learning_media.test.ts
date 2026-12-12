import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, beforeEach } from 'node:test';
import { promisify } from 'node:util';
import express from 'express';
import {
  createBatchFlashcard,
  createLearningPlan,
  createOrUpdateResearchDossier,
  deleteReadingListItem,
  explainConceptDualMode,
  filterRssAndPodcastDigest,
  generateNoteQuiz,
  getFlashcardStudyOverview,
  gradeNoteQuiz,
  runLanguagePracticeTurn,
  submitFlashcardReview,
  summarizeArticleOrVideo,
  toggleLearningPlanMilestone,
  translateWithGlossary,
  upsertReadingListItem,
} from '../server/learning/learningContentSuite';
import {
  captionImageAccessible,
  generateCreativeWritingDraft,
  generateGreetingCardSvg,
  generateMoodPlaylist,
  generatePresentationOutline,
  normalizeMediaTagsAndMetadata,
  resizeOrConvertImageSafe,
  scanPhotoCollectionWorkspace,
  synthesizeSpeechLocalOnly,
  transcribeVoiceNoteLocalFirst,
} from '../server/media/mediaCreativeSuite';
import { listFeatureFlags } from '../server/platform/pluginManager';
import { createApiRouter } from '../server/routes/api';
import { createBatch06Router } from '../server/routes/learningHealthMediaRouter';
import { closeWalDatabaseForTests } from '../server/state/sqliteWal';
import {
  createInitialState,
  getState,
  resetInMemoryStateForTests,
  updateState,
} from '../server/state/store';
import {
  HEALTH_NON_MEDICAL_NOTICE_HU,
  addHealthMedicationReminder,
  addHealthRecipe,
  fetchHungarianAirQualityAndPollen,
  generateDietMealPlan,
  generateWeeklyWellnessSummary,
  getEncryptedDietProfile,
  getTodayHydrationSummary,
  importSleepAndStepsExport,
  isHealthCloudAiAllowed,
  listFridgeAlerts,
  logHydrationOrMeal,
  logMedicationIntake,
  logWellnessMoodEntry,
  logWorkoutSession,
  pushMissingIngredientsToShoppingList,
  removeFridgeItem,
  saveEncryptedDietProfile,
  upsertFridgeItem,
} from '../server/wellness/healthLifestyleSuite';

const execFileAsync = promisify(execFile);

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-b06-test-'));
const prevEnv = {
  NOVASWARM_DATA_DIR: process.env.NOVASWARM_DATA_DIR,
  NOVASWARM_AUDIT_JSONL_PATH: process.env.NOVASWARM_AUDIT_JSONL_PATH,
  NOVASWARM_LOGIN_LOCKS_PATH: process.env.NOVASWARM_LOGIN_LOCKS_PATH,
  NOVASWARM_LOCKDOWN_FILE: process.env.NOVASWARM_LOCKDOWN_FILE,
};

process.env.NOVASWARM_DATA_DIR = tmpRoot;
process.env.NOVASWARM_AUDIT_JSONL_PATH = path.join(tmpRoot, 'audit-chain.jsonl');
process.env.NOVASWARM_LOGIN_LOCKS_PATH = path.join(tmpRoot, '.login-locks.json');
process.env.NOVASWARM_LOCKDOWN_FILE = path.join(tmpRoot, 'LOCKDOWN');

beforeEach(() => {
  closeWalDatabaseForTests();
  for (const name of fs.readdirSync(tmpRoot)) {
    fs.rmSync(path.join(tmpRoot, name), { recursive: true, force: true });
  }
  resetInMemoryStateForTests(createInitialState());
});

after(() => {
  closeWalDatabaseForTests();
  resetInMemoryStateForTests();
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

// ============================================================================
// M) EGÉSZSÉG ÉS ÉLETMÓD (F121–F130)
// ============================================================================

test('F121–F125: Medication reminders, Apple/Google CSV/JSON import, hydration/meals, workouts and non-diagnostic weekly summary', () => {
  assert.equal(isHealthCloudAiAllowed(), false);
  assert.match(HEALTH_NON_MEDICAL_NOTICE_HU, /NEM orvosi tanácsadás/i);

  // F121: Gyógyszer / vitamin emlékeztető és bevételi napló
  const med = addHealthMedicationReminder({
    name: 'D3-vitamin',
    dosage: '2000 NE',
    timeOfDay: '08:00',
  });
  assert.equal(med.name, 'D3-vitamin');
  const taken = logMedicationIntake({
    reminderId: med.id,
    status: 'taken',
    dateStr: new Date().toISOString().slice(0, 10),
  });
  assert.equal(taken.log.status, 'taken');
  assert.equal(taken.reminder.takenDates.length, 1);

  const skipped = logMedicationIntake({
    reminderId: med.id,
    status: 'skipped',
    dateStr: new Date().toISOString().slice(0, 10),
  });
  assert.equal(skipped.log.status, 'skipped');
  assert.equal(skipped.reminder.takenDates.length, 0);

  logMedicationIntake({
    reminderId: med.id,
    status: 'taken',
    dateStr: new Date().toISOString().slice(0, 10),
  });

  // F122: Alvás & lépésszám import (CSV + JSON + clamp)
  const todayStr = new Date().toISOString().slice(0, 10);
  const csvRes = importSleepAndStepsExport({
    source: 'apple_csv',
    rawContent: [
      'date;steps;sleepHours;sleepQualityPct;restingHrBpm',
      `${todayStr};8420;7.6;88;58`,
    ].join('\n'),
  });
  assert.equal(csvRes.importedCount, 1);
  assert.equal(csvRes.records[0].steps, 8420);
  assert.equal(csvRes.records[0].sleepHours, 7.6);
  assert.equal(csvRes.records[0].restingHrBpm, 58);

  const jsonRes = importSleepAndStepsExport({
    source: 'google_fit',
    rawContent: JSON.stringify([
      { date: '2026-05-01', steps: -150, sleepHours: 30, sleepQualityPct: 140 },
    ]),
  });
  assert.equal(jsonRes.importedCount, 1);
  assert.equal(jsonRes.records[0].steps, 0);
  assert.equal(jsonRes.records[0].sleepHours, 24);
  assert.equal(jsonRes.records[0].sleepQualityPct, 100);

  // F123: Vízfogyasztás és étkezési napló
  logHydrationOrMeal({ date: todayStr, kind: 'water', waterMl: 250 });
  logHydrationOrMeal({ date: todayStr, kind: 'water', waterMl: 500 });
  logHydrationOrMeal({
    date: todayStr,
    kind: 'meal',
    label: 'Zabkása',
    caloriesKcal: 420,
    proteinG: 18,
    carbsG: 62,
    fatG: 9,
  });
  const hyd = getTodayHydrationSummary(todayStr);
  assert.equal(hyd.totalWaterMl, 750);
  assert.equal(hyd.totalCaloriesKcal, 420);
  assert.equal(hyd.proteinG, 18);

  // F124: Edzésnapló
  const wrk = logWorkoutSession({
    date: todayStr,
    activityType: 'futás',
    durationMin: 35,
    distanceKm: 5.2,
    caloriesBurned: 360,
  });
  assert.equal(wrk.durationMin, 35);

  // F125: Heti jólléti összefoglaló (szigorúan nem diagnosztikus)
  const weekly = generateWeeklyWellnessSummary();
  assert.equal(weekly.nonDiagnostic, true);
  assert.equal(weekly.workoutSessionsCount, 1);
  assert.equal(weekly.totalWorkoutMinutes, 35);
  assert.equal(weekly.medicationTakenLogsCount, 2);
  assert.match(weekly.summaryMarkdown, /NEM orvosi tanácsadás/i);
});

test('F126–F130: Fridge expiry alerts, recipe->shopping list push, vault-encrypted diet profile, Open-Meteo SSRF/fallback & local mood log', async () => {
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const in2d = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const in14d = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);

  const milk = upsertFridgeItem({
    name: 'Tej',
    qty: '1',
    unit: 'l',
    category: 'tejtermék',
    expiresAt: yesterday,
  });
  const tofu = upsertFridgeItem({
    name: 'Tofu',
    qty: '200',
    unit: 'g',
    category: 'zöldség-gyümölcs',
    expiresAt: in2d,
  });
  upsertFridgeItem({
    name: 'Földimogyoró vaj',
    qty: '1',
    unit: 'üveg',
    category: 'egyéb',
    expiresAt: in14d,
  });

  const alerts = listFridgeAlerts();
  assert.equal(alerts.find((a) => a.id === milk.id)?.alertLevel, 'expired');
  assert.equal(alerts.find((a) => a.id === tofu.id)?.alertLevel, 'soon_3d');

  // F126: Receptgyűjtő -> hiányzó hozzávalók a Bevásárlólistára
  const recSafe = addHealthRecipe({
    title: 'Zöldséges Tofu Tál',
    prepTimeMin: 20,
    ingredients: [
      { name: 'Tofu', qty: '200', unit: 'g' },
      { name: 'Jázmin rizs', qty: '250', unit: 'g' },
    ],
  });
  const recAllergen = addHealthRecipe({
    title: 'Mogyorós Smoothie',
    prepTimeMin: 5,
    ingredients: [{ name: 'Földimogyoró vaj', qty: '2', unit: 'ek' }],
  });

  const pushed = pushMissingIngredientsToShoppingList(recSafe.id, 'Bevásárlólista');
  assert.deepEqual(pushed.alreadyInFridge, ['Tofu']);
  assert.equal(pushed.addedItems.length, 1);
  assert.match(pushed.addedItems[0], /Jázmin rizs/);
  assert.ok(
    (getState().sharedLists || []).some(
      (sl) => sl.name === 'Bevásárlólista' && sl.items.some((it) => it.text.includes('Jázmin rizs'))
    )
  );

  // F128: Vault-titkosított étrend és allergia-profil (NEM kerül sima .state.json-ba!)
  const allergenSecret = 'földimogyoró';
  saveEncryptedDietProfile({
    dietType: 'vegetáriánus',
    allergies: [allergenSecret, 'kagyló'],
    dislikedIngredients: ['kömény'],
    dailyCalorieTarget: 2050,
    dailyWaterTargetMl: 2600,
    notes: 'Szigorúan privát allergia profil',
  });
  assert.equal(getState().settings.healthDietProfileConfigured, true);

  const rawStatePath = path.join(tmpRoot, '.state.json');
  if (fs.existsSync(rawStatePath)) {
    const rawStateText = fs.readFileSync(rawStatePath, 'utf8');
    assert.equal(
      rawStateText.includes(allergenSecret),
      false,
      'Allergének nem kerülhetnek nyersen a .state.json-ba'
    );
  }
  const vaultPath = path.join(tmpRoot, '.secrets.vault.json');
  assert.equal(fs.existsSync(vaultPath), true, 'Titkosított vault fájlnak léteznie kell');
  assert.equal(
    fs.readFileSync(vaultPath, 'utf8').includes(allergenSecret),
    false,
    'Allergén nem lehet nyers szövegként a vault fájlban sem'
  );

  const decryptedProfile = getEncryptedDietProfile();
  assert.ok(decryptedProfile?.allergies.includes(allergenSecret));

  const plan = generateDietMealPlan(3);
  assert.equal(plan.usedCloudAi, false);
  assert.equal(plan.excludedAllergensCount, 3);
  assert.equal(
    plan.plan.some((p) => p.suggestion.includes(recAllergen.title)),
    false
  );
  assert.ok(plan.plan.some((p) => p.suggestion.includes(recSafe.title)));

  // Hűtő törlés
  assert.equal(removeFridgeItem(milk.id), true);

  // F129: Open-Meteo SSRF védelem + mocked live válasz + offline fallback
  await assert.rejects(
    () =>
      fetchHungarianAirQualityAndPollen({
        customApiUrl: 'http://169.254.169.254/latest/meta-data',
      }),
    /Tiltott|SSRF|privát|belső/i
  );

  const liveAir = await fetchHungarianAirQualityAndPollen({
    location: 'Szeged',
    fetchFn: async () =>
      new Response(
        JSON.stringify({
          hourly: {
            european_aqi: [64],
            pm2_5: [19.4],
            pm10: [31.2],
            birch_pollen: [12],
            grass_pollen: [55],
            ragweed_pollen: [8],
            mugwort_pollen: [2],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      ),
  });
  assert.equal(liveAir.networkSource, 'live_open_meteo');
  assert.equal(liveAir.snapshot.level, 'poor');
  assert.equal(liveAir.snapshot.location, 'Szeged');

  const offlineAir = await fetchHungarianAirQualityAndPollen({
    location: 'Szeged',
    forceOfflineFallback: true,
  });
  assert.equal(offlineAir.networkSource, 'offline_cache');
  assert.equal(offlineAir.snapshot.aqiEu, 64);

  // F130: Lokális hangulatnapló (nem diagnózis)
  const mood = logWellnessMoodEntry({
    moodScore: 5,
    energyScore: 4,
    tags: ['séta', 'pihent'],
    note: 'Jó nap',
  });
  assert.equal(mood.nonDiagnostic, true);
  assert.equal(mood.moodScore, 5);
});

// ============================================================================
// N) TANULÁS ÉS TARTALOM (F131–F140)
// ============================================================================

test('F131–F140: Flashcards SM-2, language tutor, SSRF-safe summarizer, reading list, RSS filter, quiz, dual explainer, research dossier, glossary translator & learning plan', async () => {
  // F131: SM-2 kártyák
  const card = createBatchFlashcard({
    front: 'Mi az AES-256-GCM?',
    back: 'Hitelesített szimmetrikus titkosítás',
    tags: ['sec'],
  });
  const ovBefore = getFlashcardStudyOverview();
  assert.equal(ovBefore.totalCards, 1);
  assert.equal(ovBefore.dueNowCount, 1);
  const reviewed = submitFlashcardReview(card.id, 5);
  assert.ok(reviewed);
  assert.equal(reviewed.repetitions, 1);

  // F132: Nyelvgyakorló beszélgetőtárs (offline fallback router hiba nélkül)
  const langSes = await runLanguagePracticeTurn({
    language: 'en',
    cefrLevel: 'B2',
    scenario: 'Állásinterjú',
    userMessage: 'I have three years experience with Raspberry Pi clusters.',
    skipAi: true,
  });
  assert.equal(langSes.turns.length, 2);
  assert.equal(langSes.cefrLevel, 'B2');

  // F133: Cikk/videó összefoglaló SSRF blokkolás + untrustedExternal jelzés
  await assert.rejects(
    () => summarizeArticleOrVideo({ url: 'http://169.254.169.254/latest/meta-data' }),
    /Blokkolt|Tiltott|SSRF/i
  );
  const summary = await summarizeArticleOrVideo({
    title: 'Raspberry Pi 5 NVMe útmutató',
    rawText:
      'A PCIe Gen 3 bekapcsolása jelentősen gyorsítja az NVMe tárhelyet. A megfelelő hűtés azonban elengedhetetlen a tartós terhelés során.',
    skipAi: true,
  });
  assert.equal(summary.untrustedExternal, true);
  assert.ok(summary.keyTakeaways.length >= 1);

  // F134: Olvasási lista CRUD
  const readItem = upsertReadingListItem({
    title: 'Clean Architecture',
    kind: 'book',
    progressPct: 45,
  });
  assert.equal(readItem.status, 'reading');
  const doneRead = upsertReadingListItem({
    id: readItem.id,
    title: 'Clean Architecture',
    progressPct: 100,
  });
  assert.equal(doneRead.status, 'finished');
  assert.equal(deleteReadingListItem(readItem.id), true);

  // F135: RSS / podcast témakör-szűrő
  const digest = filterRssAndPodcastDigest({
    keywords: ['raspberry'],
    extraItems: [
      {
        title: 'Raspberry Pi OS Trixie újdonságok',
        link: 'https://example.org/pi',
        summary: 'Gyorsabb boot idő',
      },
      {
        title: 'Kertészeti tippek tavaszra',
        link: 'https://example.org/garden',
        summary: 'Metszési tanácsok',
      },
    ],
  });
  assert.equal(digest.matchedCount, 1);
  assert.match(digest.digestMarkdown, /Raspberry Pi OS/);

  // F136: Jegyzetből kvíz + kiértékelés
  const quiz = generateNoteQuiz({
    title: 'Hálózati alapok kvíz',
    sourceText:
      'Az RFC1918 címek kizárólag privát belső hálózatokban használhatók. A DNS névfeloldás IP-címre fordítja a tartományneveket.',
  });
  assert.equal(quiz.questions.length, 2);
  const graded = gradeNoteQuiz(
    quiz.id,
    quiz.questions.map((q) => q.correctIndex)
  );
  assert.equal(graded.scorePct, 100);
  assert.equal(graded.correctCount, 2);

  // F137: Kettős magyarázó
  const exp = await explainConceptDualMode({ topic: 'Zero Trust hálózat', skipAi: true });
  assert.match(exp.simpleMarkdown, /Zero Trust/);
  assert.match(exp.expertMarkdown, /Zero Trust/);
  assert.ok(exp.analogies.length >= 2);

  // F138: Többforrásos kutatási dosszié + SSRF védelem
  await assert.rejects(
    () =>
      createOrUpdateResearchDossier({
        title: 'SSRF Dosszié',
        question: 'Mi történik cloud metadata IP esetén?',
        newSource: {
          label: 'Metadata',
          url: 'http://169.254.169.254/latest/meta-data',
          excerpt: 'Secret',
        },
      }),
    /Blokkolt|Tiltott|SSRF/i
  );
  const dossier = await createOrUpdateResearchDossier({
    title: 'Helyi LLM kvantálás',
    question: 'Melyik kvantálás fér el 2 GB RAM-on?',
    newSource: {
      label: 'Ollama Docs',
      url: 'https://ollama.com/library',
      excerpt: 'A Q4_K_M 1.5B modell ~1.1 GB RAM-ot használ.',
    },
    skipAi: true,
  });
  assert.equal(dossier.sources.length, 1);
  assert.match(dossier.synthesisMarkdown, /Ollama Docs/);

  // F139: Szójegyzék-alapú dokumentumfordító
  updateState((s) => {
    s.glossaryTerms = s.glossaryTerms || [];
    s.glossaryTerms.push({
      id: 'gl-1',
      term: 'Watchdog',
      definition: 'Őrszem folyamat',
      domain: 'Rendszer',
      createdAt: new Date().toISOString(),
    });
  });
  const tr = await translateWithGlossary({
    sourceLang: 'en',
    targetLang: 'hu',
    sourceText: 'The Watchdog checks healthz every 15 seconds.',
    skipAi: true,
  });
  assert.ok(tr.appliedGlossaryTerms.includes('Watchdog'));
  assert.match(tr.translatedText, /Watchdog/);

  // F140: Tanulási terv és mérföldkő-pipálás
  const lplan = createLearningPlan({
    goal: 'TypeScript mesterkurzus',
    targetSkill: 'TypeScript',
    weeks: 4,
    weeklyHours: 6,
  });
  assert.equal(lplan.milestones.length, 4);
  const toggled = toggleLearningPlanMilestone(lplan.id, lplan.milestones[0].id);
  assert.equal(toggled.milestones[0].done, true);
});

// ============================================================================
// O) MÉDIA ÉS KREATÍV (F141–F150)
// ============================================================================

test('F141–F150: Voice transcription, Pi-RAM image caption, workspace photo dedupe, safe SVG resize, playlist, TTS, Marp slides, metadata normalizer, XSS-safe SVG card & writing assistant', async () => {
  // F141: Hangjegyzet-átírás fejezetekkel
  const vnt = await transcribeVoiceNoteLocalFirst({
    label: 'Esti ötletek',
    transcriptText:
      'Első pont a Pi hőmérséklet mérése. Második pont a biztonsági mentés ellenőrzése.',
  });
  assert.equal(vnt.localOnly, true);
  assert.equal(vnt.chapters.length, 2);

  // F142: Képleírás és Pi RAM guard fallback
  const dummyPng = Buffer.from(
    '89504e470d0a1a0a0000000d494844520000001000000010080200000090916836',
    'hex'
  ).toString('base64');
  const cap = await captionImageAccessible({
    label: 'Nappali kamera',
    imageBase64: dummyPng,
    mimeType: 'image/png',
  });
  assert.equal(cap.localOnly, true);
  assert.ok(cap.altText.includes('Nappali kamera'));

  // F143: Helyi fotógyűjtemény-rendező (SHA-256 duplikátumok + path traversal tiltás)
  assert.throws(
    () => scanPhotoCollectionWorkspace({ relativeDir: '../../etc' }),
    /munkaterületen kívül/i
  );
  const photosDir = path.join(tmpRoot, 'photos');
  fs.mkdirSync(photosDir, { recursive: true });
  const sameContent = Buffer.from('FAKE_PNG_BYTES_IDENTICAL_123456');
  fs.writeFileSync(path.join(photosDir, 'a.png'), sameContent);
  fs.writeFileSync(path.join(photosDir, 'b_dup.png'), sameContent);
  fs.writeFileSync(path.join(photosDir, 'c_unique.jpg'), Buffer.from('DIFFERENT_JPG_999'));

  const photoRep = scanPhotoCollectionWorkspace({ relativeDir: 'photos', dryRun: true });
  assert.equal(photoRep.dryRun, true);
  assert.equal(photoRep.totalFiles, 3);
  assert.equal(photoRep.duplicateGroups.length, 1);
  assert.equal(photoRep.duplicateGroups[0].files.length, 2);

  // F144: Képméretezés (SVG script strip + tiszta méretezés)
  const svgRes = resizeOrConvertImageSafe({
    svgText:
      '<svg width="800" height="600"><script>alert(1)</script><rect width="100" height="100"/></svg>',
    targetFormat: 'svg',
    maxWidth: 320,
    maxHeight: 240,
  });
  assert.equal(svgRes.ok, true);
  assert.equal(svgRes.engine, 'pure_svg_scaler');
  const decodedSvg = Buffer.from(svgRes.outputBase64 || '', 'base64').toString('utf8');
  assert.equal(decodedSvg.includes('<script>'), false);
  assert.match(decodedSvg, /width="320"/);

  // F145: Hangulat-lejátszási lista + M3U
  const pl = generateMoodPlaylist({ mood: 'Fókuszált', activity: 'Kódolás' });
  assert.equal(pl.tracks.length, 3);
  assert.match(pl.m3uText, /#EXTM3U/);

  // F146: Szövegfelolvasó helyi / WebSpeech tartalékkal
  const tts = synthesizeSpeechLocalOnly({ text: 'Jó reggelt, a rendszer állapota zöld.' });
  assert.equal(tts.ok, true);
  assert.ok(tts.engine.startsWith('local:') || tts.browserSpeechFallback === true);

  // F147: Marp prezentáció-vázlat
  const deck = await generatePresentationOutline({
    topic: 'Otthoni Energiaoptimalizálás',
    audience: 'Család',
    slideCount: 4,
    skipAi: true,
  });
  assert.equal(deck.slideCount, 4);
  assert.match(deck.markdownMarp, /marp: true/);

  // F148: Metaadat és fájlnév normalizáló
  const norm = normalizeMediaTagsAndMetadata({
    filename: 'Nyári Kirándulás Mátra (2026)!!.JPG',
    tags: ['  Természet Fotó ', '2026'],
    year: 2026,
  });
  assert.equal(norm.normalizedFilename, 'nyari-kirandulas-matra-2026.jpg');
  assert.ok(norm.tags.includes('természet-fotó'));

  // F149: Ünnepi képeslap generátor XSS XML escape ellenőrzéssel
  const card = generateGreetingCardSvg({
    occasion: 'Születésnap <script>alert(1)</script>',
    recipient: 'Anna & Béla',
    sender: 'Gábor',
    message: 'Boldog szülinapot "100%" örömmel!',
    palette: 'warm_gold',
  });
  assert.equal(card.svgDataUrl.startsWith('data:image/svg+xml;charset=utf-8,'), true);
  const rawCardSvg = decodeURIComponent(
    card.svgDataUrl.replace('data:image/svg+xml;charset=utf-8,', '')
  );
  assert.equal(rawCardSvg.includes('<script>'), false);
  assert.match(rawCardSvg, /&lt;script&gt;/);
  assert.match(rawCardSvg, /Anna &amp; Béla/);

  // F150: Kreatív író-asszisztens sablonokkal
  const draft = await generateCreativeWritingDraft({
    template: 'newsletter',
    topic: 'Tavaszi rendszerfrissítés',
    tone: 'közvetlen',
    skipAi: true,
  });
  assert.equal(draft.template, 'newsletter');
  assert.ok(draft.wordCount > 5);
  assert.match(draft.contentMarkdown, /Tavaszi rendszerfrissítés/);
});

// ============================================================================
// HTTP ROUTER, TAMPER GUARD, FEATURE FLAGS & CLI PARITY
// ============================================================================

test('Batch 06 Feature Flags, HTTP API endpoints, healthCloudAiAllowed tamper guard & CLI subcommands', async () => {
  const flags = listFeatureFlags();
  assert.ok(flags.some((f) => f.id === 'wellness.healthStudio'));
  assert.ok(flags.some((f) => f.id === 'learning.contentStudio'));
  assert.ok(flags.some((f) => f.id === 'media.creativeStudio'));
  assert.ok(flags.some((f) => f.id === 'media.localVisionCaption'));

  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createApiRouter(() => {})
  );
  app.use(
    '/api/batch06',
    createBatch06Router(() => {})
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Agent tool kérés NEM kapcsolhatja be a healthCloudAiAllowed beállítást
    const tamperRes = await fetch(`${base}/api/settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-novaswarm-tool': 'agent-runtime',
      },
      body: JSON.stringify({ healthCloudAiAllowed: true }),
    });
    assert.equal(tamperRes.status, 200);
    assert.equal(getState().settings.healthCloudAiAllowed, false);

    // 2. Egészség overview + víz naplózás
    const waterRes = await fetch(`${base}/api/batch06/health/hydration-meal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'water', waterMl: 250 }),
    });
    assert.equal(waterRes.status, 200);

    const hOv = await fetch(`${base}/api/batch06/health/overview`);
    assert.equal(hOv.status, 200);
    const hJson = (await hOv.json()) as {
      notice: string;
      cloudAiAllowed: boolean;
      todayHydration: { totalWaterMl: number };
    };
    assert.match(hJson.notice, /NEM orvosi tanácsadás/i);
    assert.equal(hJson.cloudAiAllowed, false);
    assert.equal(hJson.todayHydration.totalWaterMl, 250);

    // 3. Tanulás overview & flashcard POST
    const fcRes = await fetch(`${base}/api/batch06/learning/flashcards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ front: 'HTTP próba kérdés', back: 'HTTP válasz' }),
    });
    assert.equal(fcRes.status, 200);

    const lOv = await fetch(`${base}/api/batch06/learning/overview`);
    assert.equal(lOv.status, 200);
    const lJson = (await lOv.json()) as { flashcardsOverview: { totalCards: number } };
    assert.equal(lJson.flashcardsOverview.totalCards, 1);

    // 4. Média overview & képeslap POST
    const cardRes = await fetch(`${base}/api/batch06/media/greeting-cards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ occasion: 'Ünnep', recipient: 'Csapat', message: 'Szép munkát!' }),
    });
    assert.equal(cardRes.status, 200);

    const mOv = await fetch(`${base}/api/batch06/media/overview`);
    assert.equal(mOv.status, 200);
    const mJson = (await mOv.json()) as { greetingCards: unknown[] };
    assert.equal(mJson.greetingCards.length, 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // CLI parancsok ellenőrzése (health-summary, study-due, media-dedupe)
  const tsxBin = path.resolve(process.cwd(), 'node_modules/.bin/tsx');
  const cliScript = path.resolve(process.cwd(), 'scripts/novaswarm-cli.ts');
  const cliEnv = {
    ...process.env,
    NOVASWARM_DATA_DIR: tmpRoot,
    NOVASWARM_AUDIT_JSONL_PATH: path.join(tmpRoot, 'audit-chain.jsonl'),
  };

  const hCli = await execFileAsync(tsxBin, [cliScript, 'health-summary'], {
    env: cliEnv,
    cwd: process.cwd(),
  });
  assert.match(hCli.stdout, /NEM orvosi tanácsadás/i);
  assert.match(hCli.stdout, /Mai hidratáció: 250/);

  const sCli = await execFileAsync(tsxBin, [cliScript, 'study-due'], {
    env: cliEnv,
    cwd: process.cwd(),
  });
  assert.match(sCli.stdout, /Tanulás \(SM-2\): Összes kártya=1/);

  const mCli = await execFileAsync(tsxBin, [cliScript, 'media-dedupe', '.'], {
    env: cliEnv,
    cwd: process.cwd(),
  });
  assert.match(mCli.stdout, /Média duplikátum-ellenőrzés/);
});
