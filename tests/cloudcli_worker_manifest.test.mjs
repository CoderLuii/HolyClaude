import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const worker = await readFile(new URL('../scripts/holyclaude-cloudcli-worker.js', import.meta.url), 'utf8');

for (const mount of ['', '/nested/cloud']) {
  test(`CloudCLI manifest is network-first with a scoped offline fallback at ${mount || '/'}`, async () => {
    const scope = 'https://cloud.example' + mount + '/';
    const listeners = new Map();
    const entries = new Map();
    let offline = false;
    const network = async () => {
      if (offline) throw new TypeError('Network unavailable');
      return Response.json({ scope, source: 'network' });
    };
    runInNewContext(worker, {
      URL, Response, fetch: network,
      self: { registration: { scope }, addEventListener: (name, listener) => listeners.set(name, listener), skipWaiting() {} },
      caches: { async open(name) {
        assert.equal(name, 'holyclaude-v1:' + scope);
        return {
          async add(url) { entries.set(String(url), Response.json({ scope, source: 'install' })); },
          async match(request) { return entries.get(request.url)?.clone(); },
        };
      } },
    });
    await new Promise(resolve => listeners.get('install')({ waitUntil: resolve }));
    const request = (url, method = 'GET') => {
      let response;
      listeners.get('fetch')({ request: new Request(url, { method, headers: { authorization: 'Bearer disposable' } }),
        respondWith(value) { response = value; } });
      return response;
    };
    const manifest = scope + 'manifest.json';
    const online = request(manifest);
    assert.ok(online, 'The worker must handle manifest requests');
    assert.deepEqual(await (await online).json(), { scope, source: 'network' });
    offline = true;
    assert.deepEqual(await (await request(manifest)).json(), { scope, source: 'install' });
    assert.equal(request(manifest, 'POST'), undefined);
    assert.equal(request(scope + 'api/providers/claude/models'), undefined);
    assert.equal(request(scope + 'neighbor/manifest.json'), undefined);
    assert.deepEqual([...entries.keys()], [manifest]);
  });
}
