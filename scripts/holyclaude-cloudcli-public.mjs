import { installAccount } from './holyclaude-cloudcli-account.mjs';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { installClient } from './holyclaude-cloudcli-client.mjs';

const types = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.html': 'text/html', '.json': 'application/json',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.wasm': 'application/wasm' };

export async function createPublicHandler(dist, mount) {
  const root = resolve(dist);
  if (mount && !/^\/(?:[\w~-]+\/)*[\w~-]+$/.test(mount)) throw new Error('Invalid CloudCLI mount');
  const index = await readFile(resolve(root, 'index.html'), 'utf8');
  const mountLinks = html => html.replace(/(href|src)="\/(?!\/)/g, '$1="' + mount + '/');
  const shell = mountLinks(index)
    .replace('<head>', '<head><script src="' + mount + '/holyclaude-client.js"></script>')
    .replace('</head>', '<link rel="stylesheet" href="' + mount + '/holyclaude-fonts.css"></head>');
  const stylesheet = index.match(/href="\/(assets\/index-[\w-]+\.css)"/)?.[1];
  if (!stylesheet) throw new Error('CloudCLI stylesheet missing');
  const css = await readFile(resolve(root, stylesheet), 'utf8');
  const faces = (css.match(/@font-face\s*\{[^}]+\}/g) ?? []).filter(rule => rule.includes('url(/assets/'))
    .map(rule => rule.replaceAll('KaTeX_', 'HolyClaudeKaTeX_').replaceAll('url(/assets/HolyClaudeKaTeX_', 'url(' + mount + '/assets/KaTeX_'));
  const rules = (css.match(/[^{}]+\{[^{}]*KaTeX_[^{}]+\}/g) ?? []).filter(rule => !rule.startsWith('@font-face'))
    .map(rule => rule.replaceAll('KaTeX_', 'HolyClaudeKaTeX_'));
  const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'));
  manifest.scope = manifest.start_url = mount + '/';
  for (const icon of manifest.icons) icon.src = mount + icon.src;
  const client = '(' + installClient.toString() + ')';
  const mountArg = JSON.stringify(mount);
  const firstParty = new Map([
    ['/manifest.json', JSON.stringify(manifest)], ['/holyclaude-fonts.css', faces.concat(rules).join('\n')],
    ['/holyclaude-client.js', client + '(' + mountArg + ');(' + installAccount.toString() + ')();'],
    ['/sw.js', await readFile(new URL('./holyclaude-cloudcli-worker.js', import.meta.url), 'utf8')],
  ]);
  if (mount) {
    const docs = await readFile(resolve(root, 'api-docs.html'), 'utf8');
    firstParty.set('/api-docs.html', mountLinks(docs)
      .replace('<head>', '<head><script src="' + mount + '/holyclaude-docs.js"></script>'));
    firstParty.set('/holyclaude-docs.js', client + '(' + mountArg + ', true);');
  }
  return async (req, res, path) => {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
    if (firstParty.has(path)) {
      res.setHeader('cache-control', 'no-cache');
      if (path === '/sw.js') res.setHeader('service-worker-allowed', mount + '/');
      res.writeHead(200, { 'content-type': types[extname(path)] });
      return res.end(firstParty.get(path));
    }
    if (path === '/' || path === '/index.html' || !extname(path) && !path.startsWith('/assets/')) {
      res.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-cache' });
      return res.end(shell);
    }
    if (!/^\/[\w./@+-]+$/.test(path) || path.split('/').includes('..')) return res.writeHead(404).end();
    const file = resolve(root, '.' + path);
    if (!file.startsWith(root + sep)) return res.writeHead(404).end();
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'content-length': info.size });
    if (req.method === 'HEAD') return res.end();
    const stream = createReadStream(file);
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  };
}
