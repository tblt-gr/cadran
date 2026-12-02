// Infrastructure tests for scripts/install-cron.sh and `backup.sh health --strict` (OPS-006), and
// scripts/ci/report-scheduled-run.sh (OPS-009), the migration check of scripts/doctor.sh (OPS-010),
// the disposable restore drill stack (OPS-012), and the cron wrapper, backup lock, restore order and
// isolation of the backup check (OPS-013).
// No Docker, no real crontab: a fake `crontab` on PATH stores the table in a file.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = fileURLToPath(new URL('..', import.meta.url));
const base = mkdtempSync(join(tmpdir(), 'cadran-ops-'));

const makeRepo = (name) => {
  const root = join(base, name);
  mkdirSync(join(root, 'scripts'), { recursive: true });
  copyFileSync(join(scripts, 'install-cron.sh'), join(root, 'scripts', 'install-cron.sh'));
  copyFileSync(join(scripts, 'backup.sh'), join(root, 'scripts', 'backup.sh'));
  copyFileSync(join(scripts, 'cron-run.sh'), join(root, 'scripts', 'cron-run.sh'));
  return root;
};

try {
  // SEC-012: the release tag check, and release.sh without a milestone. `gh` and `git` are stubs.
  const tagBin = join(base, 'tag-bin');
  const tagCalls = join(base, 'tag-calls');
  const commit = 'a'.repeat(40);
  mkdirSync(tagBin);
  writeFileSync(
    join(tagBin, 'gh'),
    `#!/bin/sh
printf 'gh %s\\n' "$*" >> "${tagCalls}"
case "$2" in
  repos/owner/repo/git/ref/tags/v1.2.3) printf '%s %s\\n' "$STUB_REF_TYPE" tagobject ;;
  repos/owner/repo/git/tags/tagobject) printf '%s\\t%s\\tcommit\\t%s\\n' "$STUB_VERIFIED" "$STUB_REASON" "$STUB_COMMIT" ;;
  *) exit 1 ;;
esac
`,
    { mode: 0o755 },
  );
  const tagEnv = {
    ...process.env,
    PATH: `${tagBin}:${process.env.PATH}`,
    GH_TOKEN: 'stub',
    GITHUB_REPOSITORY: 'owner/repo',
    GITHUB_SHA: commit,
    STUB_REF_TYPE: 'tag',
    STUB_VERIFIED: 'true',
    STUB_REASON: 'valid',
    STUB_COMMIT: commit,
  };
  const verifyTag = (tag, extra = {}) => {
    writeFileSync(tagCalls, '');
    const out = spawnSync('sh', [join(scripts, 'ci', 'verify-release-tag.sh'), tag], {
      encoding: 'utf8',
      env: { ...tagEnv, ...extra },
    });
    return [out.status, out.stdout, out.stderr];
  };
  assert.deepEqual(verifyTag('v1.2.3'), [0, '', '']);
  assert.deepEqual(verifyTag('v1.2.3', { STUB_REF_TYPE: 'commit' }), [
    1,
    '',
    'the release tag must be annotated\n',
  ]);
  assert.deepEqual(verifyTag('v1.2.3', { STUB_VERIFIED: 'false', STUB_REASON: 'unsigned' }), [
    1,
    '',
    'the release tag signature is not verified (unsigned)\n',
  ]);
  assert.deepEqual(verifyTag('v1.2.3', { STUB_COMMIT: 'b'.repeat(40) }), [
    1,
    '',
    'the release tag does not point at the pushed commit\n',
  ]);
  for (const tag of ['v1.0', 'v1.2.3\nv1.2.3']) {
    assert.equal(verifyTag(tag)[0], 2, JSON.stringify(tag));
    assert.equal(readFileSync(tagCalls, 'utf8'), '', 'a malformed tag never reaches gh');
  }

  // release.sh runs from a throwaway copy; the stubbed git only answers the worktree probe.
  const releaseRepo = join(base, 'release-repo');
  mkdirSync(join(releaseRepo, 'scripts'), { recursive: true });
  copyFileSync(join(scripts, 'release.sh'), join(releaseRepo, 'scripts', 'release.sh'));
  writeFileSync(
    join(tagBin, 'git'),
    `#!/bin/sh\n[ "$*" = 'rev-parse --is-inside-work-tree' ] && exit 0\nprintf 'git %s\\n' "$*" >> "${tagCalls}"\nexit 1\n`,
    { mode: 0o755 },
  );
  writeFileSync(tagCalls, '');
  const releaseEnv = { ...tagEnv };
  delete releaseEnv.RELEASE_MILESTONE;
  const release = spawnSync('bash', [join(releaseRepo, 'scripts', 'release.sh'), '9.9.9'], {
    encoding: 'utf8',
    env: releaseEnv,
  });
  assert.equal(release.status, 1);
  assert.equal(
    release.stderr,
    'RELEASE_MILESTONE is required, for example RELEASE_MILESTONE=v1.1.0 pnpm release 1.1.0\n',
  );
  assert.equal(readFileSync(tagCalls, 'utf8'), '', 'no gh or git call without a milestone');

  // Fake crontab: `crontab -l` prints the table (exit 1 when empty), `crontab -` replaces it.
  const bin = join(base, 'bin');
  const table = join(base, 'table');
  mkdirSync(bin);
  writeFileSync(
    join(bin, 'crontab'),
    `#!/bin/sh\ncase "$1" in\n  -l) [ -s "${table}" ] || { echo 'no crontab for user' >&2; exit 1; }; cat "${table}" ;;\n  -) cat > "${table}" ;;\n  *) exit 2 ;;\nesac\n`,
    { mode: 0o755 },
  );
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
  const run = (root, ...args) =>
    spawnSync('sh', [join(root, 'scripts', 'install-cron.sh'), ...args], { encoding: 'utf8', env });
  const readTable = () => {
    try {
      return readFileSync(table, 'utf8');
    } catch {
      return '';
    }
  };

  const repo = makeRepo('repo');
  const unrelated = '0 1 * * * /usr/bin/true # keep me\n';
  writeFileSync(table, unrelated);

  const dry = run(repo, '--dry-run');
  assert.equal(dry.status, 0);
  assert.equal(readTable(), unrelated, '--dry-run must not change the crontab');
  assert.match(dry.stdout, /^# BEGIN cadran/);
  assert.match(dry.stdout, /# END cadran\n$/);
  const jobs = [
    ['5 0 * * *', 'recurrences-materialize', 'make recurrences-materialize'],
    ['0 3 * * *', 'db-backup', 'make db-backup LABEL=daily'],
    ['30 3 * * *', 'db-backup-prune', 'make db-backup-prune'],
    ['15 6 * * *', 'doctor', 'sh scripts/doctor-scheduled.sh'],
    ['0 4 * * 0', 'idempotency-purge', 'make idempotency-purge'],
  ];
  assert.deepEqual(
    dry.stdout.split('\n').slice(1, -2),
    jobs.map(
      ([when, job, command]) => `${when} cd '${repo}' && sh scripts/cron-run.sh ${job} ${command}`,
    ),
  );

  assert.equal(run(repo).status, 0);
  const installed = readTable();
  assert.ok(installed.startsWith(unrelated), 'other lines stay untouched');
  assert.equal(installed.split('# BEGIN cadran').length - 1, 1);
  assert.equal(run(repo).status, 0);
  assert.equal(readTable(), installed, 'a second run gives the same crontab');

  assert.equal(run(repo, '--remove').status, 0);
  assert.equal(readTable(), unrelated, '--remove deletes the block only');

  assert.equal(run(repo, '--bogus').status, 2);
  assert.equal(run(repo, '--dry-run', '--remove').status, 2);

  for (const unsafe of ['per%cent', "quo'te"]) {
    const bad = makeRepo(unsafe);
    const result = run(bad);
    assert.equal(result.status, 1, `${unsafe} must be refused`);
    assert.equal(readTable(), unrelated);
  }

  // cron-run.sh: one line per run, output kept only for failures, in a private bounded log.
  const cronRepo = makeRepo('cron-repo');
  const logDir = join(cronRepo, 'var', 'log');
  const cronLog = join(logDir, 'cron.log');
  const cronRun = (...args) =>
    spawnSync('sh', [join(cronRepo, 'scripts', 'cron-run.sh'), ...args], {
      encoding: 'utf8',
      cwd: base,
    });
  const utc = '\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\dZ';

  const succeeded = cronRun('db-backup', 'sh', '-c', 'echo private-output; echo noise >&2; pwd');
  assert.equal(succeeded.status, 0, succeeded.stderr);
  assert.equal(succeeded.stdout + succeeded.stderr, '', 'the wrapper prints nothing');
  assert.match(readFileSync(cronLog, 'utf8'), new RegExp(`^${utc} OK db-backup \\d+s\\n$`));
  assert.equal(statSync(logDir).mode & 0o777, 0o700);
  assert.equal(statSync(cronLog).mode & 0o777, 0o600);

  rmSync(cronLog);
  const failed = cronRun(
    'doctor',
    'sh',
    '-c',
    'i=0; while [ $i -lt 30 ]; do i=$((i + 1)); echo "line $i"; done; printf "a\\033[31mb\\r\\007" >&2; exit 3',
  );
  assert.equal(failed.status, 3);
  assert.equal(failed.stdout + failed.stderr, '');
  const failure = readFileSync(cronLog, 'utf8').split('\n');
  assert.match(failure[0], new RegExp(`^${utc} FAIL doctor status=3$`));
  assert.deepEqual(failure.slice(1), [
    ...Array.from({ length: 19 }, (_, index) => `  line ${index + 12}`),
    '  a[31mb',
    '',
  ]);
  assert.equal(statSync(cronLog).mode & 0o777, 0o600);

  const marker = join(base, 'cron-marker');
  for (const job of ['', 'Bad', 'a b', '../x', 'a\nb', 'a'.repeat(41)]) {
    assert.equal(cronRun(job, 'touch', marker).status, 2, JSON.stringify(job));
  }
  assert.ok(!existsSync(marker), 'an invalid job name runs nothing');

  writeFileSync(cronLog, 'x'.repeat(1048575));
  assert.equal(cronRun('a'.repeat(40), 'true').status, 0);
  assert.ok(!existsSync(`${cronLog}.1`), 'below the limit nothing rotates');
  writeFileSync(`${cronLog}.1`, 'older generation');
  writeFileSync(cronLog, 'x'.repeat(1048576));
  assert.equal(cronRun('doctor', 'true').status, 0);
  assert.equal(statSync(`${cronLog}.1`).size, 1048576);
  assert.match(readFileSync(cronLog, 'utf8'), new RegExp(`^${utc} OK doctor \\d+s\\n$`));

  // backup.sh health --strict: warnings fail only with the flag.
  const backups = join(base, 'backups');
  mkdirSync(backups, { mode: 0o700 });
  const health = (...args) =>
    spawnSync('sh', [join(repo, 'scripts', 'backup.sh'), 'health', ...args], {
      encoding: 'utf8',
      env: { ...process.env, CADRAN_BACKUP_DIR: backups },
    });
  const addBackup = (stamp, createdAt) => {
    const stem = join(backups, `cadran-${stamp}-daily`);
    writeFileSync(`${stem}.dump.age`, 'x');
    writeFileSync(
      `${stem}.manifest.json`,
      `{\n  "createdAt": "${createdAt}",\n  "label": "daily",\n  "v": 1\n}\n`,
    );
  };

  assert.equal(health().status, 0);
  assert.equal(health('--strict').status, 1, 'no backup');
  addBackup('20200101-000000', '2020-01-01T00:00:00Z');
  assert.equal(health().status, 0);
  assert.equal(health('--strict').status, 1, 'older than 48 hours');
  addBackup('29990101-000000', new Date().toISOString().replace(/\.\d+Z$/, 'Z'));
  assert.equal(health('--strict').status, 0, 'fresh backup');
  assert.equal(health('--bogus').status, 1);

  // report-scheduled-run.sh: a stubbed `gh` logs each call and answers `issue list` from a file.
  const ghLog = join(base, 'gh.log');
  const ghList = join(base, 'gh-list');
  writeFileSync(
    join(bin, 'gh'),
    `#!/bin/sh\nprintf '%s\\036' "$*" >> "${ghLog}"\nif [ "$2" = list ]; then cat "${ghList}"; fi\n`,
    { mode: 0o755 },
  );
  const report = (result, existing, extraEnv = {}) => {
    writeFileSync(ghLog, '');
    writeFileSync(ghList, existing);
    const out = spawnSync(
      'sh',
      [join(scripts, 'ci', 'report-scheduled-run.sh'), 'Image scan (nightly)', result],
      {
        encoding: 'utf8',
        env: {
          ...env,
          GITHUB_SERVER_URL: 'https://github.com',
          GITHUB_REPOSITORY: 'o/r',
          GITHUB_RUN_ID: '42',
          ...extraEnv,
        },
      },
    );
    return { status: out.status, calls: readFileSync(ghLog, 'utf8').split('\x1e').slice(1, -1) };
  };
  const issueTitle = 'Scheduled run failing: Image scan (nightly)';
  const runUrl = 'https://github.com/o/r/actions/runs/42';
  const today = new Date().toISOString().slice(0, 10);
  // The stub ignores --jq, so it prints what the real command would after filtering.
  const found = '7\n';

  const opened = report('failure', '', { FAILED_JOBS: 'image-scan-strict secrets' });
  assert.equal(opened.status, 0);
  assert.deepEqual(opened.calls, [
    `issue create --title ${issueTitle} --label bug --label area:quality --body The scheduled workflow "Image scan (nightly)" failed on ${today}.\n\nRun: ${runUrl}\nFailed jobs: image-scan-strict secrets`,
  ]);

  const again = report('failure', found);
  assert.deepEqual(again.calls, [`issue comment 7 --body Failed again on ${today}: ${runUrl}`]);

  const recovered = report('success', found);
  assert.deepEqual(recovered.calls, [
    `issue comment 7 --body Recovered in ${runUrl}`,
    'issue close 7',
  ]);

  assert.deepEqual(report('success', '').calls, [], 'nothing to close');
  assert.equal(
    spawnSync('sh', [join(scripts, 'ci', 'report-scheduled-run.sh'), 'x', 'maybe'], { env }).status,
    2,
  );

  // doctor.sh: a stubbed `docker` logs each call. The migration check must run the console through
  // `compose run --rm --no-deps app` (entrypoint), never `compose exec` (no runtime env).
  const dockerLog = join(base, 'docker.log');
  writeFileSync(
    join(bin, 'docker'),
    `#!/bin/sh
printf '%s\\n' "$*" >> "${dockerLog}"
case "$*" in
  *" run "*bin/console*) [ -z "$DOCTOR_MIGRATIONS_PENDING" ] ;;
  *" exec "*bin/console*) echo 'Unable to read the ".env" environment file' >&2; exit 1 ;;
esac
`,
    { mode: 0o755 },
  );
  copyFileSync(join(scripts, 'doctor.sh'), join(repo, 'scripts', 'doctor.sh'));
  const doctor = (extraEnv = {}) => {
    writeFileSync(dockerLog, '');
    const out = spawnSync('sh', [join(repo, 'scripts', 'doctor.sh')], {
      encoding: 'utf8',
      env: { ...env, CADRAN_BACKUP_DIR: backups, ...extraEnv },
    });
    return { lines: out.stdout.split('\n'), calls: readFileSync(dockerLog, 'utf8').split('\n') };
  };

  const upToDate = doctor();
  assert.ok(upToDate.lines.includes('OK migrations'));
  const consoleCalls = upToDate.calls.filter((call) => call.includes('bin/console'));
  assert.equal(consoleCalls.length, 1);
  assert.match(
    consoleCalls[0],
    / run --rm --no-deps app php apps\/api\/bin\/console doctrine:migrations:up-to-date/,
  );
  assert.ok(!upToDate.calls.some((call) => / exec /.test(call) && call.includes('bin/console')));

  const pending = doctor({ DOCTOR_MIGRATIONS_PENDING: '1' });
  assert.ok(pending.lines.some((line) => line.startsWith('FAIL migrations: ')));

  // doctor-scheduled.sh: stubbed doctor.sh, powershell.exe and notify-send log their arguments.
  const sched = join(base, 'sched');
  mkdirSync(join(sched, 'scripts'), { recursive: true });
  copyFileSync(join(scripts, 'doctor-scheduled.sh'), join(sched, 'scripts', 'doctor-scheduled.sh'));
  const notifyLog = join(base, 'notify.log');
  const stubTools = (dir, names) => {
    mkdirSync(dir, { recursive: true });
    for (const name of names) {
      writeFileSync(join(dir, name), `#!/bin/sh\nprintf '%s\\036' "$0|$*" >> "${notifyLog}"\n`, {
        mode: 0o755,
      });
    }
  };
  const plainBin = join(base, 'plain-bin');
  mkdirSync(plainBin);
  for (const tool of ['sh', 'date', 'mkdir', 'chmod', 'sed', 'tr', 'paste', 'cat', 'dirname']) {
    const found = spawnSync('sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).stdout.trim();
    symlinkSync(found, join(plainBin, tool));
  }
  const withNotify = join(base, 'notify-bin');
  stubTools(withNotify, ['notify-send']);
  symlinkSync(join(withNotify, 'notify-send'), join(plainBin, 'notify-send'));
  const fakePowershell = join(base, 'powershell.exe');
  stubTools(base, ['powershell.exe']);

  const scheduled = (doctorOutput, doctorStatus, { powershell, notifySend }) => {
    writeFileSync(notifyLog, '');
    rmSync(join(sched, 'var'), { recursive: true, force: true });
    writeFileSync(
      join(sched, 'scripts', 'doctor.sh'),
      `#!/bin/sh\ncat <<'OUT'\n${doctorOutput}OUT\nexit ${doctorStatus}\n`,
    );
    const dir = join(base, `path-${notifySend}`);
    mkdirSync(dir, { recursive: true });
    for (const tool of ['sh', 'date', 'mkdir', 'chmod', 'sed', 'tr', 'paste', 'cat', 'dirname']) {
      try {
        symlinkSync(join(plainBin, tool), join(dir, tool));
      } catch {
        // already linked by a previous call
      }
    }
    if (notifySend) {
      try {
        symlinkSync(join(withNotify, 'notify-send'), join(dir, 'notify-send'));
      } catch {
        // already linked
      }
    }
    const out = spawnSync('sh', [join(sched, 'scripts', 'doctor-scheduled.sh')], {
      encoding: 'utf8',
      env: { PATH: dir, CADRAN_POWERSHELL: powershell ? fakePowershell : join(base, 'absent.exe') },
    });
    const logFile = join(sched, 'var', 'log', 'doctor.log');
    let log = null;
    try {
      log = readFileSync(logFile, 'utf8');
    } catch {
      // no log written
    }
    return {
      status: out.status,
      log,
      calls: readFileSync(notifyLog, 'utf8').split('\x1e').filter(Boolean),
      logMode: log === null ? null : statSync(logFile).mode & 0o777,
      dirMode: log === null ? null : statSync(join(sched, 'var', 'log')).mode & 0o777,
    };
  };
  const both = { powershell: true, notifySend: true };
  const stamp = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ FAIL /;

  const okRun = scheduled('OK app health\nOK backup\n', 0, both);
  assert.equal(okRun.status, 0);
  assert.equal(okRun.log, null, 'success logs nothing');
  assert.deepEqual(okRun.calls, [], 'success notifies nothing');

  const warnRun = scheduled('OK app health\nWARN cron: no cadran block in /secret/path\n', 0, both);
  assert.equal(warnRun.status, 0);
  assert.equal(warnRun.log, null);
  assert.deepEqual(warnRun.calls, []);

  const one = scheduled(
    'OK app health\nFAIL backup: backup older than 48h in /srv/backups/cadran-x.age\n',
    1,
    both,
  );
  assert.equal(one.status, 1);
  assert.match(one.log, new RegExp(`${stamp.source}backup\\n$`));
  assert.equal(one.logMode, 0o600);
  assert.equal(one.dirMode, 0o700);
  assert.equal(one.calls.length, 1);
  assert.equal(
    one.calls[0].startsWith(`${fakePowershell}|-NoProfile -NonInteractive -Command & { $x = `),
    true,
  );
  assert.ok(one.calls[0].endsWith(`.Show($n) } 'backup'`), one.calls[0]);
  assert.ok(!one.calls[0].includes('/srv'), 'no reason text');
  assert.ok(!one.log.includes('/srv'), 'no reason text in the log');

  const two = scheduled(
    'FAIL app health: down\nOK migrations\nFAIL database size: could not query 1234 EUR\n',
    1,
    both,
  );
  assert.match(two.log, new RegExp(`${stamp.source}app health,database size\\n$`));
  assert.ok(two.calls[0].endsWith(`.Show($n) } 'app health,database size'`));

  const unix = scheduled('FAIL migrations: pending\n', 1, { powershell: false, notifySend: true });
  assert.equal(unix.status, 1);
  assert.equal(unix.calls.length, 1);
  assert.ok(unix.calls[0].endsWith('/notify-send|Cadran: make doctor failed migrations'));
  assert.match(unix.log, new RegExp(`${stamp.source}migrations\\n$`));

  const none = scheduled('FAIL migrations: pending\nFAIL backup: x\n', 1, {
    powershell: false,
    notifySend: false,
  });
  assert.equal(none.status, 1);
  assert.deepEqual(none.calls, []);
  assert.match(none.log, new RegExp(`${stamp.source}migrations,backup\\n$`));

  // OPS-012: the backup scripts follow CADRAN_STACK and CADRAN_SECRETS_DIR. A stubbed `docker` logs
  // each command line and the stack environment it was given; it answers the few calls the restore
  // reads (public recipient, swap result).
  const drillBin = join(base, 'drill-bin');
  const drillLog = join(base, 'drill-docker.log');
  const drillEnvLog = join(base, 'drill-docker-env.log');
  mkdirSync(drillBin);
  writeFileSync(
    join(drillBin, 'docker'),
    `#!/bin/sh
printf '%s\\n' "$*" >> "${drillLog}"
printf '%s|%s|%s\\n' "$CADRAN_STACK" "$CADRAN_SECRETS_DIR" "$CADRAN_HTTPS_PORT" >> "${drillEnvLog}"
case "$*" in
  *age-keygen*) echo age1drillrecipient ;;
  *"cadran_backup:local create pre-restore") [ -z "$DRILL_FAIL_PRE_RESTORE" ] || exit 1 ;;
  *"cadran_backup:local swap") printf 'previous=cadran_previous_20260101000000\\nfailed=cadran_failed_20260101000000\\n' ;;
  *"cadran_backup:local list-previous") echo cadran_previous_20260101000000 ;;
esac
exit 0
`,
    { mode: 0o755 },
  );
  const drillPath = `${drillBin}:${bin}:${process.env.PATH}`;
  const backupRepo = makeRepo('drill-repo');
  copyFileSync(join(scripts, 'restore-drill.sh'), join(backupRepo, 'scripts', 'restore-drill.sh'));
  copyFileSync(join(scripts, 'init-local.sh'), join(backupRepo, 'scripts', 'init-local.sh'));
  copyFileSync(join(scripts, 'doctor.sh'), join(backupRepo, 'scripts', 'doctor.sh'));
  writeFileSync(join(backupRepo, '.env.example'), 'CADRAN_HTTPS_PORT=8443\n');
  mkdirSync(join(backupRepo, 'var', 'docker-secrets'), { recursive: true });
  for (const name of ['db_password', 'backup_recipient']) {
    writeFileSync(join(backupRepo, 'var', 'docker-secrets', name), 'x\n');
  }
  mkdirSync(join(backupRepo, 'apps', 'api', 'migrations'), { recursive: true });
  writeFileSync(join(backupRepo, 'apps', 'api', 'migrations', 'Version20260101000000.php'), '');
  const backupDir = join(base, 'drill-backups-dir');
  mkdirSync(backupDir, { mode: 0o700 });
  const dumpName = 'cadran-20260101-000000-manual.dump.age';
  for (const suffix of ['', '.sha256']) writeFileSync(join(backupDir, dumpName + suffix), 'x');
  writeFileSync(join(backupDir, 'cadran-20260101-000000-manual.manifest.json'), '{}');
  const identityFile = join(base, 'identity.txt');
  writeFileSync(identityFile, 'AGE-SECRET-KEY-TEST\n', { mode: 0o600 });
  const drillEnv = { ...process.env, PATH: drillPath };
  delete drillEnv.CADRAN_STACK;
  delete drillEnv.CADRAN_SECRETS_DIR;
  delete drillEnv.CADRAN_HTTPS_PORT;
  const sh = (script, args, extra = {}, input = undefined) => {
    writeFileSync(drillLog, '');
    writeFileSync(drillEnvLog, '');
    const out = spawnSync('sh', [join(backupRepo, 'scripts', script), ...args], {
      encoding: 'utf8',
      env: {
        ...drillEnv,
        CADRAN_BACKUP_DIR: backupDir,
        FILE: join(backupDir, dumpName),
        IDENTITY: identityFile,
        CONFIRM: 'restore-cadran',
        ...extra,
      },
      input,
    });
    const calls = readFileSync(drillLog, 'utf8').split('\n').filter(Boolean);
    return { ...out, calls, envs: readFileSync(drillEnvLog, 'utf8').split('\n').filter(Boolean) };
  };
  const owner = `${process.getuid()}:${process.getgid()}`;
  const hardened = `--rm --init --name NAME --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges --user ${owner}`;
  const bind = (source, target) => `--mount type=bind,source=${source},target=${target},readonly`;
  const secrets = join(backupRepo, 'var', 'docker-secrets');

  // Default stack: byte for byte the command lines of the personal installation.
  const defaultName = hardened.replace('NAME', 'cadran_backup_run');
  const personalCreate = sh('backup.sh', ['create'], { LABEL: 'manual' });
  assert.equal(personalCreate.status, 0, personalCreate.stderr);
  assert.deepEqual(personalCreate.calls, [
    `run ${defaultName} --network cadran_internal --env CADRAN_APP_VERSION=unknown --env CADRAN_DB_NAME=cadran ` +
      `${bind(join(secrets, 'db_password'), '/run/db_password')} ` +
      `${bind(join(secrets, 'backup_recipient'), '/run/backup_recipient')} ` +
      `--mount type=bind,source=${backupDir},target=/backups cadran_backup:local create manual`,
  ]);
  const personalVerify = sh('backup.sh', ['verify']);
  assert.deepEqual(personalVerify.calls, [
    `run ${defaultName} --network cadran_internal --env CADRAN_DB_NAME=cadran --env CADRAN_LATEST_SCHEMA=DoctrineMigrations\\Version20260101000000 ` +
      `${bind(join(secrets, 'db_password'), '/run/db_password')} ` +
      `${bind(join(backupDir, dumpName), '/restore/backup.dump.age')} ` +
      `${bind(join(backupDir, `${dumpName}.sha256`), '/restore/backup.dump.age.sha256')} ` +
      `${bind(join(backupDir, 'cadran-20260101-000000-manual.manifest.json'), '/restore/backup.manifest.json')} ` +
      `${bind(identityFile, '/run/backup_identity')} cadran_backup:local verify`,
  ]);
  const personalRestore = sh('backup.sh', ['restore'], { CADRAN_RESTORE_SKIP_APP: '1' });
  assert.equal(personalRestore.status, 0, personalRestore.stderr);
  assert.ok(personalRestore.calls.every((call) => call.includes('--network cadran_internal')));
  assert.equal(personalRestore.calls.length, 4, 'verify, pre-restore backup, restore-new, swap');
  const listPrevious = sh(
    'backup.sh',
    ['restore-cleanup'],
    { CADRAN_BACKUP_ALLOW_TEST_STDIN: '1' },
    'no\n',
  );
  assert.equal(
    listPrevious.calls[0],
    `run ${defaultName} --network cadran_internal --env CADRAN_DB_NAME=cadran ` +
      `${bind(join(secrets, 'db_password'), '/run/db_password')} cadran_backup:local list-previous`,
  );

  // A disposable stack: its own network, container name and secrets, nothing of the personal stack.
  const drillSecrets = join(backupRepo, 'var', 'drill-secrets');
  mkdirSync(drillSecrets, { recursive: true });
  writeFileSync(join(drillSecrets, 'db_password'), 'x\n');
  writeFileSync(join(drillSecrets, 'backup_recipient'), 'age1drillrecipient\n');
  const drillStack = { CADRAN_STACK: 'cadran_drill', CADRAN_SECRETS_DIR: './var/drill-secrets' };
  const drillRestore = sh('backup.sh', ['restore'], {
    ...drillStack,
    CADRAN_RESTORE_SKIP_APP: '1',
  });
  assert.equal(drillRestore.status, 0, drillRestore.stderr);
  assert.equal(drillRestore.calls.length, 4);
  for (const call of drillRestore.calls) {
    assert.ok(
      call.startsWith(
        `run ${hardened.replace('NAME', 'cadran_drill_backup_run')} --network cadran_drill_internal `,
      ),
      call,
    );
    assert.ok(call.includes(bind(join(drillSecrets, 'db_password'), '/run/db_password')), call);
    assert.ok(!/cadran_(?!drill|backup:local)/.test(call), call);
  }
  assert.ok(
    drillRestore.calls.some((call) =>
      call.includes(bind(join(drillSecrets, 'backup_recipient'), '/run/backup_recipient')),
    ),
  );
  const drillCompose = sh('backup.sh', ['restore'], drillStack);
  assert.ok(
    drillCompose.calls.some(
      (call) =>
        call.startsWith('compose --project-name cadran_drill ') &&
        call.includes('--env-file ') &&
        call.endsWith('.env.example stop app'),
    ),
    drillCompose.calls.join('\n'),
  );

  // An invalid stack name exits 2 before any Docker call.
  for (const stack of [
    'x',
    'cadran_',
    'cadran-drill',
    'cadran_Drill',
    'cadran_a_b',
    'cadran_a\ncadran',
  ]) {
    const bad = sh('backup.sh', ['create'], { CADRAN_STACK: stack });
    assert.equal(bad.status, 2, JSON.stringify(stack));
    assert.deepEqual(bad.calls, []);
  }

  // make restore-drill: the whole sequence stays on the cadran_drill project, port 8445.
  const drill = sh('restore-drill.sh', ['run']);
  assert.match(drill.stdout, /https:\/\/localhost:8445/);
  assert.equal(statSync(drillSecrets).mode & 0o777, 0o700);
  assert.equal(
    readFileSync(join(drillSecrets, 'backup_recipient'), 'utf8'),
    'age1drillrecipient\n',
    'the recipient comes from the identity, not from the personal secrets',
  );
  assert.equal(statSync(join(drillSecrets, 'backup_recipient')).mode & 0o777, 0o600);
  assert.equal(drill.calls.filter((call) => call.includes('age-keygen')).length, 1);
  for (const call of drill.calls) {
    assert.ok(!/cadran_(internal|db|app|edge|caddy|backup_run)/.test(call), call);
    assert.ok(!/cadran_(?!drill|backup:local|previous|failed)/.test(call), call);
    assert.ok(!call.includes('var/docker-secrets'), call);
  }
  const composeCalls = drill.calls.filter(
    (call) => call.startsWith('compose ') && call !== 'compose version',
  );
  assert.ok(composeCalls.length >= 4);
  for (const call of composeCalls)
    assert.match(call, /^compose --project-name cadran_drill .*--env-file .*\.env\.example /);
  assert.ok(
    drill.calls.some((call) =>
      / run --rm --no-deps app php apps\/api\/bin\/console doctrine:migrations:migrate/.test(call),
    ),
  );
  assert.ok(drill.calls.some((call) => call.endsWith(' up --detach --wait app')));
  drill.calls.forEach((call, index) => {
    if (call.startsWith('compose --project-name')) {
      const [stack, secretsDir, port] = drill.envs[index].split('|');
      assert.equal(`${stack}|${secretsDir}`, 'cadran_drill|./var/drill-secrets', call);
      if (
        / (build|up --detach --wait app|up --detach --wait db) /.test(` ${call} `) ||
        call.endsWith(' build app db')
      ) {
        assert.equal(port, '8445', call);
      }
    }
  });
  assert.ok(drill.stdout.includes('OK app health'), 'doctor result of the drill stack');

  // Refusals happen before any Docker call.
  const refusals = [
    { CADRAN_STACK: 'cadran' },
    { CADRAN_HTTPS_PORT: '8443' },
    { CADRAN_DRILL_STACK: 'cadran' },
    { CADRAN_DRILL_STACK: 'other' },
    { CADRAN_DRILL_PORT: '8443' },
  ];
  for (const extra of refusals) {
    const refused = sh('restore-drill.sh', ['run'], extra);
    assert.equal(refused.status, 1, JSON.stringify(extra));
    assert.deepEqual(refused.calls, []);
  }

  // Cleanup: nothing without a yes; with a yes only the drill project and files go.
  const declined = sh(
    'restore-drill.sh',
    ['cleanup'],
    { CADRAN_BACKUP_ALLOW_TEST_STDIN: '1' },
    'no\n',
  );
  assert.deepEqual(declined.calls, []);
  assert.ok(existsSync(drillSecrets));
  const cleaned = sh(
    'restore-drill.sh',
    ['cleanup'],
    { CADRAN_BACKUP_ALLOW_TEST_STDIN: '1' },
    'yes\n',
  );
  assert.equal(cleaned.status, 0, cleaned.stderr);
  assert.equal(cleaned.calls.length, 2);
  assert.equal(cleaned.calls[0], 'rm --force cadran_drill_backup_run');
  assert.match(
    cleaned.calls[1],
    /^compose --project-name cadran_drill .* down --volumes --remove-orphans$/,
  );
  assert.ok(!existsSync(drillSecrets));
  assert.ok(!existsSync(join(backupRepo, 'var', 'drill-backups')));
  assert.ok(existsSync(secrets), 'the personal secrets are untouched');

  // OPS-013: one backup operation at a time per stack, refused before any Docker call.
  const locked = (lockStack, args, extra = {}) => {
    writeFileSync(drillLog, '');
    mkdirSync(join(backupRepo, 'var'), { recursive: true });
    const out = spawnSync(
      'flock',
      [
        join(backupRepo, 'var', `${lockStack}-backup.lock`),
        'sh',
        join(backupRepo, 'scripts', 'backup.sh'),
        ...args,
      ],
      {
        encoding: 'utf8',
        env: {
          ...drillEnv,
          CADRAN_BACKUP_DIR: backupDir,
          FILE: join(backupDir, dumpName),
          IDENTITY: identityFile,
          CONFIRM: 'restore-cadran',
          ...extra,
        },
      },
    );
    return { ...out, calls: readFileSync(drillLog, 'utf8').split('\n').filter(Boolean) };
  };
  for (const command of [
    'key',
    'create',
    'prune',
    'verify',
    'export-sql',
    'restore',
    'restore-cleanup',
  ]) {
    const busy = locked('cadran', [command]);
    assert.equal(busy.status, 1, command);
    assert.equal(
      busy.stderr,
      'backup: another backup operation is already running for stack cadran\n',
      command,
    );
    assert.deepEqual(busy.calls, [], command);
  }
  for (const command of ['health', 'restore-precheck', 'dir']) {
    const free = locked('cadran', [command]);
    assert.equal(free.status, 0, `${command}: ${free.stderr}`);
  }
  const otherStack = locked('cadran_drill', ['create']);
  assert.equal(otherStack.status, 0, otherStack.stderr);
  assert.equal(otherStack.calls.length, 1);

  // OPS-013: the application stops before the pre-restore backup, so no write falls between them.
  const ordered = sh('backup.sh', ['restore']);
  assert.equal(ordered.status, 0, ordered.stderr);
  const position = (pattern) => ordered.calls.findIndex((call) => pattern.test(call));
  const stopped = position(/^compose .* stop app$/);
  assert.ok(position(/cadran_backup:local verify$/) >= 0);
  assert.ok(position(/cadran_backup:local verify$/) < stopped, 'verification runs first');
  assert.ok(stopped < position(/cadran_backup:local create pre-restore$/));
  assert.ok(
    position(/cadran_backup:local create pre-restore$/) < position(/local restore-new$/),
    ordered.calls.join('\n'),
  );
  assert.deepEqual(ordered.stdout.match(/^Step \d\/\d/gm), [
    'Step 1/5',
    'Step 2/5',
    'Step 3/5',
    'Step 4/5',
    'Step 5/5',
  ]);
  const skipped = sh('backup.sh', ['restore'], { CADRAN_RESTORE_SKIP_APP: '1' });
  assert.match(skipped.stdout, /^Step 2\/5: .*skipped.*CADRAN_RESTORE_SKIP_APP=1/m);

  const noBackup = sh('backup.sh', ['restore'], { DRILL_FAIL_PRE_RESTORE: '1' });
  assert.equal(noBackup.status, 1);
  assert.match(noBackup.calls.at(-1), /^compose .* up --detach --wait app$/);
  assert.ok(!noBackup.calls.some((call) => / (restore-new|drop-new|swap)$/.test(call)));
  assert.match(noBackup.stderr, /the pre-restore backup failed; the live database was not touched/);

  // OPS-013: the backup check names nothing of the personal installation.
  const backupCheck = readFileSync(join(scripts, 'ci', 'check-backup-restore.sh'), 'utf8');
  for (const forbidden of [
    /cadran_internal/,
    /docker-secrets/,
    /cadran_backup_run/,
    /make (--\S+ )*(db-|up\b|migrate)/,
    /docker compose (?!.*--project-name).*--env-file/,
  ]) {
    assert.doesNotMatch(backupCheck, forbidden);
  }

  console.log('Operations script tests passed.');
} finally {
  rmSync(base, { recursive: true, force: true });
}
