#!/bin/sh
# Runs one scheduled job from the repository root and records its result in var/log/cron.log
# (OPS-013): one line on success, the last output lines on failure.
#   sh scripts/cron-run.sh JOB COMMAND [ARG...]
# Prints nothing and exits with the status of COMMAND.
set -u

# Letters are listed one by one: a range such as a-z depends on the locale.
case ${1:-} in
    '' | *[!abcdefghijklmnopqrstuvwxyz0123456789-]*) valid=0 ;;
    *) valid=1 ;;
esac
if [ "$valid" -ne 1 ] || [ "${#1}" -gt 40 ] || [ "$#" -lt 2 ]; then
    printf 'usage: cron-run.sh JOB COMMAND [ARG...], JOB matching ^[a-z0-9-]{1,40}$\n' >&2
    exit 2
fi
job=$1
shift

cd -- "$(dirname -- "$0")/.." || exit 1
output=$(mktemp) || exit 1
trap 'rm -f -- "$output"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

started=$(date +%s)
"$@" > "$output" 2>&1
status=$?
elapsed=$(($(date +%s) - started))

# The private umask is set only now, so the job keeps the one it was started with.
umask 077
log_dir=var/log
log=$log_dir/cron.log
mkdir -p "$log_dir" && chmod 700 "$log_dir"
if [ -f "$log" ] && [ "$(wc -c < "$log")" -ge 1048576 ]; then
    mv -f -- "$log" "$log.1"
fi
{
    if [ "$status" -eq 0 ]; then
        printf '%s OK %s %ss\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$job" "$elapsed"
    else
        printf '%s FAIL %s status=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$job" "$status"
        # Control characters are dropped so captured output cannot forge entries or terminal codes.
        tail -n 20 -- "$output" | LC_ALL=C tr -cd '[:print:]\n\t' | awk '{ print "  " $0 }'
    fi
} >> "$log"
chmod 600 "$log"

exit "$status"
