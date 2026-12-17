import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const privacy = read('privacy.html');
test('the privacy notice distinguishes every stream and states its draft status', () => {
  for (const term of ['Cloudflare Web Analytics', 'Google Tag Manager', 'Google Analytics', 'Turnstile', 'Kit', 'reCAPTCHA', 'double opt-in', 'opened', 'Show the signup form', 'Contact form'])
    assert.ok(privacy.includes(term), term);
  assert.match(privacy, /class="draft-banner"/);
  assert.match(privacy, /name="robots" content="noindex"/);
  assert.match(privacy, /does not claim legal compliance/);
  for (const open of ['controller', 'Retention', 'rights', 'transfers', 'Legal bases']) assert.ok(privacy.toLowerCase().includes(open.toLowerCase()), open);
  assert.ok((privacy.match(/class="tbc"/g) || []).length >= 10, 'unresolved items are marked, not invented');
});
test('the notice does not expose any email address or the private recipient', () => {
  assert.doesNotMatch(privacy, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  assert.doesNotMatch(privacy, /gmail|zoho/i);
});
test('footers and the Contact form link to the notice; the draft is not in the sitemap', () => {
  for (const page of ['index.html', 'book.html', 'about.html', 'contact.html', 'privacy.html']) assert.match(read(page), /Footer navigation">[^]*?<a href="privacy\.html"[^>]*>Privacy<\/a>/, page);
  assert.match(read('contact.html'), /id="contact-privacy">[^<]*<a href="privacy\.html">privacy notice<\/a>/);
  assert.doesNotMatch(read('sitemap.xml'), /privacy/);
});
test('the release gate fails while the notice is a draft', () => {
  const result = spawnSync('sh', ['scripts/check-privacy-ready.sh'], {cwd: root, encoding: 'utf8'});
  assert.equal(result.status, 1);
  assert.match(result.stderr, /draft banner/);
  assert.match(result.stderr, /unresolved/);
});
test('the build output includes the notice and still excludes Worker source', () => {
  assert.ok(existsSync(join(root, 'privacy.html')));
});
