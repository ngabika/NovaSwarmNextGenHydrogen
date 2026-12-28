#!/usr/bin/env bash
# NovaSwarm 0.9.5 backend telepítő (spec 5.1): függőség-ellenőrzés,
# hardver-alapú Ollama-modell ajánlás, npm ci + build, systemd unit.
# Alapból NEM telepít rendszer-csomagot és NEM ír rendszerfájlt:
# azt csak --apply kapcsolóval, explicit kérésre.
set -euo pipefail
cd "$(dirname "$0")"
APPLY=0; CHECK=0; OPEN=0; YES=0; NO_PASSWORD=0
for arg in "$@"; do
  case "$arg" in
    --apply) APPLY=1 ;;
    --check) CHECK=1 ;;
    --open) OPEN=1 ;;
    --yes|--non-interactive) YES=1; APPLY=1 ;;
    --no-password|--password|--generate-password|--with-root-access)
      echo "HIBA: $arg kapcsoló nem támogatott ebben a verzióban (jelszó nélküli mód nincs; első jelszó setup-kóddal állítható be)"; exit 2 ;;
    # Elgépelt kapcsoló ne fusson némán dry-run-ként (vagy fordítva).
    *) echo "HIBA: ismeretlen kapcsoló: $arg (használat: install.sh [--check] [--apply] [--open])"; exit 2 ;;
  esac
done

command -v node >/dev/null || { echo "HIBA: Node.js 22+ kell"; exit 1; }
command -v npm >/dev/null || { echo "HIBA: npm kell (Node.js mellé települ)"; exit 1; }
if [ "$APPLY" = 1 ]; then
  command -v sudo >/dev/null || { echo "HIBA: --apply-hoz sudo kell"; exit 1; }
  command -v systemctl >/dev/null || { echo "HIBA: --apply-hoz systemctl kell"; exit 1; }
fi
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
# MB-ban mérünk: a "6 GB"-os gép MemTotal-ja ~5,7 GB, egész GB-ra vágva
# kisebb modellt ajánlottunk volna a kelleténél.
RAM_MB="$(awk '/MemTotal/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo 0)"
case "$RAM_MB" in ''|*[!0-9]*) RAM_MB=0 ;; esac
echo "Hardver: ${CORES} mag, $((RAM_MB / 1024)) GB RAM"
# 2 GB RAM (Pi 4): max 1-1,5B Q4 modell fér el kényelmesen.
if [ "$RAM_MB" -ge 22000 ]; then MODEL="qwen2.5:14b";
elif [ "$RAM_MB" -ge 11000 ]; then MODEL="llama3.1:8b";
elif [ "$RAM_MB" -ge 5500 ]; then MODEL="llama3.2:3b";
else MODEL="llama3.2:1b"; fi
echo "Ajánlott lokális Ollama modell: $MODEL (telepítés: ollama pull $MODEL)"
if [ "$CHECK" = 1 ]; then
  echo "Ellenőrzés kész: semmit nem telepítettem és nem módosítottam."
  echo "Telepítés: ./install.sh --apply --open"
  exit 0
fi

mkdir -p data memory-vault public
chmod 700 data memory-vault
# Meglévő .gitignore-ból is pótoljuk a titok-mintákat, különben a
# config/vault véletlenül commitolható lenne.
touch .gitignore
for pat in 'data/' 'config.json' '.env' 'memory-vault/' 'node_modules/' 'dist/'; do
  grep -qxF "$pat" .gitignore || printf '%s\n' "$pat" >> .gitignore
done

# Függőségek + TypeScript build. A node-pty install scriptjét explicit
# engedélyezzük/futtatjuk (npm allowScripts figyelmeztetés elkerülésére
# és hogy a natív modul biztosan leforduljon a célgépen).
npm ci --foreground-scripts
npm rebuild node-pty --foreground-scripts
npm run build

# USER cronból/konténerből hiányozhat (set -u miatt az egész telepítés
# a build után omlott össze); szóköz/% a path-ban systemd-escape-et kér.
RUN_USER="${USER:-$(id -un)}"
sd_escape() { printf '%s' "$1" | sed 's/%/%%/g; s/\\/\\\\/g; s/"/\\"/g'; }
UNIT="[Unit]
Description=NovaSwarm
After=network-online.target
Wants=network-online.target
[Service]
WorkingDirectory=\"$(sd_escape "$PWD")\"
RequiresMountsFor=\"$(sd_escape "$PWD")\"
ExecStartPre=/usr/bin/test -f \"$(sd_escape "$PWD")/dist/server/index.js\"
ExecStart=\"$(sd_escape "$(command -v node)")\" dist/server/index.js
Environment=NODE_ENV=production
Environment=PORT=3000
Restart=always
RestartSec=5
StartLimitIntervalSec=0
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectKernelTunables=true
ProtectControlGroups=true
LockPersonality=true
RestrictRealtime=true
SystemCallArchitectures=native
User=$RUN_USER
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
if [ "$APPLY" = 1 ]; then sudo ln -sf "$PWD/scripts/novaswarm-cli.mjs" /usr/local/bin/novaswarm 2>/dev/null || true; fi
echo "Első jelszó: setup-kód a szerver konzolján és data/.setup-code fájlban (0600, 15 perc)."
echo "CLI: novaswarm status | set-password | doctor"
echo "Indítás kézzel: npm start  ->  http://localhost:3000"
echo "További beállítás (kulcsok, Telegram, első ágens): böngészős Setup Wizard."
if [ "$OPEN" = 1 ]; then
  if command -v xdg-open >/dev/null; then xdg-open "http://localhost:3000" >/dev/null 2>&1 || true;
  elif command -v open >/dev/null; then open "http://localhost:3000" || true;
  else echo "Böngészőnyitó nem található, nyisd meg kézzel: http://localhost:3000"; fi
fi
