import test from 'node:test';
import assert from 'node:assert/strict';
import { fork, spawnSync } from 'node:child_process';
import { access, mkdtemp, mkdir } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

async function freePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

test('service serves the mounted gateway and closes its private backend on shutdown', {
  skip: !process.env.CLOUDCLI_VENDOR_ROOT, timeout: 45000,
}, async t => {
  const profile = await mkdtemp(join(tmpdir(), 'holyclaude-service-'));
  await mkdir(join(profile, '.cloudcli'));
  const port = await freePort();
  const privatePort = await freePort();
  const env = Object.fromEntries(['PATH','SystemRoot','WINDIR','ComSpec','PATHEXT','TEMP','TMP','CLOUDCLI_VENDOR_ROOT','CHROME_PATH','NODE_PATH','HOLYCLAUDE_CHROMIUM_BINARY','LD_LIBRARY_PATH'].map(k => [k, process.env[k]]).filter(([,v]) => v));
  async function start(publicPort = port, backendPort = privatePort) {
    const child = fork(new URL('../scripts/holyclaude-cloudcli-cli.mjs', import.meta.url), ['start', '--port', String(publicPort), '--database-path', join(profile, 'custom.db')], {
      cwd: profile, stdio: ['ignore','inherit','inherit','ipc'], env: { ...env, HOME: profile, USERPROFILE: profile,
        APPDATA: profile, LOCALAPPDATA: profile, HOST: '127.0.0.1',
        ...(backendPort === null ? {} : { HOLYCLAUDE_CLOUDCLI_PRIVATE_PORT: String(backendPort) }), HOLYCLAUDE_BASE_PATH: '/nested', CI: '1' },
    });
    t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill(); });
    const exit = once(child, 'exit');
    await Promise.race([once(child, 'message'), exit.then(([code]) => { throw Error('Service exited before ready: ' + code); })]);
    return async () => {
      child.send('shutdown');
      assert.deepEqual(await exit, [0, null]);
    };
  }
  let stop = await start();
  const base = 'http://127.0.0.1:' + port;
  const mountRoot = await fetch(base + '/nested?view=chat', { redirect: 'manual' });
  assert.equal(mountRoot.status, 308);
  assert.equal(mountRoot.headers.get('location'), '/nested/?view=chat');
  assert.match(await (await fetch(base + '/nested/')).text(), /nested\/holyclaude-client.js/);
  assert.equal((await fetch(base + '/nested/api/projects')).status, 401);
  assert.equal((await (await fetch('http://127.0.0.1:' + privatePort + '/health')).json()).version, '1.37.11');
  const auth = base + '/nested/api/auth/';
  const register = await fetch(auth + 'register', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'fixture', password: 'disposable-password' }),
  });
  const { token } = await register.json();
  await access(join(profile, 'custom.db'));
  assert.match(token, /^hc1\.session\./);
  const headers = { authorization: 'Bearer ' + token };
  await stop();
  await assert.rejects(fetch('http://127.0.0.1:' + privatePort + '/health'));
  stop = await start();
  assert.equal((await fetch(auth + 'user', { headers })).status, 200);
  assert.equal((await fetch(auth + 'logout', { method: 'POST', headers })).status, 200);
  await stop();
  stop = await start();
  assert.equal((await fetch(auth + 'user', { headers })).status, 401);
  await stop();
  stop = await start(3002, null);
  assert.equal((await fetch('http://127.0.0.1:3002/nested/health')).status, 200);
  await stop();
});

test('public CloudCLI command retains version reporting and redirects self-update to Docker', {skip: !process.env.CLOUDCLI_VENDOR_ROOT}, () => {
  const command = fileURLToPath(new URL('../scripts/holyclaude-cloudcli-cli.mjs', import.meta.url));
  const run = args => spawnSync(process.execPath, [command, ...args], {encoding: 'utf8'});
  const version = run(['--version']);
  assert.equal(version.status, 0);
  assert.match(version.stdout, /1\.37\.11/);
  const update = run(['--port', '3001', 'update']);
  assert.equal(update.status, 0);
  assert.match(update.stdout, /docker compose pull/);
});

test('delegated commands match official help, option ordering and unknown command behavior', { skip: !process.env.CLOUDCLI_VENDOR_ROOT }, async () => {
  const home = await mkdtemp(join(tmpdir(), 'holyclaude-cli-options-'));
  const command = fileURLToPath(new URL('../scripts/holyclaude-cloudcli-cli.mjs', import.meta.url));
  const official = join(process.env.CLOUDCLI_VENDOR_ROOT, 'dist-server/server/modules/cli/cli.js');
  const run = (file, args) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [file, ...args], { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } });
    return { status, stdout, stderr };
  };
  for (const args of [['--help'], ['--port=3487', 'info', '--database-path=nonexistent-fixture-db'],
    ['--unknown-option', '--version'], ['unknown-command', '--unknown-option'], ['sandbox', '--help']]) {
    assert.deepEqual(run(command, args), run(official, args));
  }
});
