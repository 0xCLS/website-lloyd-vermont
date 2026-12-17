#!/usr/bin/env node
// Automated render QA for the public site: functional, responsive, keyboard, accessibility and visual-regression checks
// in real Chrome at 375, 768, 1024 and 1440 px (true viewport emulation through the DevTools protocol).
//
//   node scripts/qa-render.mjs                          build dist/, serve it locally and check it
//   node scripts/qa-render.mjs --base https://buildingyourownwealth.com    check live production
//
// Options
//   --out DIR          screenshots are written here (default: a temp directory)
//   --baseline DIR     compare each screenshot with DIR/<page>-<width>.png (fails above --tolerance, default 0.15 % of pixels)
//   --update-baseline  write the screenshots into --baseline instead of comparing
//   --compare LIST     comma-separated page keys to compare (default: all pages with a baseline file)
//   --axe PATH         path to axe.min.js; adds a WCAG 2.x A/AA scan (serious/critical violations fail)
//   --pages LIST       comma-separated paths (default /,/about,/book,/contact,/privacy)
//   --consent          local run only: switch on the consent panel (localTesting, Google blocked) and check/capture it
//   --hide-consent     hide the consent panel in full-page screenshots, so page-content baselines stay comparable
// Environment: CHROME overrides the Chrome binary.
//
// Locally the Contact form is hidden by design (it only starts on the production origin), so the local run reveals it
// to measure layout; against production the real, script-initialised state must be visible with the fallback hidden.
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i < 0 ? d : (argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[i + 1]); };
const PAGES = String(opt('pages', '/,/about,/book,/contact,/privacy')).split(',');
const WIDTHS = [375, 768, 1024, 1440];
const outDir = opt('out', null) || mkdtempSync(join(tmpdir(), 'byow-qa-'));
const baseline = opt('baseline', null);
const update = argv.includes('--update-baseline');
const tolerance = parseFloat(opt('tolerance', '0.15'));
const compareOnly = opt('compare', null) ? String(opt('compare')).split(',') : null;
const axePath = opt('axe', null);
const consent = argv.includes('--consent'), hideConsent = argv.includes('--hide-consent');
mkdirSync(outDir, { recursive: true });
if (baseline) mkdirSync(baseline, { recursive: true });

const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!CHROME) { console.error('No Chrome found; set CHROME.'); process.exit(2); }

// ---- target: live URL or a local static server over dist/ ----
let base = opt('base', null), server;
const live = !!base;
if (!live) {
  execFileSync('sh', ['scripts/build-public.sh'], { cwd: root, stdio: 'pipe' });
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.xml': 'application/xml', '.txt': 'text/plain' };
  server = createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
    if (consent && p === '/release-config.js') { res.writeHead(200, { 'Content-Type': 'application/javascript' }); return res.end(readFileSync(join(root, 'dist', p), 'utf8').replace('localTesting: false', 'localTesting: true')); }
    const f = [join(root, 'dist', p), join(root, 'dist', p + '.html')].find(x => existsSync(x) && statSync(x).isFile());
    if (!f) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
}

// ---- Chrome over CDP ----
const port = 9400 + Math.floor(Math.random() * 400);
const profile = mkdtempSync(join(tmpdir(), 'byow-qa-profile-'));
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let target;
for (let i = 0; i < 60 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {} if (!target) await sleep(250); }
if (!target) { chrome.kill(); console.error('Chrome did not start'); process.exit(2); }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
let seq = 0; const pending = new Map(); const events = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.error ? { __error: m.error.message } : m.result); pending.delete(m.id); } else if (m.method) events.push(m); };
const send = (method, params = {}) => new Promise(r => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const evalJS = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.__error || r.exceptionDetails) throw new Error(r.__error || r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || '')); return r.result.value; };
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
if (!live) await send('Network.setBlockedURLs', { urls: ['*googletagmanager.com*', '*google-analytics.com*'] });

