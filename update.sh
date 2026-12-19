#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# NovaSwarm Non-Destructive OTA Updater
# Pulls latest Git changes, backs up state & memory, migrates schema safely,
# rebuilds, and restarts systemd service with automatic rollback on failure.
# ==============================================================================

NOVASWARM_DIR="${NOVASWARM_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}"
SERVICE_NAME="novaswarm"
cd "${NOVASWARM_DIR}"

echo "[1/5] Állapot, titkosított kulcstár és memória biztonsági mentése frissítés előtt..."
mkdir -p backups memory-vault skills rag-docs
chmod 700 backups 2>/dev/null || true
STAMP=$(date -u +"%Y%m%dT%H%M%SZ")
# On re-exec (update.sh changed during pull) the original pre-update
# backup and commit arrive via the environment; re-deriving them after
# the pull would point rollback at the NEW code/state.
BACKUP_FILE="${NOVASWARM_UPDATE_BACKUP_FILE:-backups/pre-update-${STAMP}.tar.gz}"
if [ -z "${NOVASWARM_UPDATE_BACKUP_FILE:-}" ]; then
  tar -czf "${BACKUP_FILE}" --ignore-failed-read .state.json .config.json .secrets.vault.json .secrets.key memory-vault skills rag-docs 2>/dev/null || true
fi
chmod 600 "${BACKUP_FILE}" .secrets.vault.json .secrets.key .state.json 2>/dev/null || true

PREV_COMMIT="${NOVASWARM_UPDATE_PREV_COMMIT:-$(git rev-parse HEAD 2>/dev/null || echo "")}"

rollback_to_prev() {
  echo "↩️ Visszaállítás az előző állapotra (${PREV_COMMIT:-ismeretlen commit})..." >&2
  if [[ "${PREV_COMMIT}" =~ ^[0-9a-f]{7,40}$ ]]; then
    git reset --hard "${PREV_COMMIT}" || true
  fi
  if [ -f "${BACKUP_FILE}" ]; then
    tar -xzf "${BACKUP_FILE}" 2>/dev/null || true
    chmod 600 .secrets.vault.json .secrets.key .state.json .config.json 2>/dev/null || true
  fi
  npm run build >/dev/null 2>&1 || true
}

echo "[2/5] Forráskód frissítése (fast-forward + GPG aláírás ellenőrzés)..."
git fetch origin main --tags 2>/dev/null || git fetch --tags 2>/dev/null || true
SIG_MODE="${NOVASWARM_VERIFY_TAG_SIG:-auto}"
LATEST_TAG=$(git tag -l --sort=-v:refname | head -n 1 || true)
if [ "${SIG_MODE}" = "1" ]; then
  git verify-commit FETCH_HEAD || { echo "HIBA: Az új commit GPG aláírása érvénytelen!"; exit 1; }
elif [ "${SIG_MODE}" = "auto" ] && [ -n "${LATEST_TAG}" ] && git tag -v "${LATEST_TAG}" >/dev/null 2>&1; then
  git verify-commit FETCH_HEAD || { echo "HIBA: Aláírt tárolón az új commit GPG aláírása érvénytelen!"; exit 1; }
elif [ "${SIG_MODE}" != "0" ]; then
  echo "FIGYELEM: Aláíratlan OTA csatorna — nincs ellenőrizhető GPG-aláírt Git tag (NOVASWARM_VERIFY_TAG_SIG=${SIG_MODE})."
fi
git pull --ff-only origin main || git pull --ff-only
# If update.sh itself changed, bash may execute a mix of old/new script; re-exec once.
if [ -z "${NOVASWARM_UPDATE_REEXEC:-}" ] && [ -n "${PREV_COMMIT}" ] && ! git diff --quiet "${PREV_COMMIT}" HEAD -- update.sh 2>/dev/null; then
  echo "Az update.sh frissült, újraindítom az új változattal..."
  NOVASWARM_UPDATE_REEXEC=1 NOVASWARM_UPDATE_PREV_COMMIT="${PREV_COMMIT}" NOVASWARM_UPDATE_BACKUP_FILE="${BACKUP_FILE}" exec bash "${NOVASWARM_DIR}/update.sh"
fi

echo "[3/5] Függőségek és típusellenőrzés..."
RAM_KB=$(grep MemTotal /proc/meminfo 2>/dev/null | awk '{print $2}' || echo 4194304)
if [ "$(( RAM_KB / 1024 ))" -lt 2048 ]; then
  export NODE_OPTIONS="${NODE_OPTIONS:-} --max-old-space-size=640"
fi
if [ -f package-lock.json ]; then
  npm ci --no-audit --no-fund || npm install --no-audit --no-fund
else
  npm install --no-audit --no-fund || npm install --no-audit --no-fund --legacy-peer-deps
fi
TSX_BIN="${NOVASWARM_DIR}/node_modules/.bin/tsx"
if [ ! -x "${TSX_BIN}" ]; then
  echo "HIBA: hiányzik a tsx — futtasd: cd ${NOVASWARM_DIR} && npm ci" >&2
  exit 1
