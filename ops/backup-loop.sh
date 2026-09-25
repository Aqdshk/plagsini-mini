#!/bin/sh
# Runs the nightly dump forever, without a cron daemon.
#
# A cron container is another thing to install, configure and forget. This is a
# sleep loop: it takes a dump, works out how long until the next scheduled hour,
# and sleeps that long. Restarting the container simply takes a dump and
# resumes, which is also the recovery procedure.
set -eu

HOUR="${BACKUP_HOUR:-18}"   # UTC. 18:00 UTC is 02:00 in Malaysia.

while true; do
  # Take one immediately on start, so a fresh deployment has a backup within
  # seconds rather than waiting up to a day for the first one.
  # Invoked through `sh` rather than executed directly: the repository is
  # authored on Windows, where git cannot record an executable bit, so relying
  # on one gives "Permission denied" the moment the mount is read-only.
  if ! sh /ops/backup-db.sh; then
    echo "$(date -u +%FT%TZ) backup failed, will retry at the next window" >&2
  fi

  NOW_H="$(date -u +%-H)"
  NOW_M="$(date -u +%-M)"
  # Seconds until the next occurrence of HOUR:00 UTC.
  WAIT=$(( ((HOUR - NOW_H + 24) % 24) * 3600 - NOW_M * 60 ))
  [ "$WAIT" -le 60 ] && WAIT=$(( WAIT + 86400 ))

  echo "$(date -u +%FT%TZ) next dump in $((WAIT / 3600))h $(((WAIT % 3600) / 60))m"
  sleep "$WAIT"
done