const failures = []; const notes = [];
// Known, owner-approved design elements that axe flags; listed explicitly so anything new still fails.
const KNOWN_AXE = [{ id: 'color-contrast', target: '.membership-feature > strong', why: 'decorative aria-hidden "Since 2008" flourish in the approved design' }];
const fail = (key, msg) => { failures.push(`${key}: ${msg}`); };
const key = (pg, w) => `${pg === '/' ? 'home' : pg.slice(1)}-${w}`;

// Pixel comparison done inside Chrome with a canvas, so no image library is needed.
async function diffPercent(aB64, bB64) {
  return evalJS(`(async()=>{const load=s=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src='data:image/png;base64,'+s});
  const [a,b]=await Promise.all([load(${JSON.stringify(aB64)}),load(${JSON.stringify(bB64)})]);
  if(a.width!==b.width||a.height!==b.height) return {size:[a.width,a.height,b.width,b.height],pct:100};
  const px=i=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);return x.getImageData(0,0,i.width,i.height).data};
  const A=px(a),B=px(b);let d=0;for(let i=0;i<A.length;i+=4){if(Math.abs(A[i]-B[i])+Math.abs(A[i+1]-B[i+1])+Math.abs(A[i+2]-B[i+2])>24)d++}
  return {pct:100*d/(A.length/4)}})()`);
}

const PAGE_CHECKS = `(()=>{
  const q=s=>document.querySelector(s);
  const bad=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>innerWidth+1&&getComputedStyle(e).position!=='fixed'&&!e.closest('.carousel,[class*=carousel],.hero-media,.testimonial')}).slice(0,3).map(e=>e.tagName.toLowerCase()+'.'+e.className);
  const sheets=[...document.styleSheets].map(s=>s.href||'');
  const scripts=[...document.scripts].map(s=>s.src).filter(Boolean);
  const heads=[...document.querySelectorAll('h1,h2,h3')].map(h=>+h.tagName[1]);
  let skip=false;for(let i=1;i<heads.length;i++)if(heads[i]-heads[i-1]>1)skip=true;
  return {iw:innerWidth,sw:document.documentElement.scrollWidth,overflow:bad,sheets,scripts,
    h1s:document.querySelectorAll('h1').length,h1:parseFloat(getComputedStyle(q('h1')).fontSize),lang:document.documentElement.lang,
    main:!!q('main'),skipHeadings:skip,
    imgsNoAlt:[...document.images].filter(i=>!i.hasAttribute('alt')).length,
    brokenImgs:[...document.images].filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.src.split('/').pop())};
})()`;

const CONTACT_CHECKS = `(()=>{
  const f=document.querySelector('#contact-form'),u=document.querySelector('#contact-unavailable'),sel=document.querySelector('#contact-category'),inp=document.querySelector('#contact-name');
  const cs=getComputedStyle(sel),ci=getComputedStyle(inp),r=sel.getBoundingClientRect(),ri=inp.getBoundingClientRect();
  const chevron=(cs.backgroundImage||'').includes('svg');
  const pos=cs.backgroundPosition; const bsz=cs.backgroundSize;
  return {formHidden:f.hidden,fallbackHidden:u.hidden,
    labels:[...f.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(c=>c.id&&c.id!=='contact-website').every(c=>document.querySelector('label[for='+c.id+']')),
    appearance:cs.appearance,chevron,padRight:parseFloat(cs.paddingRight),padLeft:parseFloat(cs.paddingLeft),pos,bsz,
    selH:r.height,inputH:ri.height,selW:r.width,inputW:ri.width,options:sel.options.length,required:sel.required,
    cols:getComputedStyle(document.querySelector('.contact-grid')).gridTemplateColumns.split(' ').length,
    btnH:document.querySelector('.contact-submit').getBoundingClientRect().height};
})()`;

