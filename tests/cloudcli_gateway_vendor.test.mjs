import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { createGateway } from '../scripts/holyclaude-cloudcli-gateway.mjs';
import { SessionStore } from '../scripts/holyclaude-cloudcli-sessions.mjs';

const vendor = process.env.HOLYCLAUDE_TEST_CLOUDCLI_ROOT;
async function listen(server) {
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return 'http://127.0.0.1:' + server.address().port;
}

test('official auth, plugin RPC, refresh, logout and password rotation through a mounted gateway', { skip: !vendor }, async t => {
  const root = resolve(vendor);
  const require = createRequire(join(root, 'package.json'));
  const load = name => import(pathToFileURL(join(root, 'dist-server/server/modules', name)).href);
  const dir = mkdtempSync(join(process.env.HOLYCLAUDE_FIXTURE_DIR || tmpdir(), 'account-'));
  process.env.DATABASE_PATH = join(dir, 'auth.db');
  const database = await load('database/index.js');
  await database.initializeDatabase();
  const db = new DatabaseSync(process.env.DATABASE_PATH);
  const store = new SessionStore(db);
  const { authRoutes } = await load('auth/auth.module.js');
  const { authenticateToken, authenticateWebSocket } = await load('auth/auth.middleware.js');
  const { createPluginsRouter } = await load('plugins/plugins.routes.js');
  const plugin = createServer((req, res) => res.end(JSON.stringify({ url: req.url, headers: req.headers })));
  await listen(plugin);
  const express = require('express');
  const app = express();
  app.use(express.json());
  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  app.post('/api/browser-use-mcp/tools/browser_list_sessions', (req,res) => res.sendStatus(req.headers.authorization === 'Bearer disposable-mcp' ? 200 : 401));
  app.get('/api/agent/capabilities', (req,res) => res.sendStatus(req.headers['x-api-key'] === 'disposable-agent' ? 200 : 401));
  app.get('/api/transport-headers', authenticateToken, (req, res) => res
    .set('x-accel-buffering', 'no').set('x-upload-request-id', req.headers['x-upload-request-id'] || 'absent').json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/plugins', authenticateToken, createPluginsRouter({
    prepareRpc: async () => ({ port: plugin.address().port, secrets: {} }),
  }));
  app.use((error, req, res, next) => res.status(error.statusCode || 500).json({ error: error.message, code: error.code }));
  const upstream = createServer(app);
  const origin = await listen(upstream);
  const ws = require('ws');
  const wsServer = new ws.WebSocketServer({ server: upstream, verifyClient: ({req}) => !!authenticateWebSocket(req.headers.authorization?.slice(7)) });
  const gateway = createGateway({ origin, mount: '/nested/cloud', store, bcrypt: require('bcrypt'), ws,
    transformChatRequest: value => 'adapted:' + value,
  });
  const base = await listen(gateway) + '/nested/cloud';
  t.after(async () => {
    for (const server of [gateway, upstream, plugin]) {
      server.closeAllConnections();
      await new Promise(done => server.close(done));
    }
    wsServer.close();
    database.closeConnection();
    db.close();
  });
  const post = async (route, body, token) => fetch(base + '/api/auth/' + route, { method: 'POST',
    headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
    body: JSON.stringify(body),
  });
  const credentials = { username: 'fixture', password: 'disposable-password' };
  const register = await (await post('register', credentials)).json();
  const token = register.token;
  assert.match(token, /^hc1\.session\.[\w-]{43}$/);
  assert.equal(authenticateWebSocket(token), null);
  const transport = await fetch(base + '/api/transport-headers', {
    headers: { authorization: 'Bearer ' + token, 'x-upload-request-id': 'fixture-upload' },
  });
  assert.equal(transport.headers.get('x-accel-buffering'), 'no');
  assert.equal(transport.headers.get('x-upload-request-id'), 'fixture-upload');
  assert.equal((await fetch(base + '/health')).status, 200);
  assert.equal((await fetch(base + '/api/browser-use-mcp/tools/browser_list_sessions', { method: 'POST', headers: { authorization: 'Bearer disposable-mcp' } })).status, 200);
  assert.equal((await fetch(base + '/api/agent/capabilities', { headers: { 'x-api-key': 'disposable-agent' } })).status, 200);
  assert.equal((await fetch(base + '/api/system/update', { method: 'POST', headers: { authorization: 'Bearer ' + token } })).status, 409);
  assert.equal((await post('change-password', { currentPassword: 'incorrect', newPassword: 'replacement-password' }, token)).status, 401);
  const privateToken = store.resolve(token).upstream_token;
  const rpc = await fetch(base + '/api/plugins/fixture/rpc/echo?token=' + token + '&day=3');
  const echo = await rpc.text();
  assert.equal(JSON.parse(echo).url, '/echo?day=3');
  assert.ok(!echo.includes(privateToken) && !echo.includes(token));
  assert.equal(rpc.headers.get('x-refreshed-token'), null);
  assert.equal((await (await post('refresh', {}, token)).json()).token, token);
  for (const [path, binary, expected] of [['/ws', false, 'adapted:hello'], ['/ws', true, 'hello'], ['/shell', false, 'hello']]) {
    const accepted = new Promise(done => wsServer.once('connection', done));
    const client = new ws(base.replace('http:', 'ws:') + path + '?token=' + token);
    await new Promise((done, fail) => { client.once('open', done); client.once('error', fail); });
    const peer = await accepted;
    try {
      const received = new Promise(done => peer.once('message', (data, flag) => done([data.toString(), flag])));
      client.send('hello', { binary });
      assert.deepEqual(await received, [expected, binary]);
    } finally { client.terminate(); peer.terminate(); }
  }
  for (const direction of ['client-to-server', 'server-to-client']) {
    const expiring = (await (await post('login', credentials)).json()).token;
    const accepted = new Promise(done => wsServer.once('connection', done));
    const client = new ws(base.replace('http:', 'ws:') + '/ws?token=' + expiring);
    await new Promise((done, fail) => { client.once('open', done); client.once('error', fail); });
    const peer = await accepted;
    try {
      const sender = direction === 'client-to-server' ? client : peer;
      const recipient = direction === 'client-to-server' ? peer : client;
      const messageOrClose = Promise.race([
        new Promise(done => recipient.once('message', () => done('relayed'))),
        new Promise(done => client.once('close', code => done(code))),
      ]);
      db.prepare('UPDATE holyclaude_sessions SET expires_at=0 WHERE id=?').run(store.resolve(expiring).id);
      sender.send('fixture message');
      assert.equal(await messageOrClose, 4001, direction);
    } finally { client.terminate(); peer.terminate(); }
  }
  const secondary = (await (await post('login', credentials)).json()).token;
  assert.equal((await post('logout', {}, secondary)).status, 200);
  assert.equal((await post('refresh', {}, secondary)).status, 401);
  const socket = new ws(base.replace('http:', 'ws:') + '/shell?token=' + token);
  await new Promise((done, fail) => { socket.once('open', done); socket.once('error', fail); });
  const closed = new Promise(done => socket.once('close', done));
  assert.equal((await post('change-password', { currentPassword: credentials.password, newPassword: 'replacement-password' }, token)).status, 200);
  assert.equal(await closed, 4001);
  assert.equal((await post('refresh', {}, token)).status, 401);
  assert.equal((await post('login', credentials)).status, 401);
  assert.equal((await post('login', { ...credentials, password: 'replacement-password' })).status, 200);
});
