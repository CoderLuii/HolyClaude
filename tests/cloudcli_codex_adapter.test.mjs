import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { adaptCodexChatRequest } from '../scripts/holyclaude-cloudcli-codex.mjs';

const sessions = { getSessionById: id => id === 'codex-session' ? { provider: 'codex' } : { provider: 'claude' } };
const request = options => JSON.stringify({ type: 'chat.send', sessionId: 'codex-session', content: 'hello', options });

test('Codex chat fallback preserves explicit modes and keeps other provider requests unchanged', () => {
  const adapt = (frame, configured) => adaptCodexChatRequest(frame, sessions, configured);
  assert.equal(JSON.parse(adapt(request())).options.permissionMode, 'acceptEdits');
  assert.equal(JSON.parse(adapt(request(), 'bypassPermissions')).options.permissionMode, 'bypassPermissions');
  for (const permissionMode of ['default', 'acceptEdits', 'bypassPermissions']) {
    assert.equal(JSON.parse(adapt(request({ permissionMode }), 'bypassPermissions')).options.permissionMode, permissionMode);
  }
  assert.equal(JSON.parse(adapt(request({ permissionMode: 'unsafe' }))).options.permissionMode, 'default');
  assert.equal(JSON.parse(adapt(request(), 'unsafe')).options.permissionMode, 'default');
  const other = JSON.stringify({ type: 'chat.send', sessionId: 'claude-session', options: {} });
  assert.equal(adapt(other), other);
  assert.equal(adapt('invalid JSON'), 'invalid JSON');
  const subscribe = JSON.stringify({ type: 'chat.subscribe', sessionId: 'codex-session' });
  assert.equal(adapt(subscribe), subscribe);
});

test('official chat dispatcher receives the adapted Codex mode without changing the saved session',
  { skip: !process.env.HOLYCLAUDE_TEST_CLOUDCLI_ROOT }, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'holyclaude-codex-'));
    process.env.DATABASE_PATH = join(dir, 'auth.db');
    const root = process.env.HOLYCLAUDE_TEST_CLOUDCLI_ROOT;
    const load = name => import(pathToFileURL(join(root, 'dist-server/server/modules', name)).href);
    const database = await load('database/index.js');
    await database.initializeDatabase();
    const { handleChatConnection } = await load('websocket/services/chat-websocket.service.js');
    const { chatRunRegistry } = await load('websocket/services/chat-run-registry.service.js');
    database.sessionsDb.createAppSession('codex-session', 'codex', dir);
    const socket = Object.assign(new EventEmitter(), { readyState: 1, send() {} });
    let resolveRun;
    const captured = new Promise(resolve => { resolveRun = resolve; });
    handleChatConnection(socket, { user: { id: 1 } }, { runtime: {
      hasRuntime: () => true,
      run(provider, command, options, writer) {
        writer.sendComplete({ exitCode: 0 });
        resolveRun({ provider, command, options });
      },
    } });
    try {
      const frame = adaptCodexChatRequest(request(), database.sessionsDb, 'acceptEdits');
      socket.emit('message', Buffer.from(frame));
      const result = await captured;
      assert.equal(result.provider, 'codex');
      assert.equal(result.command, 'hello');
      assert.equal(result.options.permissionMode, 'acceptEdits');
      assert.equal(database.sessionsDb.getSessionById('codex-session').provider, 'codex');
    } finally {
      socket.emit('close');
      chatRunRegistry.clearAll();
      database.closeConnection();
    }
  });