const PRIVACY_CHECKS = `(()=>{
  const wrap=document.querySelector('.privacy-wrap'),p=document.querySelector('.privacy-wrap>p:not(:first-of-type)'),t=document.querySelector('.privacy-table');
  const cw=wrap.getBoundingClientRect().width,pw=p.getBoundingClientRect().width;
  const cv=document.createElement('canvas').getContext('2d');const st=getComputedStyle(p);cv.font=st.fontWeight+' '+st.fontSize+' '+st.fontFamily;
  const sample='Cloudflare delivers this website and protects it from abuse, and so receives your IP address and request details';
  const avg=cv.measureText(sample).width/sample.length;
  const trs=[...t.querySelectorAll('tbody tr')];
  return {cw,pw,fill:pw/cw,charsPerLine:pw/avg,tableW:t.getBoundingClientRect().width,
    tableOverflow:t.scrollWidth>t.clientWidth+1,rows:trs.length,
    cards:getComputedStyle(trs[0]).display==='block',
    h2:[...document.querySelectorAll('.privacy-wrap h2')].map(h=>parseFloat(getComputedStyle(h).fontSize)),
    noDraft:!/draft|tbc/i.test(document.body.innerText)};
})()`;


const PANEL_CHECKS = `(()=>{
  const p=document.querySelector('.analytics-choice'); if(!p) return {missing:true};
  const r=p.getBoundingClientRect(),cs=getComputedStyle(p),vw=document.documentElement.clientWidth,vh=innerHeight;
  const bs=[...p.querySelectorAll('button')].map(b=>{const c=getComputedStyle(b),q=b.getBoundingClientRect();return {t:b.textContent,w:Math.round(q.width),h:Math.round(q.height),bg:c.backgroundColor,fg:c.color,bd:c.borderTopWidth+c.borderTopColor,fs:c.fontSize,fw:c.fontWeight,br:c.borderRadius}});
  const eb=p.querySelector('.analytics-choice__eyebrow'),ti=p.querySelector('.analytics-choice__title'),a=p.querySelector('a');
  const open=!p.classList.contains('is-decided');
  return {open,left:r.left,right:vw-r.right,bottom:vh-r.bottom,top:r.top,w:r.width,h:r.height,vw,vh,pos:cs.position,radius:cs.borderTopLeftRadius,shadow:cs.boxShadow,bw:cs.borderTopWidth,
    eyebrow:eb&&eb.innerText,eyebrowSize:eb&&parseFloat(getComputedStyle(eb).fontSize),title:ti&&ti.innerText,titleSize:ti&&parseFloat(getComputedStyle(ti).fontSize),
    link:a&&a.getAttribute('href'),linkText:a&&a.textContent,bs,name:p.getAttribute('aria-label'),labelled:p.querySelector('[role=group]')&&p.querySelector('[role=group]').getAttribute('aria-labelledby'),
    status:p.querySelector('[role=status]').textContent,live:p.querySelector('[role=status]').getAttribute('aria-live'),
    reserve:getComputedStyle(document.documentElement).getPropertyValue('--analytics-panel-h')};
})()`;
const OVERLAP = `(async()=>{document.documentElement.style.scrollBehavior='auto';
  const pn=document.querySelector('.analytics-choice'); if(getComputedStyle(pn).position!=='fixed') return {controls:99,hit:[],footerCovered:false,inline:true};
  const pr=pn.getBoundingClientRect();
  const sel=[...document.querySelectorAll('#contact-form input:not([type=hidden]):not(#contact-website),#contact-form select,#contact-form textarea,#contact-form button,#contact-form .cf-turnstile,#contact-form [class*=turnstile]')].filter(e=>e.offsetParent);
  const hit=[];
  for(const el of sel){ el.focus&&el.focus({preventScroll:false}); await new Promise(r=>setTimeout(r,60)); const q=el.getBoundingClientRect();
    if(q.width&&q.right>pr.left&&q.left<pr.right&&q.bottom>pr.top&&q.top<pr.bottom) hit.push((el.id||el.className||el.tagName)+'@'+Math.round(q.top)+'-'+Math.round(q.bottom)+' panel '+Math.round(pr.top)+' sy'+Math.round(scrollY)); }
  scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
  const last=document.querySelector('.footer-legal').getBoundingClientRect(); const links=[...document.querySelectorAll('.site-footer a')].map(a=>a.getBoundingClientRect());
  const lowest=Math.max(last.bottom,...links.map(q=>q.bottom)); const covered=lowest>pr.top&&pr.bottom>0;
  return {controls:sel.length,hit,footerCovered:covered,lowest,top:pr.top,h:getComputedStyle(document.documentElement).getPropertyValue('--analytics-panel-h'),fp:getComputedStyle(document.querySelector('.site-footer')).paddingBottom};
})()`;

