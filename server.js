// NovaSwarm 0.8.0 — sima chatbot + Telegram. Semmi más.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { exec } from "node:child_process";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const CONFIG = path.join(DIR, "config.json");
const VERSION = "0.8.0";
const PORT = Number(process.env.PORT || 3000);

// config.json (mode 600): { rootAccess, bedrockKey, bedrockRegion, bedrockModel,
//                           geminiKey, geminiModel, telegramToken, telegramChatId }
let cfg = { rootAccess: false, bedrockRegion: "us-east-1",
  bedrockModel: "us.anthropic.claude-haiku-4-5-20251001-v1:0",
  geminiModel: "gemini-2.5-flash" };
try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(CONFIG, "utf8")) }; } catch {}
function saveCfg() {
  fs.writeFileSync(CONFIG, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  fs.chmodSync(CONFIG, 0o600);
}

const SYSTEM = `Te vagy a NovaSwarm ${VERSION}, Gábor chatbotja. Válaszolj magyarul, tömören és segítőkészen.`;
const TOOL = { name: "run_command",
  description: "Shell-parancs futtatása rootként a Raspberry Pi-n. Csak akkor használd, ha a felhasználó kéri vagy a feladat igényli.",
  inputSchema: { type: "object", properties: { command: { type: "string" } }, required: ["command"] } };

function runCommand(command) {
  return new Promise((resolve) => {
    exec(command, { shell: "/bin/bash", timeout: 60000, maxBuffer: 1024 * 1024,
      env: { ...process.env, HOME: "/root" } },
      (err, stdout, stderr) => resolve(
        `$ ${command}\n[exit ${err?.code ?? 0}]\n${stdout}${stderr}`.slice(0, 8000)));
  });
}
// root kapcsoló: bekapcsolva sudo-val fut a parancs, kikapcsolva eszköz sincs.
const runRoot = (cmd) => runCommand(`sudo -n bash -c ${JSON.stringify(cmd)}`);

// ---- Bedrock (Converse API, bearer kulcs) ----
async function bedrockChat(history) {
  const messages = history.map((m) => ({ role: m.role, content: [{ text: m.text }] }));
  for (let round = 0; round < 8; round++) {
    const body = { system: [{ text: SYSTEM }], messages,
      inferenceConfig: { maxTokens: 2048 } };
    if (cfg.rootAccess) body.toolConfig = { tools: [{ toolSpec: TOOL }] };
    const r = await fetch(
      `https://bedrock-runtime.${cfg.bedrockRegion}.amazonaws.com/model/${encodeURIComponent(cfg.bedrockModel)}/converse`,
      { method: "POST", headers: { "content-type": "application/json",
          authorization: `Bearer ${cfg.bedrockKey}` }, body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Bedrock hiba ${r.status}: ${data.message || ""}`.trim());
    const blocks = data.output?.message?.content || [];
    const toolUse = blocks.find((b) => b.toolUse)?.toolUse;
    if (!toolUse || !cfg.rootAccess)
      return blocks.filter((b) => b.text).map((b) => b.text).join("\n").trim() || "(üres válasz)";
    const result = await runRoot(String(toolUse.input?.command || ""));
    messages.push({ role: "assistant", content: blocks });
    messages.push({ role: "user", content: [{ toolResult: {
      toolUseId: toolUse.toolUseId, content: [{ text: result }] } }] });
  }
  return "Túl sok parancskör, megálltam.";
}

// ---- Gemini (generateContent) ----
async function geminiChat(history) {
  const contents = history.map((m) => ({
    role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.text }] }));
  for (let round = 0; round < 8; round++) {
    const body = { systemInstruction: { parts: [{ text: SYSTEM }] }, contents };
    if (cfg.rootAccess) body.tools = [{ functionDeclarations: [{
      name: TOOL.name, description: TOOL.description,
      parameters: TOOL.inputSchema }] }];
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${cfg.geminiModel}:generateContent`,
      { method: "POST", headers: { "content-type": "application/json",
          "x-goog-api-key": cfg.geminiKey }, body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Gemini hiba ${r.status}: ${data.error?.message || ""}`.trim());
    const parts = data.candidates?.[0]?.content?.parts || [];
    const call = parts.find((p) => p.functionCall)?.functionCall;
    if (!call || !cfg.rootAccess)
      return parts.filter((p) => p.text).map((p) => p.text).join("\n").trim() || "(üres válasz)";
    const result = await runRoot(String(call.args?.command || ""));
    contents.push({ role: "model", parts });
    contents.push({ role: "user", parts: [{ functionResponse: {
      name: call.name, response: { result } } }] });
  }
  return "Túl sok parancskör, megálltam.";
}

async function chat(history, provider) {
  const use = provider || (cfg.bedrockKey ? "bedrock" : "gemini");
  if (use === "bedrock") {
    if (!cfg.bedrockKey) throw new Error("Nincs Bedrock API kulcs megadva a beállításokban.");
    return bedrockChat(history);
  }
  if (!cfg.geminiKey) throw new Error("Nincs Gemini API kulcs megadva a beállításokban.");
  return geminiChat(history);
}

// ---- Telegram (long polling, csak a beállított chat) ----
const tgHistory = [];
async function telegramLoop() {
  if (!cfg.telegramToken) return;
  let offset = 0;
  for (;;) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${cfg.telegramToken}/getUpdates?timeout=50&offset=${offset}`);
      const data = await r.json();
      for (const u of data.result || []) {
        offset = u.update_id + 1;
        const msg = u.message;
        if (!msg?.text) continue;
        if (cfg.telegramChatId && String(msg.chat.id) !== String(cfg.telegramChatId)) continue;
        tgHistory.push({ role: "user", text: msg.text });
        let reply;
        try { reply = await chat(tgHistory.slice(-20)); }
        catch (e) { reply = `Hiba: ${e.message}`; }
        tgHistory.push({ role: "assistant", text: reply });
        await fetch(`https://api.telegram.org/bot${cfg.telegramToken}/sendMessage`, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id: msg.chat.id, text: reply.slice(0, 4000) }) });
      }
    } catch { await new Promise((res) => setTimeout(res, 5000)); }
  }
}

