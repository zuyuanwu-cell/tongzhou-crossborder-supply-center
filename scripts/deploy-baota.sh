#!/usr/bin/env bash

set -Eeuo pipefail

PROJECT_DIR="${DEPLOY_PROJECT_DIR:-/www/wwwroot/gyl.tongzhoukuajing.com}"
BACKUP_BASE="${DEPLOY_BACKUP_BASE:-/www/backup/tongzhou-supply}"
HEALTH_URL="${DEPLOY_HEALTH_URL:-http://127.0.0.1:8787/api/health}"
EXTERNAL_URL="${DEPLOY_EXTERNAL_URL:-https://gyl.tongzhoukuajing.com}"
HEALTH_ATTEMPTS="${DEPLOY_HEALTH_ATTEMPTS:-90}"
HEALTH_INTERVAL_SECONDS="${DEPLOY_HEALTH_INTERVAL_SECONDS:-2}"
PM2_APP="${DEPLOY_PM2_APP:-tongzhou-supply-api}"
PM2_RESTORE_APP="${DEPLOY_PM2_RESTORE_APP:-tongzhou-system-restore}"
DEPLOY_COMPONENT="${DEPLOY_COMPONENT:-auto}"
UI_SMOKE_COMMAND="${DEPLOY_UI_SMOKE_COMMAND:-}"
FRONTEND_CONTRACT="${DEPLOY_FRONTEND_CONTRACT:-config/production-ui-contract.json}"

if [[ ! -d "$PROJECT_DIR/.git" ]]; then
  echo "[deploy] project git directory not found: $PROJECT_DIR" >&2
  exit 20
fi

if ! [[ "$HEALTH_ATTEMPTS" =~ ^[1-9][0-9]*$ ]] || ! [[ "$HEALTH_INTERVAL_SECONDS" =~ ^[1-9][0-9]*$ ]]; then
  echo "[deploy] health attempts and interval must be positive integers" >&2
  exit 27
fi

cd "$PROJECT_DIR"

if ! git diff --quiet || ! git diff --cached --quiet; then
  echo "[deploy] refused: production has tracked source changes; reconcile them into Git first" >&2
  git status --short >&2
  exit 22
fi

UNTRACKED_RELEASE_FILES="$(git -c core.quotePath=false ls-files --others --exclude-standard -- \
  'src/**' 'server/**' 'scripts/**' 'collaboration/**' 'config/**' 'public/**' \
  '*.ts' '*.tsx' '*.js' '*.mjs' '*.cjs' 'package.json' 'package-lock.json' \
  | grep -Ev '^(\.codex-builds/|\.codex-rollbacks/|\.release-[^/]+/|dist([.-][^/]+)?/)' || true)"
if [[ -n "$UNTRACKED_RELEASE_FILES" ]]; then
  echo "[deploy] refused: production has untracked release source files" >&2
  printf '%s\n' "$UNTRACKED_RELEASE_FILES" >&2
  exit 23
fi

BEFORE_COMMIT="$(git rev-parse HEAD)"
# The original dist and a verified candidate must reside on the same filesystem.
VERIFIED_STAGE="${DEPLOY_VERIFIED_STAGE:-}"
if [[ -z "${DEPLOY_TARGET_COMMIT:-}" ]]; then
  git fetch origin main
  DEPLOY_TARGET_COMMIT="$(git rev-parse FETCH_HEAD)"
fi

if ! git cat-file -e "${DEPLOY_TARGET_COMMIT}^{commit}" 2>/dev/null; then
  echo "[deploy] target commit is unavailable: $DEPLOY_TARGET_COMMIT" >&2
  exit 21
fi

git merge-base --is-ancestor "$BEFORE_COMMIT" "$DEPLOY_TARGET_COMMIT"
if [[ -n "$VERIFIED_STAGE" ]]; then
  [[ ( "$DEPLOY_COMPONENT" == full || "$DEPLOY_COMPONENT" == frontend ) && -d "$VERIFIED_STAGE/tree/.git" ]]
  [[ "$(cd "$VERIFIED_STAGE/tree" && git rev-parse HEAD)" == "$DEPLOY_TARGET_COMMIT" ]]
  [[ -z "$(cd "$VERIFIED_STAGE/tree" && git status --porcelain)" ]]
  git diff --exit-code "$BEFORE_COMMIT" "$DEPLOY_TARGET_COMMIT" -- package.json package-lock.json
  test -s "$VERIFIED_STAGE/preview-manifest.json"
  grep -Fxq "$DEPLOY_TARGET_COMMIT" "$VERIFIED_STAGE/dom-verified"
