#!/usr/bin/env bash
# Restauração: ./scripts/restore.sh backups/db-AAAAMMDD-HHMMSS.dump [backups/storage-AAAAMMDD-HHMMSS.tar.gz]
# ATENÇÃO: sobrescreve o banco apontado por DATABASE_URL. Teste a restauração periodicamente em ambiente separado.
set -euo pipefail
: "${DATABASE_URL:?defina DATABASE_URL}"
DB_URL="${DATABASE_URL%%\?*}"
pg_restore --clean --if-exists --no-owner --dbname "$DB_URL" "$1"
if [ "${2:-}" ]; then mkdir -p "${STORAGE_LOCAL_DIR:-./storage}" && tar -xzf "$2" -C "${STORAGE_LOCAL_DIR:-./storage}"; fi
echo "Restauração concluída."
