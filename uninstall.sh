#!/usr/bin/env bash
# NovaSwarm eltávolító vázlat (spec 5.2): systemd unit leállítás/eltávolítás,
# opcionális végső mentés törlés előtt. Alapból csak kérdez/kiír; tényleges
# rendszer-módosítás csak --apply kapcsolóval, adatot sosem töröl magától.
set -euo pipefail
cd "$(dirname "$0")"
APPLY=0; [ "${1:-}" = "--apply" ] && APPLY=1

read -r -p "Készüljön végső biztonsági mentés a memóriáról/configról? [i/N] " ANS
if [ "$ANS" = "i" ] || [ "$ANS" = "I" ]; then
  STAMP="$(date +%Y%m%d-%H%M%S)"
  tar -czf "novaswarm-vegso-mentes-$STAMP.tar.gz" data config.json memory-vault 2>/dev/null || \
    tar -czf "novaswarm-vegso-mentes-$STAMP.tar.gz" data config.json
  echo "Mentés kész: novaswarm-vegso-mentes-$STAMP.tar.gz"
fi

if [ "$APPLY" = 1 ]; then
  sudo systemctl disable --now novaswarm 2>/dev/null || true
  sudo rm -f /etc/systemd/system/novaswarm.service
  sudo systemctl daemon-reload
  echo "systemd szolgáltatás eltávolítva."
else
  echo "Csak kiírva (--apply kapcsolóval futna):"
  echo "  sudo systemctl disable --now novaswarm"
  echo "  sudo rm -f /etc/systemd/system/novaswarm.service"
fi
read -r -p "Töröljem a build-mappákat (node_modules, dist)? [i/N] " ANS2
if [ "$ANS2" = "i" ] || [ "$ANS2" = "I" ]; then rm -rf node_modules dist; echo "Build-mappák törölve."; fi
echo "Az adat (data/, config.json, memory-vault/) megmaradt; kézzel törölhető."
