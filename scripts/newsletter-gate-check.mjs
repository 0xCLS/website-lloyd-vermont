#!/usr/bin/env node
// Click-to-load protection check for the newsletter signup, in real Chrome over the DevTools protocol.
//   node scripts/newsletter-gate-check.mjs            build dist/, serve it locally with the local-testing switch on, check the gate
//   node scripts/newsletter-gate-check.mjs --live     check production: switch OFF = no gate/Kit/Google; switch ON = click-to-load gate, nothing before the click, Kit after it, never any Google Analytics
// It never submits the form. Network requests are recorded from the first byte, so "nothing before the click" is proven, not assumed.
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const live = process.argv.includes('--live');
const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
let base = 'https://buildingyourownwealth.com', server;
if (!live) {
  execFileSync('sh', ['scripts/build-public.sh'], { cwd: root, stdio: 'pipe' });
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
  server = createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
    const f = [join(root, 'dist', p), join(root, 'dist', p + '.html')].find(x => existsSync(x) && statSync(x).isFile());
    if (!f) { res.writeHead(404); return res.end(); }
    let body = readFileSync(f); if (p === '/release-config.js') body = body.toString().replace('localTesting: false', 'localTesting: true');
    res.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream' }); res.end(body);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`;
}
const port = 9800 + Math.floor(Math.random() * 100), profile = mkdtempSync(join(tmpdir(), 'byow-gate-'));
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let target; for (let i = 0; i < 60 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {} if (!target) await sleep(250); }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
let seq = 0; const pending = new Map(); const urls = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } else if (m.method === 'Network.requestWillBeSent') urls.push(m.params.request.url); };
const send = (method, params = {}) => new Promise(r => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result.value;
await send('Page.enable'); await send('Network.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 900, deviceScaleFactor: 1, mobile: false });
const third = re => urls.filter(u => re.test(u));
const KIT = /kit\.com|convertkit/, RECAPTCHA = /google\.com\/recaptcha|gstatic\.com\/recaptcha/, GA = /googletagmanager\.com|google-analytics\.com|analytics\.google\.com/;
const failures = []; const ok = (c, m) => { if (!c) failures.push(m); console.log((c ? 'PASS ' : 'FAIL ') + m); };

await send('Page.navigate', { url: base + '/' }); await sleep(3000);
await ev(`document.querySelector('#newsletter').scrollIntoView()`); await sleep(500);
const gate = await ev(`(()=>{const g=document.querySelector('.signup-gate');return g?{text:g.innerText,btn:!!g.querySelector('button'),hidden:g.hidden}:null})()`);
const soon = await ev(`(document.querySelector('#newsletter-availability')||{}).hidden===false`);
const flagOn = live && /newsletter:\s*true/.test(await (await fetch(base + '/release-config.js', { cache: 'no-store' })).text());
const label = live ? 'production' : 'local';
if (live && !flagOn) {
  ok(!gate, 'production: no signup gate is rendered while the newsletter switch is off');
  ok(soon, 'production: "coming soon" notice is shown');
  ok(third(KIT).length === 0 && third(RECAPTCHA).length === 0, 'production: no request to Kit or reCAPTCHA');
  ok(third(GA).length === 0, 'production: no request to Google Tag Manager/Analytics before consent');
} else {
  ok(gate && gate.btn, `${label}: click-to-load gate with a "Show the signup form" button is shown`);
  ok(gate && /Kit/.test(gate.text) && /Google reCAPTCHA/.test(gate.text) && /Nothing is loaded until you choose/.test(gate.text), `${label}: gate names Kit and reCAPTCHA and says nothing loads until you choose`);
  ok(third(KIT).length === 0 && third(RECAPTCHA).length === 0, `${label}: no request to Kit or reCAPTCHA before the click`);
  ok(third(GA).length === 0, `${label}: no request to Google Tag Manager/Analytics before any analytics choice`);
  const mark = urls.length;
  await ev(`document.querySelector('.signup-gate button').click()`); await sleep(6000);
  const after = urls.slice(mark);
  ok(after.some(u => /building-your-own-wealth\.kit\.com\/da43c37dd7\/index\.js/.test(u)), `${label}: after the click the Kit embed for form da43c37dd7 is requested`);
  ok(!after.some(u => GA.test(u)), `${label}: loading the signup form makes no Google Tag Manager/Analytics request`);
  ok(!(await ev(`document.cookie`)).includes('_ga'), `${label}: no Google Analytics cookie`);
  const f = await ev(`(()=>{const f=document.querySelector('#newsletter-signup form');return f?{email:!!f.querySelector('[name=email_address]'),name:!!f.querySelector('[name="fields[first_name]"]'),text:f.innerText}:null})()`);
  ok(f && f.email && f.name, `${label}: form has Email Address and First Name fields`);
  ok(f && /By subscribing, you agree to receive book and financial education updates from Lloyd A\. Vermont Sr\. Confirm your subscription by email\. Unsubscribe at any time\./.test(f.text), `${label}: consent language is shown with the form`);
}
if (live) {
  const page = await fetch(base + '/newsletter-confirmed', { redirect: 'manual' }); const html = await page.text();
  ok(page.status === 200 && /Thank you for <em>joining us\.<\/em>/.test(html), `${label}: /newsletter-confirmed is served with the refined page`);
  ok(/name="robots" content="noindex,nofollow"/.test(html) && !/<script/i.test(html), `${label}: /newsletter-confirmed is noindex and has no scripts`);
}
chrome.kill(); server?.close();
if (failures.length) { console.error(`\n${failures.length} FAILURE(S)`); process.exit(1); }
console.log('\nnewsletter-gate-check: OK'); process.exit(0);
