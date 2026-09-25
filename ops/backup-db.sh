#!/bin/sh
# Nightly database dump.
#
# The hosting provider's backup add-on runs weekly and captures the server
# image. That is the wrong granularity for this data: a week of lost charging
# records is visible to every member of staff who opens their history, and to
# management in the report. This covers the gap for the cost of a cron loop.
#
# Runs inside a postgres image so pg_dump matches the server version exactly. A
# dump taken by an older pg_dump than the server refuses to restore.
set -eu

DIR="${BACKUP_DIR:-/backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
OUT="$DIR/hicom-$STAMP.sql.gz"

mkdir -p "$DIR"

# --clean --if-exists so the dump can be restored over an existing database
# without hand-editing it first, which is exactly when nobody has time to.
pg_dump \
  --host="${POSTGRES_HOST:-db}" \
  --username="${POSTGRES_USER:-hicom}" \
  --dbname="${POSTGRES_DB:-hicom_charge}" \
  --clean --if-exists --no-owner --no-privileges \
  | gzip -9 > "$OUT.tmp"

# Rename only once the dump has completed. A crash mid-dump then leaves a .tmp
# file rather than a truncated backup that looks valid until the day it is
# needed.
mv "$OUT.tmp" "$OUT"

SIZE="$(du -h "$OUT" | cut -f1)"
echo "$(date -u +%FT%TZ) wrote $OUT ($SIZE)"

# A dump that gzip cannot read is not a backup. Cheap to check, and it catches
# a full disk, which is the usual way silent backup corruption happens.
if ! gzip -t "$OUT"; then
  echo "$(date -u +%FT%TZ) FAILED: $OUT is not a readable archive" >&2
  rm -f "$OUT"
  exit 1
fi

DELETED="$(find "$DIR" -name 'hicom-*.sql.gz' -mtime "+$KEEP_DAYS" -print -delete | wc -l)"
echo "$(date -u +%FT%TZ) retention: kept ${KEEP_DAYS}d, removed $DELETED old dump(s)"
