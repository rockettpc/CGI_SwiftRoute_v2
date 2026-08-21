#!/usr/bin/env bash
# Source Code & Project Files Backup Script for SwiftRoute Optimizer

set -euo pipefail

BACKUP_DIR="./backups/source"
TIMESTAMP=$(date +%Y-%m-%d_%H%M%S)
ARCHIVE_FILE="${BACKUP_DIR}/swiftroute_source_${TIMESTAMP}.tar.gz"

mkdir -p "${BACKUP_DIR}"

echo "Creating source code snapshot archive..."

tar --exclude='./node_modules' \
    --exclude='./backend/node_modules' \
    --exclude='./dist' \
    --exclude='./backend/dist' \
    --exclude='./.git' \
    --exclude='./backups' \
    -czf "${ARCHIVE_FILE}" .

echo "Source archive created at: ${ARCHIVE_FILE}"

# Auto-sync git repository if configured
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Checking git status..."
  if ! git diff-index --quiet HEAD -- 2>/dev/null; then
    echo "Uncommitted changes found. Committing..."
    git add -A
    git commit -m "auto-backup: automated source code commit ${TIMESTAMP}" || true
  fi
  echo "Pushing to remote repository..."
  git push origin main || echo "Warning: Git push failed. Verify remote connection."
fi

echo "Source backup operation complete."
