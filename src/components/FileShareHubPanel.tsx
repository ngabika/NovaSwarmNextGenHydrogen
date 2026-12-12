import React, { useCallback, useEffect, useState } from 'react';
import {
  Clipboard,
  CopyCheck,
  Download,
  FileArchive,
  FolderSearch,
  FolderSync,
  Image,
  Link2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  ClipboardHistoryItem,
  DownloadJobRecord,
  DuplicateFileScanResult,
  ExpiringShareLink,
  FolderWatchRule,
  ImageProcessResult,
  ReportBundleRecord,
  SyncthingFolderStatus,
  WorkspaceFileSearchHit,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface Props {
  onRefreshState: () => Promise<void>;
}

export const FileShareHubPanel: React.FC<Props> = ({ onRefreshState }) => {
  const { tx, intlLocale } = useLocale();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [clipboard, setClipboard] = useState<ClipboardHistoryItem[]>([]);
  const [links, setLinks] = useState<ExpiringShareLink[]>([]);
  const [syncthingFolders, setSyncthingFolders] = useState<SyncthingFolderStatus[]>([]);
  const [downloadJobs, setDownloadJobs] = useState<DownloadJobRecord[]>([]);
  const [watchRules, setWatchRules] = useState<FolderWatchRule[]>([]);
  const [imageResults, setImageResults] = useState<ImageProcessResult[]>([]);
  const [reportBundles, setReportBundles] = useState<ReportBundleRecord[]>([]);

  // Share link form (F271 + F278)
  const [shareKind, setShareKind] = useState<'workspace_file' | 'text_snippet'>('text_snippet');
  const [shareLabel, setShareLabel] = useState('');
  const [sharePathOrText, setSharePathOrText] = useState('');
  const [shareTtlMin, setShareTtlMin] = useState(60);
  const [shareMaxDl, setShareMaxDl] = useState(5);
  const [sharePw, setSharePw] = useState('');

  // Clipboard sync (F272)
  const [clipText, setClipText] = useState('');
  const [clipDevice, setClipDevice] = useState('laptop-böngésző');

  // Syncthing (F273)
  const [syncthingUrl, setSyncthingUrl] = useState('');

  // Download manager (F274)
  const [dlUrl, setDlUrl] = useState('');
  const [dlDir, setDlDir] = useState('data/downloads');
  const [dlDryRun, setDlDryRun] = useState(true);

  // Search & Dedupe (F275, F276)
  const [searchQuery, setSearchQuery] = useState('package.json');
  const [searchHits, setSearchHits] = useState<WorkspaceFileSearchHit[]>([]);
  const [dedupeResult, setDedupeResult] = useState<DuplicateFileScanResult | null>(null);

  // Folder Watch (F277)
  const [watchName, setWatchName] = useState('');
  const [watchDir, setWatchDir] = useState('data');
  const [watchGlob, setWatchGlob] = useState('*.md');
  const [watchEvalPath, setWatchEvalPath] = useState('data/jegyzet.md');

  // Report Bundle (F280)
  const [repTitle, setRepTitle] = useState('NovaSwarm Rendszer-jelentés');
  const [repFormat, setRepFormat] = useState<'markdown' | 'json' | 'html'>('markdown');

  const loadOverview = useCallback(async () => {
    try {
      const r = await fetch('/api/batch10/overview');
      if (r.ok) {
        const d = (await r.json()) as {
          fileshare?: {
            clipboardHistory: ClipboardHistoryItem[];
            expiringShareLinks: ExpiringShareLink[];
            syncthingFolders: SyncthingFolderStatus[];
            downloadJobs: DownloadJobRecord[];
            folderWatchRules: FolderWatchRule[];
            imageProcessResults: ImageProcessResult[];
            reportBundles: ReportBundleRecord[];
          };
        };
        if (d.fileshare) {
          setClipboard(d.fileshare.clipboardHistory || []);
          setLinks(d.fileshare.expiringShareLinks || []);
          setSyncthingFolders(d.fileshare.syncthingFolders || []);
          setDownloadJobs(d.fileshare.downloadJobs || []);
          setWatchRules(d.fileshare.folderWatchRules || []);
          setImageResults(d.fileshare.imageProcessResults || []);
          setReportBundles(d.fileshare.reportBundles || []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleCreateShareLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareLabel.trim() || !sharePathOrText.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const r = await fetch('/api/batch10/fileshare/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: shareKind,
          label: shareLabel,
          relativePath: shareKind === 'workspace_file' ? sharePathOrText : undefined,
          textContent: shareKind === 'text_snippet' ? sharePathOrText : undefined,
          ttlMinutes: shareTtlMin,
          maxDownloads: shareMaxDl,
          password: sharePw.trim() || undefined,
        }),
      });
      const d = (await r.json()) as { ok?: boolean; error?: string };
      if (!r.ok) throw new Error(d.error || 'Hiba');
      setShareLabel('');
      setSharePathOrText('');
      setSharePw('');
      setStatusMsg(tx('Lejáró LAN megosztási link és QR-kód elkészítve.'));
      await loadOverview();
      await onRefreshState();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePushClipboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clipText.trim()) return;
    setBusy(true);
    try {
      const r = await fetch('/api/batch10/fileshare/clipboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clipText, sourceDevice: clipDevice }),
      });
      if (!r.ok) throw new Error('Vágólap hiba');
      setClipText('');
      setStatusMsg(tx('Vágólap szinkronizálva.'));
      await loadOverview();
    } finally {
      setBusy(false);
    }
  };

  const handleSyncthingSync = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const r = await fetch('/api/batch10/fileshare/syncthing/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ syncthingUrl: syncthingUrl.trim() || undefined }),
      });
      const d = (await r.json()) as { detail?: string; error?: string };
      if (!r.ok) throw new Error(d.error || 'Syncthing hiba');
      setStatusMsg(d.detail || tx('Syncthing állapot frissítve.'));
      await loadOverview();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dlUrl.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const r = await fetch('/api/batch10/fileshare/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: dlUrl, targetRelativeDir: dlDir, dryRun: dlDryRun }),
      });
      const d = (await r.json()) as { job?: DownloadJobRecord; error?: string };
      if (!r.ok) throw new Error(d.error || 'Letöltési hiba');
      setDlUrl('');
      setStatusMsg(d.job?.detail || tx('Letöltés kész.'));
      await loadOverview();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSearchWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setBusy(true);
    try {
      const r = await fetch('/api/batch10/fileshare/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery, searchContent: true, maxResults: 25 }),
      });
      const d = (await r.json()) as {
        hits?: WorkspaceFileSearchHit[];
        scannedFiles?: number;
        error?: string;
      };
      if (!r.ok) throw new Error(d.error || 'Keresési hiba');
      setSearchHits(d.hits || []);
      setStatusMsg(
        tx('{0} átvizsgált fájlban {1} találat.', d.scannedFiles || 0, (d.hits || []).length)
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleScanDedupe = async () => {
    setBusy(true);
    try {
      const r = await fetch('/api/batch10/fileshare/dedupe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relativeDir: '.', dryRun: true }),
      });
      const d = (await r.json()) as DuplicateFileScanResult & { error?: string };
      if (!r.ok) throw new Error(d.error || 'Duplikátum keresési hiba');
      setDedupeResult(d);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAddWatchRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!watchName.trim()) return;
    setBusy(true);
    try {
      const r = await fetch('/api/batch10/fileshare/watch-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: watchName,
          watchRelativeDir: watchDir,
          filenameGlob: watchGlob,
          actionKind: 'notify',
        }),
      });
      if (!r.ok) throw new Error('Szabály hiba');
      setWatchName('');
      setStatusMsg(tx('Mappa-megfigyelő szabály felvéve.'));
      await loadOverview();
    } finally {
      setBusy(false);
    }
  };

  const handleEvalWatch = async () => {
    if (!watchEvalPath.trim()) return;
    setBusy(true);
    try {
      const r = await fetch('/api/batch10/fileshare/watch-rules/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relativeFilePath: watchEvalPath }),
      });
      const d = (await r.json()) as { actionsTaken?: string[]; error?: string };
      if (!r.ok) throw new Error(d.error || 'Kiértékelési hiba');
      setStatusMsg(
        (d.actionsTaken || []).length > 0
          ? tx('Aktivált szabályok: {0}', (d.actionsTaken || []).join('; '))
          : tx('Nincs illeszkedő mappa-megfigyelő szabály.')
      );
      await loadOverview();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const dataBase64 = btoa(bin);
      const r = await fetch('/api/batch10/fileshare/image/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, dataBase64, saveToWorkspace: true }),
      });
      const d = (await r.json()) as { result?: ImageProcessResult; error?: string };
      if (!r.ok) throw new Error(d.error || 'Képfeldolgozási hiba');
      setStatusMsg(d.result?.captionSummary || tx('Kép feldolgozva.'));
      await loadOverview();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleBuildReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repTitle.trim()) return;
    setBusy(true);
    try {
      const r = await fetch('/api/batch10/fileshare/report-bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: repTitle, format: repFormat, maskPii: true }),
      });
      const d = (await r.json()) as { bundle?: ReportBundleRecord; error?: string };
      if (!r.ok) throw new Error(d.error || 'Jelentés hiba');
      setStatusMsg(tx('Letölthető jelentés-csomag elkészült ({0}).', d.bundle?.fileName || ''));
      await loadOverview();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const downloadBundleToBrowser = (bundle: ReportBundleRecord) => {
    const mime =
      bundle.format === 'json'
        ? 'application/json'
        : bundle.format === 'html'
          ? 'text/html'
          : 'text/markdown';
    const blob = new Blob([bundle.previewContent], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = bundle.fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="p-6 text-xs text-slate-500">
        {tx('Fájl- és adatmegosztási központ betöltése...')}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <QrCode className="h-4 w-4 text-slate-700" />
            {tx('Fájl- és Adatmegosztás Központ (F271–F280)')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tx(
              'QR LAN megosztás, eszközök közti vágólap, Syncthing, SSRF-védett letöltő, munkaterületi fájlkereső, SHA-256 duplikátum-figyelő és jelentés-csomagok.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {tx('Frissítés')}
        </button>
      </div>

      {statusMsg && (
        <div className="bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg flex items-center justify-between gap-2">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-slate-300 hover:text-white"
          >
            ×
          </button>
        </div>
      )}

      {/* F271 & F278: Quick LAN File Share + Expiring Temporary Link with QR & Passcode */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Link2 className="h-4 w-4 text-slate-600" />
            {tx('Gyors LAN-megosztás (QR + Lejáró Ideiglenes Link, F271 & F278)')}
          </h3>
          <form
            onSubmit={handleCreateShareLink}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs"
          >
            <select
              value={shareKind}
              onChange={(e) => setShareKind(e.target.value as 'workspace_file' | 'text_snippet')}
              className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded bg-white"
            >
              <option value="text_snippet">{tx('Szöveg / Jegyzet')}</option>
              <option value="workspace_file">{tx('Munkaterületi Fájl')}</option>
            </select>
            <input
              type="text"
              value={shareLabel}
              onChange={(e) => setShareLabel(e.target.value)}
              placeholder={tx('Megosztás neve')}
              className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded"
            />
            <input
              type="password"
              value={sharePw}
              onChange={(e) => setSharePw(e.target.value)}
              placeholder={tx('Opcionális jelszó')}
              className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded"
            />
            <input
              type="text"
              value={sharePathOrText}
              onChange={(e) => setSharePathOrText(e.target.value)}
              placeholder={
                shareKind === 'workspace_file'
                  ? tx('Relatív útvonal (pl. README.md)')
                  : tx('Megosztandó szöveg...')
              }
              className="sm:col-span-4 px-2.5 py-1.5 border border-slate-300 rounded font-mono"
            />
            <input
              type="number"
              min={1}
              max={10080}
              value={shareTtlMin}
              onChange={(e) => setShareTtlMin(Number(e.target.value))}
              aria-label={tx('Érvényesség (perc)')}
              className="px-2.5 py-1.5 border border-slate-300 rounded font-mono tabular-nums"
            />
            <input
              type="number"
              min={1}
              max={100}
              value={shareMaxDl}
              onChange={(e) => setShareMaxDl(Number(e.target.value))}
              aria-label={tx('Max letöltés')}
              className="px-2.5 py-1.5 border border-slate-300 rounded font-mono tabular-nums"
            />
            <button
              type="submit"
              disabled={busy || !shareLabel.trim() || !sharePathOrText.trim()}
              className="sm:col-span-6 px-3 py-1.5 bg-slate-900 text-white rounded font-medium disabled:opacity-50"
            >
              {tx('+ Ideiglenes Link & QR Generálása')}
            </button>
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {links.length === 0 ? (
              <p className="text-xs text-slate-500">
                {tx('Nincs még aktív ideiglenes megosztási link.')}
              </p>
            ) : (
              links.map((lk) => (
                <div
                  key={lk.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={lk.qrSvgDataUri}
                      alt={lk.label}
                      className="w-16 h-16 border border-slate-200 rounded bg-white shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">
                        {lk.label} {lk.revoked ? `(${tx('Visszavonva')})` : ''}
                      </div>
                      <div className="font-mono text-[11px] text-slate-600 truncate">
                        {lk.shareUrl}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {tx('Letöltések:')} {lk.downloadsUsed}/{lk.maxDownloads} · {tx('Jelszó:')}{' '}
                        {lk.hasPassword ? tx('Igen') : tx('Nem')} ·{' '}
                        {new Date(lk.expiresAt).toLocaleString(intlLocale)}
                      </div>
                    </div>
                  </div>
                  {!lk.revoked && (
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/batch10/fileshare/link/${lk.id}/revoke`, {
                          method: 'POST',
                        });
                        await loadOverview();
                      }}
                      className="text-slate-400 hover:text-red-600 shrink-0"
                      aria-label={tx('Link visszavonása')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* F272 & F273: Clipboard Sync + Syncthing */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Clipboard className="h-4 w-4 text-slate-600" />
            {tx('Vágólap-szinkron & Syncthing (F272, F273)')}
          </h3>
          <form onSubmit={handlePushClipboard} className="space-y-2 text-xs">
            <div className="flex gap-2">
              <input
                type="text"
                value={clipText}
                onChange={(e) => setClipText(e.target.value)}
                placeholder={tx('Vágólap elem küldése eszközöknek...')}
                className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded"
              />
              <input
                type="text"
                value={clipDevice}
                onChange={(e) => setClipDevice(e.target.value)}
                aria-label={tx('Forrás eszköz')}
                className="w-28 px-2 py-1.5 border border-slate-300 rounded font-mono"
              />
              <button
                type="submit"
                disabled={busy || !clipText.trim()}
                className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium disabled:opacity-50"
              >
                {tx('Küldés')}
              </button>
            </div>
          </form>

          <div className="space-y-1 max-h-32 overflow-y-auto">
            {clipboard.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="p-2 bg-slate-50 border border-slate-200 rounded text-xs flex justify-between gap-2"
              >
                <span className="truncate font-mono">{item.content}</span>
                <span className="text-[11px] text-slate-500 shrink-0">
                  {item.sourceDevice || item.kind}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
              <FolderSync className="h-4 w-4 text-slate-600" />
              {tx('Syncthing Jegyzet- és Fájlszinkron')}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={syncthingUrl}
                onChange={(e) => setSyncthingUrl(e.target.value)}
                placeholder="http://127.0.0.1:8384"
                className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded font-mono"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSyncthingSync()}
                className="px-3 py-1.5 border border-slate-300 rounded hover:bg-slate-50"
              >
                {tx('Szinkronizálás')}
              </button>
            </div>
            {syncthingFolders.map((f) => (
              <div
                key={f.id}
                className="text-[11px] font-mono bg-slate-50 px-2.5 py-1.5 rounded flex justify-between"
              >
                <span>
                  {f.label} ({f.localPath})
                </span>
                <span>
                  {f.syncState} · {f.completionPct}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* F274, F275, F276: Download Manager, File Search, Duplicate SHA-256 Finder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Download className="h-4 w-4 text-slate-600" />
            {tx('SSRF-védett Letöltés-kezelő (F274)')}
          </h3>
          <form onSubmit={handleDownloadUrl} className="space-y-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={dlUrl}
                onChange={(e) => setDlUrl(e.target.value)}
                placeholder="https://example.com/file.txt"
                className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded font-mono"
              />
              <input
                type="text"
                value={dlDir}
                onChange={(e) => setDlDir(e.target.value)}
                aria-label={tx('Célmappa')}
                className="px-2.5 py-1.5 border border-slate-300 rounded font-mono"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-slate-600">
                <input
                  type="checkbox"
                  checked={dlDryRun}
                  onChange={(e) => setDlDryRun(e.target.checked)}
                />
                <span>{tx('Dry-run ellenőrzés (csak biztonsági validáció)')}</span>
              </label>
              <button
                type="submit"
                disabled={busy || !dlUrl.trim()}
                className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium disabled:opacity-50"
              >
                {tx('Letöltés Indítása')}
              </button>
            </div>
          </form>
          <div className="space-y-1 max-h-36 overflow-y-auto">
            {downloadJobs.slice(0, 5).map((j) => (
              <div
                key={j.id}
                className="p-2 bg-slate-50 border border-slate-200 rounded text-[11px] font-mono flex justify-between gap-2"
              >
                <span className="truncate">
                  [{j.status}] {j.fileName} — {j.detail}
                </span>
                <span>{j.bytesDownloaded} B</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FolderSearch className="h-4 w-4 text-slate-600" />
              {tx('Munkaterületi Fájlkereső & SHA-256 Duplikátumok (F275, F276)')}
            </h3>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleScanDedupe()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
            >
              <CopyCheck className="h-3.5 w-3.5" />
              {tx('Duplikátum Keresés')}
            </button>
          </div>
          <form onSubmit={handleSearchWorkspace} className="flex gap-2 text-xs">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tx('Fájlnév vagy tartalom keresése...')}
              className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded font-mono"
            />
            <button
              type="submit"
              disabled={busy || !searchQuery.trim()}
              className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium disabled:opacity-50"
            >
              {tx('Keresés')}
            </button>
          </form>
          {searchHits.length > 0 && (
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {searchHits.slice(0, 8).map((h) => (
                <div
                  key={h.relativePath}
                  className="p-2 bg-slate-50 border border-slate-200 rounded text-[11px] font-mono"
                >
                  <div className="font-semibold text-slate-900">
                    {h.relativePath} ({h.matchedBy})
                  </div>
                  {h.snippet && <div className="text-slate-600 truncate">{h.snippet}</div>}
                </div>
              ))}
            </div>
          )}
          {dedupeResult && (
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs font-mono">
              {tx(
                '{0} fájl ellenőrizve -> {1} duplikátum-csoport.',
                dedupeResult.totalFilesScanned,
                dedupeResult.duplicateGroups.length
              )}
            </div>
          )}
        </div>
      </div>

      {/* F277, F279, F280: Folder Watch Rules, Image Upload Processor & Downloadable Report Bundles */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-slate-600" />
            {tx('Mappa-megfigyelő & Képfeldolgozás (F277, F279)')}
          </h3>
          <form
            onSubmit={handleAddWatchRule}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs"
          >
            <input
              type="text"
              value={watchName}
              onChange={(e) => setWatchName(e.target.value)}
              placeholder={tx('Szabály neve')}
              className="px-2.5 py-1.5 border border-slate-300 rounded"
            />
            <input
              type="text"
              value={watchDir}
              onChange={(e) => setWatchDir(e.target.value)}
              aria-label={tx('Megfigyelt mappa')}
              className="px-2.5 py-1.5 border border-slate-300 rounded font-mono"
            />
            <input
              type="text"
              value={watchGlob}
              onChange={(e) => setWatchGlob(e.target.value)}
              aria-label={tx('Fájlminta')}
              className="px-2.5 py-1.5 border border-slate-300 rounded font-mono"
            />
            <button
              type="submit"
              disabled={busy || !watchName.trim()}
              className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium disabled:opacity-50"
            >
              {tx('+ Szabály')}
            </button>
          </form>

          <div className="flex gap-2 text-xs">
            <input
              type="text"
              value={watchEvalPath}
              onChange={(e) => setWatchEvalPath(e.target.value)}
              aria-label={tx('Teszt fájlesemény útvonal')}
              className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded font-mono"
            />
            <button
              type="button"
              disabled={busy || !watchEvalPath.trim()}
              onClick={() => void handleEvalWatch()}
              className="px-3 py-1.5 border border-slate-300 rounded hover:bg-slate-50"
            >
              {tx('Esemény Szimulálása')}
            </button>
          </div>
          {watchRules.slice(0, 3).map((r) => (
            <div
              key={r.id}
              className="text-[11px] font-mono bg-slate-50 px-2.5 py-1.5 rounded flex justify-between"
            >
              <span>
                {r.name} ({r.watchRelativeDir}/{r.filenameGlob})
              </span>
              <span>
                {r.matchesCount} {tx('találat')}
              </span>
            </div>
          ))}

          <div className="pt-2 border-t border-slate-100 space-y-2 text-xs">
            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
              <Image className="h-4 w-4 text-slate-600" />
              {tx('Kép-feltöltés -> Helyi Feldolgozás & EXIF-tisztítás (F279)')}
            </div>
            <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
              <span>{tx('Kép Feltöltése (PNG/JPEG/SVG)')}</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handleImageUpload(e)}
                className="hidden"
              />
            </label>
            {imageResults.slice(0, 3).map((im) => (
              <div key={im.id} className="text-[11px] font-mono bg-slate-50 p-2 rounded">
                {im.captionSummary}
              </div>
            ))}
          </div>
        </div>

        {/* F280: Downloadable Report Bundles */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <FileArchive className="h-4 w-4 text-slate-600" />
            {tx('Letölthető Jelentés-csomagok (F280)')}
          </h3>
          <form onSubmit={handleBuildReport} className="flex flex-wrap gap-2 text-xs">
            <input
              type="text"
              value={repTitle}
              onChange={(e) => setRepTitle(e.target.value)}
              placeholder={tx('Jelentés címe')}
              className="flex-1 min-w-44 px-2.5 py-1.5 border border-slate-300 rounded"
            />
            <select
              value={repFormat}
              onChange={(e) => setRepFormat(e.target.value as 'markdown' | 'json' | 'html')}
              className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
            >
              <option value="markdown">Markdown (.md)</option>
              <option value="json">JSON (.json)</option>
              <option value="html">HTML (.html)</option>
            </select>
            <button
              type="submit"
              disabled={busy || !repTitle.trim()}
              className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium disabled:opacity-50"
            >
              {tx('Csomag Generálása')}
            </button>
          </form>

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {reportBundles.length === 0 ? (
              <p className="text-xs text-slate-500">
                {tx('Még nem készült letölthető jelentés-csomag.')}
              </p>
            ) : (
              reportBundles.map((b) => (
                <div
                  key={b.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{b.title}</div>
                    <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {b.fileName} · {b.sizeBytes} B · SHA:{b.sha256.slice(0, 10)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadBundleToBrowser(b)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 bg-white rounded hover:bg-slate-100 shrink-0"
                  >
                    <Download className="h-3 w-3" />
                    {tx('Letöltés')}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
