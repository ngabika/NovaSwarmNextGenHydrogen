#!/usr/bin/env node
// Elérhetőségi kapu: server/src minden ts/tsx fájlja legyen a tsconfig
// include listában vagy importálva elérhető fájlból. Kivétel: css/json.
import fs from "node:fs"; import path from "node:path";
const root=process.cwd();
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const files=[...walk("server"),...walk("src")].filter(f=>/\.tsx?$/.test(f));
const inc=new Set([...JSON.parse(fs.readFileSync("tsconfig.server.json","utf8")).include,...JSON.parse(fs.readFileSync("tsconfig.app.json","utf8")).include]);
const reachable=new Set(inc); let changed=true;
const resolveImp=(from,spec)=>{ if(!spec.startsWith("."))return null; const base=path.normalize(path.join(path.dirname(from),spec)); for(const c of [base,base+".ts",base+".tsx",base.replace(/\.js$/,".ts"),path.join(base,"index.ts")]) if(fs.existsSync(c))return c; return null; };
while(changed){changed=false; for(const f of [...reachable]){ if(!fs.existsSync(f))continue; const s=fs.readFileSync(f,"utf8"); for(const m of s.matchAll(/from\s+["']([^"']+)["']|import\(["']([^"']+)["']\)/g)){const r=resolveImp(f,m[1]||m[2]); if(r&&!reachable.has(r)){reachable.add(r);changed=true;}}}}
const dead=files.filter(f=>!reachable.has(f));
console.log(`reachability: ${files.length} fájl, ${dead.length} elérhetetlen`);
for(const f of dead)console.log("  elérhetetlen:",f);
process.exit(dead.length?1:0);
