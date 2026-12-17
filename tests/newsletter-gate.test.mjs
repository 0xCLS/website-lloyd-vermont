import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'script.js'), 'utf8');
const start = source.indexOf('if (newsletterArea && newsletterEnabled) {');
const end = source.indexOf('// The contact form stays off');
assert.ok(start > 0 && end > start, 'newsletter block found');
const block = source.slice(start, end);
function run(enabled) {
  const appended = []; let click;
  const el = tag => ({tag, dataset: {}, hidden: false, children: [], remove() { this.removed = true; }, querySelector(sel) { return sel === 'button' ? button : sel === '.signup-gate-status' ? status : null; }, append(x) { appended.push(x); }, set innerHTML(v) { this.html = v; }});
  const button = {disabled: false, addEventListener: (_, fn) => { click = fn; }};
  const status = {textContent: ''};
  const newsletterArea = {querySelector: () => null, append: x => appended.push(x)};
  const document = {createElement: tag => el(tag), getElementById: () => null};
  class MutationObserver { observe() {} disconnect() {} }
  new Function('newsletterArea', 'newsletterEnabled', 'document', 'MutationObserver', 'setTimeout', block)(newsletterArea, enabled, document, MutationObserver, () => 0);
  return {appended, click: () => click && click()};
}
test('Kit and reCAPTCHA are not requested until the visitor asks for the signup form', () => {
  const page = run(true);
  assert.equal(page.appended.filter(x => x.tag === 'script').length, 0);
  assert.equal(page.appended.length, 1);
  assert.match(page.appended[0].html, /Kit/); assert.match(page.appended[0].html, /Google reCAPTCHA/); assert.match(page.appended[0].html, /Nothing is loaded until you choose/); assert.match(page.appended[0].html, /href="privacy\.html"/);
  page.click();
  const scripts = page.appended.filter(x => x.tag === 'script');
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].src, 'https://building-your-own-wealth.kit.com/da43c37dd7/index.js');
});
test('nothing is added when the newsletter switch is off', () => {
  const page = run(false);
  assert.equal(page.appended.length, 0);
});
