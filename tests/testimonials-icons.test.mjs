import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const home = read('index.html');

test('new testimonials: exact wording and attribution, no expand control, existing three intact', () => {
  assert.match(home, /<blockquote class="testimonial-excerpt"><p>“My journey with investing has been extremely beneficial\. Understanding how putting my money into places that will allow it to work for me, instead of having the normal savings account has been very important to me\.<\/p><p>This allows me to create a foundation for my future and even a path to create another income stream\.”<\/p><\/blockquote>\s*<figcaption><strong>Phillip Oliver<\/strong><span>Auto Sales Manager<\/span><\/figcaption>/);
  assert.match(home, /<blockquote class="testimonial-excerpt"><p>“I am truly grateful to you for introducing me to investing and opening my eyes to the possibilities of building wealth and securing my financial future\. Your guidance, patience, encouragement, and willingness to share your knowledge have made a tremendous difference in my journey\.”<\/p><\/blockquote>\s*<figcaption><strong>Denise Hartley<\/strong><span>Administrative Assistant<\/span><\/figcaption>/);
  for (const who of ['A mentee of Lloyd A. Vermont Sr.', 'Dr. Gabrielle Campbell', 'Dr. Neil Parsadsingh']) assert.ok(home.includes(`<strong>${who}</strong>`), who);
  assert.equal((home.match(/<figure class="testimonial/g) || []).length, 5);
  assert.equal((home.match(/class="carousel-dot/g) || []).length, 5);
  assert.match(home, /id="testimonial-count"[^>]*>01 \/ 05</);
  assert.equal((home.match(/is-complete/g) || []).length, 2);
});

test('no emoji-prone Unicode symbols remain in pages or script strings', () => {
  const risky = /[←-⇿✦✳∞✔✅⭐️]|[\uD83C-\uDBFF]/;
  for (const f of [...readdirSync(new URL('..', import.meta.url)).filter(x => x.endsWith('.html')), 'script.js', 'analytics-consent.js']) {
    const text = read(f).replace(/<script[\s\S]*?<\/script>/g, '');
    assert.doesNotMatch(f === 'script.js' || f.endsWith('.js') ? read(f) : text, risky, f);
  }
});

test('icons: inline SVG, decorative, currentColor, direction follows link behaviour', () => {
  const css = read('styles.css');
  assert.match(css, /\.icon\{[^}]*stroke:currentColor/);
  for (const f of readdirSync(new URL('..', import.meta.url)).filter(x => x.endsWith('.html'))) {
    for (const m of read(f).matchAll(/<svg class="icon[^"]*"[^>]*>/g)) assert.match(m[0], /aria-hidden="true" focusable="false"/, f);
  }
  const external = [...home.matchAll(/<a [^>]*target="_blank"[^>]*>[^<]*<span class="icon-slot"[^>]*><svg[^>]*><path d="([^"]*)"/g)].map(m => m[1]);
  assert.ok(external.length >= 1);
  for (const d of external) assert.ok(d.startsWith('M3.5 12.5 12.5 3.5'), 'external links use the diagonal arrow');
  const diagonal = [...home.matchAll(/<a [^>]*>[^<]*<span class="icon-slot"[^>]*><svg[^>]*><path d="M3\.5 12\.5 12\.5 3\.5/g)].filter(m => !/target="_blank"/.test(m[0]));
  assert.equal(diagonal.length, 0, 'internal links do not use the diagonal arrow');
  // accessible names are unchanged (text, not icons)
  assert.match(home, /aria-label="Previous testimonial"/);
  assert.match(home, /aria-label="Next testimonial"/);
  assert.match(home, /aria-label="Explore on YouTube \(opens in a new tab\)"/);
});
