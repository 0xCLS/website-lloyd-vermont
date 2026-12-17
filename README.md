# Building Your Own Wealth Yourself

Static HTML, CSS and JavaScript; no build step. The approved design, book cover, photographs and testimonials are retained. Open `index.html` locally or serve this directory over HTTP.

Production: https://buildingyourownwealth.com/ (Cloudflare Pages). GitHub Pages remains a preview at https://0xcls.github.io/website-lloyd-vermont/. Relative navigation keeps both hosts working; canonical and sitemap URLs point to production. Cloudflare Pages serves the biography at `/about` and redirects `/about.html` there.

Newsletter subscription is not active. Kit is the selected provider; a client-owned account, verified sender, consent and end-to-end testing are still required. Never put private credentials in browser code or Git. Publish a client-approved privacy notice reflecting actual services before collection or analytics.

Maintain metadata, structured data, sitemap, financial education disclosures and content permissions when publishing changes. Verify deployment, both pages, links, assets, responsive layouts, DNS and redirects after release. `_headers` supplies Cloudflare Pages security headers; GitHub Pages does not apply that file. `404.html` handles missing Pages paths and links back to the canonical production site. Analytics remains disabled pending privacy approval.

On 28 November 2026, one Lighthouse mobile lab run against production measured performance 97, LCP 2.2 seconds and CLS 0. These are synthetic observations, not field data. Keyboard focus was sampled in Chromium at desktop and mobile widths; screen-reader and real-device review remain outstanding.

The contact form is disabled pending the documented review and release gates. Its Worker requires a server-side `CONTACT_DESTINATION` secret and an `EMAIL` binding restricted to the approved sender and fixed destination. Those deployment-specific values and restrictions are managed outside this public configuration; never deploy this Worker without verifying both. Missing bindings cause it to fail closed. No production route is configured here.

The Worker also has a release switch, the plain variable `CONTACT_STATE`: only the exact value `open` accepts submissions; a missing, empty, differently cased or any other value, and the committed default `closed`, makes it answer 503 before reading the request, rate limiting, verifying or sending anything. Open it only with a reviewed `wrangler deploy --var CONTACT_STATE:open`; any later plain deploy returns it to closed. An invalid test message distinguishes the states without sending mail (open: 400, closed: 503).

While `contact` is false in `release-config.js`, `_redirects` sends `/contact` and `/contact.html` home (verified on a Pages preview: the redirect wins over the existing file), so merging this code publishes no Contact page. Releasing Contact is a single commit that sets the flag to true and deletes `_redirects`.

Pages must publish `dist/`, not the repository root (build command `sh scripts/build-public.sh`, output directory `dist`), so Worker source, tests and tooling are not served. `CONTACT_RELEASE=removed sh scripts/build-public.sh` produces the emergency output with the Contact page removed and redirected. Never roll back to a commit that merely lacks `contact.html`: Cloudflare keeps serving paths a later deployment deletes. See the private project record for the release and shutdown sequence.
