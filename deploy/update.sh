#!/usr/bin/env bash
# Builds the newest code from GitHub and puts it live. Run on the server, as root: bash update.sh
# The site stays up while it builds. If the new version does not start, the one before it comes back.
set -euo pipefail
service=swahilidiplomacy
code=https://github.com/joshuaMarandi/swahilidiplomacy.git
[ "$(id -u)" = 0 ] || { echo "Run this as root."; exit 1; }
unit=/etc/systemd/system/$service.service
[ -f "$unit" ] || { echo "Run setup.sh first."; exit 1; }
user=$(sed -n 's/^User=//p' "$unit")
root=$(dirname "$(sed -n 's/^WorkingDirectory=//p' "$unit")")
port=$(sed -n 's/.* PORT=//p' "$unit")
node=$(sed -n 's/^ExecStart=\(.*\) server.js$/\1/p' "$unit")
for name in NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; do
  grep -qE "^$name=.+" "$root/.env" || { echo "Fill in $name in $root/.env first."; exit 1; }
done

# Runs as the site user with a limit on memory and processor, so the other apps keep working.
limited() {
  systemd-run --quiet --wait --pipe --collect \
    -p User="$user" -p WorkingDirectory="$1" -p EnvironmentFile="$root/.env" \
    -p MemoryMax=2500M -p MemorySwapMax=2G -p CPUQuota=200% -p Nice=10 \
    -E HOME="$(dirname "$root")" -E PATH="$(dirname "$node"):/usr/local/bin:/usr/bin:/bin" -E STANDALONE=1 -E CI=1 \
    bash -c "$2"
}
build=$root/build
if [ -d "$build/.git" ]; then
  limited "$build" "git fetch -q --depth 1 origin main && git reset -q --hard origin/main"
else
  limited "$root" "git clone -q --depth 1 --branch main $code build"
fi
echo "Building. This takes a few minutes."
limited "$build" "npm ci --no-audit --no-fund && npm run build && cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/"

new=$root/$(date +%Y%m%d-%H%M%S)
old=$(readlink "$root/current" || true)
cp -a "$build/.next/standalone" "$new"

start() {
  ln -sfn "$1" "$root/current"
  systemctl restart $service
  for _ in $(seq 30); do
    sleep 1
    curl -fs -o /dev/null -m 5 "http://127.0.0.1:$port/" && return 0
  done
  return 1
}
if start "$new"; then
  echo "Live: $(basename "$new")"
  # Keep this version and the two before it.
  find "$root" -mindepth 1 -maxdepth 1 -type d -name '20*' | sort | head -n -3 | xargs -r rm -rf
else
  journalctl -u $service -n 20 --no-pager
  if [ -n "$old" ] && start "$old"; then echo "The new version did not start. The previous one is live again."; fi
  rm -rf "$new"
  exit 1
fi