// ---- Web felület ----
const PAGE = `<!doctype html><html lang="hu"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>NovaSwarm</title><style>
body{font-family:system-ui,sans-serif;margin:0;background:#111;color:#eee;display:flex;flex-direction:column;height:100dvh}
header{padding:10px 14px;background:#1c1c1c;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
#rootBadge{font-weight:700;padding:2px 10px;border-radius:99px;background:#234d2a}
#rootBadge.on{background:#7a1f1f}
#log{flex:1;overflow:auto;padding:14px;white-space:pre-wrap}
.me{color:#9cf}.bot{color:#eee} .msg{margin:0 0 12px}
form{display:flex;gap:8px;padding:10px;background:#1c1c1c}
input,select,button{font-size:16px;padding:9px;border-radius:8px;border:1px solid #444;background:#222;color:#eee}
#text{flex:1} details{padding:10px 14px;background:#181818}
details label{display:block;margin:8px 0}
</style></head><body>
<header><b>NovaSwarm ${VERSION}</b>
<span id="rootBadge">ROOT: KI</span>
<select id="provider"><option value="bedrock">Bedrock</option><option value="gemini">Gemini</option></select>
</header>
<details><summary>Beállítások</summary>
<label><input type="checkbox" id="rootAccess"> Teljes root hozzáférés</label>
<label>Bedrock API kulcs <input type="password" id="bedrockKey" placeholder="megadva / üres"></label>
<label>Gemini API kulcs <input type="password" id="geminiKey" placeholder="megadva / üres"></label>
<button id="save" type="button">Mentés</button> <span id="saved"></span>
</details>
<div id="log"></div>
<form id="f"><input id="text" autocomplete="off" placeholder="Írj üzenetet…"><button>Küldés</button></form>
<script>
const log=document.getElementById('log'),history=[];
function add(cls,text){const d=document.createElement('div');d.className='msg '+cls;d.textContent=text;log.append(d);log.scrollTop=log.scrollHeight;return d}
async function loadSettings(){const s=await(await fetch('/api/settings')).json();
 document.getElementById('rootAccess').checked=s.rootAccess;
 const b=document.getElementById('rootBadge');b.textContent='ROOT: '+(s.rootAccess?'BE':'KI');b.className=s.rootAccess?'on':'';
 document.getElementById('bedrockKey').placeholder=s.hasBedrockKey?'megadva (új kulcs felülírja)':'nincs megadva';
 document.getElementById('geminiKey').placeholder=s.hasGeminiKey?'megadva (új kulcs felülírja)':'nincs megadva';}
document.getElementById('save').onclick=async()=>{
 const body={rootAccess:document.getElementById('rootAccess').checked};
 const bk=document.getElementById('bedrockKey').value.trim(); if(bk)body.bedrockKey=bk;
 const gk=document.getElementById('geminiKey').value.trim(); if(gk)body.geminiKey=gk;
 await fetch('/api/settings',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 document.getElementById('bedrockKey').value='';document.getElementById('geminiKey').value='';
 document.getElementById('saved').textContent='Mentve :)';loadSettings();};
document.getElementById('f').onsubmit=async(e)=>{e.preventDefault();
 const t=document.getElementById('text'),text=t.value.trim();if(!text)return;t.value='';
 add('me','Te: '+text);history.push({role:'user',text});
 const wait=add('bot','NovaSwarm: …');
 try{const r=await fetch('/api/chat',{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({history:history.slice(-20),provider:document.getElementById('provider').value})});
  const d=await r.json();const reply=d.reply||('Hiba: '+(d.error||r.status));
  wait.textContent='NovaSwarm: '+reply;history.push({role:'assistant',text:reply});}
 catch(err){wait.textContent='Hiba: '+err.message}};
loadSettings();
</script></body></html>`;

