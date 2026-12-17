const menuButton = document.getElementById('menu-toggle');
const primaryNavigation = document.getElementById('primary-navigation');
menuButton.addEventListener('click', () => {
  const isOpen = primaryNavigation.classList.toggle('open');
  menuButton.setAttribute('aria-expanded', String(isOpen));
  menuButton.setAttribute('aria-label', isOpen ? 'Close main navigation' : 'Open main navigation');
});
primaryNavigation.addEventListener('click', event => {
  if (event.target.closest('a')) {
    primaryNavigation.classList.remove('open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Open main navigation');
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    const returnFocus = primaryNavigation.classList.contains('open') && primaryNavigation.contains(document.activeElement);
    primaryNavigation.classList.remove('open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Open main navigation');
    if (returnFocus) menuButton.focus();
  }
});


// V5 testimonial carousel: intentional navigation only; no autoplay while reading.
const ICON_PLUS = '<span class="icon-slot" aria-hidden="true"><svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 2.5v11M2.5 8h11"/></svg></span>';
const ICON_MINUS = '<span class="icon-slot" aria-hidden="true"><svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.5 8h11"/></svg></span>';
const testimonialSlides = Array.from(document.querySelectorAll('.testimonial-slides .testimonial'));
if (testimonialSlides.length > 0) {
  const dots = Array.from(document.querySelectorAll('.carousel-dot'));
  const count = document.getElementById('testimonial-count');
  const carousel = document.querySelector('.testimonial-carousel');
  let activeIndex = 0;

  function collapseTestimonial(slide) {
    const full = slide.querySelector('.full-testimonial');
    const excerpt = slide.querySelector('.testimonial-excerpt');
    const button = slide.querySelector('.testimonial-expand');
    if (!full || !button) return;  // complete testimonials have nothing to expand
    full.hidden = true;
    excerpt.hidden = false;
    button.setAttribute('aria-expanded', 'false');
    button.innerHTML = (slide.dataset.testimonialIndex === '2' ? 'Read the full commentary' : 'Read the full testimonial') + ' ' + ICON_PLUS;
  }
  function showTestimonial(index) {
    activeIndex = (index + testimonialSlides.length) % testimonialSlides.length;
    testimonialSlides.forEach((slide, i) => {
      if (i !== activeIndex) collapseTestimonial(slide);
      slide.hidden = i !== activeIndex;
    });
    dots.forEach((dot, i) => {
      dot.classList.toggle('is-current', i === activeIndex);
      dot.setAttribute('aria-current', String(i === activeIndex));
    });
    count.textContent = `${String(activeIndex + 1).padStart(2, '0')} / ${String(testimonialSlides.length).padStart(2, '0')}`;
  }
  document.getElementById('testimonial-previous').addEventListener('click', () => showTestimonial(activeIndex - 1));
  document.getElementById('testimonial-next').addEventListener('click', () => showTestimonial(activeIndex + 1));
  dots.forEach((dot, i) => dot.addEventListener('click', () => showTestimonial(i)));
  testimonialSlides.forEach(slide => {
    const expand = slide.querySelector('.testimonial-expand');
    if (!expand) return;
    expand.addEventListener('click', () => {
      const full = slide.querySelector('.full-testimonial');
      const excerpt = slide.querySelector('.testimonial-excerpt');
      const button = slide.querySelector('.testimonial-expand');
      const expanding = full.hidden;
      full.hidden = !expanding;
      excerpt.hidden = expanding;
      button.setAttribute('aria-expanded', String(expanding));
      button.innerHTML = expanding ? 'Show less ' + ICON_MINUS :
        (slide.dataset.testimonialIndex === '2' ? 'Read the full commentary' : 'Read the full testimonial') + ' ' + ICON_PLUS;
    });
  });
  carousel.addEventListener('keydown', event => {
    if (event.target.matches('button') && event.key === 'ArrowRight') {
      event.preventDefault(); showTestimonial(activeIndex + 1);
    } else if (event.target.matches('button') && event.key === 'ArrowLeft') {
      event.preventDefault(); showTestimonial(activeIndex - 1);
    }
  });
  showTestimonial(0);
}

