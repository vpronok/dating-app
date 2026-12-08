#!/usr/bin/env bash
set -euo pipefail

# Daily PostgreSQL + uploads backup with 14-day retention.
# Install in root crontab (`sudo crontab -e`):
#   0 3 * * * /var/www/spark/deploy/backup-db.sh >> /var/log/spark/backup.log 2>&1

BACKUP_ROOT="/var/backups/spark"
UPLOADS_DIR="/var/lib/spark-uploads"
STAMP="$(date +%Y-%m-%d_%H%M)"
RETENTION_DAYS=14

mkdir -p "$BACKUP_ROOT/db" "$BACKUP_ROOT/uploads"

echo "[$STAMP] Starting SparkLovo backup..."

# 1. PostgreSQL dump
sudo -u postgres pg_dump -Fc dating_db > "$BACKUP_ROOT/db/dating_db_${STAMP}.dump"

# 2. Uploads archive (if directory exists and has files)
if [ -d "$UPLOADS_DIR" ]; then
  tar -czf "$BACKUP_ROOT/uploads/uploads_${STAMP}.tar.gz" -C "$UPLOADS_DIR" .
fi

# 3. Prune backups older than retention window
find "$BACKUP_ROOT/db" -type f -name "*.dump" -mtime +$RETENTION_DAYS -delete
find "$BACKUP_ROOT/uploads" -type f -name "*.tar.gz" -mtime +$RETENTION_DAYS -delete

echo "[$STAMP] Backup complete."
