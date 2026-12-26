#!/usr/bin/env bash
# NovaSwarm 0.9.5 backend telepítő (spec 5.1): függőség-ellenőrzés,
# hardver-alapú Ollama-modell ajánlás, npm ci + build, systemd unit.
# Alapból NEM telepít rendszer-csomagot és NEM ír rendszerfájlt:
# azt csak --apply kapcsolóval, explicit kérésre.
set -euo pipefail
cd "$(dirname "$0")"
APPLY=0; [ "${1:-}" = "--apply" ] && APPLY=1

command -v node >/dev/null || { echo "HIBA: Node.js 22+ kell"; exit 1; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 22 ] || { echo "HIBA: Node $NODE_MAJOR van, 22+ kell"; exit 1; }
command -v git >/dev/null || echo "FIGYELEM: git nincs (önmódosítás/rollback nem működik)"
# node-pty natív modul: arm64-en (pl. Raspberry Pi) nincs prebuild,
# helyben fordul (~25 s Pi 4-en) — build-eszközök kellenek hozzá.
for tool in python3 make g++; do
  command -v "$tool" >/dev/null || \
    echo "FIGYELEM: $tool nincs — node-pty fordításához kell (apt: build-essential python3)"
done

CORES="$(nproc 2>/dev/null || echo 1)"
RAM_GB="$(awk '/MemTotal/ {printf "%d", $2/1048576}' /proc/meminfo 2>/dev/null || echo 0)"
echo "Hardver: ${CORES} mag, ${RAM_GB} GB RAM"
# 2 GB RAM (Pi 4): max 1-1,5B Q4 modell fér el kényelmesen.
if [ "$RAM_GB" -ge 24 ]; then MODEL="qwen2.5:14b";
elif [ "$RAM_GB" -ge 12 ]; then MODEL="llama3.1:8b";
elif [ "$RAM_GB" -ge 6 ]; then MODEL="llama3.2:3b";
else MODEL="llama3.2:1b"; fi
echo "Ajánlott lokális Ollama modell: $MODEL (telepítés: ollama pull $MODEL)"

mkdir -p data memory-vault public
chmod 700 data
[ -f .gitignore ] || printf 'data/\nconfig.json\n.env\nmemory-vault/\nnode_modules/\ndist/\n' > .gitignore

# Függőségek + TypeScript build. A node-pty install scriptjét explicit
# engedélyezzük/futtatjuk (npm allowScripts figyelmeztetés elkerülésére
# és hogy a natív modul biztosan leforduljon a célgépen).
npm ci --foreground-scripts
npm rebuild node-pty --foreground-scripts
npm run build

UNIT="[Unit]
Description=NovaSwarm
After=network-online.target
[Service]
WorkingDirectory=$PWD
ExecStart=$(command -v node) dist/server/index.js
Restart=on-failure
User=$USER
[Install]
WantedBy=multi-user.target"
if [ "$APPLY" = 1 ]; then
  echo "$UNIT" | sudo tee /etc/systemd/system/novaswarm.service >/dev/null
  sudo systemctl daemon-reload && sudo systemctl enable --now novaswarm
  echo "systemd szolgáltatás engedélyezve és elindítva."
else
  echo "--- systemd unit (csak kiírva, --apply kapcsolóval települ) ---"
  echo "$UNIT"
fi
echo "Indítás kézzel: npm start  ->  http://localhost:3000"
echo "További beállítás (kulcsok, Telegram, első ágens): böngészős Setup Wizard."
