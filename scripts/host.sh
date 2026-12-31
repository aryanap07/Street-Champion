#!/usr/bin/env bash
# Puts the game online on an Ubuntu server, with HTTPS. Run it again to update or to change the address.
# Usage: sudo scripts/host.sh [address, such as play.example.com]
set -euo pipefail
cd "$(dirname "$0")/.."
stop() { echo "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || stop "Please run it with sudo."
site=${1:-$(sed -n 's/^SITE=//p' .env 2>/dev/null || true)}
site=$(printf %s "$site" | tr '[:upper:]' '[:lower:]' | sed -E 's#^https?://##; s#/.*$##')
[[ $site =~ ^[a-z0-9.-]+\.[a-z][a-z0-9-]+$ ]] || stop "Which address? For example: sudo scripts/host.sh play.example.com"
getent hosts "$site" >/dev/null || stop "$site does not lead anywhere yet. Point it at this server first."

if ! docker compose version >/dev/null 2>&1; then
  echo "Installing Docker ..."
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker.io docker-compose-v2 >/dev/null
  systemctl enable --now docker
fi

# A small server needs some room to build the game.
if [ "$(awk '/^MemTotal/ {print int($2 / 1024)}' /proc/meminfo)" -lt 3000 ] && [ -z "$(swapon --noheadings)" ]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap -q /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi

# Ubuntu at Oracle refuses everything but SSH, now and after a restart.
rules=/etc/iptables/rules.v4 open='INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT'
if [ -f "$rules" ] && ! grep -qF -- "-A $open" "$rules"; then
  sed -i "0,/^-A INPUT -j REJECT/s//-A $open\n&/" "$rules"
  # shellcheck disable=SC2086
  iptables -I $open
fi

echo "SITE=$site" >.env
docker compose up -d --build --remove-orphans
docker image prune -f >/dev/null

echo "Waiting for https://$site ..."
for _ in $(seq 60); do
  if [ "$(curl -s -m 5 "https://$site/healthz" || true)" = '{"status":"ok"}' ]; then
    echo "The game is online: https://$site"
    exit 0
  fi
  sleep 2
done
stop "No answer yet. Are ports 80 and 443 open at your hosting company, and does $site lead here? See: docker compose logs web"
