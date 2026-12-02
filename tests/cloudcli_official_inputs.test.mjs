import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validateRegistryLock, verifyOfficialInputs } from '../scripts/verify-cloudcli-official-inputs.mjs';

const directory = 'vendor/locks/cloudcli-1.37.11/';
const manifest = JSON.parse(readFileSync(directory + 'package.json'));
const lock = JSON.parse(readFileSync(directory + 'package-lock.json'));

test('official CloudCLI graph binds image hashes, registry archives, native targets and lifecycle scripts', () => {
  assert.ok(verifyOfficialInputs() > 0);
});

test('official CloudCLI graph rejects git inputs, missing integrity, changed hooks and missing native targets', () => {
  for (const mutate of [
    value => { value.packages['node_modules/bcrypt'].resolved = 'git+https://github.com/example/changed.git'; },
    value => { delete value.packages['node_modules/bcrypt'].integrity; },
    value => { delete value.packages['node_modules/@vscode/ripgrep-linux-arm64']; },
    value => { value.packages['node_modules/@vscode/ripgrep-linux-x64'].version = '0.0.0'; },
  ]) {
    const changed = structuredClone(lock);
    mutate(changed);
    assert.throws(() => validateRegistryLock(manifest, changed));
  }
  const changed = structuredClone(manifest);
  changed.allowScripts['unexpected@1.0.0'] = true;
  assert.throws(() => validateRegistryLock(changed, lock));
});
