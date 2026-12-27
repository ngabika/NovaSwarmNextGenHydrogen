#!/usr/bin/env bash
# NovaSwarm frissítő (spec 5.2/18.2): git-alapú, adatmegőrző.
# SOHA nem törli a tanult memóriát, skilleket, MCP-konfigot (data/, config.json,
# memory-vault/ érintetlen); csak forráskód frissül, teszt után.
set -euo pipefail
cd "$(dirname "$0")"

for arg in "$@"; do
  echo "HIBA: ismeretlen kapcsoló: $arg (használat: update.sh)"
  exit 2
done

[ -d .git ] || { echo "HIBA: nem git repo, OTA frissítés nem lehetséges"; exit 1; }
command -v node >/dev/null || { echo "HIBA: Node.js 22+ kell"; exit 1; }
command -v npm >/dev/null || { echo "HIBA: npm kell"; exit 1; }
# Leválasztott HEAD-en a pull nem tud hova frissíteni.
git symbolic-ref -q HEAD >/dev/null || {
  echo "HIBA: leválasztott HEAD (detached), előbb válts ágra"
  exit 1
}
echo "Aktuális verzió: $(node -p "require('./package.json').version" 2>/dev/null || echo ismeretlen)"

BEFORE="$(git rev-parse HEAD)"
# Helyi módosítások félretétele stash-be, az adat/titok utak KIZÁRÁSÁVAL.
# Korábban `git add -A` + snapshot commit készült: az a data/-t,
# config.json-t és memory-vault/-ot is becommitolta (titokszivárgás),
# és a helyi commit miatt a `git pull --ff-only` mindig elhasalt.
EXCLUDES=(
  ':(exclude)data' ':(exclude)config.json' ':(exclude).env'
  ':(exclude)memory-vault' ':(exclude)node_modules' ':(exclude)dist'
)
STASHED=0
restore_stash() {
  if [ "$STASHED" = 1 ]; then
    if git stash pop; then
      STASHED=0
    else
      echo "FIGYELEM: a helyi módosítások visszaállítása ütközött;"
      echo "a stash megmaradt (git stash list), kézzel oldd fel."
    fi
  fi
}
if [ -n "$(git status --porcelain -- . "${EXCLUDES[@]}")" ]; then
  git stash push --include-untracked \
    -m "update: helyi módosítások frissítés előtt" -- . "${EXCLUDES[@]}"
  STASHED=1
fi

if ! git pull --ff-only; then
  echo "HIBA: git pull nem sikerült, helyi módosítások visszaállítva."
  restore_stash
  exit 1
fi
echo "Új verzió: $(node -p "require('./package.json').version" 2>/dev/null || echo ismeretlen)"

# Nem-roncsoló migráció: új mezőket a server induláskor ad hozzá meglévő
# adatok törlése nélkül (CREATE TABLE IF NOT EXISTS / cfg alapértékek).
# Bármely lépés hibájánál rollback: forrás ÉS build is visszaáll, különben
# régi forrás futna új dist-tel (vagy fordítva). A frontend build is része
# a frissítésnek: korábban csak a szerver fordult újra (npm test), a
# WebUI dist elavult maradt.
if ! npm ci --foreground-scripts \
  || ! npm rebuild node-pty --foreground-scripts \
  || ! npm test \
  || ! npm run build; then
  echo "HIBA: rollback a frissítés előtti állapotra ($BEFORE)"
  git reset --hard "$BEFORE"
  npm ci --foreground-scripts || true
  npm rebuild node-pty --foreground-scripts || true
  npm run build || true
  restore_stash
  exit 1
fi
restore_stash
echo "Frissítés kész, tesztek zöldek. Adat/config/memory-vault érintetlen."
command -v systemctl >/dev/null && echo "Újraindítás: sudo systemctl restart novaswarm"
