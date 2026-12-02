#!/bin/sh
# Exercises the encrypted backup pipeline end to end (OPS-001):
#   1. retention on dated dummy names, with a hand-computed expected set;
#   2. a real encrypted backup of a throwaway database migrated and seeded
#      through the tooling image;
#   3. a failing backup that must leave the previous one intact;
#   4. the restore workflow (OPS-002): verification in an isolated database,
#      guarded replacement of the live database with row counts compared before
#      and after, and every refusal (wrong identity, truncated file, modified
#      checksum, future schema, missing CONFIRM, directory or symlink FILE).
#
# It only touches the disposable stack cadran_check (override: CADRAN_CHECK_STACK):
# its own compose project, network, volumes, containers and secrets in
# var/check-secrets, all removed on exit. The database under test is
# cadran_test<TEST_TOKEN>. Run from anywhere; needs Docker, flock, GNU date and make.
set -eu

repo_root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$repo_root"

refuse() {
    printf 'check-backup-restore: %s\n' "$1" >&2
    exit 1
}

# An exported personal-stack setting is a sign the command is aimed at the wrong installation.
[ "${CADRAN_STACK:-cadran_check}" != cadran ] || refuse 'refusing to run with CADRAN_STACK=cadran'
stack=${CADRAN_CHECK_STACK:-cadran_check}
case $stack in
    cadran) refuse 'refusing to target the personal stack cadran' ;;
    cadran_?*) ;;
    *) refuse 'the check stack must be named cadran_<suffix>' ;;
esac
case ${stack#cadran_} in
    *[!a-z0-9]*) refuse 'the check stack must be named cadran_<suffix>' ;;
esac
# compose.yaml and scripts/backup.sh both name their resources from these two variables.
export CADRAN_STACK="$stack"
export CADRAN_SECRETS_DIR=./var/check-secrets
secrets_dir=$repo_root/var/check-secrets
compose="docker compose --project-name $stack --env-file .env.example"

scratch=$(mktemp -d)
chmod 700 "$scratch"
backup_script="sh scripts/backup.sh"
failures=0

fail() {
    printf 'FAIL: %s\n' "$1" >&2
    failures=$((failures + 1))
}

assert_equal() {
    # assert_equal <description> <expected> <actual>
    if [ "$2" != "$3" ]; then
        fail "$1"
        printf 'expected:\n%s\nactual:\n%s\n' "$2" "$3" >&2
    fi
}

