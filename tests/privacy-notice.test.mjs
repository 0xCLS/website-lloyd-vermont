import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdtempSync, cpSync, rmSync, mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f, base = root) => readFileSync(join(base, f), 'utf8');
const privacy = read('privacy.html');
const sh = (args, cwd = root) => spawnSync('sh', args, {cwd, encoding: 'utf8'});
const sandbox = () => {
  const dir = mkdtempSync(join(tmpdir(), 'byow-rel-'));
  for (const f of ['privacy.html', 'sitemap.xml', 'release-config.js', 'contact.html', '_redirects', 'newsletter-confirmed.html', 'analytics-consent.js']) { try { cpSync(join(root, f), join(dir, f)); } catch {} }
  writeFileSync(join(dir, 'release-config.js'), read('release-config.js').replace(/(contact|newsletter|analytics):\s*true/g, '$1: false'));
  writeFileSync(join(dir, '_redirects'), '/contact / 302\n/contact.html / 302\n');
  mkdirSync(join(dir, 'scripts')); for (const f of ['check-release.sh', 'check-privacy-ready.sh', 'prepare-release-candidate.sh']) cpSync(join(root, 'scripts', f), join(dir, 'scripts', f));
  return dir;
};
test('the notice covers every stream, states how each starts, and is final: no draft banner, markers or noindex', () => {
  for (const term of ['Cloudflare Web Analytics', 'Google Tag Manager', 'Google Analytics', 'Turnstile', 'Kit', 'reCAPTCHA', 'Show the signup form', 'Allow analytics', 'Contact form'])
    assert.ok(privacy.includes(term), term);
  assert.equal(sh(['scripts/check-privacy-ready.sh']).status, 0);
  assert.doesNotMatch(privacy, /draft-banner|class="tbc"|noindex/);
});
test('the notice states the confirmed facts without inventing procedures, periods, addresses or legal conclusions', () => {
  assert.match(privacy, /operated personally by Lloyd A\. Vermont Sr\./);
  assert.match(privacy, /use the <a href="contact\.html">Contact page<\/a>/);
  assert.match(privacy, /no fixed automatic deletion schedule/);
  assert.doesNotMatch(privacy, /response time|within \d+ days|legal basis|legitimate interest|complain|compliant|compliance/i);
  assert.doesNotMatch(privacy, /Privacy Inquiry/i);
  assert.doesNotMatch(read('contact.html'), /Privacy Inquiry/i, 'approved Contact categories are unchanged');
  assert.doesNotMatch(privacy, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, 'no email address, including the private recipient');
  assert.doesNotMatch(privacy, /Seattle|PMB/, 'the Kit postal address is not published in the notice');
});
test('footers and the Contact form link to the notice; the notice is in the sitemap', () => {
  for (const page of ['index.html', 'book.html', 'about.html', 'contact.html', 'privacy.html']) assert.match(read(page), /Footer navigation">[^]*?<a href="privacy\.html"[^>]*>Privacy<\/a>/, page);
  assert.match(read('contact.html'), /id="contact-privacy">[^<]*<a href="privacy\.html">privacy notice<\/a>/);
  assert.match(read('sitemap.xml'), /\/privacy</);
});
test('the privacy gate still fails a draft file', () => {
  const dir = sandbox();
  try {
    const draft = join(dir, 'draft.html'); writeFileSync(draft, '<p class="draft-banner">x</p><span class="tbc">[To confirm]</span><meta name="robots" content="noindex">');
    const result = sh(['scripts/check-privacy-ready.sh', draft], dir);
    assert.equal(result.status, 1); assert.match(result.stderr, /draft banner/); assert.match(result.stderr, /unresolved/); assert.match(result.stderr, /noindex/);
  } finally { rmSync(dir, {recursive: true, force: true}); }
});
test('the committed state passes the release invariants', () => {
  const result = sh(['scripts/check-release.sh']);
  assert.equal(result.status, 0, result.stderr);
});
const services = ['contact', 'newsletter', 'analytics'].filter(x => new RegExp(x + ':\\s*(true|false)').test(read('release-config.js')));
test('each service is independently releasable: a flag-only candidate passes; Contact also drops its hide rule', () => {
  for (const svc of services) {
    const dir = sandbox();
    try {
      const result = sh(['scripts/prepare-release-candidate.sh', svc], dir);
      assert.equal(result.status, 0, svc + ': ' + result.stderr);
      const cfg = read('release-config.js', dir);
      for (const other of services.filter(x => x !== svc)) assert.match(cfg, new RegExp(other + ':\\s*false'), other + ' stays off');
      assert.match(cfg, new RegExp(svc + ':\\s*true'));
      if (svc !== 'contact') assert.match(read('_redirects', dir), /^\/contact \/ 302$/m, 'Contact stays hidden');
      else assert.throws(() => read('_redirects', dir));
    } finally { rmSync(dir, {recursive: true, force: true}); }
  }
});
test('the invariants reject unsafe combinations: a Contact page left reachable, or a draft notice with a service on', () => {
  let dir = sandbox();
  try {
    rmSync(join(dir, '_redirects'));
    const result = sh(['scripts/check-release.sh'], dir);
    assert.equal(result.status, 1); assert.match(result.stderr, /disabled public Contact page/);
  } finally { rmSync(dir, {recursive: true, force: true}); }
  dir = sandbox();
  try {
    writeFileSync(join(dir, 'privacy.html'), '<p class="draft-banner">x</p>');
    const result = sh(['scripts/prepare-release-candidate.sh', 'contact'], dir);
    assert.equal(result.status, 1); assert.match(read('release-config.js', dir), /contact:\s*false/);
  } finally { rmSync(dir, {recursive: true, force: true}); }
});
