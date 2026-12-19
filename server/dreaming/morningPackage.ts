import type { NovaSwarmState } from '../../shared/types';

/** Marveen-style morning package: Top-3, memory health, skill hints. */
export function buildDreamMorningPackage(
  state: NovaSwarmState,
  now = new Date()
): { text: string; top3: string[]; skillSuggestions: string[]; staleSkills: string[] } {
  const prio: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
  const open = (state.kanban || [])
    .filter((c) => !c.archived && c.status !== 'done')
    .sort(
      (a, b) =>
        (prio[a.priority || 'medium'] ?? 2) - (prio[b.priority || 'medium'] ?? 2) ||
        String(a.createdAt).localeCompare(String(b.createdAt))
    );
  const top3 = open.slice(0, 3).map((c) => c.title);

  const memories = state.memories || [];
  const tiers = { hot: 0, warm: 0, cold: 0 };
  const seen = new Set<string>();
  let duplicates = 0;
  let stale = 0;
  for (const m of memories) {
    if (!m) continue;
    if (m.tier && m.tier in tiers) tiers[m.tier as keyof typeof tiers] += 1;
    const key = (m.content || '').toLowerCase().trim();
    if (seen.has(key)) duplicates += 1;
    seen.add(key);
    const accessed = Date.parse(m.lastAccessedAt || m.createdAt || '');
    if (Number.isFinite(accessed) && now.getTime() - accessed > 90 * 86_400_000) stale += 1;
  }

  const tagCounts = new Map<string, number>();
  for (const sig of state.shortTermSignals || []) {
    if (!sig) continue;
    for (const tag of sig.tags || []) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
  }
  for (const m of memories) {
    if (!m) continue;
    for (const tag of m.tags || []) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
  }
  const skillNames = new Set((state.skills || []).map((s) => s.name.toLowerCase()));
  const skillSuggestions = [...tagCounts.entries()]
    .filter(([tag, n]) => n >= 3 && !skillNames.has(tag.toLowerCase()) && tag !== 'dream')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([tag, n]) => `${tag} (${n} ismétlődő minta)`);

  const staleSkills = (state.skills || [])
    .filter((s) => {
      const last = Date.parse(s.lastUsedAt || s.createdAt || '');
      return Number.isFinite(last) && now.getTime() - last > 60 * 86_400_000;
    })
    .map((s) => s.name)
    .slice(0, 5);

  const lines = [
    '🌙 Álmodozás reggeli csomag:',
    top3.length
      ? `• Top-3 holnapra: ${top3.map((t, i) => `${i + 1}. ${t}`).join(' · ')}`
      : '• Top-3 holnapra: nincs nyitott Kanban feladat',
    `• Memória-egészség: ${memories.length} emlék (hot ${tiers.hot}, warm ${tiers.warm}, cold ${tiers.cold}), duplikátum ${duplicates}, elavult ${stale}`,
    skillSuggestions.length
      ? `• Skill-javaslat: ${skillSuggestions.join(', ')}`
      : '• Skill-javaslat: nincs legalább háromszor ismétlődő új minta',
    staleSkills.length
      ? `• Elavult skillek (60+ napja nem használt): ${staleSkills.join(', ')}`
      : '• Elavult skill: nincs',
  ];
  return { text: lines.join('\n'), top3, skillSuggestions, staleSkills };
}
