import type {
  AgentHandoffTask,
  AgentPersonaProfile,
  ArchitectureBlueprint,
  CodeSnippetVaultItem,
  CommunicationDraft,
  DecisionMatrixRun,
  GlossaryTermItem,
  HierarchicalGoalNode,
  IncidentPlaybook,
  MeetingBriefRecord,
  OmniCapabilityEntry,
  ReadingDigestItem,
  RedTeamCritique,
  ScenarioSimulation,
  SmartChecklistTemplate,
  StudyPlanItem,
  TimeBlockSlot,
  UserContextProfile,
  VerifiedFactItem,
  WellnessCheckinItem,
  WritingStyleSample,
} from '../../../shared/types';

/* ============================================================================
 * 8. Full 200-Capability Singularity Catalog (Ú361–Ú560)
 * ============================================================================ */

const CAPABILITY_GROUPS: Array<{
  start: number;
  category: string;
  endpointOrTool: string;
  items: Array<[string, string]>;
}> = [
  {
    start: 361,
    category: 'Személyiség, Kontextus & Stílus',
    endpointOrTool: '/api/v8/persona · omni_toolkit',
    items: [
      [
        'Szoftverarchitektus Persona',
        'Rendszertervezői nézőpont és adatfolyam-elemzés azonnali aktiválása',
      ],
      ['Linux & Homelab Mester Persona', 'Debian/ARM64/Systemd operátori szaktudás injektálása'],
      [
        'Mélykutató & Elemző Persona',
        'Bizonyíték-alapú, feltételezéseket szétválasztó kutatói stílus',
      ],
      ['Üzleti & Termék Stratéga Persona', 'ROI, piaci pozicionálás és RICE prioritási szemlélet'],
      ['Szókratészi Mentor Persona', 'Lépésenkénti oktatás analógiákkal és ellenőrző kérdésekkel'],
      [
        'Szigorú Kód Reviewer Persona',
        'Peremfeltételek, race condition és tesztelhetőség vizsgálata',
      ],
      [
        'DevSecOps Auditor Persona',
        'OWASP, jogosultság és legkisebb kiváltság elve alapján történő audit',
      ],
      [
        'Személyes Pénzügyi Tervező Persona',
        'HUF/EUR cashflow, kamatos kamat és reálhozam elemzés',
      ],
      [
        'Fókusz & Teljesítmény Coach Persona',
        'Időblokkolás és 25 perces fókuszlépések kialakítása',
      ],
      [
        'Magyar Ügyintézési Asszisztens Persona',
        'Szabatos hivatalos levelek és szerződési záradék-ellenőrzés',
      ],
      ['Agilis Termékmenedzser Persona', 'User story, MVP határ és elfogadási kritérium tervező'],
      ['Szerkesztő & Kreatív Író Persona', 'Stilisztikai tömörítés és aktív mondatszerkezetek'],
      ['Egyedi Ágens Persona Létrehozó', 'Tetszőleges új szakértői karakter mentése és váltása'],
      [
        'Munka & Mély Fejlesztés Kontextus',
        'Technikai pontosságra optimalizált válaszsűrűség profil',
      ],
      ['Otthon & Okosotthon Kontextus', 'Háztartási és költségkímélő asszisztens profil'],
      ['Tanulás & Kutatás Kontextus', 'Részletes magyarázó üzemmód példákkal'],
      ['Utazás & Mobil Kontextus', 'Ultra-tömör bullet-pontos mobil kimeneti profil'],
      ['Pénzügy & Adminisztráció Kontextus', 'Pénzügyi pontosságra állított elemzési profil'],
      ['Írásstílus Ujjlenyomat Elemző', 'Mondathossz, szókincs-diverzitás és formalitás mérése'],
      [
        'Saját Kifejezés-Bigram Kinyerő',
        'Gyakori saját szófordulatok azonosítása stíluskövetéshez',
      ],
      [
        'Személyes Ténybank (Fact Vault) Tároló',
        'Kulcs-érték tények tartós mentése kategóriák szerint',
      ],
      [
        'Automatikus Ténybank Prompt-Injekció',
        'Releváns tények beemelése az ágens minden válaszába',
      ],
      ['Hivatali Hangnem Átalakító', 'Közvetlen üzenet átfogalmazása szabatos hivatalos formába'],
      [
        'Közvetlen & Barátságos Átalakító',
        'Merev szövegek természetes partneri hangnemre alakítása',
      ],
      ['Vezetői BLUF Kivonat Átalakító', 'Lényeg elöl (Bottom Line Up Front) + 5 pont szerkezet'],
    ],
  },
  {
    start: 386,
    category: 'Kognitív Tervező & Döntés-stúdió',
    endpointOrTool: '/api/v8/cognitive · omni_toolkit',
    items: [
      [
        'Határozott (Assertive) Stílus Szűrő',
        'Töltelékszavak és hezitáló kifejezések eltávolítása',
      ],
      ['Empatikus Ügyfélkezelési Átalakító', 'De-eszkalációs nyitó- és lezárókeret alkalmazása'],
      ['Magyar/Angol Olvashatósági Index', 'Mondat- és szóhossz alapú közérthetőségi pontozás'],
      ['Töltelékszó & Passzív Szerkezet Detektor', 'Automatikus stilisztikai gyengeség-jelző'],
      ['Felolvasási & Olvasási Idő Kalkulátor', 'Pontos másodperc és perc becslés beszédekhez'],
      ['ADR Architektúra Döntési Sablon', 'Architecture Decision Record strukturált generátor'],
      ['RFC Műszaki Javaslat Sablon', 'API, migráció és rollback terv vázlat'],
      ['SWOT Stratégiai Elemző Sablon', 'Erősség/Gyengeség/Lehetőség/Veszély mátrix'],
      ['5 Whys Gyökérok-Elemző Sablon', '5 lépcsős hibaok-feltáró lánc'],
      ['STAR Interjú & Esettanulmány Keret', 'Situation-Task-Action-Result strukturáló'],
      ['Post-Mortem Incidens Sablon', 'Idővonal, kiváltó ok és megelőző lépések'],
      ['Eisenhower Sürgősségi Mátrix', '4-kvadránsos napi teendő-válogató'],
      ['Többszintű Célfa Generátor', 'Heti/havi/negyedéves/éves célok mérföldkövekre bontása'],
      ['Súlyozott Haladás-Számító', 'Célfa készültség dinamikus újraszámolása pipa alapján'],
      ['Ágens Handoff Pipeline Létrehozó', 'Planner → Builder → Reviewer → Verifier átadási lánc'],
      [
        'Handoff Fázis Léptető & Audit Napló',
        'Szerepkör-specifikus átadási megjegyzések rögzítése',
      ],
      ['Többkritériumos Döntési Mátrix', 'Súlyozott szempontok szerinti opció-összehasonlítás'],
      ['Automatikus Súly-Normalizáló', 'Tetszőleges szempont-súlyok 100%-ra skálázása'],
      ['Döntési Előny-Rés (%) Elemző', 'Győztes és 2. helyezett közötti bizonyossági rés'],
      ['Optimista Ág Szimulátor', 'Kedvező kimenet és siker-kiváltó triggerek'],
      ['Reális Forgatókönyv Modellező', 'Valószínűsített középút és iterációs ütem'],
      ['Pesszimista Ág & Mitigáció Tervező', 'Kockázati B-tervek automatikus összeállítása'],
      ['Red-Team Vakfolt Detektor', 'Hiányzó mentés, rollback és mérés azonosítása ötletekben'],
      ['Kockázati Pontszám Kalkulátor (0-95)', 'Tervjavaslatok objektív sérülékenységi indexe'],
      ['Single Point of Failure Kereső', 'Rendszertervek egyetlen hibapontjának feltárása'],
      ['PERT 3-Pontos Időbecslő', 'Optimista/Legvalószínűbb/Pesszimista várható munkaóra'],
      ['PERT Szórás & 95%-os Felső Határ', 'Biztonsági puffer számítása csúszás ellen'],
      ['RICE Termék-Prioritási Pontozó', 'Reach × Impact × Confidence / Effort számítás'],
      ['Retorikai CTA Erősség Ellenőrző', 'Hiányzó határidő vagy cselekvési hívás jelzése'],
      ['Hosszú Mondat Kettétörési Tanácsadó', '22+ szavas összetett mondatok kiemelése'],
    ],
  },
  {
    start: 416,
    category: 'Meeting, Tanulás & Tudás-stúdió',
    endpointOrTool: '/api/v8/studio · omni_toolkit',
    items: [
      ['Megbeszélés Jegyzet Feldolgozó', 'Nyers értekezleti jegyzetek strukturált kivonatolása'],
      ['Automatikus Akciópont Kinyerő', 'TODO / [ ] / feladat sorok felismerése szövegből'],
      ['Felelős (@név) Detektor', 'Megbízott személyek kinyerése jegyzetsorokból'],
      ['Határidő-Utalás Felismerő', 'Napok és ISO dátumok kinyerése akciópontokból'],
      ['Nyitott Kérdések Gyűjtője', 'Megválaszolatlan kérdőmondatok elkülönítése'],
      ['1-Kattintásos Kanban Import', 'Meeting akciópontok közvetlen felvétele TODO kártyának'],
      ['Dupla-Import Elleni Védelem', 'Exportált akciópontok idempotens nyilvántartása'],
      ['3-Szintű Olvasási Kivonatoló', '1-mondatos TL;DR + max. 5 fő gondolat generálása'],
      ['Cikk Olvasási Idő & Minőség Mérő', 'Szószám, olvasási perc és Flesch-index kiszámítása'],
      ['Kezdő Tanulási Ütemterv Generátor', 'Alapfogalmakra és analógiákra épülő modulok'],
      ['Haladó Tanulási Terv & Projekt', 'Architektúra és mélygyakorlati kérdéssor'],
      [
        'Feynman-Teszt Önellenőrző Kérdések',
        'Aktív felidézést kényszerítő kulcskérdések minden modulhoz',
      ],
      ['Tanulási Modul Készültségi Pipa', 'Haladáskövetés modulonként'],
      ['Szakterületi Fogalomtár (Glossary)', 'Definíciók és gyakorlati példák tartós tára'],
      ['Fogalomtár Kategória Szűrés', 'AI, Linux, Hálózat és Egyéb szakterületek bontása'],
      ['Szemantikus Fogalom-Gráf Generátor', 'Mermaid graph TD hálózat építése memóriákból'],
      ['Memória ↔ Szótár Összekapcsoló', 'Kereszt-hivatkozott tudásgráf csomópontokkal és élekkel'],
      ['Vezetői Állapot-Riport Export', 'Teljes Markdown összefoglaló célfákból és mátrixokból'],
      ['Felesleges Ismétlés Szűrő Kivonatban', 'Túl hosszú bekezdések 180 karakteres sűrítése'],
      [
        'Entitás-Alapú Memória Gráf Csomópont',
        'MD5-stabil azonosítók a tiszta Mermaid szintaxishoz',
      ],
      ['Kognitív Kérdés-Generátor', 'Továbbgondolásra késztető kritikai kérdések összeállítása'],
      ['Szöveg-Sűrűség & Tagolás Auditor', 'Tömör vs. részletes szövegprofil egyeztetése'],
      ['Önképzési Haladás Statisztika', 'Befejezett modulok arányának követése'],
      ['Meeting Audit Napló Integráció', 'Importált teendők hitelesített naplózása'],
      ['Strukturált Jegyzet Sablon Könyvtár', 'Azonnal beilleszthető értekezlet-struktúrák'],
      ['Gyors Memória Rögzítés Mód', 'Ténybankba mentés közvetlen parancssorból'],
      ['Kereszt-Kultúrális Hangnem Igazító', 'Magyar és angol üzleti stílus eltérések kezelése'],
      ['Vázlatpontból Prózává Alakító Keret', 'Célkitűzésből kerek levél- vagy dokumentum-váz'],
      ['Prioritási Szűrő Nyitott Kérdésekhez', 'Blokkoló kérdések kiemelése meeting végén'],
      [
        'Tudásbázis Tartalom-Számláló',
        'Aktív tények, fogalmak és célok összemoshatatlan statisztikája',
      ],
    ],
  },
  {
    start: 446,
    category: 'Fejlesztői, Architektúra & Infra Copilot',
    endpointOrTool: '/api/v8/dev · omni_toolkit',
    items: [
      ['Kód- & Parancs-Széf (Snippet Vault)', 'Címkézett parancsok és kódrészletek tárolója'],
      [
        'Dinamikus {{változó}} Behelyettesítő',
        'Sablon-parancsok azonnali kitöltése paraméterekkel',
      ],
      ['Snippet Használati Népszerűség Mérő', 'Gyakran futtatott parancsok előresorolása'],
      ['Microservices Architektúra Tervrajz', 'API Gateway, Auth, Worker, Queue, DB Mermaid rajz'],
      ['IoT Edge (Pi + ESP32) Architektúra', 'MQTT + ARM64 + SQLite WAL + Telegram tervrajz'],
      ['Hibrid RAG Pipeline Tervrajz', 'Chunker + BM25/Embedding + RRF + LLM folyamatábra'],
      ['Eseményvezérelt Rendszer Tervrajz', 'Event Bus + Cooldown szabálymotor + Auto-Heal ábra'],
      ['Monolit SQLite Low-RAM Architektúra', 'Raspberry Pi-barát zéró külső DB tervrajz'],
      ['Kapacitás & Hibatűrési Jegyzetek', 'Architektúrához csatolt skálázási ellenőrzőlista'],
      ['Linux OOM Elhárító Playbook', 'Lépésenkénti free/dmesg/heap ellenőrzőlista'],
      ['Reverse Proxy 502 Playbook', 'ss/systemd/nginx diagnosztikai lépéssor'],
      ['Docker CrashLoop Playbook', 'Konténer log, státusz és lemezhely ellenőrzés'],
      ['SQLite Locked / WAL Recovery Playbook', 'wal_checkpoint + lsof zárolás-feloldó lépések'],
      ['TLS / SSL Lejárat Playbook', 'certbot/openssl ellenőrző és megújító lépéssor'],
      ['SD-kártya I/O Wait Playbook', 'vmstat/df -i/kímélő mód diagnosztikai lépések'],
      ['Interaktív Playbook Lépés Követő', 'Végrehajtott hibakereső lépések állapotmentése'],
      ['SQL SELECT * & I/O Auditor', 'Felesleges oszlopolvasások figyelmeztetése'],
      ['SQL WHERE Nélküli UPDATE/DELETE Őr', 'Kritikus tömeges adatvesztési hiba blokkolása'],
      ['SQL Injection Minta Detektor', 'Veszélyes string-összefűzések felismerése'],
      [
        'SQL Vezető Wildcard Index Tanácsadó',
        'LIKE "%..." lassulások kiváltása FTS5/trigram javaslattal',
      ],
      ['Destruktív DDL (DROP/TRUNCATE) Jelző', 'Adatbázis-törlő utasítások azonnali kiemelése'],
      ['Docker `:latest` Tag Linter', 'Nem reprodukálható image verziók szűrése'],
      ['Docker `privileged: true` Biztonsági Őr', 'Kiemelt konténer-jogosultsági kockázat jelzése'],
      ['Konténer `USER root` Ellenőrző', 'Nem-root konténer futtatási javaslat'],
      ['Hiányzó Docker Healthcheck Jelző', 'Szolgáltatás-felügyeleti hiány pótlása'],
      ['Konténer Memóriakorlát Auditor', 'Pi/VPS OOM elleni mem_limit ellenőrzés'],
      ['Nyilvános 0.0.0.0:22 SSH Kitétel Detektor', 'Hálózati kitettségi figyelmeztetés'],
      ['JSON → TypeScript Interfész Generátor', 'Minta JSON objektumból azonnali TS típusok'],
      ['CSV → Markdown Táblázat Konverter', 'Vesszővel/pontosvesszővel tagolt adat szép táblává'],
      ['JWT Payload & Header Dekóder', 'Token tartalom azonnali olvasása aláírás küldése nélkül'],
      ['.env → .env.example Titok-Maszkoló', 'Értékek biztonságos kiürítése verziókezelés előtt'],
      ['Beépített Systemd Debug Parancs Sablon', 'journalctl sablon azonnali kitöltéssel'],
      ['Beépített Docker Prune Sablon', 'Időalapú biztonságos image tisztítás'],
      ['Beépített SQLite Online Backup Sablon', 'Folyamatos üzem melletti DB mentés parancs'],
      ['Kód & Konfig Kockázati Szint Besorolás', 'Low / Medium / High összesített audit eredmény'],
    ],
  },
  {
    start: 481,
    category: 'Matematika, Statisztika & Pénzügyi Motor',
    endpointOrTool: '/api/v8/analytics · omni_toolkit',
    items: [
      ['Kamatos Kamat & Befektetési Modell', 'Havi befizetéssel növelt tőke és hozam számítása'],
      [
        'Hitel & Annuitás Törlesztő Kalkulátor',
        'Havi törlesztőrészlet, teljes visszafizetés és kamatteher',
      ],
      [
        'Magyar ÁFA Bruttó ↔ Nettó Kalkulátor',
        '27%, 18%, 5% vagy egyedi ÁFA kulcs kétirányú számítása',
      ],
      ['Adatsor Elemszám & Összeg Analizáló', 'Tetszőleges tagolású számsorok azonnali tisztítása'],
      ['Számtani Átlag & Medián Számító', 'Kiugró értékekre érzéketlen középérték meghatározás'],
      ['Szórás (StdDev) & Variancia Mérő', 'Adatsor ingadozásának pontos számszerűsítése'],
      ['P95 Percentilis Teljesítmény Mutató', '95%-os válaszidő/érték küszöb számítása'],
      ['Lineáris Trend Meredekség Számító', 'Emelkedő vagy csökkenő irányzat matematikai mutatója'],
      ['Z-Score (> 2σ) Anomália Detektor', 'Kiugró mérések indexének és eltérésének jelzése'],
      ['Hosszúság Mértékegység Konverter', 'm, km, cm, mérföld, láb közötti pontos váltás'],
      ['Tömeg Mértékegység Konverter', 'kg, g, font (lb) átváltása'],
      ['Hőmérséklet Skála Konverter', 'Celsius, Fahrenheit és Kelvin pontos konverzió'],
      ['Adatmennyiség (Bináris) Konverter', 'B, KB, MB, GB, TB átváltása 1024-es alappal'],
      ['Hálózati Sebesség Konverter', 'Mbps ↔ MB/s ↔ Gbps sávszélesség számítás'],
      ['Energia Mértékegység Konverter', 'kWh ↔ MJ átváltás rezsi és napelem számításokhoz'],
      ['5-Zónás Élő Világóra Kijelző', 'Budapest, London, New York, Tokió, UTC egyidejűleg'],
      ['Pénzügyi Formázott HUF Kimenet', 'Magyar ezres tagolású olvasható összegek'],
      ['Nulla-Kamat Hitel Peremfeltétel Kezelő', '0% THM áruhitelek pontos osztása'],
      ['Vesszős Tizedes Elfogadó Értelmező', 'Magyar tizedesvessző és pontos formátum kezelése'],
      ['Minimum / Maximum Tartomány Mutató', 'Teljes adatszélesség gyors kijelzése'],
      ['Befizetés vs. Kamathozam Bontás', 'Saját tőke és hozam arányának láthatóvá tétele'],
      ['Számítási Kerekítési Védelem', 'Lebegőpontos zaj kiszűrése 4 tizedesig'],
      ['Telegram /szamol Gyorsparancs', 'Közvetlen statisztikai és kamatszámítás chatből'],
      ['Telegram /atalakit Mértékegység Parancs', 'Azonnali konverzió és világóra mobilon'],
      [
        'Statisztikai Eszköz Ágens Híváshoz',
        'Az AI ágens számítási hibák nélkül használja a motort',
      ],
    ],
  },
  {
    start: 506,
    category: 'Időtervező, Jóllét & Kommunikáció',
    endpointOrTool: '/api/v8/life · omni_toolkit',
    items: [
      ['Napi Time-Blocking Időtervező', 'Mélymunka, admin, megbeszélés és pihenő sávok'],
      ['Automatikus Idősáv Ütközés Detektor', 'Átfedő naptári blokkok azonnali figyelmeztetése'],
      ['Napi Mélymunka Perc/Óra Mérő', 'Fókuszidő arányának összesítése az adott napra'],
      ['Érvénytelen Időtartam Védelem', 'Kezdés előtti befejezés automatikus elutasítása'],
      ['Új Szerver Élesítési Checklist', 'SSH, UFW, ZRAM, Backup beépített ellenőrzőlista'],
      ['Kódkiadás QA Checklist', 'Lint, build, tesztek, titok-ellenőrzés lista'],
      ['Utazási Indulási Checklist', 'Okmányok, eszközök, Utazás üzemmód lista'],
      ['Havi Biztonsági Audit Checklist', 'LAN MAC, HIBP és visszaállítási próba lista'],
      ['Vasárnapi Heti Rendszerezés (GTD)', 'Kanban, költségek és jövő heti célok lista'],
      ['Interaktív Checklist Állapotmentő', 'Bármely lépés azonnali kipipálása'],
      ['Napi Alvásóra Naplózó', 'Pihenés mennyiségének követése (0–24 óra)'],
      ['Napi Vízbevitel (ml) Nyilvántartó', 'Hidratáció követése milliliter pontossággal'],
      ['Szubjektív Energia & Fókusz Pontozó', '1–10 skálán rögzített napi teljesítőképesség'],
      ['Napi Mozgásidő (perc) Napló', 'Aktív fizikai mozgás nyilvántartása'],
      ['Kommunikációs Vázlat Stúdió', 'Tárgy és test generálása cél alapján'],
      ['Formális Üzleti Megkeresés Sablon', 'Hivatalos partneri levélvázlat'],
      ['Rövid Közvetlen Csapat-Üzenet Sablon', 'Pörgős Slack/Telegram hangnemű vázlat'],
      ['Empatikus Partneri Kommunikáció', 'Támogató és feszültségoldó levélkeret'],
      ['Határozott Eszkalációs Sablon', 'Világos határidő-kéréssel záruló vázlat'],
      ['Vázlat-Előzmény Tároló (40 db)', 'Korábbi levelek visszakereshetősége'],
      ['Jóllét 90-Napos Gördülő Napló', 'Hosszú távú energiatrendek megőrzése'],
      [
        'Időblokk Kategória Színezés Nélküli Címkézés',
        'Tisztán szöveges, kontrasztos sávtípus jelölés',
      ],
      [
        'Beállítás: Alapértelmezett Ágens Hangnem',
        'Professzionális / Barátságos / Direkt / Szókratészi',
      ],
      ['Beállítás: Adaptív Válasz-Részletesség', 'Tömör / Kiegyensúlyozott / Részletes profil'],
      [
        'Beállítás: Proaktív Követő Lépés Javaslat',
        'Automatikus következő lépés ötletek engedélyezése',
      ],
    ],
  },
  {
    start: 531,
    category: 'Ágens Eszköztár, Biztonság & Telegram',
    endpointOrTool: '/api/v8/capabilities · bot.ts · tools.ts',
    items: [
      [
        'Egységes `omni_toolkit` Ágens Eszköz',
        'Az AI ágens 12 kognitív/dev/matek módot hívhat meg chatből',
      ],
      [
        'Dinamikus Persona Injekció Promptba',
        'Aktív szakértői profil automatikus beépítése az ágensnek',
      ],
      ['Dinamikus Kontextus Injekció Promptba', 'Munka/Otthon/Utazás szabályok élő alkalmazása'],
      [
        'Automatikus Fact Vault Kontekstus',
        'Személyes ténybank top-8 bejegyzésének befecskendezése',
      ],
      [
        'Saját Írásstílus Ujjlenyomat Injekció',
        'Ágens válaszai igazodnak a felhasználó átlagos mondathosszához',
      ],
      [
        'Állapot-Migráció v13 (Non-Destructive)',
        'Régi adatbázisok automatikus kiegészítése adatvesztés nélkül',
      ],
      [
        'Adatvédelmi PII & Kulcs Maszkoló',
        'API kulcs, email, telefon, IPv4 és bankkártya szanálása',
      ],
      ['Bearer & GitHub PAT Token Detektor', 'Kód- és log-megosztás előtti titoktörlés'],
      [
        'Kategóriánként Szűrhető 200+ Katalógus',
        'Minden funkció kereshető Web UI-n és API-n keresztül',
      ],
      ['Azonnali Kulcsszavas Képesség-Kereső', 'Magyar kifejezésekre kereső szűrőmező'],
      ['Telegram `/omni` Képesség-Katalógus', 'Gyors áttekintés az új asszisztens parancsokról'],
      ['Telegram `/persona <név>` Váltó', 'Szakértői személyiség cseréje egy üzenettel mobilon'],
      ['Telegram `/kontextus <név>` Váltó', 'Munka/Otthon/Utazás üzemmódváltás Telegramból'],
      ['Telegram `/matrix <A,B | X,Y>` Parancs', 'Azonnali döntési mátrix kiértékelés chatben'],
      ['Telegram `/redteam <ötlet>` Parancs', 'Gyors vakfolt- és kockázatelemzés mobilról'],
      [
        'Telegram `/szamol <számok>` Parancs',
        'Statisztika (átlag/medián/P95/anomália) kiszámítása',
      ],
      ['Telegram `/atalakit <érték> <f> <t>`', 'Mértékegység-váltás és világóra chatben'],
      ['Telegram `/anonimizal <szöveg>` Parancs', 'Érzékeny adatok maszkolása másolás előtt'],
      ['Telegram `/teendok <jegyzet>` Parancs', 'Megbeszélés akciópontjainak kinyerése mobilon'],
      ['Telegram `/v8riport` Parancs', 'Teljes vezetői állapotkép célfákkal és döntésekkel'],
      [
        'Beállítás: Automatikus Önértékelő Pass',
        'Ágens válasz előtti minőségi belső ellenőrzés kapcsoló',
      ],
      [
        'Beállítás: Automatikus Akciópont Kinyerés',
        'Megbeszélés/hosszú üzenet teendő-detektálás kapcsoló',
      ],
      [
        'Beállítás: Fact Vault Injekció Kapcsoló',
        'Személyes ténybank promptba illesztésének ki/bekapcsolása',
      ],
      [
        'Omni-Ágens Stúdió Web UI (4 Al-Fül)',
        'Letisztult, magas kontrasztú irányítópult minden eszközhöz',
      ],
      ['Mobil-Reszponzív Kétoszlopos Rács', 'Zero vízszintes görgetés 390px szélességen is'],
      [
        'Billentyűparancs Integráció (`?` Súgó)',
        'Gyors elérés és billentyűs súgó naprakész dokumentálása',
      ],
      [
        'Válaszidő-Optimalizált Tiszta TypeScript',
        'Zéró külső nehéz függőség — Raspberry Pi 2GB-on is azonnali',
      ],
      ['Audit-Naplózott Kanban Importok', 'Minden automatikus teendő-létrehozás visszakereshető'],
      ['Teljes Offline Működőképesség', 'Mind a 200 funkció lokálisan fut internet nélkül is'],
      [
        'Batch 8 Determinisztikus Unit Tesztek',
        'Önálló `node:test` ellenőrzés minden alrendszerre',
      ],
    ],
  },
];

export const OMNI_CAPABILITIES_CATALOG: OmniCapabilityEntry[] = CAPABILITY_GROUPS.flatMap((grp) =>
  grp.items.map(([title, summary], idx) => ({
    code: `Ú${grp.start + idx}`,
    category: grp.category,
    title,
    summary,
    endpointOrTool: grp.endpointOrTool,
  }))
);

export function searchOmniCapabilities(
  query = '',
  category = ''
): {
  totalCount: number;
  categories: string[];
  items: OmniCapabilityEntry[];
} {
  const q = query.trim().toLowerCase();
  const cat = category.trim().toLowerCase();
  const categories = Array.from(new Set(OMNI_CAPABILITIES_CATALOG.map((c) => c.category)));
  const items = OMNI_CAPABILITIES_CATALOG.filter((c) => {
    if (cat && cat !== 'összes' && c.category.toLowerCase() !== cat) return false;
    if (!q) return true;
    return (
      c.code.toLowerCase().includes(q) ||
      c.title.toLowerCase().includes(q) ||
      c.summary.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q)
    );
  });
  return { totalCount: OMNI_CAPABILITIES_CATALOG.length, categories, items };
}
