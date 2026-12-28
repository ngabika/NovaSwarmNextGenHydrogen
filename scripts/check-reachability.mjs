#!/usr/bin/env node
// Elérhetőségi kapu: server/src minden ts/tsx fájlja legyen a tsconfig
// include listában vagy importálva elérhető fájlból. Kivétel: css/json.
// 0.9.39: a GitHubon maradt, snapshot-push-sal nem törölhető pre-rewrite
// holt kód explicit allowlistben van (scripts/reachability-legacy.json,
// shrink-only). A kapu minden NEM listázott elérhetetlen fájlra bukik,
// így új holt kód nem kerülhet be, a régi maradvány viszont nem töri a CI-t.
import fs from "node:fs"; import path from "node:path";
const root=process.env.REACH_ROOT||process.cwd();
const allowPath=process.env.REACH_ALLOWLIST||path.join(root,"scripts/reachability-legacy.json");
const allow=fs.existsSync(allowPath)?JSON.parse(fs.readFileSync(allowPath,"utf8")):{legacy_dirs:[],legacy_files:[]};
const legacyDirs=allow.legacy_dirs||[]; const legacyFiles=new Set(allow.legacy_files||[]);
const isLegacy=f=>legacyFiles.has(f)||legacyDirs.some(d=>f.startsWith(d));
process.chdir(root);
const walk=d=>fs.existsSync(d)?fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]):[];
const files=[...walk("server"),...walk("src")].filter(f=>/\.tsx?$/.test(f));
const inc=new Set([...JSON.parse(fs.readFileSync("tsconfig.server.json","utf8")).include,...JSON.parse(fs.readFileSync("tsconfig.app.json","utf8")).include]);
const reachable=new Set(inc); let changed=true;
const resolveImp=(from,spec)=>{ if(!spec.startsWith("."))return null; const base=path.normalize(path.join(path.dirname(from),spec)); for(const c of [base,base+".ts",base+".tsx",base.replace(/\.js$/,".ts"),path.join(base,"index.ts")]) if(fs.existsSync(c)&&fs.statSync(c).isFile())return c; return null; };
while(changed){changed=false; for(const f of [...reachable]){ if(!fs.existsSync(f))continue; const s=fs.readFileSync(f,"utf8"); for(const m of s.matchAll(/from\s+["']([^"']+)["']|import\(["']([^"']+)["']\)/g)){const r=resolveImp(f,m[1]||m[2]); if(r&&!reachable.has(r)){reachable.add(r);changed=true;}}}}
const dead=files.filter(f=>!reachable.has(f));
const legacy=dead.filter(isLegacy); const fresh=dead.filter(f=>!isLegacy(f));
console.log(`reachability: ${files.length} fájl, ${fresh.length} új elérhetetlen, ${legacy.length} legacy (allowlist)`);
for(const f of fresh)console.log("  elérhetetlen:",f);
process.exit(fresh.length?1:0);
