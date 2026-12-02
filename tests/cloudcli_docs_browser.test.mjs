import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const vendor = process.env.HOLYCLAUDE_TEST_CLOUDCLI_ROOT;
const chromiumPath = process.env.CHROME_PATH;
const evidence = process.env.HOLYCLAUDE_TEST_BROWSER_EVIDENCE;
const mountPath = '/nested/cloud';
const cli = fileURLToPath(new URL('../scripts/holyclaude-cloudcli-cli.mjs', import.meta.url));

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

async function reservePort() {
  const server = createServer();
  const port = await listen(server);
  await new Promise(done => server.close(done));
  return port;
}

async function startService(t, mount) {
  const profile = await mkdtemp(join(tmpdir(), 'holyclaude-docs-'));
  const publicPort = await reservePort();
  const privatePort = await reservePort();
  const system = Object.fromEntries(['SystemRoot', 'ComSpec', 'PATHEXT', 'WINDIR', 'PATH', 'HOLYCLAUDE_CHROMIUM_BINARY', 'LD_LIBRARY_PATH']
    .filter(key => process.env[key]).map(key => [key, process.env[key]]));
  const child = spawn(process.execPath, [cli, '--port', String(publicPort)], {
    cwd: profile, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    env: { ...system, HOME: profile, USERPROFILE: profile, APPDATA: join(profile, 'appdata'),
      LOCALAPPDATA: join(profile, 'localdata'), DATABASE_PATH: join(profile, 'auth.db'),
      HOST: '127.0.0.1', CHROME_PATH: chromiumPath, NODE_PATH: process.env.NODE_PATH,
      CLOUDCLI_VENDOR_ROOT: resolve(vendor), HOLYCLAUDE_BASE_PATH: mount, HOLYCLAUDE_CLOUDCLI_PRIVATE_PORT: String(privatePort) },
  });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit');
      child.kill();
      await exit;
    }
    await rm(profile, { recursive: true, force: true });
  });
  await Promise.race([
    once(child, 'message', { signal: AbortSignal.timeout(15000) }),
    once(child, 'exit').then(([code]) => { throw new Error(`CloudCLI exited (${code})\n${stderr}`); }),
  ]);
  return publicPort;
}

