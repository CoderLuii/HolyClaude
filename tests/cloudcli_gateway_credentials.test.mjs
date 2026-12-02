import assert from 'node:assert/strict';
import test from 'node:test';
import { forwardCredentials, mountedTarget } from '../scripts/holyclaude-cloudcli-gateway.mjs';

test('plugin request retains ordinary query arguments and receives neither credential in its URL', () => {
  const request = forwardCredentials('/api/plugins/project-stats/proxy/chart?token=public&day=3&token=other', {
    authorization: 'Bearer public', cookie: 'session=public', host: 'public.example',
    'content-type': 'application/json', 'x-forwarded-authorization': 'Bearer public',
  }, 'private');
  assert.equal(request.path, '/api/plugins/project-stats/proxy/chart?day=3');
  assert.deepEqual(request.headers, { 'content-type': 'application/json', authorization: 'Bearer private' });
});

test('mounted target parsing rejects malformed and absolute targets before dispatch', () => {
  for (const target of [null, 'http://[', '//host/path', '/x\\host', '/mount-other/ws']) {
    assert.equal(mountedTarget(target, '/mount'), null);
  }
  assert.equal(mountedTarget('/mount/ws?token=value', '/mount').pathname, '/mount/ws');
});

test('voice provider credentials stay on voice routes and upload correlation survives forwarding', () => {
  const headers = { 'x-voice-api-key': 'voice-only-secret', 'x-voice-stt-model': 'transcribe',
    'x-voice-tts-model': 'speech', 'x-voice-tts-voice': 'voice', 'x-voice-tts-format': 'mp3',
    'x-upload-request-id': 'fixture-upload' };
  const voice = forwardCredentials('/api/voice/transcribe', headers, 'private');
  for (const [key, value] of Object.entries(headers)) assert.equal(voice.headers[key], value);
  const plugin = forwardCredentials('/api/plugins/project-stats/proxy', headers, 'private');
  assert.equal(plugin.headers['x-voice-api-key'], undefined);
});
