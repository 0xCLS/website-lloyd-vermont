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
    full.hidden = true;
    excerpt.hidden = false;
    button.setAttribute('aria-expanded', 'false');
    button.innerHTML = (slide.dataset.testimonialIndex === '2' ? 'Read the full commentary' : 'Read the full testimonial') + ' <span aria-hidden="true">+</span>';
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
    slide.querySelector('.testimonial-expand').addEventListener('click', () => {
      const full = slide.querySelector('.full-testimonial');
      const excerpt = slide.querySelector('.testimonial-excerpt');
      const button = slide.querySelector('.testimonial-expand');
      const expanding = full.hidden;
      full.hidden = !expanding;
      excerpt.hidden = expanding;
      button.setAttribute('aria-expanded', String(expanding));
      button.innerHTML = expanding ? 'Show less <span aria-hidden="true">−</span>' :
        (slide.dataset.testimonialIndex === '2' ? 'Read the full commentary' : 'Read the full testimonial') + ' <span aria-hidden="true">+</span>';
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
  const kit = document.createElement('script');
  kit.async = true;
  kit.dataset.uid = 'da43c37dd7';
  kit.src = 'https://building-your-own-wealth.kit.com/da43c37dd7/index.js';
  // An archived or unavailable form can still return a successful script response.
  // Hide the fallback only after Kit has actually rendered a form.
  const showForm = () => {
    if (newsletterArea.querySelector('form')) {
      const notice = document.getElementById('newsletter-availability');
      if (notice) notice.hidden = true;
    }
  };
  new MutationObserver(showForm).observe(newsletterArea, { childList: true, subtree: true });
  newsletterArea.append(kit);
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
    widget = window.turnstile.render('#contact-turnstile', {sitekey: release.contactSiteKey, action:'contact', 'error-callback': () => {status.textContent='Verification is unavailable. Please use the email link.';}});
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
      const body = await result.json(); status.textContent = body.message || 'Please try again or email us directly.';
      if (result.ok) contactForm.reset();
    } catch {status.textContent='Your message could not be sent. Please email us directly.';}
    finally {window.turnstile.reset(widget); submit.disabled = false;}
  });
}
