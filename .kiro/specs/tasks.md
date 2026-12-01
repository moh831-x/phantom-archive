# Phantom Archive — Implementation Tasks

## Tasks

- [x] 1. Create index.html and styles.css
  - Semantic HTML structure: header, main, footer
  - Search form with label, text input (#url-input), submit button, demo button (#demo-btn)
  - Hidden state containers: #error-msg (role=alert), #loading (aria-live=polite), #results, #no-results, #api-error with #retry-btn
  - Results sub-structure: #results-summary, #year-histogram, #capture-list (ul)
  - Footer with Internet Archive attribution
  - Script tag pointing to app.js (type=module)
  - CSS custom properties (--ink, --phosphor, --paper, --dim, --error, --signal, --card, --border)
  - Night-shift archive-desk theme: dark background, amber phosphor accents, monospace font
  - .hidden utility class
  - Responsive layout: max-width centered, single-column at 360px
  - Loading pulse animation with prefers-reduced-motion suppression
  - Visible focus styles using --phosphor
  - Histogram bar, capture list card, error/no-results, footer styles

- [x] 2. Implement app.js: URL normalization, same-origin archive search, rendering, self-tests
  - normalizeURL(input): trim, prepend https:// for bare domains, URL constructor validation, protocol check, localhost rejection
  - searchCDX(normalizedURL): fetch `/api/search?url=...`, parse JSON, handle network/HTTP/parse errors
  - parseTimestamp, formatDate, buildHistogram, snapshotURL helpers
  - showLoading, hideLoading, showError, clearError, showResults, showNoResults, showAPIError UI functions
  - showResults: sort by timestamp, render summary, histogram (proportional widths), capture list items with snapshot links (target=_blank, rel=noopener noreferrer)
  - Form wiring: submit handler, demo button, retry button, lastSearchURL for retry
  - runSelfTests() at bottom: test normalizeURL cases, parseTimestamp+formatDate, snapshotURL; log PASS/FAIL counts
  - Run node --check app.js and fix any syntax errors

- [x] 3. Update spec task checklist
  - Mark all four implementation task checkboxes in .kiro/specs/phantom-archive.md as [x]

- [x] 4. Add the same-origin archive API and local server
  - Create `api/search.js` as a Vercel serverless function; validate URL input and query only the fixed Internet Archive CDX endpoint.
  - Return a stable JSON shape, appropriate status codes, and no user-history storage.
  - Add `server.js` for local static serving and the same `/api/search` behavior.
  - Update `app.js` to use the same-origin endpoint and validate snapshot links before rendering.
  - Correct URL normalization for unsupported schemes and add automated checks for the API handler.
  - Verify `node --check app.js`, `node --check api/search.js`, and the documented local flow.
