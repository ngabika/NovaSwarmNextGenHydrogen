import React, { useState } from 'react';
import {
  Archive,
  FileCheck2,
  FileDiff,
  FileText,
  FolderKanban,
  QrCode,
  Shield,
} from 'lucide-react';
import type {
  ArchivedDocumentItem,
  BarcodeQrRecord,
  DocSummaryDiffRecord,
  DocumentTemplateItem,
  NovaSwarmState,
  PdfJobRecord,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface Props {
  state: NovaSwarmState;
  onRefreshState: () => Promise<void>;
}

type OfficeSubTab = 'pdf_templates' | 'letter_summary_diff' | 'pii_folder_archive_qr';

export const DocumentOfficePanel: React.FC<Props> = ({ state, onRefreshState }) => {
  const { tx, intlLocale } = useLocale();
  const [subTab, setSubTab] = useState<OfficeSubTab>('pdf_templates');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // F191 PDF build / split / sign-prep
  const [pdfTitle, setPdfTitle] = useState(() => tx('Szolgáltatási dokumentum'));
  const [pdfText, setPdfText] = useState(() =>
    tx('Első oldal tartalma.\nMásodik sor a hitelesített PDF példához.')
  );
  const [signerName, setSignerName] = useState('Kiss Péter');
  const [splitFrom, setSplitFrom] = useState(1);
  const [splitTo, setSplitTo] = useState(1);

  // F192 Templates
  const templates: DocumentTemplateItem[] = state.documentTemplates || [];
  const [selectedTplId, setSelectedTplId] = useState(() => templates[0]?.id || '');
  const [tplClient, setTplClient] = useState('Minta Kft.');
  const [tplSubject, setTplSubject] = useState('Rendszerüzemeltetés');
  const [tplOutput, setTplOutput] = useState<string | null>(null);

  // F193 Letter rewriter + F194 Summary + F195 Diff
  const [letterRecip, setLetterRecip] = useState('Partner');
  const [letterSubj, setLetterSubj] = useState(() => tx('Projekt egyeztetés'));
  const [letterTone, setLetterTone] = useState<'formal' | 'friendly' | 'concise' | 'assertive'>(
    'formal'
  );
  const [letterBody, setLetterBody] = useState(() =>
    tx('Szia, küldöm a friss árajánlatot, nézd át kérlek a hét végéig.')
  );
  const [letterOut, setLetterOut] = useState<string | null>(null);

  const [sumTitle, setSumTitle] = useState(() => tx('Hosszú szerződés összegzés'));
  const [sumBody, setSumBody] = useState('');
  const [diffA, setDiffA] = useState(
    '1. Határidő: május 10.\n2. Díjazás: 250000 Ft\n3. Garancia: 12 hónap'
  );
  const [diffB, setDiffB] = useState(
    '1. Határidő: május 15.\n2. Díjazás: 250000 Ft\n3. Garancia: 24 hónap\n4. SLA: 99.9%'
  );
  const [lastDiff, setLastDiff] = useState<DocSummaryDiffRecord | null>(
    () => (state.docSummaryDiffs || []).find((d) => d.kind === 'diff') || null
  );

  // F196 PII Masking
  const [piiInput, setPiiInput] = useState(
    'Ügyfél TAJ: 123-456-789, Adóazonosító: 8412345678, Email: teszt@example.hu, Tel: +36 30 123 4567'
  );
  const [piiOutput, setPiiOutput] = useState<string | null>(null);

  // F197 Folder organizer + F198 Archive + F199 QR/Barcode + F200 Note template
  const [folderRelDir, setFolderRelDir] = useState('docs');
  const [folderExts, setFolderExts] = useState('.md, .txt, .pdf');
  const [folderDest, setFolderDest] = useState('sorted');
  const [folderPreview, setFolderPreview] = useState<string | null>(null);

  const [archTitle, setArchTitle] = useState('');
  const [archText, setArchText] = useState('');
  const [archQuery, setArchQuery] = useState('');
  const [archHits, setArchHits] = useState<ArchivedDocumentItem[]>(
    () => state.archivedDocuments || []
  );

  const [bcKind, setBcKind] = useState<BarcodeQrRecord['kind']>('qr');
  const [bcPayload, setBcPayload] = useState('WIFI:T:WPA;S:NovaSwarmLAN;P:titkosjelszo;;');

  const [noteKind, setNoteKind] = useState<'meeting' | 'project' | 'journal'>('meeting');
  const [noteTitle, setNoteTitle] = useState('');

  const pdfJobs: PdfJobRecord[] = state.pdfJobs || [];
  const barcodes: BarcodeQrRecord[] = state.barcodeQrRecords || [];

  const postJson = async <T,>(url: string, body: unknown): Promise<T> => {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as T & { error?: string };
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      await onRefreshState();
      return json;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FileText className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              {tx('Dokumentumok és Irodai Műhely')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tx(
                'PDF műveletek · Sablonok · Levélstílus · Diff · HU PII anonimizálás · Mapparendező · Archívum · QR/EAN-13'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            <span>PDF: {pdfJobs.length}</span>
            <span aria-hidden="true">·</span>
            <span>
              {tx('Archívum:')} {(state.archivedDocuments || []).length}
            </span>
            <span aria-hidden="true">·</span>
            <span>QR/EAN: {barcodes.length}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('pdf_templates')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'pdf_templates'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tx('PDF & Dokumentum Sablonok')}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('letter_summary_diff')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'letter_summary_diff'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tx('Levél, Összegző & Diff')}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('pii_folder_archive_qr')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'pii_folder_archive_qr'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tx('PII Maszkolás, Mappa, Archívum & QR')}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono">
          {statusMsg}
        </div>
      )}

      {subTab === 'pdf_templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F191 PDF Tools */}
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {tx('PDF Készítés, Összefűzés, Vágás & Aláírás-előkészítés')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                value={pdfTitle}
                onChange={(e) => setPdfTitle(e.target.value)}
                placeholder={tx('PDF dokumentum címe')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                placeholder={tx('Aláíró neve')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
            </div>
            <textarea
              rows={4}
              value={pdfText}
              onChange={(e) => setPdfText(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
            />
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const res = await postJson<{ job: PdfJobRecord }>(
                    '/api/batch08/office/pdf/build',
                    {
                      title: pdfTitle,
                      text: pdfText,
                    }
                  );
                  setStatusMsg(
                    tx('PDF elkészült ({0} oldal, {1} B).', res.job.pageCount, res.job.sizeBytes)
                  );
                }}
                className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium whitespace-nowrap shrink-0"
              >
                {tx('PDF Létrehozása')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const res = await postJson<{ job: PdfJobRecord }>(
                    '/api/batch08/office/pdf/sign-prep',
                    {
                      title: pdfTitle,
                      textContent: pdfText,
                      signerName,
                    }
                  );
                  setStatusMsg(tx('Aláírási oldal hozzáfűzve ({0} oldal).', res.job.pageCount));
                }}
                className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Aláírásra előkészítés')}
              </button>
              <button
                type="button"
                disabled={busy || pdfJobs.length < 2}
                onClick={async () => {
                  const res = await postJson<{ job: PdfJobRecord }>(
                    '/api/batch08/office/pdf/merge',
                    {
                      title: `${pdfTitle} (Összefűzve)`,
                      base64Pdfs: pdfJobs.slice(0, 2).map((j) => j.pdfBase64),
                    }
                  );
                  setStatusMsg(tx('Legutóbbi 2 PDF összefűzve ({0} oldal).', res.job.pageCount));
                }}
                className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {tx('Legutóbbi 2 Összefűzése')}
              </button>
            </div>

            {pdfJobs.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-500">{tx('Oldalvágás (legutóbbiból):')}</span>
                  <input
                    type="number"
                    min={1}
                    value={splitFrom}
                    onChange={(e) => setSplitFrom(Number(e.target.value) || 1)}
                    className="w-14 px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                  <span>–</span>
                  <input
                    type="number"
                    min={1}
                    value={splitTo}
                    onChange={(e) => setSplitTo(Number(e.target.value) || 1)}
                    className="w-14 px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const res = await postJson<{ job: PdfJobRecord }>(
                        '/api/batch08/office/pdf/split',
                        {
                          title: pdfJobs[0].title,
                          pdfBase64: pdfJobs[0].pdfBase64,
                          fromPage: splitFrom,
                          toPage: splitTo,
                        }
                      );
                      setStatusMsg(tx('PDF szétvágva: {0} oldal.', res.job.pageCount));
                    }}
                    className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {tx('Oldalvágás')}
                  </button>
                </div>

                {pdfJobs.slice(0, 4).map((job) => (
                  <div
                    key={job.id}
                    className="flex items-center justify-between gap-2 p-2 border border-slate-200 dark:border-slate-800 rounded"
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">{job.title}</div>
                      <div className="font-mono text-[11px] tabular-nums text-slate-500">
                        {job.operation} · {job.pageCount} {tx('oldal')} · {job.sizeBytes} B
                      </div>
                    </div>
                    <a
                      href={`/api/batch08/office/pdf/${job.id}/download`}
                      className="px-2.5 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                    >
                      {tx('Letöltés')}
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* F192 Document Templates + F200 Note Templates */}
          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold">{tx('Dokumentum-sablonok Kitöltése')}</h3>
              <select
                value={selectedTplId}
                onChange={(e) => setSelectedTplId(e.target.value)}
                aria-label={tx('Sablon választása')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.placeholders.join(', ')})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <input
                  type="text"
                  value={tplClient}
                  onChange={(e) => setTplClient(e.target.value)}
                  placeholder="clientName"
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={tplSubject}
                  onChange={(e) => setTplSubject(e.target.value)}
                  placeholder="subject"
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  disabled={busy || !selectedTplId}
                  onClick={async () => {
                    const out = await postJson<{ renderedText: string }>(
                      `/api/batch08/office/templates/${selectedTplId}/fill`,
                      {
                        values: { clientName: tplClient, subject: tplSubject },
                        outputFormat: 'markdown',
                      }
                    );
                    setTplOutput(out.renderedText);
                  }}
                  className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium whitespace-nowrap shrink-0"
                >
                  {tx('Sablon Kitöltése')}
                </button>
                <button
                  type="button"
                  disabled={busy || !selectedTplId}
                  onClick={async () => {
                    const out = await postJson<{ renderedText: string }>(
                      `/api/batch08/office/templates/${selectedTplId}/fill`,
                      {
                        values: { clientName: tplClient, subject: tplSubject },
                        outputFormat: 'pdf',
                      }
                    );
                    setTplOutput(out.renderedText);
                    setStatusMsg(tx('Sablon PDF-be exportálva.'));
                  }}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg font-medium whitespace-nowrap shrink-0"
                >
                  {tx('Kitöltés & PDF')}
                </button>
              </div>
              {tplOutput && (
                <pre className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-xs whitespace-pre-wrap">
                  {tplOutput}
                </pre>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold">
                {tx('Jegyzet-sablonok (Megbeszélés, Projekt, Napló)')}
              </h3>
              <div className="flex gap-2 text-xs">
                <select
                  value={noteKind}
                  onChange={(e) => setNoteKind(e.target.value as typeof noteKind)}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                >
                  <option value="meeting">{tx('Megbeszélés')}</option>
                  <option value="project">{tx('Projekt')}</option>
                  <option value="journal">{tx('Napi napló')}</option>
                </select>
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder={tx('Jegyzet címe...')}
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={busy || !noteTitle.trim()}
                  onClick={async () => {
                    await postJson('/api/batch08/office/note-templates', {
                      kind: noteKind,
                      title: noteTitle,
                      saveToDailyJournal: true,
                    });
                    setNoteTitle('');
                    setStatusMsg(tx('Jegyzet-sablon létrehozva és naplóhoz fűzve.'));
                  }}
                  className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {tx('Létrehozás')}
                </button>
              </div>
              {(state.noteTemplates || [])[0] && (
                <pre className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[11px] font-mono whitespace-pre-wrap">
                  {(state.noteTemplates || [])[0].renderedMarkdown}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'letter_summary_diff' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F193 Letter Rewriter */}
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold">{tx('Levél-szerkesztő és Stílus-javító')}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <input
                type="text"
                value={letterRecip}
                onChange={(e) => setLetterRecip(e.target.value)}
                placeholder={tx('Címzett')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={letterSubj}
                onChange={(e) => setLetterSubj(e.target.value)}
                placeholder={tx('Tárgy')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <select
                value={letterTone}
                onChange={(e) => setLetterTone(e.target.value as typeof letterTone)}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="formal">{tx('Hivatalos')}</option>
                <option value="friendly">{tx('Barátságos')}</option>
                <option value="concise">{tx('Tömör')}</option>
                <option value="assertive">{tx('Határozott')}</option>
              </select>
            </div>
            <textarea
              rows={3}
              value={letterBody}
              onChange={(e) => setLetterBody(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const res = await postJson<{ draft: { rewrittenText: string } }>(
                  '/api/batch08/office/letter-rewrite',
                  {
                    recipient: letterRecip,
                    subject: letterSubj,
                    tone: letterTone,
                    originalText: letterBody,
                  }
                );
                setLetterOut(res.draft.rewrittenText);
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
            >
              {tx('Stílus Átfogalmazása')}
            </button>
            {letterOut && (
              <pre className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-xs whitespace-pre-wrap">
                {letterOut}
              </pre>
            )}
          </div>

          {/* F194 Long Summary & F195 LCS Diff */}
          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold">{tx('Hosszú Dokumentum Összefoglaló')}</h3>
              <input
                type="text"
                value={sumTitle}
                onChange={(e) => setSumTitle(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <textarea
                rows={3}
                value={sumBody}
                onChange={(e) => setSumBody(e.target.value)}
                placeholder={tx('Illeszd be a hosszú dokumentum szövegét...')}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={busy || !sumBody.trim()}
                onClick={async () => {
                  await postJson('/api/batch08/office/summarize', {
                    title: sumTitle,
                    text: sumBody,
                  });
                  setStatusMsg(tx('Dokumentum-összefoglaló elkészült.'));
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {tx('Összefoglalás')}
              </button>
              {(state.docSummaryDiffs || []).find((d) => d.kind === 'summary') && (
                <pre className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-xs whitespace-pre-wrap">
                  {(state.docSummaryDiffs || []).find((d) => d.kind === 'summary')?.summaryText}
                </pre>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <FileDiff className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Dokumentum-összehasonlítás (Diff)')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                <textarea
                  rows={4}
                  value={diffA}
                  onChange={(e) => setDiffA(e.target.value)}
                  aria-label={tx('Eredeti verzió')}
                  className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <textarea
                  rows={4}
                  value={diffB}
                  onChange={(e) => setDiffB(e.target.value)}
                  aria-label={tx('Új verzió')}
                  className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const res = await postJson<{ record: DocSummaryDiffRecord }>(
                    '/api/batch08/office/diff',
                    {
                      title: tx('Verzió diff'),
                      textA: diffA,
                      textB: diffB,
                    }
                  );
                  setLastDiff(res.record);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
              >
                {tx('Különbségek Mutatása')}
              </button>
              {lastDiff && (
                <div className="space-y-1 text-xs font-mono">
                  <div className="text-slate-500">{lastDiff.summaryText}</div>
                  <div className="border border-slate-200 dark:border-slate-800 rounded p-2 space-y-0.5 max-h-36 overflow-y-auto">
                    {(lastDiff.diffPreview || []).map((row, idx) => (
                      <div
                        key={idx}
                        className={
                          row.op === 'add'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : row.op === 'remove'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {row.op === 'add' ? '+ ' : row.op === 'remove' ? '- ' : '  '}
                        {row.text}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'pii_folder_archive_qr' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F196 PII Masking + F197 Confined Folder Organizer */}
          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Shield className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Személyes Adatok Anonimizálása / Maszkolása')}
              </h3>
              <textarea
                rows={3}
                value={piiInput}
                onChange={(e) => setPiiInput(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const res = await postJson<{ maskedText: string; totalRedacted: number }>(
                    '/api/batch08/office/pii-mask',
                    { text: piiInput }
                  );
                  setPiiOutput(res.maskedText);
                  setStatusMsg(tx('{0} személyes adat / titok maszkolva.', res.totalRedacted));
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
              >
                {tx('Anonimizálás Exporthoz')}
              </button>
              {piiOutput && (
                <pre className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-xs font-mono whitespace-pre-wrap">
                  {piiOutput}
                </pre>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Szabályalapú Mappa-rendező (Dry-Run & Workspace Védelem)')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono">
                <input
                  type="text"
                  value={folderRelDir}
                  onChange={(e) => setFolderRelDir(e.target.value)}
                  placeholder="docs"
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={folderExts}
                  onChange={(e) => setFolderExts(e.target.value)}
                  placeholder=".md, .pdf"
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={folderDest}
                  onChange={(e) => setFolderDest(e.target.value)}
                  placeholder="sorted"
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  try {
                    const res = await postJson<{ plannedMoves: Array<{ fileName: string }> }>(
                      '/api/batch08/office/folder-organize',
                      {
                        name: tx('Munkaterület szortírozás'),
                        relativeTargetDir: folderRelDir,
                        extensions: folderExts.split(',').map((s) => s.trim()),
                        destinationSubdir: folderDest,
                        dryRun: true,
                      }
                    );
                    setFolderPreview(
                      tx(
                        'Dry-run előnézet: {0} fájl egyezik ({1}).',
                        res.plannedMoves.length,
                        res.plannedMoves.map((m) => m.fileName).join(', ') || '-'
                      )
                    );
                  } catch (err) {
                    setFolderPreview(err instanceof Error ? err.message : tx('Hiba történt'));
                  }
                }}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Előnézet (Dry-Run)')}
              </button>
              {folderPreview && (
                <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                  {folderPreview}
                </div>
              )}
            </div>
          </div>

          {/* F198 Local Archive & F199 QR/Barcode */}
          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Archive className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Helyi Dokumentum-archívum & Kereső')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <input
                  type="text"
                  value={archTitle}
                  onChange={(e) => setArchTitle(e.target.value)}
                  placeholder={tx('Archiválandó dokumentum címe')}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={archQuery}
                  onChange={(e) => setArchQuery(e.target.value)}
                  placeholder={tx('Keresés az archívumban...')}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
              </div>
              <textarea
                rows={2}
                value={archText}
                onChange={(e) => setArchText(e.target.value)}
                placeholder={tx('Dokumentum szövege archiváláshoz...')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  disabled={busy || !archTitle.trim() || !archText.trim()}
                  onClick={async () => {
                    await postJson('/api/batch08/office/archive', {
                      title: archTitle,
                      contentText: archText,
                      tags: ['irodai'],
                    });
                    setArchTitle('');
                    setArchText('');
                    const r = await fetch(
                      `/api/batch08/office/archive/search?q=${encodeURIComponent(archQuery)}`
                    );
                    if (r.ok) {
                      const j = (await r.json()) as { items: ArchivedDocumentItem[] };
                      setArchHits(j.items || []);
                    }
                  }}
                  className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {tx('Archiválás')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch(
                      `/api/batch08/office/archive/search?q=${encodeURIComponent(archQuery)}`
                    );
                    if (r.ok) {
                      const j = (await r.json()) as { items: ArchivedDocumentItem[] };
                      setArchHits(j.items || []);
                    }
                  }}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Keresés')}
                </button>
              </div>
              {archHits.slice(0, 3).map((doc) => (
                <div
                  key={doc.id}
                  className="p-2 border border-slate-200 dark:border-slate-800 rounded text-xs"
                >
                  <div className="font-medium">
                    {doc.title} · {new Date(doc.archivedAt).toLocaleDateString(intlLocale)}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">
                    {doc.redactedPreview || doc.contentText}
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <QrCode className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('QR / Vonalkód Generátor & Tartalom-olvasó')}
              </h3>
              <div className="flex flex-wrap gap-2 text-xs">
                <select
                  value={bcKind}
                  onChange={(e) => setBcKind(e.target.value as BarcodeQrRecord['kind'])}
                  className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                >
                  <option value="qr">QR</option>
                  <option value="ean13">EAN-13</option>
                  <option value="code128">Code128</option>
                </select>
                <input
                  type="text"
                  value={bcPayload}
                  onChange={(e) => setBcPayload(e.target.value)}
                  className="flex-1 min-w-[160px] px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={busy || !bcPayload.trim()}
                  onClick={async () => {
                    await postJson('/api/batch08/office/barcode', {
                      kind: bcKind,
                      payload: bcPayload,
                    });
                    setStatusMsg(tx('Kód elkészült.'));
                  }}
                  className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium whitespace-nowrap shrink-0"
                >
                  {tx('Generálás')}
                </button>
              </div>
              {barcodes[0] && (
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <img
                    src={`data:image/svg+xml;base64,${barcodes[0].svgBase64}`}
                    alt={barcodes[0].payload}
                    className="h-28 w-auto border border-slate-200 dark:border-slate-800 rounded bg-white p-1"
                  />
                  <div className="text-xs font-mono space-y-1">
                    <div>
                      {tx('Típus:')} {barcodes[0].parsedKind || barcodes[0].kind}
                    </div>
                    <div>{barcodes[0].payload}</div>
                    {typeof barcodes[0].checksumValid === 'boolean' && (
                      <div>
                        {tx('Ellenőrző összeg:')}{' '}
                        {barcodes[0].checksumValid ? tx('Érvényes') : tx('Hibás')}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
