// NovaSwarm 0.9.4-A UI fázis (verzió marad 0.9.3, koordinátor bumpol):
// Setup Wizard felület a meglévő /api/wizard API-ra, terminál panel a meglévő
// WS /api/terminal/ws-re, Web Speech TTS, öndokumentáció (/api/phase4c/docs),
// org-chart + Kanban vizuálisan (/api/phase4a). Spec: 6., 9., 15., 18. pont.
// Őszinte határok: nincs xterm.js (CDN/offline miatt saját minimális terminál
// nézet, ANSI egyszerűsítve); wizard „vissza" nincs, mert az API sorrend-kapus
// és vissza-lépést nem támogat — csak explicit reset. Kulcs sosem jelenik meg:
// jelszómező, beküldés után törlődik, állapot csak boolean „beállítva" jel.
// Minden állapot valós API-válaszból renderelődik, minta-adat nincs.

export const phase5aCss = `
.ui5{max-width:1100px;width:100%;margin:0 auto;padding:14px 14px 4px}
.ui5-tabs{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 10px;scrollbar-width:thin;
 -webkit-overflow-scrolling:touch}
.ui5-tabs button{flex:0 0 auto;min-height:44px;border-radius:99px;padding:10px 17px}
.ui5-tabs button[aria-selected="true"]{background:linear-gradient(135deg,var(--accent),var(--accent2));
 border-color:transparent;color:#fff}
.ui5-tabs .tts{margin-inline-start:auto}
.ui5-panel{background:var(--panel);border:1px solid var(--line);border-radius:20px;
 padding:18px;box-shadow:var(--shadow);animation:in .3s ease both;margin-bottom:14px}
.ui5-panel h2{margin:0 0 6px;font-size:19px}
.ui5-panel h3{margin:16px 0 8px;font-size:15px}
.ui5-panel label{display:block;margin:11px 0;color:var(--muted);font-size:14.5px}
.ui5-panel input,.ui5-panel select,.ui5-panel textarea{width:100%;margin-top:6px;
 font-size:16px;padding:11px 13px;border-radius:11px;border:1px solid var(--line);
 background:var(--panel2);color:var(--text)}
.ui5-panel textarea{min-height:110px;resize:vertical;line-height:1.5}
.ui5-panel input[type=checkbox]{width:20px;height:20px;accent-color:var(--accent);
 vertical-align:-4px;margin:0 8px 0 0}
.ui5-panel button{min-height:44px}
.ui5-err{color:#ffb4a8;min-height:20px;font-size:14px;margin:8px 0 0}
.wiz-steps{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0 16px;padding:0;list-style:none}
.wiz-steps li{flex:1 1 120px;text-align:center;font-size:12.5px;color:var(--muted);
 padding:8px 6px;border:1px solid var(--line);border-radius:11px;background:var(--panel2)}
.wiz-steps li.done{color:#bfe9d2;border-color:#1f5c3d;background:#123324}
.wiz-steps li.now{color:#fff;border-color:var(--accent);background:#1d3a5c;font-weight:750}
.lang-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:9px;margin:12px 0}
.lang-grid button{min-height:52px;font-size:16px}
.lang-grid button[aria-pressed="true"],.arch-card[aria-pressed="true"]{
 border-color:var(--accent);background:#1d3a5c;box-shadow:0 0 0 3px rgba(77,163,255,.2)}
.arch-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:11px;margin:12px 0}
.arch-card{text-align:start;padding:15px;border-radius:15px;line-height:1.45;height:100%}
.arch-card b{display:block;font-size:16px;margin-bottom:5px}
.arch-card .rec{display:inline-block;font-size:11.5px;font-weight:800;letter-spacing:.5px;
 color:#bfe9d2;background:#123324;border:1px solid #1f5c3d;border-radius:99px;
 padding:2px 9px;margin-bottom:8px;text-transform:uppercase}
.term-screen{background:#05080c;color:#c9f2d4;border:1px solid #1f5c3d;border-radius:14px;
 font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13.5px;
 line-height:1.45;padding:14px;height:340px;overflow:auto;white-space:pre-wrap;
 word-break:break-all;margin:12px 0}
.term-inactive{border:1px dashed #7a2d24;background:#2a130f;color:#ffd9d4;
 border-radius:14px;padding:16px;line-height:1.6;margin:12px 0}
.term-row{display:flex;gap:8px;flex-wrap:wrap}.term-row input{flex:1 1 200px;margin-top:0}
.org-tree,.org-tree ul{list-style:none;margin:0;padding-inline-start:22px;position:relative}
.org-tree{padding-inline-start:0}
.org-tree ul::before{content:"";position:absolute;inset-inline-start:8px;top:0;bottom:14px;
 border-inline-start:2px solid var(--line)}
.org-tree li{position:relative;padding:5px 0}
.org-tree ul li::before{content:"";position:absolute;inset-inline-start:-14px;top:24px;
 width:14px;border-top:2px solid var(--line)}
.org-node{display:inline-block;background:var(--panel2);border:1px solid var(--line);
 border-radius:13px;padding:10px 14px;line-height:1.4;max-width:100%}
.org-node b{font-size:15.5px}.org-node .meta{display:block;color:var(--muted);font-size:12.5px}
.org-node.tech{border-style:dashed}.org-node.off{opacity:.55}
.kanban-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:12px}
.kanban-col{background:var(--panel2);border:1px solid var(--line);border-radius:15px;
 padding:12px;min-height:120px}
.kanban-col h3{margin:0 0 10px;font-size:13px;letter-spacing:.7px;text-transform:uppercase;
 color:var(--muted);display:flex;justify-content:space-between}
.kcard{background:var(--panel);border:1px solid var(--line);border-radius:12px;
 padding:11px 12px;margin:0 0 9px;line-height:1.45;word-break:break-word}
.kcard .meta{color:var(--muted);font-size:12.5px;margin-top:5px}
.kcard .row button{min-height:38px;padding:5px 12px}
.docs-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-top:12px}
.doc-card{background:var(--panel2);border:1px solid var(--line);border-radius:15px;padding:15px}
.doc-card h3{margin:0 0 8px}.doc-card p{color:var(--muted);line-height:1.6;margin:0;
 white-space:pre-wrap;word-break:break-word}
.ui5 button:focus-visible,.ui5 input:focus-visible,.ui5 select:focus-visible,
.ui5 textarea:focus-visible{outline:3px solid rgba(77,163,255,.55);outline-offset:2px}
@media(max-width:760px){.ui5{padding:10px 10px 2px}.ui5-panel{padding:15px 13px;border-radius:16px}
 .kanban-grid{grid-template-columns:1fr}.term-screen{height:280px;font-size:12.5px}
 .wiz-steps li{flex-basis:30%}.ui5-tabs .tts{margin-inline-start:0}}
@media(prefers-reduced-motion:reduce){.ui5-panel{animation:none}}
`;