cleanup() {
    docker rm --force "${stack}_backup_run" >/dev/null 2>&1 || true
    $compose down --volumes --remove-orphans >/dev/null 2>&1 ||
        printf 'check-backup-restore: could not remove the stack %s\n' "$stack" >&2
    rm -rf -- "$secrets_dir" "$scratch"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

# --- 1. Retention on dummy names --------------------------------------------

make backup-image >/dev/null

# Reference clock: Monday 2026-10-12 12:00:00 UTC.
# Daily window (age < 7 days): 12, 11 and 6 October.
# Weekly window (4 ISO weeks): weeks starting 21 Sep, 28 Sep, 5 Oct, 12 Oct.
# Monthly window (12 months): November 2025 to October 2026.
# pre-upgrade / pre-restore window: age < 90 days.
now=$(date -u -d '2026-10-12 12:00:00' +%s)
export CADRAN_BACKUP_ALLOW_TEST_CLOCK=1
retention_dir="$scratch/retention"
mkdir "$retention_dir"

kept_names='
cadran-20261012-020000-daily
cadran-20261011-020000-daily
cadran-20261006-020000-daily
cadran-20260930-020000-daily
cadran-20260922-020000-daily
cadran-20260915-100000-pre-restore
cadran-20260831-020000-daily
cadran-20260801-100000-pre-upgrade
cadran-20260720-020000-daily
cadran-20251130-020000-daily'
removed_names='
cadran-20261005-020000-daily
cadran-20260929-020000-daily
cadran-20260901-020000-daily
cadran-20260815-020000-daily
cadran-20260714-100000-pre-upgrade
cadran-20251031-020000-daily
cadran-20250101-000000-manual
cadran-20241210-100000-pre-upgrade'

for name in $kept_names $removed_names; do
    for suffix in .dump.age .dump.age.sha256 .manifest.json; do
        : > "$retention_dir/$name$suffix"
    done
done

# Foreign material: wrong label, partial file, free-form file, orphan sidecar,
# and a symbolic link named like a removable backup that points outside.
outside="$scratch/outside"
mkdir "$outside"
: > "$outside/precious.dump.age"
: > "$retention_dir/notes.txt"
: > "$retention_dir/cadran-20261012-020000-weird.dump.age"
: > "$retention_dir/.cadran-20261012-030000-daily.dump.age.partial"
: > "$retention_dir/.cadran-20260101-030000-daily.dump.age.partial"
touch -d '3 days ago' "$retention_dir/.cadran-20260101-030000-daily.dump.age.partial"
: > "$retention_dir/cadran-20200101-000000-daily.dump.age.sha256"
ln -s "$outside/precious.dump.age" "$retention_dir/cadran-20200101-000000-manual.dump.age"
mkdir "$retention_dir/subdir"
: > "$retention_dir/subdir/cadran-20200101-000000-daily.dump.age"

expected_plan=$(
    {
        for name in $kept_names; do printf 'keep %s.dump.age\n' "$name"; done
        for name in $removed_names; do printf 'remove %s.dump.age\n' "$name"; done
    } | sort
)

plan=$(CADRAN_BACKUP_DIR="$retention_dir" CADRAN_BACKUP_NOW="$now" $backup_script prune --dry-run |
    grep -E '^(keep|remove) ' | sort)
assert_equal 'dry-run plan matches the hand-computed retention set' "$expected_plan" "$plan"

foreign=$(CADRAN_BACKUP_DIR="$retention_dir" CADRAN_BACKUP_NOW="$now" $backup_script prune --dry-run |
    grep -E '^foreign ' | sort)
expected_foreign='foreign .cadran-20261012-030000-daily.dump.age.partial
foreign cadran-20200101-000000-daily.dump.age.sha256
foreign cadran-20200101-000000-manual.dump.age
foreign cadran-20261012-020000-weird.dump.age
foreign notes.txt
foreign subdir'
assert_equal 'foreign files are listed' "$(printf '%s\n' "$expected_foreign" | sort)" "$(printf '%s\n' "$foreign" | sort)"

before=$(find "$retention_dir" -mindepth 1 | wc -l)
CADRAN_BACKUP_DIR="$retention_dir" CADRAN_BACKUP_NOW="$now" $backup_script prune --dry-run >/dev/null
assert_equal 'dry-run removes nothing' "$before" "$(find "$retention_dir" -mindepth 1 | wc -l)"

stale=$(CADRAN_BACKUP_DIR="$retention_dir" CADRAN_BACKUP_NOW="$now" $backup_script prune --dry-run | grep -E '^stale-partial ')
assert_equal 'dry-run reports only the stale partial file' 'stale-partial .cadran-20260101-030000-daily.dump.age.partial' "$stale"
CADRAN_BACKUP_DIR="$retention_dir" CADRAN_BACKUP_NOW="$now" $backup_script prune >/dev/null
[ ! -e "$retention_dir/.cadran-20260101-030000-daily.dump.age.partial" ] || fail 'stale partial file was kept'
for name in $kept_names; do
    for suffix in .dump.age .dump.age.sha256 .manifest.json; do
        [ -e "$retention_dir/$name$suffix" ] || fail "kept backup lost a file: $name$suffix"
    done
done
for name in $removed_names; do
    for suffix in .dump.age .dump.age.sha256 .manifest.json; do
        [ ! -e "$retention_dir/$name$suffix" ] || fail "removed backup left a file: $name$suffix"
    done
done
for survivor in notes.txt cadran-20261012-020000-weird.dump.age \
    .cadran-20261012-030000-daily.dump.age.partial cadran-20200101-000000-daily.dump.age.sha256 \
    subdir/cadran-20200101-000000-daily.dump.age; do
    [ -e "$retention_dir/$survivor" ] || fail "foreign file was deleted: $survivor"
done
[ -L "$retention_dir/cadran-20200101-000000-manual.dump.age" ] || fail 'symbolic link was deleted'
[ -e "$outside/precious.dump.age" ] || fail 'a file outside the backup directory was deleted'

# The newest backup always survives, whatever its age.
old_now=$(date -u -d '2030-01-01 00:00:00' +%s)
CADRAN_BACKUP_DIR="$retention_dir" CADRAN_BACKUP_NOW="$old_now" $backup_script prune >/dev/null
remaining=$(find "$retention_dir" -maxdepth 1 -name 'cadran-2*-*.dump.age' ! -name '*weird*' -type f | sort)
assert_equal 'only the newest backup survives a far-future prune' \
    "$retention_dir/cadran-20261012-020000-daily.dump.age" "$remaining"

# Invalid and future-dated names are foreign, never deleted.
odd_dir="$scratch/odd"
mkdir "$odd_dir"
: > "$odd_dir/cadran-20261312-020000-daily.dump.age"
: > "$odd_dir/cadran-20260230-020000-daily.dump.age"
: > "$odd_dir/cadran-20271001-020000-daily.dump.age"
: > "$odd_dir/cadran-20261012-020000-daily.dump.age"
odd_plan=$(CADRAN_BACKUP_DIR="$odd_dir" CADRAN_BACKUP_NOW="$now" $backup_script prune | grep -E '^(keep|remove|foreign) ' | sort)
assert_equal 'out-of-range and future-dated names are left alone' 'foreign cadran-20260230-020000-daily.dump.age
foreign cadran-20261312-020000-daily.dump.age
foreign cadran-20271001-020000-daily.dump.age
keep cadran-20261012-020000-daily.dump.age' "$odd_plan"
assert_equal 'foreign candidates are not deleted' 4 "$(find "$odd_dir" -type f | wc -l)"

# Without the explicit test switch the reference clock cannot be forged.
clock_dir="$scratch/clock"
mkdir "$clock_dir"
: > "$clock_dir/cadran-$(date -u -d '1 day ago' +%Y%m%d)-020000-daily.dump.age"
: > "$clock_dir/cadran-$(date -u -d '2 days ago' +%Y%m%d)-020000-daily.dump.age"
if env -u CADRAN_BACKUP_ALLOW_TEST_CLOCK CADRAN_BACKUP_DIR="$clock_dir" CADRAN_BACKUP_NOW="$old_now" \
    $backup_script prune --dry-run | grep -q '^remove '; then
    fail 'CADRAN_BACKUP_NOW must be ignored without CADRAN_BACKUP_ALLOW_TEST_CLOCK'
fi
unset CADRAN_BACKUP_ALLOW_TEST_CLOCK

# --- Directory and identity refusals ----------------------------------------

ln -s "$retention_dir" "$scratch/linked"
if CADRAN_BACKUP_DIR="$scratch/linked" $backup_script prune --dry-run >/dev/null 2>&1; then
    fail 'a symbolic-link backup directory must be refused'
fi
if CADRAN_BACKUP_DIR="$scratch/missing" $backup_script prune --dry-run >/dev/null 2>&1; then
    fail 'a missing backup directory must be refused'
fi
[ ! -e "$scratch/missing" ] || fail 'a configured but missing backup directory must not be created'
if CADRAN_BACKUP_DIR=/ $backup_script prune --dry-run >/dev/null 2>&1; then
    fail 'the filesystem root must be refused as backup directory'
fi
if CADRAN_BACKUP_DIR="$repo_root" $backup_script prune --dry-run >/dev/null 2>&1; then
    fail 'the repository root must be refused as backup directory'
fi

# Only the untouched default directory is created on demand. Skipped on a configured installation.
if [ ! -e "$repo_root/backups" ] && [ ! -e "$repo_root/.env.local" ]; then
    env -u CADRAN_BACKUP_DIR $backup_script health >/dev/null
    assert_equal 'default backup directory is created with mode 700' 700 "$(stat -c %a "$repo_root/backups")"
    rmdir "$repo_root/backups"
fi

# --- 2. Real encrypted backup ------------------------------------------------

# Runs a console command and shows the tail of its output only when it fails.
tools_step() {
    if ! output=$(run_tools "$@" 2>&1); then
        printf '%s\n' "$output" | tail -n 30 >&2
        fail_hard "console step failed: $*"
    fi
}

fail_hard() {
    printf 'FAIL: %s\n' "$1" >&2
    exit 1
}

run_tools() {
    docker run --rm --user "$(id -u):$(id -g)" --env HOME=/tmp \
        --env APP_ENV=test --env "TEST_TOKEN=${TEST_TOKEN}" \
        --mount "type=bind,source=$repo_root,target=/workspace" --workdir /workspace \
        --network "${stack}_internal" \
        --mount "type=bind,source=$secrets_dir/db_password,target=/run/secrets/db_password,readonly" \
        cadran_tools:local php apps/api/bin/console --no-debug --env=test "$@"
}

CADRAN_SECRETS_DIR=var/check-secrets sh scripts/init-local.sh
make tools >/dev/null
# A clean checkout has no vendor/ directory: install it like make install does.
docker run --rm --user "$(id -u):$(id -g)" --env HOME=/tmp \
    --mount "type=bind,source=$repo_root,target=/workspace" --workdir /workspace \
    cadran_tools:local composer install --working-dir=apps/api --no-interaction --no-progress \
    --prefer-dist --no-scripts --quiet
$compose build db >/dev/null
$compose up --detach --wait db

TEST_TOKEN=backupcheck
export TEST_TOKEN
CADRAN_DB_NAME="cadran_test$TEST_TOKEN"
export CADRAN_DB_NAME
tools_step doctrine:database:drop --force --if-exists --no-interaction
tools_step doctrine:database:create --no-interaction
tools_step doctrine:migrations:migrate --no-interaction --allow-no-migration
run_tools app:demo:seed >/dev/null 2>&1 || printf 'note: demo seed unavailable, backing up the migrated schema only\n'
# Without a provisioned owner the seed cannot run; the restore checks still need one workspace.
$compose exec -T db psql --username=cadran --dbname="$CADRAN_DB_NAME" --no-psqlrc --quiet --command="INSERT INTO identity_workspaces (id, name, timezone, base_currency, created_at) SELECT gen_random_uuid(), 'Backup check', 'Europe/Paris', 'EUR', now() WHERE NOT EXISTS (SELECT 1 FROM identity_workspaces)"

backups="$scratch/backups"
mkdir "$backups"
identity="$scratch/identity/identity.txt"
recipient_file="$scratch/recipient"
CADRAN_BACKUP_DIR="$backups" CADRAN_BACKUP_RECIPIENT_FILE="$recipient_file" IDENTITY="$identity" \
    $backup_script key >"$scratch/key.out"
[ -s "$identity" ] || fail 'identity was not written'
assert_equal 'identity mode is 600' 600 "$(stat -c %a "$identity")"
assert_equal 'recipient mode is 600' 600 "$(stat -c %a "$recipient_file")"
if grep -q 'AGE-SECRET-KEY' "$scratch/key.out"; then
    fail 'backup-key printed the private key'
fi
if CADRAN_BACKUP_DIR="$backups" CADRAN_BACKUP_RECIPIENT_FILE="$scratch/recipient2" IDENTITY="$identity" \
    $backup_script key >/dev/null 2>&1; then
    fail 'backup-key must refuse to overwrite an identity'
fi
if CADRAN_BACKUP_DIR="$backups" CADRAN_BACKUP_RECIPIENT_FILE="$scratch/recipient3" IDENTITY="$repo_root/identity.txt" \
    $backup_script key >/dev/null 2>&1; then
    fail 'backup-key must refuse an identity path inside the repository'
fi
if CADRAN_BACKUP_DIR="$backups" CADRAN_BACKUP_RECIPIENT_FILE="$scratch/recipient4" IDENTITY="$backups/identity.txt" \
    $backup_script key >/dev/null 2>&1; then
    fail 'backup-key must refuse an identity path inside the backup directory'
fi

export CADRAN_BACKUP_RECIPIENT_FILE="$recipient_file"
export CADRAN_BACKUP_DIR="$backups"

if CADRAN_BACKUP_RECIPIENT_FILE="$scratch/absent" $backup_script create 'bad label' >/dev/null 2>&1; then
    fail 'an unknown label must be refused'
fi
if CADRAN_BACKUP_RECIPIENT_FILE="$scratch/absent" $backup_script create manual >/dev/null 2>&1; then
    fail 'a missing recipient must be refused'
fi

summary=$($backup_script create manual)
assert_equal 'create prints a single summary line' 1 "$(printf '%s\n' "$summary" | wc -l)"
dump=$(find "$backups" -maxdepth 1 -name 'cadran-*-manual.dump.age' | head -n 1)
[ -n "$dump" ] || fail 'no encrypted dump was produced'
base=${dump%.dump.age}
[ -f "$dump.sha256" ] || fail 'checksum file is missing'
[ -f "$base.manifest.json" ] || fail 'manifest is missing'
assert_equal 'dump mode is 600' 600 "$(stat -c %a "$dump")"
assert_equal 'checksum mode is 600' 600 "$(stat -c %a "$dump.sha256")"
assert_equal 'manifest mode is 600' 600 "$(stat -c %a "$base.manifest.json")"
if [ -n "$(find "$backups" -maxdepth 1 -name '.*partial')" ]; then
    fail 'partial files were left behind'
fi
if grep -aq 'PGDMP' "$dump"; then
    fail 'the encrypted file exposes the plain PGDMP header'
fi
if printf '%s' "$summary" | grep -Eqi 'age1|password|PGDMP'; then
    fail 'create output leaks secret or content'
fi

(cd "$backups" && sha256sum --check --status "$(basename "$dump").sha256") || fail 'checksum does not match'
manifest=$(cat "$base.manifest.json")
actual_sha=$(sha256sum "$dump" | cut -d' ' -f1)
actual_size=$(wc -c <"$dump" | tr -d ' ')
case $manifest in *"\"sha256\": \"$actual_sha\""*) ;; *) fail 'manifest sha256 differs' ;; esac
case $manifest in *"\"sizeBytes\": $actual_size"*) ;; *) fail 'manifest size differs' ;; esac
case $manifest in *'"format": 1'*'"label": "manual"'*'"postgresVersion": "18"'*) ;; *) fail 'manifest fields are wrong' ;; esac
case $manifest in *'"schemaVersion": "DoctrineMigrations\\Version'*) ;; *) fail 'manifest schema version is wrong' ;; esac

