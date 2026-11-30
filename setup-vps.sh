#!/usr/bin/env bash
# ==============================================================================
# Buildnest Review Web Application — Automated VPS Setup & Deployment
# Target Host: 46.202.162.79 (Ubuntu VPS)
# Domain: review.buildnestnagpur.com
# Port: 3014
# ==============================================================================

set -e

DOMAIN="review.buildnestnagpur.com"
APP_DIR="/var/www/buildnest-review"
APP_NAME="buildnest-review"
APP_PORT="3014"
DB_NAME="buildnest"
DB_USER="buildnestuser"
DB_PASS="BuildnestReviews2026!"
REPO_URL="https://github.com/advaitkhangar01/rohan-shahoo-reviews.git"

echo "=========================================================="
echo "  Setting up Buildnest Review Application on VPS"
echo "  Domain: $DOMAIN"
echo "  Port:   $APP_PORT"
echo "=========================================================="

# 1. Update Package Index & Base Packages
echo "[1/8] Updating package lists..."
sudo apt-get update -y

# 2. Check & Install Node.js if missing
if ! command -v node > /dev/null 2>&1; then
    echo "[2/8] Installing Node.js 20 LTS..."
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt-get install -y nodejs
else
    echo "[2/8] Node.js is already installed: $(node -v)"
fi

# 3. Check & Install PM2
if ! command -v pm2 > /dev/null 2>&1; then
    echo "[3/8] Installing PM2..."
    sudo npm install -g pm2
else
    echo "[3/8] PM2 is already installed: $(pm2 -v)"
fi

# 4. Check & Install PostgreSQL if missing
if ! command -v psql > /dev/null 2>&1; then
    echo "[4/8] Installing PostgreSQL..."
    sudo apt-get install -y postgresql postgresql-contrib
    sudo systemctl enable postgresql
    sudo systemctl start postgresql
else
    echo "[4/8] PostgreSQL is already installed."
fi

# Set up PostgreSQL database & user if not already existing
echo "[4/8] Configuring PostgreSQL database ($DB_NAME)..."
sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname='$DB_USER'" | grep -q 1 || \
    sudo -u postgres psql -c "CREATE USER $DB_USER WITH PASSWORD '$DB_PASS';"

sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1 || \
    sudo -u postgres psql -c "CREATE DATABASE $DB_NAME OWNER $DB_USER;"

sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;"

# 5. Directory & Repository Preparation
echo "[5/8] Preparing application directory ($APP_DIR)..."
sudo mkdir -p "$APP_DIR"
sudo chown -R $USER:$USER "$APP_DIR"

if [ ! -d "$APP_DIR/.git" ]; then
    echo "Cloning repository from $REPO_URL..."
    git clone "$REPO_URL" "$APP_DIR"
else
    echo "Pulling latest code..."
    cd "$APP_DIR"
    git fetch origin
    git reset --hard origin/main
fi

cd "$APP_DIR"

# 6. Configure Production Environment (.env)
if [ ! -f "$APP_DIR/.env" ]; then
    echo "[6/8] Writing production .env file..."
    cat <<EOF > "$APP_DIR/.env"
PORT=$APP_PORT
NODE_ENV=production
DATABASE_URL=postgresql://$DB_USER:$DB_PASS@localhost:5432/$DB_NAME
DB_SSL=false
ALLOWED_ORIGIN=*
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=120
EOF
fi

# Install dependencies and seed reviews
echo "[6/8] Installing dependencies and importing reviews..."
npm install --omit=dev
npm run import-reviews

# 7. Start / Reload with PM2
echo "[7/8] Starting application process with PM2..."
if pm2 show "$APP_NAME" > /dev/null 2>&1; then
    pm2 reload "$APP_NAME" --update-env
else
    pm2 start ecosystem.config.js
fi
pm2 save

# 8. Configure Nginx & SSL
echo "[8/8] Configuring Nginx reverse proxy..."
NGINX_SITE="/etc/nginx/sites-available/$DOMAIN"

# Initial HTTP config to allow certbot validation
cat <<EOF | sudo tee "$NGINX_SITE" > /dev/null
server {
    listen 80;
    server_name $DOMAIN reviews.buildnestnagpur.com;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        proxy_pass http://127.0.0.1:$APP_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF

sudo mkdir -p /var/www/certbot
sudo ln -sf "$NGINX_SITE" /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx

# Check Certbot and obtain SSL certificate if available
if command -v certbot > /dev/null 2>&1; then
    echo "Requesting Let's Encrypt SSL certificate for $DOMAIN..."
    sudo certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect || {
        echo "Note: Certbot automatic provisioning could be completed manually if email or rate limit needed."
    }
    sudo nginx -t
    sudo systemctl reload nginx
else
    echo "Certbot is not installed. Run 'sudo apt-get install -y certbot python3-certbot-nginx' to enable SSL."
fi

echo "=========================================================="
echo "  Health Check Verification:"
curl -s "http://127.0.0.1:$APP_PORT/health" || true
echo ""
echo "=========================================================="
echo "  Buildnest Review setup completed successfully!"
echo "  URL: http://$DOMAIN (or https://$DOMAIN if SSL obtained)"
echo "=========================================================="