const compoundForm = document.getElementById('compound-form');
if (compoundForm) {
  const formatAmount = value => new Intl.NumberFormat(undefined, Math.abs(value) >= 1e15 ? { notation: 'scientific', maximumFractionDigits: 6 } : { maximumFractionDigits: 2 }).format(value);
  const updateCalculator = () => {
    const fields = ['start', 'monthly', 'rate', 'years'].map(name => compoundForm.elements[name]);
    const error = document.getElementById('calculator-error');
    fields.forEach(field => field.setAttribute('aria-invalid', String(!field.validity.valid || field.value.trim() === '')));
    if (fields.some(field => field.getAttribute('aria-invalid') === 'true')) {
      error.textContent = 'Enter a valid value within the stated limits for each field.';
      document.getElementById('calculator-results').hidden = true;
      return;
    }
    error.textContent = '';
    const [start, monthly, rate, years] = fields.map(field => Number(field.value));
    const monthlyRate = Math.expm1(Math.log1p(rate / 100) / 12);
    let value = start;
    const values = [start], contributions = [start];
    for (let month = 1; month <= years * 12; month++) {
      value = value * (1 + monthlyRate) + monthly;
      if (month % 12 === 0) { values.push(value); contributions.push(start + monthly * month); }
    }
    const total = start + monthly * years * 12;
    document.getElementById('calc-ending').textContent = formatAmount(value);
    document.getElementById('calc-contributions').textContent = formatAmount(total);
    document.getElementById('calc-growth').textContent = formatAmount(value - total);
    const max = Math.max(1, ...values, ...contributions);
    const points = series => series.map((v, i) => `${i * 600 / years},${210 - v / max * 200}`).join(' ');
    const axisFormat = number => new Intl.NumberFormat(undefined, number >= 1e12 ? { notation: 'scientific', maximumFractionDigits: 2 } : { notation: 'compact', maximumFractionDigits: 2 }).format(number);
    document.getElementById('chart-max').textContent = axisFormat(max);
    document.getElementById('chart-mid').textContent = axisFormat(max / 2);
    document.getElementById('chart-year-mid').textContent = `Year ${years / 2}`;
    document.getElementById('chart-year-end').textContent = `Year ${years}`;
    document.getElementById('chart-value').setAttribute('points', points(values));
    document.getElementById('chart-contributions').setAttribute('points', points(contributions));
    document.getElementById('calculator-results').hidden = false;
  };
  compoundForm.addEventListener('submit', event => { event.preventDefault(); updateCalculator(); });
  updateCalculator();
}
// Announce provider feedback without claiming a subscription succeeded ourselves.
const newsletterArea = document.getElementById('newsletter-signup');
if (newsletterArea) {
  const labelProviderFeedback = () => {
    newsletterArea.querySelectorAll('[data-element="errors"], .formkit-alert-error').forEach((node) => {
      node.setAttribute('role', 'alert');
      node.setAttribute('aria-live', 'assertive');
      node.querySelectorAll('li').forEach((message) => {
        if (/recaptcha not valid/i.test(message.textContent)) {
          message.textContent = 'We could not verify your submission. Please try again later.';
        }
      });
    });
    newsletterArea.querySelectorAll('.formkit-alert-success, [data-element="success-message"]').forEach((node) => {
      node.setAttribute('role', 'status');
      node.setAttribute('aria-live', 'polite');
    });
  };
  labelProviderFeedback();
  new MutationObserver(labelProviderFeedback).observe(newsletterArea, { childList: true, subtree: true });
}

