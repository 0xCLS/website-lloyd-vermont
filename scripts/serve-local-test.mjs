#!/usr/bin/env node
// Protected local test server for the newsletter lifecycle (signup, double opt-in, unsubscribe).
//   node scripts/serve-local-test.mjs [port]      then open http://127.0.0.1:8765/ (default port)
// Builds dist/ and serves it on the loopback interface only, with the local-testing switch on, so the click-to-load
// signup gate appears on this machine. Production's newsletter flag is untouched and the public site is not changed.
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
execFileSync('sh', ['scripts/build-public.sh'], { cwd: root, stdio: 'pipe' });
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const server = createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = [join(root, 'dist', p), join(root, 'dist', p + '.html')].find(x => existsSync(x) && statSync(x).isFile());
  if (!f) { res.writeHead(404); return res.end('not found'); }
  let body = readFileSync(f); if (p === '/release-config.js') body = body.toString().replace('localTesting: false', 'localTesting: true');
  res.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(body);
});
const port = Number(process.argv[2]) || 8765;
server.listen(port, '127.0.0.1', () => console.log(`Local newsletter test server: http://127.0.0.1:${port}/  (Ctrl-C to stop)`));