# The backup must be restorable with the offline identity.
decrypted_header=$(docker run --rm --user "$(id -u):$(id -g)" --entrypoint sh \
    --mount "type=bind,source=$backups,target=/backups,readonly" \
    --mount "type=bind,source=$identity,target=/identity.txt,readonly" \
    cadran_backup:local -c 'age --decrypt --identity /identity.txt /backups/"$1" | head -c 5' sh "$(basename "$dump")")
assert_equal 'decrypted dump is a custom-format archive' PGDMP "$decrypted_header"

# An orphan manifest (no dump) must not hide the real newest backup.
printf '{\n  "createdAt": "2999-01-01T00:00:00Z",\n  "label": "daily",\n}\n' >"$backups/cadran-29990101-000000-daily.manifest.json"
health=$($backup_script health)
case $health in *'(manual)'*) ;; *) fail "health must skip a manifest without a dump: $health" ;; esac
rm -- "$backups/cadran-29990101-000000-daily.manifest.json"
only_orphan="$scratch/orphan"
mkdir "$only_orphan"
cp "$base.manifest.json" "$only_orphan/"
case $(CADRAN_BACKUP_DIR="$only_orphan" $backup_script health) in *WARNING*) ;; *) fail 'health must warn when only an orphan manifest exists' ;; esac

