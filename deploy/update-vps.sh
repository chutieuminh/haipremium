#!/usr/bin/env bash
# Run on the iNET VPS, not on the Windows development machine.
set -Eeuo pipefail
umask 077
export PATH=/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin
live=/opt/haipremium
repo=/opt/haipremium-source
state=/var/lib/haipremium-deploy
mkdir -p "$state"
exec 9>"$state/lock"
flock -n 9 || exit 0
git -C "$repo" fetch --quiet origin main
revision=$(git -C "$repo" rev-parse FETCH_HEAD)
[[ $(cat "$state/revision" 2>/dev/null || true) != "$revision" ]] || exit 0
echo "Deploying $revision"
work=$(mktemp -d "$state/release.XXXXXXXX")
stage=$work/new
backup=$work/previous
mkdir -p "$stage" "$backup"
paths=(backend/src backend/package.json backend/package-lock.json frontend/dist)
swapped=()
success=0
cleanup() {
  local rc=$?
  trap - EXIT
  set +e
  if (( ! success && ${#swapped[@]} > 0 )); then
    local rollback_failed=0
    echo 'Deployment failed; restoring previous application files.' >&2
    for p in "${swapped[@]}"; do
      if [[ -e "$live/$p" ]]; then mv "$live/$p" "$work/failed-${p//\//-}" || rollback_failed=1; fi
      mv "$backup/$p" "$live/$p" || rollback_failed=1
    done
    pm2 restart haipremium --update-env || rollback_failed=1
    if (( rollback_failed )); then echo "Rollback incomplete; files retained at $work" >&2; exit 1; fi
  fi
  if (( success )); then
    # Keep exactly one previous release for manual recovery.
    if [[ -d "$state/previous" ]]; then rm -rf -- "$state/previous"; fi
    mv "$backup" "$state/previous"
  fi
  rm -rf -- "$work"
  exit "$rc"
}
trap cleanup EXIT
test -f "$live/backend/.env"
test -d "$live/frontend/dist"
curl -fsS --max-time 10 http://127.0.0.1:5050/api/v1/health >/dev/null
git -C "$repo" archive "$revision" backend/src backend/package.json backend/package-lock.json frontend/src frontend/public frontend/index.html frontend/package.json frontend/package-lock.json frontend/vite.config.js | tar -x -C "$stage"
# Preserve the already-audited server lock and overrides when dependency declarations have not changed.
node --input-type=commonjs - "$live/backend" "$stage/backend" <<'JS'
const fs = require('node:fs');
const [live, stage] = process.argv.slice(2);
const old = JSON.parse(fs.readFileSync(live + '/package.json'));
const next = JSON.parse(fs.readFileSync(stage + '/package.json'));
const normalized = x => JSON.stringify(Object.entries(x || {}).sort(([a],[b]) => a.localeCompare(b)));
if (['dependencies', 'devDependencies', 'optionalDependencies'].every(k => normalized(old[k]) === normalized(next[k])) && !next.overrides && old.overrides) {
  next.overrides = old.overrides;
  fs.writeFileSync(stage + '/package.json', JSON.stringify(next, null, 2) + '\n');
  fs.copyFileSync(live + '/package-lock.json', stage + '/package-lock.json');
}
JS
(cd "$stage/backend" && npm ci --omit=dev && npm audit --omit=dev --audit-level=moderate && node --check src/server.js)
client_id=$(cd "$live/backend" && node --input-type=commonjs -e 'require("dotenv").config({path:[".env.local",".env"]}); process.stdout.write(process.env.GOOGLE_CLIENT_ID||"")')
[[ -n "$client_id" ]] || { echo 'GOOGLE_CLIENT_ID missing on VPS; refusing to disable Google login.' >&2; exit 1; }
(cd "$stage/frontend" && npm ci --include=dev && VITE_API_URL=/api/v1 VITE_GOOGLE_CLIENT_ID="$client_id" npm run build)
chmod -R a+rX "$stage/frontend/dist"
test -s "$stage/frontend/dist/index.html"
# Only application files are swapped; never import SQL or replace persistent files.
paths+=(backend/node_modules)
for p in "${paths[@]}"; do
  mkdir -p "$backup/$(dirname "$p")"
  mv "$live/$p" "$backup/$p"
  swapped+=("$p")
  mv "$stage/$p" "$live/$p"
done
pm2 restart haipremium --update-env
healthy=0
for i in {1..15}; do
  if curl -fsS --max-time 3 http://127.0.0.1:5050/api/v1/health >/dev/null; then healthy=1; break; fi
  sleep 2
done
(( healthy ))
pm2 save
echo "$revision" > "$state/revision"
success=1
echo "Deployed $revision"
