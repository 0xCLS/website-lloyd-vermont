# Building Your Own Wealth Yourself

Static HTML, CSS and JavaScript; no build step. The approved design, book cover, photographs and testimonials are retained. Open `index.html` locally or serve this directory over HTTP.

Production: https://buildingyourownwealth.com/ (Cloudflare Pages). GitHub Pages remains a preview at https://0xcls.github.io/website-lloyd-vermont/. Relative navigation keeps both hosts working; canonical and sitemap URLs point to production. Cloudflare Pages serves the biography at `/about` and redirects `/about.html` there.

Newsletter subscription is not active in production. The client-owned Kit account and sender are configured, and controlled subscription, confirmation and unsubscribe paths have been tested. Client approval and the documented activation steps remain required. The Contact page provides an email fallback; the Zoho Forms iframe is restricted to localhost testing. A controlled inquiry reached the mailbox, and the category is now a named radio group. Zoho public sharing is disabled after testing; accessible CAPTCHA and assistive-technology checks remain pending. Its separate production release switch is off. Never put private credentials in browser code or Git. Publish a client-approved privacy notice reflecting actual services before collection or analytics.

Maintain metadata, structured data, sitemap, financial education disclosures and content permissions when publishing changes. Verify deployment, all pages, links, assets, responsive layouts, DNS and redirects after release. `_headers` supplies Cloudflare Pages security headers; GitHub Pages does not apply that file. `404.html` handles missing Pages paths and links back to the canonical production site. Analytics remains disabled pending privacy approval.

On 28 November 2026, one Lighthouse mobile lab run against production measured performance 97, LCP 2.2 seconds and CLS 0. These are synthetic observations, not field data. Keyboard focus was sampled in Chromium at desktop and mobile widths; screen-reader and real-device review remain outstanding.
