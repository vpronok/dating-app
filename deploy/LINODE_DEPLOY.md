# Deploying SparkLovo Web App & Socket.io Server on Linode

This guide walks through deploying SparkLovo (Next.js 16 + PostgreSQL + Redis + Socket.io) to a **Linode Ubuntu 24.04 / Debian 12** VPS with HTTPS via Let's Encrypt, persistent photo storage, Resend password resets, and automated backups.

---

## 1. Point Your Domain DNS to Linode
In your DNS provider (Cloudflare / Namecheap / Linode DNS), create three **A** records pointing to your Linode IPv4 address:

| Type | Host | Value |
| --- | --- | --- |
| `A` | `@` | `<YOUR_LINODE_IP>` |
| `A` | `www` | `<YOUR_LINODE_IP>` |
| `A` | `ws` | `<YOUR_LINODE_IP>` |

*(If using Cloudflare, set `ws` to **DNS Only / grey cloud** or enable WebSockets so Socket.io works smoothly.)*

---

## 2. Initial Server Provisioning (SSH into Linode)
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git build-essential nginx certbot python3-certbot-nginx postgresql postgresql-contrib redis-server ufw

# Install Node.js 22 LTS
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2

# Firewall: allow SSH, HTTP, HTTPS only (keep 3000, 4000, 5432, 6379 private)
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable
```

---

## 3. Configure PostgreSQL, Redis & Persistent Uploads
```bash
# Enable services on boot
sudo systemctl enable --now postgresql redis-server

# Create PostgreSQL user & database (replace STRONG_DB_PASSWORD)
sudo -u postgres psql <<'SQL'
CREATE USER dating_user WITH PASSWORD 'STRONG_DB_PASSWORD';
CREATE DATABASE dating_db OWNER dating_user;
GRANT ALL PRIVILEGES ON DATABASE dating_db TO dating_user;
SQL

# Create persistent uploads & log directories (outside git repo)
sudo mkdir -p /var/www/spark /var/lib/spark-uploads /var/log/spark /var/backups/spark
sudo chown -R $USER:$USER /var/www/spark /var/lib/spark-uploads /var/log/spark
```

---

## 4. Clone Repo & Create Production `.env` Files
Clone your repository into `/var/www/spark` (or upload via `rsync`/`scp`):
```bash
git clone <YOUR_GIT_REPO_URL> /var/www/spark
cd /var/www/spark
```

Generate two strong random secrets:
```bash
openssl rand -base64 48   # -> AUTH_SECRET
openssl rand -base64 48   # -> SOCKET_JWT_SECRET
```

### Root `.env` (`/var/www/spark/.env`)
```env
DATABASE_URL="postgresql://dating_user:STRONG_DB_PASSWORD@127.0.0.1:5432/dating_db"
REDIS_URL="redis://127.0.0.1:6379"
AUTH_SECRET="<paste-secret-1>"
AUTH_URL="https://YOUR_DOMAIN"
AUTH_TRUST_HOST="true"
SOCKET_JWT_SECRET="<paste-secret-2>"
NEXT_PUBLIC_APP_URL="https://YOUR_DOMAIN"
NEXT_PUBLIC_SOCKET_URL="https://ws.YOUR_DOMAIN"
UPLOAD_DIR="/var/lib/spark-uploads"
ALLOW_SANDBOX_PAYMENTS="false"

# Resend (Password Reset Emails)
RESEND_API_KEY="re_..."
EMAIL_FROM="SparkLovo <noreply@YOUR_DOMAIN>"

# M-Pesa Daraja (fill when ready for live STK Push)
MPESA_ENV="production"
MPESA_CONSUMER_KEY=""
MPESA_CONSUMER_SECRET=""
MPESA_PASSKEY=""
MPESA_TRANSACTION_TYPE="CustomerPayBillOnline"
MPESA_SHORTCODE=""
MPESA_PARTY_B=""
MPESA_CALLBACK_URL="https://YOUR_DOMAIN/api/payments/mpesa/callback"

# Paystack (fill when ready for live Card/M-Pesa web checkout)
PAYSTACK_SECRET_KEY=""
PAYSTACK_CURRENCY="KES"
```

### Socket Server `.env` (`/var/www/spark/socket-server/.env`)
```env
PORT=4000
DATABASE_URL="postgresql://dating_user:STRONG_DB_PASSWORD@127.0.0.1:5432/dating_db"
REDIS_URL="redis://127.0.0.1:6379"
SOCKET_JWT_SECRET="<same-paste-secret-2>"
CLIENT_ORIGIN="https://YOUR_DOMAIN,https://www.YOUR_DOMAIN"
```

Lock down `.env` file permissions:
```bash
chmod 600 /var/www/spark/.env /var/www/spark/socket-server/.env
```

---

## 5. Build, Migrate & Start with PM2
```bash
cd /var/www/spark
npm ci --include=dev
./node_modules/.bin/prisma generate --config prisma7.config.ts
./node_modules/.bin/prisma migrate deploy --config prisma7.config.ts
npm run build

cd /var/www/spark/socket-server
npm ci --omit=dev

cd /var/www/spark
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup   # run the sudo command PM2 prints
```

Verify both local services are healthy:
```bash
curl http://127.0.0.1:3000/api/health
curl http://127.0.0.1:4000/health
```

---

## 6. Configure Nginx & Free HTTPS (Let's Encrypt)
```bash
sudo cp /var/www/spark/deploy/nginx-spark.conf /etc/nginx/sites-available/spark
sudo sed -i 's/YOUR_DOMAIN/yourdomain.com/g' /etc/nginx/sites-available/spark
sudo ln -sf /etc/nginx/sites-available/spark /etc/nginx/sites-enabled/spark
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

# Issue SSL certificates & enable automatic HTTPS redirect + HSTS
sudo certbot --nginx --hsts --redirect -d yourdomain.com -d www.yourdomain.com -d ws.yourdomain.com
```

Test live HTTPS:
- Open `https://yourdomain.com`
- Check `https://yourdomain.com/api/health` → `{"status":"ok","db":"connected"}`
- Check `https://ws.yourdomain.com/health` → `{"status":"ok","service":"dating-app-socket-server"}`

---

## 7. Create Your First Production Admin User
1. Sign up normally at `https://yourdomain.com/signup`.
2. Promote your account to `ADMIN`:
   ```bash
   sudo -u postgres psql -d dating_db -c "UPDATE \"User\" SET role = 'ADMIN' WHERE email = 'you@yourdomain.com';"
   ```
3. Log out and log back in — `/admin` and `/admin/monetization` are now accessible.

---

## 8. Enable Resend & Daily Automated Backups
- **Resend:** Add your domain in [resend.com/domains](https://resend.com/domains), add the SPF/DKIM DNS records, copy your `RESEND_API_KEY` into `/var/www/spark/.env`, and run `pm2 restart spark-web --update-env`. Test at `https://yourdomain.com/forgot-password`.
- **Daily Backups (3:00 AM daily, 14-day retention):**
  ```bash
  chmod +x /var/www/spark/deploy/backup-db.sh /var/www/spark/deploy/deploy-update.sh
  sudo crontab -e
  # Add this line:
  0 3 * * * /var/www/spark/deploy/backup-db.sh >> /var/log/spark/backup.log 2>&1
  ```

---

## 9. Future Code Updates
Whenever you push changes to git, SSH into Linode and run:
```bash
bash /var/www/spark/deploy/deploy-update.sh
```
