#!/bin/bash
# Drives the fh-jobs and fh-roles workers and prints one line per call.
#   scripts/run-jobs.sh vc accel menlo     import these VC boards' company lists
#   scripts/run-jobs.sh ats                look for job boards, 25 companies a call, until none is left
#   scripts/run-jobs.sh tag                tag postings with the current skill vocabulary, 300 a call, until none is left
#   scripts/run-jobs.sh roles              label postings with a family and a level from the title, 500 a call, until
#                                          none is left; the last call recounts the tags. Run it after every import
# Every call needs the worker key in the header x-fh-worker-key (since 2026-12-01). The key lives in the database's
# Vault and the cron jobs read it there; the safe way to run a task by hand is from the Supabase SQL editor, e.g.:
#   select net.http_post(url := 'https://huhlnktlxocphsejyjpm.supabase.co/functions/v1/fh-jobs',
#     headers := jsonb_build_object('Content-Type', 'application/json',
#       'x-fh-worker-key', (select decrypted_secret from vault.decrypted_secrets where name = 'fh_worker_key')),
#     body := '{"task":"hn-companies"}'::jsonb, timeout_milliseconds := 150000);
# and read the answer in net._http_response. This script runs only with FOOTHOLD_WORKER_KEY set in its environment,
# which means copying the key out of the Vault: avoid it. The key is passed to curl on its standard input, not on its
# command line, so it does not show in the process list. (Not the older FH_WORKER_KEY secret: no worker reads that.)
# After a run, read the real row counts from the database; do not add up this output.
set -u
BASE="https://huhlnktlxocphsejyjpm.supabase.co/functions/v1"
URL="$BASE/fh-jobs"
BATCH=25
MAX_CALLS=500

if [ -z "${FOOTHOLD_WORKER_KEY:-}" ]; then
  echo "needs the worker key: set FOOTHOLD_WORKER_KEY, or run the task from the SQL editor (see the top of this script)" >&2
  exit 2
fi
# POST $2 to the worker at $1, with the key read from standard input (curl -H @-).
post() { printf 'x-fh-worker-key: %s\n' "$FOOTHOLD_WORKER_KEY" | curl -s -m 170 -X POST "$1" -H 'Content-Type: application/json' -H @- -d "$2"; }
call() { post "$URL" "$1"; }

case "${1:-}" in
  vc)
    shift
    [ $# -gt 0 ] || { echo "name at least one board" >&2; exit 2; }
    for board in "$@"; do
      echo "vc $board $(call '{"task":"vc","board":"'"$board"'"}')"
    done
    ;;
  ats)
    empty=0
    for i in $(seq 1 "$MAX_CALLS"); do
      result=$(call '{"task":"ats","limit":'"$BATCH"'}')
      echo "ats $i $result"
      case "$result" in
        *'"ok":false'*) echo "stopped: the worker reported a failure" >&2; exit 1 ;;
        *'"claimed":0'*) empty=$((empty + 1)) ;;
        *) empty=0 ;;
      esac
      [ "$empty" -ge 2 ] && break
      sleep 1
    done
    echo "done"
    ;;
  tag)
    for i in $(seq 1 "$MAX_CALLS"); do
      result=$(call '{"task":"tag","limit":300}')
      echo "tag $i $result"
      case "$result" in
        *'"ok":false'*) echo "stopped: the worker reported a failure" >&2; exit 1 ;;
        *'"tagged":0'*) break ;;
      esac
    done
    echo "done"
    ;;
  roles)
    for i in $(seq 1 "$MAX_CALLS"); do
      result=$(post "$BASE/fh-roles" '{"limit":500}')
      echo "roles $i $result"
      case "$result" in
        *'"ok":false'*) echo "stopped: the worker reported a failure" >&2; exit 1 ;;
        *'"done":true'*) break ;;
      esac
    done
    echo "done"
    ;;
  *)
    echo "usage: scripts/run-jobs.sh vc <board>... | ats | tag | roles" >&2
    exit 2
    ;;
esac
