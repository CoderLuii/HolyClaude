import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { installRunNotifications } from '../scripts/holyclaude-cloudcli-notifications.mjs';

test('Codex settled runs retain Apprise completion, failure and cancellation without a browser', () => {
  let listener;
  const calls = [];
  const runs = new Map();
  const stop = installRunNotifications({
    onRunSettled: callback => { listener = callback; return () => { listener = null; }; },
    chatRunRegistry: { getRun: id => runs.get(id), replayEvents: id => runs.get(id).events },
    sessionsDb: { getSessionById: () => ({ custom_name: ' A\0 project\nname ' }) },
    spawn: (...args) => { calls.push(args); return Object.assign(new EventEmitter(), { unref() {} }); },
  });
  const complete = (id, terminal, preceding = []) => {
    runs.set(id, { provider: 'codex', status: 'completed', events: [...preceding, terminal] });
    listener(id);
  };
  complete('done', { kind: 'complete', exitCode: 0 });
  assert.deepEqual(calls[0][1], ['stop', '--provider', 'codex', '--session-id', 'done',
    '--session-name', 'A project name', '--reason', 'completed']);
  complete('failed', { kind: 'complete', exitCode: 1 }, [{ kind: 'error', text: '  Bad\0\nrequest  ' }]);
  assert.deepEqual(calls[1][1], ['error', '--provider', 'codex', '--session-id', 'failed',
    '--session-name', 'A project name', '--error', 'Bad request']);
  complete('cancelled', { kind: 'complete', exitCode: 0, aborted: true });
  assert.ok(calls[2][1].includes('cancelled'));
  listener('cancelled');
  assert.equal(calls.length, 3, 'the same completed run must not notify twice');
  runs.set('other', { provider: 'claude', status: 'completed', events: [{ kind: 'complete', exitCode: 0 }] });
  listener('other');
  assert.equal(calls.length, 3, 'Claude keeps its existing CLI hook');
  assert.equal(calls[0][0], '/usr/local/bin/notify.py');
  assert.equal(calls[0][2].shell, false);
  stop();
  assert.equal(listener, null);
});

test('official run registry emits notifications for an unattended run and before queued replacement',
  { skip: !process.env.HOLYCLAUDE_TEST_CLOUDCLI_ROOT }, async () => {
    process.env.DATABASE_PATH = join(mkdtempSync(join(tmpdir(), 'holyclaude-notification-')), 'auth.db');
    const root = process.env.HOLYCLAUDE_TEST_CLOUDCLI_ROOT;
    const load = name => import(pathToFileURL(join(root, 'dist-server/server/modules', name)).href);
    const database = await load('database/index.js');
    await database.initializeDatabase();
    const { onRunSettled, chatRunRegistry } = await load('websocket/services/chat-run-registry.service.js');
    const calls = [];
    const stop = installRunNotifications({ onRunSettled, chatRunRegistry, sessionsDb: database.sessionsDb,
      spawn: (...args) => { calls.push(args); return Object.assign(new EventEmitter(), { unref() {} }); },
    });
    let second;
    const stopQueue = onRunSettled(id => {
      if (calls.length === 1) second = chatRunRegistry.startRun({ appSessionId: id, provider: 'codex', userId: 1 });
    });
    try {
      const first = chatRunRegistry.startRun({ appSessionId: 'unattended', provider: 'codex', userId: 1 });
      first.writer.sendComplete({ exitCode: 0 });
      await Promise.resolve();
      assert.equal(calls.length, 1);
      assert.ok(second, 'next queued run can start after the first notification');
      second.writer.send({ kind: 'error', text: 'Fixture provider failure' });
      second.writer.sendComplete({ exitCode: 1 });
      await Promise.resolve();
      assert.equal(calls.length, 2);
      assert.equal(calls[1][1][0], 'error');
      assert.ok(calls[1][1].includes('Fixture provider failure'));
    } finally {
      stop();
      stopQueue();
      chatRunRegistry.clearAll();
      database.closeConnection();
    }
  });