async function tabTo(id, max = 12) {
  await evalJS(`document.body.focus();document.activeElement&&document.activeElement.blur&&document.activeElement.blur()`);
  for (let i = 0; i < max; i++) {
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    if (await evalJS(`document.activeElement&&document.activeElement.id`) === id) return true;
  }
  return false;
}

for (const pg of PAGES) {
  for (const w of WIDTHS) {
    const k = key(pg, w);
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 500 });
    events.length = 0;
    await send('Page.navigate', { url: base + pg });
    await sleep(live ? 4000 : 1500);
    // settle: entrance transitions/animations must be finished before measuring or taking screenshots
    for (let i = 0; i < 20 && await evalJS(`document.getAnimations().some(a=>a.playState==='running')`); i++) await sleep(250);
    await sleep(400);
    const isContact = pg === '/contact', isPrivacy = pg === '/privacy';
    if (isContact && !live) await evalJS(`document.querySelector('#contact-form').hidden=false;document.querySelector('#contact-unavailable').hidden=true;true`);
    const r = await evalJS(PAGE_CHECKS);
    if (r.sw > r.iw) fail(k, `horizontal scroll (scrollWidth ${r.sw} > ${r.iw}); ${r.overflow.join(', ')}`);
    if (r.h1s !== 1) fail(k, `expected one h1, found ${r.h1s}`);
    if (!r.main) fail(k, 'no <main> landmark');
    if (!r.lang) fail(k, 'missing html lang');
    if (r.skipHeadings) fail(k, 'heading levels skip');
    if (r.imgsNoAlt) fail(k, `${r.imgsNoAlt} image(s) without alt`);
    if (r.brokenImgs.length) fail(k, `broken images: ${r.brokenImgs}`);
    if (!r.sheets.every(s => /\/_a\/styles\.[0-9a-f]{10}\.css$/.test(s))) fail(k, `unversioned stylesheet: ${r.sheets}`);
    if (!r.scripts.filter(s => !/cloudflare|google/.test(s)).every(s => /\/_a\/[a-z-]+\.[0-9a-f]{10}\.js$|release-config\.js$/.test(s))) fail(k, `unversioned script: ${r.scripts}`);
    if (r.h1 > (w >= 1024 ? 125 : 70)) fail(k, `oversized h1 (${r.h1}px)`);
    const exc = events.filter(e => e.method === 'Runtime.exceptionThrown').map(e => e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text);
    if (exc.length) fail(k, `page script errors: ${exc.slice(0, 2).join(' | ')}`);

    if (isContact) {
      const c = await evalJS(CONTACT_CHECKS);
      if (c.formHidden) fail(k, 'contact form is hidden');
      if (!c.fallbackHidden) fail(k, 'unavailable message is showing');
      if (!c.labels) fail(k, 'a form control has no associated label');
      if (c.appearance !== 'none') fail(k, `select appearance is ${c.appearance}, expected none (custom chevron)`);
      if (!c.chevron) fail(k, 'select has no chevron background');
      if (c.padRight < 44) fail(k, `select right padding ${c.padRight}px is too small for the chevron`);
      if (c.padRight - c.padLeft < 20) fail(k, 'select right padding not larger than left');
      if (!/right/.test(c.pos) && !/100%|9\d(\.\d+)?%/.test(c.pos) && !/\d{3,}/.test(c.pos)) fail(k, `unexpected chevron position ${c.pos}`);
      if (Math.abs(c.selH - c.inputH) > 1.5) fail(k, `select height ${c.selH} differs from input height ${c.inputH}`);
      if (c.selH < 44 || c.btnH < 44) fail(k, `touch target below 44px (select ${c.selH}, button ${c.btnH})`);
      if (Math.abs(c.selW - c.inputW) > 1) fail(k, 'select width differs from other fields');
      if (c.options < 2 || !c.required) fail(k, 'select lost its options or required attribute');
      if (w >= 1024 && c.cols !== 2) fail(k, `expected two columns, got ${c.cols}`);
      if (w < 800 && c.cols !== 1) fail(k, `expected one column, got ${c.cols}`);
      // keyboard: reach the select by Tab, see a focus ring, change the value with the arrow key, native <select> stays native
      if (!(await tabTo('contact-category'))) fail(k, 'select not reachable with Tab');
      else {
        const ring = await evalJS(`(()=>{const s=getComputedStyle(document.activeElement);return {style:s.outlineStyle,w:parseFloat(s.outlineWidth)}})()`);
        if (ring.style === 'none' || ring.w < 2) fail(k, 'no visible focus ring on the select');
        // type-ahead ("B" selects "Book Inquiry") works on a closed native select on every platform; ArrowDown opens the popup on macOS
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'b', code: 'KeyB', text: 'b', unmodifiedText: 'b', windowsVirtualKeyCode: 66 });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'b', code: 'KeyB', windowsVirtualKeyCode: 66 });
        await sleep(200);
        const v = await evalJS(`document.querySelector('#contact-category').value`);
        if (v !== 'Book Inquiry') fail(k, `keyboard type-ahead did not select "Book Inquiry" (value: ${JSON.stringify(v)})`);
        await evalJS(`document.querySelector('#contact-category').selectedIndex=0;true`);
      }
    }
    if (isPrivacy) {
      const c = await evalJS(PRIVACY_CHECKS);
      if (!c.noDraft) fail(k, 'draft/tbc text present');
      if (w >= 1024 && c.fill < 0.9) fail(k, `paragraphs use only ${(c.fill * 100).toFixed(0)}% of the content width`);
      if (c.charsPerLine > 115) fail(k, `line length ${c.charsPerLine.toFixed(0)} characters is too long`);
      if (c.charsPerLine < 28) fail(k, `line length ${c.charsPerLine.toFixed(0)} characters is too short`);
      if (c.tableOverflow) fail(k, 'table overflows its container');
      if (c.rows !== 5) fail(k, `expected 5 service rows, found ${c.rows}`);
      if (w <= 720 && !c.cards) fail(k, 'table did not switch to stacked cards on mobile');
      if (w > 720 && c.cards) fail(k, 'table is stacked on a wide viewport');
      if (c.h2.some(s => s > 32)) fail(k, `oversized section heading ${Math.max(...c.h2)}px`);
      notes.push(`${k}: ${c.charsPerLine.toFixed(0)} chars/line, ${(c.fill * 100).toFixed(0)}% of content width`);
    }

    if (consent) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: w < 500 ? 667 : 900, deviceScaleFactor: 1, mobile: w < 500 });
      await evalJS(`localStorage.clear();true`); await send('Page.reload'); await sleep(1500);
      const reveal = () => isContact && !live ? evalJS(`document.querySelector('#contact-form').hidden=false;document.querySelector('#contact-unavailable').hidden=true;true`) : null;
      await reveal();
      const c = await evalJS(PANEL_CHECKS);
      if (c.missing) fail(k, 'consent panel is not shown'); else {
        if (!c.open) fail(k, 'panel starts in the compact state before any choice');
        if (c.eyebrow !== 'YOUR PRIVACY') fail(k, `eyebrow reads ${JSON.stringify(c.eyebrow)}`);
        if (c.title !== 'Help us improve your experience.') fail(k, `heading reads ${JSON.stringify(c.title)}`);
        if (c.link !== 'privacy.html' || c.linkText !== 'Privacy Notice') fail(k, 'Privacy Notice link missing or wrong');
        if (c.bs.length !== 2 || c.bs[0].t !== 'Allow analytics' || c.bs[1].t !== 'Reject analytics') fail(k, 'choice buttons missing or renamed');
        else for (const f of ['w', 'h', 'bg', 'fg', 'bd', 'fs', 'fw', 'br']) if (c.bs[0][f] !== c.bs[1][f]) fail(k, `Allow/Reject differ in ${f}: ${c.bs[0][f]} vs ${c.bs[1][f]}`);
        if (c.bs.some(b => b.h < 44)) fail(k, 'a choice button is under 44px tall');
        if (isContact && c.pos !== 'static') fail(k, 'on Contact the panel must be in the page flow'); if (c.pos === 'fixed' && (c.left < 8 || c.right < 8 || c.bottom < 8)) fail(k, `panel too close to the viewport edge (L${c.left} R${c.right} B${c.bottom})`);
        if (c.pos !== 'fixed' && !(isContact && c.pos === 'static')) fail(k, `panel position is ${c.pos}`);
        if (parseFloat(c.radius) < 4 || c.shadow === 'none') fail(k, 'panel lost its radius or shadow');
        if (c.eyebrowSize > 12 || c.titleSize < 17) fail(k, 'eyebrow/heading type sizes outside the design');
        if (c.name !== 'Analytics preference' || c.labelled !== 'analytics-choice-title' || c.live !== 'polite') fail(k, 'panel accessible names/live region changed');
        if (w <= 600 && c.h > 0.42 * c.vh) fail(k, `panel takes ${(c.h / c.vh * 100).toFixed(0)}% of a ${c.vh}px-tall mobile screen`);
        if (!/^\d+px$/.test(c.reserve.trim())) fail(k, 'panel height is not reserved for scroll padding');
        notes.push(`${k}: panel ${Math.round(c.w)}x${Math.round(c.h)}px open`);
        const shotOpen = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(outDir, `panel-${k}-open.png`), Buffer.from(shotOpen.data, 'base64'));
        if (isContact) {
          const o = await evalJS(OVERLAP);
          if (o.controls < 5) fail(k, `only ${o.controls} contact controls checked`);
          if (o.hit.length) fail(k, `consent panel covers contact control(s) when focused: ${o.hit}`);
          if (o.footerCovered) fail(k, `consent panel covers footer content at the bottom of the page (${JSON.stringify(o)})`);
        } else {
          await evalJS(`scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});true`);
          const o = await evalJS(`(()=>{const pr=document.querySelector('.analytics-choice').getBoundingClientRect();return Math.max(...[...document.querySelectorAll('.site-footer a,.footer-legal')].map(a=>a.getBoundingClientRect().bottom))>pr.top})()`);
          if (o) fail(k, 'consent panel covers footer content at the bottom of the page');
        }
        // choose: Reject stores a decision, the panel becomes the compact bar and the choice survives a reload
        await evalJS(`scrollTo({top:0,behavior:'instant'});document.querySelector('[data-choice=deny]').click();true`); await sleep(400);
        const d = await evalJS(PANEL_CHECKS);
        if (d.open || d.status !== 'Analytics rejected.') fail(k, `after Reject: compact=${!d.open}, status ${JSON.stringify(d.status)}`);
        if (d.h >= c.h) fail(k, 'compact bar is not smaller than the open panel');
        if (await evalJS(`localStorage.getItem('byow-analytics-consent-v1')`) !== 'denied') fail(k, 'Reject was not stored');
        if (await evalJS(`performance.getEntriesByType('resource').some(r=>/googletagmanager|google-analytics/.test(r.name))`)) fail(k, 'a Google request was made without consent');
        const shotDec = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(outDir, `panel-${k}-decided.png`), Buffer.from(shotDec.data, 'base64'));
        await send('Page.reload'); await sleep(1200);
        const e = await evalJS(PANEL_CHECKS);
        if (e.open || e.status !== 'Analytics rejected.') fail(k, 'stored choice not restored after reload');
        await evalJS(`localStorage.clear();true`);
        await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 500 });
        await send('Page.reload'); await sleep(1500);
        for (let i = 0; i < 20 && await evalJS(`document.getAnimations().some(a=>a.playState==='running')`); i++) await sleep(250);
        if (isContact) await evalJS(`document.querySelector('#contact-form').hidden=false;document.querySelector('#contact-unavailable').hidden=true;true`);
      }
    }

    if (axePath && (w === 1024 || w === 375)) {
      await evalJS(readFileSync(axePath, 'utf8'));
      const res = await evalJS(`axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}).then(r=>r.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,t:v.nodes[0].target.join(' ')})))`);
      for (const v of res) {
        const known = KNOWN_AXE.find(x => x.id === v.id && v.t === x.target);
        (['serious', 'critical'].includes(v.impact) && !known ? fail : (kk, m) => notes.push(`${kk}: ${m}`))(k, `axe ${v.impact} ${v.id} x${v.n} (${v.t})${known ? ' [known: ' + known.why + ']' : ''}`);
      }
    }

    // keyboard checks scroll the page; the sticky header would otherwise be captured mid-page
    await evalJS(`document.activeElement&&document.activeElement.blur&&document.activeElement.blur();window.scrollTo({top:0,left:0,behavior:'instant'});true`); await sleep(300);
    // Full-page capture: grow the emulated viewport to the content height and capture normally, so sticky and fixed elements
    // (header, analytics banner) are drawn where a visitor at the top of a tall screen would see them.
    if (hideConsent) await evalJS(`document.querySelector('.analytics-choice')&&(document.querySelector('.analytics-choice').style.display='none');true`);
    const lm = await send('Page.getLayoutMetrics');
    const fullH = Math.min(Math.ceil(lm.cssContentSize.height), 5000);
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: fullH, deviceScaleFactor: 1, mobile: w < 500 });
    await sleep(500);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 500 });
    writeFileSync(join(outDir, `${k}.png`), Buffer.from(shot.data, 'base64'));
    if (baseline) {
      const bf = join(baseline, `${k}.png`);
      if (update) writeFileSync(bf, Buffer.from(shot.data, 'base64'));
      else if (existsSync(bf) && (!compareOnly || compareOnly.includes(pg === '/' ? 'home' : pg.slice(1)))) {
        const d = await diffPercent(readFileSync(bf).toString('base64'), shot.data);
        if (d.pct > tolerance) fail(k, `visual regression: ${d.pct.toFixed(2)}% of pixels differ from baseline${d.size ? ' (size ' + d.size.join('x') + ')' : ''}`);
        else notes.push(`${k}: visual diff ${d.pct.toFixed(3)}%`);
      }
    }
  }
}

chrome.kill(); server?.close();
console.log(`qa-render: ${live ? 'LIVE ' : 'local '}${base}  screenshots: ${outDir}`);
for (const n of notes) console.log('  ' + n);
if (failures.length) { console.error(`\n${failures.length} FAILURE(S):`); for (const f of failures) console.error('  FAIL ' + f); process.exit(1); }
console.log(`\nqa-render: OK (${PAGES.length} pages x ${WIDTHS.length} widths)`); process.exit(0);
