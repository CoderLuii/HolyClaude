import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function validateRegistryLock(manifest, lock) {
  const name = '@cloudcli-ai/cloudcli';
  const version = manifest.dependencies?.[name];
  assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.equal(manifest.private, true);
  assert.deepEqual(manifest.dependencies, { [name]: version });
  assert.equal(lock.lockfileVersion, 3);
  assert.deepEqual(lock.packages[''].dependencies, manifest.dependencies);
  assert.equal(lock.packages['node_modules/' + name].version, version);
  assert.equal(lock.packages['node_modules/' + name].resolved,
    `https://registry.npmjs.org/${name}/-/cloudcli-${version}.tgz`);
  const hooks = {};
  for (const dependency of [name, 'bcrypt', 'better-sqlite3', 'node-pty']) {
    hooks[dependency + '@' + lock.packages['node_modules/' + dependency].version] = true;
  }
  assert.deepEqual(manifest.allowScripts, hooks);
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (!path) continue;
    assert.equal(entry.link, undefined, path + ': local links are not registry inputs');
    const url = new URL(entry.resolved);
    assert.equal(url.origin, 'https://registry.npmjs.org', path);
    assert.equal(url.username + url.password + url.search + url.hash, '', path);
    assert.match(entry.integrity, /^sha512-[A-Za-z0-9+/]+={0,2}$/, path);
    assert.equal(Buffer.from(entry.integrity.slice(7), 'base64').length, 64, path);
  }
  const ripgrepVersion = lock.packages['node_modules/@vscode/ripgrep'].version;
  for (const arch of ['x64', 'arm64']) {
    const native = lock.packages['node_modules/@vscode/ripgrep-linux-' + arch];
    assert.ok(native, 'missing Linux ripgrep target ' + arch);
    assert.equal(native.version, ripgrepVersion);
    assert.ok(native.os.includes('linux') && native.cpu.includes(arch));
    assert.equal(native.optional, true);
  }
  return Object.keys(lock.packages).length - 1;
}

export function verifyOfficialInputs(root = process.cwd()) {
  const dockerfile = readFileSync(join(root, 'Dockerfile'), 'utf8');
  const version = dockerfile.match(/^ARG CLOUDCLI_VERSION=(\S+)$/m)?.[1];
  const directory = `vendor/locks/cloudcli-${version}/`;
  const sources = {};
  for (const file of ['package.json', 'package-lock.json']) {
    const source = readFileSync(join(root, directory, file));
    const sha256 = createHash('sha256').update(source).digest('hex');
    const escapedName = file.replaceAll('.', '\\.');
    assert.match(dockerfile, new RegExp(`echo "${sha256}  ${escapedName}" \\| sha256sum -c -`), file);
    sources[file] = JSON.parse(source);
  }
  const lock = sources['package-lock.json'];
  assert.equal(sources['package.json'].dependencies['@cloudcli-ai/cloudcli'], version);
  assert.ok(dockerfile.includes(lock.packages['node_modules/@cloudcli-ai/cloudcli'].integrity));
  return validateRegistryLock(sources['package.json'], lock);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(`Verified ${verifyOfficialInputs()} official CloudCLI registry inputs`);
}
