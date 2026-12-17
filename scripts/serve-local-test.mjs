#!/usr/bin/env node
// Protected local test server for the newsletter lifecycle (signup, double opt-in, unsubscribe).
//   node scripts/serve-local-test.mjs [port]      then open http://127.0.0.1:8765/ (default port)
// Builds dist/ and serves it on the loopback interface only, with the local-testing switch on, so the click-to-load
// signup gate appears on this machine. Production's newsletter flag is untouched and the public site is not changed.
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, statSync, cpSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, extname, resolve, sep, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
// Build in a private snapshot so later builds, tests or branch switches in the repo (which delete and recreate dist/) cannot pull the files out from under the running server.
const root = mkdtempSync(join(tmpdir(), 'byow-local-test-'));
cpSync(repo, root, { recursive: true, filter: src => !['.git', 'dist', 'node_modules'].includes(basename(src)) });
execFileSync('sh', ['scripts/build-public.sh'], { cwd: root, stdio: 'pipe' });
const dist = join(root, 'dist');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const server = createServer((req, res) => {
  const fail = (code, msg) => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(msg); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'method not allowed');
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); } catch { return fail(400, 'bad request'); }  // query string and #fragment are ignored
  if (p === '/' || p === '') p = '/index.html';
  const candidates = [resolve(dist, '.' + p), resolve(dist, '.' + p + '.html')];
  const f = candidates.find(x => x.startsWith(dist + sep) && existsSync(x) && statSync(x).isFile());
  if (!f) return fail(404, 'not found');
  let body = readFileSync(f); if (p === '/release-config.js') body = body.toString().replace('localTesting: false', 'localTesting: true');
  res.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(req.method === 'HEAD' ? undefined : body);
});
const port = Number(process.argv[2]) || 8765;
server.listen(port, '127.0.0.1', () => console.log(`Local newsletter test server: http://127.0.0.1:${port}/  (Ctrl-C to stop)`));
