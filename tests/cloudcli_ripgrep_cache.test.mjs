import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const lock = JSON.parse(readFileSync(new URL('../vendor/locks/cloudcli-1.37.11/package-lock.json', import.meta.url)));
const hashes = {
  x64: 'sha512-mQ3bVrUpnD2vs7QT0vX90Lt0cnUq467uFtEktIdsJJmW296RoSULRGqWgzG1AKxyBpNDD6l4ZO4qKf6SgyC23Q==',
  arm64: 'sha512-lQ/5zTG++U0E3IhVgS4EPTTn/U4okncaRMM5GOFfOYZywS4nuD31GhkHbNYlDk5CuDC68+hYJ0/eQeyCKJDA+g==',
};

test('CloudCLI locks both Linux ripgrep binaries through the official optional packages', () => {
  const wrapper = lock.packages['node_modules/@vscode/ripgrep'];
  for (const [arch, integrity] of Object.entries(hashes)) {
    const name = '@vscode/ripgrep-linux-' + arch;
    const binary = lock.packages['node_modules/' + name];
    assert.equal(wrapper.optionalDependencies[name], binary.version);
    assert.equal(binary.integrity, integrity);
    assert.deepEqual(binary.cpu, [arch]);
    assert.deepEqual(binary.os, ['linux']);
    assert.equal(binary.optional, true);
    assert.equal(binary.resolved, 'https://registry.npmjs.org/' + name + '/-/ripgrep-linux-' + arch + '-' + binary.version + '.tgz');
  }
});