# --- 3. A failing backup leaves the previous one intact ----------------------

printf 'wrong-password\n' >"$scratch/wrong_password"
chmod 600 "$scratch/wrong_password"
before_listing=$(cd "$backups" && ls -A | sort)
if sleep 1 && CADRAN_DB_PASSWORD_FILE="$scratch/wrong_password" $backup_script create manual >/dev/null 2>&1; then
    fail 'a backup with a wrong database password must fail'
fi
assert_equal 'a failed backup leaves the directory untouched' "$before_listing" "$(cd "$backups" && ls -A | sort)"
(cd "$backups" && sha256sum --check --status "$(basename "$dump").sha256") || fail 'first backup was altered by the failure'

# --- 4. Restore and verification (OPS-002) ----------------------------------

# The application is wired to the development database, not to the test one.
export CADRAN_RESTORE_SKIP_APP=1

sql() {
    # sql <database> <statement>: single value, no formatting.
    $compose exec -T db psql --username=cadran --dbname="$1" --no-psqlrc --tuples-only --no-align --command="$2"
}

table_counts() {
    for table in identity_users identity_workspaces account_financial_accounts transaction_transactions; do
        printf '%s=%s\n' "$table" "$(sql "$CADRAN_DB_NAME" "SELECT count(*) FROM $table")"
    done
}

