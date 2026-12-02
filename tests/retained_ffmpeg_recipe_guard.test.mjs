import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('retained FFmpeg guard accepts a separately reviewed base and rejects recipe changes', t => {
  const workflow = readFileSync('.github/workflows/docker-publish.yml', 'utf8');
  const extractor = workflow.match(/          extract_ffmpeg_stage\(\) \{[\s\S]*?\n          \}/)?.[0];
  assert.ok(extractor);
  const baseline = spawnSync('git', ['show', '20e9e10681aec9b091bb54da8755f8a1c59f69bb:Dockerfile'], { encoding: 'utf8' });
  assert.equal(baseline.status, 0, baseline.stderr);
  const root = mkdtempSync(join(tmpdir(), 'holyclaude-ffmpeg-guard-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const oldFile = join(root, 'baseline');
  const currentFile = join(root, 'current');
  writeFileSync(oldFile, baseline.stdout.replaceAll('\r\n', '\n'));
  const source = readFileSync('Dockerfile', 'utf8').replaceAll('\r\n', '\n');
  const bash = process.platform === 'win32' ? 'C:\\Program Files\\Git\\bin\\bash.exe' : 'bash';
  const shellPath = path => process.platform === 'win32'
    ? path.replaceAll('\\', '/').replace(/^([A-Za-z]):/, (_, drive) => '/' + drive.toLowerCase()) : path;
  const compare = candidate => {
    writeFileSync(currentFile, candidate);
    return spawnSync(bash, ['-c', `${extractor}\nextract_ffmpeg_stage "$1" > "$3/old"\nextract_ffmpeg_stage "$2" > "$3/new"\ncmp "$3/old" "$3/new"`,
      '_', ...[oldFile, currentFile, root].map(shellPath)], { encoding: 'utf8', windowsHide: true });
  };
  const accepted = compare(source);
  assert.equal(accepted.status, 0, accepted.stdout + accepted.stderr);
  const modified = source.replace('COPY --chmod=0755 scripts/build-ffmpeg-security-backport.sh',
    'COPY --chmod=0777 scripts/build-ffmpeg-security-backport.sh');
  assert.notEqual(modified, source);
  assert.notEqual(compare(modified).status, 0, 'A changed legacy recipe must fail');
  const otherImage = source.match(/^FROM (python:\S+)/m)?.[1];
  assert.ok(otherImage, 'A second reviewed base is needed for the rebinding regression');
  const header = /^FROM node:[^\n]+ AS ffmpeg-security-builder$/m;
  assert.notEqual(compare(source.replace(header, `FROM ${otherImage} AS ffmpeg-security-builder`)).status, 0,
    'A different already-reviewed base must not replace the FFmpeg base');
  assert.notEqual(compare(source.replace(header, line => line.replace('FROM ', 'FROM --platform=linux/amd64 '))).status, 0,
    'An explicit platform must not silently replace native architecture selection');
  assert.notEqual(compare(source.replace('AS ffmpeg-security-builder', 'AS renamed-builder')).status, 0,
    'A missing retained stage must fail');
});
