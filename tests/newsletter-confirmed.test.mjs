import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../newsletter-confirmed.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

test('confirmation page: approved copy', () => {
  assert.match(html, /<span class="eyebrow dark">THE NEWSLETTER<\/span>/);
  assert.match(html, /<h1>Thank you for <em>joining us\.<\/em><\/h1>/);
  assert.match(html, /Your subscription is confirmed\. Thank you for being part of the Building Your Own Wealth\.\.\. Yourself! community\./);
  assert.match(html, /<a class="button dark" href="index\.html">Return to the homepage /);
  assert.match(html, /Educational information only, not personalized financial advice\./);
  assert.match(html, /<header class="site-header">/);
});

test('confirmation page: privacy safeguards unchanged', () => {
  assert.match(html, /<meta name="robots" content="noindex,nofollow">/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /<iframe|<form|<img|<link rel="(?!stylesheet)/i);
  assert.deepEqual([...html.matchAll(/(?:href|src|action)="([^"]*)"/g)].map(m => m[1]).filter(u => /^(https?:)?\/\//.test(u) || /[?]/.test(u)), []);
  assert.doesNotMatch(html, /googletagmanager|google-analytics|gtag|G-1MVFT27TST|GTM-/);
});

test('confirmation page: accessible markup and footer anchoring without a fixed overlay', () => {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /class="skip-link" href="#main"/);
  assert.match(html, /<main id="main"/);
  assert.match(html, /<svg class="confirm-mark" aria-hidden="true" focusable="false"/);
  assert.equal((html.match(/<h1>/g) || []).length, 1);
  const block = css.slice(css.indexOf('.confirm-page{'));
  assert.match(block, /\.confirm-page\{[^}]*min-height:100dvh;display:flex;flex-direction:column\}/);
  assert.match(block, /\.confirm-main\{flex:1 0 auto/);
  assert.doesNotMatch(block, /position:\s*(fixed|sticky)/);
});