database_exists() {
    [ "$(sql postgres "SELECT count(*) FROM pg_database WHERE datname = '$1'")" = 1 ]
}

previous_databases() {
    sql postgres "SELECT datname FROM pg_database WHERE datname ~ '^cadran_previous_[0-9]{14}$' ORDER BY 1"
}

expect_refusal() {
    # expect_refusal <description> <expected message> <command...>
    refusal_description=$1
    refusal_message=$2
    shift 2
    if refusal_output=$("$@" 2>&1); then
        fail "$refusal_description: must be refused"
        return
    fi
    case $refusal_output in
        *"$refusal_message"*) ;;
        *) fail "$refusal_description: expected '$refusal_message', got: $(printf '%s' "$refusal_output" | tail -n 3)" ;;
    esac
}

if [ "$(sql "$CADRAN_DB_NAME" 'SELECT count(*) FROM identity_workspaces')" = 0 ]; then
    fail_hard 'the restore checks need at least one workspace in the test database'
fi

counts_before=$(table_counts)
pre_restore_files() { find "$backups" -maxdepth 1 -name '*-pre-restore.dump.age' | wc -l | tr -d ' '; }

verify_output=$(env FILE="$dump" IDENTITY="$identity" $backup_script verify 2>&1) ||
    fail "backup verification failed: $(printf '%s' "$verify_output" | tail -n 5)"
case $verify_output in *'verified'*) ;; *) fail 'verify must report success' ;; esac
if printf '%s' "$verify_output" | grep -Eq 'Version20[0-9]{12}|AGE-SECRET-KEY|PGDMP'; then
    fail 'verify output leaks a value'
fi
database_exists cadran_restore_check && fail 'cadran_restore_check was left behind'
assert_equal 'verification leaves the live database untouched' "$counts_before" "$(table_counts)"

# Plain SQL export (DOC-002): readable without Cadran, mode 600, never overwritten, silent on content.
sql_out="$scratch/export.sql"
export_output=$(env FILE="$dump" IDENTITY="$identity" OUT="$sql_out" $backup_script export-sql 2>&1) ||
    fail "SQL export failed: $(printf '%s' "$export_output" | tail -n 5)"
