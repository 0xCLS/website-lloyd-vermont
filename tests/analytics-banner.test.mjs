import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const js = readFileSync(join(root, 'analytics-consent.js'), 'utf8');

test('every page that loads the consent script is covered by the analytics path allowlist, so the banner is never inert', () => {
  const allowed = [...js.match(/allowedPaths = new Map\(\[(.*?)\]\);/)[1].matchAll(/\['([^']+)'/g)].map(m => m[1]);
  for (const page of ['index', 'about', 'book', 'contact', 'privacy']) {
    assert.ok(allowed.includes('/' + (page === 'index' ? '' : page)), `/${page} missing from allowlist`);
    assert.ok(allowed.includes('/' + page + '.html') || page === 'index' || allowed.includes('/index.html'), `/${page}.html missing`);
  }
  // Query strings and fragments never enter the allowlist lookup (location.pathname only).
  assert.match(js, /allowedPaths\.get\(location\.pathname\)/);
});

test('the preference banner is only drawn after the page is known to be covered', () => {
  assert.ok(js.indexOf('if (!path) return;') < js.indexOf("document.createElement('section')"), 'banner must not be created on uncovered pages (its buttons would do nothing)');
  assert.ok(js.indexOf("document.createElement('section')") < js.indexOf("addEventListener('click', e => { const b=e.target.closest('button[data-choice]')"), 'handlers attach to the banner');
});

test('consent defaults to denied and nothing loads before an explicit grant', () => {
  assert.ok(js.indexOf("gtag('consent', 'default'") < js.indexOf('function load()'));
  const loadCalls = [...js.matchAll(/[^.\w]load\(\)/g)].length;
  assert.ok(loadCalls >= 1);
  assert.match(js, /if \(granted\) \{ status\.textContent='Analytics allowed\.'; load\(\); \}/, 'load only runs from a stored grant');
  assert.match(js, /if \(value === 'granted' && !granted\) \{ granted=true; load\(\); \}/, 'or an explicit grant click');
});
