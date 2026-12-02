// Construct upstream requests from a small transport header allowlist. The
// CloudCLI plugin proxy forwards its URL verbatim to plugin processes.
const forwardHeaders = new Set([
  'accept', 'accept-encoding', 'accept-language', 'cache-control', 'content-length',
  'content-type', 'if-modified-since', 'if-none-match', 'range', 'user-agent', 'x-upload-request-id',
  'sec-websocket-key', 'sec-websocket-version', 'sec-websocket-extensions',
]);

export function forwardCredentials(path, incoming, privateToken) {
  const url = new URL(path, 'http://localhost');
  url.searchParams.delete('token');
  const headers = {};
  for (const [name, value] of Object.entries(incoming)) {
    if (forwardHeaders.has(name.toLowerCase())) headers[name.toLowerCase()] = value;
  }
  if (/^\/api\/voice(?:\/|$)/i.test(url.pathname)) {
    for (const name of ['x-voice-api-key', 'x-voice-stt-model', 'x-voice-tts-model', 'x-voice-tts-voice', 'x-voice-tts-format']) {
      if (incoming[name] !== undefined) headers[name] = incoming[name];
    }
  }
  headers.authorization = 'Bearer ' + privateToken;
  return { path: url.pathname + url.search, headers };
}

import { createServer, request as httpRequest } from 'node:http';
import { timingSafeEqual } from 'node:crypto';

function json(response, status, data) {
  response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  response.end(JSON.stringify(data));
}

function denied(response) {
  response.setHeader('x-auth-error', 'invalid-token');
  json(response, 401, { error: 'Invalid token', code: 'AUTH_TOKEN_INVALID' });
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 16384) throw new RangeError('Request body too large');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { return null; }
}

export function mountedTarget(target, mount) {
  if (typeof target !== 'string' || !target.startsWith('/') || target.startsWith('//') || target.includes('\\')) return null;
  const url = URL.parse(target, 'http://localhost');
  return url?.origin === 'http://localhost' && url.pathname.startsWith(mount + '/') ? url : null;
}

