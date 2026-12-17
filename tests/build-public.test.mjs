import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const build = (env = {}) => execFileSync('sh', ['scripts/build-public.sh'], {cwd: root, env: {...process.env, ...env}});
const clean = () => rmSync(join(root, 'dist'), {recursive: true, force: true});
test('public build output contains the site and excludes Worker source, tests and tooling', () => {
  build();
  try {
    const files = readdirSync(join(root, 'dist'));
    for (const required of ['index.html', 'contact.html', 'book.html', 'about.html', 'script.js', 'styles.css', 'release-config.js', '_headers', '404.html', 'assets']) assert.ok(files.includes(required), required);
    for (const forbidden of ['workers', 'tests', 'scripts', 'dist', 'node_modules']) assert.ok(!files.includes(forbidden), forbidden);
    assert.ok(!existsSync(join(root, 'dist', 'workers', 'contact', 'wrangler.jsonc')));
    assert.ok(existsSync(join(root, 'dist', '.nojekyll')), '.nojekyll parity with the approved deployment');
    const contactOn = /contact:\s*true/.test(readFileSync(join(root, 'release-config.js'), 'utf8'));
    if (contactOn) assert.ok(!existsSync(join(root, 'dist', '_redirects')), 'released Contact has no hide rule');
    else assert.equal(readFileSync(join(root, 'dist', '_redirects'), 'utf8'), '/contact / 302\n/contact.html / 302\n', 'while contact is off, its paths redirect home even though contact.html is present');
    assert.match(readFileSync(join(root, 'dist', '_headers'), 'utf8'), /^\/release-config\.js\n\s+Cache-Control: no-store$/m);
  } finally { clean(); }
});
test('emergency "removed" output drops the Contact page, redirects its paths and turns the flag off', () => {
  build({CONTACT_RELEASE: 'removed'});
  try {
    assert.ok(!existsSync(join(root, 'dist', 'contact.html')));
    assert.match(readFileSync(join(root, 'dist', '_redirects'), 'utf8'), /^\/contact \/ 302$/m);
    assert.match(readFileSync(join(root, 'dist', '_redirects'), 'utf8'), /^\/contact\.html \/ 302$/m);
    assert.match(readFileSync(join(root, 'dist', 'release-config.js'), 'utf8'), /contact:\s*false/);
    assert.doesNotMatch(readFileSync(join(root, 'dist', 'release-config.js'), 'utf8'), /contact:\s*true/);
    assert.ok(existsSync(join(root, 'dist', 'release-config.js')));
    assert.ok(!existsSync(join(root, 'dist', 'workers')));
  } finally { clean(); }
});
test('an unknown release mode fails instead of producing output', () => {
  const result = spawnSync('sh', ['scripts/build-public.sh'], {cwd: root, env: {...process.env, CONTACT_RELEASE: 'maybe'}});
  try { assert.equal(result.status, 2); } finally { clean(); }
});
test('the in-place removal script yields the same Contact-removed state as the build output', () => {
  const dir = mkdtempSync(join(tmpdir(), 'byow-remove-'));
  try {
    for (const f of ['index.html', 'contact.html', 'release-config.js', '404.html']) cpSync(join(root, f), join(dir, f));
    execFileSync('sh', [join(root, 'scripts', 'remove-contact.sh'), dir]);
    execFileSync('sh', [join(root, 'scripts', 'remove-contact.sh'), dir]); // idempotent
    assert.ok(!existsSync(join(dir, 'contact.html')));
    const redirects = readFileSync(join(dir, '_redirects'), 'utf8');
    assert.equal(redirects, '/contact / 302\n/contact.html / 302\n');
    assert.match(readFileSync(join(dir, 'release-config.js'), 'utf8'), /contact:\s*false/);
    build({CONTACT_RELEASE: 'removed'});
    assert.equal(readFileSync(join(root, 'dist', '_redirects'), 'utf8'), redirects);
    assert.equal(readFileSync(join(root, 'dist', 'release-config.js'), 'utf8'), readFileSync(join(dir, 'release-config.js'), 'utf8'));
  } finally { clean(); rmSync(dir, {recursive: true, force: true}); }
});
test('the committed Contact state is consistent: flag on means no hide rule, flag off means the paths redirect home', () => {
  const on = /contact:\s*true/.test(readFileSync(join(root, 'release-config.js'), 'utf8'));
  if (on) assert.ok(!existsSync(join(root, '_redirects')));
  else assert.equal(readFileSync(join(root, '_redirects'), 'utf8'), '/contact / 302\n/contact.html / 302\n');
});
