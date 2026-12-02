import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('requires the fixed Bookworm libde265 runtime package in every candidate', () => {
  assert.match(readFileSync('Dockerfile', 'utf8'), /RUN apt-get update && apt-get upgrade -y/);
  const checks = readFileSync('tests/browser_runtime_container_checks.sh', 'utf8');
  assert.match(checks, /dpkg-query -W -f='\$\{Version\}' libde265-0/);
});

test('enforces the Bookworm libde265 security revision floor', { skip: process.platform !== 'linux' }, () => {
  const checks = readFileSync('tests/browser_runtime_container_checks.sh', 'utf8');
  assert.match(checks, /^  assert_libde265_version$/m);
  const functions = ['assert_libde265_version', 'evidence'].map(name =>
    checks.match(new RegExp(`^${name}\\(\\) \\{[\\s\\S]*?^\\}`, 'm'))[0],
  );
  const script = [
    'set -eu',
    ...functions,
    'dpkg-query() { [[ "$3" == libde265-0 ]] || return 1; printf "%s" "$TEST_VERSION"; }',
    'assert_libde265_version',
  ].join('\n');
  const base = '1.0.11-1+deb12u';
  for (const [version, accepted] of [
    [base + '4', true], [base + '5', true], [base + '10', true],
    [base + '3', false], [base + '0', false], [base + '04', false],
    [base, false], [base + '4~rc1', false], [base + '4+b1', false],
    ['1.0.12-1+deb12u4', false], ['1.0.11-2+deb12u4', false],
    ['1.0.11-1+deb13u4', false], ['1:1.0.11-1+deb12u4', false], ['', false],
  ]) {
    const run = spawnSync('bash', ['-c', script], {
      encoding: 'utf8', env: { ...process.env, TEST_VERSION: version },
    });
    assert.ifError(run.error);
    assert.equal(run.status, accepted ? 0 : 1, JSON.stringify({ version, stderr: run.stderr }));
    if (accepted) assert.ok(run.stdout.includes(`libde265_version=${version}`));
  }
});

test('does not carry exceptions for the superseded libde265 package', () => {
  const ledger = JSON.parse(readFileSync('security/advisory-reviews.json', 'utf8'));
  const stale = ledger.reviews.filter((review) =>
    review.component?.versions?.includes('1.0.11-1+deb12u2') &&
    review.component?.names?.some((name) => name.startsWith('libde265')),
  );
  assert.deepEqual(stale, []);
});
