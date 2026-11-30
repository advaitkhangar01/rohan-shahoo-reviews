#!/bin/bash
# ==============================================================================
# Buildnest Review Application — VPS Deployment Script
# Target Directory: /var/www/buildnest-review
# Application Port: 3014
# ==============================================================================

set -e

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_NAME="buildnest-review"

echo "=========================================================="
echo "  Deploying Buildnest Review Web Application"
echo "=========================================================="

cd "$APP_DIR"

echo "[1/5] Pulling latest changes from git..."
git pull origin main

echo "[2/5] Installing production dependencies..."
npm install --omit=dev

echo "[3/5] Applying PostgreSQL database migrations & seeds..."
npm run import-reviews

echo "[4/5] Reloading PM2 process..."
if pm2 show "$APP_NAME" > /dev/null 2>&1; then
    pm2 reload "$APP_NAME" --update-env
else
    pm2 start ecosystem.config.js
fi
pm2 save

echo "[5/5] Testing local health endpoint..."
sleep 2
curl -s http://127.0.0.1:3014/health | grep -q '"status":"ok"' && echo "✓ Health check passed!" || echo "✗ Health check failed!"

echo "=========================================================="
echo "  Deployment completed successfully!"
echo "=========================================================="
