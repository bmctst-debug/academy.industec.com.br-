#!/usr/bin/env bash
# Backup do banco (pg_dump formato custom) + arquivos privados (storage local).
# Uso: DATABASE_URL=... BACKUP_DIR=/backups RETENTION_DAYS=30 ./scripts/backup.sh
# Agende diariamente (cron) e copie BACKUP_DIR para armazenamento externo (S3, B2, Azure Blob…).
set -euo pipefail
: "${DATABASE_URL:?defina DATABASE_URL}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
STORAGE_DIR="${STORAGE_LOCAL_DIR:-./storage}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"
DB_URL="${DATABASE_URL%%\?*}"   # remove ?schema=public (não aceito pelo pg_dump)

pg_dump --format=custom --no-owner --file "$BACKUP_DIR/db-$STAMP.dump" "$DB_URL"
if [ -d "$STORAGE_DIR" ]; then tar -czf "$BACKUP_DIR/storage-$STAMP.tar.gz" -C "$STORAGE_DIR" .; fi
sha256sum "$BACKUP_DIR"/*-"$STAMP".* > "$BACKUP_DIR/SHA256SUMS-$STAMP"
find "$BACKUP_DIR" -type f -mtime +"$RETENTION_DAYS" -delete
echo "Backup concluído: $BACKUP_DIR (*-$STAMP)"
