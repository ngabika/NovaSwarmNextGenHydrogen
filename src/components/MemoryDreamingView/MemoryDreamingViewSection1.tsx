import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  FileText,
  GitFork,
  Layers,
  Moon,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  DreamJournalEntry,
  DreamSkillDraft,
  LanguageCode,
  MemoryEntry,
  MemoryTier,
  ReflexionSuggestion,
  Settings,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';

export function MemoryDreamingViewSection1(props: { ctx: Record<string, any> }) {
  const {
    displayedMemories,
    graphData,
    graphFilter,
    graphLayout,
    graphPanX,
    graphZoom,
    handleAddMemory,
    handleRestoreMemory,
    handleSearch,
    handleTierSelect,
    memories,
    newContent,
    newEntity,
    newTags,
    newTier,
    query,
    searchResults,
    selectedGraphNode,
    setGraphFilter,
    setGraphPanX,
    setGraphZoom,
    setNewContent,
    setNewEntity,
    setNewTags,
    setNewTier,
    setQuery,
    setSearchResults,
    setSelectedGraphNode,
    subTab,
    tierFilter,
    tx,
  } = props.ctx;
  return (
    <>
      {subTab === 'memory' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <Layers className="h-4 w-4 text-slate-500" />
                  {tx('Rétegzett Memória (RRF Hibrid Keresés)')}
                </div>
                <div className="flex items-center gap-1">
                  {(['all', 'hot', 'warm', 'cold', 'shared'] as const).map((tier: any) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => handleTierSelect(tier)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md border uppercase whitespace-nowrap shrink-0 ${
                        tierFilter === tier
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {tier === 'all' ? tx('Mind ({0})', memories.length) : tier}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={(e: any) => void handleSearch(e)} className="flex gap-2">
                <input
                  type="text"
                  value={query}
                  onChange={(e: any) => setQuery(e.target.value)}
                  placeholder={tx('Hibrid keresés (vektor + lexikális RRF + salience)...')}
                  aria-label={tx('Search memories')}
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Search className="h-4 w-4" />
                  {tx('Keresés')}
                </button>
                {searchResults && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchResults(null);
                      setQuery('');
                    }}
                    className="px-3 py-2 text-xs text-slate-600 border border-slate-200 rounded-lg"
                  >
                    {tx('Törlés')}
                  </button>
                )}
              </form>

              <div className="space-y-3 max-h-[340px] overflow-y-auto">
                {displayedMemories.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    {tx('Még nincs rögzített tartós memória ebben a rétegben.')}
                  </p>
                ) : (
                  displayedMemories.map((m: any) => {
                    const tier = m.tier ?? 'warm';
                    const salience = m.salience ?? m.importanceScore;
                    return (
                      <div
                        key={m.id}
                        className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <div className="font-mono">
                            <span className="font-semibold uppercase text-slate-900">{tier}</span> ·{' '}
                            <span className="font-semibold text-slate-800">{m.entity}</span> ·{' '}
                            <span>{(m.tags || []).map((tag: any) => `#${tag}`).join(' ')}</span>
                          </div>
                          <span className="font-mono tabular-nums">
                            sal={salience.toFixed(2)}
                            {'score' in m && m.score !== undefined
                              ? ` · rrf=${m.score}`
                              : ` · ${m.createdAt.slice(0, 10)}`}
                          </span>
                        </div>
                        <p className="text-sm text-slate-800 whitespace-pre-wrap">{m.content}</p>
                        {m.relations && m.relations.length > 0 && (
                          <div className="text-[11px] font-mono text-slate-600">
                            {tx('Kapcsolatok:')}{' '}
                            {m.relations
                              .map((r: any) => `${r.relation} -> ${r.target}`)
                              .join(' · ')}
                          </div>
                        )}
                        {m.supersededBy && (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-amber-800">
                            <span>
                              {tx('Felülírva újabb ténnyel:')} {m.supersededBy}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleRestoreMemory(m.id)}
                              className="px-2 py-0.5 bg-white border border-amber-300 rounded text-amber-900 hover:bg-amber-50 whitespace-nowrap shrink-0"
                            >
                              {tx('Visszaállítás')}
                            </button>
                          </div>
                        )}
                        {m.supersedesId && (
                          <div className="text-[11px] font-mono text-emerald-800">
                            {tx('Frissíti a régebbi emléket:')} {m.supersedesId}
                          </div>
                        )}
                        {m.obsidianPath && (
                          <div className="text-[11px] font-mono text-slate-500">
                            {m.obsidianPath}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <form
              onSubmit={handleAddMemory}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
            >
              <h3 className="text-base font-semibold text-slate-900">
                {tx('Új Tartós Memória & Obsidian Jegyzet')}
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newEntity}
                  onChange={(e: any) => setNewEntity(e.target.value)}
                  placeholder={tx('Entitás / Téma')}
                  className="col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <select
                  value={newTier}
                  onChange={(e: any) => setNewTier(e.target.value as MemoryTier)}
                  aria-label={tx('Memory tier')}
                  className="px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white uppercase"
                >
                  <option value="hot">HOT</option>
                  <option value="warm">WARM</option>
                  <option value="cold">COLD</option>
                  <option value="shared">SHARED</option>
                </select>
              </div>
              <input
                type="text"
                value={newTags}
                onChange={(e: any) => setNewTags(e.target.value)}
                placeholder={tx('Címkék vesszővel (memory, skill, error)')}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <textarea
                rows={4}
                value={newContent}
                onChange={(e: any) => setNewContent(e.target.value)}
                placeholder={tx('Tudáselem tartalma...')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                {tx('Rögzítés Vektor DB-be & Obsidianba')}
              </button>
            </form>
          </div>

          {/* Knowledge Graph Visualization */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <GitFork className="h-4 w-4 text-slate-600" />
                {tx('Interaktív Tudásgráf (Entitások · #Címkék · [[Wikilinkek]])')}
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500 tabular-nums">
                <input
                  type="text"
                  value={graphFilter}
                  onChange={(e: any) => setGraphFilter(e.target.value)}
                  placeholder={tx('Csomópont szűrő...')}
                  className="px-2 py-1 text-xs border border-slate-300 rounded bg-white text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => setGraphPanX((x: any) => x - 40)}
                  className="px-2 py-1 border border-slate-300 rounded bg-white hover:bg-slate-50"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => setGraphPanX((x: any) => x + 40)}
                  className="px-2 py-1 border border-slate-300 rounded bg-white hover:bg-slate-50"
                >
                  →
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setGraphZoom((z: any) => Math.max(0.6, Number((z - 0.2).toFixed(1))))
                  }
                  className="px-2 py-1 border border-slate-300 rounded bg-white hover:bg-slate-50"
                >
                  -
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setGraphZoom((z: any) => Math.min(2.2, Number((z + 0.2).toFixed(1))))
                  }
                  className="px-2 py-1 border border-slate-300 rounded bg-white hover:bg-slate-50"
                >
                  +
                </button>
                <span>
                  {graphData.nodes.length} {tx('csomópont ·')} {graphData.edges.length} {tx('él')}
                </span>
              </div>
            </div>

            {graphData.nodes.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                {tx(
                  'A tudásgráf automatikusan épül, amint memóriabejegyzések kerülnek a vektoros tárba.'
                )}
              </p>
            ) : (
              <div className="border border-slate-200 rounded-lg bg-slate-50 overflow-hidden">
                <svg
                  viewBox={`${graphPanX} 0 ${Math.round(graphLayout.width / graphZoom)} ${Math.round(graphLayout.height / graphZoom)}`}
                  className="w-full min-w-[560px] h-64"
                  role="img"
                  aria-label={tx('Knowledge graph visualization')}
                >
                  {graphData.edges.map((edge: any, idx: any) => {
                    const src = graphLayout.pos.get(edge.source);
                    const dst = graphLayout.pos.get(edge.target);
                    if (!src || !dst) return null;
                    const active =
                      !selectedGraphNode ||
                      selectedGraphNode === edge.source ||
                      selectedGraphNode === edge.target;
                    return (
                      <line
                        key={`${edge.source}-${edge.target}-${idx}`}
                        x1={src.x}
                        y1={src.y}
                        x2={dst.x}
                        y2={dst.y}
                        stroke={edge.kind === 'wikilink' ? '#0f172a' : '#94a3b8'}
                        strokeWidth={active ? 1.6 : 0.7}
                        strokeDasharray={edge.kind === 'wikilink' ? undefined : '4 3'}
                        opacity={active ? 0.75 : 0.2}
                      />
                    );
                  })}

                  {Array.from(graphLayout.pos.values() as Iterable<any>).map(({ x, y, node }) => {
                    const isSelected = selectedGraphNode === node.id;
                    const fill =
                      node.kind === 'entity'
                        ? '#0f172a'
                        : node.kind === 'tag'
                          ? '#1e40af'
                          : '#047857';
                    return (
                      <g
                        key={node.id}
                        className="cursor-pointer"
                        onClick={() => setSelectedGraphNode(isSelected ? null : node.id)}
                      >
                        <rect
                          x={x - 68}
                          y={y - 11}
                          width={136}
                          height={22}
                          rx={4}
                          fill={isSelected ? fill : '#ffffff'}
                          stroke={fill}
                          strokeWidth={isSelected ? 2 : 1.2}
                        />
                        <text
                          x={x}
                          y={y + 3.5}
                          textAnchor="middle"
                          fontSize="10"
                          fontFamily="monospace"
                          fill={isSelected ? '#ffffff' : '#0f172a'}
                        >
                          {node.label.slice(0, 18)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