assert_equal 'exported SQL mode is 600' 600 "$(stat -c %a "$sql_out")"
grep -q 'CREATE TABLE public.identity_workspaces' "$sql_out" || fail 'exported SQL lacks the workspace table'
grep -q '^COPY public.identity_workspaces' "$sql_out" || fail 'exported SQL lacks the workspace rows'
if printf '%s' "$export_output" | grep -Eq 'CREATE TABLE|Backup check|AGE-SECRET-KEY|PGDMP'; then
    fail 'export output leaks a value'
fi
if env FILE="$dump" IDENTITY="$identity" OUT="$sql_out" $backup_script export-sql >/dev/null 2>&1; then
    fail 'export-sql must refuse an existing OUT'
fi
assert_equal 'a refused export keeps the existing file' 600 "$(stat -c %a "$sql_out")"
rm -f "$sql_out"

# Fixtures for refusals: every case works on a private copy of the backup trio.
stage() {
    # stage <directory>: copies the trio and prints the staged dump path
    mkdir -p "$1"
    cp "$dump" "$dump.sha256" "$base.manifest.json" "$1/"
    printf '%s/%s\n' "$1" "$(basename "$dump")"
}
restore_env() {
    # restore_env <file> <identity> [confirm]
    env FILE="$1" IDENTITY="$2" CONFIRM="${3-restore-cadran}" $backup_script restore
}
verify_env() {
    env FILE="$1" IDENTITY="$2" $backup_script verify
}

other_identity="$scratch/other/identity.txt"
CADRAN_BACKUP_RECIPIENT_FILE="$scratch/other_recipient" IDENTITY="$other_identity" $backup_script key >/dev/null
expect_refusal 'wrong identity' 'IDENTITY does not match this backup' verify_env "$dump" "$other_identity"
expect_refusal 'wrong identity on restore' 'IDENTITY does not match this backup' restore_env "$dump" "$other_identity"

truncated=$(stage "$scratch/truncated")
truncate -s -64 "$truncated"
expect_refusal 'truncated file' 'checksum mismatch' verify_env "$truncated" "$identity"

empty=$(stage "$scratch/empty")
: > "$empty"
expect_refusal 'empty file' 'checksum mismatch' verify_env "$empty" "$identity"

bad_sum=$(stage "$scratch/badsum")
printf '%s  %s\n' "$(printf '0%.0s' $(seq 1 64))" "$(basename "$bad_sum")" > "$bad_sum.sha256"
expect_refusal 'modified checksum' 'checksum mismatch' verify_env "$bad_sum" "$identity"

bad_manifest_sum=$(stage "$scratch/badmanifestsum")
sed -i "s/\"sha256\": \"[0-9a-f]*\"/\"sha256\": \"$(printf '1%.0s' $(seq 1 64))\"/" "${bad_manifest_sum%.dump.age}.manifest.json"
expect_refusal 'manifest checksum differs' 'checksum mismatch' verify_env "$bad_manifest_sum" "$identity"

future=$(stage "$scratch/future")
sed -i 's/Version[0-9]\{14\}/Version99991231235959/' "${future%.dump.age}.manifest.json"
expect_refusal 'future schemaVersion' 'incompatible backup: made by a newer Cadran version' verify_env "$future" "$identity"
expect_refusal 'future schemaVersion on restore' 'incompatible backup: made by a newer Cadran version' restore_env "$future" "$identity"

format=$(stage "$scratch/format")
sed -i 's/"format": 1/"format": 2/' "${format%.dump.age}.manifest.json"
expect_refusal 'unknown format' 'unknown backup format' verify_env "$format" "$identity"

injected=$(stage "$scratch/injected")
sed -i 's/Version[0-9]\{14\}/Version1; DROP DATABASE cadran/' "${injected%.dump.age}.manifest.json"
expect_refusal 'malformed schemaVersion' 'manifest' verify_env "$injected" "$identity"

expect_refusal 'missing CONFIRM' 'CONFIRM=restore-cadran' env FILE="$dump" IDENTITY="$identity" $backup_script restore
expect_refusal 'wrong CONFIRM' 'CONFIRM=restore-cadran' restore_env "$dump" "$identity" 'yes'
expect_refusal 'precheck without CONFIRM' 'CONFIRM=restore-cadran' env FILE="$dump" IDENTITY="$identity" $backup_script restore-precheck

dir_file="$scratch/dirfile/cadran-20260101-000000-manual.dump.age"
mkdir -p "$dir_file"
: > "$dir_file.sha256"
: > "${dir_file%.dump.age}.manifest.json"
expect_refusal 'FILE is a directory' 'regular file' verify_env "$dir_file" "$identity"

link_dir="$scratch/linkfile"
mkdir "$link_dir"
ln -s "$dump" "$link_dir/$(basename "$dump")"
cp "$dump.sha256" "$base.manifest.json" "$link_dir/"
expect_refusal 'FILE is a symbolic link' 'regular file' verify_env "$link_dir/$(basename "$dump")" "$identity"