// Local testing is separate from the explicit, default-off production switch.
const release = window.BYOW_RELEASE || {};
const localTest = release.localTesting === true && (location.hostname === 'localhost' || location.hostname === '127.0.0.1');
const newsletterEnabled = localTest || (release.newsletter === true && location.origin === 'https://buildingyourownwealth.com');
if (newsletterArea && newsletterEnabled) {
  // Kit's embed (and the Google reCAPTCHA it loads) contacts third parties as soon as it runs, before any analytics choice.
  // Load it only after the visitor asks for the signup form, and say plainly what that loads.
  const availability = document.getElementById('newsletter-availability');
  const note = newsletterArea.querySelector('.signup-note');
  if (availability) availability.hidden = true;
  if (note) note.hidden = true;
  const gate = document.createElement('div');
  gate.className = 'signup-gate';
  gate.innerHTML = '<p><strong>Subscribe to the newsletter</strong></p><p id="signup-gate-notice" class="signup-note">The signup form is provided by Kit, our email service, and protected by Google reCAPTCHA. Loading it sends your IP address and browser details to Kit and Google. Nothing is loaded until you choose to continue. See the <a href="privacy.html">privacy notice</a>.</p><button type="button" class="button dark" aria-describedby="signup-gate-notice">Show the signup form</button><p class="signup-note signup-gate-status" role="status" aria-live="polite"></p>';
  newsletterArea.append(gate);
  const gateButton = gate.querySelector('button');
  const gateStatus = gate.querySelector('.signup-gate-status');
  let kit;
  const loadKit = () => {
    if (kit) kit.remove();
    gateButton.disabled = true;
    gateStatus.textContent = 'Loading the signup form…';
    kit = document.createElement('script');
    kit.async = true;
    kit.dataset.uid = 'da43c37dd7';
    kit.src = 'https://building-your-own-wealth.kit.com/da43c37dd7/index.js';
    // An archived or unavailable form can still return a successful script response.
    // Treat the form as available only after Kit has actually rendered one.
    const observer = new MutationObserver(() => {
      if (newsletterArea.querySelector('form')) { gate.hidden = true; observer.disconnect(); }
    });
    observer.observe(newsletterArea, { childList: true, subtree: true });
    kit.onerror = () => { gateButton.disabled = false; gateStatus.textContent = 'The signup form could not be loaded. Please try again later.'; };
    kit.onload = () => setTimeout(() => {
      if (!newsletterArea.querySelector('form')) { gateButton.disabled = false; gateStatus.textContent = 'Newsletter signup is not available right now. Please try again later.'; }
    }, 4000);
    newsletterArea.append(kit);
  };
  gateButton.addEventListener('click', loadKit);
}

// The contact form stays off until a verified endpoint and release approval exist.
const contactForm = document.getElementById('contact-form');
const contactEnabled = release.contact === true && location.origin === 'https://buildingyourownwealth.com';
if (contactForm && contactEnabled && /^0x[A-Za-z0-9_-]{10,}$/.test(release.contactSiteKey || '')) {
  const status = document.getElementById('contact-status');
  const submit = contactForm.querySelector('button[type=submit]');
  const fallback = document.getElementById('contact-unavailable');
  let widget;
  window.byowContactReady = () => {
    widget = window.turnstile.render('#contact-turnstile', {sitekey: release.contactSiteKey, action:'contact', 'error-callback': () => {status.textContent='Verification is temporarily unavailable. Please try again later.';}});
    contactForm.hidden = false; fallback.hidden = true;
  };
  const provider = document.createElement('script');
  provider.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=byowContactReady';
  provider.async = true; provider.defer = true;
  provider.onerror = () => {fallback.hidden = false;};
  document.head.append(provider);
  contactForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!contactForm.reportValidity()) return;
    const token = window.turnstile.getResponse(widget);
    if (!token) {status.textContent='Please complete the verification before sending.'; return;}
    const data = Object.fromEntries(new FormData(contactForm).entries()); data.token = token;
    submit.disabled = true; status.textContent='Sending your message…';
    try {
      const result = await fetch('/api/contact', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      const body = await result.json(); status.textContent = body.message || 'Please try again later.';
      if (result.ok) contactForm.reset();
    } catch {status.textContent='Your message could not be sent. Please try again later.';}
    finally {window.turnstile.reset(widget); submit.disabled = false;}
  });
}
