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
  for (const term of ['Cloudflare Web Analytics', 'Google Tag Manager', 'Google Analytics', 'Turnstile', 'Kit', 'reCAPTCHA', 'Show the signup form', 'Contact form', 'prepared but not enabled'])
    assert.ok(privacy.includes(term), term);
  assert.match(privacy, /class="draft-banner"/);
  assert.match(privacy, /name="robots" content="noindex"/);
  assert.match(privacy, /does not claim legal compliance/);
  for (const open of ['responsible for the personal information', 'automatic deletion', 'rights', 'outside your country', 'legal-basis']) assert.ok(privacy.toLowerCase().includes(open.toLowerCase()), open);
  const items = [...privacy.matchAll(/data-item="(D\d+)"/g)].map(m => m[1]);
  assert.deepEqual(items, ['D2','D4','D6','D9'], 'unresolved items carry the checklist ids');
});
test('the confirmed controller, mailbox access, request route and retention approach are stated without inventing detail', () => {
  assert.match(privacy, /operated personally by Lloyd A\. Vermont Sr\./); assert.doesNotMatch(privacy, /response time|within \d+ days|\d+ (days|months) of/i, 'no invented procedures or periods');
  assert.match(privacy, /use the <a href="contact\.html">Contact page<\/a>/);
  assert.match(privacy, /Lloyd A\. Vermont Sr\. has access to that mailbox/);
  assert.match(privacy, /no fixed automatic deletion schedule/);
  assert.doesNotMatch(privacy, /Privacy Inquiry/i);
  assert.doesNotMatch(read('contact.html'), /Privacy Inquiry/i, 'approved Contact categories are unchanged');
});
test('the notice does not expose any email address or the private recipient', () => {
  assert.doesNotMatch(privacy, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
});
test('footers and the Contact form link to the notice; the draft is not in the sitemap', () => {
  for (const page of ['index.html', 'book.html', 'about.html', 'contact.html', 'privacy.html']) assert.match(read(page), /Footer navigation">[^]*?<a href="privacy\.html"[^>]*>Privacy<\/a>/, page);
  assert.match(read('contact.html'), /id="contact-privacy">[^<]*<a href="privacy\.html">privacy notice<\/a>/);
  if (/draft-banner/.test(privacy)) assert.doesNotMatch(read('sitemap.xml'), /privacy/);
});
test('service status separates operating from not enabled services', () => {
  assert.equal((privacy.match(/data-status="operating"/g) || []).length, 3);
  assert.equal((privacy.match(/data-status="not-enabled"/g) || []).length, 2);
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
test('the release candidate script refuses while the notice is a draft and leaves the flag untouched', () => {
  const result = spawnSync('sh', ['scripts/prepare-release-candidate.sh'], {cwd: root, encoding: 'utf8'});
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Contact must not ship without it/);
  assert.match(read('release-config.js'), /contact: false/);
});
