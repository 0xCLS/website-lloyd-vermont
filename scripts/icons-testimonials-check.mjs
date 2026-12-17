#!/usr/bin/env node
// Focused check for the testimonial additions and the monochrome-icon correction, in real Chrome over the DevTools protocol.
//   node scripts/icons-testimonials-check.mjs [--live] [--out DIR]
// Local mode builds dist/ and serves it; --live checks https://buildingyourownwealth.com. Screenshots go to --out (default: a temp folder).
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const live = process.argv.includes('--live');
const outArg = process.argv.indexOf('--out');
const out = outArg > 0 ? process.argv[outArg + 1] : mkdtempSync(join(tmpdir(), 'byow-icons-'));
mkdirSync(out, { recursive: true });
const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
let base = 'https://buildingyourownwealth.com', server, dist;
if (!live) {
  const snap = mkdtempSync(join(tmpdir(), 'byow-icons-src-'));
  execFileSync('sh', ['-c', `tar -C "${root}" --exclude=.git --exclude=dist --exclude=node_modules -cf - . | tar -C "${snap}" -xf -`]);
  execFileSync('sh', ['scripts/build-public.sh'], { cwd: snap, stdio: 'pipe' }); dist = join(snap, 'dist');
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
  server = createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
    const f = [join(dist, p), join(dist, p + '.html')].find(x => existsSync(x) && statSync(x).isFile());
    if (!f) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`;
}
const port = 9900 + Math.floor(Math.random() * 90), profile = mkdtempSync(join(tmpdir(), 'byow-icons-prof-'));
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let target; for (let i = 0; i < 60 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {} if (!target) await sleep(250); }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
let seq = 0; const pending = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise(r => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result.value;
await send('Page.enable');
const failures = []; const ok = (c, m) => { if (!c) failures.push(m); console.log((c ? 'PASS ' : 'FAIL ') + m); };
const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(out, name + '.png'), Buffer.from(r.data, 'base64')); };
const go = async (path, w) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 700 }); await send('Page.navigate', { url: base + path }); await sleep(2200);
  await ev(`localStorage.setItem('byow-analytics-consent-v1', JSON.stringify({choice:'denied'})); document.documentElement.style.scrollBehavior='auto'; true`); };

const TEXT = {
  oliver: ['“My journey with investing has been extremely beneficial. Understanding how putting my money into places that will allow it to work for me, instead of having the normal savings account has been very important to me.', 'This allows me to create a foundation for my future and even a path to create another income stream.”'],
  hartley: ['“I am truly grateful to you for introducing me to investing and opening my eyes to the possibilities of building wealth and securing my financial future. Your guidance, patience, encouragement, and willingness to share your knowledge have made a tremendous difference in my journey.”']
};
const PAGES = ['/', '/about', '/book', '/contact', '/privacy', '/newsletter-confirmed', '/404'];
const EMOJI_RISK = /[↗↘↖↙←→↑↓✦✳∞✔✅⭐\uD83C-\uDBFF️]/;

for (const w of [375, 768, 1024, 1440]) {
  // ---- icons on every page
  for (const p of PAGES) {
    await go(p, w);
    const r = await ev(`(()=>{
      const bad=[];const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
      while(n=walk.nextNode()){const t=n.textContent;if(/[\\u2197\\u2198\\u2196\\u2199\\u2190\\u2192\\u2191\\u2193\\u2726\\u2733\\u221E\\u2714\\u2705\\u2B50\\uFE0F]|[\\uD83C-\\uDBFF]/.test(t)&&!/^(SCRIPT|STYLE)$/.test(n.parentElement.tagName))bad.push(t.trim().slice(0,30));}
      const icons=[...document.querySelectorAll('svg.icon')];
      const unhidden=icons.filter(s=>s.getAttribute('aria-hidden')!=='true'||s.getAttribute('focusable')!=='false').length;
      const colorless=icons.filter(s=>{const c=getComputedStyle(s);return !(c.stroke.includes('rgb')||c.fill.includes('rgb')) }).length;
      // alignment: icon centre vs the centre of its link text box
      const misaligned=[];for(const s of icons){const a=s.closest('a,button');if(!a||s.classList.contains('icon-lg'))continue;const sr=s.getBoundingClientRect(),ar=a.getBoundingClientRect();if(!sr.width)continue;const dy=Math.abs((sr.top+sr.height/2)-(ar.top+ar.height/2));if(dy>(a.classList.contains('text-link')||a.classList.contains('bio-back-link')?7:4))misaligned.push((a.textContent||'').trim().slice(0,24)+' dy='+dy.toFixed(1));}
      const overflow=document.documentElement.scrollWidth>innerWidth+1;
      return {bad,unhidden,colorless,misaligned,overflow,icons:icons.length};})()`);
    ok(r.bad.length === 0, `${w} ${p}: no emoji-prone Unicode symbols in text${r.bad.length ? ' ' + JSON.stringify(r.bad) : ''}`);
    ok(r.unhidden === 0, `${w} ${p}: ${r.icons} inline icons are aria-hidden and not focusable`);
    ok(r.colorless === 0, `${w} ${p}: icons paint with currentColor`);
    ok(r.misaligned.length === 0, `${w} ${p}: icons vertically aligned with their text${r.misaligned.length ? ' ' + JSON.stringify(r.misaligned) : ''}`);
    ok(!r.overflow, `${w} ${p}: no horizontal overflow`);
  }
  // ---- homepage detail shots and external-link semantics
  await go('/', w);
  const ext = await ev(`[...document.querySelectorAll('a[target=_blank]')].filter(a=>a.querySelector('svg.icon')).map(a=>({t:a.textContent.trim().slice(0,30),d:a.querySelector('svg.icon path').getAttribute('d')}))`);
  ok(ext.every(x => x.d.startsWith('M3.5 12.5 12.5 3.5')), `${w} /: external links with an icon use the diagonal arrow${ext.length ? ' (' + ext.map(x => x.t).join('; ') + ')' : ''}`);
  const internal = await ev(`[...document.querySelectorAll('a:not([target=_blank]) .icon-slot svg.icon path')].filter(p=>p.getAttribute('d').startsWith('M3.5 12.5 12.5 3.5')).length`);
  ok(internal === 0, `${w} /: no internal link uses the diagonal arrow`);
  await ev(`document.querySelector('.ticker').scrollIntoView()`); await sleep(300); await shot(`home-ticker-principles-${w}`);
  for (let i = 0; i < 3; i++) { await ev(`document.querySelectorAll('.principle-icon')[${i}].scrollIntoView({block:'center'})`); await sleep(300); await shot(`home-principle-${i + 1}-${w}`); }
  // ---- testimonials
  await ev(`document.querySelector('#reflection').scrollIntoView()`); await sleep(300);
  const base5 = await ev(`({n:document.querySelectorAll('.testimonial-slides .testimonial').length,count:document.getElementById('testimonial-count').textContent,dots:document.querySelectorAll('.carousel-dot').length})`);
  ok(base5.n === 5 && base5.count === '01 / 05' && base5.dots === 5, `${w}: five testimonials, counter and dots updated`);
  const heights = [];
  for (let i = 0; i < 5; i++) {
    await ev(`document.querySelectorAll('.carousel-dot')[${i}].click()`); await sleep(250);
    const s = await ev(`(()=>{const f=document.querySelector('.testimonial:not([hidden])');const paras=[...f.querySelectorAll('blockquote p')].map(p=>p.textContent);return {idx:f.dataset.testimonialIndex,who:f.querySelector('figcaption strong').textContent,role:f.querySelector('figcaption span').textContent,paras,expand:!!f.querySelector('.testimonial-expand'),h:Math.round(f.getBoundingClientRect().height),count:document.getElementById('testimonial-count').textContent,current:document.querySelector('.carousel-dot.is-current')?.dataset.slide,bq:getComputedStyle(f.querySelector('blockquote')).color,overflow:f.scrollWidth>f.clientWidth+1}})()`);
    heights.push(s.h);
    if (i === 3) { ok(JSON.stringify(s.paras) === JSON.stringify(TEXT.oliver) && s.who === 'Phillip Oliver' && s.role === 'Auto Sales Manager' && !s.expand, `${w}: Phillip Oliver testimonial has exact wording and attribution, no truncation`); }
    if (i === 4) { ok(JSON.stringify(s.paras) === JSON.stringify(TEXT.hartley) && s.who === 'Denise Hartley' && s.role === 'Administrative Assistant' && !s.expand, `${w}: Denise Hartley testimonial has exact wording and attribution, no truncation`); }
    if (i >= 3) { ok(s.count === `0${i + 1} / 05` && s.current === String(i) && !s.overflow && !/rgb\(93, 96, 102\)/.test(s.bq), `${w}: slide ${i + 1} counter/dot sync, readable colour, no overflow`); await shot(`testimonial-${i + 1}-${w}`); }
    if (i < 3) { ok(s.who && s.expand, `${w}: existing testimonial ${i + 1} intact (${s.who})`); if (i === 0) await shot(`testimonial-1-${w}`); }
  }
  const spread = Math.max(...heights) - Math.min(...heights);
  console.log(`     slide heights at ${w}: ${heights.join(', ')} (natural heights; no forced equalisation)`);
  // keyboard: Next from last wraps; expand still works on an existing one
  await ev(`document.getElementById('testimonial-next').click()`); await sleep(200);
  ok((await ev(`document.getElementById('testimonial-count').textContent`)) === '01 / 05', `${w}: Next wraps from slide 5 to slide 1`);
  await ev(`document.querySelector('.testimonial:not([hidden]) .testimonial-expand').click()`); await sleep(200);
  const ex = await ev(`(()=>{const b=document.querySelector('.testimonial:not([hidden]) .testimonial-expand');return {aria:b.getAttribute('aria-expanded'),txt:b.textContent.trim(),svg:b.querySelectorAll('svg').length,full:!document.querySelector('.testimonial:not([hidden]) .full-testimonial').hidden}})()`);
  ok(ex.aria === 'true' && ex.full && /^Show less/.test(ex.txt) && ex.svg === 1, `${w}: existing "Read the full testimonial" still expands ("Show less" with a minus icon)`);
}
// ---- about / book detail shots
for (const w of [375, 1440]) { for (const [p, n] of [['/about', 'about'], ['/book', 'book']]) { await go(p, w); await shot(`${n}-top-${w}`); } }
chrome.kill(); server?.close();
console.log(`screenshots: ${out} (${readdirSync(out).length} files)`);
if (failures.length) { console.error(`\n${failures.length} FAILURE(S)`); for (const f of failures.slice(0, 20)) console.error('  ' + f); process.exit(1); }
console.log('\nicons-testimonials-check: OK'); process.exit(0);
