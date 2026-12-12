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
} from '../learning/learningContentSuite';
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
} from '../media/mediaCreativeSuite';
import { isFeatureFlagEnabled } from '../platform/pluginManager';
import { recordAnonymizedError } from '../platform/reliabilityAndDiagnostics';
import { getState } from '../state/store';
import {
  addHealthMedicationReminder,
  addHealthRecipe,
  fetchHungarianAirQualityAndPollen,
  generateDietMealPlan,
  generateWeeklyWellnessSummary,
  getEncryptedDietProfile,
  getTodayHydrationSummary,
  HEALTH_NON_MEDICAL_NOTICE_HU,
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
} from '../wellness/healthLifestyleSuite';

export function createBatch06Router(broadcastEvent: (type: string, payload?: unknown) => void) {
  const router = express.Router();

  const handleErr = (res: express.Response, err: unknown, tag = 'batch06') => {
    const msg = err instanceof Error ? err.message : String(err);
    recordAnonymizedError(msg, 'batch06_api', tag);
    res.status(400).json({ error: msg });
  };

  // ==================== M) EGÉSZSÉG ÉS ÉLETMÓD (F121–F130) ====================
  router.get('/health/overview', (_req, res) => {
    try {
      const s = getState();
      const dietProfile = getEncryptedDietProfile();
      res.json({
        notice: HEALTH_NON_MEDICAL_NOTICE_HU,
        cloudAiAllowed: isHealthCloudAiAllowed(),
        medications: s.medicationReminders || [],
        medicationLogs: s.healthMedicationLogs || [],
        sleepSteps: s.healthSleepSteps || [],
        hydrationMeals: s.hydrationMealLogs || [],
        todayHydration: getTodayHydrationSummary(),
        workouts: s.workoutLogs || [],
        weeklySummary: generateWeeklyWellnessSummary(),
        recipes: s.healthRecipes || [],
        fridgeAlerts: listFridgeAlerts(),
        dietProfileConfigured: Boolean(dietProfile),
        dietProfileSummary: dietProfile
          ? {
              dietType: dietProfile.dietType,
              allergiesCount: dietProfile.allergies.length,
              dailyCalorieTarget: dietProfile.dailyCalorieTarget,
              dailyWaterTargetMl: dietProfile.dailyWaterTargetMl,
              updatedAt: dietProfile.updatedAt,
            }
          : null,
        airQuality: (s.airQualitySnapshots || [])[0] || null,
        moodEntries: s.wellnessMoodEntries || [],
      });
    } catch (err) {
      handleErr(res, err, 'health:overview');
    }
  });

  router.post('/health/medications', (req, res) => {
    try {
      const reminder = addHealthMedicationReminder(req.body || {});
      broadcastEvent('state:updated');
      res.json({ reminder, notice: HEALTH_NON_MEDICAL_NOTICE_HU });
    } catch (err) {
      handleErr(res, err, 'health:medications:add');
    }
  });

  router.post('/health/medications/log', (req, res) => {
    try {
      const result = logMedicationIntake(req.body || {});
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'health:medications:log');
    }
  });

  router.post('/health/sleep-steps/import', (req, res) => {
    try {
      const result = importSleepAndStepsExport(req.body || {});
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'health:sleep:import');
    }
  });

  router.post('/health/hydration-meal', (req, res) => {
    try {
      const entry = logHydrationOrMeal(req.body || {});
      broadcastEvent('state:updated');
      res.json({ entry, todayHydration: getTodayHydrationSummary() });
    } catch (err) {
      handleErr(res, err, 'health:hydration');
    }
  });

  router.post('/health/workouts', (req, res) => {
    try {
      const workout = logWorkoutSession(req.body || {});
      broadcastEvent('state:updated');
      res.json({ workout });
    } catch (err) {
      handleErr(res, err, 'health:workouts');
    }
  });

  router.get('/health/weekly-summary', (_req, res) => {
    try {
      res.json(generateWeeklyWellnessSummary());
    } catch (err) {
      handleErr(res, err, 'health:weekly-summary');
    }
  });

  router.post('/health/recipes', (req, res) => {
    try {
      const recipe = addHealthRecipe(req.body || {});
      broadcastEvent('state:updated');
      res.json({ recipe });
    } catch (err) {
      handleErr(res, err, 'health:recipes');
    }
  });

  router.post('/health/recipes/:id/shopping-list', (req, res) => {
    try {
      const result = pushMissingIngredientsToShoppingList(
        req.params.id,
        typeof (req.body || {}).listName === 'string' ? req.body.listName : undefined
      );
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'health:recipes:shopping');
    }
  });

  router.post('/health/fridge', (req, res) => {
    try {
      const item = upsertFridgeItem(req.body || {});
      broadcastEvent('state:updated');
      res.json({ item, alerts: listFridgeAlerts() });
    } catch (err) {
      handleErr(res, err, 'health:fridge:upsert');
    }
  });

  router.delete('/health/fridge/:id', (req, res) => {
    try {
      const removed = removeFridgeItem(req.params.id);
      if (!removed) return res.status(404).json({ error: 'Hűtő/kamra tétel nem található.' });
      broadcastEvent('state:updated');
      res.json({ ok: true, alerts: listFridgeAlerts() });
    } catch (err) {
      handleErr(res, err, 'health:fridge:delete');
    }
  });

  router.get('/health/diet-profile', (_req, res) => {
    try {
      const profile = getEncryptedDietProfile();
      res.json({ configured: Boolean(profile), profile });
    } catch (err) {
      handleErr(res, err, 'health:diet:get');
    }
  });

  router.post('/health/diet-profile', (req, res) => {
    try {
      const profile = saveEncryptedDietProfile(req.body || {});
      broadcastEvent('state:updated');
      res.json({ ok: true, profile });
    } catch (err) {
      handleErr(res, err, 'health:diet:save');
    }
  });

  router.post('/health/meal-plan', (req, res) => {
    try {
      const days = Number((req.body || {}).days || 3);
      res.json(generateDietMealPlan(days));
    } catch (err) {
      handleErr(res, err, 'health:meal-plan');
    }
  });

  router.post('/health/air-quality', async (req, res) => {
    try {
      const result = await fetchHungarianAirQualityAndPollen(req.body || {});
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'health:air-quality');
    }
  });

  router.post('/health/mood', (req, res) => {
    try {
      const entry = logWellnessMoodEntry(req.body || {});
      broadcastEvent('state:updated');
      res.json({ entry, notice: HEALTH_NON_MEDICAL_NOTICE_HU });
    } catch (err) {
      handleErr(res, err, 'health:mood');
    }
  });

  // ==================== N) TANULÁS ÉS TARTALOM (F131–F140) ====================
  router.get('/learning/overview', (_req, res) => {
    try {
      const s = getState();
      res.json({
        flashcardsOverview: getFlashcardStudyOverview(),
        languageSessions: s.languagePracticeSessions || [],
        contentSummaries: s.contentSummaries || [],
        readingList: s.readingListItems || [],
        rssDigest: filterRssAndPodcastDigest({}),
        quizzes: s.noteQuizzes || [],
        explanations: s.conceptExplanations || [],
        dossiers: s.researchDossiers || [],
        translations: s.translationDrafts || [],
        learningPlans: s.learningPlans || [],
      });
    } catch (err) {
      handleErr(res, err, 'learning:overview');
    }
  });

  router.post('/learning/flashcards', (req, res) => {
    try {
      const card = createBatchFlashcard(req.body || {});
      broadcastEvent('state:updated');
      res.json({ card, flashcardsOverview: getFlashcardStudyOverview() });
    } catch (err) {
      handleErr(res, err, 'learning:flashcards:add');
    }
  });

  router.post('/learning/flashcards/:id/review', (req, res) => {
    try {
      const quality = Math.max(
        0,
        Math.min(5, Math.round(Number((req.body || {}).quality ?? 4)))
      ) as 0 | 1 | 2 | 3 | 4 | 5;
      const card = submitFlashcardReview(req.params.id, quality);
      if (!card) return res.status(404).json({ error: 'Tanulókártya nem található.' });
      broadcastEvent('state:updated');
      res.json({ card, flashcardsOverview: getFlashcardStudyOverview() });
    } catch (err) {
      handleErr(res, err, 'learning:flashcards:review');
    }
  });

  router.post('/learning/language-practice', async (req, res) => {
    try {
      const session = await runLanguagePracticeTurn(req.body || {});
      broadcastEvent('state:updated');
      res.json({ session });
    } catch (err) {
      handleErr(res, err, 'learning:language-practice');
    }
  });

  router.post('/learning/summarize', async (req, res) => {
    try {
      const record = await summarizeArticleOrVideo(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'learning:summarize');
    }
  });

  router.post('/learning/reading-list', (req, res) => {
    try {
      const item = upsertReadingListItem(req.body || {});
      broadcastEvent('state:updated');
      res.json({ item });
    } catch (err) {
      handleErr(res, err, 'learning:reading-list:upsert');
    }
  });

  router.delete('/learning/reading-list/:id', (req, res) => {
    try {
      const removed = deleteReadingListItem(req.params.id);
      if (!removed) return res.status(404).json({ error: 'Olvasási lista tétel nem található.' });
      broadcastEvent('state:updated');
      res.json({ ok: true });
    } catch (err) {
      handleErr(res, err, 'learning:reading-list:delete');
    }
  });

  router.post('/learning/rss-digest', (req, res) => {
    try {
      res.json(filterRssAndPodcastDigest(req.body || {}));
    } catch (err) {
      handleErr(res, err, 'learning:rss-digest');
    }
  });

  router.post('/learning/quizzes', (req, res) => {
    try {
      const quiz = generateNoteQuiz(req.body || {});
      broadcastEvent('state:updated');
      res.json({ quiz });
    } catch (err) {
      handleErr(res, err, 'learning:quizzes:create');
    }
  });

  router.post('/learning/quizzes/:id/grade', (req, res) => {
    try {
      const answers = Array.isArray((req.body || {}).answers) ? (req.body.answers as number[]) : [];
      const result = gradeNoteQuiz(req.params.id, answers);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'learning:quizzes:grade');
    }
  });

  router.post('/learning/explain', async (req, res) => {
    try {
      const record = await explainConceptDualMode(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'learning:explain');
    }
  });

  router.post('/learning/dossiers', async (req, res) => {
    try {
      const dossier = await createOrUpdateResearchDossier(req.body || {});
      broadcastEvent('state:updated');
      res.json({ dossier });
    } catch (err) {
      handleErr(res, err, 'learning:dossiers');
    }
  });

  router.post('/learning/translate', async (req, res) => {
    try {
      const record = await translateWithGlossary(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'learning:translate');
    }
  });

  router.post('/learning/plans', (req, res) => {
    try {
      const plan = createLearningPlan(req.body || {});
      broadcastEvent('state:updated');
      res.json({ plan });
    } catch (err) {
      handleErr(res, err, 'learning:plans:create');
    }
  });

  router.post('/learning/plans/:id/milestones/:msId/toggle', (req, res) => {
    try {
      const plan = toggleLearningPlanMilestone(req.params.id, req.params.msId);
      broadcastEvent('state:updated');
      res.json({ plan });
    } catch (err) {
      handleErr(res, err, 'learning:plans:toggle');
    }
  });

  // ==================== O) MÉDIA ÉS KREATÍV (F141–F150) ====================
  router.get('/media/overview', (_req, res) => {
    try {
      const s = getState();
      res.json({
        localVisionEnabled: isFeatureFlagEnabled('media.localVisionCaption'),
        voiceTranscripts: s.voiceNoteTranscripts || [],
        imageCaptions: s.imageCaptionRecords || [],
        photoReports: s.photoOrganizeReports || [],
        playlists: s.playlistSuggestions || [],
        presentations: s.presentationOutlines || [],
        greetingCards: s.greetingCards || [],
        writingDrafts: s.creativeWritingDrafts || [],
      });
    } catch (err) {
      handleErr(res, err, 'media:overview');
    }
  });

  router.post('/media/transcribe', async (req, res) => {
    try {
      const record = await transcribeVoiceNoteLocalFirst(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'media:transcribe');
    }
  });

  router.post('/media/caption', async (req, res) => {
    try {
      const record = await captionImageAccessible(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'media:caption');
    }
  });

  router.post('/media/photos/scan', (req, res) => {
    try {
      const report = scanPhotoCollectionWorkspace(req.body || {});
      broadcastEvent('state:updated');
      res.json({ report });
    } catch (err) {
      handleErr(res, err, 'media:photos:scan');
    }
  });

  router.post('/media/images/convert', (req, res) => {
    try {
      const result = resizeOrConvertImageSafe(req.body || {});
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'media:images:convert');
    }
  });

  router.post('/media/playlists', (req, res) => {
    try {
      const playlist = generateMoodPlaylist(req.body || {});
      broadcastEvent('state:updated');
      res.json({ playlist });
    } catch (err) {
      handleErr(res, err, 'media:playlists');
    }
  });

  router.post('/media/tts', (req, res) => {
    try {
      const result = synthesizeSpeechLocalOnly(req.body || {});
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'media:tts');
    }
  });

  router.post('/media/presentations', async (req, res) => {
    try {
      const presentation = await generatePresentationOutline(req.body || {});
      broadcastEvent('state:updated');
      res.json({ presentation });
    } catch (err) {
      handleErr(res, err, 'media:presentations');
    }
  });

  router.post('/media/metadata/normalize', (req, res) => {
    try {
      res.json(normalizeMediaTagsAndMetadata(req.body || {}));
    } catch (err) {
      handleErr(res, err, 'media:metadata:normalize');
    }
  });

  router.post('/media/greeting-cards', (req, res) => {
    try {
      const card = generateGreetingCardSvg(req.body || {});
      broadcastEvent('state:updated');
      res.json({ card });
    } catch (err) {
      handleErr(res, err, 'media:greeting-cards');
    }
  });

  router.post('/media/creative-writing', async (req, res) => {
    try {
      const draft = await generateCreativeWritingDraft(req.body || {});
      broadcastEvent('state:updated');
      res.json({ draft });
    } catch (err) {
      handleErr(res, err, 'media:creative-writing');
    }
  });

  return router;
}
