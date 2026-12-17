/* Production activation requires explicit release and privacy approvals. */
(function () {
  'use strict';
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const config = window.BYOW_RELEASE || {};
  const testing = config.localTesting === true && local;
  const production = config.analytics === true && location.origin === 'https://buildingyourownwealth.com';
  if (!testing && !production) return;
  const container = testing ? config.testGtm : config.productionGtm;
  if (!/^GTM-[A-Z0-9]+$/.test(container || '')) return;
  // Fail closed if a test container is accidentally selected for production.
  if (production && (container === config.testGtm || container !== 'GTM-K2CWNC4L')) return;
  const key = 'byow-analytics-consent-v1';
  const allowed = new Set(['page_view', 'biography_view', 'testimonial_expand', 'book_purchase_click', 'contact_click', 'file_download']);
  let choice = null;
  try { choice = localStorage.getItem(key); } catch (_) { /* Default to denied. */ }
  let granted = choice === 'granted';
  window.dataLayer = window.dataLayer || [];
  const gtag = function () { window.dataLayer.push(arguments); };
  gtag('consent', 'default', {analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  // Only known pages enter analytics. Query strings, fragments and unknown paths
  // are deliberately excluded; external referrers are omitted rather than invented.
  const allowedPaths = new Map([['/', '/'], ['/index.html', '/'], ['/about', '/about'], ['/about.html', '/about.html'], ['/book', '/book'], ['/book.html', '/book.html'], ['/contact', '/contact'], ['/contact.html', '/contact.html'], ['/privacy', '/privacy'], ['/privacy.html', '/privacy.html']]);
  const path = allowedPaths.get(location.pathname);
  if (!path) return;
  const panel = document.createElement('section');
  panel.className = 'analytics-choice';
  panel.setAttribute('aria-label', 'Analytics preference');
  panel.innerHTML = '<p class="analytics-choice__eyebrow">Your privacy</p><p class="analytics-choice__title" id="analytics-choice-title">Help us improve your experience.</p><p class="analytics-choice__text">Optional analytics show us which pages are useful. Nothing is sent to Google Analytics unless you allow it, and you can change your choice at any time. <a href="privacy.html">Privacy Notice</a></p><div class="analytics-choice__actions" role="group" aria-labelledby="analytics-choice-title"><button type="button" data-choice="grant">Allow analytics</button><button type="button" data-choice="deny">Reject analytics</button></div><p class="analytics-choice__status" role="status" aria-live="polite"></p>';
  // On the Contact page the panel joins the page flow (above the footer) on narrow screens, so it can never sit over a form field.
  const footer = document.querySelector('.site-footer');
  if (/^\/contact(\.html)?$/.test(location.pathname) && footer) { panel.classList.add('is-inline'); footer.before(panel); } else document.body.append(panel);
  const status = panel.querySelector('[role=status]');
  // Publish the panel height so styles can keep content, focused fields and the footer clear of it.
  const reserve = () => document.documentElement.style.setProperty('--analytics-panel-h', getComputedStyle(panel).position === 'fixed' ? Math.ceil(panel.getBoundingClientRect().height + 24) + 'px' : '0px');
  if (window.ResizeObserver) new ResizeObserver(reserve).observe(panel); reserve();
  const decided = () => panel.classList.add('is-decided');
  if (choice === 'granted' || choice === 'denied') decided();
  let referrer = '';
  try {
    const previous = new URL(document.referrer);
    const previousPath = allowedPaths.get(previous.pathname);
    if (previous.origin === location.origin && previousPath) referrer = previous.origin + previousPath;
  } catch (_) { /* No safe same-origin referrer. */ }
  const context = {safe_page_location: location.origin + path, safe_page_referrer: referrer};
  window.dataLayer.push(context);
  function event(name) { if (granted && allowed.has(name)) window.dataLayer.push({event:name, ...context}); }
  function load() {
    gtag('consent', 'update', {analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    window.dataLayer.push({'gtm.start': Date.now(), event:'gtm.js'});
    const s=document.createElement('script'); s.async=true; s.src='https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(container); document.head.append(s);
    event('page_view');
    if (path === '/about.html' || path === '/about') event('biography_view');
  }
  function set(value) {
    let saved = true;
    try { localStorage.setItem(key,value); } catch (_) { saved = false; }
    if (value === 'granted' && !saved) { status.textContent='Your choice could not be saved; analytics remains off.'; return; }
    if (value === 'denied') {
      const wasGranted = granted;
      granted = false;
      gtag('consent', 'update', {analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
      // Expire accessible GA cookies at host and parent-domain scopes. HttpOnly or
      // provider cookies cannot be removed by site JavaScript.
      document.cookie.split(';').map(c => c.trim().split('=')[0]).filter(n => /^_ga(?:_|$)/.test(n)).forEach(name => {
        ['', ';domain=' + location.hostname, ';domain=.buildingyourownwealth.com'].forEach(domain => {
          document.cookie = name + '=; Max-Age=0; path=/; SameSite=Lax' + domain;
        });
      });
      if (wasGranted && saved) { location.reload(); return; }
      if (!saved) { status.textContent='Analytics is off for this page, but your choice could not be saved.'; return; }
    }
    if (value === 'granted' && !granted) { granted=true; load(); }
    status.textContent = value === 'granted' ? 'Analytics allowed.' : 'Analytics rejected.';
    if (saved) decided();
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
  if (granted) { status.textContent='Analytics allowed.'; load(); }
  else if (choice === 'denied') status.textContent='Analytics rejected.';
})();
