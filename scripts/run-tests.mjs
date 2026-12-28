// CI diagnosztika: tesztbukáskor a hibás tesztek nevét GitHub
// annotációként is kiírja, hogy a log nélkül is látszódjon az ok.
import { spawn } from "node:child_process";

const files = process.argv.slice(2);
const child = spawn(
  process.execPath,
  ["--test", "--test-concurrency=1", ...files],
  { stdio: ["inherit", "pipe", "pipe"], env: { ...process.env,
    NOVASWARM_ALLOW_SETUP_WITHOUT_CODE:
      process.env.NOVASWARM_ALLOW_SETUP_WITHOUT_CODE ?? "1" } },
);
let out = "";
child.stdout.on("data", (d) => {
  out += d;
  process.stdout.write(d);
});
child.stderr.on("data", (d) => {
  out += d;
  process.stderr.write(d);
});
child.on("close", (code) => {
  if (code !== 0) {
    const lines = out.split("\n");
    const bad = [];
    for (let i = 0; i < lines.length; i++) {
      if (/^not ok /.test(lines[i]) || /failureType/.test(lines[i])) {
        bad.push(lines.slice(i, i + 12).join(" | "));
      }
    }
    const msg = (bad.join(" ;; ") || out.slice(-3000))
      .replace(/%/g, "%25")
      .replace(/\r/g, "%0D")
      .replace(/\n/g, "%0A")
      .slice(0, 6000);
    console.log(`::error title=CI test failure::${msg}`);
  }
  process.exit(code ?? 1);
});
