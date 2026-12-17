import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'privacy.html'), 'utf8');
const anchors = [...html.matchAll(/<a\s([^>]*)>(.*?)<\/a>/gs)].map(m => ({ attrs: m[1], inner: m[2] }));
const href = a => (a.attrs.match(/href="([^"]*)"/) || [])[1] || '';
const external = a => /^https?:\/\//.test(href(a)) && !/^https:\/\/buildingyourownwealth\.com/.test(href(a));

test('every external link on the Privacy Notice opens in a new tab with opener protection and a spoken indication', () => {
  const ext = anchors.filter(external);
  assert.ok(ext.length >= 12, `expected the 7 policy links and 5 social links, found ${ext.length}`);
  for (const a of ext) {
    assert.match(a.attrs, /target="_blank"/, href(a));
    const rel = (a.attrs.match(/rel="([^"]*)"/) || [])[1] || '';
    assert.ok(rel.split(/\s+/).includes('noopener') && rel.split(/\s+/).includes('noreferrer'), `${href(a)} rel=${rel}`);
    assert.ok(/new tab/i.test(a.inner) || /new tab/i.test(a.attrs), `${href(a)} has no new-tab indication`);
  }
});

test('internal navigation, Contact links and consent controls keep normal behaviour', () => {
  for (const a of anchors.filter(a => !external(a))) assert.doesNotMatch(a.attrs, /target=/, href(a));
  assert.ok(anchors.some(a => href(a) === 'contact.html'));
  const js = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'analytics-consent.js'), 'utf8');
  assert.match(js, /<a href="privacy\.html">Privacy Notice<\/a>/, 'consent panel link stays same-tab');
});
