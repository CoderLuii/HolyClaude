import { channel } from 'node:diagnostics_channel';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { adaptCodexChatRequest } from './holyclaude-cloudcli-codex.mjs';
import { installRunNotifications } from './holyclaude-cloudcli-notifications.mjs';
import { createGateway } from './holyclaude-cloudcli-gateway.mjs';
import { createPublicHandler } from './holyclaude-cloudcli-public.mjs';
import { SessionStore } from './holyclaude-cloudcli-sessions.mjs';

const root = process.env.CLOUDCLI_VENDOR_ROOT || '/opt/holyclaude/cloudcli/node_modules/@cloudcli-ai/cloudcli';
const require = createRequire(join(root, 'package.json'));
const mount = (process.env.HOLYCLAUDE_BASE_PATH || '').replace(/\/$/, '');
const servePublic = await createPublicHandler(join(root, 'dist'), mount);
const publicHost = process.env.HOST || '0.0.0.0';
const publicPort = Number(process.env.SERVER_PORT || process.env.PORT || 3001);
const privatePort = Number(process.env.HOLYCLAUDE_CLOUDCLI_PRIVATE_PORT || (publicPort === 3002 ? 3001 : 3002));
if (![publicPort, privatePort].every(n => Number.isInteger(n) && n > 0 && n <= 65535) || publicPort === privatePort) {
  throw Error('Expected two distinct valid CloudCLI ports');
}
process.env.HOST = '127.0.0.1';
process.env.SERVER_PORT = String(privatePort);
process.env.DATABASE_PATH ||= join(homedir(), '.cloudcli', 'auth.db');

// Observe the official server's successful bind before opening public ingress.
const listening = channel('tracing:net.server.listen:asyncEnd');
const backendReady = new Promise(resolve => {
  function onListen({ server }) {
    const address = server.address();
    if (address?.address === '127.0.0.1' && address.port === privatePort) {
      listening.unsubscribe(onListen);
      resolve();
    }
  }
  listening.subscribe(onListen);
});
const serverRoot = join(root, 'dist-server/server');
await import(pathToFileURL(join(serverRoot, 'load-env.js')));
const { onRunSettled, chatRunRegistry } = await import(pathToFileURL(join(serverRoot, 'modules/websocket/services/chat-run-registry.service.js')));
const { sessionsDb } = await import(pathToFileURL(join(serverRoot, 'modules/database/index.js')));
const stopNotifications = installRunNotifications({ onRunSettled, chatRunRegistry, sessionsDb });
process.once('exit', stopNotifications);
await import(pathToFileURL(join(serverRoot, 'index.js')));
await backendReady;
const db = new DatabaseSync(process.env.DATABASE_PATH);
const gateway = createGateway({
  origin: 'http://127.0.0.1:' + privatePort, mount, store: new SessionStore(db),
  bcrypt: require('bcrypt'), ws: require('ws'), apiKey: process.env.API_KEY, servePublic,
  transformChatRequest: frame => adaptCodexChatRequest(frame, sessionsDb),
});
gateway.listen(publicPort, publicHost);
await once(gateway, 'listening');
process.send?.({ ready: true });
process.on('message', message => { if (message === 'shutdown') process.emit('SIGTERM'); });