fi

FRONTEND_PATHS=(
  'config/feedback-files.json'
  'src/**'
  'public/**'
  'index.html'
  'vite.config.ts'
  'tsconfig.json'
  'tsconfig.node.json'
  'package.json'
  'package-lock.json'
)
FRONTEND_DIFF="$(git diff --name-only "$BEFORE_COMMIT" "$DEPLOY_TARGET_COMMIT" -- "${FRONTEND_PATHS[@]}")"
BUILD_FRONTEND=0
case "$DEPLOY_COMPONENT" in
  auto)
    [[ -n "$FRONTEND_DIFF" ]] && BUILD_FRONTEND=1
    ;;
  backend)
    if [[ -n "$FRONTEND_DIFF" ]]; then
      echo "[deploy] refused: backend-only release contains frontend changes:" >&2
      printf '%s\n' "$FRONTEND_DIFF" >&2
      exit 24
    fi
    ;;
  frontend)
    # Never advance server code or change runtime dependencies without a restart.
    CHANGED_PATHS="$(git diff --no-renames --name-only "$BEFORE_COMMIT" "$DEPLOY_TARGET_COMMIT")"
    while IFS= read -r file; do
      case "$file" in
        src/*|public/*|config/release-notes.json|index.html|vite.config.ts|tsconfig.json|tsconfig.node.json|scripts/deploy-baota.sh|"") ;;
        *) echo "[deploy] frontend-only release includes a non-frontend file: $file" >&2; exit 24 ;;
      esac
    done <<< "$CHANGED_PATHS"
    BUILD_FRONTEND=1
    ;;
  full)
    BUILD_FRONTEND=1
    ;;
  *)
    echo "[deploy] DEPLOY_COMPONENT must be auto, backend, frontend, or full" >&2
    exit 25
    ;;
esac

if (( BUILD_FRONTEND )) && [[ -z "$UI_SMOKE_COMMAND" ]]; then
  echo "[deploy] refused: frontend release requires DEPLOY_UI_SMOKE_COMMAND" >&2
  echo "[deploy] the command must authenticate and verify the protected workbench and product-library views" >&2
  exit 26
fi

STAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="$BACKUP_BASE/$STAMP"
STAGING_DIR="$PROJECT_DIR/.release-staging-$STAMP"
ROLLBACK_DIST="$PROJECT_DIR/.dist-rollback-$STAMP"
PINNED_GUARD_DIR="$BACKUP_DIR/release-guard"
FRONTEND_SWITCHED=0
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

# renameat2(RENAME_EXCHANGE) leaves the original tree intact at the staging path.
exchange_dist() {
  python3 - "$1" "$2" <<'PY'
import ctypes, os, platform, sys
libc=ctypes.CDLL(None,use_errno=True)
args=(ctypes.c_int(-100),ctypes.c_char_p(os.fsencode(sys.argv[1])),ctypes.c_int(-100),ctypes.c_char_p(os.fsencode(sys.argv[2])),ctypes.c_uint(2))
if hasattr(libc,"renameat2"): rc=libc.renameat2(*args)
elif platform.machine()=="x86_64": rc=libc.syscall(ctypes.c_long(316),*args)
else: raise RuntimeError("No atomic directory exchange available")
if rc: raise OSError(ctypes.get_errno(),os.strerror(ctypes.get_errno()))
PY
}

rollback_frontend() {
  if (( FRONTEND_SWITCHED )) && [[ -d "$ROLLBACK_DIST" ]]; then
    echo "[deploy] restoring previous frontend after failed release" >&2
    exchange_dist "$ROLLBACK_DIST" "$PROJECT_DIR/dist" || { echo "UI_ROLLBACK_FAILED" >&2; exit 77; }
    diff -qr "$BACKUP_DIR/dist-before" "$PROJECT_DIR/dist"
    FRONTEND_SWITCHED=0
  fi
}

cleanup_staging() {
  if [[ -d "$STAGING_DIR" ]]; then
    if rmdir -- "$STAGING_DIR" 2>/dev/null; then return; fi
    mv -- "$STAGING_DIR" "$BACKUP_DIR/staging-unused"
  fi
}

on_error() {
  local exit_code=$?
  trap - ERR INT TERM
  if (( exit_code == 0 )); then exit_code=1; fi
  rollback_frontend
  cleanup_staging
  exit "$exit_code"
}
trap on_error ERR INT TERM

echo "__PRECHECK__"
printf 'before_commit=%s\ntarget_commit=%s\ncomponent=%s\nfrontend_build=%s\n' \
  "$BEFORE_COMMIT" "$DEPLOY_TARGET_COMMIT" "$DEPLOY_COMPONENT" "$BUILD_FRONTEND"
df -h "$PROJECT_DIR"

echo "__BACKUP__ $BACKUP_DIR"
printf '%s\n' "$BEFORE_COMMIT" > "$BACKUP_DIR/before-commit.txt"
printf '%s\n' "$DEPLOY_TARGET_COMMIT" > "$BACKUP_DIR/target-commit.txt"
mkdir -p "$PINNED_GUARD_DIR"
install -m 0644 "$PROJECT_DIR/scripts/verify-frontend-release.mjs" "$PINNED_GUARD_DIR/verify-frontend-release.mjs"
install -m 0644 "$PROJECT_DIR/$FRONTEND_CONTRACT" "$PINNED_GUARD_DIR/production-ui-contract.json"
git archive --format=tar.gz "$BEFORE_COMMIT" > "$BACKUP_DIR/project-before.tgz"
test -s "$BACKUP_DIR/project-before.tgz"

ACTUAL_COMMIT="$DEPLOY_TARGET_COMMIT"
if (( BUILD_FRONTEND )); then
  echo "__FRONTEND_STAGE__"
  mkdir "$STAGING_DIR"
  if [[ -n "$VERIFIED_STAGE" ]]; then
    cp -a "$VERIFIED_STAGE/dist" "$STAGING_DIR/dist"
  else
    git clone -q --no-checkout --shared "$PROJECT_DIR" "$STAGING_DIR/tree"
    (cd "$STAGING_DIR/tree"
      git checkout -q --detach "$ACTUAL_COMMIT"
      npm ci
      test -z "$(git status --porcelain)"
      ./node_modules/.bin/tsc --noEmit
      ./node_modules/.bin/vite build --outDir "$STAGING_DIR/dist" --emptyOutDir
      test -z "$(git status --porcelain)")
  fi
  test -s "$STAGING_DIR/dist/index.html"
  # Vite preserves public/ file modes, including 0600 from private checkouts.
  # Only normalize standalone public media in the staging copy. Never touch the source or live tree.
  test ! -L "$STAGING_DIR/dist"
  find "$STAGING_DIR/dist" -type d -exec chmod a+rx -- {} +
  find "$STAGING_DIR/dist" -regextype posix-extended -type f -links 1 \
    -iregex '.*\.(png|jpe?g|gif|webp|avif|svg|ico|mp4|webm|woff2?)' -exec chmod a+r -- {} +

  echo "__FRONTEND_CONTRACT__"
  node "$PINNED_GUARD_DIR/verify-frontend-release.mjs" \
    --candidate "$STAGING_DIR/dist" \
    --baseline "$PROJECT_DIR/dist" \
    --contract "$PINNED_GUARD_DIR/production-ui-contract.json" \
    --commit "$ACTUAL_COMMIT" \
    --write-manifest "$BACKUP_DIR/frontend-release-manifest.json"

  if [[ ! -d "$PROJECT_DIR/dist" ]]; then
    echo "[deploy] current frontend dist is missing; refusing unsafe cutover" >&2
    exit 32
  fi

  if [[ -n "$VERIFIED_STAGE" ]]; then
    node - "$VERIFIED_STAGE/preview-manifest.json" "$BACKUP_DIR/frontend-release-manifest.json" <<'NODE'
const [a,b]=process.argv.slice(2).map(p=>require(p));
require("node:assert/strict").deepEqual([a.sourceCommit,a.assets],[b.sourceCommit,b.assets]);
NODE
    diff -qr "$VERIFIED_STAGE/dist" "$STAGING_DIR/dist"
  fi
  cp -a "$PROJECT_DIR/dist" "$BACKUP_DIR/dist-before"
  diff -qr "$PROJECT_DIR/dist" "$BACKUP_DIR/dist-before"
  mkdir "$STAGING_DIR/probe-a" "$STAGING_DIR/probe-b"
  exchange_dist "$STAGING_DIR/probe-a" "$STAGING_DIR/probe-b"
  rmdir "$STAGING_DIR/probe-a" "$STAGING_DIR/probe-b"
fi

node scripts/check-release-notes.mjs "$BEFORE_COMMIT" "$DEPLOY_TARGET_COMMIT"
echo "__UPDATE__"
test "$(git rev-parse HEAD)" = "$BEFORE_COMMIT"
git diff --quiet && git diff --cached --quiet || exit 22
git merge --ff-only "$DEPLOY_TARGET_COMMIT"
test "$(git rev-parse HEAD)" = "$ACTUAL_COMMIT"
if [[ "$DEPLOY_COMPONENT" != frontend ]]; then
  if [[ -z "$VERIFIED_STAGE" ]]; then npm ci; fi

  echo "__RESTART__"
  if pm2 describe "$PM2_RESTORE_APP" >/dev/null 2>&1; then
    pm2 restart "$PM2_RESTORE_APP" --update-env
  else
    pm2 start ecosystem.config.cjs --only "$PM2_RESTORE_APP" --update-env
  fi
  pm2 restart "$PM2_APP" --update-env
  pm2 save
fi

echo "__API_HEALTH__"
attempt=0
until curl -fsS "$HEALTH_URL"; do
  attempt=$((attempt + 1))
  if (( attempt >= HEALTH_ATTEMPTS )); then
    echo "[deploy] API health check failed after $attempt attempts" >&2
    echo "Check protected PM2 logs on the host." >&2
    rollback_frontend
    cleanup_staging
    exit 41
  fi
  sleep "$HEALTH_INTERVAL_SECONDS"
done
echo

if (( BUILD_FRONTEND )); then
  echo "__FRONTEND_CUTOVER__"
  ROLLBACK_DIST="$STAGING_DIR/dist"
  exchange_dist "$PROJECT_DIR/dist" "$ROLLBACK_DIST"
  FRONTEND_SWITCHED=1
  echo "__EXTERNAL_FRONTEND_HEALTH__"
  curl -fsS --max-time 20 "$EXTERNAL_URL/" >/dev/null
  curl -fsS --max-time 20 "$EXTERNAL_URL/__edge/health" >/dev/null
  curl -fsS --max-time 25 "$EXTERNAL_URL/tongzhou-logo.png" | cmp - "$PROJECT_DIR/dist/tongzhou-logo.png"

  echo "__AUTHENTICATED_UI_SMOKE__"
  DEPLOY_UI_BASE_URL="$EXTERNAL_URL" \
  DEPLOY_UI_EXPECTED_COMMIT="$ACTUAL_COMMIT" \
  bash -lc "$UI_SMOKE_COMMAND"

  node "$PINNED_GUARD_DIR/verify-frontend-release.mjs" \
    --candidate "$PROJECT_DIR/dist" \
    --contract "$PINNED_GUARD_DIR/production-ui-contract.json" \
    --commit "$ACTUAL_COMMIT" \
    --write-manifest "$BACKUP_DIR/live-frontend-release-manifest.json"

  diff -qr "$ROLLBACK_DIST" "$BACKUP_DIR/dist-before"
fi

pm2 pid "$PM2_APP"
printf 'commit=%s\nbackup=%s\ncomponent=%s\nfrontend_build=%s\ncompleted_at=%s\n' \
  "$ACTUAL_COMMIT" \
  "$BACKUP_DIR" \
  "$DEPLOY_COMPONENT" \
  "$BUILD_FRONTEND" \
  "$(date -Iseconds)" | tee "$BACKUP_BASE/latest-success.txt"
FRONTEND_SWITCHED=0
trap - ERR INT TERM
cleanup_staging
echo "__DEPLOY_SUCCESS__"
