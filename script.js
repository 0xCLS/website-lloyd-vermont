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

// The provider form is restricted to local testing until the contact release is approved.
const contactArea = document.getElementById('contact-form');
const contactEnabled = localTest || (release.contact === true && location.origin === 'https://buildingyourownwealth.com');
if (contactArea && contactEnabled) {
  const frame = document.createElement('iframe');
  frame.title = 'Contact Lloyd A. Vermont Sr.';
  frame.referrerPolicy = 'no-referrer';
  frame.src = 'https://forms.zohopublic.com/lloydbuildingyo1/form/BuildingYourOwnWealthContact/formperma/XZcdkHdHhzwwV7q63olY-G4p1TUOWjQSvMBcK11R_F8';
  contactArea.append(frame);
  const privacy = document.getElementById('contact-privacy');
  if (privacy) privacy.textContent = 'Messages are processed by Zoho Forms and delivered to the contact mailbox. Sending a message does not subscribe you to the newsletter.';
  const notice = document.getElementById('contact-unavailable');
  if (notice) notice.textContent = 'If the form does not load or you cannot complete it, please use the email link to get in touch.';
}
