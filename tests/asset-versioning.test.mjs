import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, mkdtempSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '..');
// Build in an isolated copy so these tests never race the other build tests over dist/.
const root = mkdtempSync(join(tmpdir(), 'byow-assets-'));
cpSync(src, root, { recursive: true, filter: p => !/\/(dist|node_modules|\.git)(\/|$)/.test(p) });
const build = (env = {}) => execFileSync('sh', ['scripts/build-public.sh'], { cwd: root, stdio: 'pipe', env: { ...process.env, ...env } });
const pages = () => readdirSync(join(root, 'dist')).filter(f => f.endsWith('.html'));

test('every page references content-hashed CSS/JS, never the un-hashed names', () => {
  build();
  for (const page of pages()) {
    const html = readFileSync(join(root, 'dist', page), 'utf8');
    assert.ok(!/["'](\/)?(styles\.css|script\.js|analytics-consent\.js)["']/.test(html), `${page} still references an un-hashed asset`);
  }
  for (const page of ['index.html', 'about.html', 'book.html', 'contact.html', 'privacy.html']) {
    const html = readFileSync(join(root, 'dist', page), 'utf8');
    assert.match(html, /\/_a\/styles\.[0-9a-f]{10}\.css/, page);
    assert.match(html, /\/_a\/script\.[0-9a-f]{10}\.js/, page);
  }
});

test('hashed file names match the SHA-256 of their content, so any change produces a new URL', () => {
  build();
  const dir = join(root, 'dist', '_a');
  const files = readdirSync(dir);
  assert.ok(files.length >= 3);
  for (const f of files) {
    const hash = f.match(/\.([0-9a-f]{10})\.(css|js)$/)[1];
    const actual = createHash('sha256').update(readFileSync(join(dir, f))).digest('hex').slice(0, 10);
    assert.equal(hash, actual, f);
  }
});

test('headers: hashed assets are immutable, un-hashed assets and the release flag are never cached', () => {
  const h = readFileSync(join(root, '_headers'), 'utf8');
  assert.match(h, /\/_a\/\*\s+Cache-Control: public, max-age=31536000, immutable/);
  for (const p of ['/styles.css', '/script.js', '/analytics-consent.js', '/release-config.js']) {
    assert.match(h, new RegExp(p.replace('.', '\\.') + '\\s+Cache-Control: no-store'), p);
  }
});

test('the emergency Contact-removed output keeps versioned assets and a flag-off release-config', () => {
  build({ CONTACT_RELEASE: 'removed' });
  assert.ok(existsSync(join(root, 'dist', '_a')));
  assert.match(readFileSync(join(root, 'dist', 'release-config.js'), 'utf8'), /contact:\s*false/);
  assert.ok(!existsSync(join(root, 'dist', 'contact.html')));
  build();
});
