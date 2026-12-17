import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const attr = (html, selector) => { const m = html.match(new RegExp(`<meta ${selector} content="([^"]*)"`)); return m && m[1]; };

// Lloyd's wording, verbatim.
const HOME = 'Explore investing education and long-term wealth creation through ownership of shares and participation in your national economy with author Lloyd A. Vermont Sr.';

test("homepage description, Open Graph and Twitter descriptions are Lloyd's exact wording", () => {
  const html = read('index.html');
  assert.equal(attr(html, 'name="description"'), HOME);
  assert.equal(attr(html, 'property="og:description"'), HOME);
  assert.equal(attr(html, 'name="twitter:description"'), HOME);
  assert.ok(!html.includes('family legacy with author'), 'old homepage description is gone');
});

test('titles, canonical URLs and sharing images are unchanged', () => {
  const html = read('index.html');
  assert.match(html, /<title>Building Your Own Wealth… Yourself! \| Lloyd A\. Vermont Sr\.<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/buildingyourownwealth\.com\/">/);
  assert.equal(attr(html, 'property="og:title"'), 'Building Your Own Wealth… Yourself! | Lloyd A. Vermont Sr.');
  assert.equal(attr(html, 'property="og:url"'), 'https://buildingyourownwealth.com/');
  assert.equal(attr(html, 'property="og:image"'), 'https://buildingyourownwealth.com/assets/cover-option-b2-1200.png');
  assert.equal(attr(html, 'name="twitter:image"'), 'https://buildingyourownwealth.com/assets/cover-option-b2-1200.png');
});

test('Book, About, Contact and Privacy keep their own descriptions', () => {
  const want = {
    'book.html': 'Explore Building Your Own Wealth… Yourself! by Lloyd A. Vermont Sr., an accessible introduction to investing and compounding.',
    'about.html': 'Learn about Lloyd A. Vermont Sr., his investing philosophy, mentorship and commitment to financial education.',
    'contact.html': 'Contact Lloyd A. Vermont Sr. about Building Your Own Wealth… Yourself!.',
    'privacy.html': 'How buildingyourownwealth.com handles personal information: hosting, performance measurement, the Contact form, optional analytics and the newsletter.'
  };
  for (const [f, d] of Object.entries(want)) {
    const html = read(f);
    assert.equal(attr(html, 'name="description"'), d, f);
    assert.notEqual(attr(html, 'name="description"'), HOME, f);
    if (/og:description/.test(html)) assert.notEqual(attr(html, 'property="og:description"'), HOME, f);
  }
});

const js = read('analytics-consent.js'), css = read('styles.css');

test('consent panel carries the eyebrow, heading, equal choices and a Privacy Notice link', () => {
  assert.match(js, /analytics-choice__eyebrow">Your privacy</);
  assert.match(css, /\.analytics-choice \.analytics-choice__eyebrow\{[^}]*text-transform:uppercase/);
  assert.match(js, /id="analytics-choice-title">Help us improve your experience\.</);
  assert.match(js, /<a href="privacy\.html">Privacy Notice<\/a>/);
  assert.match(js, /data-choice="grant">Allow analytics<\/button><button type="button" data-choice="deny">Reject analytics<\/button>/);
});

test('Allow and Reject share one style rule: no button is visually promoted', () => {
  assert.ok(!/\.analytics-choice button\s*\+\s*button/.test(css), 'no sibling-specific button style');
  assert.ok(!/button\[data-choice=["']?(grant|deny)/.test(css), 'no per-choice style');
  assert.match(css, /\.analytics-choice button\{[^}]*min-height:46px/);
});

test('consent behaviour is untouched: denied by default, loads only after a grant, revocation clears cookies', () => {
  assert.ok(js.indexOf("gtag('consent', 'default'") < js.indexOf('function load()'));
  assert.match(js, /analytics_storage:'denied'/);
  assert.match(js, /if \(value === 'granted' && !granted\) \{ granted=true; load\(\); \}/);
  assert.match(js, /\/\^_ga\(\?:_\|\$\)\//);
  assert.match(js, /location\.reload\(\)/);
  assert.match(js, /aria-label', 'Analytics preference'/);
  assert.match(js, /role="status" aria-live="polite"/);
});

test('panel reserves its own height so it cannot trap content or focused fields, with edge spacing and a mobile layout', () => {
  assert.match(js, /--analytics-panel-h/);
  assert.match(css, /html\{scroll-padding-bottom:var\(--analytics-panel-h/);
  assert.match(css, /\.site-footer\{padding-bottom:calc\(44px \+ var\(--analytics-panel-h/);
  assert.match(css, /@media\(max-width:600px\)\{\.analytics-choice\{[^}]*left:var\(--panel-gap\);right:var\(--panel-gap\)/);
  assert.match(css, /\.analytics-choice\.is-decided/);
});

test('on Contact the panel joins the page flow on narrow screens so it cannot cover form fields', () => {
  assert.match(js, /\/\^\\\/contact\(\\\.html\)\?\$\/\.test\(location\.pathname\)/);
  assert.match(js, /panel\.classList\.add\('is-inline'\); footer\.before\(panel\)/);
  assert.match(css, /@media\(max-width:800px\)\{\.analytics-choice\.is-inline\{position:static/);
});
