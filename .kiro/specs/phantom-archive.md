# Feature spec: Phantom Archive

## User story
As someone researching a vanished or changed website, I want to search its archived captures, understand its history at a glance, and open a chosen snapshot.

## Scope
- Single-page responsive web app named Phantom Archive.
- User enters a URL/domain, selects Search, and receives captures from the Internet Archive CDX API through a same-origin `/api/search` endpoint.
- Normalize and validate common URL input; default to HTTPS when the user enters a bare domain.
- The `/api/search` endpoint validates the requested URL, queries the fixed Internet Archive CDX host (never an arbitrary user-supplied server), and returns timestamp, original URL, status, MIME type, and digest for successful HTML captures.
- Avoid browser cross-origin fetches to CDX: the endpoint does not expose CORS headers.
- Present a result count, earliest/latest dates, year histogram/timeline, and a chronological list of capture dates.
- Each capture opens its Wayback snapshot in a new tab with safe `rel` attributes.
- Provide loading, no-results, invalid-input, offline/API-error, and retry states.
- Include a one-click demo query and clear source attribution to the Internet Archive.

## Acceptance criteria
1. Search works with a bare domain and a complete URL.
2. Invalid input produces an accessible inline error without making a request.
3. Loading state is announced to assistive technology; the form remains keyboard usable.
4. Successful results display accurate dates and links based on returned CDX rows.
5. Empty and failed responses are distinguishable and offer a clear retry or correction path.
6. Layout remains usable at 360px wide and under reduced-motion preference.
7. No login, API key, analytics, or server-side user data storage is required.
8. `node --check app.js` passes; README documents local run and manual end-to-end check.
9. Local development uses the included Node server; Vercel can deploy the static files and `api/` function.

## Out of scope
- Rehosting, scraping, or modifying archived pages.
- Guaranteeing an archive exists for every submitted URL.
- User accounts, saved searches, or an AI-generated reconstruction of missing pages.

## Implementation tasks
- [x] Create accessible responsive interface and visual system.
- [x] Implement CDX search, validation, safe snapshot URLs, and date aggregation.
- [x] Add empty/error/loading states and demo query.
- [x] Verify keyboard/mobile behavior and write usage/demo docs.
