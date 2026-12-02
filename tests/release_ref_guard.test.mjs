import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('release guards distinguish the approved parent from the previous published tag', () => {
  const workflow = readFileSync('.github/workflows/docker-publish.yml', 'utf8').replaceAll('\r\n', '\n');
  const start = workflow.indexOf('          baseline="');
  const end = workflow.indexOf('          if [[ "${GITHUB_REF_TYPE}" == "tag" ]]; then', start);
  assert.ok(start >= 0 && end > start);
  const guard = workflow.slice(start, end).replace(/^ {10}/gm, '');
  const selectionStart = workflow.indexOf('          if [[ "${GITHUB_REF_TYPE}" == "tag" ]]; then');
  const selectionEnd = workflow.indexOf('          test "$(git log -1 --format=%s)"', selectionStart);
  const tagGuardEnd = workflow.indexOf('          as_of=', end);
  assert.ok(selectionStart >= 0 && selectionEnd > selectionStart && selectionEnd < start && tagGuardEnd > end);
  const selection = workflow.slice(selectionStart, selectionEnd);
  const tagGuard = workflow.slice(end, tagGuardEnd);
  const approved = '4c6e1ac32598578075603dbe6c100f766e824a25';
  const previous = '19a63d11951e6d87e1a92ebbdcf855ce76dbd1be';
  assert.equal(guard.match(/^baseline="([0-9a-f]{40})"/m)?.[1], approved);
  assert.ok(guard.includes(`git rev-parse 'v1.7.0^{commit}')" = "${previous}"`));
  const subject = workflow.match(/^\s*test "\$\(git log -1 --format=%s\)" = "\$\{release\}"$/m)?.[0].trim();
  assert.ok(subject);
  const root = mkdtempSync(join(tmpdir(), 'holyclaude-release-ref-'));
  function git(...args) {
    const result = spawnSync('git', ['-c', 'user.name=Release Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', '-c', `core.hooksPath=${join(root, 'no-hooks')}`, ...args], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  try {
    git('init', '-q');
    writeFileSync(join(root, 'input'), 'previous release\n');
    git('add', 'input'); git('commit', '-qm', 'v1.7.0');
    const tag = git('rev-parse', 'HEAD'); git('tag', 'v1.7.0');
    writeFileSync(join(root, 'input'), 'workflow maintenance\n');
    git('add', 'input'); git('commit', '-qm', 'ci: release workflow');
    const parent = git('rev-parse', 'HEAD');
    writeFileSync(join(root, 'input'), 'next release\n');
    git('add', 'input'); git('commit', '-qm', 'v1.7.1');
    const releaseHead = git('rev-parse', 'HEAD');
    git('branch', '-M', 'master');
    git('remote', 'add', 'origin', root);
    const script = `set -euo pipefail\n${selection}\n${subject}\n${guard.replaceAll(approved, parent).replaceAll(previous, tag)}\n${tagGuard}`;
    const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
    const run = (refType = 'branch', refName = 'release/v1.7.1', sha = releaseHead) => spawnSync(bash, ['-c', script], {
      cwd: root, encoding: 'utf8', env: { ...process.env, GITHUB_REF_TYPE: refType, GITHUB_REF_NAME: refName, GITHUB_SHA: sha },
    });
    assert.equal(run().status, 0, 'maintenance after the previous tag must be allowed');
    assert.equal(run('tag', 'v1.7.1').status, 0, 'tag must match the release at origin/master');
    assert.notEqual(run('tag', 'v1.7.1', parent).status, 0, 'tag with a different SHA must be rejected');
    assert.notEqual(run('branch', 'master').status, 0, 'ordinary branches must be rejected');
    assert.notEqual(run('branch', 'release/v1.7.2').status, 0, 'release branch must match the commit subject');
    git('tag', '-f', 'v1.7.0', parent);
    assert.notEqual(run().status, 0, 'a moved previous tag must be rejected');
    git('tag', '-f', 'v1.7.0', tag);
    git('commit', '--allow-empty', '-qm', 'v1.7.1');
    assert.notEqual(run().status, 0, 'a release from an unapproved immediate parent must be rejected');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
