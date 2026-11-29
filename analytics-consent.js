/* Controlled testing is restricted to loopback; production activation requires review. */
(function () {
  'use strict';
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!local) return;
  const key = 'byow-analytics-consent-v1';
  const allowed = new Set(['biography_view', 'testimonial_expand', 'book_purchase_click', 'contact_click', 'file_download']);
  let choice = null;
  try { choice = localStorage.getItem(key); } catch (_) { /* Default to denied. */ }
  let granted = choice === 'granted';
  window.dataLayer = window.dataLayer || [];
  const gtag = function () { window.dataLayer.push(arguments); };
  gtag('consent', 'default', {analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  const panel = document.createElement('section');
  panel.className = 'analytics-choice';
  panel.setAttribute('aria-label', 'Analytics preference');
  panel.innerHTML = '<p>Allow analytics to help us understand how this site is used? You can change your choice later.</p><button type="button" data-choice="grant">Allow analytics</button> <button type="button" data-choice="deny">Reject analytics</button><p role="status" aria-live="polite"></p>';
  document.body.append(panel);
  const status = panel.querySelector('[role=status]');
  const path = location.pathname.endsWith('/about.html') ? '/about.html' : '/';
  function event(name) { if (granted && allowed.has(name)) window.dataLayer.push({event:name, page_path:path}); }
  function load() {
    gtag('consent', 'update', {analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    const s=document.createElement('script'); s.async=true; s.src='https://www.googletagmanager.com/gtm.js?id=GTM-PCR569CV'; document.head.append(s);
    if (path === '/about.html') event('biography_view');
  }
  function set(value) {
    try { localStorage.setItem(key,value); } catch (_) { status.textContent='Your choice could not be saved.'; return; }
    if (value === 'denied' && granted) { location.reload(); return; }
    if (value === 'granted' && !granted) { granted=true; load(); }
    status.textContent = value === 'granted' ? 'Analytics allowed for this local test.' : 'Analytics rejected.';
  }
  panel.addEventListener('click', e => { const b=e.target.closest('button[data-choice]'); if(b) set(b.dataset.choice === 'grant' ? 'granted' : 'denied'); });
  document.addEventListener('click', e => {
    if (e.target.closest('.testimonial-expand[aria-expanded="true"]')) event('testimonial_expand');
    const a=e.target.closest('a[href]'); if (!a) return;
    const href=a.getAttribute('href');
    if (/^mailto:/i.test(href)) event('contact_click');
    if (a.hasAttribute('download')) event('file_download');
    if (a.dataset.analytics === 'book-purchase') event('book_purchase_click');
  });
  if (granted) { status.textContent='Analytics allowed for this local test.'; load(); }
  else if (choice === 'denied') status.textContent='Analytics rejected.';
})();
