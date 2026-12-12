import type { ServiceGraphNode, ServiceGraphReport } from '../../shared/types';
import { getState } from '../state/store';

export function buildServiceDependencyNodes(): ServiceGraphNode[] {
  const s = getState();
  const hasCloudKey = Object.values(s.settings.providerKeys || {})
    .flat()
    .some((k) => k.enabled);
  const telegramConfigured = Boolean(s.settings.telegramChatId);

  return [
    {
      id: 'vault-store',
      name: 'Titkosított Széf & Állapot (.state.json / Vault)',
      dependsOn: [],
      requiredForStartup: true,
      estimatedRamMb: 24,
      status: 'healthy',
    },
    {
      id: 'sqlite-wal',
      name: 'SQLite WAL & FTS5 Memória-index',
      dependsOn: ['vault-store'],
      requiredForStartup: true,
      estimatedRamMb: 18,
      status: 'healthy',
    },
    {
      id: 'db-migrations',
      name: 'Verziózott DB Migrációs Keretrendszer',
      dependsOn: ['sqlite-wal'],
      requiredForStartup: true,
      estimatedRamMb: 4,
      status: 'healthy',
    },
    {
      id: 'event-bus',
      name: 'Belső Modul-Eseménybusz',
      dependsOn: ['vault-store'],
      requiredForStartup: true,
      estimatedRamMb: 4,
      status: 'healthy',
    },
    {
      id: 'security-guard',
      name: 'Biztonsági Kapu, Audit-Lánc & Watchdog',
      dependsOn: ['vault-store', 'sqlite-wal'],
      requiredForStartup: true,
      estimatedRamMb: 10,
      status: s.settings.lockdownActive ? 'degraded' : 'healthy',
      detail: s.settings.lockdownActive ? 'LOCKDOWN aktív' : undefined,
    },
    {
      id: 'central-router',
      name: 'Központi AI Router & Kulcs-Pool',
      dependsOn: ['vault-store', 'event-bus'],
      requiredForStartup: true,
      estimatedRamMb: 16,
      status: hasCloudKey || !s.settings.ollamaOnlyMode ? 'healthy' : 'degraded',
      detail: !hasCloudKey ? 'Csak helyi Ollama / nincs felhős kulcs' : undefined,
    },
    {
      id: 'job-queue',
      name: 'Prioritásos Háttérfeladat-Sor',
      dependsOn: ['event-bus', 'db-migrations'],
      requiredForStartup: false,
      estimatedRamMb: 8,
      status: 'healthy',
    },
    {
      id: 'plugin-sandbox',
      name: 'Harmadik Fél Plugin Sandbox Manager',
      dependsOn: ['security-guard', 'event-bus'],
      requiredForStartup: false,
      estimatedRamMb: 12,
      status: 'healthy',
    },
    {
      id: 'telegram-bot',
      name: 'Telegram Bot & Napi Audit-Horgony',
      dependsOn: ['security-guard', 'central-router'],
      requiredForStartup: false,
      estimatedRamMb: 12,
      status: telegramConfigured ? 'healthy' : 'disabled',
    },
    {
      id: 'autonomy-orchestrator',
      name: 'Autonómia Ütemező & Dreaming Motor',
      dependsOn: ['security-guard', 'central-router', 'job-queue', 'sqlite-wal'],
      requiredForStartup: false,
      estimatedRamMb: 28,
      status: s.settings.lockdownActive ? 'stopped' : 'healthy',
    },
  ];
}

export function resolveServiceDependencyGraph(
  customNodes?: ServiceGraphNode[]
): ServiceGraphReport {
  const nodes = customNodes || buildServiceDependencyNodes();
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const n of nodes) {
    inDegree.set(n.id, 0);
    dependents.set(n.id, []);
  }

  for (const n of nodes) {
    for (const dep of n.dependsOn) {
      if (!nodeMap.has(dep)) continue;
      inDegree.set(n.id, (inDegree.get(n.id) || 0) + 1);
      dependents.get(dep)!.push(n.id);
    }
  }

  const queue: string[] = [];
  for (const n of nodes) {
    if ((inDegree.get(n.id) || 0) === 0) queue.push(n.id);
  }

  const startupOrder: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    startupOrder.push(id);
    for (const nextId of dependents.get(id) || []) {
      const deg = (inDegree.get(nextId) || 0) - 1;
      inDegree.set(nextId, deg);
      if (deg === 0) queue.push(nextId);
    }
  }

  const visitedSet = new Set(startupOrder);
  const cycleNodes = nodes.filter((n) => !visitedSet.has(n.id)).map((n) => n.id);
  const totalEstimatedRamMb = nodes.reduce(
    (sum, n) => sum + (n.status === 'disabled' ? 0 : n.estimatedRamMb),
    0
  );

  return {
    hasCycle: cycleNodes.length > 0,
    cycleNodes,
    startupOrder,
    nodes,
    totalEstimatedRamMb,
  };
}
