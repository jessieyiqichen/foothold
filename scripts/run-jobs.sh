#!/bin/bash
# Drives the fh-jobs and fh-roles workers and prints one line per call.
#   scripts/run-jobs.sh vc accel menlo     import these VC boards' company lists
#   scripts/run-jobs.sh ats                look for job boards, 25 companies a call, until none is left
#   scripts/run-jobs.sh tag                tag postings with the current skill vocabulary, 300 a call, until none is left
#   scripts/run-jobs.sh roles              label postings with a family and a level from the title, 500 a call, until
#                                          none is left; the last call recounts the tags. Run it after every import
# Every call needs the worker key in the header x-fh-worker-key (since 2026-12-01). The key lives only in the
# database's Vault; nobody holds a copy. To run a task by hand, call it from the Supabase SQL editor instead, e.g.:
#   select net.http_post(url := 'https://huhlnktlxocphsejyjpm.supabase.co/functions/v1/fh-jobs',
#     headers := jsonb_build_object('Content-Type', 'application/json',
#       'x-fh-worker-key', (select decrypted_secret from vault.decrypted_secrets where name = 'fh_worker_key')),
#     body := '{"task":"hn-companies"}'::jsonb, timeout_milliseconds := 150000);
# and read the answer in net._http_response. This script runs only with FH_WORKER_KEY set in its environment.
# After a run, read the real row counts from the database; do not add up this output.
set -u
BASE="https://huhlnktlxocphsejyjpm.supabase.co/functions/v1"
URL="$BASE/fh-jobs"
BATCH=25
MAX_CALLS=500

if [ -z "${FH_WORKER_KEY:-}" ]; then
  echo "needs the worker key: set FH_WORKER_KEY, or run the task from the SQL editor (see the top of this script)" >&2
  exit 2
fi
call() { curl -s -m 170 -X POST "$URL" -H 'Content-Type: application/json' -H "x-fh-worker-key: $FH_WORKER_KEY" -d "$1"; }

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
      result=$(curl -s -m 170 -X POST "$BASE/fh-roles" -H 'Content-Type: application/json' -H "x-fh-worker-key: $FH_WORKER_KEY" -d '{"limit":500}')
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
