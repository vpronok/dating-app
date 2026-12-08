#!/usr/bin/env bash
set -euo pipefail

# Fast repeatable production deployment on Linode.
# Run as your deploy user from /var/www/spark:
#   bash deploy/deploy-update.sh

APP_DIR="/var/www/spark"
cd "$APP_DIR"

echo "==> Pulling latest code..."
git pull --ff-only

echo "==> Installing web dependencies..."
npm ci --include=dev

echo "==> Generating Prisma client & running production migrations..."
./node_modules/.bin/prisma generate --config prisma7.config.ts
./node_modules/.bin/prisma migrate deploy --config prisma7.config.ts

echo "==> Building Next.js production bundle..."
rm -rf .next
npm run build

echo "==> Installing socket-server dependencies..."
cd "$APP_DIR/socket-server"
npm ci --omit=dev

echo "==> Reloading PM2 processes..."
cd "$APP_DIR"
pm2 startOrReload deploy/ecosystem.config.cjs --update-env
pm2 save

echo "==> Verifying health endpoints..."
sleep 2
curl -fsS http://127.0.0.1:3000/api/health && echo ""
curl -fsS http://127.0.0.1:4000/health && echo ""
echo "==> Deploy succeeded!"