export const phase5aHtml = `
<main class="ui5" id="ui5" hidden>
<nav class="ui5-tabs" role="tablist" aria-label="NovaSwarm panelek">
<button type="button" role="tab" data-tab="wizard" aria-selected="true">🧭 <span id="tabWizard">Beállítási varázsló</span></button>
<button type="button" role="tab" data-tab="terminal" aria-selected="false">💻 Terminál</button>
<button type="button" role="tab" data-tab="org" aria-selected="false">🌳 <span id="tabOrg">Szervezeti ábra</span></button>
<button type="button" role="tab" data-tab="kanban" aria-selected="false">🗂 <span id="tabKanban">Kanban</span></button>
<button type="button" role="tab" data-tab="docs" aria-selected="false">📖 Dokumentáció</button>
<button type="button" id="ttsBtn" class="tts" aria-pressed="false">🔇 Hang: KI</button>
<button type="button" id="ttsTest">Hang teszt</button>
</nav>
<section class="ui5-panel" id="panel-wizard" role="tabpanel">
<h2 id="wizTitle">Setup Wizard</h2>
<p class="note">Lépésenkénti beállítás a valós <b>/api/wizard</b> API-n. Az állapot mindig a szerverről jön; kulcs sosem jelenik meg, csak „beállítva" jelzés. Vissza-lépés nincs (sorrend-kapu), csak explicit újrakezdés.</p>
<ol class="wiz-steps" id="wizSteps"></ol>
<div id="wizBody"><p class="note">Betöltés…</p></div>
<p class="ui5-err" id="wizErr" role="alert"></p>
</section>
<section class="ui5-panel" id="panel-terminal" role="tabpanel" hidden>
<h2>Terminál</h2>
<p class="note">Saját minimális terminál nézet a valós <b>WS /api/terminal/ws</b> kapcsolaton — nem xterm.js (offline/CDN nélkül működik), az ANSI színek egyszerűsítve jelennek meg, teljes képernyős programok korlátozottan használhatók.</p>
<div id="termStatus" class="note">Betöltés…</div>
<div id="termGate"></div>
<pre class="term-screen" id="termScreen" aria-label="Terminál kimenet"></pre>
<div class="term-row">
<input id="termInput" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Parancs, majd Enter…" aria-label="Terminál parancs">
<button type="button" id="termSend" class="primary">Küldés</button>
<button type="button" id="termCtrlC">Ctrl+C</button>
<button type="button" id="termClear">Törlés</button>
</div>
<div class="row">
<button type="button" id="termConnect" class="primary">Csatlakozás</button>
<button type="button" id="termKill" class="danger">Session leállítása</button>
<button type="button" id="termRefresh">Session lista frissítése</button>
</div>
<div id="termSessions" class="note"></div>
</section>
<section class="ui5-panel" id="panel-org" role="tabpanel" hidden>
<h2 id="orgTitle">Szervezeti ábra</h2>
<p class="note">Valós hierarchia a <b>/api/phase4a</b> org-chart adatából.</p>
<div id="orgBody"><p class="note">Betöltés…</p></div>
<div class="row"><button type="button" id="orgRefresh">Frissítés</button></div>
</section>
<section class="ui5-panel" id="panel-kanban" role="tabpanel" hidden>
<h2>Kanban</h2>
<p class="note">Valós kártyák a <b>/api/phase4a</b> adatból; mozgatás/létrehozás a <b>/api/kanban</b> API-n.</p>
<div class="term-row">
<input id="kNewTitle" placeholder="Új kártya címe…" aria-label="Új kártya címe">
<select id="kNewStatus" aria-label="Új kártya oszlopa" style="flex:0 1 170px">
<option value="todo">Teendő</option><option value="in_progress">Folyamatban</option><option value="done">Kész</option></select>
<button type="button" id="kAdd" class="primary">Kártya hozzáadása</button>
</div>
<p class="ui5-err" id="kErr" role="alert"></p>
<div class="kanban-grid" id="kanbanBody"></div>
</section>
<section class="ui5-panel" id="panel-docs" role="tabpanel" hidden>
<h2>Öndokumentáció</h2>
<p class="note" id="docsMeta">Betöltés a <b>/api/phase4c/docs</b> végpontról…</p>
<input id="docsSearch" type="search" placeholder="Keresés a dokumentációban…" aria-label="Keresés a dokumentációban"
 style="width:100%;font-size:16px;padding:11px 13px;border-radius:11px;border:1px solid var(--line);background:var(--panel2);color:var(--text)">
<div class="docs-grid" id="docsBody"></div>
</section>
</main>`;

