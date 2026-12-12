import React, { useCallback, useEffect, useState } from 'react';
import {
  BookMarked,
  Brain,
  FileText,
  FolderSearch,
  GraduationCap,
  HelpCircle,
  Languages,
  ListChecks,
  Rss,
  Sparkles,
} from 'lucide-react';
import type {
  ConceptExplanationRecord,
  ContentSummaryRecord,
  FlashcardItem,
  LanguagePracticeSession,
  LearningPlanRecord,
  NoteQuizRecord,
  ReadingListItem,
  ResearchDossierRecord,
  RssFeedItem,
  TranslationDraftRecord,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface LearningOverviewData {
  flashcardsOverview: {
    totalCards: number;
    dueNowCount: number;
    masteredCount: number;
    dueCards: FlashcardItem[];
  };
  languageSessions: LanguagePracticeSession[];
  contentSummaries: ContentSummaryRecord[];
  readingList: ReadingListItem[];
  rssDigest: { matchedCount: number; items: RssFeedItem[]; digestMarkdown: string };
  quizzes: NoteQuizRecord[];
  explanations: ConceptExplanationRecord[];
  dossiers: ResearchDossierRecord[];
  translations: TranslationDraftRecord[];
  learningPlans: LearningPlanRecord[];
}

type LearningTab = 'cards_lang' | 'summary_reading_rss' | 'quiz_explain' | 'dossier_translate_plan';

export const LearningContentPanel: React.FC<{ onRefreshState: () => Promise<void> }> = ({
  onRefreshState,
}) => {
  const { tx } = useLocale();
  const [section, setSection] = useState<LearningTab>('cards_lang');
  const [data, setData] = useState<LearningOverviewData | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // F131 & F132
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');
  const [langCode, setLangCode] = useState<'en' | 'de' | 'es' | 'fr'>('en');
  const [cefr, setCefr] = useState<'A2' | 'B1' | 'B2' | 'C1'>('B1');
  const [langScenario, setLangScenario] = useState('Munkahelyi egyeztetés');
  const [langMsg, setLangMsg] = useState('');
  const [activeLangSessionId, setActiveLangSessionId] = useState<string | undefined>(undefined);

  // F133 & F134 & F135
  const [sumTitle, setSumTitle] = useState('');
  const [sumUrl, setSumUrl] = useState('');
  const [sumText, setSumText] = useState('');
  const [readTitle, setReadTitle] = useState('');
  const [readProgress, setReadProgress] = useState('25');
  const [rssKeywords, setRssKeywords] = useState('linux, ai, security');
  const [rssDigestOut, setRssDigestOut] = useState<string | null>(null);

  // F136 & F137
  const [quizTitle, setQuizTitle] = useState('Hálózati alapok kvíz');
  const [quizSource, setQuizSource] = useState(
    'A TLS 1.3 titkosítja az átvitelt.\nA DNS feloldja a domain neveket IP címre.'
  );
  const [quizGradeOut, setQuizGradeOut] = useState<string | null>(null);
  const [explainTopic, setExplainTopic] = useState('Vektoros adatbázisok');

  // F138 & F139 & F140
  const [dosTitle, setDosTitle] = useState('Otthoni energiamenedzsment');
  const [dosQuestion, setDosQuestion] = useState(
    'Milyen helyi szenzorok csökkentik a fogyasztást?'
  );
  const [dosSourceLabel, setDosSourceLabel] = useState('Shelly EM mérés');
  const [dosSourceExcerpt, setDosSourceExcerpt] = useState(
    'Az éjszakai készenléti fogyasztás 18W-ról 4W-ra csökkenthető.'
  );
  const [trSourceLang, setTrSourceLang] = useState('en');
  const [trTargetLang, setTrTargetLang] = useState('hu');
  const [trText, setTrText] = useState('');
  const [planGoal, setPlanGoal] = useState('TypeScript és Node.js tesztelés');
  const [planSkill, setPlanSkill] = useState('TypeScript');
  const [planWeeks, setPlanWeeks] = useState('4');

  const loadOverview = useCallback(async () => {
    try {
      const r = await fetch('/api/batch06/learning/overview');
      if (r.ok) setData((await r.json()) as LearningOverviewData);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const callPost = async <T,>(url: string, body: unknown, okText: string): Promise<T | null> => {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const d = (await r.json()) as T & { error?: string };
    if (!r.ok) {
      setStatusMsg(d.error || tx('Művelet sikertelen'));
      return null;
    }
    setStatusMsg(okText);
    await loadOverview();
    await onRefreshState();
    return d;
  };

  return (
    <div className="space-y-5" data-testid="learning-content-panel">
      {/* Overview Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Esedékes SM-2 kártyák')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {data?.flashcardsOverview?.dueNowCount ?? 0} /{' '}
            {data?.flashcardsOverview?.totalCards ?? 0}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Olvasási lista tételek')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {(data?.readingList || []).length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Kutatási dossziék')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {(data?.dossiers || []).length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Aktív tanulási tervek')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {(data?.learningPlans || []).length}
          </div>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex flex-wrap gap-1.5 bg-white border border-slate-200 rounded-xl p-2">
        {(
          [
            {
              id: 'cards_lang',
              label: tx('SM-2 Kártyák & Nyelvgyakorló'),
              icon: <Languages className="h-3.5 w-3.5" />,
            },
            {
              id: 'summary_reading_rss',
              label: tx('Összefoglaló, Olvasólista & RSS'),
              icon: <Rss className="h-3.5 w-3.5" />,
            },
            {
              id: 'quiz_explain',
              label: tx('Kvíz & Kettős Magyarázó'),
              icon: <Brain className="h-3.5 w-3.5" />,
            },
            {
              id: 'dossier_translate_plan',
              label: tx('Dosszié, Fordító & Tanulási terv'),
              icon: <GraduationCap className="h-3.5 w-3.5" />,
            },
          ] as Array<{ id: LearningTab; label: string; icon: React.ReactNode }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSection(t.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              section === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono">
          {statusMsg}
        </div>
      )}

      {section === 'cards_lang' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F131 SM-2 */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-slate-700" />
              {tx('Spaced Repetition (SM-2) Tanulókártyák')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={cardFront}
                onChange={(e) => setCardFront(e.target.value)}
                placeholder={tx('Kártya eleje (kérdés/szó)')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={cardBack}
                onChange={(e) => setCardBack(e.target.value)}
                placeholder={tx('Hátlap (válasz)')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await callPost(
                  '/api/batch06/learning/flashcards',
                  { front: cardFront, back: cardBack },
                  tx('Tanulókártya hozzáadva.')
                );
                if (res) {
                  setCardFront('');
                  setCardBack('');
                }
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {tx('Kártya mentése')}
            </button>
            <div className="divide-y divide-slate-100 text-xs max-h-48 overflow-y-auto">
              {(data?.flashcardsOverview?.dueCards || []).slice(0, 6).map((c) => (
                <div key={c.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900">{c.front}</div>
                    <div className="text-[11px] text-slate-500">{c.back}</div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        void callPost(
                          `/api/batch06/learning/flashcards/${c.id}/review`,
                          { quality: 5 },
                          tx('Könnyű ismétlés rögzítve.')
                        )
                      }
                      className="px-2 py-1 text-[11px] border border-emerald-300 text-emerald-800 rounded"
                    >
                      {tx('Tudtam')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void callPost(
                          `/api/batch06/learning/flashcards/${c.id}/review`,
                          { quality: 2 },
                          tx('Nehéz — hamarabb visszahozzuk.')
                        )
                      }
                      className="px-2 py-1 text-[11px] border border-amber-300 text-amber-800 rounded"
                    >
                      {tx('Nehéz')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* F132 Language Practice */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Languages className="h-4 w-4 text-slate-700" />
              {tx('Nyelvgyakorló beszélgetőtárs')}
            </h3>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={langCode}
                onChange={(e) => setLangCode(e.target.value as 'en' | 'de' | 'es' | 'fr')}
                aria-label={tx('Célnyelv')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="en">English</option>
                <option value="de">Deutsch</option>
                <option value="es">Español</option>
                <option value="fr">Français</option>
              </select>
              <select
                value={cefr}
                onChange={(e) => setCefr(e.target.value as 'A2' | 'B1' | 'B2' | 'C1')}
                aria-label={tx('CEFR szint')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="A2">A2</option>
                <option value="B1">B1</option>
                <option value="B2">B2</option>
                <option value="C1">C1</option>
              </select>
              <input
                type="text"
                value={langScenario}
                onChange={(e) => setLangScenario(e.target.value)}
                placeholder={tx('Szituáció')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={langMsg}
                onChange={(e) => setLangMsg(e.target.value)}
                placeholder={tx('Írj egy mondatot a célnyelven...')}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={async () => {
                  const d = await callPost<{ session?: LanguagePracticeSession }>(
                    '/api/batch06/learning/language-practice',
                    {
                      sessionId: activeLangSessionId,
                      language: langCode,
                      cefrLevel: cefr,
                      scenario: langScenario,
                      userMessage: langMsg,
                    },
                    tx('Tutor válasz érkezett.')
                  );
                  if (d?.session) {
                    setActiveLangSessionId(d.session.id);
                    setLangMsg('');
                  }
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                {tx('Küldés')}
              </button>
            </div>
            <div className="space-y-1.5 text-xs max-h-44 overflow-y-auto">
              {(data?.languageSessions?.[0]?.turns || []).map((t, i) => (
                <div
                  key={i}
                  className={`p-2 rounded ${t.role === 'user' ? 'bg-slate-100' : 'bg-sky-50 border border-sky-200'}`}
                >
                  <div className="font-semibold text-[11px]">
                    {t.role === 'user' ? tx('Te') : 'Tutor'}
                  </div>
                  <div>{t.text}</div>
                  {t.correction && (
                    <div className="text-[11px] text-amber-800 mt-0.5">{t.correction}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'summary_reading_rss' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F133 Summary */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FileText className="h-4 w-4 text-slate-700" />
              {tx('Cikk / videó összefoglaló (SSRF-védett)')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={sumTitle}
                onChange={(e) => setSumTitle(e.target.value)}
                placeholder={tx('Cím (opcionális)')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={sumUrl}
                onChange={(e) => setSumUrl(e.target.value)}
                placeholder="https://..."
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <textarea
              rows={3}
              value={sumText}
              onChange={(e) => setSumText(e.target.value)}
              placeholder={tx('Vagy illeszd be a cikk / átirat szövegét közvetlenül...')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={() =>
                void callPost(
                  '/api/batch06/learning/summarize',
                  {
                    title: sumTitle || undefined,
                    url: sumUrl || undefined,
                    rawText: sumText || undefined,
                  },
                  tx('Összefoglaló elkészült.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {tx('Összefoglaló készítése')}
            </button>
            <div className="space-y-2 text-xs max-h-40 overflow-y-auto">
              {(data?.contentSummaries || []).slice(0, 3).map((s) => (
                <div key={s.id} className="p-2.5 rounded bg-slate-50 border border-slate-200">
                  <div className="font-semibold text-slate-900">{s.title}</div>
                  <div className="text-[11px] text-slate-600 whitespace-pre-wrap mt-1">
                    {s.summaryMarkdown}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* F134 Reading list + F135 RSS */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <BookMarked className="h-4 w-4 text-slate-700" />
              {tx('Olvasási lista és RSS témakör-szűrő')}
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={readTitle}
                onChange={(e) => setReadTitle(e.target.value)}
                placeholder={tx('Könyv / cikk címe')}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={readProgress}
                onChange={(e) => setReadProgress(e.target.value)}
                className="w-20 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={async () => {
                  const res = await callPost(
                    '/api/batch06/learning/reading-list',
                    { title: readTitle, progressPct: Number(readProgress) },
                    tx('Olvasási lista frissítve.')
                  );
                  if (res) setReadTitle('');
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                {tx('Mentés')}
              </button>
            </div>
            <div className="divide-y divide-slate-100 text-xs max-h-28 overflow-y-auto">
              {(data?.readingList || []).map((r) => (
                <div key={r.id} className="py-1.5 flex items-center justify-between">
                  <span className="font-medium text-slate-800">{r.title}</span>
                  <span className="tabular-nums text-slate-600">
                    {r.progressPct}% ({r.status})
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={rssKeywords}
                  onChange={(e) => setRssKeywords(e.target.value)}
                  placeholder={tx('Kulcsszavak vesszővel')}
                  className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const r = await callPost<{ digestMarkdown: string }>(
                      '/api/batch06/learning/rss-digest',
                      {
                        keywords: rssKeywords
                          .split(',')
                          .map((k) => k.trim())
                          .filter(Boolean),
                      },
                      tx('RSS témakör-kivonat frissítve.')
                    );
                    if (r) setRssDigestOut(r.digestMarkdown);
                  }}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  {tx('Hír-szűrés')}
                </button>
              </div>
              {rssDigestOut && (
                <pre className="p-2 bg-slate-50 rounded text-[11px] whitespace-pre-wrap">
                  {rssDigestOut}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {section === 'quiz_explain' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F136 Note Quiz */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <HelpCircle className="h-4 w-4 text-slate-700" />
              {tx('Kvíz-generáló jegyzetekből')}
            </h3>
            <input
              type="text"
              value={quizTitle}
              onChange={(e) => setQuizTitle(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <textarea
              rows={3}
              value={quizSource}
              onChange={(e) => setQuizSource(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={() =>
                void callPost(
                  '/api/batch06/learning/quizzes',
                  { title: quizTitle, sourceText: quizSource },
                  tx('Kvíz elkészült.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {tx('Kvíz létrehozása')}
            </button>
            {(data?.quizzes || []).slice(0, 1).map((q) => (
              <div
                key={q.id}
                className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-2"
              >
                <div className="font-semibold text-slate-900">
                  {q.title} ({q.questions.length} {tx('kérdés')})
                </div>
                {q.questions.map((ques) => (
                  <div key={ques.id} className="text-[11px] text-slate-700">
                    • {ques.prompt}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={async () => {
                    const out = await callPost<{
                      scorePct: number;
                      correctCount: number;
                      totalCount: number;
                    }>(
                      `/api/batch06/learning/quizzes/${q.id}/grade`,
                      { answers: q.questions.map(() => 0) },
                      tx('Kvíz kiértékelve.')
                    );
                    if (out)
                      setQuizGradeOut(`${out.correctCount}/${out.totalCount} (${out.scorePct}%)`);
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 rounded bg-white hover:bg-slate-100"
                >
                  {tx('Kiértékelés futtatása')}
                </button>
                {quizGradeOut && (
                  <div className="font-mono text-emerald-700">
                    {tx('Eredmény')}: {quizGradeOut}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* F137 Dual Mode Explainer */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Brain className="h-4 w-4 text-slate-700" />
              {tx('Kettős magyarázó (Egyszerűen vs. Szakmaiasan)')}
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={explainTopic}
                onChange={(e) => setExplainTopic(e.target.value)}
                placeholder={tx('Magyarázandó fogalom...')}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() =>
                  void callPost(
                    '/api/batch06/learning/explain',
                    { topic: explainTopic },
                    tx('Kettős magyarázat elkészült.')
                  )
                }
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                {tx('Magyarázat')}
              </button>
            </div>
            {(data?.explanations || []).slice(0, 1).map((ex) => (
              <div key={ex.id} className="space-y-2 text-xs">
                <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 whitespace-pre-wrap">
                  {ex.simpleMarkdown}
                </div>
                <div className="p-2.5 rounded bg-slate-50 border border-slate-200 whitespace-pre-wrap">
                  {ex.expertMarkdown}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'dossier_translate_plan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F138 Research Dossier + F139 Translator */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FolderSearch className="h-4 w-4 text-slate-700" />
              {tx('Kutatási dosszié & Szójegyzék-fordító')}
            </h3>
            <input
              type="text"
              value={dosTitle}
              onChange={(e) => setDosTitle(e.target.value)}
              placeholder={tx('Dosszié címe')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              value={dosQuestion}
              onChange={(e) => setDosQuestion(e.target.value)}
              placeholder={tx('Kutatási kérdés')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={dosSourceLabel}
                onChange={(e) => setDosSourceLabel(e.target.value)}
                placeholder={tx('Forrás neve')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={dosSourceExcerpt}
                onChange={(e) => setDosSourceExcerpt(e.target.value)}
                placeholder={tx('Forrás kivonat')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                void callPost(
                  '/api/batch06/learning/dossiers',
                  {
                    title: dosTitle,
                    question: dosQuestion,
                    newSource: { label: dosSourceLabel, excerpt: dosSourceExcerpt },
                  },
                  tx('Kutatási dosszié frissítve.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {tx('Dosszié összeállítása')}
            </button>

            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={trSourceLang}
                  onChange={(e) => setTrSourceLang(e.target.value)}
                  className="w-16 px-2 py-1 text-xs border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={trTargetLang}
                  onChange={(e) => setTrTargetLang(e.target.value)}
                  className="w-16 px-2 py-1 text-xs border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={trText}
                  onChange={(e) => setTrText(e.target.value)}
                  placeholder={tx('Fordítandó szöveg...')}
                  className="flex-1 px-2.5 py-1 text-xs border border-slate-300 rounded"
                />
                <button
                  type="button"
                  onClick={() =>
                    void callPost(
                      '/api/batch06/learning/translate',
                      { sourceLang: trSourceLang, targetLang: trTargetLang, sourceText: trText },
                      tx('Fordítás elkészült.')
                    )
                  }
                  className="px-3 py-1 text-xs font-medium border border-slate-300 rounded hover:bg-slate-50"
                >
                  {tx('Fordítás')}
                </button>
              </div>
              {(data?.translations || []).slice(0, 1).map((t) => (
                <div key={t.id} className="p-2 rounded bg-slate-50 text-[11px]">
                  {t.translatedText}
                </div>
              ))}
            </div>
          </div>

          {/* F140 Learning Plan */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-slate-700" />
              {tx('Tanulási terv készítő és mérföldkövek')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={planGoal}
                onChange={(e) => setPlanGoal(e.target.value)}
                placeholder={tx('Tanulási cél')}
                className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={planWeeks}
                onChange={(e) => setPlanWeeks(e.target.value)}
                placeholder={tx('Hetek')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={planSkill}
                onChange={(e) => setPlanSkill(e.target.value)}
                placeholder={tx('Készség / témakör')}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() =>
                  void callPost(
                    '/api/batch06/learning/plans',
                    { goal: planGoal, targetSkill: planSkill, weeks: Number(planWeeks) },
                    tx('Tanulási terv létrehozva.')
                  )
                }
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                {tx('Terv generálása')}
              </button>
            </div>
            {(data?.learningPlans || []).slice(0, 1).map((pl) => (
              <div key={pl.id} className="space-y-1.5 text-xs pt-2 border-t border-slate-100">
                <div className="font-semibold text-slate-900">{pl.goal}</div>
                {pl.milestones.map((ms) => (
                  <label
                    key={ms.id}
                    className="flex items-center gap-2 p-1.5 rounded bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={ms.done}
                      onChange={() =>
                        void callPost(
                          `/api/batch06/learning/plans/${pl.id}/milestones/${ms.id}/toggle`,
                          {},
                          tx('Mérföldkő frissítve.')
                        )
                      }
                    />
                    <span className={ms.done ? 'line-through text-slate-400' : 'text-slate-800'}>
                      {ms.title}
                    </span>
                  </label>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
