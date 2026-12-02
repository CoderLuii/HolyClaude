'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createRequire } = require('node:module');

// CloudCLI probes the full browser and launches the headless shell. Map both
// executable slots in its private driver cache to the configured system browser.
function prepareBrowserRuntime() {
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || '';
  const executable = process.env.CHROME_PATH || '';
  if (!path.isAbsolute(cache) || !path.isAbsolute(executable)) {
    throw new Error('CloudCLI needs absolute PLAYWRIGHT_BROWSERS_PATH and CHROME_PATH');
  }
  const directory = fs.lstatSync(cache);
  if (!directory.isDirectory() || directory.uid !== process.getuid() ||
      (directory.mode & 0o077) !== 0 || fs.readdirSync(cache).length) {
    throw new Error('CloudCLI needs an empty private browser cache owned by the service');
  }
  fs.accessSync(executable, fs.constants.X_OK);
  const browserVersion = execFileSync(executable, ['--version'], {
    encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  const driver = createRequire(require.resolve('playwright/package.json'));
  // Use the registry shipped with this driver for platform-specific paths.
  const { registry } = driver('playwright-core/lib/coreBundle').registry;
  const slots = [
    driver('playwright-core').chromium.executablePath(),
    registry.findExecutable('chromium-headless-shell').executablePath(),
  ];
  for (const slot of slots) {
    const relative = path.relative(cache, slot);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error('Playwright executable resolved outside the private CloudCLI cache');
    }
    fs.mkdirSync(path.dirname(slot), { recursive: true });
    fs.symlinkSync(executable, slot);
  }
  const provenance = {
    executable, browserVersion, driverVersion: driver('playwright-core/package.json').version,
    slots: slots.map(slot => path.relative(cache, slot)),
  };
  fs.writeFileSync(path.join(cache, 'provenance.json'), JSON.stringify(provenance, null, 2) + '\n');
  return provenance;
}

module.exports = { prepareBrowserRuntime };
if (require.main === module) prepareBrowserRuntime();