// Kliens-script: szándékosan nincs benne backtick/${} (szerver-oldali sablonba ágyazható).
export const phase5aScript = `
// localStorage dobhat (letiltott tároló/sandbox): ne vigye el az egész UI-t.
function nsStoreGet(k){try{return localStorage.getItem(k)}catch(e){return null}}
function nsStoreSet(k,v){try{localStorage.setItem(k,v)}catch(e){}}
const NS={lang:'hu',strings:{},a:null,wiz:null,wizSig:'',init:false,tab:'wizard',
 termWs:null,termId:null,termGateOpen:false,docs:null,
 tts:nsStoreGet('ns-tts')==='1'};
const NS_BCP={hu:'hu-HU',en:'en-US',de:'de-DE',es:'es-ES',fr:'fr-FR',it:'it-IT',
 pt:'pt-PT',ru:'ru-RU',zh:'zh-CN',ja:'ja-JP',ar:'ar-SA'};
const NS_TTS_TEST={hu:'Szia! A hang be van kapcsolva.',en:'Hello! Voice is on.',
 de:'Hallo! Die Stimme ist an.',es:'¡Hola! La voz está activada.',
 fr:'Bonjour ! La voix est activée.',it:'Ciao! La voce è attiva.',
 pt:'Olá! A voz está ligada.',ru:'Привет! Голос включён.',
 zh:'你好！语音已开启。',ja:'こんにちは！音声がオンです。',ar:'مرحبًا! الصوت يعمل.'};
function nsEl(id){return document.getElementById(id)}
function nsH(tag,cls,text){const e=document.createElement(tag);
 if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
async function nsGet(url){const r=await fetch(url);
 const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||('HTTP '+r.status));return d}
function nsStr(k,fb){return NS.strings[k]||fb||k}
// --- Hang (Web Speech TTS): kapcsoló valós hatással, nyelv a beállítást követi ---
function nsTtsLabel(){const b=nsEl('ttsBtn');if(!b)return;
 b.textContent=NS.tts?'🔊 Hang: BE':'🔇 Hang: KI';
 b.setAttribute('aria-pressed',String(NS.tts));}
window.nsSpeak=function(text,force){if((!NS.tts&&!force)||!('speechSynthesis' in window)||!text)return;
 const u=new SpeechSynthesisUtterance(String(text).slice(0,600));
 u.lang=NS_BCP[NS.lang]||NS.lang;
 const v=speechSynthesis.getVoices().find(x=>x.lang&&x.lang.toLowerCase().startsWith(NS.lang));
 if(v)u.voice=v;speechSynthesis.cancel();speechSynthesis.speak(u);};
nsEl('ttsBtn').onclick=()=>{NS.tts=!NS.tts;
 nsStoreSet('ns-tts',NS.tts?'1':'0');nsTtsLabel();
 if(!NS.tts&&'speechSynthesis' in window)speechSynthesis.cancel();
 if(NS.tts)nsSpeak(NS_TTS_TEST[NS.lang]||NS_TTS_TEST.en);};
// A hangteszt nem kapcsolhatja be végleg a hangot (React UI-ban sem teszi).
nsEl('ttsTest').onclick=()=>nsSpeak(NS_TTS_TEST[NS.lang]||NS_TTS_TEST.en,true);
// --- Fülek ---
function nsTab(name){NS.tab=name;
 document.querySelectorAll('.ui5-tabs [data-tab]').forEach(b=>
  b.setAttribute('aria-selected',String(b.dataset.tab===name)));
 for(const p of['wizard','terminal','org','kanban','docs'])
  nsEl('panel-'+p).hidden=p!==name;
 if(name==='terminal')nsTermStatus();if(name==='org')nsRenderOrg();
 if(name==='kanban')nsRenderKanban();if(name==='docs')nsLoadDocs();}
document.querySelectorAll('.ui5-tabs [data-tab]').forEach(b=>
 b.onclick=()=>nsTab(b.dataset.tab));
// --- Setup Wizard ---
const NS_WIZ_LABELS={language:'language',provider:'provider',telegram:'telegram',
 intro:'introduction',firstAgent:'firstAgent',hostGate:'hostAccess'};
async function nsWizPost(body){nsEl('wizErr').textContent='';
 const[r,d]=await post('/api/wizard',body);
 if(!r.ok){nsEl('wizErr').textContent='Hiba: '+(d.error||r.status);return false}
 await nsUiRefresh(true);return true}
function nsWizSteps(){const ol=nsEl('wizSteps');ol.textContent='';
 const w=NS.wiz;if(!w)return;
 w.steps.forEach((s,i)=>{const li=nsH('li','',
   (i+1)+'. '+nsStr(NS_WIZ_LABELS[s],s));
  if(w.done||w.completed.includes(s))li.className='done';
  else if(s===w.stepName)li.className='now';ol.append(li);});}
function nsWizNext(label,fn){const row=nsH('div','row');
 const b=nsH('button','primary',label||nsStr('next','Tovább'));b.type='button';
 b.onclick=fn;row.append(b);return row}
function nsField(label,input){const l=nsH('label','',label);l.append(input);return l}
function nsInput(type,ph){const i=document.createElement('input');
 i.type=type;if(ph)i.placeholder=ph;i.autocomplete='off';return i}
function nsRenderWizard(){nsWizSteps();const body=nsEl('wizBody');
 const w=NS.wiz,a=NS.a;if(!w||!a)return;body.textContent='';
 if(w.done){body.append(nsH('h3','','✅ Setup Wizard kész'));
  const ul=nsH('ul','note');
  for(const t of['Nyelv: '+(w.language||'—'),
    'Szolgáltató: '+(w.provider||'—')+' ('+(w.providerMode||'—')+')',
    'Telegram: '+(w.telegram||'—'),
    'Első ágens azonosító: '+(w.firstAgentId==null?'—':'#'+w.firstAgentId),
    'Host kapu: '+(w.hostGate?'BE':'KI')])ul.append(nsH('li','',t));
  body.append(ul);
  const row=nsH('div','row');const rb=nsH('button','danger','Wizard újrakezdése');
  rb.type='button';rb.onclick=async()=>{
   if(confirm('Biztos újrakezded? Az ágens és a memória nem törlődik.'))
    await nsWizPost({reset:true});};
  row.append(rb);body.append(row);return}
 const step=w.stepName;
 if(step==='language'){let sel=a.language||'hu';
  body.append(nsH('h3','',nsStr('language','Nyelv')+' (11)'));
  const grid=nsH('div','lang-grid');
  for(const code of a.locales){const meta=(a.localeMeta||{})[code]||{};
   const b=nsH('button','',(meta.name||code)+' ('+code+')');b.type='button';
   b.setAttribute('aria-pressed',String(code===sel));
   b.onclick=()=>{sel=code;grid.querySelectorAll('button').forEach(x=>
     x.setAttribute('aria-pressed',String(x===b)));};
   grid.append(b);}
  body.append(grid,nsWizNext(null,()=>nsWizPost({step:'language',language:sel})));}
 else if(step==='provider'){
  body.append(nsH('h3','',nsStr('provider','Szolgáltató')));
  body.append(nsH('p','note','Legalább egy API kulcs kell, vagy csak lokális Ollama. Egy szolgáltatóhoz később a Beállításokban további kulcsok is adhatók. A kulcs itt nem jelenik meg vissza.'));
  const sel=document.createElement('select');
  for(const p of['gemini','openai','anthropic','openrouter','bedrock']){
   const o=nsH('option','',p+((a.providerKeysConfigured||{})[p]?' — kulcs beállítva ✓':''));
   o.value=p;sel.append(o);}
  const key=nsInput('password','API kulcs (csak vaultba kerül)');
  const ollama=document.createElement('input');ollama.type='checkbox';
  const ollamaLabel=nsH('label','');ollamaLabel.append(ollama,
   document.createTextNode('Csak lokális Ollama (kulcs nélkül)'));
  const oUrl=nsInput('text','Ollama URL (opcionális)');
  oUrl.value=a.ollamaUrl||'';
  const oModel=nsInput('text','Ollama modell (opcionális)');
  oModel.value=a.ollamaModel||'';
  body.append(nsField('Szolgáltató',sel),nsField('API kulcs',key),ollamaLabel,
   nsField('Ollama URL',oUrl),nsField('Ollama modell',oModel));
  body.append(nsWizNext(null,async()=>{
   const ok=ollama.checked
    ?await nsWizPost({step:'provider',ollamaOnly:true,
       ollamaUrl:oUrl.value.trim(),ollamaModel:oModel.value.trim()})
    :await nsWizPost({step:'provider',provider:sel.value,apiKey:key.value.trim()});
   if(ok)key.value='';return ok;}));}
 else if(step==='telegram'){
  body.append(nsH('h3','','Telegram ('+nsStr('skip','Kihagyás')+' lehetséges)'));
  const token=nsInput('password','Bot token (csak vaultba kerül)');
  const chatId=nsInput('text','Chat / csoport azonosító');
  body.append(nsField('Bot token',token),nsField('Chat azonosító',chatId));
  const row=nsH('div','row');
  const save=nsH('button','primary',nsStr('save','Mentés'));save.type='button';
  save.onclick=async()=>{const ok=await nsWizPost({step:'telegram',
    token:token.value.trim(),chatId:chatId.value.trim()});if(ok)token.value='';return ok};
  const skip=nsH('button','',nsStr('skip','Kihagyás'));skip.type='button';
  skip.onclick=()=>nsWizPost({step:'telegram',skip:true});
  row.append(save,skip);body.append(row);}
 else if(step==='intro'){
  body.append(nsH('h3','',nsStr('introduction','Bemutatkozás')));
  body.append(nsH('p','note','Ki vagy, mivel foglalkozol, milyen stílust szeretnél, mire használod a rendszert? Tartós memóriába kerül (min. 10 karakter).'));
  const ta=document.createElement('textarea');
  ta.placeholder='Pl. Fejlesztő vagyok, kódot írok, tömör válaszokat kérek…';
  const count=nsH('p','note','0 karakter');
  ta.oninput=()=>count.textContent=ta.value.trim().length+' karakter';
  body.append(ta,count,nsWizNext(null,()=>
   nsWizPost({step:'intro',text:ta.value.trim()})));}
 else if(step==='firstAgent'){let sel=null;
  body.append(nsH('h3','',nsStr('firstAgent','Első ágens')));
  if(w.recommendation)body.append(nsH('p','note',
   'Ajánlás a bemutatkozás alapján: '+w.recommendation.archetype+
   ' — '+w.recommendation.reason));
  const grid=nsH('div','arch-grid');
  for(const arch of a.archetypes||[]){const b=nsH('button','arch-card');
   b.type='button';if(arch.recommended){b.append(nsH('span','rec','Ajánlott'));if(!sel)sel=arch.id}
   b.append(nsH('b','',arch.name),nsH('span','note',arch.role));
   b.setAttribute('aria-pressed',String(arch.id===sel));
   b.onclick=()=>{sel=arch.id;grid.querySelectorAll('button').forEach(x=>
     x.setAttribute('aria-pressed',String(x===b)));};
   grid.append(b);}
  const cName=nsInput('text','Saját ágens neve (opcionális, archetípus helyett)');
  const cRole=nsInput('text','Szerepkör (opcionális)');
  const cPrompt=document.createElement('textarea');
  cPrompt.placeholder='Saját rendszerprompt (névvel együtt archetípus helyett használjuk)';
  body.append(grid,nsH('h3','','Vagy saját ágens'),
   nsField('Név',cName),nsField('Szerepkör',cRole),
   nsField('Rendszerprompt',cPrompt));
  body.append(nsWizNext(null,()=>{
   if(Boolean(cName.value.trim())!==Boolean(cPrompt.value.trim())){
    nsEl('wizErr').textContent='Válassz archetípust vagy adj saját nevet + promptot.';return}
   if(cName.value.trim()&&cPrompt.value.trim())
    return nsWizPost({step:'firstAgent',name:cName.value.trim(),
     role:cRole.value.trim(),systemPrompt:cPrompt.value.trim()});
   if(!sel){nsEl('wizErr').textContent='Válassz archetípust vagy adj saját nevet + promptot.';return}
   return nsWizPost({step:'firstAgent',archetype:sel});}));}
 else if(step==='hostGate'){
  body.append(nsH('h3','',nsStr('hostAccess','Gazdagép-hozzáférés')));
  body.append(nsH('p','note','Engedélyezed, hogy az ágensek a gazdagépen dolgozzanak (fájlrendszer, parancsfuttatás, terminál)? KI esetén a terminál inaktív marad, magyarázattal. Később a Beállításokban módosítható.'));
  const row=nsH('div','row');
  const yes=nsH('button','primary','Igen, engedélyezem (BE)');yes.type='button';
  yes.onclick=()=>nsWizPost({step:'hostGate',allow:true});
  const no=nsH('button','','Nem (KI)');no.type='button';
  no.onclick=()=>nsWizPost({step:'hostGate',allow:false});
  row.append(yes,no);body.append(row);}}
// --- Terminál ---
function nsTermPrint(text){const s=nsEl('termScreen');
 const clean=String(text).replace(/\\x1b\\[[0-9;?]*[ -/]*[@-~]/g,'')
  .replace(/\\x1b\\][^\\x07]*\\x07/g,'').replace(/\\r\\n/g,'\\n').replace(/\\r/g,'\\n');
 s.textContent=(s.textContent+clean).slice(-60000);
 s.scrollTop=s.scrollHeight;}
async function nsTermStatus(){try{const m=await nsGet('/api/phase4b/status');
  const t=m.terminal||{};NS.termGateOpen=!!t.hostGateOpen;
  nsEl('termStatus').textContent='Host kapu: '+(t.hostGateOpen?'BE':'KI')+
   ' · Mód: '+(t.label||t.mode||'—')+
   (NS.termId?' · Aktív session: '+NS.termId:'');
  const gate=nsEl('termGate');gate.textContent='';
  if(!t.hostGateOpen){const d=nsH('div','term-inactive',
   '🔒 A terminál inaktív: a host hozzáférés KI van kapcsolva. '+
   'Engedélyezd a Setup Wizard 6. lépésében vagy a Beállításokban '+
   '(„Teljes root hozzáférés"), utána itt csatlakozhatsz.');gate.append(d);}
  nsEl('termConnect').disabled=!t.hostGateOpen||!!NS.termWs;
  nsEl('termSend').disabled=!NS.termWs;nsEl('termInput').disabled=!NS.termWs;
  const list=nsEl('termSessions');list.textContent='';
  const sessions=t.sessions||[];
  list.append(nsH('p','note',sessions.length?
   'Sessionök ('+sessions.length+'):':'Nincs aktív terminál session.'));
  for(const s of sessions)list.append(nsH('div','item',
   s.id+' · '+s.owner+' · '+s.mode+' · '+s.cols+'×'+s.rows+' · '+s.startedAt));
 }catch(e){nsEl('termStatus').textContent='Terminál állapot nem elérhető: '+e.message}}
nsEl('termRefresh').onclick=nsTermStatus;
nsEl('termConnect').onclick=()=>{if(NS.termWs)return;
 const proto=location.protocol==='https:'?'wss://':'ws://';
 const ws=new WebSocket(proto+location.host+'/api/terminal/ws');NS.termWs=ws;
 ws.onopen=()=>{const cols=Math.max(40,Math.min(200,
   Math.floor(nsEl('termScreen').clientWidth/8)||80));
  ws.send(JSON.stringify({type:'create',owner:'user',cols,rows:24}));};
 ws.onmessage=(ev)=>{let m;try{m=JSON.parse(ev.data)}catch{return}
  if(m.type==='created'){NS.termId=m.id;
   nsTermPrint('[csatlakozva: '+m.id+' · '+m.mode+']\\n');nsTermStatus();}
  else if(m.type==='data')nsTermPrint(m.data);
  else if(m.type==='error')nsTermPrint('[hiba: '+(m.error||'ismeretlen')+']\\n');};
 ws.onclose=()=>{NS.termWs=null;NS.termId=null;
  nsTermPrint('[kapcsolat zárva]\\n');nsTermStatus();};
 ws.onerror=()=>nsTermPrint('[WebSocket hiba]\\n');};
function nsTermSend(data){if(NS.termWs&&NS.termWs.readyState===1){
  NS.termWs.send(JSON.stringify({type:'write',data}));return true}return false}
nsEl('termSend').onclick=()=>{const i=nsEl('termInput');
 if(nsTermSend(i.value+'\\n'))i.value='';i.focus();};
nsEl('termInput').addEventListener('keydown',e=>{
 if(e.key==='Enter')nsEl('termSend').click();});
nsEl('termCtrlC').onclick=()=>nsTermSend('\\x03');
nsEl('termClear').onclick=()=>{nsEl('termScreen').textContent=''};
nsEl('termKill').onclick=()=>{if(NS.termWs){
  try{NS.termWs.send(JSON.stringify({type:'kill'}))}catch{}
  NS.termWs.close();}setTimeout(nsTermStatus,300);};
let nsResizeT=null;window.addEventListener('resize',()=>{
 clearTimeout(nsResizeT);nsResizeT=setTimeout(()=>{
  if(NS.termWs&&NS.termWs.readyState===1&&NS.termId)
   NS.termWs.send(JSON.stringify({type:'resize',
    cols:Math.max(40,Math.min(200,
     Math.floor(nsEl('termScreen').clientWidth/8)||80)),rows:24}));
 },400);});
// --- Org-chart ---
function nsOrgNode(node){const li=nsH('li');
 const card=nsH('span','org-node'+(node.technical?' tech':'')+(node.active?'':' off'));
 card.append(nsH('b','',(node.avatar?node.avatar+' ':'')+node.name),
  nsH('span','meta',(node.role||'—')+
   (node.technical?' · technikai':'')+
   ' · '+(node.active?nsStr('active','Aktív'):nsStr('inactive','Inaktív'))+
   (node.model?' · '+node.model:'')));
 li.append(card);
 if(node.children&&node.children.length){const ul=nsH('ul','org-tree');
  for(const c of node.children)ul.append(nsOrgNode(c));li.append(ul);}
 return li}
function nsRenderOrg(){const body=nsEl('orgBody');body.textContent='';
 const roots=(NS.a&&NS.a.orgChart)||[];
 if(!roots.length){body.append(nsH('p','note','Nincs ágens adat.'));return}
 const ul=nsH('ul','org-tree');
 for(const r of roots)ul.append(nsOrgNode(r));body.append(ul);}
nsEl('orgRefresh').onclick=()=>nsUiRefresh(false);
// --- Kanban ---
const NS_KCOLS=['todo','in_progress','done'];
function nsRenderKanban(){const body=nsEl('kanbanBody');body.textContent='';
 const board=(NS.a&&NS.a.kanban)||{};
 const labels={todo:nsStr('todo','Teendő'),
  in_progress:nsStr('inProgress','Folyamatban'),done:nsStr('done','Kész')};
 NS_KCOLS.forEach((col,ci)=>{const sec=nsH('div','kanban-col');
  const h=nsH('h3');h.append(nsH('span','',labels[col]),
   nsH('span','',String((board[col]||[]).length)));sec.append(h);
  if(!(board[col]||[]).length)sec.append(nsH('p','note','— üres —'));
  for(const c of board[col]||[]){const card=nsH('div','kcard');
   card.append(nsH('b','','#'+c.id+' '+c.title));
   if(c.description)card.append(nsH('div','meta',c.description));
   card.append(nsH('div','meta',c.agent?'Ágens: '+c.agent:'Nincs ágenshez rendelve'));
   const row=nsH('div','row');
   if(ci>0){const b=nsH('button','','◀');b.type='button';
    b.setAttribute('aria-label','Mozgatás vissza: '+c.title);
    b.onclick=()=>nsKanbanMove(c.id,NS_KCOLS[ci-1]);row.append(b);}
   if(ci<2){const b=nsH('button','','▶');b.type='button';
    b.setAttribute('aria-label','Mozgatás előre: '+c.title);
    b.onclick=()=>nsKanbanMove(c.id,NS_KCOLS[ci+1]);row.append(b);}
   card.append(row);sec.append(card);}
  body.append(sec);});}
async function nsKanbanMove(id,status){nsEl('kErr').textContent='';
 const[r,d]=await post('/api/kanban',{move:{id,status}});
 if(!r.ok){nsEl('kErr').textContent='Hiba: '+(d.error||r.status);return}
 await nsUiRefresh(false);}
nsEl('kAdd').onclick=async()=>{const title=nsEl('kNewTitle').value.trim();
 if(!title){nsEl('kErr').textContent='Kártyacím kell.';return}
 const[r,d]=await post('/api/kanban',
  {create:{title,status:nsEl('kNewStatus').value}});
 if(!r.ok){nsEl('kErr').textContent='Hiba: '+(d.error||r.status);return}
 nsEl('kNewTitle').value='';await nsUiRefresh(false);};
// --- Öndokumentáció ---
async function nsLoadDocs(){try{if(!NS.docs)NS.docs=await nsGet('/api/phase4c/docs');
  nsEl('docsMeta').textContent='Verzió: '+(NS.docs.version||'—')+
   ' · Modul: '+(NS.docs.module||'—')+' · /api/phase4c/docs';
  nsRenderDocs();}catch(e){
  nsEl('docsMeta').textContent='Dokumentáció nem elérhető: '+e.message}}
function nsRenderDocs(){const body=nsEl('docsBody');body.textContent='';
 const fold=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const q=fold(nsEl('docsSearch').value.trim());
 const secs=((NS.docs&&NS.docs.sections)||[]).filter(s=>!q||
  fold(s.title+' '+s.body).includes(q));
 if(!secs.length){body.append(nsH('p','note','Nincs találat.'));return}
 for(const s of secs){const card=nsH('article','doc-card');
  card.append(nsH('h3','',s.title),nsH('p','',s.body));body.append(card);}}
nsEl('docsSearch').addEventListener('input',nsRenderDocs);
// --- Frissítés valós API-ból ---
window.nsUiRefresh=async function(forceWizard){try{
  const[a,w]=await Promise.all([nsGet('/api/phase4a'),nsGet('/api/wizard')]);
  NS.a=a;NS.wiz=w.wizard;NS.lang=a.language||'hu';NS.strings=a.strings||{};
  document.documentElement.lang=NS.lang;
  document.documentElement.dir=((a.localeMeta||{})[NS.lang]||{}).dir||'ltr';
  nsEl('tabWizard').textContent=nsStr('setupWizard','Beállítási varázsló');
  nsEl('tabOrg').textContent=nsStr('orgChart','Szervezeti ábra');
  nsEl('tabKanban').textContent=nsStr('kanban','Kanban');
  nsEl('orgTitle').textContent=nsStr('orgChart','Szervezeti ábra');
  nsTtsLabel();
  const sig=NS.lang+'|'+NS.wiz.stepName+'|'+NS.wiz.done+'|'+NS.wiz.completed.join(',');
  if(forceWizard||sig!==NS.wizSig){NS.wizSig=sig;nsRenderWizard();}
  else nsWizSteps();
  nsRenderOrg();nsRenderKanban();
  if(NS.tab==='terminal')nsTermStatus();
  if(!NS.init){NS.init=true;nsEl('ui5').hidden=false;
   nsTab(NS.wiz.done?'kanban':'wizard');}
 }catch(e){nsEl('wizErr').textContent='Panel adat nem elérhető: '+e.message}};
nsTtsLabel();
`;
