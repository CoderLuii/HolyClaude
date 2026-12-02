import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createPublicHandler } from '../scripts/holyclaude-cloudcli-public.mjs';

test('mounted shell and manifest preserve original assets and keep worker scope local', { skip: !process.env.HOLYCLAUDE_TEST_CLOUDCLI_ROOT }, async t => {
  const dist = join(process.env.HOLYCLAUDE_TEST_CLOUDCLI_ROOT, 'dist');
  const mount = '/nested/cloud';
  const handler = await createPublicHandler(dist, mount);
  const server = createServer((req, res) => handler(req, res, new URL(req.url, 'http://local').pathname.slice(mount.length)));
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise(done => server.close(done)));
  const get = path => fetch('http://127.0.0.1:' + server.address().port + mount + path);
  const shell = await (await get('/session/example')).text();
  assert.ok(shell.includes(mount + '/holyclaude-client.js'));
  const asset = shell.match(/src="\/nested\/cloud(\/assets\/index-[^"]+.js)"/)[1];
  assert.deepEqual(Buffer.from(await (await get(asset)).arrayBuffer()), await readFile(join(dist, asset)));
  const manifest = await (await get('/manifest.json')).json();
  assert.equal(manifest.scope, mount + '/');
  assert.ok(manifest.icons.every(icon => icon.src.startsWith(manifest.scope)));
  assert.equal((await get('/sw.js')).headers.get('service-worker-allowed'), manifest.scope);
  assert.ok((await (await get('/holyclaude-fonts.css')).text()).includes('url(' + mount + '/assets/KaTeX'));
  assert.equal((await get('/missing.txt')).status, 404);
});
