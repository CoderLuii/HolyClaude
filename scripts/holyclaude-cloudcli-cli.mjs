#!/usr/bin/env node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
let command = 'start';
let port;
let databasePath;
// Only start and update are image-owned. Forward all arguments on native routes.
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--port' || arg === '-p') port = args[++i];
  else if (arg.startsWith('--port=')) port = arg.slice('--port='.length);
  else if (arg === '--database-path') databasePath = args[++i];
  else if (arg.startsWith('--database-path=')) databasePath = arg.slice('--database-path='.length);
  else if (arg === '--help' || arg === '-h') command = 'help';
  else if (arg === '--version' || arg === '-v') command = 'version';
  else if (!arg.startsWith('-')) {
    command = arg;
    if (command === 'sandbox') break;
  }
}
if (process.platform === 'linux' && ['start', 'browser-use-mcp'].includes(command)) {
  const cache = mkdtempSync(join(tmpdir(), 'holyclaude-browser-'));
  process.once('exit', () => rmSync(cache, { recursive: true, force: true }));
  process.env.PLAYWRIGHT_BROWSERS_PATH = cache;
  process.env.CHROME_PATH ||= '/usr/local/bin/holyclaude-chromium';
  const { prepareBrowserRuntime } = await import('./holyclaude-cloudcli-browser.cjs');
  prepareBrowserRuntime();
}
if (command === 'start') {
  if (port) process.env.SERVER_PORT = port;
  if (databasePath) process.env.DATABASE_PATH = databasePath;
  await import('./holyclaude-cloudcli-service.mjs');
} else if (command === 'update') {
  console.log('Update HolyClaude with docker compose pull && docker compose up -d.');
} else {
  const root = process.env.CLOUDCLI_VENDOR_ROOT || '/opt/holyclaude/cloudcli/node_modules/@cloudcli-ai/cloudcli';
  await import(pathToFileURL(join(root, 'dist-server/server/load-env.js')));
  const { createCliApplication } = await import(pathToFileURL(join(root, 'dist-server/server/modules/cli/index.js')));
  process.exitCode = await createCliApplication().run(args);
}
