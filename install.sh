#!/usr/bin/env bash
# NovaSwarm telepítő vázlat (spec 5.1): függőség-ellenőrzés, hardver-alapú
# Ollama-modell ajánlás, systemd unit kiírása. Alapból NEM telepít csomagot
# és NEM ír rendszerfájlt: azt csak --apply kapcsolóval, explicit kérésre.
set -euo pipefail
cd "$(dirname "$0")"
APPLY=0; [ "${1:-}" = "--apply" ] && APPLY=1

command -v node >/dev/null || { echo "HIBA: Node.js 22+ kell"; exit 1; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 22 ] || { echo "HIBA: Node $NODE_MAJOR van, 22+ kell"; exit 1; }
command -v git >/dev/null || echo "FIGYELEM: git nincs (önmódosítás/rollback nem működik)"

CORES="$(nproc 2>/dev/null || echo 1)"
RAM_GB="$(awk '/MemTotal/ {printf "%d", $2/1048576}' /proc/meminfo 2>/dev/null || echo 0)"
echo "Hardver: ${CORES} mag, ${RAM_GB} GB RAM"
if [ "$RAM_GB" -ge 16 ]; then MODEL="llama3.1:8b";
elif [ "$RAM_GB" -ge 8 ]; then MODEL="llama3.2:3b";
else MODEL="llama3.2:1b"; fi
echo "Ajánlott lokális Ollama modell: $MODEL (telepítés: ollama pull $MODEL)"

mkdir -p data memory-vault
chmod 700 data
[ -f .gitignore ] || printf 'data/\nconfig.json\n.env\nmemory-vault/\nnode_modules/\n' > .gitignore

UNIT="[Unit]
Description=NovaSwarm
After=network-online.target
[Service]
WorkingDirectory=$PWD
ExecStart=$(command -v node) server.js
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
echo "Indítás kézzel: node server.js  ->  http://localhost:3000"
echo "További beállítás (kulcsok, Telegram, első ágens): böngészős Setup Wizard."
