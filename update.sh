#!/usr/bin/env bash
# NovaSwarm frissítő vázlat (spec 5.2/18.2): git-alapú, adatmegőrző.
# SOHA nem törli a tanult memóriát, skilleket, MCP-konfigot (data/, config.json,
# memory-vault/ érintetlen); csak forráskód frissül, teszt után.
set -euo pipefail
cd "$(dirname "$0")"

[ -d .git ] || { echo "HIBA: nem git repo, OTA frissítés nem lehetséges"; exit 1; }
echo "Aktuális verzió: $(node -p "require('./package.json').version" 2>/dev/null || echo ismeretlen)"

# Snapshot módosítás/frissítés előtt (rollback pont).
if [ -n "$(git status --porcelain)" ]; then
  git add -A && git commit -m "update: snapshot frissítés előtt" || true
fi
BEFORE="$(git rev-parse HEAD)"
git pull --ff-only
echo "Új verzió: $(node -p "require('./package.json').version" 2>/dev/null || echo ismeretlen)"

# Nem-roncsoló migráció: új mezőket a server induláskor ad hozzá meglévő
# adatok törlése nélkül (CREATE TABLE IF NOT EXISTS / cfg alapértékek).
npm ci --foreground-scripts
npm rebuild node-pty --foreground-scripts
if ! npm test; then
  echo "TESZT HIBA: rollback a frissítés előtti állapotra ($BEFORE)"
  git reset --hard "$BEFORE"
  exit 1
fi
echo "Frissítés kész, tesztek zöldek. Adat/config/memory-vault érintetlen."
command -v systemctl >/dev/null && echo "Újraindítás: sudo systemctl restart novaswarm"