fi

if ! npm run lint || ! npm run build; then
  echo "HIBA: A build vagy a típusellenőrzés sikertelen."
  rollback_to_prev
  exit 1
fi

echo "[4/5] Nem-roncsoló adatmigráció, függő Ollama letöltések és biztonsági ellenőrzés..."
NOVASWARM_DATA_DIR="${NOVASWARM_DIR}" "${TSX_BIN}" -e "
import { getState, migrateStateNonDestructive, updateState } from './server/state/store.ts';
import { pullOllamaModelViaRouter, listInstalledOllamaModelsViaRouter } from './server/providers/router.ts';
async function run() {
  migrateStateNonDestructive();
  const s = getState();
  const pending = s.settings.ollamaPendingPullModels || [];
  if (pending.length > 0) {
    const probe = await listInstalledOllamaModelsViaRouter();
    if (probe.reachable) {
      const done: string[] = [];
      for (const m of pending) {
        if (probe.models.some((x) => x.name === m || x.name.startsWith(m + ':')) || (await pullOllamaModelViaRouter(m)).ok) {
          done.push(m);
        }
      }
      if (done.length > 0) {
        updateState((draft) => {
          draft.settings.ollamaPendingPullModels = (draft.settings.ollamaPendingPullModels || []).filter((x) => !done.includes(x));
        });
      }
    }
  }
  console.log('Migráció kész. Hardverbővítés esetén futtasd: novaswarm ollama-reselect');
}
run().catch((err) => { console.error(err); process.exit(1); });
" || { echo "HIBA: Az adatmigráció sikertelen!" >&2; rollback_to_prev; exit 1; }

chmod 600 .secrets.vault.json .secrets.key .state.json .config.json .login-locks.json 2>/dev/null || true

LOCKDOWN_PRESENT=0
if [ -f /etc/novaswarm/LOCKDOWN ] || [ -f "${HOME}/.novaswarm/LOCKDOWN" ]; then
  LOCKDOWN_PRESENT=1
fi

APP_PORT="${PORT:-}"
if [ -z "${APP_PORT}" ] && [ -f .env ]; then
  APP_PORT=$(grep -E '^PORT=' .env | tail -n 1 | cut -d= -f2- | tr -d '"' | tr -d "'" || true)
fi
APP_PORT="${APP_PORT:-3000}"


EXPECTED_VERSION=$(grep -m1 '"version"' package.json 2>/dev/null | sed -E 's/.*"version"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/' || echo "")

wait_for_healthz() {
  # Healthy means /healthz answers AND reports the version we just
  # installed; a stale process answering with the old version is a
  # failed update, not a success. After a rollback the expected
  # version is re-read from the restored package.json by the caller.
  local expected="${1:-${EXPECTED_VERSION}}"
  local tries=0
  while [ "${tries}" -lt 30 ]; do
    local body
    if body=$(curl -fsS "http://127.0.0.1:${APP_PORT}/healthz" 2>/dev/null); then
      if [ -z "${expected}" ] || printf '%s' "${body}" | grep -q "\"version\"[[:space:]]*:[[:space:]]*\"${expected}\""; then
        return 0
      fi
      echo "FIGYELEM: /healthz válaszol, de nem a várt verzióval (várt: ${expected}, kapott: ${body})" >&2
    fi
    tries=$((tries + 1))
    sleep 2
  done
  return 1
}

echo "[5/5] Szolgáltatás újraindítása..."
if [ "${LOCKDOWN_PRESENT}" -eq 1 ]; then
  echo "FIGYELEM: Vészleállítás (LOCKDOWN) zárfájl aktív! A szolgáltatás zárolva marad a tulajdonosi feloldásig."
elif command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files "${SERVICE_NAME}.service" >/dev/null 2>&1; then
  SUDO=""
  if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then SUDO="sudo"; fi
  $SUDO systemctl restart "${SERVICE_NAME}"
  if wait_for_healthz; then
    echo "✅ /healthz rendben frissítés után (port ${APP_PORT})."
  else
    echo "❌ HIBA: /healthz nem válaszolt a várt verzióval frissítés után (port ${APP_PORT})! Automatikus visszaállítás..." >&2
    rollback_to_prev
    $SUDO systemctl restart "${SERVICE_NAME}" || true
    ROLLED_BACK_VERSION=$(grep -m1 '"version"' package.json 2>/dev/null | sed -E 's/.*"version"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/' || echo "")
    if wait_for_healthz "${ROLLED_BACK_VERSION}"; then
      echo "↩️ Visszaállítás kész: a régi verzió fut, az állapot a frissítés előtti mentésből helyreállt."
    else
      echo "❌ A visszaállítás után sem válaszol a /healthz — kézi beavatkozás kell. Mentés: ${BACKUP_FILE}" >&2
    fi
    exit 1
  fi
else
  echo "FIGYELEM: ${SERVICE_NAME}.service nem található, a szolgáltatás nem indult újra automatikusan!" >&2
fi

echo "NovaSwarm frissítés sikeresen lefutott."

