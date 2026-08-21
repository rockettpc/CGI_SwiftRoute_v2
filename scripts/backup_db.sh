#!/usr/bin/env bash
# Manual / Cron MariaDB Backup Script for SwiftRoute Optimizer

set -euo pipefail

BACKUP_DIR="./backups"
TIMESTAMP=$(date +%Y-%m-%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/swiftroute_backup_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

echo "Starting MariaDB database backup..."

if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -q 'swiftroute_mariadb'; then
  docker exec swiftroute_mariadb mariadb-dump -u swiftroute_user -pswiftroute_pass swiftroute_db | gzip > "${BACKUP_FILE}"
  echo "Backup successfully created via Docker container: ${BACKUP_FILE}"
elif command -v mariadb-dump >/dev/null 2>&1; then
  mariadb-dump -h 127.0.0.1 -P 3306 -u swiftroute_user -pswiftroute_pass swiftroute_db | gzip > "${BACKUP_FILE}"
  echo "Backup successfully created: ${BACKUP_FILE}"
else
  echo "Error: Neither Docker swiftroute_mariadb container nor local mariadb-dump executable was found."
  exit 1
fi

# Keep last 30 daily backups
find "${BACKUP_DIR}" -name "swiftroute_backup_*.sql.gz" -mtime +30 -delete 2>/dev/null || true

echo "Backup retention check completed."
