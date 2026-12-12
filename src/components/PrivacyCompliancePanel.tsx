import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Database,
  EyeOff,
  FileLock2,
  FolderLock,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import type {
  DataInventoryEntry,
  OutboundDataAuditItem,
  PasswordProtectedExportRecord,
  PrivacyAccessLogEntry,
  PrivacyForgetRun,
  PrivacyRetentionRule,
  Settings,
  VaultEncryptedFolder,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface Props {
  settings?: Settings;
  onRefreshState: () => Promise<void>;
}

interface PrivacyImpactNote {
  domain: string;
  storedLocally: string;
  cloudExposureRisk: 'none' | 'low' | 'guarded';
  controlsApplied: string;
}

interface OverviewPayload {
  dataInventory: {
    generatedAt: string;
    totalEstimatedBytes: number;
    totalRecords: number;
    items: DataInventoryEntry[];
  };
  privacyRetentionRules: PrivacyRetentionRule[];
  privacyAccessLogs: PrivacyAccessLogEntry[];
  privacyForgetRuns: PrivacyForgetRun[];
  outboundDataAudit: OutboundDataAuditItem[];
  vaultEncryptedFolders: VaultEncryptedFolder[];
  encryptedExportRecords: PasswordProtectedExportRecord[];
  privacyImpactNotes: PrivacyImpactNote[];
}

export const PrivacyCompliancePanel: React.FC<Props> = ({ settings, onRefreshState }) => {
  const { tx } = useLocale();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // F242 Right to be forgotten
  const [forgetQuery, setForgetQuery] = useState('');
  const [forgetPreview, setForgetPreview] = useState<PrivacyForgetRun | null>(null);

  // F243 Inbound PII scan
  const [piiInput, setPiiInput] = useState('');
  const [piiResult, setPiiResult] = useState<{
    hasPii: boolean;
    totalRedacted: number;
    maskedText: string;
  } | null>(null);

  // F248 Encrypted Vault folder
  const [folderName, setFolderName] = useState('');
  const [folderContent, setFolderContent] = useState('');
  const [folderPassword, setFolderPassword] = useState('');
  const [unlockPasswords, setUnlockPasswords] = useState<Record<string, string>>({});
  const [unlockedText, setUnlockedText] = useState<Record<string, string>>({});

  // F249 Password-protected export
  const [exportLabel, setExportLabel] = useState('Teljes személyes export');
  const [exportPassword, setExportPassword] = useState('');
  const [exportBundleJson, setExportBundleJson] = useState('');
  const [decryptPassword, setDecryptPassword] = useState('');
  const [decryptedPreview, setDecryptedPreview] = useState('');

  const loadData = useCallback(async () => {
    const res = await fetch('/api/batch09/overview', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as OverviewPayload;
      setData(json);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleSetting = async (
    key: 'privacyLocalOnlySensitive' | 'privacyAutoMaskInbound',
    nextVal: boolean
  ) => {
    setBusy(key);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: nextVal }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setBanner({ ok: false, text: json.error || `HTTP ${res.status}` });
      } else {
        setBanner({ ok: true, text: tx('Adatvédelmi beállítás mentve.') });
        await Promise.all([loadData(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  const runForget = async (dryRun: boolean) => {
    if (!forgetQuery.trim()) return;
    setBusy(dryRun ? 'forget-dry' : 'forget-exec');
    try {
      const res = await fetch('/api/batch09/privacy/forget', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subjectQuery: forgetQuery.trim(), dryRun }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        run?: PrivacyForgetRun;
        error?: string;
      };
      if (!res.ok) {
        setBanner({ ok: false, text: json.error || `HTTP ${res.status}` });
      } else if (json.run) {
        setForgetPreview(json.run);
        setBanner({
          ok: true,
          text: dryRun
            ? tx('Elfelejtés száraz előnézet elkészült (még nem történt törlés).')
            : tx(
                'Elfelejtés végrehajtva ({0} rekord törölve, az audit hash-lánc ép maradt).',
                json.run.removedTotal
              ),
        });
        await Promise.all([loadData(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header + F247 / F243 Switches */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Adatvédelem, GDPR Megfelelés & Titkosított Széf')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              'Valós adatleltár, Elfelejtés varázsló sértetlen audit lánccal, PII szűrő, kimenő forgalom-ellenőrző és AES-256-GCM mappák'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy === 'privacyLocalOnlySensitive'}
            onClick={() =>
              void toggleSetting(
                'privacyLocalOnlySensitive',
                !(settings?.privacyLocalOnlySensitive ?? true)
              )
            }
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 ${
              (settings?.privacyLocalOnlySensitive ?? true)
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
            }`}
          >
            {tx('Csak helyi mód (F247)')}:{' '}
            {(settings?.privacyLocalOnlySensitive ?? true) ? tx('AKTÍV') : tx('Ki')}
          </button>
          <button
            type="button"
            disabled={busy === 'privacyAutoMaskInbound'}
            onClick={() =>
              void toggleSetting(
                'privacyAutoMaskInbound',
                !(settings?.privacyAutoMaskInbound ?? true)
              )
            }
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 ${
              (settings?.privacyAutoMaskInbound ?? true)
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
            }`}
          >
            {tx('Bejövő PII maszkolás (F243)')}:{' '}
            {(settings?.privacyAutoMaskInbound ?? true) ? tx('AKTÍV') : tx('Ki')}
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {tx('Frissítés')}
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-lg border text-xs ${
            banner.ok
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* F241 Data Inventory & F242 Right to be Forgotten */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Database className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              {tx('Személyes Adatleltár — Hol Mi Tárolódik (F241)')}
            </h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {data?.dataInventory.totalRecords ?? 0} {tx('rekord')} ·{' '}
              {Math.round((data?.dataInventory.totalEstimatedBytes ?? 0) / 1024)} KB
            </span>
          </div>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {(data?.dataInventory.items || []).map((item) => (
              <div
                key={item.category}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {item.category}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">
                    {item.storePathOrSource}
                  </div>
                  <div className="text-[11px] text-slate-500">{item.retentionPolicyNote}</div>
                </div>
                <div className="text-right font-mono text-[11px] tabular-nums shrink-0">
                  <div>
                    {item.recordCount} db · {Math.round(item.estimatedBytes / 1024)} KB
                  </div>
                  <div className="text-slate-500">
                    {item.encryptedAtRest
                      ? tx('Titkosított')
                      : item.containsPii
                        ? 'PII'
                        : tx('Rendszer')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('„Elfelejtés” Varázsló — Sértetlen Audit Lánccal (F242)')}
          </h3>
          <p className="text-xs text-slate-500">
            {tx(
              'Keresési előnézet és végleges törlés a memóriákból, CRM-ből és archívumból; az audit hash-lánc sosem módosul.'
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={forgetQuery}
              onChange={(e) => setForgetQuery(e.target.value)}
              placeholder={tx('Név, e-mail vagy kulcsszó...')}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={busy === 'forget-dry' || forgetQuery.trim().length < 2}
              onClick={() => void runForget(true)}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {tx('Előnézet')}
            </button>
            <button
              type="button"
              disabled={busy === 'forget-exec' || forgetQuery.trim().length < 2}
              onClick={() => void runForget(false)}
              className="px-3 py-1.5 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {tx('Elfelejtés Végrehajtása')}
            </button>
          </div>
          {forgetPreview && (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs font-mono space-y-1 tabular-nums">
              <div>
                {forgetPreview.dryRun ? tx('Előnézet') : tx('Végrehajtva')}:{' '}
                {forgetPreview.subjectQuery}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                Memória: {forgetPreview.matchedMemories} · Tények: {forgetPreview.matchedFacts} ·
                CRM: {forgetPreview.matchedCrmOrContacts} · Dokumentum:{' '}
                {forgetPreview.matchedArchivedDocs}
              </div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                Audit lánc megőrizve: {forgetPreview.auditChainValidAfter ? 'ÉP ✅' : 'FIGYELEM'}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* F243 Inbound PII Detector & F244 Retention Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <EyeOff className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Bejövő PII Szűrő & Maszkoló Próba (F243)')}
          </h3>
          <textarea
            rows={3}
            value={piiInput}
            onChange={(e) => setPiiInput(e.target.value)}
            placeholder={tx(
              'Illessz be szöveget (pl. TAJ: 123-456-789, teszt@example.hu, +36301234567)...'
            )}
            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
          />
          <button
            type="button"
            disabled={!piiInput.trim()}
            onClick={async () => {
              const res = await fetch('/api/batch09/privacy/scan-pii', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: piiInput }),
              });
              if (res.ok) {
                const json = (await res.json()) as {
                  result?: { hasPii: boolean; totalRedacted: number; maskedText: string };
                };
                if (json.result) setPiiResult(json.result);
                await loadData();
              }
            }}
            className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {tx('PII Ellenőrzés & Maszkolás')}
          </button>
          {piiResult && (
            <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs space-y-1">
              <div className="font-mono text-[11px]">
                {tx('Észlelt és maszkolt PII')}: {piiResult.totalRedacted} db
              </div>
              <pre className="text-[11px] font-mono whitespace-pre-wrap break-words">
                {piiResult.maskedText}
              </pre>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Archive className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              {tx('Adatmegőrzési Szabályok (F244)')}
            </h3>
            <button
              type="button"
              onClick={async () => {
                const res = await fetch('/api/batch09/privacy/retention/apply', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ dryRun: true }),
                });
                if (res.ok) {
                  const json = (await res.json()) as {
                    perRule?: Array<{ matchedCount: number }>;
                  };
                  const total = (json.perRule || []).reduce((a, b) => a + b.matchedCount, 0);
                  setBanner({
                    ok: true,
                    text: tx('Megőrzési ellenőrzés (dry-run): {0} lejáró elem.', total),
                  });
                }
              }}
              className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {tx('Dry-Run Ellenőrzés')}
            </button>
          </div>
          <div className="space-y-2">
            {(data?.privacyRetentionRules || []).map((rule) => (
              <div
                key={rule.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-slate-900 dark:text-slate-100">{rule.label}</div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {rule.maxAgeDays} {tx('nap')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/batch09/privacy/retention/${rule.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ enabled: !rule.enabled }),
                    });
                    await loadData();
                  }}
                  className={`px-2.5 py-1 text-[11px] font-mono rounded border ${
                    rule.enabled
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-emerald-700'
                      : 'bg-white dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {rule.enabled ? tx('AKTÍV') : tx('KI')}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* F245 Access Log & F246 Outbound Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {tx('Személyes Adat Hozzáférési Napló (F245)')}
          </h3>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {(data?.privacyAccessLogs || []).slice(0, 12).map((l) => (
              <div
                key={l.id}
                className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-[11px] font-mono"
              >
                <span className="font-semibold">[{l.action}]</span> {l.summary}
              </div>
            ))}
            {(data?.privacyAccessLogs || []).length === 0 && (
              <div className="text-xs text-slate-500">
                {tx('Még nincs rögzített személyes adat hozzáférés.')}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Kimenő Adatellenőrző — Mi Hagyja El a Gépet (F246)')}
          </h3>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {(data?.outboundDataAudit || []).map((o, idx) => (
              <div
                key={`${o.name}-${idx}`}
                className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs"
              >
                <div className="flex justify-between gap-2 font-semibold">
                  <span>{o.name}</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {o.piiProtectionMode}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {o.providerOrHost} · {o.dataScope} · {o.recentCallsCount} {tx('hívás')}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* F248 Encrypted Vault Folders & F249 Password-Protected Export */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FolderLock className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Titkosított Széf-Mappák (AES-256-GCM — F248)')}
          </h3>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              placeholder={tx('Mappa neve (pl. Adóbevallások)')}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <input
              type="password"
              value={folderPassword}
              onChange={(e) => setFolderPassword(e.target.value)}
              placeholder={tx('Jelszó (min. 6 kar.)')}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
          </div>
          <textarea
            rows={2}
            value={folderContent}
            onChange={(e) => setFolderContent(e.target.value)}
            placeholder={tx('Titkosítandó jegyzetek vagy iratadatok...')}
            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
          />
          <button
            type="button"
            onClick={async () => {
              const res = await fetch('/api/batch09/privacy/vault-folders', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name: folderName,
                  contentText: folderContent,
                  password: folderPassword,
                }),
              });
              const json = (await res.json().catch(() => ({}))) as { error?: string };
              if (!res.ok) {
                setBanner({ ok: false, text: json.error || `HTTP ${res.status}` });
              } else {
                setFolderName('');
                setFolderContent('');
                setFolderPassword('');
                setBanner({ ok: true, text: tx('Titkosított mappa elmentve (AES-256-GCM).') });
                await loadData();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
          >
            <Lock className="h-3.5 w-3.5" />
            {tx('Titkosított Mappa Létrehozása')}
          </button>

          <div className="space-y-2 max-h-40 overflow-y-auto">
            {(data?.vaultEncryptedFolders || []).map((vf) => (
              <div
                key={vf.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs space-y-1.5"
              >
                <div className="flex justify-between font-semibold">
                  <span>{vf.name}</span>
                  <span className="font-mono text-[11px] text-slate-500">{vf.cipherAlgorithm}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="password"
                    value={unlockPasswords[vf.id] || ''}
                    onChange={(e) => setUnlockPasswords((p) => ({ ...p, [vf.id]: e.target.value }))}
                    placeholder={tx('Feloldási jelszó...')}
                    className="flex-1 min-w-0 px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch(
                        `/api/batch09/privacy/vault-folders/${vf.id}/unlock`,
                        {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ password: unlockPasswords[vf.id] || '' }),
                        }
                      );
                      const json = (await res.json().catch(() => ({}))) as {
                        plaintext?: string;
                        error?: string;
                      };
                      if (!res.ok) {
                        setBanner({ ok: false, text: json.error || tx('Hibás jelszó.') });
                      } else if (json.plaintext !== undefined) {
                        setUnlockedText((p) => ({ ...p, [vf.id]: json.plaintext! }));
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-white dark:hover:bg-slate-800"
                  >
                    <Unlock className="h-3 w-3" />
                    {tx('Feloldás')}
                  </button>
                </div>
                {unlockedText[vf.id] && (
                  <pre className="p-2 bg-white dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-mono whitespace-pre-wrap">
                    {unlockedText[vf.id]}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FileLock2 className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Jelszóval Védett Export & Visszafejtés (F249) + Hatásjegyzet (F250)')}
          </h3>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={exportLabel}
              onChange={(e) => setExportLabel(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <input
              type="password"
              value={exportPassword}
              onChange={(e) => setExportPassword(e.target.value)}
              placeholder={tx('Export jelszó (min. 6 kar.)')}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await fetch('/api/batch09/privacy/encrypted-export', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ label: exportLabel, password: exportPassword }),
                });
                const json = (await res.json().catch(() => ({}))) as {
                  encryptedBundleJson?: string;
                  error?: string;
                };
                if (!res.ok) {
                  setBanner({ ok: false, text: json.error || `HTTP ${res.status}` });
                } else if (json.encryptedBundleJson) {
                  setExportBundleJson(json.encryptedBundleJson);
                  setBanner({ ok: true, text: tx('Titkosított export csomag elkészült.') });
                  await loadData();
                }
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {tx('Titkosított Export')}
            </button>
          </div>
          {exportBundleJson && (
            <div className="space-y-2">
              <textarea
                rows={3}
                value={exportBundleJson}
                onChange={(e) => setExportBundleJson(e.target.value)}
                className="w-full px-2.5 py-1.5 text-[11px] font-mono border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
              />
              <div className="flex flex-wrap gap-2">
                <input
                  type="password"
                  value={decryptPassword}
                  onChange={(e) => setDecryptPassword(e.target.value)}
                  placeholder={tx('Visszafejtési jelszó')}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/batch09/privacy/encrypted-export/decrypt', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        bundleJson: exportBundleJson,
                        password: decryptPassword,
                      }),
                    });
                    const json = (await res.json().catch(() => ({}))) as {
                      decrypted?: unknown;
                      error?: string;
                    };
                    if (!res.ok) {
                      setBanner({ ok: false, text: json.error || `HTTP ${res.status}` });
                    } else {
                      setDecryptedPreview(JSON.stringify(json.decrypted, null, 2).slice(0, 600));
                    }
                  }}
                  className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {tx('Visszafejtés Ellenőrzése')}
                </button>
              </div>
              {decryptedPreview && (
                <pre className="p-2 text-[11px] font-mono bg-slate-50 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 overflow-x-auto">
                  {decryptedPreview}
                </pre>
              )}
            </div>
          )}

          {/* F250 live privacy impact summary */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {tx('Adatvédelmi Hatásjegyzet (F250 · README összegzés)')}
            </div>
            {(data?.privacyImpactNotes || []).map((n) => (
              <div key={n.domain} className="text-[11px] text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {n.domain}:
                </span>{' '}
                {n.controlsApplied} ({n.storedLocally})
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