expect_refusal 'FILE with a foreign name' 'name' verify_env "$scratch/key.out" "$identity"
expect_refusal 'FILE missing' 'regular file' verify_env "$scratch/absent/cadran-20260101-000000-manual.dump.age" "$identity"
expect_refusal 'FILE unset' 'FILE' env IDENTITY="$identity" $backup_script verify
expect_refusal 'FILE with a comma in its path' 'comma' verify_env "$scratch/a,b/cadran-20260101-000000-manual.dump.age" "$identity"

no_sum=$(stage "$scratch/nosum")
rm "$no_sum.sha256"
expect_refusal 'missing checksum sidecar' 'checksum' verify_env "$no_sum" "$identity"

link_sum=$(stage "$scratch/linksum")
mv "$link_sum.sha256" "$scratch/outside_sum"
ln -s "$scratch/outside_sum" "$link_sum.sha256"
expect_refusal 'symbolic-link sidecar' 'regular file' verify_env "$link_sum" "$identity"

ln -s "$identity" "$scratch/identity_link"
expect_refusal 'IDENTITY is a symbolic link' 'IDENTITY' verify_env "$dump" "$scratch/identity_link"
expect_refusal 'IDENTITY with dot-dot' 'IDENTITY' verify_env "$dump" "$scratch/other/../identity/identity.txt"
expect_refusal 'IDENTITY unset' 'IDENTITY' env FILE="$dump" $backup_script verify
: > "$scratch/not_an_identity"
chmod 600 "$scratch/not_an_identity"
expect_refusal 'IDENTITY that is not an age identity' 'IDENTITY does not match this backup' verify_env "$dump" "$scratch/not_an_identity"

database_exists cadran_restore_check && fail 'a refusal left cadran_restore_check behind'
database_exists cadran_restore_new && fail 'a refusal left cadran_restore_new behind'
assert_equal 'refusals take no pre-restore backup' 0 "$(pre_restore_files)"
assert_equal 'refusals leave the live database untouched' "$counts_before" "$(table_counts)"
assert_equal 'refusals rename nothing' '' "$(previous_databases)"

# Replacement: the live database changes, the restore must bring it back.
sql "$CADRAN_DB_NAME" 'CREATE TABLE restore_marker (id integer)' >/dev/null
sql "$CADRAN_DB_NAME" 'TRUNCATE transaction_transactions CASCADE' >/dev/null 2>&1
sql "$CADRAN_DB_NAME" "INSERT INTO identity_workspaces (id, name, timezone, base_currency, created_at) VALUES (gen_random_uuid(), 'After backup', 'Europe/Paris', 'EUR', now())" >/dev/null
[ "$counts_before" != "$(table_counts)" ] || fail 'the live database was not modified before the restore'
restore_output=$(env FILE="$dump" IDENTITY="$identity" CONFIRM=restore-cadran $backup_script restore 2>&1) ||
    fail "restore failed: $(printf '%s' "$restore_output" | tail -n 8)"
assert_equal 'restore brings the row counts back to the backup state' "$counts_before" "$(table_counts)"
assert_equal 'restore removes changes made after the backup' 0 \
    "$(sql "$CADRAN_DB_NAME" "SELECT count(*) FROM pg_tables WHERE tablename = 'restore_marker'")"
assert_equal 'restore takes one pre-restore backup' 1 "$(pre_restore_files)"
database_exists cadran_restore_check && fail 'cadran_restore_check was left behind after restore'
database_exists cadran_restore_new && fail 'cadran_restore_new was left behind after restore'
new_previous=$(previous_databases)
assert_equal 'restore keeps exactly one previous database' 1 "$(printf '%s' "$new_previous" | grep -c .)"
case $restore_output in *"$new_previous"*) ;; *) fail 'restore must name the kept previous database' ;; esac
if printf '%s' "$restore_output" | grep -Eq 'AGE-SECRET-KEY|PGDMP'; then
    fail 'restore output leaks a value'
fi
# The kept database holds the state of the live one before the restore.
assert_equal 'the previous database holds the replaced data' 1 \
    "$(sql "$new_previous" "SELECT count(*) FROM pg_tables WHERE tablename = 'restore_marker'")"

# Interrupted restore: killed while cadran_restore_new exists, before any swap.
counts_after_restore=$(table_counts)
previous_after_restore=$(previous_databases)
interrupted_pre_restore=$(pre_restore_files)
sleep 1
env FILE="$dump" IDENTITY="$identity" CONFIRM=restore-cadran $backup_script restore >/dev/null 2>&1 &
restore_pid=$!
waited=0
until database_exists cadran_restore_new; do
    waited=$((waited + 1))
    if [ "$waited" -gt 600 ] || ! kill -0 "$restore_pid" 2>/dev/null; then
        fail 'the restore never reached cadran_restore_new'
        break
    fi
    sleep 0.1