function sendJson(res, code, obj) {
  res.writeHead(code, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}
const server = http.createServer(async (req, res) => {
  try {
    if (req.url === "/" && req.method === "GET") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(PAGE);
    }
    if (req.url === "/healthz")
      return sendJson(res, 200, { ok: true, service: "novaswarm", version: VERSION, port: PORT });
    if (req.url === "/api/settings" && req.method === "GET")
      return sendJson(res, 200, { rootAccess: !!cfg.rootAccess,
        hasBedrockKey: !!cfg.bedrockKey, hasGeminiKey: !!cfg.geminiKey });
    let body = "";
    for await (const chunk of req) { body += chunk; if (body.length > 1e6) throw new Error("túl nagy kérés"); }
    const data = body ? JSON.parse(body) : {};
    if (req.url === "/api/settings" && req.method === "POST") {
      if (typeof data.rootAccess === "boolean") cfg.rootAccess = data.rootAccess;
      if (data.bedrockKey) cfg.bedrockKey = String(data.bedrockKey).trim();
      if (data.geminiKey) cfg.geminiKey = String(data.geminiKey).trim();
      saveCfg();
      return sendJson(res, 200, { ok: true, rootAccess: !!cfg.rootAccess,
        hasBedrockKey: !!cfg.bedrockKey, hasGeminiKey: !!cfg.geminiKey });
    }
    if (req.url === "/api/chat" && req.method === "POST") {
      const history = (data.history || []).filter((m) => m?.text)
        .map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", text: String(m.text) }));
      if (!history.length) return sendJson(res, 400, { error: "üres üzenet" });
      return sendJson(res, 200, { reply: await chat(history, data.provider) });
    }
    sendJson(res, 404, { error: "nincs ilyen oldal" });
  } catch (e) { sendJson(res, 500, { error: e.message }); }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => console.log(`NovaSwarm ${VERSION} http://0.0.0.0:${PORT} root=${cfg.rootAccess ? "BE" : "KI"}`));
  telegramLoop();
}
export { chat, cfg, VERSION };
