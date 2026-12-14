import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  FileAudio,
  Gift,
  Image as ImageIcon,
  Music,
  PenTool,
  Presentation,
  Tags,
  Volume2,
} from 'lucide-react';
import type {
  CreativeWritingDraftRecord,
  GreetingCardRecord,
  ImageCaptionRecord,
  PhotoOrganizeReport,
  PlaylistSuggestionRecord,
  PresentationOutlineRecord,
  VoiceNoteTranscriptRecord,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface MediaOverviewData {
  localVisionEnabled: boolean;
  voiceTranscripts: VoiceNoteTranscriptRecord[];
  imageCaptions: ImageCaptionRecord[];
  photoReports: PhotoOrganizeReport[];
  playlists: PlaylistSuggestionRecord[];
  presentations: PresentationOutlineRecord[];
  greetingCards: GreetingCardRecord[];
  writingDrafts: CreativeWritingDraftRecord[];
}

type MediaTab = 'voice_vision_tts' | 'photos_resize_meta' | 'music_slides' | 'cards_writing';

export const MediaCreativePanel: React.FC<{ onRefreshState: () => Promise<void> }> = ({
  onRefreshState,
}) => {
  const { tx } = useLocale();
  const [section, setSection] = useState<MediaTab>('voice_vision_tts');
  const [data, setData] = useState<MediaOverviewData | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // F141, F142, F146
  const [voiceLabel, setVoiceLabel] = useState('Heti projekt egyeztetés');
  const [voiceText, setVoiceText] = useState(
    'Első pont a rendszerfrissítés ütemezése. Második pont a biztonsági mentés ellenőrzése.'
  );
  const [captionLabel, setCaptionLabel] = useState('Nappali fénykép');
  const [ttsText, setTtsText] = useState('Szia! A napi jelentés készen áll.');
  const [ttsInfo, setTtsInfo] = useState<string | null>(null);

  // F143, F144, F148
  const [scanDir, setScanDir] = useState('public');
  const [resizeFormat, setResizeFormat] = useState<'png' | 'jpg' | 'webp' | 'svg'>('svg');
  const [resizeSvg, setResizeSvg] = useState(
    '<svg width="200" height="100" xmlns="http://www.w3.org/2000/svg"><rect width="200" height="100" fill="#0f172a"/></svg>'
  );
  const [metaFilename, setMetaFilename] = useState('Árvíztűrő Fotó 2026.JPG');
  const [metaTags, setMetaTags] = useState('család, kirándulás, 2026');
  const [metaResult, setMetaResult] = useState<string | null>(null);

  // F145, F147
  const [playlistMood, setPlaylistMood] = useState('Nyugodt');
  const [playlistActivity, setPlaylistActivity] = useState('Fókuszmunka');
  const [deckTopic, setDeckTopic] = useState('Otthoni szerver automatizálás');
  const [deckAudience, setDeckAudience] = useState('Csapat');

  // F149, F150
  const [cardOccasion, setCardOccasion] = useState('Boldog Születésnapot!');
  const [cardRecipient, setCardRecipient] = useState('Eszter');
  const [cardMessage, setCardMessage] = useState('Sok boldogságot és jó egészséget kívánok!');
  const [cardPalette, setCardPalette] = useState<GreetingCardRecord['palette']>('warm_gold');
  const [writeTemplate, setWriteTemplate] =
    useState<CreativeWritingDraftRecord['template']>('blog');
  const [writeTopic, setWriteTopic] = useState('Energiatakarékos okosotthon');
  const [writeTone, setWriteTone] = useState('barátságos, gyakorlatias');

  const loadOverview = useCallback(async () => {
    try {
      const r = await fetch('/api/batch06/media/overview');
      if (r.ok) setData((await r.json()) as MediaOverviewData);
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
    <div className="space-y-5" data-testid="media-creative-panel">
      {/* Header status */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-medium text-slate-800">
          {tx(
            'Helyi-első Média & Kreatív Stúdió · Minden feldolgozás munkaterületre és helyi routerre korlátozva.'
          )}
        </div>
        <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-mono">
          {data?.localVisionEnabled
            ? tx('Helyi Vision: Aktív')
            : tx('Helyi Vision: Pi RAM-védelem (KI)')}
        </span>
      </div>

      {/* Section tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white border border-slate-200 rounded-xl p-2">
        {(
          [
            {
              id: 'voice_vision_tts',
              label: tx('Hangátírás, Alt-szöveg & TTS'),
              icon: <FileAudio className="h-3.5 w-3.5" />,
            },
            {
              id: 'photos_resize_meta',
              label: tx('Fotórendező, Méretező & Metaadat'),
              icon: <Camera className="h-3.5 w-3.5" />,
            },
            {
              id: 'music_slides',
              label: tx('Lejátszási lista & Diavázlat'),
              icon: <Presentation className="h-3.5 w-3.5" />,
            },
            {
              id: 'cards_writing',
              label: tx('Képeslap SVG & Szövegírás'),
              icon: <Gift className="h-3.5 w-3.5" />,
            },
          ] as Array<{ id: MediaTab; label: string; icon: React.ReactNode }>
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

      {section === 'voice_vision_tts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FileAudio className="h-4 w-4 text-slate-700" />
              {tx('Hangjegyzet-átírás és fejezetelés')}
            </h3>
            <input
              type="text"
              value={voiceLabel}
              onChange={(e) => setVoiceLabel(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <textarea
              rows={3}
              value={voiceText}
              onChange={(e) => setVoiceText(e.target.value)}
              placeholder={tx('Hangjegyzet nyers átirata vagy megjegyzés...')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={() =>
                void callPost(
                  '/api/batch06/media/transcribe',
                  { label: voiceLabel, transcriptText: voiceText },
                  tx('Hangjegyzet fejezetelve.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {tx('Fejezetelt összegzés készítése')}
            </button>
            {(data?.voiceTranscripts || []).slice(0, 2).map((v) => (
              <pre
                key={v.id}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] whitespace-pre-wrap"
              >
                {v.summaryMarkdown}
              </pre>
            ))}
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-slate-700" />
              {tx('Kép alt-szöveg & Szövegfelolvasó (TTS)')}
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={captionLabel}
                onChange={(e) => setCaptionLabel(e.target.value)}
                placeholder={tx('Kép megnevezése')}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() =>
                  void callPost(
                    '/api/batch06/media/caption',
                    { label: captionLabel },
                    tx('Kép alt-szöveg generálva.')
                  )
                }
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {tx('Alt-szöveg generálása')}
              </button>
            </div>
            {(data?.imageCaptions || []).slice(0, 1).map((c) => (
              <div key={c.id} className="p-2 bg-slate-50 rounded text-xs">
                <div className="font-semibold">{c.altText}</div>
                <div className="text-[11px] text-slate-600 mt-0.5">{c.detailedDescription}</div>
              </div>
            ))}

            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5" />
                {tx('Helyi szövegfelolvasó (TTS)')}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={ttsText}
                  onChange={(e) => setTtsText(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const out = await callPost<{
                      engine: string;
                      note: string;
                      browserSpeechFallback?: boolean;
                      text?: string;
                    }>('/api/batch06/media/tts', { text: ttsText }, tx('TTS előkészítve.'));
                    if (out) {
                      const browserTtsMissing =
                        out.browserSpeechFallback &&
                        (typeof window === 'undefined' || !('speechSynthesis' in window));
                      setTtsInfo(
                        browserTtsMissing
                          ? `${out.engine}: A szerveren nincs Piper/espeak-ng, és ebben a böngészőben sincs szövegfelolvasás, ezért a TTS nem elérhető.`
                          : `${out.engine}: ${out.note}`
                      );
                      if (
                        out.browserSpeechFallback &&
                        typeof window !== 'undefined' &&
                        'speechSynthesis' in window
                      ) {
                        try {
                          window.speechSynthesis.speak(
                            new SpeechSynthesisUtterance(out.text || ttsText)
                          );
                        } catch {
                          // ignore headless
                        }
                      }
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
                >
                  {tx('Felolvasás')}
                </button>
              </div>
              {ttsInfo && <div className="text-[11px] text-slate-600">{ttsInfo}</div>}
            </div>
          </div>
        </div>
      )}

      {section === 'photos_resize_meta' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F143 Photo collection scanner */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Camera className="h-4 w-4 text-slate-700" />
              {tx('Helyi fotógyűjtemény duplikátum-ellenőrzés')}
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={scanDir}
                onChange={(e) => setScanDir(e.target.value)}
                placeholder="public"
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() =>
                  void callPost(
                    '/api/batch06/media/photos/scan',
                    { relativeDir: scanDir, dryRun: true },
                    tx('Fotógyűjtemény átvizsgálva (dry-run).')
                  )
                }
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                {tx('Vizsgálat (Dry-run)')}
              </button>
            </div>
            {(data?.photoReports || []).slice(0, 1).map((rep) => (
              <div
                key={rep.id}
                className="p-2.5 rounded bg-slate-50 border border-slate-200 text-xs space-y-1"
              >
                <div>
                  {tx('Gyökér')}: {rep.scannedRoot} · {rep.totalFiles} {tx('fájl')} ·{' '}
                  {rep.duplicateGroups.length} {tx('duplikátum-csoport')}
                </div>
              </div>
            ))}
          </div>

          {/* F144 Resize + F148 Metadata */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Tags className="h-4 w-4 text-slate-700" />
              {tx('Biztonságos méretezés és metaadat-normalizálás')}
            </h3>
            <div className="flex gap-2">
              <select
                value={resizeFormat}
                onChange={(e) => setResizeFormat(e.target.value as 'png' | 'jpg' | 'webp' | 'svg')}
                aria-label={tx('Célformátum')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="svg">SVG</option>
                <option value="png">PNG</option>
                <option value="webp">WEBP</option>
                <option value="jpg">JPG</option>
              </select>
              <input
                type="text"
                value={resizeSvg}
                onChange={(e) => setResizeSvg(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() =>
                  void callPost(
                    '/api/batch06/media/images/convert',
                    {
                      svgText: resizeSvg,
                      targetFormat: resizeFormat,
                      maxWidth: 640,
                      maxHeight: 400,
                    },
                    tx('Kép átméretezés feldolgozva.')
                  )
                }
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {tx('Méretezés')}
              </button>
            </div>
            <div className="pt-2 border-t border-slate-100 flex gap-2">
              <input
                type="text"
                value={metaFilename}
                onChange={(e) => setMetaFilename(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={metaTags}
                onChange={(e) => setMetaTags(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={async () => {
                  const res = await callPost<{ normalizedFilename: string; tags: string[] }>(
                    '/api/batch06/media/metadata/normalize',
                    { filename: metaFilename, tags: metaTags.split(',').map((t) => t.trim()) },
                    tx('Metaadatok egységesítve.')
                  );
                  if (res) setMetaResult(`${res.normalizedFilename} [${res.tags.join(', ')}]`);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                {tx('Normalizálás')}
              </button>
            </div>
            {metaResult && <div className="text-xs font-mono text-emerald-700">{metaResult}</div>}
          </div>
        </div>
      )}

      {section === 'music_slides' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F145 Playlist */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Music className="h-4 w-4 text-slate-700" />
              {tx('Hangulat-alapú lejátszási lista (.m3u)')}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={playlistMood}
                onChange={(e) => setPlaylistMood(e.target.value)}
                placeholder={tx('Hangulat')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={playlistActivity}
                onChange={(e) => setPlaylistActivity(e.target.value)}
                placeholder={tx('Tevékenység')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                void callPost(
                  '/api/batch06/media/playlists',
                  { mood: playlistMood, activity: playlistActivity },
                  tx('Lejátszási lista elkészült.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {tx('Lista generálása')}
            </button>
            {(data?.playlists || []).slice(0, 1).map((pl) => (
              <pre
                key={pl.id}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] whitespace-pre-wrap"
              >
                {pl.m3uText}
              </pre>
            ))}
          </div>

          {/* F147 Presentation Marp */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Presentation className="h-4 w-4 text-slate-700" />
              {tx('Prezentáció-vázlat (Marp Markdown)')}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={deckTopic}
                onChange={(e) => setDeckTopic(e.target.value)}
                placeholder={tx('Prezentáció témája')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={deckAudience}
                onChange={(e) => setDeckAudience(e.target.value)}
                placeholder={tx('Közönség')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                void callPost(
                  '/api/batch06/media/presentations',
                  { topic: deckTopic, audience: deckAudience, slideCount: 5 },
                  tx('Diavázlat elkészült.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {tx('Diák létrehozása')}
            </button>
            {(data?.presentations || []).slice(0, 1).map((pr) => (
              <pre
                key={pr.id}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] max-h-44 overflow-y-auto whitespace-pre-wrap"
              >
                {pr.markdownMarp}
              </pre>
            ))}
          </div>
        </div>
      )}

      {section === 'cards_writing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F149 SVG Greeting Card */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Gift className="h-4 w-4 text-slate-700" />
              {tx('Ünnepi / üdvözlő képeslap-készítő (SVG)')}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={cardOccasion}
                onChange={(e) => setCardOccasion(e.target.value)}
                placeholder={tx('Alkalom')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={cardRecipient}
                onChange={(e) => setCardRecipient(e.target.value)}
                placeholder={tx('Címzett')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={cardMessage}
                onChange={(e) => setCardMessage(e.target.value)}
                placeholder={tx('Üzenet')}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <select
                value={cardPalette}
                onChange={(e) => setCardPalette(e.target.value as GreetingCardRecord['palette'])}
                aria-label={tx('Színpaletta')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="warm_gold">{tx('Meleg arany')}</option>
                <option value="emerald_pine">{tx('Smaragdzöld')}</option>
                <option value="royal_indigo">{tx('Indigó')}</option>
                <option value="rose_blush">{tx('Rózsaszín')}</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() =>
                void callPost(
                  '/api/batch06/media/greeting-cards',
                  {
                    occasion: cardOccasion,
                    recipient: cardRecipient,
                    message: cardMessage,
                    palette: cardPalette,
                  },
                  tx('SVG képeslap elkészült.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {tx('Képeslap generálása')}
            </button>
            {(data?.greetingCards || []).slice(0, 1).map((card) => (
              <img
                key={card.id}
                src={card.svgDataUrl}
                alt={card.occasion}
                className="w-full max-w-md rounded-lg border border-slate-200"
              />
            ))}
          </div>

          {/* F150 Creative Writing */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <PenTool className="h-4 w-4 text-slate-700" />
              {tx('Sablonos szövegírás-asszisztens')}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={writeTemplate}
                onChange={(e) =>
                  setWriteTemplate(e.target.value as CreativeWritingDraftRecord['template'])
                }
                aria-label={tx('Szövegsablon')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="blog">{tx('Blogcikk')}</option>
                <option value="newsletter">{tx('Hírlevél')}</option>
                <option value="product_desc">{tx('Termékleírás')}</option>
                <option value="story">{tx('Történet')}</option>
                <option value="formal_letter">{tx('Hivatalos levél')}</option>
              </select>
              <input
                type="text"
                value={writeTone}
                onChange={(e) => setWriteTone(e.target.value)}
                placeholder={tx('Hangnem')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <input
              type="text"
              value={writeTopic}
              onChange={(e) => setWriteTopic(e.target.value)}
              placeholder={tx('Téma')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={() =>
                void callPost(
                  '/api/batch06/media/creative-writing',
                  { template: writeTemplate, topic: writeTopic, tone: writeTone },
                  tx('Piszkozat elkészült.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {tx('Szöveg generálása')}
            </button>
            {(data?.writingDrafts || []).slice(0, 1).map((dr) => (
              <pre
                key={dr.id}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] max-h-48 overflow-y-auto whitespace-pre-wrap"
              >
                {dr.contentMarkdown}
              </pre>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
