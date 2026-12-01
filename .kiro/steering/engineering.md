# Engineering steering

- Build a dependency-free browser application with a small same-origin serverless endpoint for archive search.
- Use semantic HTML, modern CSS, and small ES modules.
- Keep external requests limited to the Internet Archive CDX API through `/api/search`; browser code must never call CDX cross-origin because it does not enable CORS.
- Support local development with a tiny Node server and production with Vercel's `api/` functions.
- Validate URLs before network requests. Encode the URL as a query parameter.
- Do not collect, persist, or send user search history anywhere.
- Add a small deterministic check for JavaScript syntax and a documented manual end-to-end check.
- Keep the app usable at narrow mobile widths and with keyboard-only navigation.
- Do not add `.kiro` to `.gitignore`; the Kiro steering, spec, and hooks belong in the public repo.