test('official CloudCLI API docs and offline manifest work at both same-origin mounts', {
  skip: !vendor || !chromiumPath, timeout: 90000,
}, async t => {
  const require = createRequire(join(resolve(vendor), 'package.json'));
  const { chromium } = require('playwright-core');
  const root = await startService(t, '');
  const nested = await startService(t, mountPath);
  const ingress = createServer((req, res) => {
    const upstream = request({ hostname: '127.0.0.1', port: req.url.startsWith(mountPath + '/') ? nested : root,
      path: req.url, method: req.method, headers: req.headers }, response => {
      res.writeHead(response.statusCode, response.headers);
      response.pipe(res);
    });
    upstream.on('error', () => res.writeHead(502).end());
    req.pipe(upstream);
  });
  const origin = 'http://127.0.0.1:' + await listen(ingress);
  t.after(() => {
    ingress.closeAllConnections();
    return new Promise(done => ingress.close(done));
  });
  const browser = await chromium.launch({ executablePath: chromiumPath, headless: true,
    args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  t.diagnostic('Headless browser ' + browser.version());
  t.after(() => browser.close());
  const context = await browser.newContext();
  context.setDefaultTimeout(8000);
  await context.route('https://**', route => route.abort());
  const mounts = new Map();
  await Promise.all(['', mountPath].map(async mount => {
    const base = origin + mount;
    const registration = await fetch(base + '/api/auth/register', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'fixture', password: 'disposable-password' }),
    });
    assert.equal(registration.status, 200);
    const { token } = await registration.json();
    const onboarding = await fetch(base + '/api/user/complete-onboarding', {
      method: 'POST', headers: { authorization: 'Bearer ' + token },
    });
    assert.equal(onboarding.status, 200);
    mounts.set(mount, { base, token });
  }));
  assert.notEqual(mounts.get('').token, mounts.get(mountPath).token);
  await context.addInitScript(({ origin, rootToken, nestedToken }) => {
    if (location.origin !== origin) return;
    localStorage.setItem('auth-token', rootToken);
    localStorage.setItem('/nested/cloud:auth-token', nestedToken);
  }, { origin, rootToken: mounts.get('').token, nestedToken: mounts.get(mountPath).token });

  for (const mount of [mountPath, '']) {
    const { base, token } = mounts.get(mount);
    const page = await context.newPage();
    await page.goto(base + '/');
    await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL ===
      location.origin + window.__HOLYCLAUDE_BASE_PATH__ + '/sw.js');

    await t.test(`Account controls fit mobile, tablet and desktop at ${mount || '/'}`, async () => {
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        if (evidence) {
          await mkdir(evidence, { recursive: true });
          await page.screenshot({ path: join(evidence, `${mount ? 'nested' : 'root'}-home-${width}.png`) });
        }
        const menu = page.getByRole('button', { name: 'Open menu', exact: true });
        if (await menu.isVisible()) await menu.click();
        await page.getByRole('button', { name: 'Settings', exact: true }).filter({ visible: true }).first().click();
        await page.getByRole('button', { name: 'HolyClaude account', exact: true }).filter({ visible: true }).first().click();
        const dialog = page.getByRole('dialog', { name: 'HolyClaude account', exact: true });
        await dialog.waitFor();
        await dialog.getByRole('listitem').filter({ hasText: 'This session' }).waitFor();
        const box = await dialog.boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= width, `Account dialog exceeds ${width}px viewport`);
        assert.ok(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1), 'Account controls overflow horizontally');
        await dialog.getByRole('button', { name: 'Log out', exact: true }).scrollIntoViewIfNeeded();
        assert.ok(await dialog.getByRole('button', { name: 'Log out', exact: true }).isVisible());
        if (evidence) {
          await mkdir(evidence, { recursive: true });
          await page.screenshot({ path: join(evidence, `${mount ? 'nested' : 'root'}-account-${width}.png`) });
        }
        await dialog.getByRole('button', { name: 'Close', exact: true }).click();
        await page.goto(base + '/');
      }
      await page.setViewportSize({ width: 1280, height: 720 });
    });

    await t.test(`Settings API Keys link uses ${mount || '/'}`, async () => {
      await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
      await page.getByRole('button', { name: 'API & Tokens', exact: true }).click();
      const link = page.getByRole('link', { name: /API Documentation/i });
      assert.equal(await link.evaluate(anchor => anchor.href), base + '/api-docs.html');
      const otherHref = await page.evaluate(() => {
        const anchor = document.createElement('a');
        anchor.href = '/neighbor/api-docs.html';
        return anchor.href;
      });
      assert.equal(otherHref, origin + '/neighbor/api-docs.html');
      const [docs] = await Promise.all([page.waitForEvent('popup'), link.click()]);
      assert.equal(new URL(docs.url()).pathname, mount + '/api-docs.html');
      await docs.close();
    });

    await t.test(`Standalone docs authenticate and display API examples at ${mount || '/'}`, async () => {
      const docs = await context.newPage();
      const models = ['claude', 'codex', 'cursor', 'opencode'].map(provider =>
        docs.waitForResponse(response => response.url().endsWith('/api/providers/' + provider + '/models')));
      await docs.goto(base + '/api-docs.html');
      for (const response of await Promise.all(models)) {
        assert.ok(response.url().startsWith(base + '/api/providers/'), 'Provider request escaped its mount');
        assert.equal((await response.request().allHeaders()).authorization, 'Bearer ' + token, 'Wrong mount credential');
        assert.equal(response.status(), 200);
      }
      await docs.locator('#model-options-cell code').first().waitFor();
      const examples = await docs.locator('.api-url').allTextContents();
      assert.ok(examples.length && examples.every(url => url === base), JSON.stringify(examples));
      for (const example of ['curl-basic', 'js-basic', 'python-basic']) {
        assert.ok((await docs.locator('#' + example + ' code').first().textContent()).includes(base + '/api/agent'));
      }
      const selectableCommand = await docs.locator('#curl-basic code').first().evaluate(code => {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(code);
        selection.addRange(range);
        const text = selection.toString();
        selection.removeAllRanges();
        return text;
      });
      assert.ok(selectableCommand.includes(base + '/api/agent'));
      assert.equal(await docs.locator('a.back-link').evaluate(anchor => anchor.href), base + '/');
      if (evidence) {
        await mkdir(evidence, { recursive: true });
        await docs.locator('#curl-basic').screenshot({ path: join(evidence, mount ? 'nested-api-docs.png' : 'root-api-docs.png') });
      }
      await docs.close();
    });

    await t.test(`Manifest survives offline at ${mount || '/'} without caching API data`, async () => {
      const requestManifest = () => page.evaluate(path => fetch(path, { cache: 'no-store' }).then(res => res.json()), base + '/manifest.json');
      assert.equal((await requestManifest()).scope, mount + '/');
      await context.setOffline(true);
      try {
        assert.equal((await requestManifest()).scope, mount + '/');
        assert.equal(await page.evaluate(async () => {
          try {
            await fetch('/api/auth/user', { headers: { authorization: 'Bearer ' + localStorage.getItem('auth-token') } });
            return true;
          } catch {
            return false;
          }
        }), false);
        const cached = await page.evaluate(async scope => {
          const cache = await caches.open('holyclaude-v1:' + scope);
          return (await cache.keys()).map(entry => ({ url: entry.url, authorization: entry.headers.has('authorization') }));
        }, base + '/');
        assert.ok(cached.some(entry => entry.url === base + '/manifest.json'));
        assert.ok(cached.every(entry => !entry.authorization && (entry.url === base + '/manifest.json' || entry.url.startsWith(base + '/assets/'))));
      } finally {
        await context.setOffline(false);
      }
    });
    await page.close();
  }
});
