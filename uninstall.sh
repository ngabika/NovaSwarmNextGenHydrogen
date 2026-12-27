#!/usr/bin/env bash
# NovaSwarm eltávolító vázlat (spec 5.2): systemd unit leállítás/eltávolítás,
# opcionális végső mentés törlés előtt. Alapból csak kérdez/kiír; tényleges
# rendszer-módosítás csak --apply kapcsolóval, adatot sosem töröl magától.
set -euo pipefail
cd "$(dirname "$0")"
APPLY=0
for arg in "$@"; do
  case "$arg" in
    --apply) APPLY=1 ;;
    *) echo "HIBA: ismeretlen kapcsoló: $arg (használat: uninstall.sh [--apply])"; exit 2 ;;
  esac
done
# Nem interaktív stdin (EOF) esetén a read hibakóddal lép ki, set -e
# mellett az egész script meghalt még --apply előtt is.
ask() {
  local prompt="$1" ans=""
  read -r -p "$prompt" ans || ans=""
  [ "$ans" = "i" ] || [ "$ans" = "I" ] || [ "$ans" = "igen" ] || [ "$ans" = "y" ]
}

if ask "Készüljön végső biztonsági mentés a memóriáról/configról? [i/N] "; then
  STAMP="$(date +%Y%m%d-%H%M%S)"
  BACKUP="novaswarm-vegso-mentes-$STAMP.tar.gz"
  # Csak létező utakat csomagolunk, tmp fájlba, 600 joggal: a korábbi
  # tar részleges archívumot hagyott hátra és umask joggal (titkok!).
  ITEMS=()
  for item in data config.json memory-vault; do
    [ -e "$item" ] && ITEMS+=("$item")
  done
  if [ "${#ITEMS[@]}" -eq 0 ]; then
    echo "Nincs menthető adat (data/, config.json, memory-vault/ hiányzik)."
  else
    (umask 077; tar -czf "$BACKUP.tmp" "${ITEMS[@]}")
    chmod 600 "$BACKUP.tmp"
    mv "$BACKUP.tmp" "$BACKUP"
    echo "Mentés kész: $BACKUP"
  fi
fi

if [ "$APPLY" = 1 ]; then
  if command -v systemctl >/dev/null; then
    sudo systemctl disable --now novaswarm 2>/dev/null || true
    sudo rm -f /etc/systemd/system/novaswarm.service
    sudo systemctl daemon-reload || true
    echo "systemd szolgáltatás eltávolítva."
  else
    echo "FIGYELEM: systemctl nincs, systemd unit nem lett eltávolítva."
  fi
else
  echo "Csak kiírva (--apply kapcsolóval futna):"
  echo "  sudo systemctl disable --now novaswarm"
  echo "  sudo rm -f /etc/systemd/system/novaswarm.service"
fi
if ask "Töröljem a build-mappákat (node_modules, dist)? [i/N] "; then
  rm -rf node_modules dist; echo "Build-mappák törölve."
fi
echo "Az adat (data/, config.json, memory-vault/) megmaradt; kézzel törölhető."
