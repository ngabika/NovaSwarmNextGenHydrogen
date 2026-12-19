import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Globe,
  KeyRound,
  Monitor,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Agent,
  ChannelConnector,
  ChannelConnectorType,
  LanguageCode,
  McpAuthType,
  McpPendingInstall,
  McpServer,
  McpTransport,
  PairingRequest,
  Settings,
  Skill,
} from '../../../shared/types';
import { googleScopeShortName } from '../../../shared/googleScopes';
import { useLocale } from '../../locales/translations';
import { CollapsibleSection } from '../ui/SharedPrimitives';
import type { UiComplexityMode } from '../../utils/uiPrefs';

export function McpSkillsViewSection1(props: { ctx: Record<string, any> }) {
  const {
    catalogErr,
    catalogItems,
    catalogUrl,
    credsForm,
    editSkillForm,
    editingSkillId,
    expandedId,
    ghSkillMsg,
    ghSkillUrl,
    handleAddPitfall,
    handleCreateSkill,
    handleDeleteSkill,
    handleEvaluateMcpRoi,
    handleExportSkills,
    handleGoogleOAuth,
    handleImportCatalog,
    handleImportSkills,
    handleListMcpTools,
    handleLoadLocalCatalog,
    handleRegisterMcp,
    handleResolvePendingMcp,
    handleRunSkillSelfTest,
    handleSandboxRunSkill,
    handleSaveMcpCreds,
    handleSaveSkillEdit,
    handleSearchSkills,
    handleTestMcp,
    handleUninstallMcp,
    importJsonText,
    localCatalogPreview,
    mcpArgs,
    mcpAuth,
    mcpCommand,
    mcpDiscoveryQuery,
    mcpFormMsg,
    mcpName,
    mcpPendingInstalls,
    mcpRoiMsg,
    mcpServers,
    mcpToolsMap,
    mcpTransport,
    mcpUrl,
    oauthMessage,
    onRefreshState,
    pitfallDrafts,
    setCatalogUrl,
    setCredsForm,
    setEditSkillForm,
    setEditingSkillId,
    setExpandedId,
    setGhSkillMsg,
    setGhSkillUrl,
    setImportJsonText,
    setMcpArgs,
    setMcpAuth,
    setMcpCommand,
    setMcpDiscoveryQuery,
    setMcpName,
    setMcpTransport,
    setMcpUrl,
    setPitfallDrafts,
    setShowImportJson,
    setSkillCode,
    setSkillDesc,
    setSkillName,
    setSkillTags,
    setSkillTestCode,
    setSkillWhenToUse,
    showImportJson,
    skillActionMsg,
    skillCode,
    skillDesc,
    skillName,
    skillQuery,
    skillSearchHits,
    skillTags,
    skillTestCode,
    skillWhenToUse,
    skills,
    t,
    tx,
  } = props.ctx;
  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* MCP Servers List (HTTP + stdio) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">{t('mcpServersTitle')}</h2>

          <div className="space-y-3">
            {mcpServers.map((srv: any) => {
              const isExpanded = expandedId === srv.id;
              return (
                <div key={srv.id} className="border border-slate-200 rounded-lg p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900">
                        {srv.name}
                        {srv.sourceOrigin === 'auto-extension' && (
                          <span className="ml-2 px-1.5 py-0.5 text-[10px] font-mono bg-emerald-100 text-emerald-800 rounded">
                            {tx('Automatikus')}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 font-mono truncate">
                        {srv.transport === 'stdio'
                          ? `stdio: ${srv.command} ${(srv.args || []).join(' ')}`
                          : srv.endpointUrl}{' '}
                        · {srv.authType} · {tx('Állapot:')}{' '}
                        <span
                          className={
                            srv.status === 'connected'
                              ? 'text-emerald-700 font-semibold'
                              : srv.status === 'error' || srv.status === 'disconnected'
                                ? 'text-red-700 font-semibold'
                                : 'text-amber-700 font-semibold'
                          }
                        >
                          {srv.status === 'not_configured' ? t('notConnected') : srv.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 mt-1">{srv.lastCheckMessage}</div>
                      {srv.isGoogleWorkspace && srv.googleReauthRequired && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Hiányzó Google engedély:{' '}
                            {(srv.googleMissingScopes || []).map(googleScopeShortName).join(', ')}.
                            A Drive keresés és a naptárírás újraengedélyezés nélkül nem működik.
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleGoogleOAuth()}
                            className="px-2.5 py-1 text-xs font-semibold bg-amber-600 text-white rounded-md hover:bg-amber-700 whitespace-nowrap"
                          >
                            Újraengedélyezés (Google OAuth2)
                          </button>
                        </div>
                      )}
                      {(srv.sourceType || srv.riskLevel || srv.requestedPermissions?.length) && (
                        <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-mono text-slate-500">
                          {srv.sourceType && (
                            <span>
                              {tx('Forrás:')} {srv.sourceType}
                            </span>
                          )}
                          {srv.riskLevel && (
                            <span>
                              · {tx('Kockázat:')} {srv.riskLevel}
                            </span>
                          )}
                          {srv.requestedPermissions && srv.requestedPermissions.length > 0 && (
                            <span>
                              · {tx('Engedélyek:')} {srv.requestedPermissions.join(', ')}
                            </span>
                          )}
                        </div>
                      )}
                      {(srv.metrics || srv.roiNote) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                          {srv.roiVerdict && (
                            <span
                              className={`px-1.5 py-0.5 rounded font-mono font-semibold ${
                                srv.roiVerdict === 'worth_it'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : srv.roiVerdict === 'low_value'
                                    ? 'bg-red-50 text-red-700 border border-red-200'
                                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              ROI:{' '}
                              {srv.roiVerdict === 'worth_it'
                                ? tx('MEGÉRI')
                                : srv.roiVerdict === 'low_value'
                                  ? tx('ALACSONY')
                                  : tx('TESZTELENDŐ')}
                            </span>
                          )}
                          {srv.metrics && (
                            <span className="font-mono text-slate-500 tabular-nums">
                              {tx('Hívások:')} {srv.metrics.successCalls}/{srv.metrics.totalCalls}{' '}
                              {tx('· Átlag:')} {srv.metrics.avgLatencyMs}ms
                            </span>
                          )}
                          {srv.roiNote && <span className="text-slate-600">{srv.roiNote}</span>}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {srv.isGoogleWorkspace && (
                        <button
                          type="button"
                          onClick={() => void handleGoogleOAuth()}
                          className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          Google OAuth2
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleTestMcp(srv.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        <Play className="h-3 w-3" />
                        {t('testConnection')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleListMcpTools(srv.id)}
                        className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        {t('mcpListToolsBtn')}
                      </button>
                      <button
                        type="button"
                        aria-label={tx('Hitelesítési panel váltása: {0}', srv.name)}
                        onClick={() => setExpandedId(isExpanded ? null : srv.id)}
                        className="p-1.5 border border-slate-200 rounded-md hover:bg-slate-50"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={tx('MCP eltávolítása: {0}', srv.name)}
                        onClick={() => void handleUninstallMcp(srv.id)}
                        className="p-1.5 border border-slate-200 rounded-md text-slate-400 hover:text-red-600 hover:border-red-200"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {mcpToolsMap[srv.id] && (
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-1">
                      {!mcpToolsMap[srv.id].ok ? (
                        <div className="text-red-700 font-mono">
                          {tx('Eszköz lekérés sikertelen:')} {mcpToolsMap[srv.id].error}
                        </div>
                      ) : mcpToolsMap[srv.id].tools.length === 0 ? (
                        <div className="text-slate-500 font-mono">
                          {tx('0 MCP eszköz érhető el.')}
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="font-semibold text-slate-700">
                            {tx('Elérhető MCP eszközök (')}
                            {mcpToolsMap[srv.id].tools.length}):
                          </div>
                          {mcpToolsMap[srv.id].tools.map((tool: any) => (
                            <div key={tool.name} className="font-mono text-[11px] text-slate-700">
                              • <span className="font-bold">{tool.name}</span>
                              {tool.description ? ` — ${tool.description}` : ''}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {isExpanded && (
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      {srv.authType === 'basic' && (
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder={tx('Felhasználónév')}
                            onChange={(e: any) =>
                              setCredsForm({ ...credsForm, username: e.target.value })
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                          />
                          <input
                            type="password"
                            placeholder={tx('Jelszó')}
                            onChange={(e: any) =>
                              setCredsForm({ ...credsForm, password: e.target.value })
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                          />
                        </div>
                      )}
                      {srv.authType === 'apikey' && (
                        <input
                          type="password"
                          placeholder={tx('API Kulcs (titkosítva tárolva)')}
                          onChange={(e: any) =>
                            setCredsForm({ ...credsForm, apiKey: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                        />
                      )}
                      {srv.authType === 'oauth2' && (
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="OAuth2 Client ID"
                            onChange={(e: any) =>
                              setCredsForm({ ...credsForm, clientId: e.target.value })
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                          />
                          <input
                            type="password"
                            placeholder="OAuth2 Access/Secret Token"
                            onChange={(e: any) =>
                              setCredsForm({ ...credsForm, accessToken: e.target.value })
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleSaveMcpCreds(srv.id)}
                        className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-white rounded"
                      >
                        {tx('Hitelesítési adatok mentése')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {oauthMessage && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
              {oauthMessage}
            </div>
          )}

          {/* Register New MCP (HTTP or stdio) */}
          <form onSubmit={handleRegisterMcp} className="pt-4 border-t border-slate-200 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={mcpName}
                onChange={(e: any) => setMcpName(e.target.value)}
                placeholder={tx('Új MCP neve')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <select
                value={mcpTransport}
                onChange={(e: any) => setMcpTransport(e.target.value as McpTransport)}
                aria-label={tx('MCP átvitel')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white font-mono"
              >
                <option value="http">HTTP / JSON-RPC</option>
                <option value="stdio">{tx('Lokális stdio')}</option>
              </select>
              {mcpTransport === 'http' ? (
                <>
                  <input
                    type="url"
                    value={mcpUrl}
                    onChange={(e: any) => setMcpUrl(e.target.value)}
                    placeholder="https://endpoint..."
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                  />
                  <select
                    value={mcpAuth}
                    onChange={(e: any) => setMcpAuth(e.target.value as McpAuthType)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                  >
                    <option value="none">{tx('Nincs auth')}</option>
                    <option value="apikey">{tx('API Kulcs')}</option>
                    <option value="basic">{tx('Felhasználó + Jelszó')}</option>
                    <option value="oauth2">OAuth2</option>
                  </select>
                </>
              ) : (
                <>
                  <input
                    type="text"
                    value={mcpCommand}
                    onChange={(e: any) => setMcpCommand(e.target.value)}
                    placeholder={tx('Parancs (pl. npx)')}
                    className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={mcpArgs}
                    onChange={(e: any) => setMcpArgs(e.target.value)}
                    placeholder={tx('Argok (pl. -y @mcp/server)')}
                    className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                  />
                </>
              )}
            </div>
            {mcpFormMsg && (
              <div
                className={`p-2.5 rounded border text-xs ${
                  !mcpFormMsg.ok
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : mcpFormMsg.pending
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                {mcpFormMsg.text}
              </div>
            )}
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
            >
              {t('mcpAddBtn')}
            </button>
          </form>
        </div>

        {/* Right: External Catalog & Dynamic Sandbox-Verified Skill Factory */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-slate-900">{t('mcpCatalogTitle')}</h3>
            <form onSubmit={handleImportCatalog} className="flex gap-2">
              <input
                type="url"
                value={catalogUrl}
                onChange={(e: any) => setCatalogUrl(e.target.value)}
                placeholder="https://.../catalog.json"
                className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                {t('mcpLoadBtn')}
              </button>
            </form>
            {catalogErr && <div className="text-xs text-red-700">{catalogErr}</div>}
            {catalogItems.map((item: any, idx: any) => (
              <div
                key={idx}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-xs font-semibold">{item.name}</div>
                  <div className="text-[11px] text-slate-500">{item.endpointUrl}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/mcp', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(item),
                    });
                    await onRefreshState();
                  }}
                  className="px-2.5 py-1 text-xs bg-slate-900 text-white rounded"
                >
                  {tx('Telepítés')}
                </button>
              </div>
            ))}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-700">
                  {t('mcpAutonomousDiscoveryTitle')}
                </div>
                <button
                  type="button"
                  onClick={() => void handleLoadLocalCatalog()}
                  className="px-2 py-1 text-[11px] border border-slate-300 rounded hover:bg-slate-50"
                >
                  {tx('Helyi MCP Katalógus')}
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={mcpDiscoveryQuery}
                  onChange={(e: any) => setMcpDiscoveryQuery(e.target.value)}
                  placeholder={t('mcpDiscoveryPlaceholder')}
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => void handleEvaluateMcpRoi()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t('mcpDiscoveryBtn')}
                </button>
              </div>
              {mcpRoiMsg && <div className="text-[11px] font-mono text-slate-700">{mcpRoiMsg}</div>}
              {localCatalogPreview.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pt-1">
                  {localCatalogPreview.map((item: any, idx: any) => (
                    <div
                      key={idx}
                      className="p-2 bg-slate-50 border border-slate-200 rounded flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800">{item.name}</div>
                        <div className="text-slate-500 truncate">{item.description}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch('/api/mcp', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(item),
                          });
                          await onRefreshState();
                        }}
                        className="px-2 py-1 bg-slate-900 text-white rounded shrink-0"
                      >
                        {tx('Telepítés')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {mcpPendingInstalls.filter((p: any) => p.status === 'pending').length > 0 && (
                <div className="pt-2 border-t border-amber-200 space-y-2">
                  <div className="text-xs font-semibold text-amber-900">
                    {tx('Telepítés jóváhagyásra vár (Külső MCP):')}
                  </div>
                  {mcpPendingInstalls
                    .filter((p: any) => p.status === 'pending')
                    .map((pending: any) => (
                      <div
                        key={pending.id}
                        className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs space-y-1.5"
                      >
                        <div className="font-semibold text-amber-950">{pending.name}</div>
                        <div className="text-[11px] font-mono text-amber-900">
                          {tx('Forrás:')} {pending.sourceOrigin} · {tx('Kockázat:')}{' '}
                          {pending.riskLevel}
                          {pending.requestedPermissions.length > 0 &&
                            ` · ${tx('Engedélyek:')} ${pending.requestedPermissions.join(', ')}`}
                        </div>
                        <div className="text-[11px] text-amber-900">{pending.rationale}</div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleResolvePendingMcp(pending.id, 'approved')}
                            className="px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-medium"
                          >
                            {tx('Jóváhagyás és Telepítés')}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleResolvePendingMcp(pending.id, 'rejected')}
                            className="px-2.5 py-1 bg-white border border-amber-300 text-amber-900 rounded text-[11px]"
                          >
                            {tx('Elutasítás')}
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">{t('skillFactoryTitle')}</h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleExportSkills()}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-slate-300 rounded hover:bg-slate-50"
                >
                  <Download className="h-3 w-3" />
                  {tx('Export JSON')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowImportJson((v: any) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-slate-300 rounded hover:bg-slate-50"
                >
                  <Upload className="h-3 w-3" />
                  {tx('Import JSON')}
                </button>
              </div>
            </div>

            {showImportJson && (
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded space-y-2 text-xs">
                <textarea
                  rows={3}
                  value={importJsonText}
                  onChange={(e: any) => setImportJsonText(e.target.value)}
                  placeholder={tx('Illeszd be a Skill JSON csomagot...')}
                  className="w-full px-2.5 py-1.5 font-mono text-xs border border-slate-300 rounded bg-white"
                />
                <button
                  type="button"
                  onClick={() => void handleImportSkills()}
                  className="px-3 py-1 bg-slate-900 text-white rounded text-xs font-medium"
                >
                  {tx('Importálás')}
                </button>
              </div>
            )}

            <form onSubmit={handleCreateSkill} className="space-y-2">
              <input
                type="text"
                value={skillName}
                onChange={(e: any) => setSkillName(e.target.value)}
                placeholder={tx('Skill neve')}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded"
              />
              <input
                type="text"
                value={skillDesc}
                onChange={(e: any) => setSkillDesc(e.target.value)}
                placeholder={tx('Rövid leírás')}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={skillWhenToUse}
                  onChange={(e: any) => setSkillWhenToUse(e.target.value)}
                  placeholder={tx('Mikor használd (whenToUse, opc.)')}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={skillTags}
                  onChange={(e: any) => setSkillTags(e.target.value)}
                  placeholder={tx('Címkék vesszővel (opc.)')}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded"
                />
              </div>
              <textarea
                rows={3}
                value={skillCode}
                onChange={(e: any) => setSkillCode(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <textarea
                rows={2}
                value={skillTestCode}
                onChange={(e: any) => setSkillTestCode(e.target.value)}
                placeholder={t('skillTestCodePlaceholder')}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <button
                type="submit"
                className="w-full px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                {t('skillCreateAndTestBtn')}
              </button>
            </form>

            {/* Ú60: GitHub Skill Import + Static Security Scan */}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                {t('skillGithubImportTitle')}
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={ghSkillUrl}
                  onChange={(e: any) => setGhSkillUrl(e.target.value)}
                  placeholder="https://raw.githubusercontent.com/.../skill.js"
                  className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!ghSkillUrl.trim()) return;
                    setGhSkillMsg(tx('Biztonsági ellenőrzés fut...'));
                    const r = await fetch('/api/skills/import-github', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ url: ghSkillUrl.trim() }),
                    });
                    const d = (await r.json()) as {
                      ok?: boolean;
                      findings?: string[];
                      error?: string;
                      skill?: { name: string };
                    };
                    if (!r.ok) {
                      setGhSkillMsg(
                        tx('ELUTASÍTVA: {0} {1}', d.error || '', (d.findings || []).join(' | '))
                      );
                    } else {
                      setGhSkillMsg(tx('Importálva és jóváhagyva: {0}', d.skill?.name || ''));
                      setGhSkillUrl('');
                      await onRefreshState();
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {t('skillImportAuditBtn')}
                </button>
              </div>
              {ghSkillMsg && (
                <div className="text-[11px] font-mono text-slate-700">{ghSkillMsg}</div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-2">
              <input
                type="text"
                value={skillQuery}
                onChange={(e: any) => void handleSearchSkills(e.target.value)}
                placeholder={tx('Skill keresése név, címke vagy leírás alapján...')}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              {skillActionMsg && (
                <div className="p-2 bg-slate-50 border border-slate-200 rounded text-[11px] font-mono text-slate-800">
                  {skillActionMsg}
                </div>
              )}
            </div>

            <div className="space-y-2.5 pt-1 max-h-[340px] overflow-y-auto">
              {(skillSearchHits ?? skills).map((sk: any) => (
                <div
                  key={sk.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-2"
                >
                  <div className="flex flex-wrap justify-between items-center gap-2 font-semibold">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{sk.name}</span>
                      <span className="font-mono text-[10px] text-slate-500">
                        v{sk.version ?? 1}
                      </span>
                      {sk.createdByAgentId === 'auto-extension' && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono bg-emerald-100 text-emerald-800 rounded">
                          {tx('Automatikus')}
                        </span>
                      )}
                      {sk.deprecated && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono bg-red-100 text-red-800 rounded">
                          {tx('ELAVULT')}
                        </span>
                      )}
                    </div>
                    <span className="font-mono tabular-nums flex flex-wrap items-center gap-1.5">
                      <span className="text-slate-500">
                        ✓{sk.successCount ?? 0} / ✕{sk.failureCount ?? 0} ({sk.usageCount ?? 0}x)
                      </span>
                      <span
                        className={sk.status === 'verified' ? 'text-emerald-700' : 'text-red-700'}
                      >
                        {sk.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSandboxRunSkill(sk)}
                        className="px-2 py-0.5 text-[10px] font-medium bg-slate-900 text-white rounded hover:bg-slate-800"
                      >
                        {tx('Sandbox Futtatás')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRunSkillSelfTest(sk.id)}
                        className="px-2 py-0.5 text-[10px] font-medium border border-slate-300 bg-white rounded hover:bg-slate-100"
                      >
                        {t('skillSelfTestBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingSkillId === sk.id) {
                            setEditingSkillId(null);
                          } else {
                            setEditingSkillId(sk.id);
                            setEditSkillForm({
                              description: sk.description || '',
                              whenToUse: sk.whenToUse || '',
                              tags: (sk.tags || []).join(', '),
                              code: sk.code || '',
                            });
                          }
                        }}
                        className="px-2 py-0.5 text-[10px] font-medium border border-slate-300 bg-white rounded hover:bg-slate-100"
                      >
                        {tx('Szerkesztés')}
                      </button>
                      <button
                        type="button"
                        aria-label={tx('Skill törlése: {0}', sk.name)}
                        onClick={() => void handleDeleteSkill(sk.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </div>
                  {sk.whenToUse && <div className="text-[11px] text-slate-600">{sk.whenToUse}</div>}
                  {sk.tags && sk.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 text-[10px] font-mono text-slate-600">
                      {sk.tags.map((tg: any, idx: any) => (
                        <span
                          key={idx}
                          className="px-1.5 py-0.5 bg-white border border-slate-200 rounded"
                        >
                          #{tg}
                        </span>
                      ))}
                    </div>
                  )}
                  {sk.deprecatedReason && (
                    <div className="text-[11px] text-red-700 font-mono">{sk.deprecatedReason}</div>
                  )}
                  {editingSkillId === sk.id && (
                    <div className="p-2.5 bg-white border border-slate-300 rounded space-y-2">
                      <div className="text-[11px] font-semibold text-slate-800">
                        {tx('Skill szerkesztése')}
                      </div>
                      <input
                        type="text"
                        value={editSkillForm.description}
                        onChange={(e: any) =>
                          setEditSkillForm({ ...editSkillForm, description: e.target.value })
                        }
                        placeholder={tx('Rövid leírás')}
                        className="w-full px-2 py-1 text-xs border border-slate-300 rounded"
                      />
                      <input
                        type="text"
                        value={editSkillForm.whenToUse}
                        onChange={(e: any) =>
                          setEditSkillForm({ ...editSkillForm, whenToUse: e.target.value })
                        }
                        placeholder={tx('Mikor használd (whenToUse, opc.)')}
                        className="w-full px-2 py-1 text-xs border border-slate-300 rounded"
                      />
                      <input
                        type="text"
                        value={editSkillForm.tags}
                        onChange={(e: any) =>
                          setEditSkillForm({ ...editSkillForm, tags: e.target.value })
                        }
                        placeholder={tx('Címkék vesszővel (opc.)')}
                        className="w-full px-2 py-1 text-xs border border-slate-300 rounded"
                      />
                      <textarea
                        rows={3}
                        value={editSkillForm.code}
                        onChange={(e: any) =>
                          setEditSkillForm({ ...editSkillForm, code: e.target.value })
                        }
                        className="w-full px-2 py-1 text-xs font-mono border border-slate-300 rounded"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveSkillEdit(sk.id)}
                        className="px-3 py-1 bg-slate-900 text-white rounded text-[11px] font-medium"
                      >
                        {tx('Mentés')}
                      </button>
                    </div>
                  )}
                  <div className="font-mono text-[11px] text-slate-600 whitespace-pre-wrap">
                    {sk.sandboxReport}
                  </div>
                  {sk.testReport && (
                    <div className="font-mono text-[11px] text-slate-700 bg-white border border-slate-200 rounded p-1.5 whitespace-pre-wrap">
                      {sk.testReport}
                    </div>
                  )}

                  {sk.pitfalls && sk.pitfalls.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-slate-200">
                      <div className="text-[11px] font-semibold text-amber-800 flex items-center gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        {tx('Buktatók (tanult hibák)')}
                      </div>
                      <ul className="list-disc ps-4 text-[11px] text-slate-700 space-y-0.5">
                        {sk.pitfalls.map((p: any, i: any) => (
                          <li key={i}>{p}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex gap-1.5 pt-1">
                    <input
                      type="text"
                      value={pitfallDrafts[sk.id] || ''}
                      onChange={(e: any) =>
                        setPitfallDrafts((prev: any) => ({ ...prev, [sk.id]: e.target.value }))
                      }
                      placeholder={tx('Új buktató / tanulság rögzítése...')}
                      className="flex-1 px-2 py-1 text-[11px] border border-slate-300 rounded bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddPitfall(sk.id)}
                      className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 bg-white rounded hover:bg-slate-100"
                    >
                      {tx('Mentés')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
