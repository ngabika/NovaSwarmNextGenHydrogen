export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  category: 'platform' | 'ux' | 'security' | 'autonomy';
  highlights: string[];
}

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: 'v3.1.0',
    date: '2026-12-06',
    title: 'Batch 01 — Platform Alapok, Megbízhatóság és Felhasználói Élmény',
    category: 'platform',
    highlights: [
      'Plugin/Modul piactér szigorú JS sandboxszal, jóváhagyási kapuval és Raspberry Pi 2 GB erőforrás-védővel (F281–F282, F218).',
      'Feature Flag rendszer (off/beta/on), lusta modulbetöltés, szolgáltatás-függőségi gráf (DAG) és prioritásos háttér-feladatsor (F282–F284).',
      'Ágens erőforrás-kvóták, p50/p95 profiler, 3-rétegű memóriabarát cache, verziózott SQLite migrációk és belső Event Bus (F285–F289).',
      'OpenAPI 3.1 specifikáció és csak-olvasási külső API tokenek alapértelmezett letiltással (F290).',
      'Frissítés előtti pillanatkép + rollback, ütemezett és kézi önteszt, opt-in PII-mentes hibajelentő, SQLite VACUUM + integrity, függőség-figyelő, verziózott konfig export/import és egységes Doctor (F211–F220).',
      'Átrendezhető Ma-kártyák, Kedvencek sáv, Offline műveleti várólista, akadálymentes betűméret & nagy kontraszt, Bevezető túra, „Mit tud?” katalógus, Változásnapló és élő Nyelvi Bővítő (F201–F210).',
    ],
  },
  {
    version: 'v3.0.0',
    date: '2026-11-28',
    title: 'Feladat-központú navigáció és Egyszerű / Haladó nézetmód',
    category: 'ux',
    highlights: [
      '6–7 feladat-központú főmenü, mobil alsó navigációs sáv („Több” fiókkal) és globális Ctrl+K gyorskereső.',
      'Egyszerű és Haladó komplexitásmód váltó, valamint elrejthető opcionális modulok a Funkciók oldalon.',
      'Teljes 11 nyelvű lokalizáció (hu, en, de, es, fr, it, pt, ru, zh, ja, ar) RTL támogatással.',
    ],
  },
  {
    version: 'v2.9.0',
    date: '2026-11-18',
    title: 'Totális autonómia garanciák és MCP bizalmi védelem',
    category: 'security',
    highlights: [
      '3 sérthetetlen garancia: hamisításbiztos audit lánc, többcsatornás /stop LOCKDOWN és automatikus pillanatképek Watchdoggal.',
      '12-adapteres LAN felderítés, önálló célciklus és kereshető döntési napló.',
      'Fehérlistás MCP katalógus, inline/saját kockázatú források jóváhagyási kapuja és Raspberry Pi ARM64 natív kötés-javítás.',
    ],
  },
  {
    version: 'v2.8.0',
    date: '2026-11-05',
    title: 'Központi AI Router, Google Cloud kvóták és Pi Ollama választó',
    category: 'autonomy',
    highlights: [
      'Egységes központi router (server/providers/router.ts) korlátlan kulcs-poollal és kulcs × modell mátrixszal.',
      'Hardverérzékeny helyi Ollama modellválasztó és opcionális webes jelszó nélküli LAN mód.',
    ],
  },
];

export function searchChangelog(query: string): ChangelogEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return CHANGELOG_ENTRIES;
  return CHANGELOG_ENTRIES.filter(
    (entry) =>
      entry.version.toLowerCase().includes(q) ||
      entry.title.toLowerCase().includes(q) ||
      entry.category.toLowerCase().includes(q) ||
      entry.highlights.some((h) => h.toLowerCase().includes(q))
  );
}
