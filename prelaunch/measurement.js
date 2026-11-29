/* Prelaunch only: deliberately not loaded by production pages. */
(function (root) {
  'use strict';
  const events = new Set(['newsletter_signup', 'book_purchase_click', 'biography_view', 'testimonial_expand', 'contact_click', 'file_download']);
  const pages = new Set(['/', '/about.html']);
  let granted = false;
  function setConsent(value) { granted = value === true; }
  function track(event, path, options = {}) {
    if (!granted || !events.has(event)) return false;
    // Signup must originate from a verified confirmation, not a submission or click.
    if (event === 'newsletter_signup' && options.confirmed !== true) return false;
    // Never use query strings, fragments, dynamic paths, free text or user data.
    const cleanPath = typeof path === 'string' ? path.split(/[?#]/, 1)[0] : '';
    if (!pages.has(cleanPath)) return false;
    root.dataLayer = root.dataLayer || [];
    root.dataLayer.push({ event, page_path: cleanPath });
    return true;
  }
  root.prelaunchMeasurement = Object.freeze({ setConsent, track });
})(globalThis);
