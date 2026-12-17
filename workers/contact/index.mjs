const SENDER = 'website@contact-notify.buildingyourownwealth.com';
const CATEGORIES = new Set(['General Inquiry', 'Book Inquiry', 'Speaking Engagement', 'Media or Interview Request', 'Other']);
const MAX_BYTES = 8192;
const response = (status, message, extra = {}) => Response.json({message}, {status, headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff', ...extra}});
// Release switch. Only the exact value "open" accepts submissions; missing, empty, differently cased or any other value is closed.
const isOpen = env => typeof env?.CONTACT_STATE === 'string' && env.CONTACT_STATE === 'open';
async function readLimited(request) {
  const reader = request.body?.getReader(); if (!reader) throw new Error('body');
  let size = 0; const parts = [];
  while (true) { const {done, value} = await reader.read(); if (done) break; size += value.byteLength; if (size > MAX_BYTES) { await reader.cancel(); throw new Error('size'); } parts.push(value); }
  const data = new Uint8Array(size); let pos = 0; for (const p of parts) {data.set(p,pos); pos += p.length;} return new TextDecoder('utf-8',{fatal:true}).decode(data);
}
export default {
  async fetch(request, env) {
    // First check: while closed, nothing is read, rate-limited, verified or delivered, whatever the method.
    if (!isOpen(env)) return response(503,'The contact form is temporarily unavailable. Please try again later.',{'Retry-After':'300'});
    if (request.method !== 'POST') return response(405,'Method not allowed.');
    const origin = request.headers.get('Origin');
    if (!env.ALLOWED_ORIGIN || origin !== env.ALLOWED_ORIGIN || !env.EXPECTED_HOSTNAME || !env.TURNSTILE_SECRET || !env.EMAIL || !env.CONTACT_DESTINATION || !env.RATE_LIMITER) return response(403,'The form is unavailable. Please try again later.');
    if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) return response(415,'Invalid request.');
    const ip = request.headers.get('CF-Connecting-IP'); if (!ip) return response(403,'Unable to verify this request.');
    try { if (!(await env.RATE_LIMITER.limit({key:ip})).success) return response(429,'Please wait before trying again.'); } catch { return response(503,'The form is unavailable. Please try again later.'); }
    let data; try { data=JSON.parse(await readLimited(request)); } catch {return response(400,'Please check your submission.');}
    if (!data || typeof data !== 'object' || Array.isArray(data)) return response(400,'Please check your submission.');
    const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max ? v.trim() : null;
    const name = text(data.name,100), email = text(data.email,254), category = text(data.category,50), message = text(data.message,4000), token = text(data.token,2048);
    if (!name || /[\r\n\x00-\x1f\x7f]/.test(name) || !email || /[\r\n\s\x00-\x1f\x7f]/.test(email) || !/^[^@]+@[^@]+\.[^@]+$/.test(email) || !CATEGORIES.has(category) || !message || !token || data.website) return response(400,'Please check the form and try again.');
    let verification; try {
      const cf = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:token,remoteip:ip}), signal:AbortSignal.timeout(10000)});
      if (!cf.ok) throw new Error('verification'); verification = await cf.json();
    } catch { return response(503,'Verification is unavailable. Please try again later.'); }
    if (verification.success !== true || verification.action !== 'contact' || verification.hostname !== env.EXPECTED_HOSTNAME) return response(403,'Verification failed. Please try again.');
    try { await env.EMAIL.send({from:{email:SENDER,name:'Building Your Own Wealth website'},to:env.CONTACT_DESTINATION,replyTo:email,subject:'New website contact inquiry',text:`Name: ${name}\nEmail: ${email}\nCategory: ${category}\n\nMessage:\n${message}`}); }
    catch { return response(503,'Your message could not be sent. Please try again later.'); }
    return response(200,'Thank you. Your message has been sent.');
  }
};
