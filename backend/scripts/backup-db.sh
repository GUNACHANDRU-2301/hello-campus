#!/usr/bin/env bash
set -euo pipefail

# Creates a compressed custom-format PostgreSQL backup without printing any DB connection strings.
umask 077

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%d-%H%M%S)"
OUT_FILE="${BACKUP_DIR}/hello-campus-${TIMESTAMP}.dump"

if ! command -v pg_dump >/dev/null 2>&1; then
  echo "Error: pg_dump is not installed or not in PATH." >&2
  exit 1
fi

DB_CONN="${DIRECT_URL:-${DATABASE_URL:-}}"
if [[ -z "${DB_CONN}" ]]; then
  echo "Error: DIRECT_URL or DATABASE_URL must be set in the environment." >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
echo "Starting PostgreSQL backup to ${OUT_FILE}..."

if ! PGCONNECT_TIMEOUT=15 pg_dump --format=custom --compress=9 --no-owner --no-acl --file="${OUT_FILE}" "${DB_CONN}" >/dev/null 2>&1; then
  rm -f "${OUT_FILE}"
  echo "Error: pg_dump failed (connection parameters redacted)." >&2
  exit 1
fi

if [[ ! -s "${OUT_FILE}" ]]; then
  rm -f "${OUT_FILE}"
  echo "Error: backup file is empty." >&2
  exit 1
fi

SIZE_BYTES="$(wc -c < "${OUT_FILE}" | tr -d ' ')"
echo "Backup complete: ${OUT_FILE} (${SIZE_BYTES} bytes)."

find "${BACKUP_DIR}" -maxdepth 1 -type f -name 'hello-campus-*.dump' -mtime "+${RETENTION_DAYS}" -delete || true
