import React, { useState } from 'react';
import {
  Activity,
  Calendar,
  FileSearch,
  FolderSync,
  Home,
  Image as ImageIcon,
  Layers,
  Plus,
  Radio,
  Shield,
  Tv,
  Wifi,
} from 'lucide-react';
import type { IntegrationKind, NovaSwarmState } from '../../shared/types';
import { useLocale } from '../locales/translations';

interface Props {
  state: NovaSwarmState;
  onRefreshState: () => Promise<void>;
}

type HubSection = 'ha_mqtt_zigbee' | 'caldav_webdav_immich_paperless' | 'media_dns_monitoring';

export const IntegrationsHubPanel: React.FC<Props> = ({ state, onRefreshState }) => {
  const { tx, intlLocale } = useLocale();
  const [section, setSection] = useState<HubSection>('ha_mqtt_zigbee');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Endpoint Setup (F221-F230 Vault-protected)
  const [epKind, setEpKind] = useState<IntegrationKind>('home_assistant');
  const [epName, setEpName] = useState('');
  const [epUrl, setEpUrl] = useState('http://192.168.1.50:8123');
  const [epUser, setEpUser] = useState('');
  const [epSecret, setEpSecret] = useState('');

  // F221 HA
  const [haDomainFilter, setHaDomainFilter] = useState('');
  const [haEntities, setHaEntities] = useState<
    Array<{ entity_id: string; state: string; friendly_name: string }>
  >([]);
  const [haServiceEntity, setHaServiceEntity] = useState('light.nappali');

  // F222 MQTT
  const [mqttPattern, setMqttPattern] = useState('home/+/temperature');
  const [mqttRuleName, setMqttRuleName] = useState(() => tx('Hőmérséklet riasztás'));
  const [mqttTopic, setMqttTopic] = useState('home/nappali/temperature');
  const [mqttPayload, setMqttPayload] = useState('{"temp":24.5}');

  // F223 Zigbee
  const [zigbeeSeconds, setZigbeeSeconds] = useState(60);

  // F224 ICS / F225 WebDAV / F226 Immich / F227 Paperless
  const [icsInput, setIcsInput] = useState(
    'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:evt-1\nSUMMARY:Heti csapatmegbeszélés\nDTSTART:20260301T090000Z\nLOCATION:Iroda\nEND:VEVENT\nEND:VCALENDAR'
  );
  const [webdavPath, setWebdavPath] = useState('/');
  const [immichQuery, setImmichQuery] = useState('');
  const [paperlessQuery, setPaperlessQuery] = useState('');

  // F229 DNS & F230 Prometheus/Monitoring
  const [dnsPauseMin, setDnsPauseMin] = useState(5);
  const [monName, setMonName] = useState('Prometheus Helyi');
  const [monKind, setMonKind] = useState<'prometheus' | 'uptime_kuma' | 'grafana'>('prometheus');
  const [monUrl, setMonUrl] = useState('http://127.0.0.1:9090/metrics');
  const [monSample, setMonSample] = useState(
    'up{job="novaswarm"} 1\nnode_load1 0.42\nup{job="nas"} 0'
  );

  const callApi = async <T,>(
    url: string,
    method: 'GET' | 'POST' = 'POST',
    body?: unknown
  ): Promise<T> => {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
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
      {/* Header & Vault Endpoint Creator */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Layers className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              {tx('Integrációk Hub (10 Helyi & Külső Rendszer)')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tx(
                'Home Assistant · MQTT · Zigbee2MQTT · CalDAV/ICS · Nextcloud/WebDAV · Immich · Paperless-ngx · Plex/Jellyfin · Pi-hole · Prometheus'
              )}
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            {tx('Végpontok:')} {(state.integrationEndpoints || []).length} · {tx('Védelem:')}{' '}
            {state.settings.integrationsWriteEnabled
              ? tx('Írás aktív')
              : tx('Csak olvasható alapmód')}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
          <select
            value={epKind}
            onChange={(e) => setEpKind(e.target.value as IntegrationKind)}
            aria-label={tx('Integráció típusa')}
            className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
          >
            <option value="home_assistant">Home Assistant</option>
            <option value="mqtt">MQTT Broker</option>
            <option value="zigbee2mqtt">Zigbee2MQTT</option>
            <option value="caldav_ics">CalDAV / ICS</option>
            <option value="webdav_nextcloud">Nextcloud / WebDAV</option>
            <option value="immich">Immich / Photoprism</option>
            <option value="paperless_ngx">Paperless-ngx</option>
            <option value="media_server">Plex / Jellyfin</option>
            <option value="dns_filter">Pi-hole / AdGuard</option>
            <option value="prometheus_monitoring">Prometheus / Uptime Kuma</option>
          </select>
          <input
            type="text"
            value={epName}
            onChange={(e) => setEpName(e.target.value)}
            placeholder={tx('Végpont neve')}
            className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
          />
          <input
            type="url"
            value={epUrl}
            onChange={(e) => setEpUrl(e.target.value)}
            placeholder="http://192.168.1.50:8123"
            className="sm:col-span-2 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
          />
          <input
            type="password"
            value={epSecret}
            onChange={(e) => setEpSecret(e.target.value)}
            placeholder={tx('Token / Jelszó (Vault)')}
            className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
          />
          <button
            type="button"
            disabled={busy || !epName.trim() || !epUrl.trim()}
            onClick={async () => {
              try {
                await callApi('/api/batch08/integrations/endpoints', 'POST', {
                  kind: epKind,
                  name: epName,
                  baseUrl: epUrl,
                  username: epUser || undefined,
                  secret: epSecret || undefined,
                });
                setEpName('');
                setEpSecret('');
                setEpUser('');
                setStatusMsg(tx('Integrációs végpont mentve (titok a Vault-ban tárolva).'));
              } catch (err) {
                setStatusMsg(err instanceof Error ? err.message : tx('Hiba történt'));
              }
            }}
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {tx('Hozzáadás')}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSection('ha_mqtt_zigbee')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              section === 'ha_mqtt_zigbee'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tx('Home Assistant, MQTT & Zigbee2MQTT')}
          </button>
          <button
            type="button"
            onClick={() => setSection('caldav_webdav_immich_paperless')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              section === 'caldav_webdav_immich_paperless'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tx('CalDAV, WebDAV, Immich & Paperless')}
          </button>
          <button
            type="button"
            onClick={() => setSection('media_dns_monitoring')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              section === 'media_dns_monitoring'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tx('Média, Pi-hole DNS & Prometheus')}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono">
          {statusMsg}
        </div>
      )}

      {section === 'ha_mqtt_zigbee' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F221 Home Assistant */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Home className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {tx('Home Assistant Entitások & Szerviz')}
            </h3>
            <div className="flex flex-wrap gap-2 text-xs">
              <input
                type="text"
                value={haDomainFilter}
                onChange={(e) => setHaDomainFilter(e.target.value)}
                placeholder={tx('Domain szűrő (pl. light, sensor)')}
                className="flex-1 min-w-[120px] px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const res = await callApi<{
                    entities: typeof haEntities;
                    offlineFallback: boolean;
                  }>(
                    `/api/batch08/integrations/ha/entities?domain=${encodeURIComponent(haDomainFilter)}`,
                    'GET'
                  );
                  setHaEntities(res.entities || []);
                }}
                className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium whitespace-nowrap shrink-0"
              >
                {tx('Lekérés')}
              </button>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <input
                type="text"
                value={haServiceEntity}
                onChange={(e) => setHaServiceEntity(e.target.value)}
                className="flex-1 min-w-[120px] px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const res = await callApi<{ message: string }>(
                    '/api/batch08/integrations/ha/service',
                    'POST',
                    {
                      domain: haServiceEntity.split('.')[0] || 'homeassistant',
                      service: 'toggle',
                      entityId: haServiceEntity,
                      dryRun: true,
                    }
                  );
                  setStatusMsg(res.message);
                }}
                className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Dry-Run Toggle')}
              </button>
            </div>
            <div className="text-xs space-y-1 max-h-40 overflow-y-auto">
              {haEntities.length === 0 ? (
                <p className="text-slate-500">
                  {tx('Nincs listázott entitás (kattints a Lekérés gombra).')}
                </p>
              ) : (
                haEntities.slice(0, 12).map((e) => (
                  <div
                    key={e.entity_id}
                    className="flex justify-between font-mono text-[11px] border-b border-slate-100 dark:border-slate-800 py-1"
                  >
                    <span className="truncate">{e.entity_id}</span>
                    <span className="font-semibold">{e.state}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* F222 MQTT Browser & Wildcard Trigger */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Radio className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {tx('MQTT Téma-böngésző & Trigger (+/#)')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                value={mqttPattern}
                onChange={(e) => setMqttPattern(e.target.value)}
                placeholder="home/+/temperature"
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={mqttRuleName}
                onChange={(e) => setMqttRuleName(e.target.value)}
                placeholder={tx('Trigger neve')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                await callApi('/api/batch08/integrations/mqtt/bindings', 'POST', {
                  name: mqttRuleName,
                  topicPattern: mqttPattern,
                  targetRuleName: mqttRuleName,
                });
                setStatusMsg(tx('MQTT trigger szabály elmentve: {0}', mqttPattern));
              }}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {tx('+ Trigger Szabály')}
            </button>
            <div className="flex flex-wrap gap-2 text-xs">
              <input
                type="text"
                value={mqttTopic}
                onChange={(e) => setMqttTopic(e.target.value)}
                className="flex-1 min-w-[140px] px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={mqttPayload}
                onChange={(e) => setMqttPayload(e.target.value)}
                className="w-28 min-w-0 px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const res = await callApi<{ triggeredBindings: Array<{ name: string }> }>(
                    '/api/batch08/integrations/mqtt/message',
                    'POST',
                    { topic: mqttTopic, payload: mqttPayload }
                  );
                  setStatusMsg(
                    tx('MQTT üzenet fogadva ({0} trigger aktiválva).', res.triggeredBindings.length)
                  );
                }}
                className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium whitespace-nowrap shrink-0"
              >
                {tx('Teszt Üzenet')}
              </button>
            </div>
            <div className="text-[11px] font-mono space-y-1 max-h-28 overflow-y-auto">
              {(state.mqttMessages || []).slice(0, 4).map((m) => (
                <div key={m.id} className="truncate text-slate-600 dark:text-slate-400">
                  {m.topic} → {m.payload}
                </div>
              ))}
            </div>
          </div>

          {/* F223 Zigbee2MQTT */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Wifi className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {tx('Zigbee2MQTT / Z-Wave Átjáró')}
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="number"
                min={1}
                max={254}
                value={zigbeeSeconds}
                onChange={(e) => setZigbeeSeconds(Number(e.target.value) || 60)}
                aria-label={tx('Párosítási ablak (mp)')}
                className="w-20 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  try {
                    const res = await callApi<{ message: string }>(
                      '/api/batch08/integrations/zigbee/permit-join',
                      'POST',
                      {
                        seconds: zigbeeSeconds,
                        dryRun: true,
                      }
                    );
                    setStatusMsg(res.message);
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : tx('Hiba történt'));
                  }
                }}
                className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium whitespace-nowrap shrink-0"
              >
                {tx('Időkorlátos Permit Join (Dry-Run)')}
              </button>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const res = await callApi<{ devices: Array<{ friendlyName: string }> }>(
                  '/api/batch08/integrations/zigbee/devices',
                  'GET'
                );
                setStatusMsg(tx('Zigbee eszközök: {0} db.', res.devices.length));
              }}
              className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {tx('Eszközlista Frissítése')}
            </button>
            {(state.zigbeeDevices || []).length === 0 ? (
              <p className="text-xs text-slate-500">{tx('Nincs szinkronizált Zigbee eszköz.')}</p>
            ) : (
              <div className="space-y-1 text-xs font-mono tabular-nums">
                {(state.zigbeeDevices || []).slice(0, 6).map((d) => (
                  <div key={d.id} className="flex justify-between">
                    <span>{d.friendlyName}</span>
                    <span>
                      LQI {d.lqi} · {d.batteryPct ?? '-'}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'caldav_webdav_immich_paperless' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F224 CalDAV / ICS */}
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Calendar className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {tx('Naptár ICS / CalDAV (OAuth nélkül)')}
            </h3>
            <textarea
              rows={4}
              value={icsInput}
              onChange={(e) => setIcsInput(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const res = await callApi<{ events: Array<{ summary: string }> }>(
                  '/api/batch08/integrations/caldav/sync',
                  'POST',
                  {
                    icsText: icsInput,
                    sourceName: 'Helyi ICS',
                  }
                );
                setStatusMsg(tx('{0} ICS esemény feldolgozva.', res.events.length));
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
            >
              {tx('ICS Események Beolvasása')}
            </button>
            {(state.caldavEvents || []).slice(0, 4).map((ev) => (
              <div
                key={ev.id}
                className="text-xs border-b border-slate-100 dark:border-slate-800 pb-1"
              >
                <div className="font-medium">{ev.summary}</div>
                <div className="font-mono text-[11px] text-slate-500">
                  {ev.startsAt} · {ev.location || ev.sourceName}
                </div>
              </div>
            ))}
          </div>

          {/* F225 Nextcloud / WebDAV + F226 Immich + F227 Paperless */}
          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <FolderSync className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Nextcloud / WebDAV Fájllistázó')}
              </h3>
              <div className="flex gap-2 text-xs">
                <input
                  type="text"
                  value={webdavPath}
                  onChange={(e) => setWebdavPath(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const res = await callApi<{ files: Array<{ displayName: string }> }>(
                      '/api/batch08/integrations/webdav/list',
                      'POST',
                      {
                        remotePath: webdavPath,
                      }
                    );
                    setStatusMsg(tx('WebDAV elemek: {0} db.', res.files.length));
                  }}
                  className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium whitespace-nowrap shrink-0"
                >
                  {tx('Listázás')}
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <ImageIcon className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Immich Fotókereső')}
              </h3>
              <div className="flex gap-2 text-xs">
                <input
                  type="text"
                  value={immichQuery}
                  onChange={(e) => setImmichQuery(e.target.value)}
                  placeholder={tx('Keresés fájlnévre vagy címkére...')}
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const res = await callApi<{ assets: Array<{ id: string }> }>(
                      '/api/batch08/integrations/immich/search',
                      'POST',
                      {
                        query: immichQuery,
                      }
                    );
                    setStatusMsg(tx('Immich találatok: {0} db.', res.assets.length));
                  }}
                  className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium whitespace-nowrap shrink-0"
                >
                  {tx('Keresés')}
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <FileSearch className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Paperless-ngx OCR & PII Védett Kereső')}
              </h3>
              <div className="flex gap-2 text-xs">
                <input
                  type="text"
                  value={paperlessQuery}
                  onChange={(e) => setPaperlessQuery(e.target.value)}
                  placeholder={tx('Keresés dokumentumban...')}
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const res = await callApi<{ documents: Array<{ id: string }> }>(
                      '/api/batch08/integrations/paperless/search',
                      'POST',
                      {
                        query: paperlessQuery,
                      }
                    );
                    setStatusMsg(tx('Paperless dokumentumok: {0} db.', res.documents.length));
                  }}
                  className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium whitespace-nowrap shrink-0"
                >
                  {tx('Keresés')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'media_dns_monitoring' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F228 Plex / Jellyfin */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Tv className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {tx('Plex / Jellyfin Médiaszerver')}
            </h3>
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const res = await callApi<{ sessions: Array<{ itemTitle: string }> }>(
                    '/api/batch08/integrations/media/sessions',
                    'GET'
                  );
                  setStatusMsg(tx('Aktív lejátszások: {0} db.', res.sessions.length));
                }}
                className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium whitespace-nowrap shrink-0"
              >
                {tx('Munkamenetek Lekérése')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const res = await callApi<{ message: string }>(
                    '/api/batch08/integrations/media/scan',
                    'POST',
                    {
                      libraryName: 'Filmek',
                      dryRun: true,
                    }
                  );
                  setStatusMsg(res.message);
                }}
                className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Könyvtár Frissítés (Dry-Run)')}
              </button>
            </div>
          </div>

          {/* F229 Pi-hole / AdGuard Home */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Shield className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {tx('Pi-hole / AdGuard DNS Szűrés')}
            </h3>
            <div className="text-xs font-mono tabular-nums space-y-1">
              <div>
                {tx('Lekérdezések (24ó):')}{' '}
                {(state.dnsFilterStats?.totalQueries24h ?? 0).toLocaleString(intlLocale)}
              </div>
              <div>
                {tx('Blokkolt:')}{' '}
                {(state.dnsFilterStats?.blockedPct ?? 0).toLocaleString(intlLocale)}%
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <input
                type="number"
                min={1}
                max={60}
                value={dnsPauseMin}
                onChange={(e) => setDnsPauseMin(Number(e.target.value) || 5)}
                className="w-16 px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const res = await callApi<{ message: string }>(
                    '/api/batch08/integrations/dns/pause',
                    'POST',
                    {
                      minutes: dnsPauseMin,
                      dryRun: true,
                    }
                  );
                  setStatusMsg(res.message);
                }}
                className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Szüneteltetés (Dry-Run)')}
              </button>
            </div>
          </div>

          {/* F230 Prometheus / Uptime Kuma / Grafana */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Activity className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {tx('Prometheus / Uptime Kuma / Grafana')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <select
                value={monKind}
                onChange={(e) => setMonKind(e.target.value as typeof monKind)}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="prometheus">Prometheus</option>
                <option value="uptime_kuma">Uptime Kuma</option>
                <option value="grafana">Grafana</option>
              </select>
              <input
                type="text"
                value={monName}
                onChange={(e) => setMonName(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
            </div>
            <input
              type="url"
              value={monUrl}
              onChange={(e) => setMonUrl(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
            />
            <textarea
              rows={2}
              value={monSample}
              onChange={(e) => setMonSample(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const res = await callApi<{
                  target: { parsedMetrics: Array<unknown>; activeAlerts: number };
                }>('/api/batch08/integrations/monitoring/scrape', 'POST', {
                  kind: monKind,
                  name: monName,
                  endpointUrl: monUrl,
                  sampleMetricsText: monSample,
                });
                setStatusMsg(
                  tx(
                    'Metrikák feldolgozva: {0} db · Riasztás: {1}.',
                    res.target.parsedMetrics.length,
                    res.target.activeAlerts
                  )
                );
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
            >
              {tx('Metrika Feldolgozása')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