export function createGateway({ origin, mount = '', store, bcrypt, ws, servePublic, apiKey, transformChatRequest }) {
  const backend = new URL(origin);
  if (backend.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(backend.hostname) || backend.username ||
      backend.password || backend.pathname !== '/' || backend.search || backend.hash) throw new Error('Expected private loopback upstream');
  const channels = new Map();
  function track(token, close) {
    const entry = { token, close };
    channels.set(entry, entry);
    return () => channels.delete(entry);
  }
  function closeRevoked() {
    for (const channel of channels.values()) {
      if (!store.resolve(channel.token)) {
        channels.delete(channel);
        channel.close();
      }
    }
  }
  function route(request) {
    const url = mountedTarget(request.url, mount);
    if (!url) return null;
    const path = url.pathname.slice(mount.length);
    const token = request.headers.authorization?.match(/^Bearer ([\w.-]+)$/i)?.[1] || url.searchParams.get('token');
    return { path, target: path + url.search, token };
  }
  async function authRequest(request, response, path, token) {
    const method = request.method;
    if (path === '/api/auth/status' && method === 'GET') {
      const result = await fetch(origin + path, { redirect: 'error', headers: apiKey ? { 'x-api-key': apiKey } : {} });
      const data = await result.json();
      return json(response, result.status, { needsSetup: data.needsSetup, isAuthenticated: false });
    }
    if (['/api/auth/register', '/api/auth/login'].includes(path) && method === 'POST') {
      const body = await readJson(request);
      if (typeof body?.username !== 'string' || typeof body?.password !== 'string') {
        return json(response, 400, { error: 'Username and password are required' });
      }
      const prior = store.account(body.username);
      const result = await fetch(origin + path, { method, redirect: 'error',
        headers: { 'content-type': 'application/json', ...(apiKey && { 'x-api-key': apiKey }) }, body: JSON.stringify({ username: body.username, password: body.password }) });
      const data = await result.json();
      if (!result.ok) return json(response, result.status, { error: data.error, code: data.code });
      const snapshot = path.endsWith('/login') ? prior : store.account(body.username);
      if (!snapshot || snapshot.id !== data.user?.id || typeof data.token !== 'string') return denied(response);
      if (path.endsWith('/register') && !await bcrypt.compare(body.password, snapshot.password_hash)) return denied(response);
      const publicToken = store.issue(snapshot, data.token);
      if (!publicToken) return denied(response);
      return json(response, 200, { success: true, user: { id: snapshot.id, username: snapshot.username }, token: publicToken });
    }
    const session = store.resolve(token);
    if (!session) return denied(response);
    if (path === '/api/auth/user' && method === 'GET') {
      return json(response, 200, { user: { id: session.user_id, username: session.username } });
    }
    if (path === '/api/auth/sessions' && method === 'GET') return json(response, 200, { sessions: store.list(token) });
    if (path === '/api/auth/logout' && method === 'POST' || path.startsWith('/api/auth/sessions/') && method === 'DELETE') {
      const id = path.endsWith('/logout') ? session.id : path.slice('/api/auth/sessions/'.length);
      if (!store.revoke(token, id)) return json(response, 404, { error: 'Session unavailable' });
      closeRevoked();
      return json(response, 200, { success: true });
    }
    if (path === '/api/auth/refresh' && method === 'POST') {
      const result = await fetch(origin + path, { method, redirect: 'error', headers: { authorization: 'Bearer ' + session.upstream_token, ...(apiKey && { 'x-api-key': apiKey }) } });
      if (!result.ok) return denied(response);
      const data = await result.json();
      if (typeof data.token !== 'string' || !store.refresh(token, data.token)) return denied(response);
      return json(response, 200, { token });
    }
    if (path === '/api/auth/change-password' && method === 'POST') {
      const body = await readJson(request);
      if (typeof body?.currentPassword !== 'string' || typeof body?.newPassword !== 'string' ||
        body.newPassword.length < 6 || Buffer.byteLength(body.newPassword) > 72) return json(response, 400, { error: 'Invalid password' });
      const account = store.account(session.username);
      if (!account || !await bcrypt.compare(body.currentPassword, account.password_hash)) {
        return json(response, 401, { error: 'Current password is incorrect', code: 'AUTH_CURRENT_PASSWORD_INVALID' });
      }
      const hash = await bcrypt.hash(body.newPassword, 12);
      if (!store.rotate(token, account.password_hash, hash)) return denied(response);
      closeRevoked();
      return json(response, 200, { success: true });
    }
    return json(response, 404, { error: 'Unknown account route' });
  }

  async function handle(request, response) {
    if (mount && ['GET', 'HEAD'].includes(request.method) &&
        (request.url === mount || request.url.startsWith(mount + '?'))) {
      response.writeHead(308, { location: mount + '/' + request.url.slice(mount.length) });
      return response.end();
    }
    const incoming = route(request);
    if (!incoming) return json(response, 404, {});
    const { path, target, token } = incoming;
    if (path.startsWith('/api/') && apiKey) {
      const supplied = Buffer.from(request.headers['x-api-key'] || '');
      const expected = Buffer.from(apiKey);
      if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return json(response, 401, { error: 'Invalid API key' });
    }
    if (path === '/health' && request.method === 'GET') {
      const status = await fetch(origin + '/health', { redirect: 'error' });
      return json(response, status.status, await status.json());
    }
    if (/^\/api\/auth(?:\/|$)/i.test(path)) return authRequest(request, response, path, token);
    if (!path.startsWith('/api/')) {
      if (servePublic) return servePublic(request, response, path);
      return json(response, 404, {});
    }
    const isMcp = request.method === 'POST' && /^\/api\/browser-use-mcp\/tools\/[\w-]+$/.test(path);
    const isAgent = /^\/api\/agent(?:\/capabilities|\/sessions\/[\w-]+|\/?)$/.test(path);
    const independent = isMcp || isAgent;
    const session = independent ? null : store.resolve(token);
    if (!independent && !session) return denied(response);
    if (path.toLowerCase().replace(/\/$/, '') === '/api/system/update' && request.method === 'POST') {
      return json(response, 409, { success: false, error: 'CloudCLI self-update is disabled in HolyClaude',
        message: 'Update HolyClaude with docker compose pull && docker compose up -d.' });
    }
    const forwarded = forwardCredentials(target, request.headers, session?.upstream_token);
    if (independent) {
      delete forwarded.headers.authorization;
      if (isMcp) {
        for (const key of ['authorization', 'x-browser-use-mcp-token']) {
          if (request.headers[key]) forwarded.headers[key] = request.headers[key];
        }
      }
    }
    if (request.headers['x-api-key']) forwarded.headers['x-api-key'] = request.headers['x-api-key'];
    const proxy = httpRequest(origin + forwarded.path, { method: request.method, headers: forwarded.headers }, upstream => {
      if (!independent && !store.resolve(token)) { upstream.destroy(); return denied(response); }
      const fresh = upstream.headers['x-refreshed-token'];
      if (session && typeof fresh === 'string') store.refresh(token, fresh);
      const headers = {};
      for (const name of ['content-type','content-length','content-encoding','content-disposition','cache-control','etag','last-modified','x-auth-error','content-range','x-accel-buffering','x-upload-request-id']) {
        if (upstream.headers[name] !== undefined) headers[name] = upstream.headers[name];
      }
      response.writeHead(upstream.statusCode, headers);
      upstream.on('error', () => response.destroy());
      upstream.pipe(response);
    });
    const release = independent ? () => {} : track(token, () => { proxy.destroy(); response.destroy(); });
    response.once('close', () => { release(); proxy.destroy(); });
    proxy.on('error', () => { if (!response.headersSent && !response.destroyed) json(response, 502, { error: 'Upstream unavailable' }); });
    request.pipe(proxy);
  }

  const server = createServer((req, res) => handle(req, res).catch(error => {
    if (res.headersSent) return res.destroy();
    json(res, error instanceof RangeError ? 413 : 500, { error: 'Request failed' });
  }));
  const accept = new ws.WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    const incoming = route(req);
    const session = store.resolve(incoming?.token);
    if (!session || !/^\/(?:ws|shell|desktop-notifications|plugin-ws\/[\w-]+)$/.test(incoming.path)) {
      return socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    }
    const forwarded = forwardCredentials(incoming.target, {}, session.upstream_token);
    const upstream = new ws.WebSocket(origin.replace(/^http:/, 'ws:') + forwarded.path, { headers: forwarded.headers });
    let downstream;
    function stop() {
      if (downstream?.readyState === ws.WebSocket.OPEN) downstream.close(4001, 'Session revoked');
      else if (!downstream) socket.destroy();
      upstream.terminate();
    }
    const release = track(incoming.token, stop);
    socket.once('close', () => { release(); upstream.terminate(); });
    upstream.once('error', () => { if (downstream) downstream.terminate(); else socket.destroy(); });
    upstream.once('close', () => {
      if (!downstream) socket.destroy();
      else if (downstream.readyState === ws.WebSocket.OPEN) downstream.close();
    });
    upstream.once('open', () => {
      if (socket.destroyed || !store.resolve(incoming.token)) return stop();
      accept.handleUpgrade(req, socket, head, client => {
        downstream = client;
        client.on('error', () => upstream.terminate());
        client.on('message', (data, binary) => {
          if (!store.resolve(incoming.token)) return stop();
          if (upstream.readyState !== ws.WebSocket.OPEN) return;
          if (incoming.path === '/ws' && !binary && transformChatRequest) {
            try { upstream.send(transformChatRequest(data.toString()), { binary: false }); }
            catch { client.close(1011, 'Chat request failed'); }
          } else {
            upstream.send(data, { binary });
          }
        });
        upstream.on('message', (data, binary) => {
          if (!store.resolve(incoming.token)) return stop();
          if (client.readyState === ws.WebSocket.OPEN) client.send(data, { binary });
        });
      });
    });
  });
  const expiry = setInterval(closeRevoked, 1000);
  expiry.unref();
  server.on('close', () => { clearInterval(expiry); accept.close(); });
  return server;
}
