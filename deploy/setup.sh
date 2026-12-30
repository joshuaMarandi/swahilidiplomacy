#!/usr/bin/env bash
# Run once on the server, as root, after making a Node.js 22 site in CloudPanel:
#   bash setup.sh SITE-USER PORT
set -euo pipefail
user=${1:?Give the CloudPanel site user}; port=${2:?Give the app port chosen in CloudPanel}
service=swahilidiplomacy
[ "$(id -u)" = 0 ] || { echo "Run this as root."; exit 1; }
[ "$user" != root ] || { echo "Use the site user, not root."; exit 1; }
home=$(getent passwd "$user" | cut -d: -f6) || { echo "There is no user called $user."; exit 1; }
node=$(ls -d "$home"/.nvm/versions/node/v22.*/bin/node 2>/dev/null | sort -V | tail -1 || true)
[ -x "$node" ] || { echo "Node.js 22 is missing. Choose Node.js 22 for this site in CloudPanel."; exit 1; }
if ! systemctl is-active -q $service && ss -Hltn "sport = :$port" | grep -q .; then
  echo "Port $port is already used by another app. Choose another in CloudPanel."; exit 1
fi

root=$home/$service
install -d -o "$user" -g "$user" "$root"
if [ ! -f "$root/.env" ]; then
  cat > "$root/.env" <<'ENV'
NEXT_PUBLIC_SITE_URL=https://swahilidiplomacy.org
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
# "true" lets search engines list the site.
SITE_INDEXABLE=false
RESEND_API_KEY=
EMAIL_FROM=
ENV
fi
chown "$user:$user" "$root/.env"; chmod 600 "$root/.env"

cat > /etc/systemd/system/$service.service <<UNIT
[Unit]
Description=Swahili Diplomacy Club website
After=network-online.target
Wants=network-online.target

[Service]
User=$user
WorkingDirectory=$root/current
EnvironmentFile=$root/.env
Environment=NODE_ENV=production HOSTNAME=127.0.0.1 PORT=$port
ExecStart=$node server.js
Restart=always
RestartSec=3
# A problem here must not take memory from the other apps on this server.
MemoryMax=600M
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable -q $service
echo "Ready. Fill in $root/.env, then run: bash update.sh"
