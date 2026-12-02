// Linux integration fixture. Supply CHROME_PATH and the image's Playwright on NODE_PATH.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { prepareBrowserRuntime } = require('../scripts/holyclaude-cloudcli-browser.cjs');

test('CloudCLI readiness and headless launches use the configured browser', {
  skip: process.platform !== 'linux' || !process.env.CHROME_PATH,
  timeout: 60000,
}, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'holyclaude-browser-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const cache = path.join(root, 'driver');
  fs.mkdirSync(cache, { mode: 0o700 });
  process.env.PLAYWRIGHT_BROWSERS_PATH = cache;
  const { chromium } = require('playwright');
  const options = { headless: true, args: ['--disable-dev-shm-usage'] };
  assert.equal(fs.existsSync(chromium.executablePath()), false);
  await assert.rejects(chromium.launch(options), /Executable doesn't exist/);
  const provenance = prepareBrowserRuntime();
  t.diagnostic(JSON.stringify(provenance));
  assert.equal(fs.realpathSync(chromium.executablePath()), fs.realpathSync(process.env.CHROME_PATH));
  assert.throws(prepareBrowserRuntime, /empty private browser cache/);

  const browser = await chromium.launch(options);
  try {
    assert.ok(provenance.browserVersion.includes(browser.version()));
    const page = await browser.newPage();
    await page.setContent('<title>Temporary CloudCLI browser session</title>');
    assert.equal(await page.title(), 'Temporary CloudCLI browser session');
    assert.ok((await page.screenshot()).length > 0);
  } finally {
    await browser.close();
  }

  const profile = path.join(root, 'test-profile');
  const cookie = { name: 'profile', value: 'saved', url: 'https://example.test',
    expires: Math.floor(Date.now() / 1000) + 3600 };
  for (const firstVisit of [true, false]) {
    const context = await chromium.launchPersistentContext(profile, options);
    try {
      if (firstVisit) await context.addCookies([cookie]);
      else assert.equal((await context.cookies())[0].value, cookie.value);
    } finally {
      await context.close();
    }
  }
});
