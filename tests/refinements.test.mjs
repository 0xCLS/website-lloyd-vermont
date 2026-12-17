import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'styles.css'), 'utf8');
const read = f => readFileSync(join(root, f), 'utf8');

test('inquiry select keeps a native <select> but draws its own chevron with room on the right', () => {
  assert.match(read('contact.html'), /<select id="contact-category" name="category" required>/);
  const rule = css.match(/\.contact-form-panel select\{[^}]*\}/)[0];
  assert.match(rule, /appearance:none/);
  assert.match(rule, /background-image:url\("data:image\/svg\+xml/);
  assert.match(rule, /background-position:right 1\.2rem center/);
  const pad = parseFloat(rule.match(/padding-right:([\d.]+)rem/)[1]);
  assert.ok(pad >= 3, `right padding ${pad}rem leaves too little room for the chevron`);
  assert.match(css, /@media\(forced-colors:active\)\{\.contact-form-panel select\{[^}]*appearance:auto/, 'forced-colors mode falls back to the native control');
  assert.match(css, /\.contact-form-panel select:invalid\{color:var\(--muted\)\}/, 'placeholder option is muted');
});

test('privacy paragraphs use the content area with a bounded measure, not the old 68ch cap', () => {
  const rule = css.match(/\.privacy-wrap>p\{[^}]*\}/)[0];
  assert.doesNotMatch(rule, /68ch/);
  const rem = parseFloat(rule.match(/max-width:([\d.]+)rem/)[1]);
  const wrap = parseFloat(css.match(/\.privacy-wrap\{max-width:(\d+)px\}/)[1]);
  assert.ok(rem * 16 >= wrap * 0.9, 'paragraphs should fill at least 90% of the content area');
  assert.ok(rem * 16 <= wrap, 'paragraph measure must not exceed the content area');
});

test('the brand link names itself with its visible text (WCAG 2.5.3) and the active nav link meets AA contrast', () => {
  for (const f of ['index.html', 'about.html', 'book.html', 'contact.html', 'privacy.html']) {
    assert.match(read(f), /class="brand" href="index\.html#top" aria-label="Lloyd A\. Vermont Sr\. Education Ownership Legacy, home"|class="brand" href="#top" aria-label="Lloyd A\. Vermont Sr\. Education Ownership Legacy, home"/, f);
  }
  assert.match(css, /\.navigation a\[aria-current="page"\] \{ color: #c43321;/);
});

test('the render QA tool is syntactically valid and covers the four required widths', () => {
  execFileSync(process.execPath, ['--check', join(root, 'scripts', 'qa-render.mjs')]);
  assert.match(read('scripts/qa-render.mjs'), /const WIDTHS = \[375, 768, 1024, 1440\]/);
});