done
kill -TERM "$restore_pid" 2>/dev/null || true
docker kill --signal TERM "${stack}_backup_run" >/dev/null 2>&1 || true
interrupted_status=0
wait "$restore_pid" || interrupted_status=$?
[ "$interrupted_status" -ne 0 ] || fail 'an interrupted restore must not report success'
database_exists cadran_restore_check && fail 'an interrupted restore left cadran_restore_check behind'
database_exists cadran_restore_new && fail 'an interrupted restore left cadran_restore_new behind'
assert_equal 'an interrupted restore does not swap' "$previous_after_restore" "$(previous_databases)"
assert_equal 'an interrupted restore keeps the live data' "$counts_after_restore" "$(table_counts)"
[ "$(pre_restore_files)" -gt "$interrupted_pre_restore" ] || fail 'the interrupted run should have taken its pre-restore backup first'

# swap then rollback, driven directly: the live data comes back to the pre-swap state.
tool() {
    docker run --rm --init --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges \
        --user "$(id -u):$(id -g)" --network "${stack}_internal" --env "CADRAN_DB_NAME=$CADRAN_DB_NAME" \
        --mount "type=bind,source=$secrets_dir/db_password,target=/run/db_password,readonly" \
        cadran_backup:local "$@"
}
sql "$CADRAN_DB_NAME" 'CREATE TABLE swap_old_marker (id integer)' >/dev/null
sql postgres 'DROP DATABASE IF EXISTS cadran_restore_new' >/dev/null
sql postgres 'CREATE DATABASE cadran_restore_new' >/dev/null
sql cadran_restore_new 'CREATE TABLE swap_new_marker (id integer)' >/dev/null
swap_output=$(tool swap) || fail 'swap failed'
swap_previous=$(printf '%s\n' "$swap_output" | sed -n 's/^previous=//p')
swap_failed=$(printf '%s\n' "$swap_output" | sed -n 's/^failed=//p')
assert_equal 'swap exposes the new database as live' 1 \
    "$(sql "$CADRAN_DB_NAME" "SELECT count(*) FROM pg_tables WHERE tablename = 'swap_new_marker'")"
assert_equal 'swap keeps the old database as previous' 1 \
    "$(sql "$swap_previous" "SELECT count(*) FROM pg_tables WHERE tablename = 'swap_old_marker'")"
database_exists cadran_restore_new && fail 'swap left cadran_restore_new behind'
tool rollback "$swap_previous" "$swap_failed" >/dev/null || fail 'rollback failed'
assert_equal 'rollback brings the pre-swap data back' 1 \
    "$(sql "$CADRAN_DB_NAME" "SELECT count(*) FROM pg_tables WHERE tablename = 'swap_old_marker'")"
assert_equal 'the rolled-back live database accepts connections' t \
    "$(sql postgres "SELECT datallowconn FROM pg_database WHERE datname = '$CADRAN_DB_NAME'")"
assert_equal 'the failed database is kept for inspection' 1 \
    "$(sql "$swap_failed" "SELECT count(*) FROM pg_tables WHERE tablename = 'swap_new_marker'")"
sql postgres "DROP DATABASE \"$swap_failed\"" >/dev/null
sql "$CADRAN_DB_NAME" 'DROP TABLE swap_old_marker' >/dev/null
assert_equal 'swap and rollback leave no previous database' "$previous_after_restore" "$(previous_databases)"
if tool rollback 'cadran_previous_1; DROP DATABASE x' 'cadran_failed_20260101000000' >/dev/null 2>&1; then
    fail 'rollback must refuse a malformed database name'
fi

# Cleanup: listing, refusal without a terminal, then drop of the kept databases.
list_output=$($backup_script restore-cleanup </dev/null 2>&1 || true)
case $list_output in *"$new_previous"*) ;; *) fail 'restore-cleanup must list the kept databases' ;; esac
if [ -z "$(previous_databases)" ]; then
    fail 'restore-cleanup without a terminal must not drop anything'
fi
all_previous=$(previous_databases)
printf 'no\n' | CADRAN_BACKUP_ALLOW_TEST_STDIN=1 $backup_script restore-cleanup >/dev/null 2>&1 || true
assert_equal 'an answer other than yes drops nothing' "$all_previous" "$(previous_databases)"
printf 'yes\n' | CADRAN_BACKUP_ALLOW_TEST_STDIN=1 $backup_script restore-cleanup >/dev/null ||
    fail 'restore-cleanup failed'
assert_equal 'restore-cleanup drops every kept database' '' "$(previous_databases)"

if [ "$failures" -ne 0 ]; then
    printf '%s backup check(s) failed.\n' "$failures" >&2
    exit 1
fi
printf 'Backup, retention and failure checks passed.\n'
