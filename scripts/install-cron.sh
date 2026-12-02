#!/bin/sh
# Installs, previews or removes the cadran block of the current user's crontab.
# Only the lines between "# BEGIN cadran" and "# END cadran" are ever touched.
#   sh scripts/install-cron.sh [--dry-run | --remove]
set -eu

usage() {
    printf 'usage: install-cron.sh [--dry-run | --remove]\n' >&2
    exit 2
}

[ "$#" -le 1 ] || usage
mode=install
case ${1:-} in
    '') ;;
    --dry-run) mode=dry ;;
    --remove) mode=remove ;;
    *) usage ;;
esac

root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)
newline='
'
# The root is placed in single quotes inside a cron line, where % is special.
case $root in
    *"$newline"* | *%* | *\'*)
        printf 'install-cron: the repository path must not contain a newline, %% or a single quote\n' >&2
        exit 1
        ;;
esac

# job SCHEDULE NAME COMMAND: no redirection, scripts/cron-run.sh records the result (OPS-013).
job() {
    printf "%s cd '%s' && sh scripts/cron-run.sh %s %s\n" "$1" "$root" "$2" "$3"
}

block() {
    printf '%s\n' '# BEGIN cadran (managed by scripts/install-cron.sh)'
    job '5 0 * * *' recurrences-materialize 'make recurrences-materialize'
    job '0 3 * * *' db-backup 'make db-backup LABEL=daily'
    job '30 3 * * *' db-backup-prune 'make db-backup-prune'
    job '15 6 * * *' doctor 'sh scripts/doctor-scheduled.sh'
    job '0 4 * * 0' idempotency-purge 'make idempotency-purge'
    printf '%s\n' '# END cadran'
}

if [ "$mode" = dry ]; then
    block
    exit 0
fi

# Everything outside the managed block stays byte for byte.
others=$( (crontab -l 2>/dev/null || true) | awk '
    /^# BEGIN cadran/ { skip = 1; next }
    /^# END cadran/ { skip = 0; next }
    !skip { print }
')

{
    [ -z "$others" ] || printf '%s\n' "$others"
    [ "$mode" = remove ] || block
} | crontab -
