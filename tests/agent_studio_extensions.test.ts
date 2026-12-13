import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createWorkflow,
  deleteKnowledgeDocument,
  generateDailyBrief,
  getHeadlessBrowserStatus,
  ingestKnowledgeDocument,
  interpretVoiceCommand,
  listWorkflows,
  resetAgentStudioExtensionsForTests,
  runMultiModelConsensus,
  runWorkflow,
  searchKnowledge,
  updateHeadlessBrowserConfig,
} from '../server/muse/agentStudioExtensions';

test('Headless browser adapter reports mode safely without requiring Playwright', () => {
  const status = getHeadlessBrowserStatus();
  assert.ok(status.effectiveMode === 'virtual' || status.effectiveMode === 'playwright');
  const updated = updateHeadlessBrowserConfig({
    preferredMode: 'virtual',
    viewportWidth: 1440,
    viewportHeight: 900,
    blockTrackers: true,
  });
  assert.equal(updated.effectiveMode, 'virtual');
  assert.equal(updated.config.viewportWidth, 1440);
});

test('Connected workflow engine creates recipes, dry-runs, and pauses sensitive steps for Sentinel approval', () => {
  resetAgentStudioExtensionsForTests();
  const initial = listWorkflows();
  assert.ok(initial.workflows.length >= 2);

  const wf = createWorkflow({
    name: 'Email figyelés → Naptár',
    trigger: 'gmail_important',
    steps: [
      {
        id: 's1',
        label: 'Gmail olvasás',
        kind: 'fetch_source',
        target: 'google-gmail',
        requiresApproval: false,
      },
      {
        id: 's2',
        label: 'Naptár bejegyzés',
        kind: 'calendar_event',
        target: 'google-calendar',
        requiresApproval: true,
      },
    ],
  });

  const dry = runWorkflow(wf.id, { dryRun: true });
  assert.equal(dry.status, 'ok');
  assert.equal(dry.stepResults.length, 2);

  const live = runWorkflow(wf.id, { dryRun: false, approveSensitive: false });
  assert.equal(live.status, 'awaiting_approval');
  assert.equal(live.stepResults[1].status, 'needs_approval');

  const approved = runWorkflow(wf.id, { dryRun: false, approveSensitive: true });
  assert.equal(approved.status, 'ok');
});

test('Multi-model consensus compares responses and computes agreement score offline-safely', async () => {
  resetAgentStudioExtensionsForTests();
  const result = await runMultiModelConsensus({
    prompt: 'Mi a legjobb otthoni biztonsági beállítás?',
    models: ['gemini', 'claude', 'openai'],
    allowLiveRouter: false,
  });
  assert.equal(result.answers.length, 3);
  assert.ok(result.agreementScore >= 15 && result.agreementScore <= 100);
  assert.ok(result.synthesis.length > 10);
});

test('Personal knowledge base (RAG) chunks, searches with citations, and deletes cleanly', () => {
  resetAgentStudioExtensionsForTests();
  const doc = ingestKnowledgeDocument({
    title: 'Raspberry Pi hűtési jegyzet',
    content:
      'A Raspberry Pi 4 esetén aktív hűtőventilátor javasolt 75 Celsius fok felett. A tápellátás legyen stabil 5V 3A.',
    sourceType: 'note',
    tags: ['pi', 'hardver'],
  });
  assert.ok(doc.chunkCount >= 1);

  const hits = searchKnowledge('Raspberry hűtőventilátor');
  assert.ok(hits.length >= 1);
  assert.equal(hits[0].documentId, doc.id);
  assert.ok(hits[0].score > 0);

  assert.equal(deleteKnowledgeDocument(doc.id), true);
  assert.equal(searchKnowledge('hűtőventilátor').length, 0);
});

test('Proactive daily brief and voice command intent parser work end-to-end', () => {
  resetAgentStudioExtensionsForTests();
  const brief = generateDailyBrief('morning');
  assert.equal(brief.period, 'morning');
  assert.ok(brief.highlights.length >= 3);

  const stop = interpretVoiceCommand('Azonnal vészleállítás!');
  assert.equal(stop.intent, 'emergency_stop');
  assert.equal(stop.requiresConfirmation, true);

  const nav = interpretVoiceCommand('Nyisd meg https://example.com');
  assert.equal(nav.intent, 'browser_navigate');
  assert.equal(nav.extractedTarget, 'https://example.com');

  const briefCmd = interpretVoiceCommand('Mutasd a napi briefet');
  assert.equal(briefCmd.intent, 'daily_brief');
});
