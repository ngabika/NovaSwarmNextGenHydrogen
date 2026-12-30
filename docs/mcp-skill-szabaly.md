# MCP / skill szabály (Gábor, 2026-12-27)

Minden további funkció MCP-ként vagy skillként készül. Meglévő funkciókból
amit lehet, MCP-be vagy skillbe kell tenni, az MCP/Skill menüben névvel és
rövid magyar leírással, szerkeszthetően, törölhetően, ki/be kapcsolhatóan.

## MCP-be tett funkciók (0.9.32)
- google: Gmail, Naptár, Kontaktok, Drive, Docs, Sheets, Slides, Tasks,
  Forms, Fotók (21 eszköz, OAuth, küldés/törlés jóváhagyással)
- otthon: Home Assistant, router, LAN Őrszem
- bongeszo: közös Chromium böngésző
- fajlok: fájllista/olvasás/keresés
- rendszer: időjárás, közlekedés, biztonság, árfigyelés, cron,
  emlékeztető, Telegram küldés, webkeresés, felolvasás
- memoria: tartós memória
- ugynokok: delegálás, Kanban, felügyelő, dreaming előnézet
- naptar-helyi: helyi naptár eszközök

## Skillbe tett funkciók
Számológép, szószámláló, nagybetűsítő, szövegfordító, dátum/idő,
ÁFA-számoló, BMI-számoló, százalék-számoló, egységár-számoló, és
0.9.38-tól a pénzügyi számolók: kedvezmény, változás, osztás,
borravaló, hitel, megtakarítás (core-águk törölve, letiltás/törlés
a parancsra is hat, törölt builtin nem támad fel újraindításkor).
0.9.40-től skillben van továbbá: útiköltség, fogyasztás, vízbevitel,
alvásciklus, dátumkülönbség, munkanapok (round50 core-águk törölve).
A többi determinisztikus funkcióparancs (round50/51) és az 500 javaslat
motorja egyelőre magban maradt: átírásuk skillenként külön kör.

## Magban marad és miért
Belépés/session, LOCKDOWN, vault, audit hash-lánc, Telegram–WebUI
szinkron, modell szolgáltatók/failover/költségkapu, skill/MCP létrehozás
(meta), root/sandbox kapu, determinisztikus parancsrouter. Ezek
biztonsági/működési magok: menüből kikapcsolva a rendszer védelem nélkül
maradna vagy nem tudna új MCP-t/skillet felvenni.

## 0.9.41 Growth MCP/skill

Új MCP csoportok: email-infrastruktura, trading, sales-marketing, pixel-iroda. Új skillek: cold-email-kapacitas, lead-pontszam, trading-kockazat, funnel-szamolo. Külső küldés, publikálás, lead kapcsolat és valós kereskedés kapuzott; audit napló minden growth eszközhívást rögzít.
